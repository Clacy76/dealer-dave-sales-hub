-- PROPOSAL ONLY (not applied). Account-bound showroom/website D.A.I.V.E. sessions on the EXISTING dave_qr_chats
-- storage (same transcript, consent submission and CRM handoff). Additive: legacy anonymous RPCs are unchanged
-- for printed QR compatibility; verified entry uses new authenticated-only functions and a binding check that
-- server code runs as the signed-in user before any legacy secret RPC.
ALTER TABLE public.dave_qr_chats
  ADD COLUMN account_user_id uuid,
  ADD COLUMN entry text CHECK (entry IN ('website','qr')),
  ADD COLUMN selected_vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL;
CREATE INDEX dave_qr_chats_account ON public.dave_qr_chats(account_user_id, sign_id, created_at DESC) WHERE account_user_id IS NOT NULL;

-- Confirmed, non-anonymous caller only; read from auth.users, never from user-editable metadata.
CREATE FUNCTION public.dave_qr_verified_user() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM auth.users u WHERE u.id = auth.uid() AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND coalesce(u.is_anonymous, false) = false
$$;
REVOKE ALL ON FUNCTION public.dave_qr_verified_user() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.dave_qr_start_verified(_sign_token text, _entry text, _vehicle_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.dave_qr_verified_user(); r jsonb; s public.signage_signs; vid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting'; END IF;
  IF _entry IS NULL OR _entry NOT IN ('website','qr') THEN RAISE EXCEPTION 'Invalid entry'; END IF;
  IF (SELECT count(*) FROM public.dave_qr_chats WHERE account_user_id = uid AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'Too many new chats. Please continue your existing conversation'; END IF;
  r := public.dave_qr_start(_sign_token);  -- existing sign/dealer enablement, hourly sign limit, greeting
  SELECT * INTO s FROM public.signage_signs WHERE token = _sign_token;
  IF _vehicle_token IS NOT NULL THEN
    SELECT v.id INTO vid FROM public.vehicles v WHERE v.public_token = _vehicle_token AND v.dealership_id = s.dealership_id
      AND v.public_visible AND v.status = 'available' AND v.missing_since IS NULL;
    IF vid IS NULL THEN RAISE EXCEPTION 'That vehicle is not available at this dealership'; END IF;
  END IF;
  UPDATE public.dave_qr_chats SET account_user_id = uid, entry = _entry, selected_vehicle_id = vid
   WHERE secret_hash = encode(sha256(convert_to(r->>'secret','UTF8')),'hex') AND sign_id = s.id;
  RETURN r || jsonb_build_object('selectedVehicleToken', _vehicle_token);
END $$;

-- Reload/return: newest live chat of THIS account on THIS sign. Rotates the secret, so the browser never stores it.
CREATE FUNCTION public.dave_qr_resume_verified(_sign_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.dave_qr_verified_user(); ctx jsonb; c public.dave_qr_chats; secret text; vtok text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting'; END IF;
  ctx := public.dave_qr_context(_sign_token); IF ctx IS NULL THEN RETURN NULL; END IF;
  SELECT q.* INTO c FROM public.dave_qr_chats q JOIN public.signage_signs s ON s.id = q.sign_id AND s.token = _sign_token
   WHERE q.account_user_id = uid AND q.expires_at > now() AND q.revoked_at IS NULL ORDER BY q.created_at DESC LIMIT 1 FOR UPDATE OF q;
  IF c.id IS NULL THEN RETURN NULL; END IF;
  secret := encode(extensions.gen_random_bytes(32),'hex');
  UPDATE public.dave_qr_chats SET secret_hash = encode(sha256(convert_to(secret,'UTF8')),'hex') WHERE id = c.id;
  SELECT v.public_token INTO vtok FROM public.vehicles v WHERE v.id = c.selected_vehicle_id AND v.dealership_id = c.dealership_id;
  RETURN jsonb_build_object('secret', secret, 'context', ctx, 'queued', c.conversation_id IS NOT NULL, 'selectedVehicleToken', vtok,
    'messages', coalesce((SELECT jsonb_agg(jsonb_build_object('role', e->>'role', 'body', e->>'body') ORDER BY n)
      FROM jsonb_array_elements(c.transcript) WITH ORDINALITY AS t(e, n) WHERE e->>'role' IN ('dave','customer')), '[]'::jsonb));
END $$;

-- Server code calls this as the signed-in user before every secret-based read/turn/submit/photo.
CREATE FUNCTION public.dave_qr_verified_access(_secret text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _secret ~ '^[a-f0-9]{64}$' AND EXISTS (SELECT 1 FROM public.dave_qr_chats c WHERE c.secret_hash = encode(sha256(convert_to(_secret,'UTF8')),'hex')
    AND c.expires_at > now() AND c.revoked_at IS NULL AND c.account_user_id IS NOT NULL AND c.account_user_id = public.dave_qr_verified_user())
$$;

REVOKE ALL ON FUNCTION public.dave_qr_start_verified(text, text, text), public.dave_qr_resume_verified(text), public.dave_qr_verified_access(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dave_qr_start_verified(text, text, text), public.dave_qr_resume_verified(text), public.dave_qr_verified_access(text) TO authenticated, service_role;
