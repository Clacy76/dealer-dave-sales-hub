-- PROPOSAL ONLY (not applied). Website chat opens: launcher clicks before the email gate.
-- Aggregate per dealership/day; short-lived per-page-visit dedupe; no IP, email, URL, VIN or text.
CREATE TABLE public.website_chat_open_sites(
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  site_origin text NOT NULL CHECK (site_origin ~ '^https://[a-z0-9.-]+$'),
  activated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.website_chat_open_daily(
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  day date NOT NULL,
  opens integer NOT NULL DEFAULT 0 CHECK (opens >= 0),
  opens_with_vehicle integer NOT NULL DEFAULT 0 CHECK (opens_with_vehicle >= 0),
  PRIMARY KEY (dealership_id, day)
);
CREATE TABLE public.website_chat_open_dedupe(
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  visit_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dealership_id, visit_id)
);
CREATE INDEX website_chat_open_dedupe_recent ON public.website_chat_open_dedupe(dealership_id, created_at);
GRANT ALL ON public.website_chat_open_sites, public.website_chat_open_daily, public.website_chat_open_dedupe TO service_role;
ALTER TABLE public.website_chat_open_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_chat_open_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_chat_open_dedupe ENABLE ROW LEVEL SECURITY;
-- No anon/authenticated policies: written and read only by server code after its own checks.

-- Returns 'counted' | 'duplicate' | 'rejected' | 'limited'. Retries with the same visit_id never double-count.
CREATE OR REPLACE FUNCTION public.record_website_chat_open(_dealer uuid, _origin text, _visit uuid, _with_vehicle boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.website_chat_open_sites; n int; ins int; d date;
BEGIN
  SELECT * INTO s FROM public.website_chat_open_sites WHERE dealership_id = _dealer;
  IF NOT FOUND OR s.site_origin <> _origin OR _visit IS NULL THEN RETURN 'rejected'; END IF;
  DELETE FROM public.website_chat_open_dedupe WHERE dealership_id = _dealer AND created_at < now() - interval '1 day';
  IF EXISTS (SELECT 1 FROM public.website_chat_open_dedupe WHERE dealership_id = _dealer AND visit_id = _visit) THEN RETURN 'duplicate'; END IF;
  SELECT count(*) INTO n FROM public.website_chat_open_dedupe WHERE dealership_id = _dealer AND created_at > now() - interval '1 minute';
  IF n >= 120 THEN RETURN 'limited'; END IF;
  INSERT INTO public.website_chat_open_dedupe(dealership_id, visit_id) VALUES (_dealer, _visit) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS ins = ROW_COUNT;
  IF ins = 0 THEN RETURN 'duplicate'; END IF;
  d := (now() AT TIME ZONE 'America/Chicago')::date;
  INSERT INTO public.website_chat_open_daily(dealership_id, day, opens, opens_with_vehicle)
  VALUES (_dealer, d, 1, CASE WHEN _with_vehicle THEN 1 ELSE 0 END)
  ON CONFLICT (dealership_id, day) DO UPDATE SET opens = website_chat_open_daily.opens + 1,
    opens_with_vehicle = website_chat_open_daily.opens_with_vehicle + EXCLUDED.opens_with_vehicle;
  RETURN 'counted';
END $$;
REVOKE ALL ON FUNCTION public.record_website_chat_open(uuid, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_website_chat_open(uuid, text, uuid, boolean) TO service_role;

-- Activation (run separately at release, after the launcher script ships):
-- INSERT INTO public.website_chat_open_sites(dealership_id, site_origin)
-- VALUES ('18e41ad9-fe06-407b-9533-d02c7c1830b9', 'https://www.hilinemotorsinc.com');
