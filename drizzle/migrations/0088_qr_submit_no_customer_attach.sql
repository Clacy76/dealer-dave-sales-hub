CREATE OR REPLACE FUNCTION public.dave_qr_submit(_secret text, _input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE c public.dave_qr_chats; s public.signage_signs; cfg public.dave_qr_settings; cust uuid; conv uuid; owner_id uuid; vehicle uuid; trade jsonb; transcript_line jsonb; BEGIN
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
 -- Unverified public contact details never attach to an existing customer record.
 INSERT INTO public.customers(dealership_id,first_name,email,phone,source,inquiry_source,vehicle_id,created_by,contact_consent_at,qr_sign_id,qr_campaign,qr_placement) VALUES(c.dealership_id,left(CASE WHEN c.test THEN '[TEST] ' ELSE '' END || trim(_input->>'name'),80),nullif(trim(_input->>'email'),''),nullif(trim(_input->>'phone'),''),'qr_scan',CASE WHEN s.journey='service' THEN 'service QR' ELSE 'general Dave QR' END,vehicle,owner_id,now(),s.id,s.campaign,s.placement) RETURNING id INTO cust;
 INSERT INTO public.conversations(dealership_id,customer_id,channel,handler,created_by,assigned_to) SELECT c.dealership_id,cust,'web_chat','dave',owner_id,x.assigned_to FROM public.customers x WHERE x.id=cust RETURNING id INTO conv;
 FOR transcript_line IN SELECT value FROM jsonb_array_elements(c.transcript) LOOP INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,conv,CASE WHEN transcript_line->>'role'='customer' THEN 'customer' ELSE 'dave' END,left(transcript_line->>'body',4000),NULL); END LOOP;
 INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,conv,'note',left('Customer explicitly submitted team follow-up; not marketing/SMS consent. Source: ' || CASE WHEN s.journey='service' THEN 'service QR' ELSE 'general Dave QR' END || '. Campaign: ' || s.campaign || '. Placement: ' || s.placement || '. Criteria: ' || coalesce((c.facts->'criteria')::text,'{}') || '. Customer-stated trade (not appraised): ' || coalesce(trade::text,'not shared') || '. Interest: ' || coalesce(_input->>'interest','') || '. Appointment request: ' || coalesce(_input->>'appointmentKind','none') || ' ' || coalesce(_input->>'requestedTime','') || ' — NOT BOOKED; human must confirm. No private service records accessed.',4000),NULL);
 UPDATE public.conversations SET handoff_status='requested',handoff_reason=CASE WHEN s.journey='service' THEN 'Service QR: customer requested BDC/sales follow-up' ELSE 'General QR: customer requested team follow-up' END WHERE id=conv;
 UPDATE public.dave_qr_chats SET customer_id=cust,conversation_id=conv,facts=facts || jsonb_build_object('trade',trade,'submission',_input-'email'-'phone','consentAt',now()) WHERE id=c.id;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(c.dealership_id,NULL,'dave.qr_handoff','conversation',conv,jsonb_build_object('sign',s.id,'campaign',s.campaign,'placement',s.placement,'test',c.test,'contactConsent',true,'tradeConsent',trade IS NOT NULL));
 RETURN jsonb_build_object('queued',true,'test',c.test);
 END $function$;