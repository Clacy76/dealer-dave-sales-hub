ALTER TABLE public.diq_sales_cards ADD COLUMN IF NOT EXISTS assigned_rep uuid;
UPDATE public.diq_sales_cards SET assigned_rep = linked_user_id WHERE linked_user_id IS NOT NULL AND assigned_rep IS NULL;

CREATE TABLE IF NOT EXISTS public.diq_sales_card_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_user uuid NOT NULL,
  from_rep uuid,
  to_rep uuid NOT NULL,
  changed_by uuid NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.diq_sales_card_assignments TO authenticated;
GRANT ALL ON public.diq_sales_card_assignments TO service_role;
ALTER TABLE public.diq_sales_card_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "card assignment history for verified admins" ON public.diq_sales_card_assignments
  FOR SELECT TO authenticated USING (public.diq_sales_card_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.diq_sales_card_rep_eligible(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT _uid IS NOT NULL AND (EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id=_uid AND s.active) OR public.has_role(_uid,'platform_admin'))
$$;

CREATE OR REPLACE FUNCTION public.diq_sales_card_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.token <> OLD.token OR NEW.user_id <> OLD.user_id
      OR NEW.linked_user_id IS DISTINCT FROM OLD.linked_user_id OR NEW.managed_by IS DISTINCT FROM OLD.managed_by) THEN
    RAISE EXCEPTION 'Card identity cannot change' USING ERRCODE='42501';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_rep IS DISTINCT FROM OLD.assigned_rep
     AND coalesce(current_setting('diq.card_assign', true),'') <> 'on' THEN
    RAISE EXCEPTION 'Assigned rep changes only through an authorized assignment' USING ERRCODE='42501';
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
    IF NEW.linked_user_id IS NOT NULL THEN
      NEW.assigned_rep := NEW.linked_user_id;
    ELSIF NEW.assigned_rep IS NOT NULL AND NOT public.diq_sales_card_rep_eligible(NEW.assigned_rep) THEN
      RAISE EXCEPTION 'Assigned rep must be an active Sales team member' USING ERRCODE='42501';
    END IF;
    IF NEW.assigned_rep IS NULL THEN NEW.active := false; END IF;
    IF auth.uid() IS NOT NULL THEN
      NEW.token := substr(replace(gen_random_uuid()::text,'-',''),1,16);
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.active AND NOT OLD.active AND NEW.assigned_rep IS NULL THEN
    RAISE EXCEPTION 'Assign a sales rep before turning this card on' USING ERRCODE='42501';
  END IF;
  IF NEW.avatar_path IS NOT NULL AND split_part(NEW.avatar_path,'/',1) <> NEW.user_id::text THEN
    RAISE EXCEPTION 'Photo must belong to the card owner' USING ERRCODE='42501';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.diq_sales_card_assign(_card uuid, _rep uuid, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _old uuid; _linked uuid;
BEGIN
  IF NOT public.diq_sales_card_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Platform admin with two-step verification required' USING ERRCODE='42501'; END IF;
  SELECT assigned_rep, linked_user_id INTO _old, _linked FROM public.diq_sales_cards WHERE user_id=_card FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Card not found' USING ERRCODE='22023'; END IF;
  IF _linked IS NOT NULL THEN
    RAISE EXCEPTION 'This card belongs to its own account and stays assigned to that person' USING ERRCODE='42501'; END IF;
  IF NOT public.diq_sales_card_rep_eligible(_rep) THEN
    RAISE EXCEPTION 'Pick an active Sales team member' USING ERRCODE='22023'; END IF;
  IF _old IS NOT DISTINCT FROM _rep THEN RETURN; END IF;
  PERFORM set_config('diq.card_assign','on',true);
  UPDATE public.diq_sales_cards SET assigned_rep=_rep WHERE user_id=_card;
  PERFORM set_config('diq.card_assign','',true);
  INSERT INTO public.diq_sales_card_assignments(card_user, from_rep, to_rep, changed_by, reason)
    VALUES (_card, _old, _rep, auth.uid(), left(nullif(trim(coalesce(_reason,'')),''),300));
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_card_assign(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_card_assign(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.diq_sales_card_reps()
RETURNS TABLE(user_id uuid, email text, full_name text, role text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.diq_sales_card_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Platform admin with two-step verification required' USING ERRCODE='42501'; END IF;
  RETURN QUERY
    SELECT s.user_id, s.email, p.full_name, s.role FROM public.diq_sales_staff s LEFT JOIN public.profiles p ON p.id=s.user_id WHERE s.active
    UNION ALL
    SELECT r.user_id, coalesce(u.email::text,''), p.full_name, 'platform_admin' FROM public.user_roles r
      JOIN auth.users u ON u.id=r.user_id LEFT JOIN public.profiles p ON p.id=r.user_id
      WHERE r.role='platform_admin' AND NOT EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id=r.user_id AND s.active);
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_card_reps() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_card_reps() TO authenticated;

CREATE OR REPLACE FUNCTION public.diq_sales_card_lead(_token text, _visitor text, _name text, _store text, _phone text, _email text, _message text, _consent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE _card uuid; _rep_id uuid; _owner uuid; _rep text; _assign uuid; _p uuid; _ph text := nullif(regexp_replace(coalesce(_phone,''),'[^0-9+]','','g'),''); _em text := nullif(lower(trim(coalesce(_email,''))),'');
BEGIN
  IF _consent IS NOT TRUE THEN RAISE EXCEPTION 'Please agree to be contacted.' USING ERRCODE='22023'; END IF;
  SELECT c.user_id, c.assigned_rep, coalesce(c.assigned_rep, c.linked_user_id, c.managed_by), c.display_name INTO _card, _rep_id, _owner, _rep
    FROM public.diq_sales_cards c WHERE c.token = _token AND c.active AND public.diq_sales_card_owner_live(coalesce(c.assigned_rep, c.linked_user_id), c.managed_by);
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
  -- The card's assigned rep (set only by the account itself or an audited admin assignment) owns the lead.
  _assign := CASE WHEN public.diq_sales_card_rep_eligible(_rep_id) THEN _rep_id END;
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
      || CASE WHEN _assign IS NULL THEN ' — card NEEDS A REP LINK; routed to the managing admin' ELSE '' END
      || '. Name: ' || trim(_name) || '. Dealership: ' || trim(_store)
      || coalesce('. Phone: ' || _ph, '') || coalesce('. Email: ' || _em, '') || '. Consent to be contacted: yes.'
      || coalesce(E'\n' || nullif(trim(_message),''), ''), 5000));
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.diq_sales_public_card(_token text)
 RETURNS TABLE(display_name text, title text, phone text, email text, bio text, avatar_path text, bio_es text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.display_name, c.title, c.phone, c.email, c.bio, c.avatar_path, c.bio_es
  FROM public.diq_sales_cards c
  WHERE _token ~ '^[a-z0-9]{8,32}$' AND c.token = _token AND c.active
    AND public.diq_sales_card_owner_live(coalesce(c.assigned_rep, c.linked_user_id), c.managed_by)
$$;