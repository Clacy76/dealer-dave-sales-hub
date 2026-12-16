-- My Garage export: a verified shopper's one-time, opt-in copy of chosen saved vehicles to an outside service (HarborShield 360).
-- A consent creates one short-lived authorization whose code is stored only as a hash. No shopper, staff or store policy exists on the table.
CREATE TABLE public.garage_export_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash bytea NOT NULL UNIQUE,
  code_challenge text NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  item_ids uuid[] NOT NULL CHECK (cardinality(item_ids) BETWEEN 1 AND 50),
  include_notes boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes',
  used_at timestamptz,
  outcome text
);
CREATE INDEX garage_export_grants_user ON public.garage_export_grants (user_id);
ALTER TABLE public.garage_export_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.garage_export_grants FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.garage_export_grants TO service_role;

-- The verified shopper consents: only their own saved cars, notes only when they ticked the box. Returns the one-time code once; only its hash is kept.
CREATE FUNCTION public.garage_export_authorize(_challenge text, _items uuid[], _include_notes boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.garage_shopper(); ids uuid[]; code text;
BEGIN
  IF _challenge IS NULL OR _challenge !~ '^[A-Za-z0-9_-]{43}$' THEN RAISE EXCEPTION 'This request is not valid'; END IF;
  SELECT array_agg(DISTINCT x) INTO ids FROM unnest(_items) x WHERE x IS NOT NULL;
  IF ids IS NULL OR cardinality(ids) < 1 OR cardinality(ids) > 50 THEN RAISE EXCEPTION 'Choose at least one vehicle'; END IF;
  IF (SELECT count(*) FROM public.shopper_garage_vehicles g WHERE g.user_id = uid AND g.id = ANY(ids)) <> cardinality(ids) THEN
    RAISE EXCEPTION 'This vehicle is not in your garage' USING ERRCODE = '42501';
  END IF;
  -- One open authorization per shopper; older ones, used or not, are cleared.
  DELETE FROM public.garage_export_grants WHERE user_id = uid AND (used_at IS NULL OR created_at < now() - interval '30 days');
  code := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex');
  INSERT INTO public.garage_export_grants(user_id, code_hash, code_challenge, item_ids, include_notes)
    VALUES (uid, sha256(convert_to(code, 'UTF8')), _challenge, ids, coalesce(_include_notes, false) IS TRUE);
  RETURN code;
END $$;

-- Server only. Spends the code in one statement (a second use, or a concurrent one, finds nothing), then checks expiry, the PKCE verifier
-- and that the shopper is still verified and still owns each car. Any failure returns NULL and the code stays spent.
CREATE FUNCTION public.garage_export_redeem(_code text, _verifier text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.garage_export_grants; why text; result jsonb;
BEGIN
  IF _code IS NULL OR _code !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
  UPDATE public.garage_export_grants SET used_at = now() WHERE code_hash = sha256(convert_to(_code, 'UTF8')) AND used_at IS NULL RETURNING * INTO g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF g.expires_at <= now() THEN why := 'expired';
  ELSIF _verifier IS NULL OR _verifier !~ '^[A-Za-z0-9._~-]{43,128}$'
     OR rtrim(translate(encode(sha256(convert_to(_verifier, 'UTF8')), 'base64'), '+/', '-_'), '=') <> g.code_challenge THEN why := 'verifier';
  ELSIF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = g.user_id AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND coalesce(u.is_anonymous, false) = false) THEN why := 'shopper';
  END IF;
  IF why IS NOT NULL THEN UPDATE public.garage_export_grants SET outcome = why WHERE id = g.id; RETURN NULL; END IF;
  SELECT coalesce(jsonb_agg(r.j ORDER BY r.saved_at DESC), '[]'::jsonb) INTO result FROM (
    SELECT s.saved_at, jsonb_strip_nulls(jsonb_build_object(
      'id', 'dq_' || left(encode(sha256(convert_to(s.id::text, 'UTF8')), 'hex'), 40),
      'token', s.vehicle_token, 'saved_at', s.saved_at, 'dealer', coalesce(d.name, ''),
      'year', CASE WHEN x.id IS NULL THEN NULL ELSE x.year END,
      'make', CASE WHEN x.id IS NULL THEN '' ELSE coalesce(x.make, '') END,
      'model', CASE WHEN x.id IS NULL THEN s.title ELSE coalesce(x.model, '') END,
      'trim', CASE WHEN x.id IS NULL THEN NULL ELSE nullif(btrim(x.trim_level), '') END,
      'state', CASE WHEN x.id IS NULL OR d.deleted_at IS NOT NULL THEN 'removed' WHEN x.status = 'sold' THEN 'sold'
                    WHEN x.status = 'available' AND x.missing_since IS NULL THEN 'available' ELSE 'unavailable' END,
      'note', CASE WHEN g.include_notes AND btrim(s.notes) <> '' THEN s.notes ELSE NULL END)) AS j
    FROM public.shopper_garage_vehicles s LEFT JOIN public.vehicles x ON x.id = s.vehicle_id LEFT JOIN public.dealerships d ON d.id = s.dealership_id
    WHERE s.user_id = g.user_id AND s.id = ANY(g.item_ids)) r;
  UPDATE public.garage_export_grants SET outcome = 'sent' WHERE id = g.id;
  RETURN jsonb_build_object('vehicles', result);
END $$;

REVOKE ALL ON FUNCTION public.garage_export_authorize(text, uuid[], boolean), public.garage_export_redeem(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.garage_export_authorize(text, uuid[], boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.garage_export_redeem(text, text) TO service_role;
