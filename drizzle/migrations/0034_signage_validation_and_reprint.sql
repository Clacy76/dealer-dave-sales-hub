CREATE FUNCTION public.signage_design_validate() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ DECLARE x numeric; y numeric; q numeric; w numeric; BEGIN
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.dealership_id<>OLD.dealership_id) THEN RAISE EXCEPTION 'Destination identity cannot change dealerships'; END IF;
 IF TG_TABLE_NAME='signage_signs' THEN
 IF NEW.config->>'size' NOT IN('letter','tabloid','poster','large') OR NEW.config->>'accent' NOT IN('blue','green','red','graphite') OR coalesce(trim(NEW.config->>'dealer'),'')='' OR coalesce(trim(NEW.config->>'headline'),'')='' OR coalesce(trim(NEW.config->>'cta'),'')='' OR length(NEW.config->>'dealer')>100 OR length(NEW.config->>'headline')>180 OR length(NEW.config->>'cta')>180 THEN RAISE EXCEPTION 'Valid sign size, color and bounded text required'; END IF;
 x=(NEW.config->>'qrX')::numeric; y=(NEW.config->>'qrY')::numeric; q=(NEW.config->>'qrSize')::numeric;
 w=CASE NEW.config->>'size' WHEN 'letter' THEN 8.5 WHEN 'tabloid' THEN 11 WHEN 'poster' THEN 18 WHEN 'large' THEN 24 END;
 IF x IS NULL OR y IS NULL OR q IS NULL OR x<3 OR y<62 OR q<15 OR q>40 OR x+q>97 OR y+q>97 OR q/100*w*25.4<25 THEN RAISE EXCEPTION 'QR requires safe margins and minimum 25 mm size'; END IF;
 IF coalesce(NEW.config->>'logo','')<>'' AND NEW.config->>'logo' !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' THEN RAISE EXCEPTION 'Uploaded PNG/JPEG logo required'; END IF;
 IF coalesce(NEW.config->>'background','')<>'' AND NEW.config->>'background' !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' THEN RAISE EXCEPTION 'Uploaded PNG/JPEG background required'; END IF;
 ELSIF NEW.kind<>'card' AND NEW.url ~ '/g/[a-f0-9]{32}(/|$)' THEN RAISE EXCEPTION 'General QR cannot redirect to another general QR'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER signage_validate_sign BEFORE INSERT OR UPDATE ON public.signage_signs FOR EACH ROW EXECUTE FUNCTION public.signage_design_validate();
CREATE TRIGGER signage_validate_destination BEFORE INSERT OR UPDATE ON public.signage_destinations FOR EACH ROW EXECUTE FUNCTION public.signage_design_validate();
CREATE FUNCTION public.signage_reprint(_job uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE j public.signage_jobs; s public.signage_signs; d public.signage_destinations; o text; result uuid; BEGIN
 SELECT * INTO j FROM public.signage_jobs WHERE id=_job;
 IF j.id IS NULL OR NOT public.can_edit_inventory(auth.uid(),j.dealership_id) THEN RAISE EXCEPTION 'Printing permission required'; END IF;
 IF j.mode='production' THEN SELECT * INTO s FROM public.signage_signs WHERE id=j.sign_id AND dealership_id=j.dealership_id AND active; SELECT * INTO d FROM public.signage_destinations WHERE id=s.destination_id AND dealership_id=j.dealership_id AND approved; SELECT stable_origin INTO o FROM public.signage_settings WHERE dealership_id=j.dealership_id AND origin_confirmed;
 IF s.id IS NULL OR d.id IS NULL OR NOT public.signage_origin_safe(o) OR j.snapshot->>'qr_url'<>o || '/g/' || s.token OR (d.kind<>'card' AND NOT public.signage_target_safe(j.dealership_id,d.url)) OR (d.kind='card' AND NOT EXISTS(SELECT 1 FROM public.business_cards b WHERE b.id=d.card_id AND b.dealership_id=j.dealership_id AND b.active)) THEN RAISE EXCEPTION 'Original production QR is no longer approved'; END IF; END IF;
 INSERT INTO public.signage_jobs(dealership_id,sign_id,snapshot,mode,action) VALUES(j.dealership_id,j.sign_id,j.snapshot,j.mode,'pdf') RETURNING id INTO result;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(j.dealership_id,auth.uid(),'signage.reprint','signage_jobs',result,jsonb_build_object('original_job',j.id)); RETURN result;
 END $$;
REVOKE ALL ON FUNCTION public.signage_reprint(uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.signage_reprint(uuid) TO authenticated;