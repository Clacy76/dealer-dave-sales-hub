ALTER TABLE public.signage_destinations ADD COLUMN internal_dave boolean NOT NULL DEFAULT false;
ALTER TABLE public.signage_signs ADD COLUMN journey text NOT NULL DEFAULT 'showroom';
ALTER TABLE public.customers ADD COLUMN qr_sign_id uuid REFERENCES public.signage_signs(id);
ALTER TABLE public.customers ADD COLUMN qr_campaign text;
ALTER TABLE public.customers ADD COLUMN qr_placement text;
ALTER TABLE public.customers ADD COLUMN inquiry_source text;
ALTER TABLE public.vehicles ADD COLUMN inventory_received_at timestamptz;
ALTER TABLE public.vehicles ADD COLUMN listed_options jsonb NOT NULL DEFAULT '[]';
CREATE TABLE public.dave_qr_settings(dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id), enabled boolean NOT NULL DEFAULT false, test_only boolean NOT NULL DEFAULT true, service_trade_enabled boolean NOT NULL DEFAULT false, showroom_script text NOT NULL DEFAULT 'Welcome. What would you like in your next vehicle?', service_script text NOT NULL DEFAULT 'Welcome to our service area. I can help you explore our inventory while you wait.', trade_script text NOT NULL DEFAULT 'Would you like to discuss a possible trade-up? This is completely optional.', inventory_max_age_hours integer NOT NULL DEFAULT 48, updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE ON public.dave_qr_settings TO authenticated; GRANT ALL ON public.dave_qr_settings TO service_role;
ALTER TABLE public.dave_qr_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY dave_qr_settings_read ON public.dave_qr_settings FOR SELECT TO authenticated USING(public.is_member(auth.uid(),dealership_id));
CREATE POLICY dave_qr_settings_write ON public.dave_qr_settings FOR ALL TO authenticated USING(public.is_dealer_manager(auth.uid(),dealership_id)) WITH CHECK(public.is_dealer_manager(auth.uid(),dealership_id));
CREATE FUNCTION public.dave_qr_settings_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF TG_OP='UPDATE' AND NEW.dealership_id<>OLD.dealership_id THEN RAISE EXCEPTION 'Dealer cannot change'; END IF;
 IF NEW.inventory_max_age_hours<1 OR NEW.inventory_max_age_hours>168 OR length(NEW.showroom_script)>500 OR length(NEW.service_script)>500 OR length(NEW.trade_script)>500 OR (NEW.showroom_script || NEW.service_script || NEW.trade_script) ~* '(guarantee|pre.?approved|\d+\s*%|per month|no credit check)' THEN RAISE EXCEPTION 'Bounded scripts without finance guarantees and freshness 1-168 hours required'; END IF;
 NEW.updated_by=auth.uid(); NEW.updated_at=now(); RETURN NEW; END $$;
CREATE TRIGGER dave_qr_settings_guard BEFORE INSERT OR UPDATE ON public.dave_qr_settings FOR EACH ROW EXECUTE FUNCTION public.dave_qr_settings_guard();
CREATE TABLE public.dave_qr_chats(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL REFERENCES public.dealerships(id), sign_id uuid NOT NULL REFERENCES public.signage_signs(id), secret_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours', revoked_at timestamptz, test boolean NOT NULL DEFAULT true, transcript jsonb NOT NULL DEFAULT '[]', facts jsonb NOT NULL DEFAULT '{}', customer_id uuid REFERENCES public.customers(id), conversation_id uuid REFERENCES public.conversations(id), turns integer NOT NULL DEFAULT 0, last_turn_at timestamptz, last_request uuid, last_response jsonb, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.dave_qr_chats TO authenticated; GRANT ALL ON public.dave_qr_chats TO service_role;
ALTER TABLE public.dave_qr_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY dave_qr_chat_staff ON public.dave_qr_chats FOR SELECT TO authenticated USING(public.is_dealer_manager(auth.uid(),dealership_id) OR EXISTS(SELECT 1 FROM public.customers c WHERE c.id=customer_id AND c.assigned_to=auth.uid()));
CREATE INDEX dave_qr_chat_sign_created ON public.dave_qr_chats(sign_id,created_at);
CREATE FUNCTION public.dave_qr_context(_sign_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE s public.signage_signs; cfg public.dave_qr_settings; dl public.dealerships; BEGIN
 SELECT * INTO s FROM public.signage_signs WHERE token=_sign_token AND active AND _sign_token ~ '^[a-f0-9]{32}$'; IF s.id IS NULL THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.signage_destinations d WHERE d.id=s.destination_id AND d.dealership_id=s.dealership_id AND d.approved AND d.internal_dave AND d.kind='dave') THEN RETURN NULL; END IF;
 SELECT * INTO cfg FROM public.dave_qr_settings WHERE dealership_id=s.dealership_id AND enabled; IF cfg.dealership_id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO dl FROM public.dealerships WHERE id=s.dealership_id;
 RETURN jsonb_build_object('dealer',dl.name,'logo',dl.logo_url,'sign',s.name,'campaign',s.campaign,'placement',s.placement,'journey',s.journey,'test',cfg.test_only,'serviceTrade',cfg.service_trade_enabled AND s.journey='service','greeting',CASE WHEN s.journey='service' THEN cfg.service_script ELSE cfg.showroom_script END,'tradeScript',cfg.trade_script,'maxAgeHours',cfg.inventory_max_age_hours,'feedSuccess',(SELECT max(last_success_at) FROM public.feed_sources WHERE dealership_id=s.dealership_id AND status='active'));
 END $$;
REVOKE ALL ON FUNCTION public.dave_qr_context(text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.dave_qr_context(text) TO anon,authenticated,service_role;
CREATE FUNCTION public.dave_qr_start(_sign_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE ctx jsonb; s public.signage_signs; secret text; BEGIN
 ctx=public.dave_qr_context(_sign_token); IF ctx IS NULL THEN RAISE EXCEPTION 'Dave is not enabled for this sign'; END IF;
 SELECT * INTO s FROM public.signage_signs WHERE token=_sign_token FOR UPDATE;
 IF (SELECT count(*) FROM public.dave_qr_chats WHERE sign_id=s.id AND created_at>now()-interval '1 hour')>=100 THEN RAISE EXCEPTION 'This sign reached its hourly chat limit. Please ask the team for help'; END IF;
 secret=encode(gen_random_bytes(32),'hex');
 INSERT INTO public.dave_qr_chats(dealership_id,sign_id,secret_hash,test,transcript) VALUES(s.dealership_id,s.id,encode(sha256(convert_to(secret,'UTF8')),'hex'),(ctx->>'test')::boolean,jsonb_build_array(jsonb_build_object('role','dave','body','I am Dave, an AI assistant. ' || (ctx->>'greeting'))));
 RETURN jsonb_build_object('secret',secret,'context',ctx,'messages',jsonb_build_array(jsonb_build_object('role','dave','body','I am Dave, an AI assistant. ' || (ctx->>'greeting'))));
 END $$;
REVOKE ALL ON FUNCTION public.dave_qr_start(text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.dave_qr_start(text) TO anon,authenticated,service_role;
CREATE FUNCTION public.dave_qr_inventory(_secret text,_criteria jsonb DEFAULT '{}',_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c public.dave_qr_chats; cfg public.dave_qr_settings; result jsonb; total integer; q text; BEGIN
 SELECT * INTO c FROM public.dave_qr_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now() AND revoked_at IS NULL;
 IF c.id IS NULL OR _secret !~ '^[a-f0-9]{64}$' OR _page<0 OR _page>500 THEN RAISE EXCEPTION 'Chat access expired or invalid'; END IF;
 IF public.dave_qr_context((SELECT token FROM public.signage_signs WHERE id=c.sign_id)) IS NULL THEN RAISE EXCEPTION 'Dave has been disabled for this sign'; END IF;
 SELECT * INTO cfg FROM public.dave_qr_settings WHERE dealership_id=c.dealership_id;
 q=left(trim(coalesce(_criteria->>'text','')),200);
 WITH eligible AS (SELECT v.* FROM public.vehicles v WHERE v.dealership_id=c.dealership_id AND v.public_visible AND v.status='available' AND v.missing_since IS NULL AND (c.test OR v.last_seen_at>now()-make_interval(hours=>cfg.inventory_max_age_hours))
 AND (q='' OR NOT EXISTS(SELECT 1 FROM regexp_split_to_table(lower(q),'\s+') word WHERE word<>'' AND lower(concat_ws(' ',v.year,v.make,v.model,v.trim_level,v.body_style,v.vin,v.stock_number,v.engine,v.drivetrain,v.fuel_type,v.listed_options::text)) NOT LIKE '%' || word || '%'))
 AND (nullif(_criteria->>'condition','') IS NULL OR v.condition=_criteria->>'condition')
 AND (nullif(_criteria->>'maxPrice','') IS NULL OR (v.price IS NOT NULL AND v.price<=(_criteria->>'maxPrice')::numeric))
 AND (nullif(_criteria->>'maxMileage','') IS NULL OR (v.mileage IS NOT NULL AND v.mileage<=(_criteria->>'maxMileage')::integer)))
 SELECT count(*) INTO total FROM eligible;
 WITH eligible AS (SELECT v.* FROM public.vehicles v WHERE v.dealership_id=c.dealership_id AND v.public_visible AND v.status='available' AND v.missing_since IS NULL AND (c.test OR v.last_seen_at>now()-make_interval(hours=>cfg.inventory_max_age_hours))
 AND (q='' OR NOT EXISTS(SELECT 1 FROM regexp_split_to_table(lower(q),'\s+') word WHERE word<>'' AND lower(concat_ws(' ',v.year,v.make,v.model,v.trim_level,v.body_style,v.vin,v.stock_number,v.engine,v.drivetrain,v.fuel_type,v.listed_options::text)) NOT LIKE '%' || word || '%'))
 AND (nullif(_criteria->>'condition','') IS NULL OR v.condition=_criteria->>'condition')
 AND (nullif(_criteria->>'maxPrice','') IS NULL OR (v.price IS NOT NULL AND v.price<=(_criteria->>'maxPrice')::numeric))
 AND (nullif(_criteria->>'maxMileage','') IS NULL OR (v.mileage IS NOT NULL AND v.mileage<=(_criteria->>'maxMileage')::integer)))
 SELECT coalesce(jsonb_agg(row),'[]') INTO result FROM (SELECT jsonb_build_object('id',v.id,'title',concat_ws(' ',v.year,v.make,v.model,v.trim_level),'vin',v.vin,'stock',v.stock_number,'price',v.price,'mileage',v.mileage,'condition',v.condition,'bodyStyle',v.body_style,'engine',v.engine,'drivetrain',v.drivetrain,'options',v.listed_options,'specsVerified',v.specs_verified,'lastSeen',v.last_seen_at,'daysInStock',CASE WHEN v.inventory_received_at IS NOT NULL THEN greatest(0,floor(extract(epoch FROM now()-v.inventory_received_at)/86400)) END,'photoId',(SELECT p.id FROM public.vehicle_photos p WHERE p.dealership_id=v.dealership_id AND p.vehicle_id=v.id AND p.approved ORDER BY p.position LIMIT 1)) AS row FROM eligible v ORDER BY CASE WHEN _criteria->>'sort'='aged' THEN v.inventory_received_at END ASC NULLS LAST,v.price ASC NULLS LAST,v.id LIMIT 12 OFFSET _page*12) rows;
 RETURN jsonb_build_object('vehicles',result,'total',total,'page',_page,'test',c.test,'freshnessHours',cfg.inventory_max_age_hours,'feedSuccess',(SELECT max(last_success_at) FROM public.feed_sources WHERE dealership_id=c.dealership_id AND status='active'));
 END $$;
REVOKE ALL ON FUNCTION public.dave_qr_inventory(text,jsonb,integer) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.dave_qr_inventory(text,jsonb,integer) TO anon,authenticated,service_role;
CREATE FUNCTION public.dave_qr_turn(_secret text,_request uuid,_message text,_criteria jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c public.dave_qr_chats; inv jsonb; answer text; BEGIN
 SELECT * INTO c FROM public.dave_qr_chats WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now() AND revoked_at IS NULL FOR UPDATE;
 IF c.id IS NULL OR _secret !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Chat access expired or invalid'; END IF;
 IF c.last_request=_request THEN RETURN c.last_response; END IF;
 IF c.conversation_id IS NOT NULL THEN RAISE EXCEPTION 'Your request is queued for the team; Dave is paused'; END IF;
 IF length(trim(_message))<1 OR length(_message)>1000 OR c.turns>=80 OR c.last_turn_at>now()-interval '2 seconds' THEN RAISE EXCEPTION 'Please pause before sending, or ask the team for help'; END IF;
 IF _message ~ '\m[0-9]{3}-[0-9]{2}-[0-9]{4}\M' OR _message ~ '\m[0-9]{13,19}\M' THEN RAISE EXCEPTION 'Do not share social security or payment numbers'; END IF;
 inv=public.dave_qr_inventory(_secret,_criteria,0);
 IF _message ~* '(apprais|trade.?value|worth)' THEN answer='No verified appraisal provider is connected. I cannot estimate your trade value. Our team can request an in-person appraisal; all values are nonbinding until reviewed.';
 ELSIF _message ~* '(payment|apr|financ|lease)' THEN answer='We can discuss cash, finance or lease preferences. Prices below are listed prices only; taxes, fees, trade equity, APR and payments need verified inputs and human review. No approval or payment is guaranteed.';
 ELSIF _message ~* '(human|person|salesperson|bdc|appointment|test.?drive)' THEN answer='Use Request team follow-up below if you want to share this conversation. An appraisal or test-drive request is not a booking; the team must confirm availability and time.';
 ELSE answer=CASE WHEN (inv->>'total')::integer>0 THEN 'I checked this dealership’s inventory using your criteria. These are the matching recorded units; inspect the listed facts below. You can change criteria or refresh inventory.' ELSE 'I found no eligible units matching those criteria. Try fewer features or a different budget; I will not present sold, hidden, pending or missing units as available.' END; END IF;
 UPDATE public.dave_qr_chats SET transcript=transcript || jsonb_build_array(jsonb_build_object('role','customer','body',_message),jsonb_build_object('role','dave','body',answer)),facts=facts || jsonb_build_object('criteria',_criteria),turns=turns+1,last_turn_at=now(),last_request=_request,last_response=jsonb_build_object('reply',answer,'inventory',inv) WHERE id=c.id;
 RETURN jsonb_build_object('reply',answer,'inventory',inv);
 END $$;
REVOKE ALL ON FUNCTION public.dave_qr_turn(text,uuid,text,jsonb) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.dave_qr_turn(text,uuid,text,jsonb) TO anon,authenticated,service_role;
CREATE FUNCTION public.dave_qr_submit(_secret text,_input jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c public.dave_qr_chats; s public.signage_signs; cfg public.dave_qr_settings; cust uuid; conv uuid; owner_id uuid; vehicle uuid; trade jsonb; transcript_line jsonb; BEGIN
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
 INSERT INTO public.conversations(dealership_id,customer_id,channel,handler,created_by,assigned_to) SELECT c.dealership_id,cust,'web_chat','dave',owner_id,x.assigned_to FROM public.customers x WHERE x.id=cust RETURNING id INTO conv;
 FOR transcript_line IN SELECT value FROM jsonb_array_elements(c.transcript) LOOP INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,conv,CASE WHEN transcript_line->>'role'='customer' THEN 'customer' ELSE 'dave' END,left(transcript_line->>'body',4000),NULL); END LOOP;
 INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id) VALUES(c.dealership_id,conv,'note',left('Customer explicitly submitted team follow-up; not marketing/SMS consent. Source: ' || CASE WHEN s.journey='service' THEN 'service QR' ELSE 'general Dave QR' END || '. Campaign: ' || s.campaign || '. Placement: ' || s.placement || '. Criteria: ' || coalesce((c.facts->'criteria')::text,'{}') || '. Customer-stated trade (not appraised): ' || coalesce(trade::text,'not shared') || '. Interest: ' || coalesce(_input->>'interest','') || '. Appointment request: ' || coalesce(_input->>'appointmentKind','none') || ' ' || coalesce(_input->>'requestedTime','') || ' — NOT BOOKED; human must confirm. No private service records accessed.',4000),NULL);
 UPDATE public.conversations SET handoff_status='requested',handoff_reason=CASE WHEN s.journey='service' THEN 'Service QR: customer requested BDC/sales follow-up' ELSE 'General QR: customer requested team follow-up' END WHERE id=conv;
 UPDATE public.dave_qr_chats SET customer_id=cust,conversation_id=conv,facts=facts || jsonb_build_object('trade',trade,'submission',_input-'email'-'phone','consentAt',now()) WHERE id=c.id;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(c.dealership_id,NULL,'dave.qr_handoff','conversation',conv,jsonb_build_object('sign',s.id,'campaign',s.campaign,'placement',s.placement,'test',c.test,'contactConsent',true,'tradeConsent',trade IS NOT NULL));
 RETURN jsonb_build_object('queued',true,'test',c.test);
 END $$;
REVOKE ALL ON FUNCTION public.dave_qr_submit(text,jsonb) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.dave_qr_submit(text,jsonb) TO anon,authenticated,service_role;
CREATE FUNCTION public.dave_qr_internal_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF TG_TABLE_NAME='signage_destinations' AND NEW.internal_dave THEN IF NEW.kind<>'dave' OR NOT public.is_dealer_manager(auth.uid(),NEW.dealership_id) THEN RAISE EXCEPTION 'Only managers configure internal Dave'; END IF; NEW.url=NULL; NEW.card_id=NULL; END IF;
 IF TG_TABLE_NAME='signage_signs' THEN IF NEW.journey NOT IN('showroom','service') THEN RAISE EXCEPTION 'Invalid QR journey'; END IF; IF EXISTS(SELECT 1 FROM public.signage_destinations d WHERE d.id=NEW.destination_id AND d.internal_dave) THEN NEW.assigned_to=NULL; END IF; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER aa_dave_destination BEFORE INSERT OR UPDATE ON public.signage_destinations FOR EACH ROW EXECUTE FUNCTION public.dave_qr_internal_guard();
CREATE TRIGGER aa_dave_sign BEFORE INSERT OR UPDATE ON public.signage_signs FOR EACH ROW EXECUTE FUNCTION public.dave_qr_internal_guard();