ALTER TABLE public.diq_sales_access_requests DROP CONSTRAINT IF EXISTS diq_sales_access_requests_status_check;
ALTER TABLE public.diq_sales_access_requests ADD CONSTRAINT diq_sales_access_requests_status_check CHECK (status IN ('pending','preapproved','approved','rejected'));

-- core: also link preapproved entries
CREATE OR REPLACE FUNCTION public.diq_sales_approve_email(_email text, _role text, _actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _em text := lower(trim(_email)); _uid uuid; _cur record; _granted boolean := false; _c uuid;
BEGIN
  IF _role NOT IN ('rep','manager') THEN RAISE EXCEPTION 'Role must be rep or manager' USING ERRCODE='22023'; END IF;
  _uid := public.diq_sales_confirmed_user(_em);
  IF _uid IS NULL THEN
    RETURN jsonb_build_object('status', CASE WHEN EXISTS (SELECT 1 FROM auth.users WHERE lower(email)=_em) THEN 'unverified_account' ELSE 'no_account' END);
  END IF;
  SELECT role, active INTO _cur FROM public.diq_sales_staff WHERE user_id=_uid FOR UPDATE;
  IF NOT (FOUND AND _cur.active AND (_cur.role=_role OR _cur.role='manager')) THEN
    INSERT INTO public.diq_sales_staff(user_id,email,role,active,granted_by) VALUES (_uid,_em,_role,true,_actor)
      ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role, active=true, email=EXCLUDED.email, granted_by=_actor, updated_at=now();
    INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email,role) VALUES (_actor,'grant',_uid,_em,_role);
    _granted := true;
  END IF;
  FOR _c IN SELECT card_user FROM public.diq_sales_access_requests WHERE (lower(email)=_em OR user_id=_uid) AND card_user IS NOT NULL AND status IN ('pending','preapproved') LOOP
    PERFORM public.diq_sales_link_card(_c,_uid,_actor);
  END LOOP;
  UPDATE public.diq_sales_access_requests SET status='approved', user_id=_uid, decided_by=coalesce(decided_by,_actor), decided_at=now(), updated_at=now()
    WHERE (lower(email)=_em OR user_id=_uid) AND status IN ('pending','preapproved');
  RETURN jsonb_build_object('status', CASE WHEN _granted THEN 'granted' ELSE 'already_active' END);
END $$;

-- admin entry = approval (rep); links now if confirmed login exists, else preapproved
CREATE OR REPLACE FUNCTION public.diq_sales_preapprove(_id uuid, _actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _em text; _r jsonb;
BEGIN
  SELECT email INTO _em FROM public.diq_sales_access_requests WHERE id=_id;
  UPDATE public.diq_sales_access_requests SET status='preapproved', decided_by=_actor, decided_at=now(), updated_at=now() WHERE id=_id AND status IN ('pending','rejected');
  _r := public.diq_sales_approve_email(_em,'rep',_actor);
  IF _r->>'status' IN ('granted','already_active') THEN RETURN _r; END IF;
  INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email,role) VALUES (_actor,'preapprove',NULL,_em,'rep');
  RETURN jsonb_build_object('status','preapproved');
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_preapprove(uuid,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.diq_sales_add_person(_email text, _name text DEFAULT NULL, _card uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); _id uuid;
BEGIN
  IF _card IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.diq_sales_cards WHERE user_id=_card AND linked_user_id IS NULL) THEN
    RAISE EXCEPTION 'That card belongs to its own account' USING ERRCODE='22023'; END IF;
  IF _card IS NOT NULL THEN UPDATE public.diq_sales_access_requests SET email=lower(trim(_email)), user_id=NULL, updated_at=now() WHERE card_user=_card AND status IN ('pending','preapproved'); END IF;
  _id := public.diq_sales_pending_upsert(_email,_name,_card,'admin',_actor);
  RETURN public.diq_sales_preapprove(_id,_actor) || jsonb_build_object('id',_id);
END $$;

-- admin-created card -> preapproved immediately
CREATE OR REPLACE FUNCTION public.diq_sales_card_pending()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _id uuid;
BEGIN
  IF NEW.linked_user_id IS NULL AND NEW.assigned_rep IS NULL AND NEW.email IS NOT NULL
     AND NEW.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     AND NOT EXISTS (SELECT 1 FROM public.diq_sales_access_requests WHERE card_user=NEW.user_id) THEN
    _id := public.diq_sales_pending_upsert(NEW.email, NEW.display_name, NEW.user_id, 'card', NEW.managed_by);
    IF public.diq_sales_card_admin(auth.uid()) THEN PERFORM public.diq_sales_preapprove(_id, auth.uid()); END IF;
  END IF;
  RETURN NULL;
END $$;

-- signed-in user claims an admin preapproval by exact confirmed email
CREATE OR REPLACE FUNCTION public.diq_sales_claim_preapproval()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _em text; _by uuid;
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('status','none'); END IF;
  SELECT lower(email) INTO _em FROM auth.users WHERE id=_uid AND email_confirmed_at IS NOT NULL;
  IF _em IS NULL THEN RETURN jsonb_build_object('status','none'); END IF;
  SELECT decided_by INTO _by FROM public.diq_sales_access_requests WHERE lower(email)=_em AND status='preapproved' ORDER BY decided_at LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('status','none'); END IF;
  RETURN public.diq_sales_approve_email(_em,'rep',_by);
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_claim_preapproval() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_claim_preapproval() TO authenticated;

DROP FUNCTION IF EXISTS public.diq_sales_pending_requests();
CREATE FUNCTION public.diq_sales_pending_requests()
RETURNS TABLE(id uuid, email text, full_name text, note text, requested_at timestamptz, source text, card_user uuid, card_name text, account text, status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.platform_require_admin();
  RETURN QUERY SELECT r.id, r.email, r.full_name, r.note, r.updated_at, r.source, r.card_user, c.display_name,
    CASE WHEN public.diq_sales_confirmed_user(r.email) IS NOT NULL THEN 'confirmed'
         WHEN EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email)=lower(r.email)) THEN 'unconfirmed' ELSE 'none' END, r.status
    FROM public.diq_sales_access_requests r LEFT JOIN public.diq_sales_cards c ON c.user_id=r.card_user
    WHERE r.status IN ('pending','preapproved') ORDER BY r.status, r.created_at;
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_pending_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_pending_requests() TO authenticated;