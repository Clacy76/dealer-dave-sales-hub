ALTER TABLE public.diq_sales_access_requests ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.diq_sales_access_requests DROP CONSTRAINT diq_sales_access_requests_pkey;
ALTER TABLE public.diq_sales_access_requests ADD PRIMARY KEY (id);
ALTER TABLE public.diq_sales_access_requests ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.diq_sales_access_requests ADD COLUMN IF NOT EXISTS card_user uuid, ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'self', ADD COLUMN IF NOT EXISTS added_by uuid;
CREATE UNIQUE INDEX IF NOT EXISTS diq_sales_access_requests_card ON public.diq_sales_access_requests(card_user) WHERE card_user IS NOT NULL;
CREATE INDEX IF NOT EXISTS diq_sales_access_requests_email ON public.diq_sales_access_requests(lower(email));
DROP POLICY IF EXISTS "own sales access request" ON public.diq_sales_access_requests;
CREATE POLICY "own sales access request" ON public.diq_sales_access_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (lower(email) = lower(coalesce(auth.jwt()->>'email','')) AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL)));

-- confirmed account for an exact email (never name)
CREATE OR REPLACE FUNCTION public.diq_sales_confirmed_user(_email text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(trim(_email)) AND email_confirmed_at IS NOT NULL LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.diq_sales_confirmed_user(text) FROM PUBLIC, anon, authenticated;

-- attach a card to a verified rep (internal)
CREATE OR REPLACE FUNCTION public.diq_sales_link_card(_card uuid, _rep uuid, _actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _old uuid;
BEGIN
  SELECT assigned_rep INTO _old FROM public.diq_sales_cards WHERE user_id=_card AND linked_user_id IS NULL;
  IF NOT FOUND OR _old IS NOT DISTINCT FROM _rep THEN RETURN; END IF;
  PERFORM set_config('diq.card_assign','on',true);
  UPDATE public.diq_sales_cards SET assigned_rep=_rep WHERE user_id=_card;
  PERFORM set_config('diq.card_assign','',true);
  INSERT INTO public.diq_sales_card_assignments(card_user, from_rep, to_rep, changed_by, reason) VALUES (_card,_old,_rep,coalesce(_actor,_rep),'approved Sales access');
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_link_card(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;

-- one pending entry per card / per email; merges repeats
CREATE OR REPLACE FUNCTION public.diq_sales_pending_upsert(_email text, _name text, _card uuid, _source text, _actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _em text := lower(trim(coalesce(_email,''))); _id uuid; _uid uuid; _st text;
BEGIN
  IF _em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid login email' USING ERRCODE='22023'; END IF;
  _uid := public.diq_sales_confirmed_user(_em);
  IF _card IS NOT NULL THEN SELECT id, status INTO _id, _st FROM public.diq_sales_access_requests WHERE card_user=_card; END IF;
  IF _id IS NULL THEN
    SELECT id, status INTO _id, _st FROM public.diq_sales_access_requests
      WHERE lower(email)=_em AND (card_user IS NULL OR _card IS NULL OR card_user=_card) ORDER BY (status='pending') DESC, created_at LIMIT 1;
  END IF;
  IF _id IS NULL THEN
    INSERT INTO public.diq_sales_access_requests(email, full_name, card_user, source, added_by, user_id)
      VALUES (_em, left(nullif(trim(coalesce(_name,'')),''),120), _card, _source, _actor, _uid) RETURNING id INTO _id;
  ELSE
    UPDATE public.diq_sales_access_requests SET email=_em, full_name=coalesce(left(nullif(trim(coalesce(_name,'')),''),120), full_name),
      card_user=coalesce(card_user,_card), user_id=coalesce(_uid, CASE WHEN lower(email)=_em THEN user_id END),
      status=CASE WHEN status='rejected' AND _source<>'self' THEN 'pending' ELSE status END, updated_at=now()
      WHERE id=_id;
  END IF;
  -- already an active team member: verified identity, connect card, no new grant
  IF _uid IS NOT NULL AND EXISTS (SELECT 1 FROM public.diq_sales_staff WHERE user_id=_uid AND active) THEN
    IF _card IS NOT NULL THEN PERFORM public.diq_sales_link_card(_card,_uid,_actor); END IF;
    UPDATE public.diq_sales_access_requests SET status='approved', user_id=_uid, decided_at=coalesce(decided_at,now()) WHERE id=_id;
  END IF;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_pending_upsert(text,text,uuid,text,uuid) FROM PUBLIC, anon, authenticated;

-- admin: add a person (optionally for a card / to correct a card's login email)
CREATE OR REPLACE FUNCTION public.diq_sales_add_person(_email text, _name text DEFAULT NULL, _card uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); _id uuid; _r record;
BEGIN
  IF _card IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.diq_sales_cards WHERE user_id=_card AND linked_user_id IS NULL) THEN
    RAISE EXCEPTION 'That card belongs to its own account' USING ERRCODE='22023'; END IF;
  IF _card IS NOT NULL THEN UPDATE public.diq_sales_access_requests SET email=lower(trim(_email)), user_id=NULL, updated_at=now() WHERE card_user=_card AND status='pending'; END IF;
  _id := public.diq_sales_pending_upsert(_email,_name,_card,'admin',_actor);
  SELECT status, user_id INTO _r FROM public.diq_sales_access_requests WHERE id=_id;
  RETURN jsonb_build_object('status', CASE WHEN _r.status='approved' THEN 'already_active' ELSE 'pending' END, 'id', _id, 'has_login', _r.user_id IS NOT NULL);
END $$;

-- core approval by login email: grant + connect every pending card + mark approved (atomic)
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
  IF NOT (FOUND AND _cur.active AND _cur.role=_role) THEN
    INSERT INTO public.diq_sales_staff(user_id,email,role,active,granted_by) VALUES (_uid,_em,_role,true,_actor)
      ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role, active=true, email=EXCLUDED.email, granted_by=_actor, updated_at=now();
    INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email,role) VALUES (_actor,'grant',_uid,_em,_role);
    _granted := true;
  END IF;
  FOR _c IN SELECT card_user FROM public.diq_sales_access_requests WHERE (lower(email)=_em OR user_id=_uid) AND card_user IS NOT NULL AND status='pending' LOOP
    PERFORM public.diq_sales_link_card(_c,_uid,_actor);
  END LOOP;
  UPDATE public.diq_sales_access_requests SET status='approved', user_id=_uid, decided_by=_actor, decided_at=now(), updated_at=now()
    WHERE (lower(email)=_em OR user_id=_uid) AND status='pending';
  RETURN jsonb_build_object('status', CASE WHEN _granted THEN 'granted' ELSE 'already_active' END);
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_approve_email(text,text,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.diq_sales_approve_request(_id uuid, _role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); _em text;
BEGIN
  SELECT email INTO _em FROM public.diq_sales_access_requests WHERE id=_id FOR UPDATE;
  IF _em IS NULL THEN RAISE EXCEPTION 'Entry not found' USING ERRCODE='22023'; END IF;
  RETURN public.diq_sales_approve_email(_em,_role,_actor);
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_approve(_user_id uuid, _role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); _em text;
BEGIN
  SELECT lower(email) INTO _em FROM auth.users WHERE id=_user_id AND email_confirmed_at IS NOT NULL;
  IF _em IS NULL THEN RETURN jsonb_build_object('status','unverified_account'); END IF;
  RETURN public.diq_sales_approve_email(_em,_role,_actor);
END $$;

DROP FUNCTION IF EXISTS public.diq_sales_reject_request(uuid);
CREATE FUNCTION public.diq_sales_reject_request(_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); _em text;
BEGIN
  UPDATE public.diq_sales_access_requests SET status='rejected', decided_by=_actor, decided_at=now(), updated_at=now()
    WHERE id=_id AND status='pending' RETURNING email INTO _em;
  IF _em IS NULL THEN RETURN jsonb_build_object('status','not_pending'); END IF;
  INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email) VALUES (_actor,'reject_request',NULL,_em);
  RETURN jsonb_build_object('status','rejected');
END $$;

DROP FUNCTION IF EXISTS public.diq_sales_pending_requests();
CREATE FUNCTION public.diq_sales_pending_requests()
RETURNS TABLE(id uuid, email text, full_name text, note text, requested_at timestamptz, source text, card_user uuid, card_name text, account text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.platform_require_admin();
  RETURN QUERY SELECT r.id, r.email, r.full_name, r.note, r.updated_at, r.source, r.card_user, c.display_name,
    CASE WHEN public.diq_sales_confirmed_user(r.email) IS NOT NULL THEN 'confirmed'
         WHEN EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email)=lower(r.email)) THEN 'unconfirmed' ELSE 'none' END
    FROM public.diq_sales_access_requests r LEFT JOIN public.diq_sales_cards c ON c.user_id=r.card_user
    WHERE r.status='pending' ORDER BY r.created_at;
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_request_access(_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _em text; _name text; _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE='42501'; END IF;
  SELECT lower(u.email), coalesce(p.full_name, u.raw_user_meta_data->>'full_name') INTO _em, _name
    FROM auth.users u LEFT JOIN public.profiles p ON p.id=u.id WHERE u.id=_uid AND u.email_confirmed_at IS NOT NULL;
  IF _em IS NULL THEN RAISE EXCEPTION 'Confirm your email first' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.diq_sales_staff WHERE user_id=_uid AND active) THEN RETURN jsonb_build_object('status','already_active'); END IF;
  _id := public.diq_sales_pending_upsert(_em,_name,NULL,'self',_uid);
  UPDATE public.diq_sales_access_requests SET user_id=_uid, note=coalesce(left(nullif(trim(coalesce(_note,'')),''),300), note),
    status=CASE WHEN status='rejected' THEN 'pending' ELSE status END, updated_at=now() WHERE id=_id;
  RETURN jsonb_build_object('status','pending');
END $$;

-- admin-created card for someone without an account -> Pending entry immediately
CREATE OR REPLACE FUNCTION public.diq_sales_card_pending()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.linked_user_id IS NULL AND NEW.assigned_rep IS NULL AND NEW.email IS NOT NULL
     AND NEW.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     AND NOT EXISTS (SELECT 1 FROM public.diq_sales_access_requests WHERE card_user=NEW.user_id) THEN
    PERFORM public.diq_sales_pending_upsert(NEW.email, NEW.display_name, NEW.user_id, 'card', NEW.managed_by);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS diq_sales_card_pending ON public.diq_sales_cards;
CREATE TRIGGER diq_sales_card_pending AFTER INSERT OR UPDATE OF email ON public.diq_sales_cards FOR EACH ROW EXECUTE FUNCTION public.diq_sales_card_pending();

REVOKE ALL ON FUNCTION public.diq_sales_add_person(text,text,uuid), public.diq_sales_approve_request(uuid,text), public.diq_sales_reject_request(uuid), public.diq_sales_pending_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_add_person(text,text,uuid), public.diq_sales_approve_request(uuid,text), public.diq_sales_reject_request(uuid), public.diq_sales_pending_requests() TO authenticated;