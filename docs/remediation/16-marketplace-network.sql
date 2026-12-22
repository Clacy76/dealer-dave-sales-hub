-- DealerIQ Marketplace network. PROPOSAL ONLY: not applied to any database. Additive: new tables and functions, no change to an existing table,
-- policy, role or function. Release also needs MARKETPLACE_NETWORK_READY in src/lib/release-gates.ts.
-- Every table is closed to browsers (row security on, no policy, no grant); all reads and writes go through the checked functions below.
-- Verified by tests/sql/network_local_test.sh with src/lib/network/network.fixture.sql on a throwaway PostgreSQL.

-- Employer and lender organizations. The enrolling contact's email stays in the sign-in system; it is not copied here.
CREATE TABLE public.network_orgs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('employer','lender')),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 80),
  contact_role text NOT NULL CHECK (length(btrim(contact_role)) BETWEEN 2 AND 80),
  contact_user uuid NOT NULL,
  size_band text CHECK (size_band IN ('10-19','20+')),
  apply_url text CHECK (apply_url IS NULL OR (length(apply_url) <= 300 AND apply_url ~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]]*)?$')),
  terms_version text NOT NULL CHECK (length(terms_version) BETWEEN 1 AND 40),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revoked')),
  code text UNIQUE CHECK (code IS NULL OR code ~ '^[a-f0-9]{20}$'),
  reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'employer' OR size_band IS NOT NULL),
  CHECK (kind = 'lender' OR apply_url IS NULL),
  UNIQUE (contact_user, kind, name)
);
-- Which organization's link a verified shopper arrived through. One per shopper, first valid link wins. Never listed to anyone.
CREATE TABLE public.network_attributions (
  user_id uuid PRIMARY KEY, org_id uuid NOT NULL REFERENCES public.network_orgs(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX network_attributions_org ON public.network_attributions(org_id);

-- A dealership's own marketplace participation. A capability of the store, not a role: it grants nothing in any other module.
CREATE TABLE public.network_dealers (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'off' CHECK (status IN ('off','active','withdrawn')),
  display_consent_at timestamptz, consent_by uuid, withdrawn_at timestamptz,
  accepts_requests boolean NOT NULL DEFAULT false,
  outside_financing text NOT NULL DEFAULT 'unknown' CHECK (outside_financing IN ('yes','no','unknown')),
  methods text[] NOT NULL DEFAULT '{}' CHECK (methods <@ ARRAY['cash','credit_union','outside_lender','dealer_financing']),
  cu_friendly boolean NOT NULL DEFAULT false, alt_financing boolean NOT NULL DEFAULT false,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free')),
  monthly_cap integer NOT NULL DEFAULT 10 CHECK (monthly_cap BETWEEN 0 AND 1000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'active' OR display_consent_at IS NOT NULL)
);
-- Marketplace listing reference -> this platform's vehicle. Written only by a later, separately approved server-side sync; empty by default.
CREATE TABLE public.network_listing_map (
  listing_ref text PRIMARY KEY CHECK (listing_ref ~ '^[A-Za-z0-9_-]{6,64}$'),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE public.network_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, idem text NOT NULL CHECK (idem ~ '^[a-z0-9-]{8,64}$'),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','selected','withdrawn')),
  financing text NOT NULL CHECK (financing IN ('cash','dealer','credit_union','undecided')),
  timing text NOT NULL CHECK (timing IN ('this_week','this_month','later')),
  term integer CHECK (term IN (48,60,72)), down numeric NOT NULL DEFAULT 0 CHECK (down BETWEEN 0 AND 1000000),
  budget_payment numeric CHECK (budget_payment BETWEEN 0 AND 100000), trade jsonb, alt_ok boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  UNIQUE (user_id, idem)
);
CREATE INDEX network_requests_user ON public.network_requests(user_id, created_at DESC);
-- One row per (request, exact vehicle) sent to the store that owns the vehicle.
CREATE TABLE public.network_request_dealers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL REFERENCES public.network_requests(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE, vehicle_id uuid NOT NULL, vehicle_token text NOT NULL,
  title text NOT NULL, stock text, vin text,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','offered','countered','passed','selected','closed')),
  contact_shared_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, vehicle_id)
);
CREATE INDEX network_rd_dealer ON public.network_request_dealers(dealership_id, created_at DESC);
-- Immutable dealer answers. The newest one per request row is the one the shopper can choose.
CREATE TABLE public.network_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seq bigint GENERATED ALWAYS AS IDENTITY, rd_id uuid NOT NULL REFERENCES public.network_request_dealers(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('offer','counter')),
  vehicle_id uuid NOT NULL, title text NOT NULL, stock text,
  price numeric NOT NULL CHECK (price > 0), fees numeric NOT NULL CHECK (fees >= 0), tax numeric NOT NULL CHECK (tax >= 0),
  protection text, protection_price numeric NOT NULL DEFAULT 0 CHECK (protection_price >= 0), otd numeric NOT NULL,
  down numeric NOT NULL DEFAULT 0 CHECK (down >= 0), trade_allowance numeric CHECK (trade_allowance >= 0),
  funding text NOT NULL CHECK (funding IN ('dealer','cash','credit_union','outside_lender')),
  term integer CHECK (term BETWEEN 12 AND 96), apr numeric CHECK (apr BETWEEN 0 AND 36),
  conditions text NOT NULL DEFAULT '' CHECK (length(conditions) <= 600), expires_on date NOT NULL,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((funding = 'dealer') = (apr IS NOT NULL AND term IS NOT NULL))
);
CREATE INDEX network_offers_rd ON public.network_offers(rd_id, seq DESC);
-- Messages that would be emailed later. Nothing reads or sends these yet: every row is held.
CREATE TABLE public.network_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK (kind IN ('request_sent','offer_ready','offer_selected')),
  dealership_id uuid, user_id uuid, ref uuid NOT NULL, dedupe text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'held' CHECK (status = 'held'), created_at timestamptz NOT NULL DEFAULT now());

ALTER TABLE public.network_orgs ENABLE ROW LEVEL SECURITY; ALTER TABLE public.network_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.network_dealers ENABLE ROW LEVEL SECURITY; ALTER TABLE public.network_listing_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.network_requests ENABLE ROW LEVEL SECURITY; ALTER TABLE public.network_request_dealers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.network_offers ENABLE ROW LEVEL SECURITY; ALTER TABLE public.network_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.network_orgs, public.network_attributions, public.network_dealers, public.network_listing_map, public.network_requests,
  public.network_request_dealers, public.network_offers, public.network_outbox FROM PUBLIC, anon, authenticated;

-- A vehicle may be shown or requested only while its own store has consented and is active, and the car is on the store's current public inventory.
CREATE FUNCTION public.network_vehicle_ok(_vehicle uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM vehicles v JOIN dealerships d ON d.id = v.dealership_id JOIN network_dealers n ON n.dealership_id = v.dealership_id
    WHERE v.id = _vehicle AND d.deleted_at IS NULL AND v.status = 'available' AND v.public_visible AND v.missing_since IS NULL
      AND n.status = 'active' AND n.display_consent_at IS NOT NULL) $$;
CREATE FUNCTION public.network_used(_d uuid, _except uuid DEFAULT NULL) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(DISTINCT request_id)::int FROM network_request_dealers
   WHERE dealership_id = _d AND created_at >= date_trunc('month', now()) AND (_except IS NULL OR request_id <> _except) $$;
CREATE FUNCTION public.network_manager(_d uuid) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR _d IS NULL OR NOT is_dealer_manager(auth.uid(), _d) THEN RAISE EXCEPTION 'Not available for this dealership' USING ERRCODE = '42501'; END IF;
  RETURN auth.uid();
END $$;

-- ORGANIZATIONS ---------------------------------------------------------------------------------------------------------
-- Enrollment by a verified account only; always pending. Nothing is approved from a link, an email domain or a website address.
CREATE FUNCTION public.network_org_enroll(_kind text, _name text, _contact_name text, _contact_role text, _size_band text, _apply_url text, _attest boolean, _terms text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper(); new_id uuid; nm text := btrim(coalesce(_name, ''));
BEGIN
  IF _attest IS NOT TRUE THEN RAISE EXCEPTION 'Confirm you are authorized to enroll this organization'; END IF;
  IF _kind = 'employer' AND coalesce(_size_band, '') NOT IN ('10-19','20+') THEN RAISE EXCEPTION 'The employer network is for organizations with 10 or more employees'; END IF;
  IF (SELECT count(*) FROM network_orgs WHERE contact_user = uid AND status = 'pending') >= 3 THEN RAISE EXCEPTION 'You already have enrollments waiting for review'; END IF;
  INSERT INTO network_orgs(kind, name, contact_name, contact_role, contact_user, size_band, apply_url, terms_version)
    VALUES (_kind, nm, btrim(_contact_name), btrim(_contact_role), uid, CASE WHEN _kind = 'employer' THEN _size_band END, CASE WHEN _kind = 'lender' THEN nullif(btrim(coalesce(_apply_url, '')), '') END, _terms)
    ON CONFLICT (contact_user, kind, name) DO NOTHING RETURNING id INTO new_id;
  IF new_id IS NULL THEN SELECT id INTO new_id FROM network_orgs WHERE contact_user = uid AND kind = _kind AND name = nm; END IF;
  RETURN new_id;
END $$;
-- The enrolling contact's own organizations, with totals only. Small totals are withheld so no individual can be picked out.
CREATE FUNCTION public.network_org_mine() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper();
BEGIN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'name', o.name, 'status', o.status,
      'code', CASE WHEN o.status = 'approved' THEN o.code END,
      'signups', CASE WHEN s.n >= 5 THEN s.n END, 'requests', CASE WHEN s.n >= 5 AND s.r >= 5 THEN s.r END) ORDER BY o.created_at)
    FROM network_orgs o CROSS JOIN LATERAL (SELECT count(*)::int AS n, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM network_requests q WHERE q.user_id = a.user_id))::int AS r
      FROM network_attributions a WHERE a.org_id = o.id) s WHERE o.contact_user = uid), '[]'::jsonb);
END $$;
CREATE FUNCTION public.network_org_queue() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM platform_require_admin();
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'name', o.name, 'status', o.status, 'contact_name', o.contact_name, 'contact_role', o.contact_role,
      'contact_email', u.email, 'size_band', o.size_band, 'apply_url', o.apply_url, 'created_at', o.created_at) ORDER BY (o.status = 'pending') DESC, o.created_at DESC)
    FROM network_orgs o LEFT JOIN auth.users u ON u.id = o.contact_user), '[]'::jsonb);
END $$;
-- Approve issues a fresh opaque link code; reject or revoke removes it, so an old link stops working at once.
CREATE FUNCTION public.network_org_review(_id uuid, _decision text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin uuid := platform_require_admin(); st text;
BEGIN
  IF _decision NOT IN ('approve','reject','revoke') THEN RAISE EXCEPTION 'Unknown decision'; END IF;
  st := CASE _decision WHEN 'approve' THEN 'approved' WHEN 'reject' THEN 'rejected' ELSE 'revoked' END;
  UPDATE network_orgs SET status = st, reviewed_by = admin, reviewed_at = now(),
    code = CASE WHEN st = 'approved' THEN coalesce(CASE WHEN status = 'approved' THEN code END, left(replace(gen_random_uuid()::text, '-', ''), 20)) END
   WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Organization not found'; END IF;
  INSERT INTO audit_events(actor_id, action, entity, entity_id, details) VALUES (admin, 'network.org_' || _decision, 'network_orgs', _id, '{}');
  RETURN st;
END $$;
-- Public: what a link code stands for. Only an approved organization answers; a lender's own apply address is returned for the visitor to open themselves.
CREATE FUNCTION public.network_code_info(_code text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('kind', kind, 'name', name, 'apply_url', apply_url) FROM network_orgs WHERE _code ~ '^[a-f0-9]{20}$' AND code = _code AND status = 'approved' $$;
CREATE FUNCTION public.network_attribute(_code text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper(); org uuid;
BEGIN
  SELECT id INTO org FROM network_orgs WHERE _code ~ '^[a-f0-9]{20}$' AND code = _code AND status = 'approved';
  IF org IS NULL THEN RETURN false; END IF;
  INSERT INTO network_attributions(user_id, org_id) VALUES (uid, org) ON CONFLICT DO NOTHING;
  RETURN true;
END $$;

-- DEALERS ---------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.network_dealer_get(_d uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE n network_dealers; used int;
BEGIN
  PERFORM network_manager(_d);
  SELECT * INTO n FROM network_dealers WHERE dealership_id = _d;
  used := network_used(_d);
  RETURN jsonb_build_object('status', coalesce(n.status, 'off'), 'consent_at', n.display_consent_at, 'accepts_requests', coalesce(n.accepts_requests, false),
    'outside_financing', coalesce(n.outside_financing, 'unknown'), 'methods', to_jsonb(coalesce(n.methods, '{}')), 'cu_friendly', coalesce(n.cu_friendly, false),
    'alt_financing', coalesce(n.alt_financing, false), 'plan', coalesce(n.plan, 'free'), 'cap', coalesce(n.monthly_cap, 10), 'used', used,
    'listed', (SELECT count(*)::int FROM vehicles v WHERE v.dealership_id = _d AND network_vehicle_ok(v.id)));
END $$;
-- A store manager with a verified email turns participation on (with explicit display consent) or withdraws. The cap is not theirs to change.
CREATE FUNCTION public.network_dealer_save(_d uuid, _s jsonb) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := network_manager(_d); joining boolean := (_s->>'participate')::boolean IS TRUE; m text[];
BEGIN
  PERFORM garage_shopper();
  IF joining AND (_s->>'consent')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Confirm the dealership is authorized to display this inventory'; END IF;
  SELECT coalesce(array_agg(x), '{}') INTO m FROM jsonb_array_elements_text(coalesce(_s->'methods', '[]'::jsonb)) x;
  INSERT INTO network_dealers(dealership_id) VALUES (_d) ON CONFLICT DO NOTHING;
  UPDATE network_dealers SET
    status = CASE WHEN joining THEN 'active' WHEN status = 'active' THEN 'withdrawn' ELSE status END,
    display_consent_at = CASE WHEN joining THEN coalesce(display_consent_at, now()) END, consent_by = CASE WHEN joining THEN coalesce(consent_by, uid) END,
    withdrawn_at = CASE WHEN joining THEN NULL WHEN status = 'active' THEN now() ELSE withdrawn_at END,
    accepts_requests = joining AND (_s->>'accepts_requests')::boolean IS TRUE,
    outside_financing = coalesce(_s->>'outside_financing', 'unknown'), methods = m,
    cu_friendly = (_s->>'cu_friendly')::boolean IS TRUE, alt_financing = (_s->>'alt_financing')::boolean IS TRUE, updated_at = now()
   WHERE dealership_id = _d;
  INSERT INTO audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (_d, uid, CASE WHEN joining THEN 'network.participation_on' ELSE 'network.participation_off' END, 'network_dealers', _d, '{}');
  RETURN (SELECT status FROM network_dealers WHERE dealership_id = _d);
END $$;
CREATE FUNCTION public.network_dealer_cap(_d uuid, _cap integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin uuid := platform_require_admin();
BEGIN
  UPDATE network_dealers SET monthly_cap = _cap, updated_at = now() WHERE dealership_id = _d;
  IF NOT FOUND THEN RAISE EXCEPTION 'This dealership has not joined the marketplace'; END IF;
  INSERT INTO audit_events(dealership_id, actor_id, action, entity, entity_id, details) VALUES (_d, admin, 'network.cap', 'network_dealers', _d, jsonb_build_object('cap', _cap));
  RETURN _cap;
END $$;
-- Public bridge lookup: an authorized vehicle by its permanent public token, or by a mapped marketplace listing reference. Anything else answers nothing.
CREATE FUNCTION public.network_vehicle_ref(_token text, _listing text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('token', v.public_token, 'title', nullif(btrim(concat_ws(' ', v.year::text, v.make, v.model)), ''), 'dealer', d.name)
    FROM vehicles v JOIN dealerships d ON d.id = v.dealership_id
   WHERE network_vehicle_ok(v.id) AND ((_token ~ '^[a-z0-9]{8,32}$' AND v.public_token = _token)
      OR (_token IS NULL AND _listing ~ '^[A-Za-z0-9_-]{6,64}$' AND v.id = (SELECT vehicle_id FROM network_listing_map WHERE listing_ref = _listing)))
   LIMIT 1 $$;
-- Shown only to a shopper who asks: stores that say they offer in-house or alternative financing. Never chosen for a shopper from any credit information.
CREATE FUNCTION public.network_alt_dealers() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM garage_shopper();
  RETURN coalesce((SELECT jsonb_agg(d.name ORDER BY d.name) FROM network_dealers n JOIN dealerships d ON d.id = n.dealership_id
    WHERE n.status = 'active' AND n.alt_financing AND d.deleted_at IS NULL), '[]'::jsonb);
END $$;

-- REQUESTS --------------------------------------------------------------------------------------------------------------
-- The shopper's own confirmed request for cars already in their garage. Each car goes only to the store that owns it, and only while that
-- store participates, accepts requests, still lists the car and has room this month. No name, email or phone is stored on the request.
CREATE FUNCTION public.network_request_send(_idem text, _tokens text[], _prefs jsonb, _confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper(); req uuid; t text; g record; n network_dealers; results jsonb := '[]'; ok jsonb := '[]'; rd uuid; e jsonb; tr jsonb;
BEGIN
  IF _confirm IS NOT TRUE THEN RAISE EXCEPTION 'Confirm before sending your request'; END IF;
  IF _idem IS NULL OR _idem !~ '^[a-z0-9-]{8,64}$' THEN RAISE EXCEPTION 'Request could not be sent'; END IF;
  SELECT id INTO req FROM network_requests WHERE user_id = uid AND idem = _idem;
  IF req IS NOT NULL THEN RETURN jsonb_build_object('request', req, 'repeat', true, 'results', '[]'::jsonb); END IF;
  IF _tokens IS NULL OR cardinality(_tokens) NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'Choose one to five saved cars'; END IF;
  IF (SELECT count(*) FROM network_requests WHERE user_id = uid AND status = 'open' AND expires_at > now()) >= 3 THEN RAISE EXCEPTION 'You already have three open requests'; END IF;
  FOR t IN SELECT DISTINCT x FROM unnest(_tokens) x LOOP
    SELECT s.vehicle_id, s.dealership_id, v.vin, v.stock_number, nullif(btrim(concat_ws(' ', v.year::text, v.make, v.model, v.trim_level)), '') AS title INTO g
      FROM shopper_garage_vehicles s JOIN vehicles v ON v.id = s.vehicle_id WHERE s.user_id = uid AND s.vehicle_token = t;
    IF g.vehicle_id IS NULL THEN results := results || jsonb_build_object('token', t, 'sent', false, 'reason', 'not_saved'); CONTINUE; END IF;
    SELECT * INTO n FROM network_dealers WHERE dealership_id = g.dealership_id FOR UPDATE;
    IF NOT network_vehicle_ok(g.vehicle_id) THEN results := results || jsonb_build_object('token', t, 'sent', false, 'reason', 'not_available'); CONTINUE; END IF;
    IF NOT n.accepts_requests THEN results := results || jsonb_build_object('token', t, 'sent', false, 'reason', 'no_requests'); CONTINUE; END IF;
    IF network_used(g.dealership_id) >= n.monthly_cap AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(ok) o WHERE o->>'d' = g.dealership_id::text) THEN
      results := results || jsonb_build_object('token', t, 'sent', false, 'reason', 'dealer_full'); CONTINUE; END IF;
    ok := ok || jsonb_build_object('token', t, 'v', g.vehicle_id, 'd', g.dealership_id, 'title', coalesce(g.title, 'Vehicle'), 'stock', g.stock_number, 'vin', g.vin);
  END LOOP;
  IF jsonb_array_length(ok) = 0 THEN RETURN jsonb_build_object('request', NULL, 'repeat', false, 'results', results); END IF;
  -- Only the named, non-identifying fields are kept; anything else in the input is dropped.
  tr := CASE WHEN jsonb_typeof(_prefs->'trade') = 'object' THEN jsonb_strip_nulls(jsonb_build_object('year', (_prefs->'trade'->>'year')::int, 'make', left(_prefs->'trade'->>'make', 40),
    'model', left(_prefs->'trade'->>'model', 40), 'payoff', (_prefs->'trade'->>'payoff')::numeric)) END;
  INSERT INTO network_requests(user_id, idem, financing, timing, term, down, budget_payment, trade, alt_ok)
    VALUES (uid, _idem, _prefs->>'financing', _prefs->>'timing', CASE WHEN _prefs->>'financing' = 'cash' THEN NULL ELSE (_prefs->>'term')::int END,
      coalesce((_prefs->>'down')::numeric, 0), (_prefs->>'budget_payment')::numeric, tr, (_prefs->>'alt_ok')::boolean IS TRUE) RETURNING id INTO req;
  FOR e IN SELECT * FROM jsonb_array_elements(ok) LOOP
    INSERT INTO network_request_dealers(request_id, dealership_id, vehicle_id, vehicle_token, title, stock, vin)
      VALUES (req, (e->>'d')::uuid, (e->>'v')::uuid, e->>'token', left(e->>'title', 200), left(e->>'stock', 60), e->>'vin') RETURNING id INTO rd;
    PERFORM alert_send((e->>'d')::uuid, alert_managers((e->>'d')::uuid), 'manager_task', 'normal', 'New marketplace request', left(e->>'title', 200),
      '/d/' || (e->>'d') || '/marketplace', 'network_request', rd, 'network:' || rd);
    INSERT INTO network_outbox(kind, dealership_id, ref, dedupe) VALUES ('request_sent', (e->>'d')::uuid, rd, 'request:' || rd) ON CONFLICT DO NOTHING;
    results := results || jsonb_build_object('token', e->>'token', 'sent', true);
  END LOOP;
  RETURN jsonb_build_object('request', req, 'repeat', false, 'results', results);
END $$;

CREATE FUNCTION public.network_offer_json(o public.network_offers) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('id', o.id, 'kind', o.kind, 'title', o.title, 'stock', o.stock, 'price', o.price, 'fees', o.fees, 'tax', o.tax, 'protection', o.protection,
    'protection_price', o.protection_price, 'otd', o.otd, 'down', o.down, 'trade_allowance', o.trade_allowance, 'funding', o.funding, 'term', o.term, 'apr', o.apr,
    'conditions', o.conditions, 'expires_on', o.expires_on, 'expired', o.expires_on < current_date, 'created_at', o.created_at) $$;

-- The shopper's own requests with each store's newest answer. No other shopper's rows, and no other store's view of them.
CREATE FUNCTION public.network_my_requests() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper();
BEGIN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', q.id, 'status', CASE WHEN q.status = 'open' AND q.expires_at <= now() THEN 'expired' ELSE q.status END,
      'financing', q.financing, 'term', q.term, 'down', q.down, 'budget_payment', q.budget_payment, 'created_at', q.created_at,
      'rows', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'dealer', d.name, 'title', r.title, 'stock', r.stock, 'token', r.vehicle_token, 'status', r.status,
          'offer', (SELECT network_offer_json(o) FROM network_offers o WHERE o.rd_id = r.id ORDER BY o.seq DESC LIMIT 1)) ORDER BY r.created_at, r.id), '[]'::jsonb)
        FROM network_request_dealers r JOIN dealerships d ON d.id = r.dealership_id WHERE r.request_id = q.id)) ORDER BY q.created_at DESC)
    FROM network_requests q WHERE q.user_id = uid), '[]'::jsonb);
END $$;
-- One store's own inbox. The shopper's name and email appear only on a row the shopper selected and agreed to share.
CREATE FUNCTION public.network_inbox(_d uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM network_manager(_d);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'created_at', r.created_at, 'title', r.title, 'stock', r.stock, 'vin', r.vin,
      'status', CASE WHEN r.status IN ('sent','offered','countered') AND (q.status <> 'open' OR q.expires_at <= now()) THEN 'closed' ELSE r.status END,
      'financing', q.financing, 'timing', q.timing, 'term', q.term, 'down', q.down, 'budget_payment', q.budget_payment, 'trade', q.trade,
      'offers', (SELECT coalesce(jsonb_agg(network_offer_json(o) ORDER BY o.seq DESC), '[]'::jsonb) FROM network_offers o WHERE o.rd_id = r.id),
      'contact', CASE WHEN r.status = 'selected' AND r.contact_shared_at IS NOT NULL THEN
        (SELECT jsonb_build_object('name', p.full_name, 'email', u.email) FROM auth.users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = q.user_id) END) ORDER BY r.created_at DESC)
    FROM network_request_dealers r JOIN network_requests q ON q.id = r.request_id WHERE r.dealership_id = _d AND r.created_at > now() - interval '120 days'), '[]'::jsonb);
END $$;
-- A manager's answer on their own store's row: an itemized offer, a counter (optionally another of the store's own listed cars), or a pass.
-- The out-the-door total is added here, never taken from the caller. Requests already received stay answerable after a cap change or withdrawal.
CREATE FUNCTION public.network_respond(_rd uuid, _action text, _t jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r network_request_dealers; q network_requests; uid uuid; v record; new_id uuid; fund text := _t->>'funding'; pp numeric := coalesce((_t->>'protection_price')::numeric, 0);
BEGIN
  SELECT * INTO r FROM network_request_dealers WHERE id = _rd FOR UPDATE;
  uid := network_manager(r.dealership_id);
  SELECT * INTO q FROM network_requests WHERE id = r.request_id;
  IF r.status NOT IN ('sent','offered','countered') OR q.status <> 'open' OR q.expires_at <= now() THEN RAISE EXCEPTION 'This request is closed'; END IF;
  IF _action = 'pass' THEN UPDATE network_request_dealers SET status = 'passed' WHERE id = _rd; RETURN NULL; END IF;
  IF _action NOT IN ('offer','counter') THEN RAISE EXCEPTION 'Unknown answer'; END IF;
  IF _action = 'counter' AND nullif(_t->>'stock', '') IS NOT NULL THEN
    SELECT x.id, x.stock_number, nullif(btrim(concat_ws(' ', x.year::text, x.make, x.model, x.trim_level)), '') AS title INTO v FROM vehicles x
      WHERE x.dealership_id = r.dealership_id AND x.stock_number = _t->>'stock' AND network_vehicle_ok(x.id) LIMIT 1;
  ELSE
    SELECT x.id, x.stock_number, r.title AS title INTO v FROM vehicles x WHERE x.id = r.vehicle_id AND x.dealership_id = r.dealership_id AND x.status = 'available' AND x.missing_since IS NULL;
  END IF;
  IF v.id IS NULL THEN RAISE EXCEPTION 'That vehicle is not on your current listed inventory'; END IF;
  IF (_t->>'expires_on')::date NOT BETWEEN current_date AND current_date + 30 THEN RAISE EXCEPTION 'Set an expiration within 30 days'; END IF;
  IF (_t->>'price') IS NULL OR (_t->>'fees') IS NULL OR (_t->>'tax') IS NULL THEN RAISE EXCEPTION 'Enter the price, fees and taxes'; END IF;
  INSERT INTO network_offers(rd_id, dealership_id, kind, vehicle_id, title, stock, price, fees, tax, protection, protection_price, otd, down, trade_allowance, funding, term, apr, conditions, expires_on, created_by)
    VALUES (_rd, r.dealership_id, _action, v.id, left(coalesce(v.title, 'Vehicle'), 200), v.stock_number, (_t->>'price')::numeric, (_t->>'fees')::numeric, (_t->>'tax')::numeric,
      nullif(left(btrim(coalesce(_t->>'protection', '')), 120), ''), pp, (_t->>'price')::numeric + (_t->>'fees')::numeric + (_t->>'tax')::numeric + pp,
      coalesce((_t->>'down')::numeric, 0), (_t->>'trade_allowance')::numeric, fund, CASE WHEN fund = 'dealer' THEN (_t->>'term')::int END, CASE WHEN fund = 'dealer' THEN (_t->>'apr')::numeric END,
      btrim(coalesce(_t->>'conditions', '')), (_t->>'expires_on')::date, uid) RETURNING id INTO new_id;
  UPDATE network_request_dealers SET status = CASE WHEN _action = 'offer' THEN 'offered' ELSE 'countered' END WHERE id = _rd;
  INSERT INTO network_outbox(kind, user_id, ref, dedupe) VALUES ('offer_ready', q.user_id, new_id, 'offer:' || new_id) ON CONFLICT DO NOTHING;
  RETURN new_id;
END $$;
-- The shopper picks one store's newest, unexpired offer and, in the same step, agrees to share their name and email with that store only.
CREATE FUNCTION public.network_select(_offer uuid, _share boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper(); o network_offers; r network_request_dealers; q network_requests;
BEGIN
  SELECT * INTO o FROM network_offers WHERE id = _offer;
  SELECT * INTO r FROM network_request_dealers WHERE id = o.rd_id;
  SELECT * INTO q FROM network_requests WHERE id = r.request_id AND user_id = uid FOR UPDATE;
  IF q.id IS NULL THEN RAISE EXCEPTION 'This offer is not available to you' USING ERRCODE = '42501'; END IF;
  IF q.status = 'selected' AND r.status = 'selected' THEN RETURN true; END IF;
  IF _share IS NOT TRUE THEN RAISE EXCEPTION 'Agree to share your name and email with this dealer to continue'; END IF;
  IF q.status <> 'open' OR r.status NOT IN ('offered','countered') OR o.expires_on < current_date
     OR o.id <> (SELECT x.id FROM network_offers x WHERE x.rd_id = r.id ORDER BY x.seq DESC LIMIT 1) THEN RAISE EXCEPTION 'This offer is no longer available'; END IF;
  UPDATE network_request_dealers SET status = CASE WHEN id = r.id THEN 'selected' ELSE 'closed' END, contact_shared_at = CASE WHEN id = r.id THEN now() END WHERE request_id = q.id;
  UPDATE network_requests SET status = 'selected' WHERE id = q.id;
  PERFORM alert_send(r.dealership_id, alert_managers(r.dealership_id), 'manager_task', 'high', 'Marketplace offer selected', r.title, '/d/' || r.dealership_id || '/marketplace', 'network_request', r.id, 'network-selected:' || r.id);
  INSERT INTO network_outbox(kind, dealership_id, ref, dedupe) VALUES ('offer_selected', r.dealership_id, r.id, 'selected:' || r.id) ON CONFLICT DO NOTHING;
  RETURN true;
END $$;
CREATE FUNCTION public.network_withdraw(_request uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper();
BEGIN
  UPDATE network_requests SET status = 'withdrawn' WHERE id = _request AND user_id = uid AND status = 'open';
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE network_request_dealers SET status = 'closed' WHERE request_id = _request AND status IN ('sent','offered','countered');
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.network_vehicle_ok(uuid), public.network_used(uuid, uuid), public.network_manager(uuid), public.network_offer_json(public.network_offers),
  public.network_org_enroll(text, text, text, text, text, text, boolean, text), public.network_org_mine(), public.network_org_queue(), public.network_org_review(uuid, text),
  public.network_code_info(text), public.network_attribute(text), public.network_dealer_get(uuid), public.network_dealer_save(uuid, jsonb), public.network_dealer_cap(uuid, integer),
  public.network_vehicle_ref(text, text), public.network_alt_dealers(), public.network_request_send(text, text[], jsonb, boolean), public.network_my_requests(),
  public.network_inbox(uuid), public.network_respond(uuid, text, jsonb), public.network_select(uuid, boolean), public.network_withdraw(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.network_org_enroll(text, text, text, text, text, text, boolean, text), public.network_org_mine(), public.network_org_queue(), public.network_org_review(uuid, text),
  public.network_attribute(text), public.network_dealer_get(uuid), public.network_dealer_save(uuid, jsonb), public.network_dealer_cap(uuid, integer), public.network_alt_dealers(),
  public.network_request_send(text, text[], jsonb, boolean), public.network_my_requests(), public.network_inbox(uuid), public.network_respond(uuid, text, jsonb),
  public.network_select(uuid, boolean), public.network_withdraw(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.network_code_info(text), public.network_vehicle_ref(text, text) TO anon, authenticated;
