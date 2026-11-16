-- Per-dealer Dave AI cost meter and monthly budget. Estimates only; billing truth stays in the AI gateway logs.
CREATE TABLE IF NOT EXISTS public.dave_budgets (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  monthly_cap_credits numeric(10,2),
  warn_pct integer NOT NULL DEFAULT 80 CHECK (warn_pct BETWEEN 10 AND 100),
  warned_month date,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.dave_usage_monthly (
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  month date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('text','tts','live')),
  calls integer NOT NULL DEFAULT 0,
  est_credits numeric(12,4) NOT NULL DEFAULT 0,
  PRIMARY KEY (dealership_id, month, kind)
);
GRANT SELECT ON public.dave_budgets, public.dave_usage_monthly TO authenticated;
GRANT ALL ON public.dave_budgets, public.dave_usage_monthly TO service_role;
ALTER TABLE public.dave_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dave_usage_monthly ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS dave_budgets_mgr_read ON public.dave_budgets;
CREATE POLICY dave_budgets_mgr_read ON public.dave_budgets FOR SELECT TO authenticated
  USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner','sales_manager']::public.dealership_role[]));
DROP POLICY IF EXISTS dave_usage_mgr_read ON public.dave_usage_monthly;
CREATE POLICY dave_usage_mgr_read ON public.dave_usage_monthly FOR SELECT TO authenticated
  USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner','sales_manager']::public.dealership_role[]));

-- Server-only: check the dealer's monthly cap, then record the estimated cost. Returns 'ok', 'warn' or 'capped'.
CREATE OR REPLACE FUNCTION public.dave_budget_admit(_dealership uuid, _kind text, _est numeric)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m date := (date_trunc('month', now() AT TIME ZONE 'America/Chicago'))::date;
  b public.dave_budgets; spent numeric;
BEGIN
  IF _dealership IS NULL OR _kind NOT IN ('text','tts','live') OR _est IS NULL OR _est < 0 OR _est > 10 THEN RETURN 'capped'; END IF;
  SELECT * INTO b FROM public.dave_budgets WHERE dealership_id = _dealership FOR UPDATE;
  SELECT coalesce(sum(est_credits),0) INTO spent FROM public.dave_usage_monthly WHERE dealership_id = _dealership AND month = m;
  IF b.monthly_cap_credits IS NOT NULL AND spent + _est > b.monthly_cap_credits THEN RETURN 'capped'; END IF;
  INSERT INTO public.dave_usage_monthly(dealership_id, month, kind, calls, est_credits) VALUES (_dealership, m, _kind, 1, _est)
    ON CONFLICT (dealership_id, month, kind) DO UPDATE SET calls = dave_usage_monthly.calls + 1, est_credits = dave_usage_monthly.est_credits + _est;
  IF b.monthly_cap_credits IS NOT NULL AND spent + _est >= b.monthly_cap_credits * b.warn_pct / 100.0 THEN
    IF b.warned_month IS DISTINCT FROM m THEN
      UPDATE public.dave_budgets SET warned_month = m WHERE dealership_id = _dealership;
      PERFORM public.alert_send(_dealership, public.alert_managers(_dealership), 'dave_budget', 'high', 'Dave AI budget nearly used',
        'Estimated Dave AI use reached ' || b.warn_pct || '% of this month''s cap. At the cap Dave switches to the free voice and asks customers to leave details.',
        '/d/' || _dealership || '/dave', 'dealership', _dealership, 'dave_budget:' || _dealership || ':' || m);
    END IF;
    RETURN 'warn';
  END IF;
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.dave_budget_admit(uuid, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dave_budget_admit(uuid, text, numeric) TO service_role;

-- Owner-only budget setting, audited.
CREATE OR REPLACE FUNCTION public.set_dave_budget(_dealership uuid, _cap numeric, _warn_pct integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_dealership_role(auth.uid(), _dealership, ARRAY['owner']::public.dealership_role[]) THEN
    RAISE EXCEPTION 'Only the dealership owner can set the Dave budget' USING ERRCODE = '42501'; END IF;
  IF _cap IS NOT NULL AND (_cap < 0 OR _cap > 100000) THEN RAISE EXCEPTION 'Cap must be between 0 and 100000 credits'; END IF;
  IF _warn_pct < 10 OR _warn_pct > 100 THEN RAISE EXCEPTION 'Warning level must be 10-100%%'; END IF;
  INSERT INTO public.dave_budgets(dealership_id, monthly_cap_credits, warn_pct, warned_month, updated_by, updated_at)
    VALUES (_dealership, _cap, _warn_pct, NULL, auth.uid(), now())
    ON CONFLICT (dealership_id) DO UPDATE SET monthly_cap_credits = EXCLUDED.monthly_cap_credits, warn_pct = EXCLUDED.warn_pct, warned_month = NULL, updated_by = auth.uid(), updated_at = now();
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (_dealership, auth.uid(), 'dave_budget_set', 'dealership', _dealership, jsonb_build_object('cap', _cap, 'warn_pct', _warn_pct));
END $$;
REVOKE ALL ON FUNCTION public.set_dave_budget(uuid, numeric, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_dave_budget(uuid, numeric, integer) TO authenticated;
