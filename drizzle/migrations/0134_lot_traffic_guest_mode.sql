-- Digital Lot Traffic and D.A.V.E. Guest Mode: dealer-isolated guest sessions, events and settings.
-- No IP address, user agent, fingerprint or third-party data is stored. Secrets are stored only as hashes.
CREATE TABLE public.lot_guest_settings (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'progressive' CHECK (mode IN ('strict','progressive','open')),
  limits jsonb NOT NULL DEFAULT '{"vehicle_qr":5,"showroom_qr":5,"lanyard_qr":5}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.lot_guest_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  secret_hash text NOT NULL UNIQUE,
  device_hash text,
  device_expires_at timestamptz,
  source text NOT NULL CHECK (source IN ('vehicle_qr','showroom_qr','lanyard_qr')),
  sign_id uuid,
  card_id uuid,
  salesperson_id uuid,
  first_vehicle_id uuid,
  last_vehicle_id uuid,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en','es')),
  visit_number integer NOT NULL DEFAULT 1,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  engaged_ms bigint NOT NULL DEFAULT 0,
  questions integer NOT NULL DEFAULT 0,
  vehicles_viewed integer NOT NULL DEFAULT 0,
  gate_shown_at timestamptz,
  salesperson_requested_at timestamptz,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  conversation_id uuid,
  verified_user_id uuid,
  identified_at timestamptz
);
CREATE INDEX lot_guest_sessions_dealer_started_idx ON public.lot_guest_sessions (dealership_id, started_at DESC);
CREATE INDEX lot_guest_sessions_device_idx ON public.lot_guest_sessions (dealership_id, device_hash) WHERE device_hash IS NOT NULL;
CREATE INDEX lot_guest_sessions_customer_idx ON public.lot_guest_sessions (customer_id) WHERE customer_id IS NOT NULL;
CREATE TABLE public.lot_guest_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.lot_guest_sessions(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('open','vehicle_view','exchange','gate_shown','keep_browsing','save_started','salesperson_request','identified')),
  vehicle_id uuid,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lot_guest_events_session_idx ON public.lot_guest_events (session_id, created_at);
CREATE INDEX lot_guest_events_dealer_vehicle_idx ON public.lot_guest_events (dealership_id, vehicle_id) WHERE vehicle_id IS NOT NULL;

REVOKE ALL ON public.lot_guest_settings, public.lot_guest_sessions, public.lot_guest_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lot_guest_settings, public.lot_guest_sessions, public.lot_guest_events TO authenticated;
GRANT ALL ON public.lot_guest_settings, public.lot_guest_sessions, public.lot_guest_events TO service_role;
REVOKE ALL ON SEQUENCE public.lot_guest_events_id_seq FROM PUBLIC, anon, authenticated;
ALTER TABLE public.lot_guest_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lot_guest_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lot_guest_events ENABLE ROW LEVEL SECURITY;

-- Management only: manager-level store roles, or a platform administrator on a two-step session.
CREATE FUNCTION public.lot_traffic_can_view(_dealership uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_dealer_manager(auth.uid(), _dealership)
    OR (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'platform_admin')
        AND coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
        AND EXISTS (SELECT 1 FROM public.dealerships WHERE id = _dealership AND deleted_at IS NULL)))
$$;
CREATE POLICY lot_guest_settings_read ON public.lot_guest_settings FOR SELECT TO authenticated USING (public.lot_traffic_can_view(dealership_id));
CREATE POLICY lot_guest_sessions_read ON public.lot_guest_sessions FOR SELECT TO authenticated USING (public.lot_traffic_can_view(dealership_id));
CREATE POLICY lot_guest_events_read ON public.lot_guest_events FOR SELECT TO authenticated USING (public.lot_traffic_can_view(dealership_id));

CREATE FUNCTION public.lot_guest_hash(_s text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT encode(sha256(convert_to(_s,'UTF8')),'hex') $$;
CREATE FUNCTION public.lot_guest_secret() RETURNS text LANGUAGE sql VOLATILE SET search_path = public AS $$
  SELECT encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text,'UTF8')),'hex') $$;

-- Resolves a public QR token to its store. The token is the only thing the browser supplies; the store is never taken from the browser.
CREATE FUNCTION public.lot_guest_resolve(_source text, _token text)
RETURNS TABLE(dealership_id uuid, vehicle_id uuid, sign_id uuid, card_id uuid, salesperson_id uuid, dealer_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _token IS NULL OR _token !~ '^[a-z0-9]{8,32}$' THEN RETURN; END IF;
  IF _source = 'vehicle_qr' THEN
    RETURN QUERY SELECT v.dealership_id, v.id, NULL::uuid, NULL::uuid, NULL::uuid, d.name::text
      FROM public.vehicles v JOIN public.dealerships d ON d.id = v.dealership_id WHERE v.public_token = _token AND d.deleted_at IS NULL;
  ELSIF _source = 'showroom_qr' THEN
    RETURN QUERY SELECT g.dealership_id, NULL::uuid, g.id, NULL::uuid, g.assigned_to, d.name::text
      FROM public.signage_signs g JOIN public.dealerships d ON d.id = g.dealership_id WHERE g.token = _token AND g.active AND d.deleted_at IS NULL;
  ELSIF _source = 'lanyard_qr' THEN
    RETURN QUERY SELECT b.dealership_id, NULL::uuid, NULL::uuid, b.id, b.user_id, d.name::text
      FROM public.business_cards b JOIN public.dealerships d ON d.id = b.dealership_id WHERE b.token = _token AND b.active AND d.deleted_at IS NULL;
  END IF;
END $$;

CREATE FUNCTION public.lot_guest_limit(_dealership uuid, _source text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'mode', coalesce((SELECT mode FROM public.lot_guest_settings WHERE dealership_id = _dealership), 'progressive'),
    'limit', least(30, greatest(1, coalesce((SELECT (limits->>_source)::int FROM public.lot_guest_settings WHERE dealership_id = _dealership AND limits->>_source ~ '^[0-9]{1,2}$'), 5))))
$$;

-- Public: which gate applies to this QR link. Returns nothing about any guest.
CREATE FUNCTION public.lot_guest_policy(_source text, _token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM public.lot_guest_resolve(_source, _token);
  IF r.dealership_id IS NULL THEN RETURN NULL; END IF;
  RETURN public.lot_guest_limit(r.dealership_id, _source);
END $$;

-- Public: records one QR opening. A reload inside 30 minutes continues the same visit instead of counting again.
CREATE FUNCTION public.lot_guest_open(_source text, _token text, _session text, _device text, _lang text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; s public.lot_guest_sessions; pol jsonb; secret text; device text; dh text; prior integer; visit integer := 1; exp timestamptz;
  lang text := CASE WHEN _lang = 'es' THEN 'es' ELSE 'en' END;
BEGIN
  SELECT * INTO r FROM public.lot_guest_resolve(_source, _token);
  IF r.dealership_id IS NULL THEN RETURN NULL; END IF;
  pol := public.lot_guest_limit(r.dealership_id, _source);
  IF _session IS NOT NULL AND _session ~ '^[a-f0-9]{64}$' THEN
    SELECT * INTO s FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(_session) AND dealership_id = r.dealership_id
      AND last_seen_at > now() - interval '30 minutes' FOR UPDATE;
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
        AND x.source = _source AND x.first_vehicle_id IS NOT DISTINCT FROM r.vehicle_id AND x.sign_id IS NOT DISTINCT FROM r.sign_id AND x.card_id IS NOT DISTINCT FROM r.card_id) >= 30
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
  VALUES (r.dealership_id, public.lot_guest_hash(secret), dh, CASE WHEN dh IS NULL THEN NULL ELSE exp END, _source, r.sign_id, r.card_id,
    CASE WHEN r.salesperson_id IS NOT NULL AND public.is_member(r.salesperson_id, r.dealership_id) THEN r.salesperson_id END,
    r.vehicle_id, r.vehicle_id, lang, visit, CASE WHEN r.vehicle_id IS NULL THEN 0 ELSE 1 END)
  RETURNING * INTO s;
  INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id, detail) VALUES (s.id, s.dealership_id, 'open', r.vehicle_id, jsonb_build_object('source', _source, 'visit', visit));
  IF r.vehicle_id IS NOT NULL THEN
    INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id, detail) VALUES (s.id, s.dealership_id, 'vehicle_view', r.vehicle_id, jsonb_build_object('source', _source));
  END IF;
  RETURN pol || jsonb_build_object('session', secret, 'device', device, 'device_days', 30, 'resumed', false, 'dealership', r.dealership_id, 'visit', visit, 'identified', false);
END $$;

-- Public: engaged time. It can never grow faster than the clock, whatever the browser sends.
CREATE FUNCTION public.lot_guest_ping(_session text, _ms integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _session IS NULL OR _session !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
  UPDATE public.lot_guest_sessions SET
    engaged_ms = engaged_ms + least(greatest(coalesce(_ms, 0), 0), 60000, (extract(epoch FROM now() - last_seen_at) * 1000)::bigint + 1000),
    last_seen_at = now()
  WHERE secret_hash = public.lot_guest_hash(_session) AND last_seen_at > now() - interval '30 minutes' AND now() - last_seen_at >= interval '3 seconds';
  RETURN FOUND;
END $$;

-- Public: a guest's own steps on the page (shown the save prompt, kept browsing, asked for a salesperson).
CREATE FUNCTION public.lot_guest_track(_session text, _kind text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.lot_guest_sessions; v record;
BEGIN
  IF _session IS NULL OR _session !~ '^[a-f0-9]{64}$' OR _kind NOT IN ('gate_shown','keep_browsing','save_started','salesperson_request') THEN RETURN false; END IF;
  SELECT * INTO s FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(_session) AND last_seen_at > now() - interval '30 minutes' FOR UPDATE;
  IF s.id IS NULL OR (SELECT count(*) FROM public.lot_guest_events e WHERE e.session_id = s.id) >= 300 THEN RETURN false; END IF;
  IF _kind = 'salesperson_request' AND s.salesperson_requested_at IS NOT NULL THEN RETURN true; END IF;
  INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id) VALUES (s.id, s.dealership_id, _kind, s.last_vehicle_id);
  UPDATE public.lot_guest_sessions SET last_seen_at = now(),
    gate_shown_at = CASE WHEN _kind = 'gate_shown' THEN coalesce(gate_shown_at, now()) ELSE gate_shown_at END,
    salesperson_requested_at = CASE WHEN _kind = 'salesperson_request' THEN now() ELSE salesperson_requested_at END
  WHERE id = s.id;
  IF _kind = 'salesperson_request' THEN
    SELECT trim(concat_ws(' ', ve.year::text, ve.make, ve.model)) AS title, ve.stock_number INTO v FROM public.vehicles ve WHERE ve.id = s.last_vehicle_id AND ve.dealership_id = s.dealership_id;
    PERFORM public.alert_send(s.dealership_id,
      CASE WHEN s.salesperson_id IS NOT NULL THEN ARRAY[s.salesperson_id] || public.alert_managers(s.dealership_id) ELSE public.alert_managers(s.dealership_id) END,
      'handoff', 'high', 'A guest on the lot is asking for a salesperson',
      coalesce(nullif(v.title, '') || coalesce(' · Stock ' || v.stock_number, ''), 'No vehicle selected') || ' · guest has not shared contact details',
      '/d/' || s.dealership_id || '/lot-traffic?guest=' || s.id, 'dealership', s.dealership_id, 'lot_guest_sp:' || s.id);
  END IF;
  RETURN true;
END $$;

-- Public: one completed D.A.V.E. reply. The chat must belong to the same store as the visit.
CREATE FUNCTION public.lot_guest_exchange(_session text, _chat text, _topics text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.lot_guest_sessions; c public.vehicle_chats; t text[];
BEGIN
  IF _session IS NULL OR _session !~ '^[a-f0-9]{64}$' OR _chat IS NULL OR _chat !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
  SELECT * INTO s FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(_session) AND last_seen_at > now() - interval '30 minutes' FOR UPDATE;
  IF s.id IS NULL THEN RETURN false; END IF;
  SELECT * INTO c FROM public.vehicle_chats WHERE secret_hash = public.lot_guest_hash(_chat) AND expires_at > now();
  IF c.id IS NULL OR c.dealership_id <> s.dealership_id OR s.questions >= 200 THEN RETURN false; END IF;
  SELECT coalesce(array_agg(DISTINCT x), '{}') INTO t FROM unnest(coalesce(_topics, '{}')) x WHERE x IN ('price','payment','trade','test_drive','availability','features','financing');
  INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id, detail) VALUES (s.id, s.dealership_id, 'exchange', c.vehicle_id, jsonb_build_object('chat', c.id, 'topics', to_jsonb(t)));
  UPDATE public.lot_guest_sessions SET questions = questions + 1, last_seen_at = now() WHERE id = s.id;
  RETURN true;
END $$;

-- Public: the guest turns tracking off. Their unidentified visit history at this store is erased.
CREATE FUNCTION public.lot_guest_opt_out(_session text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.lot_guest_sessions;
BEGIN
  IF _session IS NULL OR _session !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
  SELECT * INTO s FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(_session) FOR UPDATE;
  IF s.id IS NULL THEN RETURN false; END IF;
  IF s.device_hash IS NOT NULL THEN
    DELETE FROM public.lot_guest_sessions x WHERE x.dealership_id = s.dealership_id AND x.device_hash = s.device_hash AND x.customer_id IS NULL AND x.id <> s.id;
    UPDATE public.lot_guest_sessions x SET device_hash = NULL, device_expires_at = NULL WHERE x.dealership_id = s.dealership_id AND x.device_hash = s.device_hash;
  END IF;
  DELETE FROM public.lot_guest_sessions WHERE id = s.id AND customer_id IS NULL;
  RETURN true;
END $$;

-- Verified shoppers only: attach this visit and its chat to one lead at this store, once.
-- Returns nothing about any existing record, so a guest never learns whether the store already knew that email.
CREATE FUNCTION public.lot_guest_attach(_session text, _chat text, _first_name text, _phone text, _marketing boolean, _action text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); em text; s public.lot_guest_sessions; c public.vehicle_chats; cust uuid; conv uuid; owner_id uuid; line jsonb; fresh boolean := false;
  nm text := left(btrim(coalesce(_first_name, '')), 80); ph text := nullif(btrim(coalesce(_phone, '')), '');
  act text := CASE WHEN _action IN ('salesperson','test_drive','price','availability') THEN _action ELSE 'none' END;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email first' USING ERRCODE = '42501'; END IF;
  SELECT lower(u.email) INTO em FROM auth.users u WHERE u.id = uid AND u.email_confirmed_at IS NOT NULL AND coalesce(u.is_anonymous, false) = false;
  IF em IS NULL THEN RAISE EXCEPTION 'Verify your email first' USING ERRCODE = '42501'; END IF;
  IF _session IS NULL OR _session !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'This visit expired. Please scan again'; END IF;
  SELECT * INTO s FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(_session) FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'This visit expired. Please scan again'; END IF;
  IF s.customer_id IS NOT NULL OR s.verified_user_id IS NOT NULL THEN
    IF s.verified_user_id = uid THEN RETURN jsonb_build_object('saved', true); END IF;
    RAISE EXCEPTION 'This visit was already saved' USING ERRCODE = '42501';
  END IF;
  IF length(nm) < 1 THEN RAISE EXCEPTION 'Enter your first name'; END IF;
  IF ph IS NOT NULL AND length(regexp_replace(ph, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15 THEN RAISE EXCEPTION 'Enter a valid phone number or leave it blank'; END IF;
  IF (SELECT count(*) FROM public.lot_guest_sessions x WHERE x.verified_user_id = uid AND x.identified_at > now() - interval '1 hour') >= 10 THEN RAISE EXCEPTION 'Too many requests. Please try again later'; END IF;
  SELECT user_id INTO owner_id FROM public.memberships WHERE dealership_id = s.dealership_id AND active AND role = any(public.dealership_role_group('manager')) ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END, created_at LIMIT 1;
  IF owner_id IS NULL THEN RAISE EXCEPTION 'The dealership team is not set up yet'; END IF;
  -- The email is verified, so the same store's existing lead is reused (never changed, never shown back).
  SELECT id INTO cust FROM public.customers WHERE dealership_id = s.dealership_id AND lower(email) = em ORDER BY created_at LIMIT 1;
  IF cust IS NULL THEN
    INSERT INTO public.customers(dealership_id, first_name, email, phone, source, inquiry_source, vehicle_id, created_by, assigned_to, contact_consent_at)
    VALUES (s.dealership_id, nm, em, left(ph, 40), 'qr_scan',
      CASE s.source WHEN 'vehicle_qr' THEN 'vehicle QR · guest mode' WHEN 'showroom_qr' THEN 'showroom QR · guest mode' ELSE 'lanyard QR · guest mode' END,
      s.last_vehicle_id, owner_id, CASE WHEN s.salesperson_id IS NOT NULL AND public.is_member(s.salesperson_id, s.dealership_id) THEN s.salesperson_id END, now())
    RETURNING id INTO cust;
    fresh := true;
  END IF;
  IF _chat IS NOT NULL AND _chat ~ '^[a-f0-9]{64}$' THEN
    SELECT * INTO c FROM public.vehicle_chats WHERE secret_hash = public.lot_guest_hash(_chat) AND expires_at > now() AND dealership_id = s.dealership_id FOR UPDATE;
  END IF;
  IF c.id IS NOT NULL AND c.conversation_id IS NOT NULL THEN
    IF c.customer_id = cust THEN conv := c.conversation_id; END IF;
  ELSE
    INSERT INTO public.conversations(dealership_id, customer_id, channel, handler, created_by, assigned_to, vehicle_id)
      SELECT s.dealership_id, cust, 'web_chat', 'dave', owner_id, x.assigned_to, coalesce(c.vehicle_id, s.last_vehicle_id) FROM public.customers x WHERE x.id = cust RETURNING id INTO conv;
    IF c.id IS NOT NULL THEN
      FOR line IN SELECT value FROM jsonb_array_elements(c.transcript) LOOP
        INSERT INTO public.conversation_messages(dealership_id, conversation_id, kind, body, author_id)
        VALUES (s.dealership_id, conv, CASE WHEN line->>'role' = 'customer' THEN 'customer' ELSE 'dave' END, left(line->>'body', 4000), NULL);
      END LOOP;
      UPDATE public.vehicle_chats SET customer_id = cust, conversation_id = conv, contact_email = em, consumer_user_id = uid WHERE id = c.id;
    END IF;
    INSERT INTO public.conversation_messages(dealership_id, conversation_id, kind, body, author_id) VALUES (s.dealership_id, conv, 'note', left(
      'Guest mode: this shopper browsed as a guest, then verified their email by code and saved the conversation. First name given: ' || nm ||
      CASE WHEN ph IS NULL THEN '. No phone given' ELSE '. Phone given: ' || left(ph, 40) || ' (not verified)' END ||
      CASE WHEN coalesce(_marketing, false) THEN '. Opted in to marketing messages (separate choice)' ELSE '. Did not opt in to marketing messages' END ||
      '. Pending request: ' || CASE act WHEN 'salesperson' THEN 'asked for a salesperson on the lot' WHEN 'test_drive' THEN 'test drive (NOT booked; staff must confirm)' WHEN 'price' THEN 'personal price or payment details' WHEN 'availability' THEN 'hold or availability check (NOT confirmed)' ELSE 'none' END ||
      '. Visit number ' || s.visit_number || ' from this browser.', 4000), NULL);
  END IF;
  IF coalesce(_marketing, false) THEN
    INSERT INTO public.followup_consents(dealership_id, customer_id, channel, status, source, recorded_by)
    VALUES (s.dealership_id, cust, 'email', 'granted', 'Guest mode save form: separate marketing opt-in by the verified email owner', NULL);
  END IF;
  UPDATE public.lot_guest_sessions SET customer_id = cust, conversation_id = conv, verified_user_id = uid, identified_at = now(), last_seen_at = now() WHERE id = s.id;
  -- Earlier visits from the same browser token at this store join the same lead.
  IF s.device_hash IS NOT NULL THEN
    UPDATE public.lot_guest_sessions x SET customer_id = cust, identified_at = now() WHERE x.dealership_id = s.dealership_id AND x.device_hash = s.device_hash AND x.customer_id IS NULL AND x.id <> s.id;
  END IF;
  INSERT INTO public.lot_guest_events(session_id, dealership_id, kind, vehicle_id, detail) VALUES (s.id, s.dealership_id, 'identified', s.last_vehicle_id, jsonb_build_object('action', act, 'new_lead', fresh));
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (s.dealership_id, NULL, 'lot_guest.attached', 'customers', cust, jsonb_build_object('session', s.id, 'source', s.source, 'new_lead', fresh, 'marketing', coalesce(_marketing, false), 'action', act));
  RETURN jsonb_build_object('saved', true);
END $$;

-- Managers: gate mode and how many completed replies a guest gets per kind of QR link.
CREATE FUNCTION public.lot_guest_settings_save(_dealership uuid, _mode text, _limits jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k text; clean jsonb := '{}'::jsonb; n integer;
BEGIN
  IF NOT public.lot_traffic_can_view(_dealership) THEN RAISE EXCEPTION 'Only a manager or administrator can change guest settings' USING ERRCODE = '42501'; END IF;
  IF _mode NOT IN ('strict','progressive','open') THEN RAISE EXCEPTION 'Choose strict, progressive or open'; END IF;
  FOREACH k IN ARRAY ARRAY['vehicle_qr','showroom_qr','lanyard_qr'] LOOP
    IF coalesce(_limits->>k, '') !~ '^[0-9]{1,2}$' THEN RAISE EXCEPTION 'Each limit must be a whole number from 1 to 30'; END IF;
    n := (_limits->>k)::int;
    IF n < 1 OR n > 30 THEN RAISE EXCEPTION 'Each limit must be a whole number from 1 to 30'; END IF;
    clean := clean || jsonb_build_object(k, n);
  END LOOP;
  INSERT INTO public.lot_guest_settings(dealership_id, mode, limits, updated_by, updated_at) VALUES (_dealership, _mode, clean, auth.uid(), now())
    ON CONFLICT (dealership_id) DO UPDATE SET mode = excluded.mode, limits = excluded.limits, updated_by = excluded.updated_by, updated_at = now();
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (_dealership, auth.uid(), 'lot_guest.settings', 'dealership', _dealership, jsonb_build_object('mode', _mode, 'limits', clean));
END $$;

-- Managers: totals, funnel and top vehicles for a period, counted in the database.
CREATE FUNCTION public.lot_traffic_summary(_dealership uuid, _from timestamptz, _to timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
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
    'top_vehicles', coalesce((SELECT jsonb_agg(row_to_json(y)) FROM (
        SELECT e.vehicle_id AS id, count(DISTINCT e.session_id) AS guests, count(*) FILTER (WHERE e.kind = 'exchange') AS questions,
          max(trim(concat_ws(' ', v.year::text, v.make, v.model, v.trim_level))) AS title, max(v.stock_number) AS stock, max(v.vin) AS vin
        FROM public.lot_guest_events e JOIN s ON s.id = e.session_id LEFT JOIN public.vehicles v ON v.id = e.vehicle_id AND v.dealership_id = _dealership
        WHERE e.vehicle_id IS NOT NULL GROUP BY e.vehicle_id ORDER BY 2 DESC, 3 DESC, 1 LIMIT 10) y), '[]'::jsonb)
  ) INTO out FROM s;
  RETURN out;
END $$;

REVOKE ALL ON FUNCTION public.lot_traffic_can_view(uuid), public.lot_guest_hash(text), public.lot_guest_secret(), public.lot_guest_resolve(text, text), public.lot_guest_limit(uuid, text),
  public.lot_guest_policy(text, text), public.lot_guest_open(text, text, text, text, text), public.lot_guest_ping(text, integer), public.lot_guest_track(text, text),
  public.lot_guest_exchange(text, text, text[]), public.lot_guest_opt_out(text), public.lot_guest_attach(text, text, text, text, boolean, text),
  public.lot_guest_settings_save(uuid, text, jsonb), public.lot_traffic_summary(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lot_guest_policy(text, text), public.lot_guest_open(text, text, text, text, text), public.lot_guest_ping(text, integer), public.lot_guest_track(text, text),
  public.lot_guest_exchange(text, text, text[]), public.lot_guest_opt_out(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.lot_traffic_can_view(uuid), public.lot_guest_attach(text, text, text, text, boolean, text), public.lot_guest_settings_save(uuid, text, jsonb),
  public.lot_traffic_summary(uuid, timestamptz, timestamptz) TO authenticated, service_role;
