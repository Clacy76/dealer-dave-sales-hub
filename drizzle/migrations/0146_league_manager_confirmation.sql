-- Sales League: a rep's own "sold" or "arrived" mark no longer scores by itself.
-- Points count only once someone other than the rep with manager authority confirms it
-- (or, for a sale, a manager-approved deal already exists). Confirmation fields are trigger-written only.
ALTER TABLE public.appointments ADD COLUMN arrival_confirmed_at timestamptz, ADD COLUMN arrival_confirmed_by uuid;
ALTER TABLE public.customers ADD COLUMN sale_confirmed_at timestamptz, ADD COLUMN sale_confirmed_by uuid;

CREATE FUNCTION public.league_confirmation_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); sale boolean := TG_TABLE_NAME = 'customers'; scoring boolean; entered boolean; ok boolean := false; by_id uuid;
BEGIN
  scoring := NEW.status = CASE WHEN sale THEN 'sold' ELSE 'completed' END;
  entered := scoring AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status);
  IF NOT scoring THEN
    IF sale THEN NEW.sale_confirmed_at := NULL; NEW.sale_confirmed_by := NULL;
    ELSE NEW.arrival_confirmed_at := NULL; NEW.arrival_confirmed_by := NULL; END IF;
    RETURN NEW;
  END IF;
  IF NOT entered THEN
    -- Already in the scoring state: only the confirmation function may change these fields.
    IF coalesce(current_setting('diq.league_confirm', true), '') <> '1' THEN
      IF sale THEN NEW.sale_confirmed_at := OLD.sale_confirmed_at; NEW.sale_confirmed_by := OLD.sale_confirmed_by;
      ELSE NEW.arrival_confirmed_at := OLD.arrival_confirmed_at; NEW.arrival_confirmed_by := OLD.arrival_confirmed_by; END IF;
    END IF;
    RETURN NEW;
  END IF;
  IF me IS NOT NULL AND me IS DISTINCT FROM NEW.assigned_to AND public.is_dealer_manager(me, NEW.dealership_id) THEN
    ok := true; by_id := me;
  ELSIF sale THEN
    SELECT d.decided_by INTO by_id FROM public.deals d
      WHERE d.customer_id = NEW.id AND d.dealership_id = NEW.dealership_id AND d.status IN ('approved','fi_handoff','sold')
        AND d.approved_pencil_id IS NOT NULL AND d.decided_by IS NOT NULL AND d.decided_by IS DISTINCT FROM NEW.assigned_to
      ORDER BY d.decided_at DESC LIMIT 1;
    ok := by_id IS NOT NULL;
  END IF;
  IF sale THEN NEW.sale_confirmed_at := CASE WHEN ok THEN now() END; NEW.sale_confirmed_by := CASE WHEN ok THEN by_id END;
  ELSE NEW.arrival_confirmed_at := CASE WHEN ok THEN now() END; NEW.arrival_confirmed_by := CASE WHEN ok THEN by_id END; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.league_confirmation_guard() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER appointments_league_confirmation BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.league_confirmation_guard();
CREATE TRIGGER customers_league_confirmation BEFORE INSERT OR UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.league_confirmation_guard();

-- A manager (never the rep themselves) confirms a rep-marked sale or arrival; audited.
CREATE FUNCTION public.league_confirm(_kind text, _id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); d uuid; rep uuid; st text; done timestamptz;
BEGIN
  IF _kind = 'sale' THEN
    SELECT dealership_id, assigned_to, status, sale_confirmed_at INTO d, rep, st, done FROM public.customers WHERE id = _id AND deleted_at IS NULL FOR UPDATE;
  ELSIF _kind = 'arrival' THEN
    SELECT dealership_id, assigned_to, status, arrival_confirmed_at INTO d, rep, st, done FROM public.appointments WHERE id = _id FOR UPDATE;
  ELSE RAISE EXCEPTION 'Unsupported confirmation type' USING ERRCODE = '22023'; END IF;
  IF d IS NULL OR NOT public.league_can_manage(d) THEN RAISE EXCEPTION 'Only a manager can confirm this' USING ERRCODE = '42501'; END IF;
  IF rep IS NOT DISTINCT FROM me THEN RAISE EXCEPTION 'You cannot confirm your own sale or appointment. Ask another manager.' USING ERRCODE = '42501'; END IF;
  IF (_kind = 'sale' AND st IS DISTINCT FROM 'sold') OR (_kind = 'arrival' AND st IS DISTINCT FROM 'completed') THEN RAISE EXCEPTION 'This record is no longer marked sold or arrived' USING ERRCODE = '22023'; END IF;
  IF done IS NOT NULL THEN RETURN; END IF;
  PERFORM set_config('diq.league_confirm', '1', true);
  IF _kind = 'sale' THEN UPDATE public.customers SET sale_confirmed_at = now(), sale_confirmed_by = me WHERE id = _id;
  ELSE UPDATE public.appointments SET arrival_confirmed_at = now(), arrival_confirmed_by = me WHERE id = _id; END IF;
  PERFORM set_config('diq.league_confirm', '', true);
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (d, me, 'league.' || _kind || '_confirmed', CASE WHEN _kind = 'sale' THEN 'customer' ELSE 'appointment' END, _id, jsonb_build_object('user_id', rep));
END $$;
REVOKE ALL ON FUNCTION public.league_confirm(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.league_confirm(text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.league_week_stats(_d uuid, _week date)
 RETURNS TABLE(user_id uuid, ab integer, onb integer, hr integer, fouls integer, outs integer, lob integer, calls integer, csi integer, dave integer, scans integer, today_pts integer, pts integer, max_day_hr integer, sat_appts integer, weekend_appts integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH b AS (
    SELECT z, (_week::timestamp AT TIME ZONE z) s, ((_week + 7)::timestamp AT TIME ZONE z) e, (now() AT TIME ZONE z)::date today
    FROM (SELECT coalesce(nullif(timezone,''),'America/Chicago') z FROM public.dealerships WHERE id = _d) t),
  r AS (SELECT unnest(roster) uid FROM public.league_weeks WHERE dealership_id = _d AND week_start = _week),
  ap AS (
    SELECT a.assigned_to u, coalesce(a.customer_id, a.id) c, a.status, a.arrival_confirmed_at ok, (a.starts_at AT TIME ZONE b.z)::date d
    FROM public.appointments a, b
    WHERE a.dealership_id = _d AND a.starts_at >= b.s AND a.starts_at < b.e AND a.status <> 'cancelled' AND a.kind <> 'phone'
      AND a.assigned_to IN (SELECT uid FROM r)),
  ab AS (SELECT u, c, min(d) d FROM ap GROUP BY u, c),
  arrived AS (SELECT u, c, min(d) d FROM ap WHERE status = 'completed' AND ok IS NOT NULL GROUP BY u, c),
  foul AS (SELECT a.u, count(DISTINCT a.c)::int n FROM ap a WHERE a.status = 'no_show'
    AND NOT EXISTS (SELECT 1 FROM arrived x WHERE x.u = a.u AND x.c = a.c) GROUP BY a.u),
  sold AS (SELECT c.assigned_to u, c.id c, (c.updated_at AT TIME ZONE b.z)::date d FROM public.customers c, b
    WHERE c.dealership_id = _d AND c.status = 'sold' AND c.sale_confirmed_at IS NOT NULL AND c.deleted_at IS NULL AND c.updated_at >= b.s AND c.updated_at < b.e
      AND c.assigned_to IN (SELECT uid FROM r)),
  lost AS (SELECT c.assigned_to u, count(*)::int n FROM public.customers c, b
    WHERE c.dealership_id = _d AND c.status = 'lost' AND c.deleted_at IS NULL AND c.updated_at >= b.s AND c.updated_at < b.e
      AND c.assigned_to IN (SELECT uid FROM r) GROUP BY c.assigned_to),
  lob AS (SELECT x.u, count(*)::int n FROM arrived x JOIN public.customers c ON c.id = x.c
    WHERE c.status NOT IN ('sold','lost') AND c.deleted_at IS NULL GROUP BY x.u),
  dave AS (SELECT v.handoff_claimed_by u, v.customer_id c, min((v.handoff_ack_at AT TIME ZONE b.z)::date) d FROM public.conversations v, b
    WHERE v.dealership_id = _d AND v.handoff_status = 'acknowledged' AND v.channel = 'web_chat' AND v.customer_id IS NOT NULL AND NOT v.staff_started
      AND v.handoff_ack_at >= b.s AND v.handoff_ack_at < b.e AND v.handoff_claimed_by IN (SELECT uid FROM r) GROUP BY 1, 2),
  scan AS (SELECT k.user_id u, s.shopper_user_id c, min((s.created_at AT TIME ZONE b.z)::date) d
    FROM public.business_card_shoppers s JOIN public.business_cards k ON k.id = s.card_id, b
    WHERE s.dealership_id = _d AND s.created_at >= b.s AND s.created_at < b.e AND k.user_id IN (SELECT uid FROM r) GROUP BY 1, 2),
  ent AS (SELECT e.user_id u, e.kind, e.local_day d, sum(e.quantity)::int q FROM public.league_entries e
    WHERE e.dealership_id = _d AND e.voided_at IS NULL AND e.local_day >= _week AND e.local_day < _week + 7 GROUP BY 1, 2, 3),
  ev AS (
    SELECT u, d, 3 p FROM ab UNION ALL
    SELECT u, d, 7 FROM arrived UNION ALL
    SELECT u, d, 25 FROM sold UNION ALL
    SELECT u, d, 5 FROM dave UNION ALL
    SELECT u, d, 2 FROM scan UNION ALL
    SELECT u, d, least(q, 10) FROM ent WHERE kind = 'call' UNION ALL
    SELECT u, d, 5 * q FROM ent WHERE kind = 'csi'),
  sched AS (SELECT a.assigned_to u, (a.starts_at AT TIME ZONE b.z)::date d FROM public.appointments a, b
    WHERE a.dealership_id = _d AND a.status = 'scheduled' AND a.kind <> 'phone' AND a.starts_at >= b.s AND a.starts_at < b.e
      AND a.assigned_to IN (SELECT uid FROM r))
  SELECT r.uid,
    (SELECT count(*) FROM ab WHERE u = r.uid)::int,
    (SELECT count(*) FROM arrived WHERE u = r.uid)::int,
    (SELECT count(*) FROM sold WHERE u = r.uid)::int,
    coalesce((SELECT n FROM foul WHERE u = r.uid), 0),
    coalesce((SELECT n FROM lost WHERE u = r.uid), 0),
    coalesce((SELECT n FROM lob WHERE u = r.uid), 0),
    coalesce((SELECT sum(least(q, 10)) FROM ent WHERE u = r.uid AND kind = 'call'), 0)::int,
    coalesce((SELECT sum(q) FROM ent WHERE u = r.uid AND kind = 'csi'), 0)::int,
    (SELECT count(*) FROM dave WHERE u = r.uid)::int,
    (SELECT count(*) FROM scan WHERE u = r.uid)::int,
    coalesce((SELECT sum(p) FROM ev WHERE u = r.uid AND d = b.today), 0)::int,
    coalesce((SELECT sum(p) FROM ev WHERE u = r.uid), 0)::int,
    coalesce((SELECT max(x.n) FROM (SELECT count(*) n FROM sold WHERE u = r.uid GROUP BY d) x), 0)::int,
    (SELECT count(*) FROM sched WHERE u = r.uid AND d = _week + 5)::int,
    (SELECT count(*) FROM sched WHERE u = r.uid AND d >= _week + 5)::int
  FROM r, b
$function$;
