-- Additive, HiLine-only native provisioning; no inventory visibility changes or destination replacement.
ALTER TABLE public.vehicles ADD COLUMN sticker_arrival_at timestamptz;
COMMENT ON COLUMN public.vehicles.sticker_arrival_at IS 'First INSERT after sticker queue rollout, not dealer arrival/stock age. Existing inventory remains NULL; immutable on updates.';
CREATE FUNCTION public.sticker_arrival_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF TG_OP='INSERT' THEN NEW.sticker_arrival_at=now(); ELSE NEW.sticker_arrival_at=OLD.sticker_arrival_at; END IF;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.sticker_arrival_guard() FROM PUBLIC;
CREATE TRIGGER sticker_arrival_guard BEFORE INSERT OR UPDATE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.sticker_arrival_guard();

CREATE FUNCTION public.hiline_auto_native_qr() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.dealership_id='18e41ad9-fe06-407b-9533-d02c7c1830b9'::uuid AND NEW.status='available' AND NEW.public_visible
 AND NEW.public_token ~ '^[a-z0-9]{8,32}$' AND public.print_mapping_safe(NEW.dealership_id,NEW.public_token,'https://newlook.dealeriq.co/v/' || NEW.public_token) THEN
 INSERT INTO public.vehicle_destinations(vehicle_id,dealership_id,external_dealer_id,external_vehicle_id,original_url,destination_url,status,verified_at,provenance,verified_by)
 VALUES(NEW.id,NEW.dealership_id,NEW.dealership_id::text,NEW.public_token,'https://newlook.dealeriq.co/v/' || NEW.public_token,'https://newlook.dealeriq.co/v/' || NEW.public_token,'verified',now(),'Owner-authorized automatic HiLine native QR; exact stored public token and canonical tenant contract',auth.uid())
 ON CONFLICT DO NOTHING;
 END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.hiline_auto_native_qr() FROM PUBLIC;
CREATE TRIGGER hiline_auto_native_qr AFTER INSERT OR UPDATE OF status,public_visible ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.hiline_auto_native_qr();

CREATE TABLE public.sticker_output_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL REFERENCES public.dealerships(id),
 job_id uuid NOT NULL REFERENCES public.print_jobs(id), kind text NOT NULL CHECK(kind IN('generated','print_requested','printed','confirmation_reversed')),
 actor_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(job_id,kind));
GRANT SELECT ON public.sticker_output_events TO authenticated;
GRANT ALL ON public.sticker_output_events TO service_role;
ALTER TABLE public.sticker_output_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY sticker_output_read ON public.sticker_output_events FOR SELECT TO authenticated USING(public.is_member(auth.uid(),dealership_id) AND public.dealership_is_active(dealership_id));
CREATE INDEX sticker_output_dealer_job ON public.sticker_output_events(dealership_id,job_id);
CREATE FUNCTION public.record_sticker_output(_job uuid,_kind text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE j public.print_jobs; BEGIN
 SELECT * INTO j FROM public.print_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL OR NOT public.can_edit_inventory(auth.uid(),j.dealership_id) OR NOT public.dealership_is_active(j.dealership_id) THEN RAISE EXCEPTION 'Printing access required' USING ERRCODE='42501'; END IF;
 IF j.mode<>'production' OR j.action NOT IN('pdf','print') OR j.snapshot->'template'->>'kind' NOT IN('label','sticker','sheet') THEN RAISE EXCEPTION 'Only production vehicle sticker output counts'; END IF;
 IF _kind NOT IN('generated','print_requested','printed','confirmation_reversed') THEN RAISE EXCEPTION 'Invalid output event'; END IF;
 IF _kind IN('generated','print_requested') AND j.created_by<>auth.uid() THEN RAISE EXCEPTION 'Only the generating operator records output'; END IF;
 IF _kind='print_requested' AND j.action<>'print' THEN RAISE EXCEPTION 'This job did not request browser printing'; END IF;
 IF _kind IN('printed','confirmation_reversed') AND NOT EXISTS(SELECT 1 FROM public.sticker_output_events WHERE job_id=j.id AND kind='generated') THEN RAISE EXCEPTION 'Generate stickers successfully first'; END IF;
 IF _kind='confirmation_reversed' AND NOT EXISTS(SELECT 1 FROM public.sticker_output_events WHERE job_id=j.id AND kind='printed') THEN RAISE EXCEPTION 'No printed confirmation to reverse'; END IF;
 IF _kind='printed' AND EXISTS(SELECT 1 FROM public.sticker_output_events WHERE job_id=j.id AND kind='confirmation_reversed') THEN RAISE EXCEPTION 'Confirmation reversed; generate a reprint to confirm again'; END IF;
 INSERT INTO public.sticker_output_events(dealership_id,job_id,kind,actor_id) VALUES(j.dealership_id,j.id,_kind,auth.uid()) ON CONFLICT(job_id,kind) DO NOTHING;
 END $$;
REVOKE ALL ON FUNCTION public.record_sticker_output(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_sticker_output(uuid,text) TO authenticated;

CREATE FUNCTION public.sticker_queue(_dealer uuid) RETURNS TABLE(vehicle_id uuid,arrival_at timestamptz,generated_at timestamptz,printed_at timestamptz) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.is_member(auth.uid(),_dealer) OR NOT public.dealership_is_active(_dealer) THEN RAISE EXCEPTION 'Dealership membership required' USING ERRCODE='42501'; END IF;
 RETURN QUERY WITH outputs AS (
 SELECT i->>'id' vid,max(e.created_at) FILTER(WHERE e.kind='generated') generated,
 max(e.created_at) FILTER(WHERE e.kind='printed' AND NOT EXISTS(SELECT 1 FROM public.sticker_output_events r WHERE r.job_id=j.id AND r.kind='confirmation_reversed')) printed
 FROM public.print_jobs j JOIN public.sticker_output_events e ON e.job_id=j.id AND e.dealership_id=j.dealership_id
 CROSS JOIN LATERAL jsonb_array_elements(j.snapshot->'items') i
 WHERE j.dealership_id=_dealer AND j.mode='production' AND j.action IN('pdf','print') AND j.snapshot->'template'->>'kind' IN('label','sticker','sheet') GROUP BY i->>'id')
 SELECT v.id,v.sticker_arrival_at,o.generated,o.printed FROM public.vehicles v LEFT JOIN outputs o ON o.vid=v.id::text
 WHERE v.dealership_id=_dealer AND v.status='available' AND v.public_visible;
 END $$;
REVOKE ALL ON FUNCTION public.sticker_queue(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sticker_queue(uuid) TO authenticated;