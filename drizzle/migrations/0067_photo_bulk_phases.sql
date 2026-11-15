CREATE OR REPLACE FUNCTION public.photo_transfer_mark_canary_passed(p_dealership uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a public.photo_transfer_authorizations; c uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_dealership_role(auth.uid(),p_dealership,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner required'; END IF;
 SELECT * INTO a FROM public.photo_transfer_authorizations WHERE dealership_id=p_dealership AND verified_by=auth.uid() AND active AND expires_at>now() ORDER BY verified_at DESC LIMIT 1 FOR UPDATE;
 IF a.id IS NULL THEN RAISE EXCEPTION 'Rights record required'; END IF;
 SELECT j.id INTO c FROM public.photo_transfer_jobs j WHERE j.authorization_id=a.id AND j.phase='canary' AND j.state='complete' AND j.reviewed_at IS NOT NULL
   AND (SELECT count(*) FROM public.photo_transfer_items i JOIN public.vehicle_photos p ON p.id=i.photo_id WHERE i.job_id=j.id AND i.state='committed' AND p.approved)=3 LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'Reviewed three-car test required'; END IF;
 IF NOT a.isolated_test_passed THEN
  UPDATE public.photo_transfer_authorizations SET isolated_test_passed=true WHERE id=a.id;
  INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(c,p_dealership,auth.uid(),'canary_passed_by_owner');
 END IF;
 RETURN jsonb_build_object('state','canary_passed','authorizationId',a.id);
END $$;
REVOKE ALL ON FUNCTION public.photo_transfer_mark_canary_passed(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.photo_transfer_mark_canary_passed(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.photo_transfer_review(p_owner uuid,p_job uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.photo_transfer_jobs;
BEGIN
 j:=public.photo_transfer_guard(p_owner,p_job);
 IF j.state NOT IN ('complete','partial') THEN RAISE EXCEPTION 'Incomplete phase'; END IF;
 UPDATE public.vehicle_photos SET approved=true WHERE id IN(SELECT photo_id FROM public.photo_transfer_items WHERE job_id=p_job AND state='committed');
 UPDATE public.photo_transfer_jobs SET reviewed_at=now() WHERE id=p_job;
 INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(p_job,j.dealership_id,p_owner,'display_review_approved');
 RETURN jsonb_build_object('state','display_approved');
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_retry_failed(p_owner uuid,p_job uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.photo_transfer_jobs; n integer;
BEGIN
 j:=public.photo_transfer_guard(p_owner,p_job);
 PERFORM 1 FROM public.photo_transfer_jobs WHERE id=p_job FOR UPDATE;
 UPDATE public.photo_transfer_items SET state='queued',attempts=0,lease_token=NULL,lease_until=NULL,retry_at=now()+interval '1 minute',error_code=NULL WHERE job_id=p_job AND state='failed';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n>0 THEN UPDATE public.photo_transfer_jobs SET state='queued' WHERE id=p_job AND state IN ('partial','complete');
  INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(p_job,j.dealership_id,p_owner,'failed_items_requeued'); END IF;
 RETURN jsonb_build_object('state','requeued','items',n);
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_fail(p_owner uuid,p_item uuid,p_lease uuid,p_code text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE i public.photo_transfer_items; j public.photo_transfer_jobs;
BEGIN
 SELECT * INTO STRICT i FROM public.photo_transfer_items WHERE id=p_item FOR UPDATE;
 j:=public.photo_transfer_guard(p_owner,i.job_id);
 IF i.state='committed' THEN RETURN jsonb_build_object('state','committed'); END IF;
 IF i.lease_token IS NULL OR i.lease_token IS DISTINCT FROM p_lease OR i.lease_until IS NULL OR i.lease_until<=now() OR i.state NOT IN ('leased','stored') THEN RAISE EXCEPTION 'Lease rejected'; END IF;
 UPDATE public.photo_transfer_items SET state=CASE WHEN attempts>=3 THEN 'failed' ELSE 'queued' END,
   error_code=CASE WHEN p_code ~ '^[A-Z_]{3,40}$' THEN p_code ELSE 'UPLOAD_OR_COMMIT_UNCONFIRMED' END,
   retry_at=now()+interval '1 minute'*power(4,greatest(attempts-1,0)),lease_until=NULL WHERE id=i.id;
 RETURN jsonb_build_object('state','retry_recorded');
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_create(p_owner uuid,p_manifest jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j uuid; a public.photo_transfer_authorizations; i jsonb; n integer; selected_phase text; h text; dealer uuid := (p_manifest->>'dealershipId')::uuid;
BEGIN
 selected_phase:=p_manifest->>'phase';
 IF selected_phase IS NULL OR jsonb_typeof(p_manifest->'items') IS DISTINCT FROM 'array' OR p_manifest->>'csvHash' IS NULL THEN RAISE EXCEPTION 'Manifest missing'; END IF;
 n:=jsonb_array_length(p_manifest->'items');
 IF dealer IS NULL OR p_owner IS NULL OR p_manifest->>'host' IS DISTINCT FROM 'images.dealersync.com' OR NOT public.has_dealership_role(p_owner,dealer,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Scope rejected'; END IF;
 IF selected_phase NOT IN ('canary','covers','galleries') OR n NOT BETWEEN 1 AND 500000 OR (selected_phase='canary' AND (n<>3 OR (SELECT count(DISTINCT value->>'vehicleId') FROM jsonb_array_elements(p_manifest->'items'))<>3)) OR (SELECT count(DISTINCT value->>'vehicleId') FROM jsonb_array_elements(p_manifest->'items'))>5000 OR p_manifest->>'confirmation' IS DISTINCT FROM (CASE selected_phase WHEN 'canary' THEN 'APPROVE 3 COVER TEST' WHEN 'covers' THEN 'APPROVE CURRENT FEED COVERS' ELSE 'APPROVE FULL GALLERIES' END) THEN RAISE EXCEPTION 'Phase rejected'; END IF;
 SELECT * INTO STRICT a FROM public.photo_transfer_authorizations WHERE id=(p_manifest->>'authorizationId')::uuid FOR UPDATE;
 IF NOT a.active OR a.expires_at<=now() OR a.dealership_id<>dealer OR a.verified_by IS DISTINCT FROM p_owner OR (selected_phase<>'canary' AND NOT a.isolated_test_passed) THEN RAISE EXCEPTION 'Rights/test blocked'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.feed_delivery_receipts r JOIN public.feed_sources fs ON fs.id=r.source_id JOIN public.feed_source_activation fa ON fa.source_id=fs.id WHERE r.dealership_id=dealer AND r.content_sha256=p_manifest->>'csvHash' AND r.status='held' AND fa.photos_authorized AND fa.provider_dealer_id=p_manifest->>'providerDealerId' AND r.review->>'photoIdentityVerified'='true') THEN RAISE EXCEPTION 'Verified photo-only source receipt required'; END IF;
 IF a.byte_budget<n::bigint THEN RAISE EXCEPTION 'Budget blocked'; END IF;
 IF selected_phase='covers' AND NOT EXISTS(SELECT 1 FROM public.photo_transfer_jobs WHERE authorization_id=a.id AND phase='canary' AND state='complete' AND reviewed_at IS NOT NULL) THEN RAISE EXCEPTION 'Canary review required'; END IF;
 IF selected_phase='galleries' AND NOT EXISTS(SELECT 1 FROM public.photo_transfer_jobs WHERE authorization_id=a.id AND phase='covers' AND state IN ('complete','partial') AND reviewed_at IS NOT NULL) THEN RAISE EXCEPTION 'Cover review required'; END IF;
 h:=md5((p_manifest->'items')::text);
 SELECT id INTO j FROM public.photo_transfer_jobs WHERE dealership_id=dealer AND phase=selected_phase AND manifest_hash=h;
 IF j IS NOT NULL THEN RETURN jsonb_build_object('jobId',j,'state','existing'); END IF;
 INSERT INTO public.photo_transfer_jobs(dealership_id,owner_id,authorization_id,phase,csv_hash,manifest_hash) VALUES(dealer,p_owner,a.id,selected_phase,p_manifest->>'csvHash',h) RETURNING id INTO j;
 FOR i IN SELECT value FROM jsonb_array_elements(p_manifest->'items') LOOP
 IF NOT EXISTS(SELECT 1 FROM public.vehicles WHERE id=(i->>'vehicleId')::uuid AND dealership_id=dealer AND status='available') OR (selected_phase<>'galleries' AND (i->>'ordinal')::integer<>0) THEN RAISE EXCEPTION 'Vehicle rejected'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.feed_delivery_receipts r, jsonb_array_elements(r.review->'photoItems') proven WHERE r.dealership_id=dealer AND r.content_sha256=p_manifest->>'csvHash' AND r.status='held' AND proven->>'vehicleId'=i->>'vehicleId' AND proven->>'sourceHash'=i->>'sourceHash' AND proven->>'ordinal'=i->>'ordinal' AND EXISTS(SELECT 1 FROM public.vehicles v WHERE v.id=(i->>'vehicleId')::uuid AND v.dealership_id=dealer AND upper(trim(v.vin))=proven->>'vin' AND upper(trim(v.stock_number))=proven->>'stock')) THEN RAISE EXCEPTION 'Source VIN/stock proof required'; END IF;
 IF EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE dealership_id=dealer AND vehicle_id=(i->>'vehicleId')::uuid AND source_hash=i->>'sourceHash' AND state<>'committed') THEN CONTINUE; END IF;
 INSERT INTO public.photo_transfer_items(job_id,dealership_id,vehicle_id,source_hash,ordinal) VALUES(j,dealer,(i->>'vehicleId')::uuid,i->>'sourceHash',(i->>'ordinal')::integer) ON CONFLICT(dealership_id,vehicle_id,source_hash) DO NOTHING;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE job_id=j) THEN UPDATE public.photo_transfer_jobs SET state='complete' WHERE id=j; END IF;
 INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(j,dealer,p_owner,'phase_approved');
 RETURN jsonb_build_object('jobId',j,'state','queued');
END $$;
REVOKE ALL ON FUNCTION public.photo_transfer_create(uuid,jsonb),public.photo_transfer_review(uuid,uuid),public.photo_transfer_fail(uuid,uuid,uuid,text),public.photo_transfer_retry_failed(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.photo_transfer_create(uuid,jsonb),public.photo_transfer_review(uuid,uuid),public.photo_transfer_fail(uuid,uuid,uuid,text),public.photo_transfer_retry_failed(uuid,uuid) TO service_role;