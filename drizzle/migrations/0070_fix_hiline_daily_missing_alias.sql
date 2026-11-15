-- Fix: the flag-missing UPDATE aliased vehicles as `v`, colliding with the PL/pgSQL variable `v`
-- (42702 ambiguous column), which rolled back every daily sync with flag_missing enabled.
-- Only the alias changes; logic, checks and grants are identical.
CREATE OR REPLACE FUNCTION public.commit_hiline_daily(p_source uuid, p_receipt uuid, p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p public.feed_daily_policies; s public.feed_sources; r public.feed_delivery_receipts; row jsonb; v public.vehicles; patch jsonb; approved_rows jsonb:='[]'; imp uuid; skipped integer:=0; count_rows integer; m jsonb;
BEGIN
SELECT * INTO STRICT p FROM public.feed_daily_policies WHERE source_id=p_source FOR UPDATE;
IF NOT p.enabled OR NOT public.has_dealership_role(p.owner_id,p.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Daily policy disabled or revoked'; END IF;
SELECT * INTO STRICT s FROM public.feed_sources WHERE id=p_source AND dealership_id=p.dealership_id;
SELECT * INTO STRICT r FROM public.feed_delivery_receipts WHERE id=p_receipt AND source_id=p_source AND dealership_id=p.dealership_id AND status='held';
IF p_source<>'b263d5d7-9659-488f-939d-7d558c1d2297' OR p.dealership_id<>'18e41ad9-fe06-407b-9533-d02c7c1830b9' OR r.review->>'photoIdentityVerified' IS DISTINCT FROM 'true' OR (r.source_modified_at AT TIME ZONE 'America/Chicago')::date<>(now() AT TIME ZONE 'America/Chicago')::date THEN RAISE EXCEPTION 'Current verified HiLine receipt required'; END IF;
IF p.last_hash=r.content_sha256 THEN RETURN jsonb_build_object('state','already_synced','importId',p.last_import_id); END IF;
count_rows:=jsonb_array_length(p_rows);
IF count_rows NOT BETWEEN 3 AND 5000 OR count_rows<>(r.review->>'rows')::integer OR (SELECT count(DISTINCT value->'data'->>'vin') FROM jsonb_array_elements(p_rows))<>count_rows OR (SELECT count(DISTINCT value->'data'->>'stock_number') FROM jsonb_array_elements(p_rows))<>count_rows THEN RAISE EXCEPTION 'Complete unique snapshot required'; END IF;
SELECT mapping INTO STRICT m FROM public.feed_source_activation WHERE source_id=p_source AND provider_dealer_id='HiLineMotors';
PERFORM pg_advisory_xact_lock(hashtextextended(p.dealership_id::text,0));
FOR row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
patch:=row->'data'; v:=NULL;
IF patch->>'vin' !~ '^[A-HJ-NPR-Z0-9]{17}$' OR nullif(patch->>'stock_number','') IS NULL THEN RAISE EXCEPTION 'VIN and stock required'; END IF;
IF EXISTS(SELECT 1 FROM public.vehicles WHERE dealership_id=p.dealership_id AND ((vin=patch->>'vin' AND stock_number IS DISTINCT FROM patch->>'stock_number') OR (stock_number=patch->>'stock_number' AND vin IS DISTINCT FROM patch->>'vin'))) THEN RAISE EXCEPTION 'VIN stock conflict; owner review required'; END IF;
SELECT * INTO v FROM public.vehicles WHERE dealership_id=p.dealership_id AND vin=patch->>'vin' AND stock_number=patch->>'stock_number' FOR UPDATE;
IF v.id IS NULL THEN
IF NOT p.add_new THEN skipped:=skipped+1; CONTINUE; END IF;
patch:=patch-'status';
ELSE
patch:=jsonb_build_object('vin',v.vin,'stock_number',v.stock_number)||CASE WHEN p.update_price AND patch ? 'price' THEN jsonb_build_object('price',patch->'price') ELSE '{}'::jsonb END||CASE WHEN p.update_mileage AND patch ? 'mileage' THEN jsonb_build_object('mileage',patch->'mileage') ELSE '{}'::jsonb END;
END IF;
IF p.present_available AND (v.id IS NULL OR v.status='available') THEN patch:=patch||'{"status":"available"}'::jsonb; END IF;
approved_rows:=approved_rows||jsonb_build_array(jsonb_build_object('row_number',row->'row_number','data',patch));
END LOOP;
PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',p.owner_id,'role','authenticated')::text,true);
PERFORM set_config('request.jwt.claim.sub',p.owner_id::text,true);
imp:=public.commit_inventory_import(p.dealership_id,s.location_id,'DealerSync daily',r.content_sha256,'upsert',m,approved_rows,'[]',count_rows);
IF EXISTS(SELECT 1 FROM public.inventory_imports WHERE id=imp AND conflict_count>0) THEN RAISE EXCEPTION 'Import conflict; transaction rolled back'; END IF;
IF p.flag_missing THEN UPDATE public.vehicles mv SET missing_since=coalesce(mv.missing_since,now()) WHERE mv.dealership_id=p.dealership_id AND mv.status='available' AND NOT ('status'=ANY(mv.manual_overrides)) AND EXISTS(SELECT 1 FROM jsonb_array_elements(r.review->'absentRows') a WHERE a->>'vin'=mv.vin AND a->>'stock'=mv.stock_number); END IF;
UPDATE public.feed_daily_policies SET last_success_at=now(),last_error=NULL,last_hash=r.content_sha256,last_import_id=imp WHERE source_id=p_source;
INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(p.dealership_id,p.owner_id,'feed.daily_succeeded','feed_source',p_source,jsonb_build_object('import',imp,'skippedNew',skipped));
RETURN jsonb_build_object('state','synced','importId',imp,'skippedNew',skipped); END $function$
;
REVOKE ALL ON FUNCTION public.commit_hiline_daily(uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_hiline_daily(uuid,uuid,jsonb) TO service_role;
