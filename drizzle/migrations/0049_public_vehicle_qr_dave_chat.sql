-- 1) Reviewed remediation 02: inquiry-specific immutable vehicle on conversations
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS conversations_inquiry_vehicle ON public.conversations(dealership_id,vehicle_id) WHERE vehicle_id IS NOT NULL;
COMMENT ON COLUMN public.conversations.vehicle_id IS 'Inquiry-specific vehicle. customers.vehicle_id remains legacy customer context; never overwrite previous inquiry history.';
UPDATE public.conversations conv SET vehicle_id=v.id
FROM public.dave_qr_chats chat JOIN public.vehicles v ON v.id=CASE WHEN chat.facts->'submission'->>'vehicleId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN (chat.facts->'submission'->>'vehicleId')::uuid END AND v.dealership_id=chat.dealership_id
WHERE conv.id=chat.conversation_id AND conv.dealership_id=chat.dealership_id AND conv.vehicle_id IS NULL;
CREATE OR REPLACE FUNCTION public.conversation_vehicle_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.vehicles v WHERE v.id=NEW.vehicle_id AND v.dealership_id=NEW.dealership_id) THEN RAISE EXCEPTION 'Inquiry vehicle must belong to the dealership'; END IF;
 IF TG_OP='UPDATE' AND OLD.vehicle_id IS DISTINCT FROM NEW.vehicle_id THEN RAISE EXCEPTION 'Inquiry vehicle is immutable; create a new inquiry'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS conversation_vehicle_guard ON public.conversations;
CREATE TRIGGER conversation_vehicle_guard BEFORE INSERT OR UPDATE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.conversation_vehicle_guard();

-- 2) Public vehicle-QR chats
CREATE TABLE public.vehicle_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  vehicle_title text NOT NULL DEFAULT '',
  dealer_name text NOT NULL DEFAULT '',
  secret_hash text NOT NULL UNIQUE,
  language text NOT NULL DEFAULT 'en',
  transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
  turns integer NOT NULL DEFAULT 0,
  contact_email text,
  customer_id uuid,
  conversation_id uuid,
  consumer_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days'
);
CREATE INDEX vehicle_chats_vehicle_recent ON public.vehicle_chats(vehicle_id, created_at);
CREATE INDEX vehicle_chats_consumer ON public.vehicle_chats(consumer_user_id) WHERE consumer_user_id IS NOT NULL;
GRANT SELECT ON public.vehicle_chats TO authenticated;
GRANT ALL ON public.vehicle_chats TO service_role;
ALTER TABLE public.vehicle_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customers read own vehicle chats" ON public.vehicle_chats FOR SELECT TO authenticated USING (consumer_user_id = auth.uid());
CREATE POLICY "dealer staff read vehicle chats" ON public.vehicle_chats FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));

CREATE OR REPLACE FUNCTION public.vehicle_chat_start(_token text, _lang text DEFAULT 'en') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v public.vehicles; dl public.dealerships; secret text; title text; greet text; lang text := CASE WHEN _lang='es' THEN 'es' ELSE 'en' END;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{16}$' THEN RAISE EXCEPTION 'Vehicle not found'; END IF;
  SELECT * INTO v FROM public.vehicles WHERE public_token=_token FOR UPDATE;
  IF v.id IS NULL OR v.status <> 'available' OR v.missing_since IS NOT NULL THEN RAISE EXCEPTION 'This vehicle is no longer available'; END IF;
  IF (SELECT count(*) FROM public.vehicle_chats WHERE vehicle_id=v.id AND created_at>now()-interval '1 hour')>=40 THEN RAISE EXCEPTION 'Dave is busy for this vehicle. Please try again shortly'; END IF;
  IF (SELECT count(*) FROM public.vehicle_chats WHERE dealership_id=v.dealership_id AND created_at>now()-interval '1 hour')>=400 THEN RAISE EXCEPTION 'Dave is busy right now. Please try again shortly'; END IF;
  SELECT * INTO dl FROM public.dealerships WHERE id=v.dealership_id;
  title := trim(concat_ws(' ', v.year::text, v.make, v.model, v.trim_level));
  greet := CASE WHEN lang='es'
    THEN 'Hola, soy Dave, un asistente de IA de ' || dl.name || '. Veo que está viendo el ' || title || '. ¿Qué le gustaría saber?'
    ELSE 'Hi, I''m Dave, an AI assistant for ' || dl.name || '. I see you''re looking at the ' || title || '. What would you like to know?' END;
  secret := encode(extensions.gen_random_bytes(32),'hex');
  INSERT INTO public.vehicle_chats(dealership_id,vehicle_id,vehicle_title,dealer_name,secret_hash,language,transcript)
  VALUES(v.dealership_id,v.id,title,dl.name,encode(sha256(convert_to(secret,'UTF8')),'hex'),lang,jsonb_build_array(jsonb_build_object('role','dave','body',greet)));
  RETURN jsonb_build_object('secret',secret,'greeting',greet,'title',title,'dealer',dl.name);
END $$;

CREATE OR REPLACE FUNCTION public.vehicle_chat_get(_secret text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.vehicle_chats; tok text;
BEGIN
  IF _secret IS NULL OR _secret !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Chat expired. Please scan again'; END IF;
  SELECT * INTO c FROM public.vehicle_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now();
  IF c.id IS NULL THEN RAISE EXCEPTION 'Chat expired. Please scan again'; END IF;
  SELECT public_token INTO tok FROM public.vehicles WHERE id=c.vehicle_id;
  RETURN jsonb_build_object('token',tok,'transcript',c.transcript,'turns',c.turns,'language',c.language,'dealer',c.dealer_name,'title',c.vehicle_title,'submitted',c.conversation_id IS NOT NULL);
END $$;

CREATE OR REPLACE FUNCTION public.vehicle_chat_append(_secret text, _customer text, _dave text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.vehicle_chats;
BEGIN
  IF _secret IS NULL OR _secret !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Chat expired. Please scan again'; END IF;
  SELECT * INTO c FROM public.vehicle_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now() FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Chat expired. Please scan again'; END IF;
  IF c.turns >= 30 THEN RAISE EXCEPTION 'This chat reached its limit. Leave your details and the team will follow up'; END IF;
  IF length(coalesce(_customer,'')) NOT BETWEEN 1 AND 1000 OR length(coalesce(_dave,'')) NOT BETWEEN 1 AND 3000 THEN RAISE EXCEPTION 'Message too long'; END IF;
  UPDATE public.vehicle_chats SET turns=turns+1, transcript=transcript || jsonb_build_array(jsonb_build_object('role','customer','body',_customer), jsonb_build_object('role','dave','body',_dave)) WHERE id=c.id;
  IF c.conversation_id IS NOT NULL THEN
    INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES
      (c.dealership_id,c.conversation_id,'customer',_customer,NULL),(c.dealership_id,c.conversation_id,'dave',_dave,NULL);
  END IF;
  RETURN c.turns+1;
END $$;

CREATE OR REPLACE FUNCTION public.vehicle_chat_submit(_secret text, _input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.vehicle_chats; em text; ph text; nm text; cust uuid; conv uuid; owner_id uuid; line jsonb; appt text;
BEGIN
  IF _secret IS NULL OR _secret !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Chat expired. Please scan again'; END IF;
  SELECT * INTO c FROM public.vehicle_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now() FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Chat expired. Please scan again'; END IF;
  IF c.conversation_id IS NOT NULL THEN RETURN jsonb_build_object('queued',true); END IF;
  IF pg_column_size(_input) > 4000 THEN RAISE EXCEPTION 'Keep details concise'; END IF;
  nm := left(trim(coalesce(_input->>'name','')),80);
  em := lower(nullif(trim(coalesce(_input->>'email','')),''));
  ph := nullif(trim(coalesce(_input->>'phone','')),'');
  IF coalesce((_input->>'consent')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Please agree to share your details with the dealership'; END IF;
  IF length(nm) < 1 THEN RAISE EXCEPTION 'Enter your name'; END IF;
  IF em IS NULL OR length(em) > 200 OR em !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Enter a valid email'; END IF;
  IF ph IS NULL OR length(regexp_replace(ph,'[^0-9]','','g')) NOT BETWEEN 7 AND 15 THEN RAISE EXCEPTION 'Enter a valid phone number'; END IF;
  IF (SELECT count(*) FROM public.vehicle_chats WHERE dealership_id=c.dealership_id AND conversation_id IS NOT NULL AND contact_email=em AND created_at>now()-interval '1 hour')>=5 THEN RAISE EXCEPTION 'Too many requests. Please try again later'; END IF;
  appt := CASE WHEN _input->>'appointment' IN ('test_drive','appraisal') THEN _input->>'appointment' ELSE 'none' END;
  SELECT user_id INTO owner_id FROM public.memberships WHERE dealership_id=c.dealership_id AND active AND role IN ('owner','sales_manager') ORDER BY CASE WHEN role='owner' THEN 0 ELSE 1 END, created_at LIMIT 1;
  IF owner_id IS NULL THEN RAISE EXCEPTION 'The dealership team is not set up yet'; END IF;
  -- Match existing customers without modifying them (unverified visitor input).
  SELECT id INTO cust FROM public.customers WHERE dealership_id=c.dealership_id
    AND (lower(email)=em OR regexp_replace(coalesce(phone,''),'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g')) ORDER BY created_at LIMIT 1;
  IF cust IS NULL THEN
    INSERT INTO public.customers(dealership_id,first_name,email,phone,source,inquiry_source,vehicle_id,created_by,contact_consent_at)
    VALUES(c.dealership_id,nm,em,ph,'qr_scan','vehicle QR',c.vehicle_id,owner_id,now()) RETURNING id INTO cust;
  END IF;
  INSERT INTO public.conversations(dealership_id,customer_id,channel,handler,created_by,assigned_to,vehicle_id)
    SELECT c.dealership_id,cust,'web_chat','dave',owner_id,x.assigned_to,c.vehicle_id FROM public.customers x WHERE x.id=cust RETURNING id INTO conv;
  FOR line IN SELECT value FROM jsonb_array_elements(c.transcript) LOOP
    INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id)
    VALUES(c.dealership_id,conv,CASE WHEN line->>'role'='customer' THEN 'customer' ELSE 'dave' END,left(line->>'body',4000),NULL);
  END LOOP;
  INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,conv,'note',left(
    'Vehicle QR inquiry: ' || c.vehicle_title || '. Customer name: ' || nm || '. Contact consent given' ||
    CASE WHEN coalesce((_input->>'followup')::boolean,false) THEN '; opted in to vehicle-only follow-up from Dave' ELSE '; no follow-up opt-in' END ||
    '. Request: ' || CASE appt WHEN 'test_drive' THEN 'test drive' WHEN 'appraisal' THEN 'trade appraisal' ELSE 'questions only' END ||
    coalesce(' ' || nullif(left(_input->>'time',200),''),'') || ' (NOT booked; staff must confirm).' ||
    coalesce(E'\nCustomer-stated trade (not appraised): ' || nullif(left(_input->>'trade',300),''),'') ||
    CASE WHEN EXISTS(SELECT 1 FROM public.customers x WHERE x.id=cust AND x.created_at < now()) AND cust IS NOT NULL THEN '' ELSE '' END, 4000), NULL);
  UPDATE public.conversations SET handoff_status='requested', handoff_reason='Vehicle QR: customer asked for the team about ' || c.vehicle_title WHERE id=conv;
  UPDATE public.vehicle_chats SET customer_id=cust, conversation_id=conv, contact_email=em WHERE id=c.id;
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
    VALUES(c.dealership_id,NULL,'dave.vehicle_qr_lead','conversation',conv,jsonb_build_object('vehicle',c.vehicle_id,'followupOptIn',coalesce((_input->>'followup')::boolean,false),'appointment',appt));
  RETURN jsonb_build_object('queued',true);
END $$;

CREATE OR REPLACE FUNCTION public.vehicle_chat_claim(_secrets text[]) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE em text; n integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT lower(email) INTO em FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
  IF em IS NULL OR coalesce(array_length(_secrets,1),0) > 50 THEN RETURN 0; END IF;
  UPDATE public.vehicle_chats SET consumer_user_id=auth.uid()
   WHERE consumer_user_id IS NULL AND contact_email=em
     AND secret_hash IN (SELECT encode(sha256(convert_to(s,'UTF8')),'hex') FROM unnest(_secrets) s WHERE s ~ '^[a-f0-9]{64}$');
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.vehicle_chat_start(text,text), public.vehicle_chat_get(text), public.vehicle_chat_append(text,text,text), public.vehicle_chat_submit(text,jsonb), public.vehicle_chat_claim(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vehicle_chat_start(text,text), public.vehicle_chat_get(text), public.vehicle_chat_append(text,text,text), public.vehicle_chat_submit(text,jsonb) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vehicle_chat_claim(text[]) TO authenticated;