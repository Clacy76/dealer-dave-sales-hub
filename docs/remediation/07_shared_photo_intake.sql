-- Additive photo-only provisioning; no source activation, inventory importer or scheduling.
CREATE TABLE IF NOT EXISTS public.feed_delivery_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.feed_sources(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  delivery_id text NOT NULL CHECK (delivery_id ~ '^[A-Za-z0-9_-]{8,128}$'),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 15728640),
  object_path text NOT NULL,
  source_modified_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','stored','processing','held','imported')),
  received_at timestamptz NOT NULL DEFAULT now(),
  stored_at timestamptz,
  processing_started_at timestamptz,
  lease_token uuid,
  lease_expires_at timestamptz,
  retry_after timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  import_id uuid REFERENCES public.inventory_imports(id),
  review jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, delivery_id),
  UNIQUE (source_id, content_sha256)
);
GRANT SELECT ON public.feed_delivery_receipts TO authenticated;
GRANT ALL ON public.feed_delivery_receipts TO service_role;
ALTER TABLE public.feed_delivery_receipts ENABLE ROW LEVEL SECURITY;
DO $policy$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='feed_delivery_receipts' AND policyname='feed_delivery_receipts_owner_read') THEN CREATE POLICY feed_delivery_receipts_owner_read ON public.feed_delivery_receipts FOR SELECT TO authenticated
  USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::public.dealership_role[])); END IF; END $policy$;
CREATE INDEX IF NOT EXISTS feed_delivery_receipts_owner_status ON public.feed_delivery_receipts(dealership_id, received_at DESC);
CREATE INDEX IF NOT EXISTS feed_delivery_receipts_retry ON public.feed_delivery_receipts(status, retry_after) WHERE status IN ('stored','processing');


-- Owner-authorized additive shared intake. Runtime remains locked pending secure source and real canary.
-- No storage bucket or existing policy changes. No source URL is persisted.
CREATE TABLE IF NOT EXISTS public.photo_transfer_authorizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL REFERENCES public.dealerships(id),
 rights_reference text NOT NULL CHECK(length(rights_reference)>3), verified_by uuid NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 requests_per_second numeric NOT NULL CHECK(requests_per_second>0 AND requests_per_second<=2),
 byte_budget bigint NOT NULL CHECK(byte_budget>0), isolated_test_passed boolean NOT NULL DEFAULT false,
 active boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.photo_transfer_authorizations TO authenticated;
GRANT ALL ON public.photo_transfer_authorizations TO service_role;
ALTER TABLE public.photo_transfer_authorizations ENABLE ROW LEVEL SECURITY;
DO $policy$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='photo_transfer_authorizations' AND policyname='photo_rights_owner_read') THEN CREATE POLICY photo_rights_owner_read ON public.photo_transfer_authorizations FOR SELECT TO authenticated USING(public.has_dealership_role(auth.uid(),dealership_id,ARRAY['owner']::public.dealership_role[])); END IF; END $policy$;
CREATE TABLE IF NOT EXISTS public.photo_transfer_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL REFERENCES public.dealerships(id), owner_id uuid NOT NULL,
 authorization_id uuid NOT NULL REFERENCES public.photo_transfer_authorizations(id), phase text NOT NULL CHECK(phase IN ('canary','covers','galleries')),
 csv_hash text NOT NULL CHECK(csv_hash ~ '^[a-f0-9]{64}$'), manifest_hash text NOT NULL,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','paused','complete','partial')),
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz,
 UNIQUE(dealership_id,phase,manifest_hash)
);
GRANT SELECT ON public.photo_transfer_jobs TO authenticated;
GRANT ALL ON public.photo_transfer_jobs TO service_role;
ALTER TABLE public.photo_transfer_jobs ENABLE ROW LEVEL SECURITY;
DO $policy$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='photo_transfer_jobs' AND policyname='photo_jobs_owner_read') THEN CREATE POLICY photo_jobs_owner_read ON public.photo_transfer_jobs FOR SELECT TO authenticated USING(public.has_dealership_role(auth.uid(),dealership_id,ARRAY['owner']::public.dealership_role[])); END IF; END $policy$;
CREATE TABLE IF NOT EXISTS public.photo_transfer_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES public.photo_transfer_jobs(id),
 dealership_id uuid NOT NULL, vehicle_id uuid NOT NULL REFERENCES public.vehicles(id), source_hash text NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'),
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 0 AND 99), state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','leased','stored','committed','failed')),
 attempts integer NOT NULL DEFAULT 0, lease_token uuid, lease_until timestamptz, retry_at timestamptz,
 storage_path text UNIQUE, content_hash text, width integer, height integer, byte_count integer,
 sanitizer text, photo_id uuid REFERENCES public.vehicle_photos(id), error_code text, committed_at timestamptz,
 UNIQUE(dealership_id,vehicle_id,source_hash), UNIQUE(job_id,vehicle_id,ordinal)
);
GRANT SELECT ON public.photo_transfer_items TO authenticated;
GRANT ALL ON public.photo_transfer_items TO service_role;
ALTER TABLE public.photo_transfer_items ENABLE ROW LEVEL SECURITY;
DO $policy$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='photo_transfer_items' AND policyname='photo_items_owner_read') THEN CREATE POLICY photo_items_owner_read ON public.photo_transfer_items FOR SELECT TO authenticated USING(public.has_dealership_role(auth.uid(),dealership_id,ARRAY['owner']::public.dealership_role[])); END IF; END $policy$;
CREATE TABLE IF NOT EXISTS public.photo_transfer_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES public.photo_transfer_jobs(id),
 dealership_id uuid NOT NULL, actor_id uuid NOT NULL, event text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.photo_transfer_events TO authenticated;
GRANT ALL ON public.photo_transfer_events TO service_role;
ALTER TABLE public.photo_transfer_events ENABLE ROW LEVEL SECURITY;
DO $policy$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='photo_transfer_events' AND policyname='photo_events_owner_read') THEN CREATE POLICY photo_events_owner_read ON public.photo_transfer_events FOR SELECT TO authenticated USING(public.has_dealership_role(auth.uid(),dealership_id,ARRAY['owner']::public.dealership_role[])); END IF; END $policy$;

CREATE OR REPLACE FUNCTION public.photo_transfer_guard(p_owner uuid,p_job uuid) RETURNS public.photo_transfer_jobs
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.photo_transfer_jobs; a public.photo_transfer_authorizations;
BEGIN
 SELECT * INTO STRICT j FROM public.photo_transfer_jobs WHERE id=p_job;
 IF p_owner IS NULL OR j.owner_id IS DISTINCT FROM p_owner OR NOT public.has_dealership_role(p_owner,j.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner scope rejected'; END IF;
 SELECT * INTO STRICT a FROM public.photo_transfer_authorizations WHERE id=j.authorization_id FOR UPDATE;
 IF NOT a.active OR a.expires_at<=now() OR a.dealership_id<>j.dealership_id OR length(a.rights_reference)<4 OR (j.phase<>'canary' AND NOT a.isolated_test_passed) THEN RAISE EXCEPTION 'Authorization blocked'; END IF;
 RETURN j;
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_create(p_owner uuid,p_manifest jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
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
 -- Worst-case budget is reviewed per phase; actual committed bytes also checked under the authorization lock.
 IF a.byte_budget<n::bigint THEN RAISE EXCEPTION 'Budget blocked'; END IF;
 IF selected_phase='covers' AND NOT EXISTS(SELECT 1 FROM public.photo_transfer_jobs WHERE authorization_id=a.id AND phase='canary' AND state='complete' AND reviewed_at IS NOT NULL) THEN RAISE EXCEPTION 'Canary review required'; END IF;
 IF selected_phase='galleries' AND NOT EXISTS(SELECT 1 FROM public.photo_transfer_jobs WHERE authorization_id=a.id AND phase='covers' AND state='complete' AND reviewed_at IS NOT NULL) THEN RAISE EXCEPTION 'Cover review required'; END IF;
 h:=md5((p_manifest->'items')::text);
 SELECT id INTO j FROM public.photo_transfer_jobs WHERE dealership_id=dealer AND phase=selected_phase AND manifest_hash=h;
 IF j IS NOT NULL THEN RETURN jsonb_build_object('jobId',j,'state','existing'); END IF;
 INSERT INTO public.photo_transfer_jobs(dealership_id,owner_id,authorization_id,phase,csv_hash,manifest_hash) VALUES(dealer,p_owner,a.id,selected_phase,p_manifest->>'csvHash',h) RETURNING id INTO j;
 FOR i IN SELECT value FROM jsonb_array_elements(p_manifest->'items') LOOP
  IF NOT EXISTS(SELECT 1 FROM public.vehicles WHERE id=(i->>'vehicleId')::uuid AND dealership_id=dealer AND status='available') OR (selected_phase<>'galleries' AND (i->>'ordinal')::integer<>0) THEN RAISE EXCEPTION 'Vehicle rejected'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.feed_delivery_receipts r, jsonb_array_elements(r.review->'photoItems') proven WHERE r.dealership_id=dealer AND r.content_sha256=p_manifest->>'csvHash' AND r.status='held' AND proven->>'vehicleId'=i->>'vehicleId' AND proven->>'sourceHash'=i->>'sourceHash' AND proven->>'ordinal'=i->>'ordinal' AND EXISTS(SELECT 1 FROM public.vehicles v WHERE v.id=(i->>'vehicleId')::uuid AND v.dealership_id=dealer AND upper(trim(v.vin))=proven->>'vin' AND upper(trim(v.stock_number))=proven->>'stock')) THEN RAISE EXCEPTION 'Source VIN/stock proof required'; END IF;
  -- Completed sources are reused; an unfinished source in another job blocks, never steals a lease.
  IF EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE dealership_id=dealer AND vehicle_id=(i->>'vehicleId')::uuid AND source_hash=i->>'sourceHash' AND state<>'committed') THEN RAISE EXCEPTION 'Source already pending'; END IF;
  INSERT INTO public.photo_transfer_items(job_id,dealership_id,vehicle_id,source_hash,ordinal)
   VALUES(j,dealer,(i->>'vehicleId')::uuid,i->>'sourceHash',(i->>'ordinal')::integer) ON CONFLICT(dealership_id,vehicle_id,source_hash) DO NOTHING;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE job_id=j) THEN UPDATE public.photo_transfer_jobs SET state='complete' WHERE id=j; END IF;
 INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(j,dealer,p_owner,'phase_approved');
 RETURN jsonb_build_object('jobId',j,'state','queued');
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_claim(p_owner uuid,p_job uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.photo_transfer_jobs; i public.photo_transfer_items;
BEGIN
 j:=public.photo_transfer_guard(p_owner,p_job);
 PERFORM 1 FROM public.photo_transfer_jobs WHERE id=p_job FOR UPDATE;
 IF j.state IN ('paused','complete') THEN RETURN jsonb_build_object('state',j.state); END IF;
 -- One leased upload per dealership; persisted lease also survives worker restarts.
 IF EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE dealership_id=j.dealership_id AND state IN ('leased','stored') AND lease_until>now()) THEN RETURN jsonb_build_object('state','busy'); END IF;
 UPDATE public.photo_transfer_items SET state='failed',error_code='RETRY_EXHAUSTED' WHERE job_id=p_job AND state IN ('leased','stored') AND lease_until<=now() AND attempts>=3;
 SELECT * INTO i FROM public.photo_transfer_items WHERE job_id=p_job AND attempts<3 AND (state='queued' OR (state IN ('leased','stored') AND lease_until<=now())) AND (retry_at IS NULL OR retry_at<=now()) ORDER BY ordinal,vehicle_id FOR UPDATE SKIP LOCKED LIMIT 1;
 IF i.id IS NULL THEN
  UPDATE public.photo_transfer_jobs SET state=CASE WHEN EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE job_id=p_job AND state<>'committed') THEN 'partial' ELSE 'complete' END WHERE id=p_job;
  RETURN jsonb_build_object('state','no_ready_item');
 END IF;
 UPDATE public.photo_transfer_items SET state='leased',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',error_code=NULL WHERE id=i.id RETURNING * INTO i;
 UPDATE public.photo_transfer_jobs SET state='running' WHERE id=p_job;
 RETURN jsonb_build_object('state','leased','itemId',i.id,'vehicleId',i.vehicle_id,'sourceHash',i.source_hash,'ordinal',i.ordinal,'leaseToken',i.lease_token,'jobId',p_job);
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_prepare(p_owner uuid,p_receipt jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE i public.photo_transfer_items; j public.photo_transfer_jobs; path text;
BEGIN
 SELECT * INTO STRICT i FROM public.photo_transfer_items WHERE id=(p_receipt->>'itemId')::uuid FOR UPDATE;
 j:=public.photo_transfer_guard(p_owner,i.job_id);
 IF i.job_id<>(p_receipt->>'jobId')::uuid THEN RAISE EXCEPTION 'Job mismatch'; END IF;
 IF i.state='committed' THEN RETURN jsonb_build_object('committed',true,'path',i.storage_path); END IF;
 IF j.state='paused' OR i.lease_token IS NULL OR i.lease_token IS DISTINCT FROM (p_receipt->>'leaseToken')::uuid OR i.lease_until IS NULL OR i.lease_until<=now() OR i.state NOT IN ('leased','stored') THEN RAISE EXCEPTION 'Lease rejected'; END IF;
 IF p_receipt->>'contentHash' IS NULL OR p_receipt->>'bytes' IS NULL OR p_receipt->>'width' IS NULL OR p_receipt->>'height' IS NULL OR p_receipt->>'sanitizer' IS NULL OR p_receipt->>'contentHash' !~ '^[a-f0-9]{64}$' OR (p_receipt->>'bytes')::integer NOT BETWEEN 1 AND 10485760 OR (p_receipt->>'width')::integer NOT BETWEEN 16 AND 12000 OR (p_receipt->>'height')::integer NOT BETWEEN 16 AND 12000 OR (p_receipt->>'width')::bigint*(p_receipt->>'height')::bigint>24000000 OR p_receipt->>'sanitizer'<>'pillow-rgb-jpeg-v1' THEN RAISE EXCEPTION 'Receipt rejected'; END IF;
 IF i.content_hash IS NOT NULL AND i.content_hash<>p_receipt->>'contentHash' THEN RAISE EXCEPTION 'Bytes changed on retry'; END IF;
 path:=i.dealership_id::text||'/'||i.vehicle_id::text||'/ds-'||i.source_hash||'-'||(p_receipt->>'contentHash')||'.jpg';
 UPDATE public.photo_transfer_items SET storage_path=path,content_hash=p_receipt->>'contentHash',byte_count=(p_receipt->>'bytes')::integer,width=(p_receipt->>'width')::integer,height=(p_receipt->>'height')::integer,sanitizer=p_receipt->>'sanitizer' WHERE id=i.id;
 RETURN jsonb_build_object('committed',false,'path',path);
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_commit(p_owner uuid,p_item uuid,p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE i public.photo_transfer_items; j public.photo_transfer_jobs; pos integer; photo uuid; budget bigint;
BEGIN
 SELECT * INTO STRICT i FROM public.photo_transfer_items WHERE id=p_item FOR UPDATE;
 j:=public.photo_transfer_guard(p_owner,i.job_id);
 IF i.state='committed' THEN RETURN jsonb_build_object('state','already_committed'); END IF;
 IF j.state='paused' OR i.lease_token IS NULL OR i.lease_token IS DISTINCT FROM p_lease OR i.lease_until IS NULL OR i.lease_until<=now() OR i.storage_path IS NULL THEN RAISE EXCEPTION 'Lease/receipt rejected'; END IF;
 PERFORM 1 FROM public.vehicles WHERE id=i.vehicle_id AND dealership_id=i.dealership_id AND status='available' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Vehicle unavailable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='vehicle-photos' AND name=i.storage_path AND (metadata->>'size')::bigint=i.byte_count AND metadata->>'mimetype'='image/jpeg') THEN RAISE EXCEPTION 'Private object missing'; END IF;
 SELECT byte_budget INTO budget FROM public.photo_transfer_authorizations WHERE id=j.authorization_id;
 IF COALESCE((SELECT sum(x.byte_count) FROM public.photo_transfer_items x JOIN public.photo_transfer_jobs y ON y.id=x.job_id WHERE y.authorization_id=j.authorization_id AND x.state='committed'),0)+i.byte_count>budget THEN RAISE EXCEPTION 'Byte budget exceeded'; END IF;
 IF EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE job_id=i.job_id AND vehicle_id=i.vehicle_id AND ordinal<i.ordinal AND state<>'committed') THEN RAISE EXCEPTION 'Photo order blocked'; END IF;
 SELECT COALESCE(max(position)+1,0) INTO pos FROM public.vehicle_photos WHERE vehicle_id=i.vehicle_id;
 INSERT INTO public.vehicle_photos(dealership_id,vehicle_id,storage_path,position,approved,uploaded_by,caption) VALUES(i.dealership_id,i.vehicle_id,i.storage_path,pos,false,p_owner,'DealerSync • private pending display review') RETURNING id INTO photo;
 UPDATE public.photo_transfer_items SET state='committed',photo_id=photo,committed_at=now(),lease_until=NULL,error_code=NULL WHERE id=i.id;
 IF NOT EXISTS(SELECT 1 FROM public.photo_transfer_items WHERE job_id=i.job_id AND state<>'committed') THEN UPDATE public.photo_transfer_jobs SET state='complete' WHERE id=i.job_id; END IF;
 INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(i.job_id,i.dealership_id,p_owner,'private_photo_committed');
 RETURN jsonb_build_object('state','committed_private');
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_fail(p_owner uuid,p_item uuid,p_lease uuid,p_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE i public.photo_transfer_items; j public.photo_transfer_jobs;
BEGIN
 SELECT * INTO STRICT i FROM public.photo_transfer_items WHERE id=p_item FOR UPDATE;
 j:=public.photo_transfer_guard(p_owner,i.job_id);
 IF i.state='committed' THEN RETURN jsonb_build_object('state','committed'); END IF;
 IF i.lease_token IS NULL OR i.lease_token IS DISTINCT FROM p_lease OR i.lease_until IS NULL OR i.lease_until<=now() OR i.state NOT IN ('leased','stored') THEN RAISE EXCEPTION 'Lease rejected'; END IF;
 UPDATE public.photo_transfer_items SET state=CASE WHEN attempts>=3 THEN 'failed' ELSE 'queued' END,error_code='UPLOAD_OR_COMMIT_UNCONFIRMED',retry_at=now()+interval '30 seconds'*attempts,lease_until=NULL WHERE id=i.id;
 RETURN jsonb_build_object('state','retry_recorded');
END $$;

CREATE OR REPLACE FUNCTION public.photo_transfer_status(p_owner uuid,p_job uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.photo_transfer_jobs;
BEGIN
 -- Status remains readable after rights expiry/revocation; it never creates a lease.
 SELECT * INTO STRICT j FROM public.photo_transfer_jobs WHERE id=p_job;
 IF p_owner IS NULL OR j.owner_id IS DISTINCT FROM p_owner OR NOT public.has_dealership_role(p_owner,j.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner rejected'; END IF;
 RETURN jsonb_build_object('state',j.state,'phase',j.phase,'items',(SELECT COALESCE(jsonb_agg(jsonb_build_object('itemId',id,'state',state,'attempts',attempts,'error',error_code)),'[]'::jsonb) FROM public.photo_transfer_items WHERE job_id=p_job));
END $$;
CREATE OR REPLACE FUNCTION public.photo_transfer_pause(p_owner uuid,p_job uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM public.photo_transfer_status(p_owner,p_job);
 UPDATE public.photo_transfer_jobs SET state='paused' WHERE id=p_job AND state<>'complete';
 INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) SELECT id,dealership_id,p_owner,'paused' FROM public.photo_transfer_jobs WHERE id=p_job;
 RETURN jsonb_build_object('state','paused');
END $$;
CREATE OR REPLACE FUNCTION public.photo_transfer_review(p_owner uuid,p_job uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.photo_transfer_jobs;
BEGIN
 j:=public.photo_transfer_guard(p_owner,p_job);
 IF j.state<>'complete' THEN RAISE EXCEPTION 'Incomplete phase'; END IF;
 UPDATE public.vehicle_photos SET approved=true WHERE id IN(SELECT photo_id FROM public.photo_transfer_items WHERE job_id=p_job AND state='committed');
 UPDATE public.photo_transfer_jobs SET reviewed_at=now() WHERE id=p_job;
 INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(p_job,j.dealership_id,p_owner,'display_review_approved');
 RETURN jsonb_build_object('state','display_approved');
END $$;
-- No client can invoke writes even with an owner session. Verified server handler only.
REVOKE ALL ON FUNCTION public.photo_transfer_guard(uuid,uuid), public.photo_transfer_create(uuid,jsonb), public.photo_transfer_claim(uuid,uuid), public.photo_transfer_prepare(uuid,jsonb), public.photo_transfer_commit(uuid,uuid,uuid), public.photo_transfer_fail(uuid,uuid,uuid,text), public.photo_transfer_status(uuid,uuid), public.photo_transfer_pause(uuid,uuid), public.photo_transfer_review(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.photo_transfer_guard(uuid,uuid), public.photo_transfer_create(uuid,jsonb), public.photo_transfer_claim(uuid,uuid), public.photo_transfer_prepare(uuid,jsonb), public.photo_transfer_commit(uuid,uuid,uuid), public.photo_transfer_fail(uuid,uuid,uuid,text), public.photo_transfer_status(uuid,uuid), public.photo_transfer_pause(uuid,uuid), public.photo_transfer_review(uuid,uuid) TO service_role;
