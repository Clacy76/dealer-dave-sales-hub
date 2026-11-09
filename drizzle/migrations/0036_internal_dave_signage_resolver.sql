CREATE OR REPLACE FUNCTION public.signage_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF TG_TABLE_NAME='signage_settings' THEN IF NEW.stable_origin IS NOT NULL AND NOT public.signage_origin_safe(NEW.stable_origin) THEN RAISE EXCEPTION 'Public HTTPS origin required'; END IF; NEW.updated_by=auth.uid(); NEW.updated_at=now(); RETURN NEW; END IF;
 IF TG_TABLE_NAME='signage_destinations' THEN
 IF NEW.kind NOT IN('dave','inventory','test-drive','contact','card','service','custom') OR length(NEW.name)>100 THEN RAISE EXCEPTION 'Invalid destination'; END IF;
 IF NEW.internal_dave AND NEW.kind='dave' THEN NEW.url=NULL; NEW.card_id=NULL; ELSIF NEW.kind='card' THEN IF NOT EXISTS(SELECT 1 FROM public.business_cards b WHERE b.id=NEW.card_id AND b.dealership_id=NEW.dealership_id AND b.active) THEN RAISE EXCEPTION 'Active dealership card required'; END IF; NEW.url=NULL;
 ELSIF NOT public.signage_target_safe(NEW.dealership_id,NEW.url) THEN RAISE EXCEPTION 'Use exact HTTPS URL on this dealership website or configured DealerIQ dealer path, without redirect parameters'; END IF;
 IF NEW.approved AND trim(NEW.provenance)='' THEN RAISE EXCEPTION 'Approval provenance required'; END IF; NEW.approved_by=CASE WHEN NEW.approved THEN auth.uid() ELSE NULL END; NEW.updated_at=now();
 ELSE
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.token<>OLD.token OR NEW.dealership_id<>OLD.dealership_id OR NEW.created_by<>OLD.created_by) THEN RAISE EXCEPTION 'Permanent QR identity cannot change'; END IF;
 IF length(NEW.name)>100 OR length(NEW.campaign)>100 OR length(NEW.placement)>100 OR pg_column_size(NEW.config)>12000000 THEN RAISE EXCEPTION 'Sign exceeds allowed size'; END IF;
 IF NEW.destination_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.signage_destinations d WHERE d.id=NEW.destination_id AND d.dealership_id=NEW.dealership_id) THEN RAISE EXCEPTION 'Wrong dealership destination'; END IF;
 IF NEW.assigned_to IS NOT NULL AND NOT public.is_member(NEW.assigned_to,NEW.dealership_id) THEN RAISE EXCEPTION 'Wrong dealership salesperson'; END IF;
 IF NEW.active AND NOT EXISTS(SELECT 1 FROM public.signage_destinations d WHERE d.id=NEW.destination_id AND d.dealership_id=NEW.dealership_id AND d.approved) THEN RAISE EXCEPTION 'Approve destination before activating QR'; END IF;
 NEW.version=CASE WHEN TG_OP='UPDATE' THEN OLD.version+1 ELSE 1 END; NEW.updated_at=now();
 END IF;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(NEW.dealership_id,auth.uid(),'signage.saved',TG_TABLE_NAME,NEW.id,jsonb_build_object('operation',TG_OP)); RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.resolve_general_qr(_token text) RETURNS TABLE(target_url text,sign_name text,dealer_name text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE s public.signage_signs; d public.signage_destinations; o text; t text; BEGIN
 IF _token !~ '^[a-f0-9]{32}$' THEN RETURN; END IF; SELECT * INTO s FROM public.signage_signs WHERE token=_token AND active; IF s.id IS NULL THEN RETURN; END IF;
 SELECT * INTO d FROM public.signage_destinations WHERE id=s.destination_id AND dealership_id=s.dealership_id AND approved;
 IF d.id IS NOT NULL THEN IF d.internal_dave AND d.kind='dave' AND public.dave_qr_context(s.token) IS NOT NULL THEN t='/talk/' || s.token; ELSIF d.kind='card' THEN SELECT stable_origin INTO o FROM public.signage_settings WHERE dealership_id=s.dealership_id AND origin_confirmed; SELECT o || '/card/' || b.token INTO t FROM public.business_cards b WHERE b.id=d.card_id AND b.dealership_id=s.dealership_id AND b.active AND public.signage_origin_safe(o); ELSE IF public.signage_target_safe(s.dealership_id,d.url) THEN t=d.url; END IF; END IF; END IF;
 IF (SELECT count(*) FROM public.signage_scans WHERE sign_id=s.id AND scanned_at>now()-interval '1 minute')<60 THEN INSERT INTO public.signage_scans(dealership_id,sign_id,campaign,placement,assigned_to) VALUES(s.dealership_id,s.id,s.campaign,s.placement,s.assigned_to); END IF;
 RETURN QUERY SELECT t,s.name,x.name FROM public.dealerships x WHERE x.id=s.dealership_id;
 END $$;
CREATE OR REPLACE FUNCTION public.signage_export(_sign uuid,_mode text,_action text,_test_origin text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE s public.signage_signs; d public.signage_destinations; o text; j uuid; target text; BEGIN
 SELECT * INTO s FROM public.signage_signs WHERE id=_sign; IF s.id IS NULL OR NOT public.can_edit_inventory(auth.uid(),s.dealership_id) THEN RAISE EXCEPTION 'Printing permission required'; END IF;
 IF _mode NOT IN('test','production') OR _action NOT IN('pdf','qr-png','qr-svg') THEN RAISE EXCEPTION 'Invalid export'; END IF;
 SELECT * INTO d FROM public.signage_destinations WHERE id=s.destination_id AND dealership_id=s.dealership_id;
 IF _mode='production' THEN SELECT stable_origin INTO o FROM public.signage_settings WHERE dealership_id=s.dealership_id AND origin_confirmed;
 IF NOT public.signage_origin_safe(o) OR NOT s.active OR NOT coalesce(d.approved,false) OR (NOT d.internal_dave AND d.kind<>'card' AND NOT public.signage_target_safe(s.dealership_id,d.url)) OR (d.kind='card' AND NOT EXISTS(SELECT 1 FROM public.business_cards b WHERE b.id=d.card_id AND b.dealership_id=s.dealership_id AND b.active)) THEN RAISE EXCEPTION 'Stable published domain and active approved destination required'; END IF;
 IF d.internal_dave AND public.dave_qr_context(s.token) IS NULL THEN RAISE EXCEPTION 'Enable Dave before production export'; END IF; target=o || '/g/' || s.token;
 ELSE target='https://synthetic.invalid/TEST/general/' || s.token; END IF;
 INSERT INTO public.signage_jobs(dealership_id,sign_id,snapshot,mode,action) VALUES(s.dealership_id,s.id,to_jsonb(s) || jsonb_build_object('qr_url',target,'destination',d.url,'destination_kind',d.kind),_mode,_action) RETURNING id INTO j;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(s.dealership_id,auth.uid(),'signage.export','signage_jobs',j,jsonb_build_object('mode',_mode,'action',_action)); RETURN j; END $$;