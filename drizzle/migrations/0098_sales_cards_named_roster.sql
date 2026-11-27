ALTER TABLE public.diq_sales_cards ADD COLUMN IF NOT EXISTS linked_user_id uuid, ADD COLUMN IF NOT EXISTS managed_by uuid;
UPDATE public.diq_sales_cards SET linked_user_id = user_id WHERE linked_user_id IS NULL AND managed_by IS NULL;
ALTER TABLE public.diq_sales_cards ADD CONSTRAINT diq_sales_cards_identity_chk
  CHECK ((linked_user_id IS NOT NULL AND linked_user_id = user_id) OR (linked_user_id IS NULL AND managed_by IS NOT NULL));
COMMENT ON COLUMN public.diq_sales_cards.user_id IS 'Card identity (permanent). Equals linked_user_id for account-linked cards; a random id (not an auth user) for admin-managed cards.';
COMMENT ON COLUMN public.diq_sales_cards.linked_user_id IS 'App account this card belongs to; NULL for admin-managed people without an account.';
COMMENT ON COLUMN public.diq_sales_cards.managed_by IS 'Platform admin who created an unlinked card; receives its leads as honest fallback owner.';

CREATE OR REPLACE FUNCTION public.diq_sales_card_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.token <> OLD.token OR NEW.user_id <> OLD.user_id
      OR NEW.linked_user_id IS DISTINCT FROM OLD.linked_user_id OR NEW.managed_by IS DISTINCT FROM OLD.managed_by) THEN
    RAISE EXCEPTION 'Card identity cannot change' USING ERRCODE='42501';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.linked_user_id IS NULL AND NEW.managed_by IS NULL THEN
      NEW.linked_user_id := NEW.user_id;
    ELSIF NEW.linked_user_id IS NULL THEN
      IF auth.uid() IS NOT NULL AND (NOT public.diq_sales_card_admin(auth.uid()) OR NEW.managed_by <> auth.uid()) THEN
        RAISE EXCEPTION 'Only a verified platform admin can create a card for someone without an account' USING ERRCODE='42501';
      END IF;
      IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW.user_id) THEN
        RAISE EXCEPTION 'Card identity collides with an account' USING ERRCODE='42501';
      END IF;
    ELSIF NEW.linked_user_id <> NEW.user_id THEN
      RAISE EXCEPTION 'Linked card identity mismatch' USING ERRCODE='42501';
    END IF;
    IF auth.uid() IS NOT NULL THEN
      NEW.token := substr(replace(gen_random_uuid()::text,'-',''),1,16);
    END IF;
  END IF;
  IF NEW.avatar_path IS NOT NULL AND split_part(NEW.avatar_path,'/',1) <> NEW.user_id::text THEN
    RAISE EXCEPTION 'Photo must belong to the card owner' USING ERRCODE='42501';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE POLICY "admin managed card create" ON public.diq_sales_cards FOR INSERT TO authenticated
  WITH CHECK (linked_user_id IS NULL AND managed_by = auth.uid() AND public.diq_sales_card_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.diq_sales_card_owner_live(_linked uuid, _mgr uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT CASE WHEN _linked IS NOT NULL
    THEN EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = _linked AND s.active) OR public.has_role(_linked,'platform_admin')
    ELSE _mgr IS NOT NULL AND (public.has_role(_mgr,'platform_admin') OR EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = _mgr AND s.active AND s.role = 'manager'))
  END
$$;
REVOKE ALL ON FUNCTION public.diq_sales_card_owner_live(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_card_owner_live(uuid,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.diq_sales_public_card(_token text)
RETURNS TABLE(display_name text, title text, phone text, email text, bio text, avatar_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT c.display_name, c.title, c.phone, c.email, c.bio, c.avatar_path
  FROM public.diq_sales_cards c
  WHERE _token ~ '^[a-z0-9]{8,32}$' AND c.token = _token AND c.active
    AND public.diq_sales_card_owner_live(c.linked_user_id, c.managed_by)
$$;

CREATE OR REPLACE FUNCTION public.diq_sales_card_chat_tick(_token text, _visitor text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _u uuid;
BEGIN
  SELECT c.user_id INTO _u FROM public.diq_sales_cards c WHERE c.token = _token AND c.active
    AND public.diq_sales_card_owner_live(c.linked_user_id, c.managed_by);
  IF _u IS NULL OR _visitor IS NULL OR length(_visitor) NOT BETWEEN 8 AND 128 THEN RETURN false; END IF;
  IF (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='chat' AND visitor=_visitor AND created_at > now()-interval '1 hour') >= 40
     OR (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='chat' AND created_at > now()-interval '1 hour') >= 300 THEN
    RETURN false;
  END IF;
  INSERT INTO public.diq_sales_card_events(card_user, kind, visitor) VALUES (_u, 'chat', _visitor);
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_card_lead(_token text, _visitor text, _name text, _store text, _phone text, _email text, _message text, _consent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _card uuid; _linked uuid; _owner uuid; _rep text; _assign uuid; _p uuid; _ph text := nullif(regexp_replace(coalesce(_phone,''),'[^0-9+]','','g'),''); _em text := nullif(lower(trim(coalesce(_email,''))),'');
BEGIN
  IF _consent IS NOT TRUE THEN RAISE EXCEPTION 'Please agree to be contacted.' USING ERRCODE='22023'; END IF;
  SELECT c.user_id, c.linked_user_id, coalesce(c.linked_user_id, c.managed_by), c.display_name INTO _card, _linked, _owner, _rep
    FROM public.diq_sales_cards c WHERE c.token = _token AND c.active AND public.diq_sales_card_owner_live(c.linked_user_id, c.managed_by);
  IF _card IS NULL THEN RAISE EXCEPTION 'Card not found.' USING ERRCODE='22023'; END IF;
  IF length(trim(coalesce(_name,''))) NOT BETWEEN 1 AND 120 OR length(trim(coalesce(_store,''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Enter your name and dealership.' USING ERRCODE='22023'; END IF;
  IF _ph IS NULL AND _em IS NULL THEN RAISE EXCEPTION 'Enter a phone number or email.' USING ERRCODE='22023'; END IF;
  IF _em IS NOT NULL AND (length(_em) > 200 OR _em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN RAISE EXCEPTION 'Check the email address.' USING ERRCODE='22023'; END IF;
  IF _ph IS NOT NULL AND length(_ph) NOT BETWEEN 7 AND 20 THEN RAISE EXCEPTION 'Check the phone number.' USING ERRCODE='22023'; END IF;
  IF (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_card AND kind='lead' AND visitor=left(coalesce(_visitor,''),128) AND created_at > now()-interval '1 hour') >= 5
     OR (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_card AND kind='lead' AND created_at > now()-interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'Too many requests. Please try again later.' USING ERRCODE='22023'; END IF;
  INSERT INTO public.diq_sales_card_events(card_user, kind, visitor) VALUES (_card, 'lead', left(coalesce(_visitor,''),128));
  -- Linked, explicitly granted reps own the lead; otherwise the linked admin or the managing admin owns it as creator.
  _assign := CASE WHEN _linked IS NOT NULL AND EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id=_linked AND s.active) THEN _linked END;
  SELECT p.id INTO _p FROM public.diq_sales_prospects p
    WHERE (p.assigned_rep = _owner OR (p.assigned_rep IS NULL AND p.created_by = _owner))
      AND ((_em IS NOT NULL AND lower(p.email) = _em) OR (_ph IS NOT NULL AND regexp_replace(coalesce(p.phone,''),'[^0-9+]','','g') = _ph))
    ORDER BY p.created_at LIMIT 1;
  IF _p IS NULL THEN
    INSERT INTO public.diq_sales_prospects(store_name, contact_name, phone, email, assigned_rep, stage, created_by)
      VALUES (trim(_store), trim(_name), _ph, _em, _assign, 'new', _owner) RETURNING id INTO _p;
  END IF;
  INSERT INTO public.diq_sales_activities(prospect_id, author_id, kind, body)
    VALUES (_p, _owner, 'note', left('Contact request from ' || _rep || '''s digital card (QR)'
      || CASE WHEN _linked IS NULL THEN ' — admin-managed card with no app account; routed to the managing admin' ELSE '' END
      || '. Name: ' || trim(_name) || '. Dealership: ' || trim(_store)
      || coalesce('. Phone: ' || _ph, '') || coalesce('. Email: ' || _em, '') || '. Consent to be contacted: yes.'
      || coalesce(E'\n' || nullif(trim(_message),''), ''), 5000));
  RETURN true;
END $$;

CREATE POLICY "sales card photos admin upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'staff-photos' AND name ~ '^[0-9a-f-]{36}/sales-card-[0-9]+\.(jpg|png|webp)$'
    AND public.diq_sales_card_admin(auth.uid())
    AND EXISTS (SELECT 1 FROM public.diq_sales_cards c WHERE c.user_id::text = (storage.foldername(name))[1]));
CREATE POLICY "sales card photos admin read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'staff-photos' AND name ~ '^[0-9a-f-]{36}/sales-card-[0-9]+\.(jpg|png|webp)$'
    AND public.diq_sales_card_admin(auth.uid())
    AND EXISTS (SELECT 1 FROM public.diq_sales_cards c WHERE c.user_id::text = (storage.foldername(name))[1]));
CREATE POLICY "sales card photos admin delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'staff-photos' AND name ~ '^[0-9a-f-]{36}/sales-card-[0-9]+\.(jpg|png|webp)$'
    AND public.diq_sales_card_admin(auth.uid())
    AND EXISTS (SELECT 1 FROM public.diq_sales_cards c WHERE c.user_id::text = (storage.foldername(name))[1]));