CREATE TABLE public.diq_sales_cards (
  user_id uuid PRIMARY KEY,
  token text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text,'-',''),1,16),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 80),
  title text CHECK (title IS NULL OR length(title) <= 80),
  phone text CHECK (phone IS NULL OR length(phone) <= 40),
  email text CHECK (email IS NULL OR (length(email) <= 200 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  bio text CHECK (bio IS NULL OR length(bio) <= 400),
  avatar_path text CHECK (avatar_path IS NULL OR avatar_path ~ '^[0-9a-f-]{36}/sales-card-[0-9]+\.(jpg|png|webp)$'),
  active boolean NOT NULL DEFAULT true,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.diq_sales_card_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_user uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('chat','lead')),
  visitor text NOT NULL CHECK (length(visitor) <= 128),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diq_sales_card_events_idx ON public.diq_sales_card_events(card_user, kind, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.diq_sales_cards TO authenticated;
GRANT ALL ON public.diq_sales_cards, public.diq_sales_card_events TO service_role;
ALTER TABLE public.diq_sales_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diq_sales_card_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.diq_sales_card_admin(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT _uid IS NOT NULL AND _uid = auth.uid() AND public.has_role(_uid,'platform_admin')
    AND coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
$$;
REVOKE ALL ON FUNCTION public.diq_sales_card_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_card_admin(uuid) TO authenticated, service_role;

CREATE POLICY "own card or admin read" ON public.diq_sales_cards FOR SELECT TO authenticated
  USING ((user_id = auth.uid() AND public.diq_sales_role(auth.uid()) IS NOT NULL) OR public.diq_sales_card_admin(auth.uid()));
CREATE POLICY "own card create" ON public.diq_sales_cards FOR INSERT TO authenticated
  WITH CHECK ((user_id = auth.uid() AND public.diq_sales_role(auth.uid()) IS NOT NULL)
    OR (public.diq_sales_card_admin(auth.uid()) AND EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = diq_sales_cards.user_id AND s.active)));
CREATE POLICY "own card or admin edit" ON public.diq_sales_cards FOR UPDATE TO authenticated
  USING ((user_id = auth.uid() AND public.diq_sales_role(auth.uid()) IS NOT NULL) OR public.diq_sales_card_admin(auth.uid()))
  WITH CHECK ((user_id = auth.uid() AND public.diq_sales_role(auth.uid()) IS NOT NULL) OR public.diq_sales_card_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.diq_sales_card_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.token <> OLD.token OR NEW.user_id <> OLD.user_id) THEN
    RAISE EXCEPTION 'Card identity cannot change' USING ERRCODE='42501';
  END IF;
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL THEN
    NEW.token := substr(replace(gen_random_uuid()::text,'-',''),1,16);
  END IF;
  IF NEW.avatar_path IS NOT NULL AND split_part(NEW.avatar_path,'/',1) <> NEW.user_id::text THEN
    RAISE EXCEPTION 'Photo must belong to the card owner' USING ERRCODE='42501';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_card_guard BEFORE INSERT OR UPDATE ON public.diq_sales_cards
  FOR EACH ROW EXECUTE FUNCTION public.diq_sales_card_guard();

-- Admin list: platform admin (aal2) sees every active sales staff member with their card (if any).
CREATE OR REPLACE FUNCTION public.diq_sales_card_roster()
RETURNS TABLE(user_id uuid, email text, role text, staff_active boolean, has_card boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.diq_sales_card_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Platform admin with two-step verification required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT s.user_id, s.email, s.role, s.active, EXISTS (SELECT 1 FROM public.diq_sales_cards c WHERE c.user_id = s.user_id)
    FROM public.diq_sales_staff s
    UNION ALL
    SELECT c.user_id, coalesce(u.email::text,''), 'platform_admin', true, true FROM public.diq_sales_cards c
      LEFT JOIN auth.users u ON u.id = c.user_id
      WHERE NOT EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = c.user_id);
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_card_roster() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_card_roster() TO authenticated;

-- Public read: only safe fields, only while the card is on and its owner still has Sales access (explicit grant or platform admin).
CREATE OR REPLACE FUNCTION public.diq_sales_public_card(_token text)
RETURNS TABLE(display_name text, title text, phone text, email text, bio text, avatar_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT c.display_name, c.title, c.phone, c.email, c.bio, c.avatar_path
  FROM public.diq_sales_cards c
  WHERE _token ~ '^[a-z0-9]{8,32}$' AND c.token = _token AND c.active
    AND (EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = c.user_id AND s.active)
         OR public.has_role(c.user_id,'platform_admin'))
$$;
REVOKE ALL ON FUNCTION public.diq_sales_public_card(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diq_sales_public_card(text) TO anon, authenticated, service_role;

-- Public chat budget: 40 turns/visitor/hour, 300 turns/card/hour.
CREATE OR REPLACE FUNCTION public.diq_sales_card_chat_tick(_token text, _visitor text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _u uuid;
BEGIN
  SELECT c.user_id INTO _u FROM public.diq_sales_cards c WHERE c.token = _token AND c.active
    AND (EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = c.user_id AND s.active) OR public.has_role(c.user_id,'platform_admin'));
  IF _u IS NULL OR _visitor IS NULL OR length(_visitor) NOT BETWEEN 8 AND 128 THEN RETURN false; END IF;
  IF (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='chat' AND visitor=_visitor AND created_at > now()-interval '1 hour') >= 40
     OR (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='chat' AND created_at > now()-interval '1 hour') >= 300 THEN
    RETURN false;
  END IF;
  INSERT INTO public.diq_sales_card_events(card_user, kind, visitor) VALUES (_u, 'chat', _visitor);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_card_chat_tick(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diq_sales_card_chat_tick(text,text) TO anon, authenticated, service_role;

-- Consented contact request -> lead in the card owner's My Leads (dedupe by email/phone for that rep), plus timeline note.
CREATE OR REPLACE FUNCTION public.diq_sales_card_lead(_token text, _visitor text, _name text, _store text, _phone text, _email text, _message text, _consent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _u uuid; _rep text; _p uuid; _ph text := nullif(regexp_replace(coalesce(_phone,''),'[^0-9+]','','g'),''); _em text := nullif(lower(trim(coalesce(_email,''))),'');
BEGIN
  IF _consent IS NOT TRUE THEN RAISE EXCEPTION 'Please agree to be contacted.' USING ERRCODE='22023'; END IF;
  SELECT c.user_id, c.display_name INTO _u, _rep FROM public.diq_sales_cards c WHERE c.token = _token AND c.active
    AND (EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = c.user_id AND s.active) OR public.has_role(c.user_id,'platform_admin'));
  IF _u IS NULL THEN RAISE EXCEPTION 'Card not found.' USING ERRCODE='22023'; END IF;
  IF length(trim(coalesce(_name,''))) NOT BETWEEN 1 AND 120 OR length(trim(coalesce(_store,''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Enter your name and dealership.' USING ERRCODE='22023'; END IF;
  IF _ph IS NULL AND _em IS NULL THEN RAISE EXCEPTION 'Enter a phone number or email.' USING ERRCODE='22023'; END IF;
  IF _em IS NOT NULL AND (length(_em) > 200 OR _em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN RAISE EXCEPTION 'Check the email address.' USING ERRCODE='22023'; END IF;
  IF _ph IS NOT NULL AND length(_ph) NOT BETWEEN 7 AND 20 THEN RAISE EXCEPTION 'Check the phone number.' USING ERRCODE='22023'; END IF;
  IF (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='lead' AND visitor=coalesce(_visitor,'') AND created_at > now()-interval '1 hour') >= 5
     OR (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='lead' AND created_at > now()-interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'Too many requests. Please try again later.' USING ERRCODE='22023'; END IF;
  INSERT INTO public.diq_sales_card_events(card_user, kind, visitor) VALUES (_u, 'lead', left(coalesce(_visitor,''),128));

  SELECT p.id INTO _p FROM public.diq_sales_prospects p
    WHERE p.assigned_rep = _u AND ((_em IS NOT NULL AND lower(p.email) = _em) OR (_ph IS NOT NULL AND regexp_replace(coalesce(p.phone,''),'[^0-9+]','','g') = _ph))
    ORDER BY p.created_at LIMIT 1;
  IF _p IS NULL THEN
    INSERT INTO public.diq_sales_prospects(store_name, contact_name, phone, email, assigned_rep, stage, created_by)
      VALUES (trim(_store), trim(_name), _ph, _em, _u, 'new', _u) RETURNING id INTO _p;
  END IF;
  INSERT INTO public.diq_sales_activities(prospect_id, author_id, kind, body)
    VALUES (_p, _u, 'note', left('Contact request from ' || _rep || '''s digital card (QR). Name: ' || trim(_name) || '. Dealership: ' || trim(_store)
      || coalesce('. Phone: ' || _ph, '') || coalesce('. Email: ' || _em, '') || '. Consent to be contacted: yes.'
      || coalesce(E'\n' || nullif(trim(_message),''), ''), 5000));
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_card_lead(text,text,text,text,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diq_sales_card_lead(text,text,text,text,text,text,text,boolean) TO anon, authenticated, service_role;

CREATE POLICY "sales card photos owner upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'staff-photos' AND (storage.foldername(name))[1] = auth.uid()::text AND name ~ '/sales-card-[0-9]+\.(jpg|png|webp)$' AND public.diq_sales_role(auth.uid()) IS NOT NULL);