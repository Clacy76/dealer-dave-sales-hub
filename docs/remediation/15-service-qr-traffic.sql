-- PROPOSAL ONLY. Not applied anywhere. Review, test on an isolated database (tests/sql/service_qr_traffic_local_test.sh), then apply through the migration tool.
-- Adds "Service QR" as a fourth Digital Lot Traffic source, counted apart from Showroom QR, with the trusted sign placement.
--
-- What changes
--   * lot_guest_sessions.source also accepts 'service_qr' (additive; existing rows untouched, nothing is backfilled).
--   * lot_guest_open: for a sign link, the server reads the resolved active sign. When that sign's journey is 'service', the visit is stored as
--     'service_qr' and its placement (from the sign's saved layout) is kept on the visit's "open" event. The browser still sends the same
--     three link kinds and cannot claim "service" or a placement. Vehicle, showroom and lanyard openings behave exactly as before.
--   * lot_traffic_summary: adds a 'service' key (scan requests, guest visits, chats started, requests sent to the team; by placement).
--     Scans and visits are different measurements of the same people and are never added together.
-- What does not change: guest gates and limits (sign links keep the showroom setting), consent, alerts, privacy rules, who can read
--   (lot_traffic_can_view), signage_scans recording, lot_guest_settings_save (still three limits), lot_guest_attach (guest save exists on
--   vehicle pages only, so a service visit never reaches its source label).
-- Known limit: scans and chats are grouped by the sign's current journey and layout, so re-purposing an old showroom sign as a service sign
--   would move that sign's earlier scans to Service QR. Create a new sign for service instead of re-purposing one.
-- Rollback: restore lot_guest_open and lot_traffic_summary from drizzle/migrations/0134_lot_traffic_guest_mode.sql, drop lot_service_placement,
--   and restore the three-value check only after confirming no 'service_qr' rows remain.
-- After applying: set SERVICE_QR_TRAFFIC_READY = true in src/lib/release-gates.ts.

ALTER TABLE public.lot_guest_sessions DROP CONSTRAINT lot_guest_sessions_source_check;
ALTER TABLE public.lot_guest_sessions ADD CONSTRAINT lot_guest_sessions_source_check CHECK (source IN ('vehicle_qr','showroom_qr','lanyard_qr','service_qr'));

-- Placement comes only from the layout a staff member saved on the sign; anything else is 'unknown'. Mirrors servicePlacement() in src/lib/traffic/traffic.ts.
CREATE FUNCTION public.lot_service_placement(_config jsonb) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _config->>'layout'
    WHEN 'service-check-in' THEN 'check_in' WHEN 'clay-cooley-service-check-in' THEN 'check_in'
    WHEN 'service-lounge' THEN 'lounge' WHEN 'clay-cooley-service-lounge' THEN 'lounge'
    WHEN 'service-pickup' THEN 'cashier_exit'
    WHEN 'service-pickup-postcard' THEN 'pickup_postcard'
    ELSE 'unknown' END $$;
REVOKE ALL ON FUNCTION public.lot_service_placement(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lot_service_placement(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.lot_guest_open(_source text, _token text, _session text, _device text, _lang text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; s public.lot_guest_sessions; pol jsonb; secret text; device text; dh text; prior integer; visit integer := 1; exp timestamptz;
  lang text := CASE WHEN _lang = 'es' THEN 'es' ELSE 'en' END;
  src text := _source; place text;
BEGIN
  SELECT * INTO r FROM public.lot_guest_resolve(_source, _token);
  IF r.dealership_id IS NULL THEN RETURN NULL; END IF;
  -- The sign decides whether this is a service opening and where it was placed; nothing the browser sends can.
  IF _source = 'showroom_qr' AND r.sign_id IS NOT NULL THEN
    SELECT public.lot_service_placement(g.config) INTO place FROM public.signage_signs g
      WHERE g.id = r.sign_id AND g.dealership_id = r.dealership_id AND g.active AND g.journey = 'service';
    IF FOUND THEN src := 'service_qr'; END IF;
  END IF;
  -- The guest gate keeps reading the showroom setting for sign links, exactly as before.
  pol := public.lot_guest_limit(r.dealership_id, _source);
  IF _session IS NOT NULL AND _session ~ '^[a-f0-9]{64}$' THEN
    SELECT * INTO s FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(_session) AND dealership_id = r.dealership_id
      AND last_seen_at > now() - interval '30 minutes'
      AND (source = src OR (source <> 'service_qr' AND src <> 'service_qr')) FOR UPDATE;
  END IF;
  IF s.id IS NOT NULL THEN
    IF r.vehicle_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.lot_guest_events e WHERE e.session_id = s.id AND e.kind = 'vehicle_view' AND e.vehicle_id = r.vehicle_id) THEN
      INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id, detail) VALUES (s.id, s.dealership_id, 'vehicle_view', r.vehicle_id, jsonb_build_object('source', _source));
      UPDATE public.lot_guest_sessions SET vehicles_viewed = vehicles_viewed + 1 WHERE id = s.id;
    END IF;
    UPDATE public.lot_guest_sessions SET last_seen_at = now(), last_vehicle_id = coalesce(r.vehicle_id, last_vehicle_id), first_vehicle_id = coalesce(first_vehicle_id, r.vehicle_id) WHERE id = s.id;
    RETURN pol || jsonb_build_object('session', _session, 'resumed', true, 'dealership', r.dealership_id, 'visit', s.visit_number, 'identified', s.customer_id IS NOT NULL);
  END IF;
  -- Abuse limits: per link and per store. Counting stops; the page itself still opens.
  IF (SELECT count(*) FROM public.lot_guest_sessions x WHERE x.dealership_id = r.dealership_id AND x.started_at > now() - interval '1 minute'
        AND x.source = src AND x.first_vehicle_id IS NOT DISTINCT FROM r.vehicle_id AND x.sign_id IS NOT DISTINCT FROM r.sign_id AND x.card_id IS NOT DISTINCT FROM r.card_id) >= 30
     OR (SELECT count(*) FROM public.lot_guest_sessions x WHERE x.dealership_id = r.dealership_id AND x.started_at > now() - interval '1 hour') >= 600 THEN
    RETURN pol || jsonb_build_object('session', NULL, 'limited', true, 'dealership', r.dealership_id);
  END IF;
  -- Returning browser: an expiring random token this store issued earlier. 'none' means the guest declined it.
  IF _device IS NOT NULL AND _device ~ '^[a-f0-9]{64}$' THEN
    dh := public.lot_guest_hash(_device);
    SELECT max(x.visit_number), max(x.device_expires_at) INTO prior, exp FROM public.lot_guest_sessions x
      WHERE x.dealership_id = r.dealership_id AND x.device_hash = dh AND x.device_expires_at > now();
    IF prior IS NOT NULL THEN visit := prior + 1; ELSE dh := NULL; END IF;
  END IF;
  IF dh IS NULL AND _device IS DISTINCT FROM 'none' THEN
    device := public.lot_guest_secret(); dh := public.lot_guest_hash(device); exp := now() + interval '30 days';
  END IF;
  secret := public.lot_guest_secret();
  INSERT INTO public.lot_guest_sessions(dealership_id, secret_hash, device_hash, device_expires_at, source, sign_id, card_id, salesperson_id, first_vehicle_id, last_vehicle_id, language, visit_number, vehicles_viewed)
  VALUES (r.dealership_id, public.lot_guest_hash(secret), dh, CASE WHEN dh IS NULL THEN NULL ELSE exp END, src, r.sign_id, r.card_id,
    CASE WHEN r.salesperson_id IS NOT NULL AND public.is_member(r.salesperson_id, r.dealership_id) THEN r.salesperson_id END,
    r.vehicle_id, r.vehicle_id, lang, visit, CASE WHEN r.vehicle_id IS NULL THEN 0 ELSE 1 END)
  RETURNING * INTO s;
  INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id, detail) VALUES (s.id, s.dealership_id, 'open', r.vehicle_id, jsonb_strip_nulls(jsonb_build_object('source', src, 'visit', visit, 'placement', place)));
  IF r.vehicle_id IS NOT NULL THEN
    INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id, detail) VALUES (s.id, s.dealership_id, 'vehicle_view', r.vehicle_id, jsonb_build_object('source', _source));
  END IF;
  RETURN pol || jsonb_build_object('session', secret, 'device', device, 'device_days', 30, 'resumed', false, 'dealership', r.dealership_id, 'visit', visit, 'identified', false);
END $function$;

CREATE OR REPLACE FUNCTION public.lot_traffic_summary(_dealership uuid, _from timestamp with time zone, _to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE f timestamptz := greatest(coalesce(_from, now() - interval '7 days'), now() - interval '92 days'); t timestamptz := coalesce(_to, now()); out jsonb;
BEGIN
  IF NOT public.lot_traffic_can_view(_dealership) THEN RAISE EXCEPTION 'Only a manager or administrator can see lot traffic' USING ERRCODE = '42501'; END IF;
  WITH s AS (SELECT * FROM public.lot_guest_sessions WHERE dealership_id = _dealership AND started_at >= f AND started_at < t)
  SELECT jsonb_build_object(
    'sessions', count(*),
    'live', count(*) FILTER (WHERE last_seen_at > now() - interval '5 minutes'),
    'returning', count(*) FILTER (WHERE visit_number > 1),
    'identified', count(*) FILTER (WHERE customer_id IS NOT NULL),
    'unconverted', count(*) FILTER (WHERE customer_id IS NULL),
    'viewed_vehicle', count(*) FILTER (WHERE vehicles_viewed > 0),
    'asked', count(*) FILTER (WHERE questions > 0),
    'gate', count(*) FILTER (WHERE gate_shown_at IS NOT NULL),
    'save_started', (SELECT count(DISTINCT e.session_id) FROM public.lot_guest_events e JOIN s ON s.id = e.session_id WHERE e.kind = 'save_started'),
    'salesperson', count(*) FILTER (WHERE salesperson_requested_at IS NOT NULL),
    'by_source', coalesce((SELECT jsonb_object_agg(x.source, x.n) FROM (SELECT source, count(*) n FROM s GROUP BY source) x), '{}'::jsonb),
    'service', (SELECT jsonb_build_object('scans', coalesce(sum(p.scans), 0), 'visits', coalesce(sum(p.visits), 0),
        'by_placement', coalesce(jsonb_agg(jsonb_build_object('placement', p.placement, 'scans', p.scans, 'visits', p.visits, 'chats', p.chats, 'requests', p.requests) ORDER BY p.placement), '[]'::jsonb))
      FROM (SELECT u.placement, sum(u.scans) AS scans, sum(u.visits) AS visits, sum(u.chats) AS chats, sum(u.requests) AS requests FROM (
          -- QR scan requests recorded by the permanent sign link.
          SELECT public.lot_service_placement(g.config) AS placement, count(*) AS scans, 0::bigint AS visits, 0::bigint AS chats, 0::bigint AS requests
            FROM public.signage_scans q JOIN public.signage_signs g ON g.id = q.sign_id AND g.dealership_id = _dealership
            WHERE q.dealership_id = _dealership AND g.journey = 'service' AND q.scanned_at >= f AND q.scanned_at < t GROUP BY 1
          UNION ALL
          -- Guest visits, with the placement saved when the visit opened.
          SELECT coalesce((SELECT e.detail->>'placement' FROM public.lot_guest_events e WHERE e.session_id = s.id AND e.kind = 'open' ORDER BY e.id LIMIT 1), 'unknown'), 0, count(*), 0, 0
            FROM s WHERE s.source = 'service_qr' GROUP BY 1
          UNION ALL
          -- D.A.V.E. chats started from the sign, and those the shopper chose to send to the team.
          SELECT public.lot_service_placement(g.config), 0, 0, count(*), count(*) FILTER (WHERE c.conversation_id IS NOT NULL)
            FROM public.dave_qr_chats c JOIN public.signage_signs g ON g.id = c.sign_id AND g.dealership_id = _dealership
            WHERE c.dealership_id = _dealership AND g.journey = 'service' AND NOT c.test AND c.created_at >= f AND c.created_at < t GROUP BY 1
        ) u GROUP BY u.placement) p),
    'top_vehicles', coalesce((SELECT jsonb_agg(row_to_json(y)) FROM (
        SELECT e.vehicle_id AS id, count(DISTINCT e.session_id) AS guests, count(*) FILTER (WHERE e.kind = 'exchange') AS questions,
          max(trim(concat_ws(' ', v.year::text, v.make, v.model, v.trim_level))) AS title, max(v.stock_number) AS stock, max(v.vin) AS vin
        FROM public.lot_guest_events e JOIN s ON s.id = e.session_id LEFT JOIN public.vehicles v ON v.id = e.vehicle_id AND v.dealership_id = _dealership
        WHERE e.vehicle_id IS NOT NULL GROUP BY e.vehicle_id ORDER BY 2 DESC, 3 DESC, 1 LIMIT 10) y), '[]'::jsonb)
  ) INTO out FROM s;
  RETURN out;
END $function$;
