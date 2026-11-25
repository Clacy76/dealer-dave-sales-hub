CREATE OR REPLACE FUNCTION public.diq_sales_grant(_email text, _role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _actor uuid := public.platform_require_admin(); _target uuid; _norm text := lower(trim(_email));
BEGIN
  IF _role NOT IN ('rep','manager') THEN RAISE EXCEPTION 'Role must be rep or manager'; END IF;
  SELECT id INTO _target FROM auth.users WHERE lower(email)=_norm AND email_confirmed_at IS NOT NULL;
  IF _target IS NULL THEN
    IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email)=_norm) THEN RETURN jsonb_build_object('status','unverified_account'); END IF;
    RETURN jsonb_build_object('status','no_account');
  END IF;
  INSERT INTO public.diq_sales_staff(user_id,email,role,active,granted_by) VALUES (_target,_norm,_role,true,_actor)
    ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role, active=true, email=EXCLUDED.email, granted_by=_actor, updated_at=now();
  INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email,role) VALUES (_actor,'grant',_target,_norm,_role);
  RETURN jsonb_build_object('status','granted');
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_grant(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_grant(text,text) TO authenticated;