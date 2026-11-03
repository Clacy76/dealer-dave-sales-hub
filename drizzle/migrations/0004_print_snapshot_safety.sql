CREATE FUNCTION public.print_job_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.print_template_versions; c public.print_connections; i jsonb; d public.vehicle_destinations; l jsonb; w numeric; h numeric; rows_n int; cols int; start_n int; mx numeric; my numeric; gx numeric; gy numeric;
BEGIN
 SELECT * INTO t FROM public.print_template_versions WHERE id=NEW.template_version_id AND dealership_id=NEW.dealership_id;
 IF t.id IS NULL OR NEW.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Invalid template dealer or print operator'; END IF;
 l=NEW.snapshot->'layout'; w=(NEW.snapshot->'template'->>'width')::numeric; h=(NEW.snapshot->'template'->>'height')::numeric;
 rows_n=(l->>'rows')::int; cols=(l->>'columns')::int; start_n=(l->>'start')::int; mx=(l->>'marginX')::numeric; my=(l->>'marginY')::numeric; gx=(l->>'gapX')::numeric; gy=(l->>'gapY')::numeric;
 IF rows_n IS NULL OR cols IS NULL OR start_n IS NULL OR mx IS NULL OR my IS NULL OR gx IS NULL OR gy IS NULL OR rows_n<1 OR cols<1 OR start_n<1 OR start_n>rows_n*cols OR least(mx,my,gx,gy)<0 OR mx*2+cols*w+(cols-1)*gx>215.901 OR my*2+rows_n*h+(rows_n-1)*gy>279.401 THEN RAISE EXCEPTION 'Invalid actual-size Letter layout'; END IF;
 IF NEW.action IN('qr-png','qr-svg') AND jsonb_array_length(NEW.snapshot->'items')<>1 THEN RAISE EXCEPTION 'QR download requires exactly one item'; END IF;
 IF NEW.mode='production' THEN
 SELECT * INTO c FROM public.print_connections WHERE dealership_id=NEW.dealership_id;
 FOR i IN SELECT value FROM jsonb_array_elements(NEW.snapshot->'items') LOOP
 IF i->>'id'='general' THEN
 IF c.general_verified_at IS NULL OR c.general_url IS NULL OR i->>'destination' IS DISTINCT FROM c.general_url OR NOT public.print_url_safe(c.general_url,c.allowed_origin) THEN RAISE EXCEPTION 'General destination is no longer verified'; END IF;
 ELSE
 SELECT * INTO d FROM public.vehicle_destinations WHERE vehicle_id::text=i->>'id' AND dealership_id=NEW.dealership_id;
 IF d.vehicle_id IS NULL OR d.status<>'verified' OR d.verified_at IS NULL OR d.external_dealer_id<>c.external_dealer_id OR i->>'destination' IS DISTINCT FROM d.destination_url OR NOT public.print_mapping_safe(NEW.dealership_id,d.external_vehicle_id,d.destination_url) THEN RAISE EXCEPTION 'Snapshot destination is not currently verified'; END IF;
 END IF;
 END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER print_job_guard BEFORE INSERT ON public.print_jobs FOR EACH ROW EXECUTE FUNCTION public.print_job_guard();
CREATE FUNCTION public.print_connection_verification_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.general_url IS DISTINCT FROM OLD.general_url AND NEW.general_verified_at IS NOT DISTINCT FROM OLD.general_verified_at THEN NEW.general_verified_at=NULL; END IF; RETURN NEW; END $$;
CREATE TRIGGER print_connection_verification_guard BEFORE UPDATE ON public.print_connections FOR EACH ROW EXECUTE FUNCTION public.print_connection_verification_guard();