CREATE TABLE IF NOT EXISTS public.feed_daily_policies (
source_id uuid PRIMARY KEY REFERENCES public.feed_sources(id), dealership_id uuid NOT NULL REFERENCES public.dealerships(id), owner_id uuid NOT NULL,
enabled boolean NOT NULL DEFAULT false, update_price boolean NOT NULL DEFAULT true, update_mileage boolean NOT NULL DEFAULT true,
add_new boolean NOT NULL DEFAULT false, present_available boolean NOT NULL DEFAULT false, flag_missing boolean NOT NULL DEFAULT false,
photos text NOT NULL DEFAULT 'off' CHECK(photos IN ('off','covers','galleries')), auto_approve boolean NOT NULL DEFAULT false,
updated_at timestamptz NOT NULL DEFAULT now(), last_success_at timestamptz, last_error text, last_hash text, last_import_id uuid REFERENCES public.inventory_imports(id));
GRANT SELECT ON public.feed_daily_policies TO authenticated;
GRANT ALL ON public.feed_daily_policies TO service_role;
ALTER TABLE public.feed_daily_policies ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='feed_daily_policies' AND policyname='daily_owner_read') THEN CREATE POLICY daily_owner_read ON public.feed_daily_policies FOR SELECT TO authenticated USING(public.has_dealership_role(auth.uid(),dealership_id,ARRAY['owner']::public.dealership_role[])); END IF; END $$;
ALTER TABLE public.photo_transfer_jobs ADD COLUMN IF NOT EXISTS daily_source_id uuid REFERENCES public.feed_daily_policies(source_id);
CREATE OR REPLACE FUNCTION public.save_hiline_daily_policy(p_policy jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s public.feed_sources; d uuid:='18e41ad9-fe06-407b-9533-d02c7c1830b9'; automatic boolean:=coalesce((p_policy->>'autoApprove')::boolean,false);
BEGIN
IF auth.uid() IS NULL OR NOT public.has_dealership_role(auth.uid(),d,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner required'; END IF;
SELECT * INTO STRICT s FROM public.feed_sources WHERE id='b263d5d7-9659-488f-939d-7d558c1d2297' AND dealership_id=d;
IF (p_policy->>'enabled')::boolean AND p_policy->>'confirmation' IS DISTINCT FROM (CASE WHEN automatic THEN 'ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS' ELSE 'ENABLE DAILY HILINE SYNC' END) THEN RAISE EXCEPTION 'Explicit policy approval required'; END IF;
IF automatic AND p_policy->>'confirmation' IS DISTINCT FROM 'ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS' THEN RAISE EXCEPTION 'Separate display approval required'; END IF;
IF (p_policy->>'enabled')::boolean AND NOT EXISTS(SELECT 1 FROM public.photo_transfer_authorizations WHERE dealership_id=d AND verified_by=auth.uid() AND active AND expires_at>now() AND isolated_test_passed) THEN RAISE EXCEPTION 'Owner-passed canary required'; END IF;
INSERT INTO public.feed_daily_policies(source_id,dealership_id,owner_id,enabled,update_price,update_mileage,add_new,present_available,flag_missing,photos,auto_approve) VALUES(s.id,d,auth.uid(),(p_policy->>'enabled')::boolean,(p_policy->>'updatePrice')::boolean,(p_policy->>'updateMileage')::boolean,(p_policy->>'addNew')::boolean,(p_policy->>'presentAvailable')::boolean,(p_policy->>'flagMissing')::boolean,p_policy->>'photos',automatic)
ON CONFLICT(source_id) DO UPDATE SET owner_id=excluded.owner_id,enabled=excluded.enabled,update_price=excluded.update_price,update_mileage=excluded.update_mileage,add_new=excluded.add_new,present_available=excluded.present_available,flag_missing=excluded.flag_missing,photos=excluded.photos,auto_approve=excluded.auto_approve,updated_at=now();
INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(d,auth.uid(),'feed.daily_policy_saved','feed_source',s.id,p_policy-'confirmation');
RETURN jsonb_build_object('state','saved'); END $$;
REVOKE ALL ON FUNCTION public.save_hiline_daily_policy(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_hiline_daily_policy(jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.commit_hiline_daily(p_source uuid,p_receipt uuid,p_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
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
IF p.flag_missing THEN UPDATE public.vehicles v SET missing_since=coalesce(v.missing_since,now()) WHERE v.dealership_id=p.dealership_id AND v.status='available' AND NOT ('status'=ANY(v.manual_overrides)) AND EXISTS(SELECT 1 FROM jsonb_array_elements(r.review->'absentRows') a WHERE a->>'vin'=v.vin AND a->>'stock'=v.stock_number); END IF;
UPDATE public.feed_daily_policies SET last_success_at=now(),last_error=NULL,last_hash=r.content_sha256,last_import_id=imp WHERE source_id=p_source;
INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(p.dealership_id,p.owner_id,'feed.daily_succeeded','feed_source',p_source,jsonb_build_object('import',imp,'skippedNew',skipped));
RETURN jsonb_build_object('state','synced','importId',imp,'skippedNew',skipped); END $$;
REVOKE ALL ON FUNCTION public.commit_hiline_daily(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_hiline_daily(uuid,uuid,jsonb) TO service_role;