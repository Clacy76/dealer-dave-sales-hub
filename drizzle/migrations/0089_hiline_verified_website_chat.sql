ALTER TABLE public.dave_qr_chats
  ADD COLUMN account_user_id uuid,
  ADD COLUMN entry text CHECK (entry IN ('website','qr')),
  ADD COLUMN selected_vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL;
CREATE INDEX dave_qr_chats_account ON public.dave_qr_chats(account_user_id, sign_id, created_at DESC) WHERE account_user_id IS NOT NULL;

CREATE FUNCTION public.dave_qr_verified_user() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM auth.users u WHERE u.id = auth.uid() AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND coalesce(u.is_anonymous, false) = false
$$;
REVOKE ALL ON FUNCTION public.dave_qr_verified_user() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.dave_qr_start_verified(_sign_token text, _entry text, _vehicle_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.dave_qr_verified_user(); r jsonb; s public.signage_signs; vid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting'; END IF;
  IF _entry IS NULL OR _entry NOT IN ('website','qr') THEN RAISE EXCEPTION 'Invalid entry'; END IF;
  IF (SELECT count(*) FROM public.dave_qr_chats WHERE account_user_id = uid AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'Too many new chats. Please continue your existing conversation'; END IF;
  r := public.dave_qr_start(_sign_token);
  SELECT * INTO s FROM public.signage_signs WHERE token = _sign_token;
  IF _vehicle_token IS NOT NULL THEN
    SELECT v.id INTO vid FROM public.vehicles v WHERE v.public_token = _vehicle_token AND v.dealership_id = s.dealership_id
      AND v.public_visible AND v.status = 'available' AND v.missing_since IS NULL;
    IF vid IS NULL THEN RAISE EXCEPTION 'That vehicle is not available at this dealership'; END IF;
  END IF;
  UPDATE public.dave_qr_chats SET account_user_id = uid, entry = _entry, selected_vehicle_id = vid
   WHERE secret_hash = encode(sha256(convert_to(r->>'secret','UTF8')),'hex') AND sign_id = s.id;
  RETURN r || jsonb_build_object('selectedVehicleToken', _vehicle_token);
END $$;

CREATE FUNCTION public.dave_qr_resume_verified(_sign_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.dave_qr_verified_user(); ctx jsonb; c public.dave_qr_chats; secret text; vtok text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting'; END IF;
  ctx := public.dave_qr_context(_sign_token); IF ctx IS NULL THEN RETURN NULL; END IF;
  SELECT q.* INTO c FROM public.dave_qr_chats q JOIN public.signage_signs s ON s.id = q.sign_id AND s.token = _sign_token
   WHERE q.account_user_id = uid AND q.expires_at > now() AND q.revoked_at IS NULL ORDER BY q.created_at DESC LIMIT 1 FOR UPDATE OF q;
  IF c.id IS NULL THEN RETURN NULL; END IF;
  secret := encode(extensions.gen_random_bytes(32),'hex');
  UPDATE public.dave_qr_chats SET secret_hash = encode(sha256(convert_to(secret,'UTF8')),'hex') WHERE id = c.id;
  SELECT v.public_token INTO vtok FROM public.vehicles v WHERE v.id = c.selected_vehicle_id AND v.dealership_id = c.dealership_id;
  RETURN jsonb_build_object('secret', secret, 'context', ctx, 'queued', c.conversation_id IS NOT NULL, 'selectedVehicleToken', vtok,
    'messages', coalesce((SELECT jsonb_agg(jsonb_build_object('role', e->>'role', 'body', e->>'body') ORDER BY n)
      FROM jsonb_array_elements(c.transcript) WITH ORDINALITY AS t(e, n) WHERE e->>'role' IN ('dave','customer')), '[]'::jsonb));
END $$;

CREATE FUNCTION public.dave_qr_verified_access(_secret text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _secret ~ '^[a-f0-9]{64}$' AND EXISTS (SELECT 1 FROM public.dave_qr_chats c WHERE c.secret_hash = encode(sha256(convert_to(_secret,'UTF8')),'hex')
    AND c.expires_at > now() AND c.revoked_at IS NULL AND c.account_user_id IS NOT NULL AND c.account_user_id = public.dave_qr_verified_user())
$$;

REVOKE ALL ON FUNCTION public.dave_qr_start_verified(text, text, text), public.dave_qr_resume_verified(text), public.dave_qr_verified_access(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dave_qr_start_verified(text, text, text), public.dave_qr_resume_verified(text), public.dave_qr_verified_access(text) TO authenticated, service_role;

ALTER TABLE public.conversation_messages ADD COLUMN qr_request_id uuid, ADD COLUMN qr_role text;
CREATE UNIQUE INDEX conversation_qr_completed_turn ON public.conversation_messages(conversation_id, qr_request_id, qr_role) WHERE qr_request_id IS NOT NULL;

CREATE FUNCTION public.dave_qr_hiline_is_linked(_secret text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.dave_qr_chats c JOIN public.signage_signs s ON s.id=c.sign_id
 WHERE c.secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND c.account_user_id IS NOT NULL
 AND c.entry='website' AND c.facts->>'websiteIntake'='true' AND c.conversation_id IS NOT NULL
 AND s.token='8024f169ea109987e14907f0eb65a5a2' AND s.dealership_id='18e41ad9-fe06-407b-9533-d02c7c1830b9'
 AND c.dealership_id=s.dealership_id AND c.expires_at>now() AND c.revoked_at IS NULL)
$$;
CREATE FUNCTION public.dave_qr_live_website(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.dave_qr_chats c JOIN public.conversations v ON v.id=c.conversation_id AND v.dealership_id=c.dealership_id
 WHERE c.id=_id AND c.entry='website' AND c.account_user_id IS NOT NULL AND c.facts->>'websiteIntake'='true' AND c.dealership_id='18e41ad9-fe06-407b-9533-d02c7c1830b9' AND EXISTS(SELECT 1 FROM public.signage_signs s WHERE s.id=c.sign_id AND s.token='8024f169ea109987e14907f0eb65a5a2') AND v.handler='dave' AND v.status='open' AND v.handoff_status='none')
$$;
CREATE FUNCTION public.dave_qr_bound_access(_secret text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.dave_qr_chats c WHERE c.secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex')
 AND c.expires_at>now() AND c.revoked_at IS NULL AND (c.account_user_id IS NULL OR c.account_user_id=public.dave_qr_verified_user() OR auth.role()='service_role'))
$$;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.dave_qr_turn(text,uuid,text,jsonb)'::regprocedure) INTO def;
 IF position('IF c.conversation_id IS NOT NULL THEN' IN def)=0 THEN RAISE EXCEPTION 'Review deployed turn definition before applying'; END IF;
 def:=replace(def,'IF c.conversation_id IS NOT NULL THEN','IF c.conversation_id IS NOT NULL AND NOT public.dave_qr_live_website(c.id) THEN');
 EXECUTE def;
END $$;
ALTER FUNCTION public.dave_qr_turn(text,uuid,text,jsonb) RENAME TO dave_qr_turn_legacy;
ALTER FUNCTION public.dave_qr_inventory(text,jsonb,integer) RENAME TO dave_qr_inventory_legacy;
ALTER FUNCTION public.dave_qr_submit(text,jsonb) RENAME TO dave_qr_submit_legacy;
ALTER FUNCTION public.dave_qr_photo_path(text,uuid) RENAME TO dave_qr_photo_path_legacy;
REVOKE ALL ON FUNCTION public.dave_qr_turn_legacy(text,uuid,text,jsonb),public.dave_qr_inventory_legacy(text,jsonb,integer),public.dave_qr_submit_legacy(text,jsonb),public.dave_qr_photo_path_legacy(text,uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.dave_qr_turn(_secret text,_request uuid,_message text,_criteria jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.dave_qr_bound_access(_secret) THEN RAISE EXCEPTION 'Verify this chat account'; END IF;
 RETURN public.dave_qr_turn_legacy(_secret,_request,_message,_criteria); END $$;
CREATE FUNCTION public.dave_qr_inventory(_secret text,_criteria jsonb DEFAULT '{}',_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.dave_qr_bound_access(_secret) THEN RAISE EXCEPTION 'Verify this chat account'; END IF;
 RETURN public.dave_qr_inventory_legacy(_secret,_criteria,_page); END $$;
CREATE FUNCTION public.dave_qr_submit(_secret text,_input jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.dave_qr_bound_access(_secret) THEN RAISE EXCEPTION 'Verify this chat account'; END IF;
 IF public.dave_qr_hiline_is_linked(_secret) THEN RETURN public.dave_qr_hiline_followup(_secret,_input); END IF;
 RETURN public.dave_qr_submit_legacy(_secret,_input); END $$;
CREATE FUNCTION public.dave_qr_photo_path(_secret text,_photo uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.dave_qr_bound_access(_secret) THEN RAISE EXCEPTION 'Verify this chat account'; END IF;
 RETURN public.dave_qr_photo_path_legacy(_secret,_photo); END $$;

CREATE FUNCTION public.dave_qr_hiline_contact() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT c.facts->'websiteContact' FROM public.dave_qr_chats c JOIN public.signage_signs s ON s.id=c.sign_id
 WHERE c.account_user_id=public.dave_qr_verified_user() AND c.entry='website' AND c.facts->>'websiteIntake'='true'
 AND s.token='8024f169ea109987e14907f0eb65a5a2' AND c.dealership_id='18e41ad9-fe06-407b-9533-d02c7c1830b9'
 AND c.expires_at>now() AND c.revoked_at IS NULL ORDER BY c.created_at DESC LIMIT 1
$$;
CREATE FUNCTION public.dave_qr_hiline_resume() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.dave_qr_chats; secret text; vtok text; ctx jsonb;
BEGIN
 IF public.dave_qr_verified_user() IS NULL THEN RAISE EXCEPTION 'Verify your email'; END IF;
 ctx:=public.dave_qr_context('8024f169ea109987e14907f0eb65a5a2'); IF ctx IS NULL THEN RETURN NULL; END IF;
 SELECT q.* INTO c FROM public.dave_qr_chats q JOIN public.signage_signs s ON s.id=q.sign_id WHERE q.account_user_id=public.dave_qr_verified_user() AND s.token='8024f169ea109987e14907f0eb65a5a2' AND q.dealership_id='18e41ad9-fe06-407b-9533-d02c7c1830b9' AND q.entry='website' AND q.facts->>'websiteIntake'='true' AND q.expires_at>now() AND q.revoked_at IS NULL ORDER BY q.created_at DESC LIMIT 1 FOR UPDATE OF q;
 IF c.id IS NULL THEN RETURN NULL; END IF;
 secret:=encode(extensions.gen_random_bytes(32),'hex');
 UPDATE public.dave_qr_chats SET secret_hash=encode(sha256(convert_to(secret,'UTF8')),'hex') WHERE id=c.id;
 SELECT v.public_token INTO vtok FROM public.vehicles v WHERE v.id=c.selected_vehicle_id AND v.dealership_id=c.dealership_id AND v.public_visible AND v.status='available' AND v.missing_since IS NULL;
 RETURN jsonb_build_object('secret',secret,'context',ctx,'selectedVehicleToken',vtok,'queued',NOT public.dave_qr_live_website(c.id),'messages',coalesce((SELECT jsonb_agg(jsonb_build_object('role',e->>'role','body',e->>'body') ORDER BY n) FROM jsonb_array_elements(c.transcript) WITH ORDINALITY t(e,n) WHERE e->>'role' IN('dave','customer')),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.dave_qr_hiline_resume() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dave_qr_hiline_resume() TO authenticated,service_role;

CREATE FUNCTION public.dave_qr_hiline_start(_vehicle_token text,_contact jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=public.dave_qr_verified_user(); r jsonb; c public.dave_qr_chats; email text; phone text; owner_id uuid; cust uuid; conv uuid; s public.signage_signs;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email'; END IF;
 IF pg_column_size(_contact)>1000 OR length(trim(coalesce(_contact->>'name','')))<1 OR length(_contact->>'name')>80 OR coalesce(_contact->>'consent','false')<>'true' THEN RAISE EXCEPTION 'Name and affirmative dealer contact consent required'; END IF;
 phone:=_contact->>'phone';
 IF phone IS NULL OR phone !~ '^\+[1-9][0-9]{9,14}$' OR substring(phone from 2) ~ '^([0-9])\1+$' THEN RAISE EXCEPTION 'Valid contact phone required (not SMS verified)'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text||':hiline-website',0));
 SELECT * INTO s FROM public.signage_signs WHERE token='8024f169ea109987e14907f0eb65a5a2' AND dealership_id='18e41ad9-fe06-407b-9533-d02c7c1830b9' AND active AND assigned_to IS NULL;
 IF s.id IS NULL OR public.dave_qr_context(s.token) IS NULL THEN RAISE EXCEPTION 'Hi Line website chat unavailable'; END IF;
 IF _vehicle_token IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.vehicles v JOIN public.dave_qr_settings cfg ON cfg.dealership_id=v.dealership_id
 WHERE v.public_token=_vehicle_token AND v.dealership_id=s.dealership_id AND v.public_visible AND v.status='available' AND v.missing_since IS NULL AND v.last_seen_at>now()-make_interval(hours=>cfg.inventory_max_age_hours)) THEN RAISE EXCEPTION 'Vehicle is not current public Hi Line inventory'; END IF;
 SELECT * INTO c FROM public.dave_qr_chats WHERE account_user_id=uid AND sign_id=s.id AND entry='website' AND facts->>'websiteIntake'='true' AND expires_at>now() AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 IF c.id IS NOT NULL THEN RETURN public.dave_qr_hiline_resume(); END IF;
 SELECT user_id INTO owner_id FROM public.memberships WHERE dealership_id=s.dealership_id AND active AND role IN('owner','sales_manager') ORDER BY CASE WHEN role='owner' THEN 0 ELSE 1 END,created_at LIMIT 1;
 IF owner_id IS NULL THEN RAISE EXCEPTION 'No authorized Hi Line team configured'; END IF;
 r:=public.dave_qr_start_verified(s.token,'website',_vehicle_token);
 SELECT * INTO c FROM public.dave_qr_chats WHERE secret_hash=encode(sha256(convert_to(r->>'secret','UTF8')),'hex') FOR UPDATE;
 SELECT u.email INTO email FROM auth.users u WHERE u.id=uid;
 INSERT INTO public.customers(dealership_id,first_name,email,phone,source,inquiry_source,vehicle_id,created_by,contact_consent_at,qr_sign_id,qr_campaign,qr_placement)
 VALUES(s.dealership_id,left(CASE WHEN c.test THEN '[TEST] ' ELSE '' END||trim(_contact->>'name'),80),email,phone,'website','Hi Line website',c.selected_vehicle_id,owner_id,now(),s.id,s.campaign,s.placement) RETURNING id INTO cust;
 INSERT INTO public.conversations(dealership_id,customer_id,channel,handler,created_by) VALUES(s.dealership_id,cust,'web_chat','dave',owner_id) RETURNING id INTO conv;
 INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(s.dealership_id,conv,'dave',c.transcript->0->>'body',NULL);
 INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(s.dealership_id,conv,'note','Website inquiry: verified email; required contact phone is NOT SMS-verified. Shopper affirmatively agreed to dealer visibility and inquiry response. No marketing or automated-text consent.',NULL);
 UPDATE public.dave_qr_chats SET customer_id=cust,conversation_id=conv,facts=facts||jsonb_build_object('websiteIntake',true,'websiteContact',jsonb_build_object('name',trim(_contact->>'name'),'phone',phone,'consent',true),'emailVerified',true,'phoneVerified',false,'consentAt',now(),'entry','website') WHERE id=c.id;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(s.dealership_id,uid,'dave.website_verified_intake','conversation',conv,jsonb_build_object('emailVerified',true,'phoneVerified',false,'contactConsent',true));
 RETURN r||jsonb_build_object('queued',false);
END $$;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.dave_qr_resume_verified(text)'::regprocedure) INTO def;
 IF position('c.conversation_id IS NOT NULL' IN def)=0 THEN RAISE EXCEPTION 'Review resume definition'; END IF;
 EXECUTE replace(def,'c.conversation_id IS NOT NULL','c.conversation_id IS NOT NULL AND NOT public.dave_qr_live_website(c.id)');
END $$;
CREATE FUNCTION public.dave_qr_hiline_finish_turn(_secret text,_request uuid,_reply text,_response jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.dave_qr_chats; msg jsonb; vtok text; vid uuid;
BEGIN
 SELECT * INTO c FROM public.dave_qr_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') FOR UPDATE;
 IF NOT public.dave_qr_hiline_is_linked(_secret) OR NOT public.dave_qr_live_website(c.id) OR c.last_request IS DISTINCT FROM _request OR length(_reply) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Conversation changed or paused'; END IF;
 UPDATE public.dave_qr_chats SET transcript=jsonb_set(transcript,ARRAY[(jsonb_array_length(transcript)-1)::text,'body'],to_jsonb(_reply)),last_response=_response,facts=facts||jsonb_build_object('websiteCompletedRequest',_request) WHERE id=c.id;
 msg:=c.transcript->(jsonb_array_length(c.transcript)-2);
 INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id,qr_request_id,qr_role) VALUES(c.dealership_id,c.conversation_id,'customer',msg->>'body',NULL,_request,'customer'),(c.dealership_id,c.conversation_id,'dave',_reply,NULL,_request,'dave') ON CONFLICT(conversation_id,qr_request_id,qr_role) WHERE qr_request_id IS NOT NULL DO NOTHING;
 vtok:=substring(msg->>'body' from '\[Vehicle selection: ([a-f0-9]{16})\]');
 IF vtok IS NOT NULL THEN
 SELECT v.id INTO vid FROM public.vehicles v JOIN public.dave_qr_settings cfg ON cfg.dealership_id=v.dealership_id WHERE v.public_token=vtok AND v.dealership_id=c.dealership_id AND v.public_visible AND v.status='available' AND v.missing_since IS NULL AND v.last_seen_at>now()-make_interval(hours=>cfg.inventory_max_age_hours);
 IF vid IS NULL THEN RAISE EXCEPTION 'Invalid Hi Line selection'; END IF;
 UPDATE public.dave_qr_chats SET selected_vehicle_id=vid WHERE id=c.id;
 UPDATE public.customers SET vehicle_id=vid WHERE id=c.customer_id AND dealership_id=c.dealership_id;
 END IF;
 RETURN _response;
END $$;
CREATE FUNCTION public.dave_qr_hiline_followup(_secret text,_input jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.dave_qr_chats;
BEGIN
 SELECT * INTO c FROM public.dave_qr_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') FOR UPDATE;
 IF NOT public.dave_qr_bound_access(_secret) OR NOT public.dave_qr_hiline_is_linked(_secret) THEN RAISE EXCEPTION 'Verified Hi Line chat required'; END IF;
 IF coalesce(_input->>'consent','false')<>'true' OR pg_column_size(_input)>4000 THEN RAISE EXCEPTION 'Affirmative follow-up consent required'; END IF;
 IF EXISTS(SELECT 1 FROM public.conversations WHERE id=c.conversation_id AND handoff_status='none') THEN
 INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,c.conversation_id,'note',left('Consented website follow-up request. Interest: '||coalesce(_input->>'interest','')||'. Appointment: '||coalesce(_input->>'appointmentKind','none')||' '||coalesce(_input->>'requestedTime','')||' — NOT BOOKED; team must confirm.',4000),NULL);
 UPDATE public.conversations SET handoff_status='requested',handoff_reason='Hi Line website shopper requested team follow-up' WHERE id=c.conversation_id AND dealership_id=c.dealership_id AND handoff_status='none';
 END IF;
 RETURN jsonb_build_object('queued',true,'test',c.test);
END $$;
REVOKE ALL ON FUNCTION public.dave_qr_turn(text,uuid,text,jsonb),public.dave_qr_inventory(text,jsonb,integer),public.dave_qr_submit(text,jsonb),public.dave_qr_photo_path(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dave_qr_turn(text,uuid,text,jsonb),public.dave_qr_inventory(text,jsonb,integer),public.dave_qr_submit(text,jsonb),public.dave_qr_photo_path(text,uuid) TO anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.dave_qr_hiline_start(text,jsonb),public.dave_qr_hiline_contact() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dave_qr_hiline_start(text,jsonb),public.dave_qr_hiline_contact() TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.dave_qr_hiline_finish_turn(text,uuid,text,jsonb),public.dave_qr_hiline_is_linked(text),public.dave_qr_hiline_followup(text,jsonb),public.dave_qr_live_website(uuid),public.dave_qr_bound_access(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dave_qr_hiline_finish_turn(text,uuid,text,jsonb),public.dave_qr_hiline_is_linked(text),public.dave_qr_hiline_followup(text,jsonb) TO service_role;