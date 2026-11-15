-- Disposable PostgreSQL fixture only. Never run against the live database.
BEGIN;
\i drizzle/migrations/0068_hiline_daily_owner_policy.sql
\i drizzle/migrations/0069_hiline_daily_delta_photos.sql
ALTER TABLE public.feed_source_activation ADD COLUMN IF NOT EXISTS mapping jsonb DEFAULT '{}';
CREATE TABLE IF NOT EXISTS public.audit_events(dealership_id uuid,actor_id uuid,action text,entity text,entity_id uuid,details jsonb);
INSERT INTO public.feed_sources(id,dealership_id) VALUES('b263d5d7-9659-488f-939d-7d558c1d2297','18e41ad9-fe06-407b-9533-d02c7c1830b9');
INSERT INTO public.photo_transfer_authorizations(dealership_id,rights_reference,verified_by,expires_at,requests_per_second,byte_budget,isolated_test_passed,active) VALUES('18e41ad9-fe06-407b-9533-d02c7c1830b9','test rights','00000000-0000-4000-8000-000000000001',now()+interval '1 day',1,100000000,true,true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 BEGIN PERFORM public.save_hiline_daily_policy('{"enabled":true}'); RAISE EXCEPTION 'non-owner accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='non-owner accepted' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
DO $$ DECLARE p jsonb:='{"enabled":true,"updatePrice":true,"updateMileage":true,"addNew":false,"presentAvailable":false,"flagMissing":false,"photos":"covers","autoApprove":false,"confirmation":"ENABLE DAILY HILINE SYNC"}'; BEGIN
 PERFORM public.save_hiline_daily_policy(p);
 IF NOT EXISTS(SELECT 1 FROM public.feed_daily_policies WHERE enabled AND NOT auto_approve AND NOT flag_missing AND NOT add_new) THEN RAISE EXCEPTION 'safe policy values missing'; END IF;
 BEGIN PERFORM public.save_hiline_daily_policy(p||'{"autoApprove":true}'); RAISE EXCEPTION 'automatic display accepted without consent'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='automatic display accepted without consent' THEN RAISE; END IF; END;
 PERFORM public.save_hiline_daily_policy(p||'{"autoApprove":true,"confirmation":"ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS"}');
 IF NOT EXISTS(SELECT 1 FROM public.feed_daily_policies WHERE auto_approve) THEN RAISE EXCEPTION 'explicit display policy missing'; END IF;
 PERFORM public.save_hiline_daily_policy(p||'{"enabled":false}');
 BEGIN PERFORM public.commit_hiline_daily('b263d5d7-9659-488f-939d-7d558c1d2297',gen_random_uuid(),'[]'); RAISE EXCEPTION 'paused inventory accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='paused inventory accepted' THEN RAISE; END IF; END;
 IF (public.queue_hiline_daily_photos('b263d5d7-9659-488f-939d-7d558c1d2297',gen_random_uuid())->>'queued')::integer<>0 THEN RAISE EXCEPTION 'paused photo queue accepted'; END IF;
END $$;
ROLLBACK;
