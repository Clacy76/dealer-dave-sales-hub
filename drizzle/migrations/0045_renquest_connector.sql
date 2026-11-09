-- Capture the production MFA guard (repaired directly in the database on Nov 9) so migration history matches.
CREATE OR REPLACE FUNCTION public.platform_require_admin() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'platform_admin') THEN
    RAISE EXCEPTION 'Platform administrator role required' USING ERRCODE='42501';
  END IF;
  IF coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' THEN
    RAISE EXCEPTION 'Two-step verification required for platform administration' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
END $$;

CREATE TABLE public.renquest_nonces (
  nonce text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
GRANT ALL ON public.renquest_nonces TO service_role;
ALTER TABLE public.renquest_nonces ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.renquest_connector_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  key_id text,
  handshake_at timestamptz,
  last_grant_at timestamptz
);
GRANT SELECT ON public.renquest_connector_state TO authenticated;
GRANT ALL ON public.renquest_connector_state TO service_role;
ALTER TABLE public.renquest_connector_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read connector state" ON public.renquest_connector_state FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.renquest_access_requests (
  request_id text PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  action text NOT NULL,
  email text NOT NULL,
  role text NOT NULL,
  tenant text NOT NULL,
  actor jsonb NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.renquest_access_requests TO authenticated;
GRANT ALL ON public.renquest_access_requests TO service_role;
ALTER TABLE public.renquest_access_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read connector requests" ON public.renquest_access_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.renquest_connector_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  ok boolean NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.renquest_connector_events TO authenticated;
GRANT ALL ON public.renquest_connector_events TO service_role;
ALTER TABLE public.renquest_connector_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read connector events" ON public.renquest_connector_events FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));

CREATE OR REPLACE FUNCTION public.renquest_claim_nonce(_nonce text, _ttl_seconds int DEFAULT 600) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n int;
BEGIN
  IF _nonce !~ '^[0-9a-f]{32}$' THEN RETURN false; END IF;
  DELETE FROM public.renquest_nonces WHERE expires_at < now();
  INSERT INTO public.renquest_nonces(nonce, expires_at) VALUES (_nonce, now() + make_interval(secs => _ttl_seconds)) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

-- Applies one hub access request. Supported mapping (no invented roles):
--   admin   + tenant 'all'           -> platform_admin (never platform owner)
--   manager + tenant <dealership id> -> dealership sales_manager membership
-- Everything else is rejected. Idempotent by request_id; owner and last admin are protected.
CREATE OR REPLACE FUNCTION public.renquest_apply_access(_request_id text, _idempotency_key text, _action text, _email text, _role text, _tenant text, _actor jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prior public.renquest_access_requests; uid uuid; did uuid; res jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('renquest:' || _request_id));
  SELECT * INTO prior FROM public.renquest_access_requests WHERE request_id = _request_id;
  IF FOUND THEN
    IF prior.idempotency_key <> _idempotency_key OR prior.action <> _action OR prior.email <> lower(_email) OR prior.role <> _role OR prior.tenant <> _tenant THEN
      RETURN jsonb_build_object('ok', false, 'error', 'request_id_reused');
    END IF;
    RETURN prior.result || jsonb_build_object('replayed', true);
  END IF;
  IF EXISTS (SELECT 1 FROM public.renquest_access_requests WHERE idempotency_key = _idempotency_key) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'idempotency_key_reused');
  END IF;

  SELECT id INTO uid FROM auth.users WHERE lower(email) = lower(_email) AND email_confirmed_at IS NOT NULL LIMIT 1;

  IF _action NOT IN ('grant','change','revoke') THEN
    res := jsonb_build_object('ok', false, 'error', 'unsupported_action');
  ELSIF uid IS NULL THEN
    res := jsonb_build_object('ok', false, 'error', 'target_not_verified');
  ELSIF _role = 'admin' AND _tenant = 'all' THEN
    IF _action IN ('grant','change') THEN
      INSERT INTO public.user_roles(user_id, role) VALUES (uid, 'platform_admin') ON CONFLICT DO NOTHING;
      res := jsonb_build_object('ok', true);
    ELSIF EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = uid) THEN
      res := jsonb_build_object('ok', false, 'error', 'owner_protected');
    ELSIF (SELECT count(*) FROM public.user_roles WHERE role = 'platform_admin' AND user_id <> uid) = 0 THEN
      res := jsonb_build_object('ok', false, 'error', 'last_admin_protected');
    ELSE
      DELETE FROM public.user_roles WHERE user_id = uid AND role = 'platform_admin';
      res := jsonb_build_object('ok', true);
    END IF;
  ELSIF _role = 'manager' AND _tenant ~ '^[0-9a-f-]{36}$' THEN
    SELECT id INTO did FROM public.dealerships WHERE id = _tenant::uuid;
    IF did IS NULL THEN
      res := jsonb_build_object('ok', false, 'error', 'unknown_tenant');
    ELSIF _action IN ('grant','change') THEN
      INSERT INTO public.memberships(dealership_id, user_id, role, active) VALUES (did, uid, 'sales_manager', true)
      ON CONFLICT (dealership_id, user_id, role) DO UPDATE SET active = true;
      res := jsonb_build_object('ok', true);
    ELSE
      UPDATE public.memberships SET active = false WHERE dealership_id = did AND user_id = uid AND role = 'sales_manager';
      res := jsonb_build_object('ok', true);
    END IF;
  ELSE
    res := jsonb_build_object('ok', false, 'error', 'unsupported_role_or_tenant');
  END IF;

  INSERT INTO public.renquest_access_requests(request_id, idempotency_key, action, email, role, tenant, actor, result)
  VALUES (_request_id, _idempotency_key, _action, lower(_email), _role, _tenant, _actor, res);
  INSERT INTO public.renquest_connector_events(kind, ok, detail)
  VALUES ('access', (res->>'ok')::boolean, jsonb_build_object('request_id', _request_id, 'action', _action, 'role', _role, 'tenant', _tenant, 'target_email', lower(_email), 'actor_email', _actor->>'email', 'error', res->>'error'));
  IF (res->>'ok')::boolean THEN
    INSERT INTO public.renquest_connector_state(id, last_grant_at) VALUES (true, now()) ON CONFLICT (id) DO UPDATE SET last_grant_at = now();
  END IF;
  RETURN res;
END $$;

CREATE OR REPLACE FUNCTION public.renquest_metrics() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object(
    'dealerships', (SELECT count(*) FROM public.dealerships),
    'active_memberships', (SELECT count(*) FROM public.memberships WHERE active),
    'platform_admins', (SELECT count(*) FROM public.user_roles WHERE role = 'platform_admin'),
    'vehicles', (SELECT count(*) FROM public.vehicles),
    'generated_at', now())
$$;

REVOKE ALL ON FUNCTION public.renquest_claim_nonce(text,int), public.renquest_apply_access(text,text,text,text,text,text,jsonb), public.renquest_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renquest_claim_nonce(text,int), public.renquest_apply_access(text,text,text,text,text,text,jsonb), public.renquest_metrics() TO service_role;