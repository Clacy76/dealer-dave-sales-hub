-- DealerIQ network: employer enrollment only (owner-approved Dec 23 2026). Additive: two new tables and six functions; no existing table, policy,
-- role or function changes. Lender enrollment, dealer participation, requests, offers, the marketplace bridge and email are NOT in this file and stay unapplied
-- in docs/remediation/16-marketplace-network.sql, which builds on this one.
-- Both tables are closed to browsers (row security on, no policy, no grant); every read and write goes through the checked functions below.
-- Verified by tests/sql/network_local_test.sh with src/lib/network/employer.fixture.sql on a throwaway PostgreSQL.

-- Organizations. The enrolling contact's email stays in the sign-in system; it is not copied here. No employee list is stored, only the reported headcount.
CREATE TABLE public.network_orgs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('employer','lender')),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  employee_count integer CHECK (employee_count BETWEEN 10 AND 5000000),
  contact_name text CHECK (contact_name IS NULL OR length(btrim(contact_name)) BETWEEN 2 AND 80),
  contact_role text CHECK (contact_role IS NULL OR length(btrim(contact_role)) BETWEEN 2 AND 80),
  contact_user uuid NOT NULL,
  apply_url text CHECK (apply_url IS NULL OR (length(apply_url) <= 300 AND apply_url ~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]]*)?$')),
  terms_version text NOT NULL CHECK (length(terms_version) BETWEEN 1 AND 40),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revoked')),
  code text UNIQUE CHECK (code IS NULL OR code ~ '^[a-f0-9]{20}$'),
  reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'employer' OR employee_count IS NOT NULL),
  CHECK (kind = 'lender' OR apply_url IS NULL)
);
CREATE UNIQUE INDEX network_orgs_contact_kind_name ON public.network_orgs(contact_user, kind, lower(btrim(name)));
-- Which organization's link a verified shopper chose to use. One per shopper, first valid link wins. Never listed to anyone.
CREATE TABLE public.network_attributions (
  user_id uuid PRIMARY KEY, org_id uuid NOT NULL REFERENCES public.network_orgs(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX network_attributions_org ON public.network_attributions(org_id);

ALTER TABLE public.network_orgs ENABLE ROW LEVEL SECURITY; ALTER TABLE public.network_attributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.network_orgs, public.network_attributions FROM PUBLIC, anon, authenticated;

-- Enrollment by a verified email account only; always pending. Nothing is approved from a link, an email domain or a website address.
CREATE FUNCTION public.network_org_enroll(_kind text, _name text, _employees integer, _contact_name text, _contact_role text, _apply_url text, _attest boolean, _terms text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper(); new_id uuid; nm text := btrim(coalesce(_name, ''));
BEGIN
  IF _kind IS DISTINCT FROM 'employer' THEN RAISE EXCEPTION 'Only employer enrollment is open'; END IF;
  IF _attest IS NOT TRUE THEN RAISE EXCEPTION 'Confirm you are authorized to enroll this organization'; END IF;
  IF _employees IS NULL OR _employees < 10 THEN RAISE EXCEPTION 'The employer network is for organizations with 10 or more employees'; END IF;
  SELECT id INTO new_id FROM network_orgs WHERE contact_user = uid AND kind = 'employer' AND lower(btrim(name)) = lower(nm);
  IF new_id IS NOT NULL THEN RETURN new_id; END IF;
  IF (SELECT count(*) FROM network_orgs WHERE contact_user = uid AND status = 'pending') >= 3 THEN RAISE EXCEPTION 'You already have enrollments waiting for review'; END IF;
  INSERT INTO network_orgs(kind, name, employee_count, contact_name, contact_role, contact_user, terms_version)
    VALUES ('employer', nm, _employees, nullif(btrim(coalesce(_contact_name, '')), ''), nullif(btrim(coalesce(_contact_role, '')), ''), uid, _terms)
    RETURNING id INTO new_id;
  RETURN new_id;
END $$;
-- The enrolling contact's own organizations, with a total only. Small totals are withheld so no individual can be picked out.
CREATE FUNCTION public.network_org_mine() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper();
BEGIN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'name', o.name, 'status', o.status, 'employee_count', o.employee_count,
      'code', CASE WHEN o.status = 'approved' THEN o.code END, 'signups', CASE WHEN s.n >= 5 THEN s.n END, 'requests', NULL) ORDER BY o.created_at)
    FROM network_orgs o CROSS JOIN LATERAL (SELECT count(*)::int AS n FROM network_attributions a WHERE a.org_id = o.id) s WHERE o.contact_user = uid), '[]'::jsonb);
END $$;
-- Platform administrators with two-step verification only: every enrollment plus company totals. Reach is the headcount each approved employer reported,
-- counted once per company name (the largest reported figure); it is not a count of people who joined.
CREATE FUNCTION public.network_org_queue() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM platform_require_admin();
  RETURN jsonb_build_object(
    'totals', (SELECT jsonb_build_object(
      'pending', (SELECT count(*) FROM network_orgs WHERE kind = 'employer' AND status = 'pending'),
      'approved', count(*), 'reach', coalesce(sum(c.headcount), 0),
      'attributed', (SELECT count(*) FROM network_attributions a JOIN network_orgs o ON o.id = a.org_id WHERE o.kind = 'employer'))
      FROM (SELECT max(employee_count) AS headcount FROM network_orgs WHERE kind = 'employer' AND status = 'approved' GROUP BY lower(btrim(name))) c),
    'orgs', coalesce((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'name', o.name, 'status', o.status, 'contact_name', o.contact_name, 'contact_role', o.contact_role,
      'contact_email', u.email, 'employee_count', o.employee_count, 'apply_url', o.apply_url, 'created_at', o.created_at,
      'code', CASE WHEN o.status = 'approved' THEN o.code END,
      'attributed', (SELECT count(*) FROM network_attributions a WHERE a.org_id = o.id),
      'same_name', (SELECT count(*) FROM network_orgs d WHERE d.id <> o.id AND d.kind = o.kind AND lower(btrim(d.name)) = lower(btrim(o.name)) AND d.status IN ('pending','approved')))
      ORDER BY (o.status = 'pending') DESC, o.created_at DESC)
      FROM network_orgs o LEFT JOIN auth.users u ON u.id = o.contact_user), '[]'::jsonb));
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
-- Public: what a link code stands for. Only an approved organization answers, with its name and kind and nothing about its contact.
CREATE FUNCTION public.network_code_info(_code text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('kind', kind, 'name', name, 'apply_url', apply_url) FROM network_orgs WHERE _code ~ '^[a-f0-9]{20}$' AND code = _code AND status = 'approved' $$;
-- A verified shopper who chooses to use an approved link is counted once, under the first link they used. The organization's own contact is not counted.
CREATE FUNCTION public.network_attribute(_code text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := garage_shopper(); org uuid; contact uuid;
BEGIN
  SELECT id, contact_user INTO org, contact FROM network_orgs WHERE _code ~ '^[a-f0-9]{20}$' AND code = _code AND status = 'approved';
  IF org IS NULL THEN RETURN false; END IF;
  IF contact <> uid THEN INSERT INTO network_attributions(user_id, org_id) VALUES (uid, org) ON CONFLICT DO NOTHING; END IF;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.network_org_enroll(text, text, integer, text, text, text, boolean, text), public.network_org_mine(), public.network_org_queue(),
  public.network_org_review(uuid, text), public.network_code_info(text), public.network_attribute(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.network_org_enroll(text, text, integer, text, text, text, boolean, text), public.network_org_mine(), public.network_org_queue(),
  public.network_org_review(uuid, text), public.network_attribute(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.network_code_info(text) TO anon, authenticated;
