-- Runs only against the disposable local PostgreSQL created by tests/sql/lead_delete_local_test.sh. Fixture data only; rolled back at the end.
BEGIN;
INSERT INTO public.dealerships(id,name) VALUES('10000000-0000-4000-8000-000000000001','Fixture Store One'),('10000000-0000-4000-8000-000000000002','Fixture Store Two');
INSERT INTO public.memberships VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','sales_manager',true),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','inventory_staff',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000006','sales_manager',false);
INSERT INTO public.user_roles VALUES('20000000-0000-4000-8000-000000000011','platform_admin');
INSERT INTO public.customers(id,dealership_id,first_name,assigned_to,created_by) VALUES
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Fixture Lead A','20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Fixture Lead B','20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','Fixture Lead Other','20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003');
INSERT INTO public.conversations(id,dealership_id,customer_id,handoff_status) VALUES('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','requested');
INSERT INTO public.conversation_messages(conversation_id,kind,body) VALUES('40000000-0000-4000-8000-000000000001','customer','hello');
INSERT INTO public.appointments(dealership_id,customer_id,assigned_to) VALUES('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
INSERT INTO public.sales_tasks(dealership_id,customer_id,assigned_to,created_by) VALUES('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000001',NULL,'20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
INSERT INTO public.followup_enrollments(customer_id,status) VALUES('30000000-0000-4000-8000-000000000001','active');
\set rep '20000000-0000-4000-8000-000000000001'
\set mgr '20000000-0000-4000-8000-000000000002'
\set owner2 '20000000-0000-4000-8000-000000000003'
\set inv '20000000-0000-4000-8000-000000000005'
\set exmgr '20000000-0000-4000-8000-000000000006'
\set adm '20000000-0000-4000-8000-000000000011'

-- Signed-out visitors cannot run any of it.
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.lead_delete('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'anon deleted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.lead_deleted_list('10000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'anon listed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- The salesperson who owns the lead cannot delete it, by function or by writing the table directly.
SELECT set_config('request.jwt.claim.sub', :'rep', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE s1 uuid := '10000000-0000-4000-8000-000000000001'; a uuid := '30000000-0000-4000-8000-000000000001'; BEGIN
 IF (SELECT count(*) FROM public.customers) <> 2 THEN RAISE EXCEPTION 'rep should see two leads'; END IF;
 BEGIN PERFORM public.lead_delete(s1, a, 'rep tries'); RAISE EXCEPTION 'salesperson deleted a lead'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.customers SET deleted_at = now() WHERE id = a; RAISE EXCEPTION 'salesperson set delete marker directly'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.lead_deleted_list(s1); RAISE EXCEPTION 'salesperson listed deleted leads'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.lead_restore(s1, a); RAISE EXCEPTION 'salesperson restored'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.customers SET status = 'contacted' WHERE id = a;
 IF NOT FOUND THEN RAISE EXCEPTION 'ordinary lead edits must still work'; END IF;
END $$;
RESET ROLE;
-- Inventory staff, a deactivated manager, another store's owner and an administrator without two-step are refused.
SELECT set_config('request.jwt.claim.sub', :'inv', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.lead_delete('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'inventory staff deleted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'exmgr', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.lead_delete('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'deactivated manager deleted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'owner2', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.lead_delete('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'other store owner deleted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Own store named, other store's lead: must not be found.
 BEGIN PERFORM public.lead_delete('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'cross-store lead deleted'; EXCEPTION WHEN no_data_found THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'adm', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.lead_delete('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'administrator without two-step deleted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;

-- A manager deletes: follow-up stops and the action is recorded.
SELECT set_config('request.jwt.claim.sub', :'mgr', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE s1 uuid := '10000000-0000-4000-8000-000000000001'; a uuid := '30000000-0000-4000-8000-000000000001'; BEGIN
 PERFORM public.lead_delete(s1, a, '  duplicate entry  ');
 IF (SELECT count(*) FROM public.customers) <> 1 THEN RAISE EXCEPTION 'manager still sees deleted lead'; END IF;
 IF (SELECT count(*) FROM public.conversations) + (SELECT count(*) FROM public.conversation_messages) + (SELECT count(*) FROM public.appointments) <> 0 THEN RAISE EXCEPTION 'manager still sees deleted lead activity'; END IF;
 IF (SELECT count(*) FROM public.sales_tasks) <> 1 THEN RAISE EXCEPTION 'only the task without a lead should remain'; END IF;
 IF (SELECT count(*) FROM public.handoff_queue(s1)) <> 0 THEN RAISE EXCEPTION 'deleted lead still in handoff queue'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.lead_deleted_list(s1) l WHERE l.id = a AND l.delete_reason = 'duplicate entry' AND l.deleted_by = '20000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'deleted list wrong'; END IF;
 BEGIN PERFORM public.lead_delete(s1, a); RAISE EXCEPTION 'deleted twice'; EXCEPTION WHEN no_data_found THEN NULL; END;
 UPDATE public.customers SET status = 'lost' WHERE id = a;
 IF FOUND THEN RAISE EXCEPTION 'deleted lead still editable'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT status FROM public.followup_enrollments LIMIT 1) <> 'stopped' THEN RAISE EXCEPTION 'follow-up not stopped'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'customers.deleted' AND actor_id = '20000000-0000-4000-8000-000000000002' AND entity_id = '30000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'delete not recorded'; END IF;
 IF (SELECT count(*) FROM public.conversation_messages) <> 1 THEN RAISE EXCEPTION 'history must be kept'; END IF;
END $$;
-- The salesperson no longer sees it or its work.
SELECT set_config('request.jwt.claim.sub', :'rep', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.customers) <> 1 OR (SELECT count(*) FROM public.appointments) <> 0 OR (SELECT count(*) FROM public.sales_tasks) <> 1 OR (SELECT count(*) FROM public.conversations) <> 0 THEN RAISE EXCEPTION 'salesperson still sees deleted lead'; END IF;
END $$;
RESET ROLE;
-- Manager restores; everything is back.
SELECT set_config('request.jwt.claim.sub', :'mgr', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE s1 uuid := '10000000-0000-4000-8000-000000000001'; a uuid := '30000000-0000-4000-8000-000000000001'; BEGIN
 PERFORM public.lead_restore(s1, a);
 IF (SELECT count(*) FROM public.customers) <> 2 OR (SELECT count(*) FROM public.appointments) <> 1 OR (SELECT count(*) FROM public.sales_tasks) <> 2 OR (SELECT count(*) FROM public.conversation_messages) <> 1 OR (SELECT count(*) FROM public.handoff_queue(s1)) <> 1 THEN RAISE EXCEPTION 'restore incomplete'; END IF;
 IF (SELECT count(*) FROM public.lead_deleted_list(s1)) <> 0 THEN RAISE EXCEPTION 'restored lead still listed as deleted'; END IF;
 PERFORM public.lead_delete(s1, a);
END $$;
RESET ROLE;
-- The customer writes again: the lead returns by itself.
INSERT INTO public.conversation_messages(conversation_id,kind,body) VALUES('40000000-0000-4000-8000-000000000001','note','staff note');
DO $$ BEGIN IF NOT public.lead_is_deleted('30000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'a staff note must not restore'; END IF; END $$;
INSERT INTO public.conversation_messages(conversation_id,kind,body) VALUES('40000000-0000-4000-8000-000000000001','customer','I am back');
DO $$ BEGIN
 IF public.lead_is_deleted('30000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'customer message did not restore'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'customers.restored' AND details->>'automatic' = 'true') THEN RAISE EXCEPTION 'automatic restore not recorded'; END IF;
END $$;
-- A two-step administrator can delete in any store.
SELECT set_config('request.jwt.claim.sub', :'adm', true), set_config('request.jwt.claims','{"aal":"aal2"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM public.lead_delete('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003'); PERFORM public.lead_restore('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003'); END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.lead_delete(uuid,uuid,text)','EXECUTE') OR has_function_privilege('anon','public.lead_restore(uuid,uuid)','EXECUTE') OR has_function_privilege('anon','public.lead_deleted_list(uuid)','EXECUTE')
  OR has_function_privilege('authenticated','public.lead_delete_guard()','EXECUTE') OR has_function_privilege('authenticated','public.lead_auto_restore()','EXECUTE') THEN RAISE EXCEPTION 'function permissions too wide'; END IF;
END $$;
SELECT 'LEAD DELETE AUTHORIZATION PASSED' AS result;
ROLLBACK;
