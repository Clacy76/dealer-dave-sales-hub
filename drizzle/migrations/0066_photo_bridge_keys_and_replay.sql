CREATE TABLE IF NOT EXISTS public.photo_bridge_keys (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
 key_id text NOT NULL UNIQUE CHECK (key_id ~ '^[a-f0-9]{16}$'),
 public_key text NOT NULL UNIQUE CHECK (public_key ~ '^[A-Za-z0-9+/]{43}=$'),
 label text NOT NULL DEFAULT 'Cloudways bridge' CHECK (length(label) BETWEEN 1 AND 80),
 registered_by uuid NOT NULL,
 registered_at timestamptz NOT NULL DEFAULT now(),
 last_used_at timestamptz,
 revoked_at timestamptz,
 revoked_by uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS photo_bridge_keys_one_active ON public.photo_bridge_keys(dealership_id) WHERE revoked_at IS NULL;
REVOKE ALL ON TABLE public.photo_bridge_keys FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.photo_bridge_keys TO authenticated;
GRANT ALL ON TABLE public.photo_bridge_keys TO service_role;
ALTER TABLE public.photo_bridge_keys ENABLE ROW LEVEL SECURITY;
DO $p$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='photo_bridge_keys' AND policyname='photo_bridge_keys_owner_read') THEN
 CREATE POLICY photo_bridge_keys_owner_read ON public.photo_bridge_keys FOR SELECT TO authenticated USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::public.dealership_role[]));
END IF; END $p$;

CREATE TABLE IF NOT EXISTS public.photo_bridge_nonces (
 key_id text NOT NULL CHECK (key_id ~ '^[a-f0-9]{16}$'),
 nonce text NOT NULL CHECK (nonce ~ '^[A-Za-z0-9_-]{16,64}$'),
 seen_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (key_id, nonce)
);
CREATE INDEX IF NOT EXISTS photo_bridge_nonces_seen ON public.photo_bridge_nonces(seen_at);
REVOKE ALL ON TABLE public.photo_bridge_nonces FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.photo_bridge_nonces TO service_role;
ALTER TABLE public.photo_bridge_nonces ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.register_photo_bridge_key(p_dealership uuid, p_public_key text, p_label text DEFAULT 'Cloudways bridge')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE kid text; existing public.photo_bridge_keys;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_dealership_role(auth.uid(), p_dealership, ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner required'; END IF;
 IF p_public_key IS NULL OR p_public_key !~ '^[A-Za-z0-9+/]{43}=$' OR length(decode(p_public_key, 'base64')) <> 32 THEN RAISE EXCEPTION 'Invalid public key'; END IF;
 kid := left(encode(sha256(decode(p_public_key, 'base64')), 'hex'), 16);
 SELECT * INTO existing FROM public.photo_bridge_keys WHERE public_key = p_public_key;
 IF existing.id IS NOT NULL AND (existing.dealership_id <> p_dealership OR existing.revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'Key cannot be reused'; END IF;
 IF existing.id IS NOT NULL THEN RETURN jsonb_build_object('keyId', existing.key_id, 'state', 'existing'); END IF;
 UPDATE public.photo_bridge_keys SET revoked_at = now(), revoked_by = auth.uid() WHERE dealership_id = p_dealership AND revoked_at IS NULL;
 INSERT INTO public.photo_bridge_keys(dealership_id, key_id, public_key, label, registered_by)
 VALUES (p_dealership, kid, p_public_key, left(coalesce(nullif(trim(p_label), ''), 'Cloudways bridge'), 80), auth.uid());
 RETURN jsonb_build_object('keyId', kid, 'state', 'registered');
END $$;

CREATE OR REPLACE FUNCTION public.revoke_photo_bridge_key(p_dealership uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_dealership_role(auth.uid(), p_dealership, ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner required'; END IF;
 UPDATE public.photo_bridge_keys SET revoked_at = now(), revoked_by = auth.uid() WHERE dealership_id = p_dealership AND revoked_at IS NULL;
 RETURN jsonb_build_object('state', 'revoked');
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_authorize(p_dealership uuid, p_rights text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE a uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_dealership_role(auth.uid(), p_dealership, ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner required'; END IF;
 IF p_rights IS NULL OR length(trim(p_rights)) NOT BETWEEN 4 AND 200 THEN RAISE EXCEPTION 'Rights reference required'; END IF;
 SELECT id INTO a FROM public.photo_transfer_authorizations WHERE dealership_id = p_dealership AND verified_by = auth.uid() AND active AND expires_at > now() ORDER BY verified_at DESC LIMIT 1;
 IF a IS NOT NULL THEN RETURN jsonb_build_object('authorizationId', a, 'state', 'existing'); END IF;
 INSERT INTO public.photo_transfer_authorizations(dealership_id, rights_reference, verified_by, expires_at, requests_per_second, byte_budget, isolated_test_passed, active)
 VALUES (p_dealership, trim(p_rights), auth.uid(), now() + interval '180 days', 1, 21474836480, false, true) RETURNING id INTO a;
 RETURN jsonb_build_object('authorizationId', a, 'state', 'recorded');
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_prepare(p_owner uuid,p_receipt jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE i public.photo_transfer_items; j public.photo_transfer_jobs; path text;
BEGIN
 SELECT * INTO STRICT i FROM public.photo_transfer_items WHERE id=(p_receipt->>'itemId')::uuid FOR UPDATE;
 j:=public.photo_transfer_guard(p_owner,i.job_id);
 IF i.job_id<>(p_receipt->>'jobId')::uuid THEN RAISE EXCEPTION 'Job mismatch'; END IF;
 IF i.state='committed' THEN RETURN jsonb_build_object('committed',true,'path',i.storage_path); END IF;
 IF j.state='paused' OR i.lease_token IS NULL OR i.lease_token IS DISTINCT FROM (p_receipt->>'leaseToken')::uuid OR i.lease_until IS NULL OR i.lease_until<=now() OR i.state NOT IN ('leased','stored') THEN RAISE EXCEPTION 'Lease rejected'; END IF;
 IF p_receipt->>'contentHash' IS NULL OR p_receipt->>'bytes' IS NULL OR p_receipt->>'width' IS NULL OR p_receipt->>'height' IS NULL OR p_receipt->>'sanitizer' IS NULL OR p_receipt->>'contentHash' !~ '^[a-f0-9]{64}$' OR (p_receipt->>'bytes')::integer NOT BETWEEN 1 AND 10485760 OR (p_receipt->>'width')::integer NOT BETWEEN 16 AND 12000 OR (p_receipt->>'height')::integer NOT BETWEEN 16 AND 12000 OR (p_receipt->>'width')::bigint*(p_receipt->>'height')::bigint>24000000 OR p_receipt->>'sanitizer' NOT IN ('pillow-rgb-jpeg-v1','php-gd-rgb-jpeg-v1') THEN RAISE EXCEPTION 'Receipt rejected'; END IF;
 IF i.content_hash IS NOT NULL AND i.content_hash<>p_receipt->>'contentHash' THEN RAISE EXCEPTION 'Bytes changed on retry'; END IF;
 path:=i.dealership_id::text||'/'||i.vehicle_id::text||'/ds-'||i.source_hash||'-'||(p_receipt->>'contentHash')||'.jpg';
 UPDATE public.photo_transfer_items SET storage_path=path,content_hash=p_receipt->>'contentHash',byte_count=(p_receipt->>'bytes')::integer,width=(p_receipt->>'width')::integer,height=(p_receipt->>'height')::integer,sanitizer=p_receipt->>'sanitizer' WHERE id=i.id;
 RETURN jsonb_build_object('committed',false,'path',path);
END $$;

REVOKE ALL ON FUNCTION public.register_photo_bridge_key(uuid,text,text), public.revoke_photo_bridge_key(uuid), public.photo_transfer_authorize(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_photo_bridge_key(uuid,text,text), public.revoke_photo_bridge_key(uuid), public.photo_transfer_authorize(uuid,text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.photo_transfer_prepare(uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.photo_transfer_prepare(uuid,jsonb) TO service_role;