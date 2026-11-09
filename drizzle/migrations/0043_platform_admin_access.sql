CREATE TABLE public.platform_owners (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_owners TO authenticated;
GRANT ALL ON public.platform_owners TO service_role;
ALTER TABLE public.platform_owners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read owners" ON public.platform_owners FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.platform_admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  action text NOT NULL,
  target_user_id uuid,
  target_email text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_admin_audit TO authenticated;
GRANT ALL ON public.platform_admin_audit TO service_role;
ALTER TABLE public.platform_admin_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read admin audit" ON public.platform_admin_audit FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.platform_admin_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  accepted_by uuid,
  revoked_at timestamptz
);
GRANT SELECT ON public.platform_admin_invites TO authenticated;
GRANT ALL ON public.platform_admin_invites TO service_role;
ALTER TABLE public.platform_admin_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read invites" ON public.platform_admin_invites FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));
REVOKE SELECT (token_hash) ON public.platform_admin_invites FROM authenticated;

-- Admins may read all platform role rows (needed for listing); writes stay RPC-only.
CREATE POLICY "admins read platform roles" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));

-- Preserve existing grants: the current platform admin set becomes owners only for the verified owner email.
INSERT INTO public.platform_owners(user_id)
SELECT u.id FROM auth.users u JOIN public.user_roles r ON r.user_id=u.id AND r.role='platform_admin'
WHERE lower(u.email) IN ('mrlacystoyotas@gmail.com','clacy@tothpros.com') AND u.email_confirmed_at IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.platform_require_admin() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'platform_admin') THEN
    RAISE EXCEPTION 'Platform administrator role required' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.platform_admin_list()
RETURNS TABLE(user_id uuid, email text, email_verified boolean, last_sign_in_at timestamptz, is_owner boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM public.platform_require_admin();
  RETURN QUERY SELECT u.id, u.email::text, u.email_confirmed_at IS NOT NULL, u.last_sign_in_at,
    EXISTS(SELECT 1 FROM public.platform_owners o WHERE o.user_id=u.id)
  FROM public.user_roles r JOIN auth.users u ON u.id=r.user_id
  WHERE r.role='platform_admin' ORDER BY u.email;
END $$;

CREATE OR REPLACE FUNCTION public.platform_admin_grant(_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _actor uuid := public.platform_require_admin(); _target uuid;
BEGIN
  SELECT id INTO _target FROM auth.users WHERE lower(email)=lower(trim(_email)) AND email_confirmed_at IS NOT NULL;
  IF _target IS NULL THEN RETURN jsonb_build_object('status','no_verified_account'); END IF;
  IF public.has_role(_target,'platform_admin') THEN RETURN jsonb_build_object('status','already_admin'); END IF;
  INSERT INTO public.user_roles(user_id,role) VALUES (_target,'platform_admin');
  INSERT INTO public.platform_admin_audit(actor_id,action,target_user_id,target_email) VALUES (_actor,'grant',_target,lower(trim(_email)));
  RETURN jsonb_build_object('status','granted');
END $$;

CREATE OR REPLACE FUNCTION public.platform_admin_revoke(_user_id uuid, _confirm text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _actor uuid := public.platform_require_admin(); _email text;
BEGIN
  SELECT email INTO _email FROM auth.users WHERE id=_user_id;
  IF _confirm IS DISTINCT FROM 'REVOKE' THEN RAISE EXCEPTION 'Type REVOKE to confirm'; END IF;
  IF _user_id=_actor THEN RAISE EXCEPTION 'You cannot revoke your own administrator access'; END IF;
  IF EXISTS(SELECT 1 FROM public.platform_owners WHERE user_id=_user_id) THEN RAISE EXCEPTION 'Platform owners cannot be revoked here'; END IF;
  IF (SELECT count(*) FROM public.user_roles WHERE role='platform_admin')<=1 THEN RAISE EXCEPTION 'Cannot remove the last platform administrator'; END IF;
  DELETE FROM public.user_roles WHERE user_id=_user_id AND role='platform_admin';
  IF NOT FOUND THEN RETURN jsonb_build_object('status','not_admin'); END IF;
  INSERT INTO public.platform_admin_audit(actor_id,action,target_user_id,target_email) VALUES (_actor,'revoke',_user_id,_email);
  RETURN jsonb_build_object('status','revoked');
END $$;

-- Change: owner designation. Only owners may change it; the last owner cannot be removed.
CREATE OR REPLACE FUNCTION public.platform_owner_set(_user_id uuid, _owner boolean, _confirm text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _actor uuid := public.platform_require_admin(); _email text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.platform_owners WHERE user_id=_actor) THEN RAISE EXCEPTION 'Only a platform owner can change owner designation'; END IF;
  IF NOT public.has_role(_user_id,'platform_admin') THEN RAISE EXCEPTION 'Target must be a platform administrator'; END IF;
  SELECT email INTO _email FROM auth.users WHERE id=_user_id;
  IF _owner THEN
    INSERT INTO public.platform_owners(user_id) VALUES (_user_id) ON CONFLICT DO NOTHING;
  ELSE
    IF _confirm IS DISTINCT FROM 'REVOKE' THEN RAISE EXCEPTION 'Type REVOKE to confirm'; END IF;
    IF _user_id=_actor THEN RAISE EXCEPTION 'You cannot remove your own owner designation'; END IF;
    IF (SELECT count(*) FROM public.platform_owners)<=1 THEN RAISE EXCEPTION 'Cannot remove the last platform owner'; END IF;
    DELETE FROM public.platform_owners WHERE user_id=_user_id;
  END IF;
  INSERT INTO public.platform_admin_audit(actor_id,action,target_user_id,target_email) VALUES (_actor,CASE WHEN _owner THEN 'owner_set' ELSE 'owner_unset' END,_user_id,_email);
  RETURN jsonb_build_object('status','ok');
END $$;

CREATE OR REPLACE FUNCTION public.platform_admin_invite(_email text, _hours int DEFAULT 72)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public, extensions AS $$
DECLARE _actor uuid := public.platform_require_admin(); _token text; _id uuid; _e text := lower(trim(_email));
BEGIN
  IF _e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid email'; END IF;
  IF _hours < 1 OR _hours > 168 THEN RAISE EXCEPTION 'Expiry must be 1-168 hours'; END IF;
  _token := encode(extensions.gen_random_bytes(32),'hex');
  INSERT INTO public.platform_admin_invites(email,token_hash,created_by,expires_at)
  VALUES (_e, encode(extensions.digest(_token,'sha256'),'hex'), _actor, now()+make_interval(hours=>_hours)) RETURNING id INTO _id;
  INSERT INTO public.platform_admin_audit(actor_id,action,target_email,detail) VALUES (_actor,'invite_create',_e,jsonb_build_object('invite_id',_id,'hours',_hours));
  RETURN jsonb_build_object('id',_id,'token',_token);
END $$;

CREATE OR REPLACE FUNCTION public.platform_admin_invite_revoke(_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _actor uuid := public.platform_require_admin(); _e text;
BEGIN
  UPDATE public.platform_admin_invites SET revoked_at=now() WHERE id=_id AND accepted_at IS NULL AND revoked_at IS NULL RETURNING email INTO _e;
  IF _e IS NULL THEN RETURN jsonb_build_object('status','not_open'); END IF;
  INSERT INTO public.platform_admin_audit(actor_id,action,target_email,detail) VALUES (_actor,'invite_revoke',_e,jsonb_build_object('invite_id',_id));
  RETURN jsonb_build_object('status','revoked');
END $$;

CREATE OR REPLACE FUNCTION public.platform_admin_claim(_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public, extensions AS $$
DECLARE _uid uuid := auth.uid(); _email text; _inv public.platform_admin_invites;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
  SELECT lower(email) INTO _email FROM auth.users WHERE id=_uid AND email_confirmed_at IS NOT NULL;
  IF _email IS NULL THEN RETURN jsonb_build_object('status','unverified_email'); END IF;
  SELECT * INTO _inv FROM public.platform_admin_invites WHERE token_hash=encode(extensions.digest(_token,'sha256'),'hex') FOR UPDATE;
  IF _inv.id IS NULL OR _inv.revoked_at IS NOT NULL OR _inv.accepted_at IS NOT NULL OR _inv.expires_at<now() THEN RETURN jsonb_build_object('status','invalid_or_expired'); END IF;
  IF _inv.email<>_email THEN RETURN jsonb_build_object('status','wrong_account'); END IF;
  UPDATE public.platform_admin_invites SET accepted_at=now(), accepted_by=_uid WHERE id=_inv.id;
  INSERT INTO public.user_roles(user_id,role) VALUES (_uid,'platform_admin') ON CONFLICT DO NOTHING;
  INSERT INTO public.platform_admin_audit(actor_id,action,target_user_id,target_email,detail) VALUES (_uid,'invite_claim',_uid,_email,jsonb_build_object('invite_id',_inv.id,'invited_by',_inv.created_by));
  RETURN jsonb_build_object('status','granted');
END $$;

REVOKE ALL ON FUNCTION public.platform_require_admin(), public.platform_admin_list(), public.platform_admin_grant(text), public.platform_admin_revoke(uuid,text), public.platform_owner_set(uuid,boolean,text), public.platform_admin_invite(text,int), public.platform_admin_invite_revoke(uuid), public.platform_admin_claim(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_admin_list(), public.platform_admin_grant(text), public.platform_admin_revoke(uuid,text), public.platform_owner_set(uuid,boolean,text), public.platform_admin_invite(text,int), public.platform_admin_invite_revoke(uuid), public.platform_admin_claim(text) TO authenticated;