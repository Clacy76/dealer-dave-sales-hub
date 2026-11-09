-- PROPOSAL ONLY: apply via migration tool only after isolated staging confirmation.
ALTER TABLE public.conversations ADD COLUMN vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL;
CREATE INDEX conversations_inquiry_vehicle ON public.conversations(dealership_id,vehicle_id) WHERE vehicle_id IS NOT NULL;
COMMENT ON COLUMN public.conversations.vehicle_id IS 'Inquiry-specific vehicle. customers.vehicle_id remains legacy customer context; never overwrite previous inquiry history.';
-- Backfill only explicitly recorded QR submissions; do not guess from customers.vehicle_id.
UPDATE public.conversations conv SET vehicle_id=v.id
FROM public.dave_qr_chats chat JOIN public.vehicles v ON v.id=CASE WHEN chat.facts->'submission'->>'vehicleId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN (chat.facts->'submission'->>'vehicleId')::uuid END AND v.dealership_id=chat.dealership_id
WHERE conv.id=chat.conversation_id AND conv.dealership_id=chat.dealership_id;
CREATE FUNCTION public.conversation_vehicle_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.vehicles v WHERE v.id=NEW.vehicle_id AND v.dealership_id=NEW.dealership_id) THEN RAISE EXCEPTION 'Inquiry vehicle must belong to the dealership'; END IF;
 IF TG_OP='UPDATE' AND OLD.vehicle_id IS DISTINCT FROM NEW.vehicle_id THEN RAISE EXCEPTION 'Inquiry vehicle is immutable; create a new inquiry'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER conversation_vehicle_guard BEFORE INSERT OR UPDATE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.conversation_vehicle_guard();
CREATE OR REPLACE FUNCTION public.dave_qr_submit(_secret text,_input jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c public.dave_qr_chats; s public.signage_signs; cfg public.dave_qr_settings; cust uuid; conv uuid; owner_id uuid; vehicle uuid; trade jsonb; transcript_line jsonb; BEGIN
 SELECT * INTO c FROM public.dave_qr_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now() AND revoked_at IS NULL FOR UPDATE;
 IF c.id IS NULL OR _secret !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Chat access expired or invalid'; END IF;
 IF c.conversation_id IS NOT NULL THEN RETURN jsonb_build_object('queued',true,'test',c.test); END IF;
 SELECT * INTO s FROM public.signage_signs WHERE id=c.sign_id; IF public.dave_qr_context(s.token) IS NULL THEN RAISE EXCEPTION 'Dave has been disabled for this sign'; END IF;
 IF coalesce((_input->>'consent')::boolean,false)<>true OR length(trim(coalesce(_input->>'name','')))<1 OR length(_input->>'name')>80 OR (nullif(trim(_input->>'email'),'') IS NULL AND nullif(trim(_input->>'phone'),'') IS NULL) OR length(coalesce(_input->>'email',''))>200 OR length(coalesce(_input->>'phone',''))>40 THEN RAISE EXCEPTION 'Affirmative submission, name, contact and consent required'; END IF;
 IF nullif(_input->>'email','') IS NOT NULL AND _input->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Valid email required'; END IF;
 SELECT * INTO cfg FROM public.dave_qr_settings WHERE dealership_id=c.dealership_id;
 trade=CASE WHEN cfg.service_trade_enabled AND s.journey='service' AND coalesce((_input->>'tradeConsent')::boolean,false) THEN _input->'trade' ELSE NULL END;
 IF pg_column_size(_input)>4000 OR length(coalesce(_input->>'requestedTime',''))>200 THEN RAISE EXCEPTION 'Keep requested details concise'; END IF;
 vehicle=nullif(_input->>'vehicleId','')::uuid;
 IF vehicle IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.vehicles v WHERE v.id=vehicle AND v.dealership_id=c.dealership_id AND v.public_visible AND v.status='available' AND v.missing_since IS NULL AND (c.test OR v.last_seen_at>now()-make_interval(hours=>cfg.inventory_max_age_hours))) THEN RAISE EXCEPTION 'Selected vehicle is no longer eligible. Refresh inventory'; END IF;
 SELECT user_id INTO owner_id FROM public.memberships WHERE dealership_id=c.dealership_id AND active AND role IN('owner','sales_manager') ORDER BY CASE WHEN role='owner' THEN 0 ELSE 1 END,created_at LIMIT 1;
 IF owner_id IS NULL THEN RAISE EXCEPTION 'No authorized team is configured'; END IF;
 SELECT id INTO cust FROM public.customers WHERE dealership_id=c.dealership_id AND (NOT c.test OR first_name LIKE '[TEST]%') AND ((nullif(trim(_input->>'email'),'') IS NOT NULL AND lower(email)=lower(trim(_input->>'email'))) OR (length(regexp_replace(coalesce(_input->>'phone',''),'[^0-9]','','g'))>=7 AND regexp_replace(coalesce(phone,''),'[^0-9]','','g')=regexp_replace(_input->>'phone','[^0-9]','','g'))) LIMIT 1;
 IF cust IS NULL THEN INSERT INTO public.customers(dealership_id,first_name,email,phone,source,inquiry_source,vehicle_id,created_by,contact_consent_at,qr_sign_id,qr_campaign,qr_placement) VALUES(c.dealership_id,left(CASE WHEN c.test THEN '[TEST] ' ELSE '' END || trim(_input->>'name'),80),nullif(trim(_input->>'email'),''),nullif(trim(_input->>'phone'),''),'qr_scan',CASE WHEN s.journey='service' THEN 'service QR' ELSE 'general Dave QR' END,vehicle,owner_id,now(),s.id,s.campaign,s.placement) RETURNING id INTO cust; END IF;
 INSERT INTO public.conversations(dealership_id,customer_id,channel,handler,created_by,assigned_to,vehicle_id) SELECT c.dealership_id,cust,'web_chat','dave',owner_id,x.assigned_to,vehicle FROM public.customers x WHERE x.id=cust RETURNING id INTO conv;
 FOR transcript_line IN SELECT value FROM jsonb_array_elements(c.transcript) LOOP INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,conv,CASE WHEN transcript_line->>'role'='customer' THEN 'customer' ELSE 'dave' END,left(transcript_line->>'body',4000),NULL); END LOOP;
 INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,conv,'note',left('Customer explicitly submitted team follow-up; not marketing/SMS consent. Source: ' || CASE WHEN s.journey='service' THEN 'service QR' ELSE 'general Dave QR' END || '. Campaign: ' || s.campaign || '. Placement: ' || s.placement || '. Criteria: ' || coalesce((c.facts->'criteria')::text,'{}') || '. Customer-stated trade (not appraised): ' || coalesce(trade::text,'not shared') || '. Interest: ' || coalesce(_input->>'interest','') || '. Appointment request: ' || coalesce(_input->>'appointmentKind','none') || ' ' || coalesce(_input->>'requestedTime','') || ' — NOT BOOKED; human must confirm. No private service records accessed.',4000),NULL);
 UPDATE public.conversations SET handoff_status='requested',handoff_reason=CASE WHEN s.journey='service' THEN 'Service QR: customer requested BDC/sales follow-up' ELSE 'General QR: customer requested team follow-up' END WHERE id=conv;
 UPDATE public.dave_qr_chats SET customer_id=cust,conversation_id=conv,facts=facts || jsonb_build_object('trade',trade,'submission',_input-'email'-'phone','consentAt',now()) WHERE id=c.id;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(c.dealership_id,NULL,'dave.qr_handoff','conversation',conv,jsonb_build_object('sign',s.id,'campaign',s.campaign,'placement',s.placement,'test',c.test,'contactConsent',true,'tradeConsent',trade IS NOT NULL));
 RETURN jsonb_build_object('queued',true,'test',c.test);
 END $$;
REVOKE ALL ON FUNCTION public.dave_qr_submit(text,jsonb) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.dave_qr_submit(text,jsonb) TO anon,authenticated,service_role;
