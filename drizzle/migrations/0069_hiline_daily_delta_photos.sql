CREATE OR REPLACE FUNCTION public.queue_hiline_daily_photos(p_source uuid,p_receipt uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p public.feed_daily_policies; r public.feed_delivery_receipts; a public.photo_transfer_authorizations; i jsonb; j uuid; n integer:=0; h text; batch jsonb;
BEGIN
SELECT * INTO STRICT p FROM public.feed_daily_policies WHERE source_id=p_source FOR UPDATE;
IF NOT p.enabled OR p.photos='off' THEN RETURN jsonb_build_object('queued',0); END IF;
IF p_source<>'b263d5d7-9659-488f-939d-7d558c1d2297' OR p.dealership_id<>'18e41ad9-fe06-407b-9533-d02c7c1830b9' OR NOT public.has_dealership_role(p.owner_id,p.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Owner scope rejected'; END IF;
SELECT * INTO STRICT a FROM public.photo_transfer_authorizations WHERE dealership_id=p.dealership_id AND verified_by=p.owner_id AND active AND isolated_test_passed AND expires_at>now() ORDER BY verified_at DESC LIMIT 1 FOR UPDATE;
SELECT * INTO STRICT r FROM public.feed_delivery_receipts WHERE id=p_receipt AND source_id=p_source AND dealership_id=p.dealership_id AND status='held' AND review->>'photoIdentityVerified'='true';
IF (r.source_modified_at AT TIME ZONE 'America/Chicago')::date<>(now() AT TIME ZONE 'America/Chicago')::date THEN RAISE EXCEPTION 'Fresh daily receipt required'; END IF;
FOR batch IN SELECT jsonb_agg(proven ORDER BY (proven->>'ordinal')::int) FROM jsonb_array_elements(r.review->'photoItems') proven JOIN public.vehicles v ON v.id=(proven->>'vehicleId')::uuid AND v.dealership_id=p.dealership_id AND v.status='available' AND v.vin=proven->>'vin' AND v.stock_number=proven->>'stock' WHERE (p.photos='galleries' OR proven->>'ordinal'='0') AND NOT EXISTS(SELECT 1 FROM public.photo_transfer_items x WHERE x.dealership_id=p.dealership_id AND x.vehicle_id=v.id AND x.source_hash=proven->>'sourceHash') GROUP BY v.id LIMIT 5000 LOOP
h:=md5(batch::text);
INSERT INTO public.photo_transfer_jobs(dealership_id,owner_id,authorization_id,phase,csv_hash,manifest_hash,daily_source_id) VALUES(p.dealership_id,p.owner_id,a.id,CASE p.photos WHEN 'covers' THEN 'covers' ELSE 'galleries' END,r.content_sha256,h,p_source) ON CONFLICT(dealership_id,phase,manifest_hash) DO NOTHING RETURNING id INTO j;
IF j IS NULL THEN CONTINUE; END IF;
FOR i IN SELECT value FROM jsonb_array_elements(batch) LOOP
INSERT INTO public.photo_transfer_items(job_id,dealership_id,vehicle_id,source_hash,ordinal) VALUES(j,p.dealership_id,(i->>'vehicleId')::uuid,i->>'sourceHash',(i->>'ordinal')::int) ON CONFLICT(dealership_id,vehicle_id,source_hash) DO NOTHING;
IF FOUND THEN n:=n+1; END IF;
END LOOP;
INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(j,p.dealership_id,p.owner_id,'daily_policy_delta_queued');
END LOOP;
RETURN jsonb_build_object('queued',n); END $$;
REVOKE ALL ON FUNCTION public.queue_hiline_daily_photos(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.queue_hiline_daily_photos(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.daily_photo_policy_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.photo_transfer_jobs; p public.feed_daily_policies;
BEGIN
SELECT * INTO j FROM public.photo_transfer_jobs WHERE id=NEW.job_id;
IF j.daily_source_id IS NULL THEN RETURN NEW; END IF;
SELECT * INTO STRICT p FROM public.feed_daily_policies WHERE source_id=j.daily_source_id;
IF NOT p.enabled OR p.photos='off' OR p.owner_id IS DISTINCT FROM j.owner_id OR NOT public.has_dealership_role(p.owner_id,p.dealership_id,ARRAY['owner']::public.dealership_role[]) THEN RAISE EXCEPTION 'Daily photos paused or revoked'; END IF;
IF NEW.state='committed' AND OLD.state IS DISTINCT FROM 'committed' AND p.auto_approve THEN
UPDATE public.vehicle_photos SET approved=true,caption='DealerSync • owner recurring display policy' WHERE id=NEW.photo_id AND dealership_id=p.dealership_id;
INSERT INTO public.photo_transfer_events(job_id,dealership_id,actor_id,event) VALUES(j.id,p.dealership_id,p.owner_id,'daily_policy_display_approved');
END IF;
RETURN NEW; END $$;
CREATE OR REPLACE TRIGGER daily_photo_policy_guard AFTER UPDATE ON public.photo_transfer_items FOR EACH ROW EXECUTE FUNCTION public.daily_photo_policy_guard();
REVOKE ALL ON FUNCTION public.daily_photo_policy_guard() FROM PUBLIC,anon,authenticated;