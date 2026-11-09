-- Pure guard so owner/last-admin protection is testable without touching real roles.
CREATE OR REPLACE FUNCTION public.renquest_admin_revoke_guard(_is_owner boolean, _other_admins bigint) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _is_owner THEN 'owner_protected' WHEN coalesce(_other_admins,0) < 1 THEN 'last_admin_protected' ELSE NULL END
$$;
REVOKE ALL ON FUNCTION public.renquest_admin_revoke_guard(boolean,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renquest_admin_revoke_guard(boolean,bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.renquest_apply_access(_request_id text, _idempotency_key text, _action text, _email text, _role text, _tenant text, _actor jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prior public.renquest_access_requests; uid uuid; did uuid; res jsonb; guard text;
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
    ELSE
      PERFORM 1 FROM public.user_roles WHERE role = 'platform_admin' FOR UPDATE;
      guard := public.renquest_admin_revoke_guard(
        EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = uid),
        (SELECT count(*) FROM public.user_roles WHERE role = 'platform_admin' AND user_id <> uid));
      IF guard IS NOT NULL THEN res := jsonb_build_object('ok', false, 'error', guard);
      ELSE DELETE FROM public.user_roles WHERE user_id = uid AND role = 'platform_admin'; res := jsonb_build_object('ok', true);
      END IF;
    END IF;
  ELSIF _role = 'manager' AND _tenant ~ '^[0-9a-f-]{36}$' THEN
    SELECT id INTO did FROM public.dealerships WHERE id = _tenant::uuid;
    IF did IS NULL THEN res := jsonb_build_object('ok', false, 'error', 'unknown_tenant');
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
REVOKE ALL ON FUNCTION public.renquest_apply_access(text,text,text,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renquest_apply_access(text,text,text,text,text,text,jsonb) TO service_role;