CREATE TABLE public.diq_sales_access_requests (
  user_id uuid PRIMARY KEY,
  email text NOT NULL,
  full_name text,
  note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.diq_sales_access_requests TO authenticated;
GRANT ALL ON public.diq_sales_access_requests TO service_role;
ALTER TABLE public.diq_sales_access_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own sales access request" ON public.diq_sales_access_requests FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.diq_sales_request_access(_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _em text; _name text;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
  SELECT lower(u.email), coalesce(p.full_name, u.raw_user_meta_data->>'full_name') INTO _em, _name
    FROM auth.users u LEFT JOIN public.profiles p ON p.id=u.id WHERE u.id=_uid AND u.email_confirmed_at IS NOT NULL;
  IF _em IS NULL THEN RAISE EXCEPTION 'Confirm your email first' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.diq_sales_staff WHERE user_id=_uid AND active) THEN RETURN jsonb_build_object('status','already_active'); END IF;
  INSERT INTO public.diq_sales_access_requests(user_id,email,full_name,note) VALUES (_uid,_em,left(_name,120),left(nullif(trim(coalesce(_note,'')),''),300))
    ON CONFLICT (user_id) DO UPDATE SET status='pending', email=EXCLUDED.email, full_name=EXCLUDED.full_name, note=coalesce(EXCLUDED.note, diq_sales_access_requests.note), decided_by=NULL, decided_at=NULL, updated_at=now()
    WHERE diq_sales_access_requests.status <> 'pending';
  RETURN jsonb_build_object('status','pending');
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_find_users(_q text, _offset int DEFAULT 0)
RETURNS TABLE(user_id uuid, email text, full_name text, email_confirmed boolean, registered_at timestamptz, staff_role text, staff_active boolean, request_status text, is_platform_admin boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _t text := lower(trim(coalesce(_q,'')));
BEGIN
  PERFORM public.platform_require_admin();
  IF length(_t) < 2 THEN RAISE EXCEPTION 'Type at least 2 letters of a name or email' USING ERRCODE='22023'; END IF;
  _t := replace(replace(replace(_t,'\','\\'),'%','\%'),'_','\_');
  RETURN QUERY
    SELECT u.id, u.email::text, coalesce(p.full_name, u.raw_user_meta_data->>'full_name'), u.email_confirmed_at IS NOT NULL, u.created_at,
      s.role, s.active, r.status, public.has_role(u.id,'platform_admin')
    FROM auth.users u LEFT JOIN public.profiles p ON p.id=u.id
      LEFT JOIN public.diq_sales_staff s ON s.user_id=u.id LEFT JOIN public.diq_sales_access_requests r ON r.user_id=u.id
    WHERE lower(u.email) LIKE '%'||_t||'%' OR lower(coalesce(p.full_name, u.raw_user_meta_data->>'full_name','')) LIKE '%'||_t||'%'
    ORDER BY u.created_at DESC
    LIMIT 25 OFFSET greatest(coalesce(_offset,0),0);
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_pending_requests()
RETURNS TABLE(user_id uuid, email text, full_name text, note text, requested_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.platform_require_admin();
  RETURN QUERY SELECT r.user_id, r.email, r.full_name, r.note, r.updated_at FROM public.diq_sales_access_requests r
    WHERE r.status='pending' AND NOT EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id=r.user_id AND s.active)
    ORDER BY r.updated_at;
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_approve(_user_id uuid, _role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); _em text; _cur record;
BEGIN
  IF _role NOT IN ('rep','manager') THEN RAISE EXCEPTION 'Role must be rep or manager' USING ERRCODE='22023'; END IF;
  SELECT lower(email) INTO _em FROM auth.users WHERE id=_user_id AND email_confirmed_at IS NOT NULL;
  IF _em IS NULL THEN RETURN jsonb_build_object('status','unverified_account'); END IF;
  SELECT role, active INTO _cur FROM public.diq_sales_staff WHERE user_id=_user_id FOR UPDATE;
  IF FOUND AND _cur.active AND _cur.role=_role THEN
    UPDATE public.diq_sales_access_requests SET status='approved', decided_by=coalesce(decided_by,_actor), decided_at=coalesce(decided_at,now()), updated_at=now() WHERE user_id=_user_id AND status='pending';
    RETURN jsonb_build_object('status','already_active');
  END IF;
  INSERT INTO public.diq_sales_staff(user_id,email,role,active,granted_by) VALUES (_user_id,_em,_role,true,_actor)
    ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role, active=true, email=EXCLUDED.email, granted_by=_actor, updated_at=now();
  INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email,role) VALUES (_actor,'grant',_user_id,_em,_role);
  UPDATE public.diq_sales_access_requests SET status='approved', decided_by=_actor, decided_at=now(), updated_at=now() WHERE user_id=_user_id;
  RETURN jsonb_build_object('status','granted');
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_reject_request(_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); _em text;
BEGIN
  UPDATE public.diq_sales_access_requests SET status='rejected', decided_by=_actor, decided_at=now(), updated_at=now()
    WHERE user_id=_user_id AND status='pending' RETURNING email INTO _em;
  IF _em IS NULL THEN RETURN jsonb_build_object('status','not_pending'); END IF;
  INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email) VALUES (_actor,'reject_request',_user_id,_em);
  RETURN jsonb_build_object('status','rejected');
END $$;

REVOKE ALL ON FUNCTION public.diq_sales_request_access(text), public.diq_sales_find_users(text,int), public.diq_sales_pending_requests(), public.diq_sales_approve(uuid,text), public.diq_sales_reject_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_request_access(text), public.diq_sales_find_users(text,int), public.diq_sales_pending_requests(), public.diq_sales_approve(uuid,text), public.diq_sales_reject_request(uuid) TO authenticated;