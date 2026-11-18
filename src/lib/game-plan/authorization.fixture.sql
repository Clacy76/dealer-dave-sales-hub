BEGIN;
INSERT INTO public.dealerships(id) VALUES('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
INSERT INTO public.profiles VALUES('20000000-0000-4000-8000-000000000001','Fixture Manager'),('20000000-0000-4000-8000-000000000002','Fixture Rep'),('20000000-0000-4000-8000-000000000003','Other Store'),('20000000-0000-4000-8000-000000000004','Inactive'),('20000000-0000-4000-8000-000000000005','Owner');
INSERT INTO public.memberships VALUES('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','sales_manager',true),('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','consultant',true),('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner',true),('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','consultant',false),('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','owner',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
SELECT public.game_plan_save('10000000-0000-4000-8000-000000000001',(now() AT TIME ZONE 'America/Chicago')::date,'Calls and social drafts','[{"user_id":"20000000-0000-4000-8000-000000000002","label":"Calls","quantity":25,"kind":"calls"}]') AS plan \gset
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true); SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (public.game_plan_read('10000000-0000-4000-8000-000000000001')->'plan')<>'null'::jsonb THEN RAISE EXCEPTION 'draft visible to rep'; END IF;
 BEGIN PERFORM public.game_plan_save('10000000-0000-4000-8000-000000000001',current_date,'tamper','[]'); RAISE EXCEPTION 'rep can manage'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM public.daily_game_targets)<>0 THEN RAISE EXCEPTION 'rep draft RLS leak'; END IF;
END $$; RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
SELECT public.game_plan_publish(:'plan'); SELECT public.game_plan_publish(:'plan');
DO $$ BEGIN
 IF (SELECT count(*) FROM public.notifications)<>3 THEN RAISE EXCEPTION 'fanout dedupe failed'; END IF;
 IF (SELECT count(*) FROM public.sales_tasks)<>1 THEN RAISE EXCEPTION 'task retry duplicate'; END IF;
 IF (SELECT quantity FROM public.daily_game_targets)<>25 THEN RAISE EXCEPTION '25 call target lost'; END IF;
 BEGIN PERFORM public.game_plan_save('10000000-0000-4000-8000-000000000001',(now() AT TIME ZONE 'America/Chicago')::date,'tamper','[]'); RAISE EXCEPTION 'published mutable'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='published mutable' THEN RAISE; END IF; END;
END $$;
SELECT id AS target FROM public.daily_game_targets LIMIT 1 \gset
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true); SET LOCAL ROLE authenticated;
SELECT public.game_plan_ack(:'plan'); SELECT public.game_plan_ack(:'plan'); SELECT public.game_plan_progress(:'target',12,false); SELECT public.game_plan_progress(:'target',25,true);
DO $$ BEGIN
 IF ((public.game_plan_read('10000000-0000-4000-8000-000000000001')->'plan'->'targets'->0)->>'reported')::int<>25 THEN RAISE EXCEPTION 'progress readback'; END IF;
 IF ((public.game_plan_read('10000000-0000-4000-8000-000000000001')->'plan'->'recipients'->0)->>'acknowledged_at') IS NULL THEN RAISE EXCEPTION 'ack lost'; END IF;
 IF (SELECT count(*) FROM public.daily_game_recipients)<>1 THEN RAISE EXCEPTION 'rep sees others acknowledgments'; END IF;
 BEGIN UPDATE public.daily_game_targets SET reported=999; RAISE EXCEPTION 'direct write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$; RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true); SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.daily_game_plans)<>0 THEN RAISE EXCEPTION 'cross tenant plan'; END IF;
 BEGIN PERFORM public.game_plan_read('10000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'cross tenant rpc'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$; RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000004',true); SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.daily_game_plans)<>0 THEN RAISE EXCEPTION 'inactive RLS'; END IF; END $$; RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000005',true);
SELECT public.game_plan_save('10000000-0000-4000-8000-000000000001',(now() AT TIME ZONE 'America/Chicago')::date+1,'Owner tomorrow','[]');
DO $$ BEGIN IF (SELECT status FROM public.sales_tasks LIMIT 1)<>'done' THEN RAISE EXCEPTION 'checklist did not persist'; END IF; END $$;
SELECT 'GAME PLAN AUTHORIZATION PASSED';
ROLLBACK;
