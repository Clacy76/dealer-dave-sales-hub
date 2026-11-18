BEGIN;
INSERT INTO public.dealerships(id) VALUES('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
INSERT INTO public.profiles VALUES('20000000-0000-4000-8000-000000000001','Fixture Manager'),('20000000-0000-4000-8000-000000000002','Fixture Salesperson'),('20000000-0000-4000-8000-000000000003','Other Store'),('20000000-0000-4000-8000-000000000004','Inactive'),('20000000-0000-4000-8000-000000000005','Owner');
INSERT INTO public.memberships VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','sales_manager',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','consultant',true),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','consultant',false),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','owner',true);
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
SELECT public.staff_call_meeting('10000000-0000-4000-8000-000000000001','Internal Chat','Fixture only','30000000-0000-4000-8000-000000000001') AS meeting \gset
SELECT public.staff_call_meeting('10000000-0000-4000-8000-000000000001','Internal Chat','Fixture only','30000000-0000-4000-8000-000000000001');
DO $$ BEGIN
 IF (SELECT count(*) FROM public.notifications)<>3 THEN RAISE EXCEPTION 'fan-out must be 3 distinct active local members'; END IF;
 IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id IN('20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000004')) THEN RAISE EXCEPTION 'wrong recipients'; END IF;
END $$;
SELECT public.staff_start_direct('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002') AS direct \gset
SELECT public.staff_send_message(:'direct','Manager message','30000000-0000-4000-8000-000000000003');
SELECT public.staff_send_message(:'direct','Manager message','30000000-0000-4000-8000-000000000003');
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT public.staff_send_message(:'direct','Salesperson reply','30000000-0000-4000-8000-000000000004');
SELECT public.staff_send_message(:'meeting','Meeting reply','30000000-0000-4000-8000-000000000005');
DO $$ BEGIN
 IF (SELECT count(*) FROM public.staff_messages)<>3 THEN RAISE EXCEPTION 'reply/retry failed'; END IF;
 BEGIN PERFORM public.staff_call_meeting('10000000-0000-4000-8000-000000000001','Sales Desk','',gen_random_uuid()); RAISE EXCEPTION 'salesperson called meeting'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.staff_messages(thread_id,sender_id,body,request_id) VALUES(gen_random_uuid(),auth.uid(),'tamper',gen_random_uuid()); RAISE EXCEPTION 'direct insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT public.staff_read_thread(:'direct',9223372036854775807);
DO $$ BEGIN IF (SELECT (x->>'unread')::int FROM jsonb_array_elements(public.staff_inbox('10000000-0000-4000-8000-000000000001')) x WHERE x->>'kind'='direct')<>0 THEN RAISE EXCEPTION 'unread not cleared'; END IF; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000005',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.staff_messages)<>1 THEN RAISE EXCEPTION 'nonparticipant owner saw DM'; END IF; END $$;
SELECT public.staff_call_meeting('10000000-0000-4000-8000-000000000001','Sales Desk','owner allowed',gen_random_uuid());
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.staff_messages)<>0 OR (SELECT count(*) FROM public.staff_threads)<>0 THEN RAISE EXCEPTION 'cross tenant read'; END IF;
 BEGIN PERFORM public.staff_send_message((SELECT id FROM public.staff_threads LIMIT 1),'cross tenant',gen_random_uuid()); RAISE EXCEPTION 'cross tenant message allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.staff_inbox('10000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'cross tenant inbox'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000004',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.staff_threads)<>0 THEN RAISE EXCEPTION 'inactive read'; END IF; END $$;
RESET ROLE;
INSERT INTO public.user_roles VALUES('20000000-0000-4000-8000-000000000003','platform_admin');
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.staff_call_meeting('10000000-0000-4000-8000-000000000001','Sales Desk','',gen_random_uuid()); RAISE EXCEPTION 'global role bypassed tenant'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 BEGIN PERFORM public.staff_call_meeting('10000000-0000-4000-8000-000000000001','Invalid room','',gen_random_uuid()); RAISE EXCEPTION 'invalid location allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='invalid location allowed' THEN RAISE; END IF; END;
 BEGIN PERFORM public.staff_call_meeting('10000000-0000-4000-8000-000000000001','Sales Desk',repeat('a',241),gen_random_uuid()); RAISE EXCEPTION '241 character note allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='241 character note allowed' THEN RAISE; END IF; END;
END $$;
SELECT 'STAFF CHAT AUTHORIZATION PASSED';
ROLLBACK;