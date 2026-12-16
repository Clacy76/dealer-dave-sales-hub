-- Runs only against the disposable local PostgreSQL created by tests/sql/support_local_test.sh. Fixture data only; rolled back at the end.
BEGIN;
INSERT INTO public.dealerships(id,name) VALUES('10000000-0000-4000-8000-000000000001','Fixture Store One'),('10000000-0000-4000-8000-000000000002','Fixture Store Two');
INSERT INTO public.profiles VALUES
('20000000-0000-4000-8000-000000000001','Rep One','rep1@fixture.invalid'),('20000000-0000-4000-8000-000000000002','Rep Two','rep2@fixture.invalid'),
('20000000-0000-4000-8000-000000000003','Other Owner','owner2@fixture.invalid'),('20000000-0000-4000-8000-000000000004','Inactive','inactive@fixture.invalid'),
('20000000-0000-4000-8000-000000000011','Admin One','adm1@fixture.invalid'),('20000000-0000-4000-8000-000000000012','Admin Two','adm2@fixture.invalid'),
('20000000-0000-4000-8000-000000000013','Admin Three','adm3@fixture.invalid'),('20000000-0000-4000-8000-000000000009','Outsider','out@fixture.invalid');
INSERT INTO public.memberships VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','sales_manager',true),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','consultant',false);
INSERT INTO public.user_roles VALUES('20000000-0000-4000-8000-000000000011','platform_admin'),('20000000-0000-4000-8000-000000000012','platform_admin'),('20000000-0000-4000-8000-000000000013','platform_admin');
\set s1 '10000000-0000-4000-8000-000000000001'
\set s2 '10000000-0000-4000-8000-000000000002'
\set rep1 '20000000-0000-4000-8000-000000000001'
\set rep2 '20000000-0000-4000-8000-000000000002'
\set owner2 '20000000-0000-4000-8000-000000000003'
\set inactive '20000000-0000-4000-8000-000000000004'
\set adm1 '20000000-0000-4000-8000-000000000011'
\set adm2 '20000000-0000-4000-8000-000000000012'
\set adm3 '20000000-0000-4000-8000-000000000013'
\set out '20000000-0000-4000-8000-000000000009'

-- Signed-out callers cannot run any ticket function or read any table.
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000001','Anon subject','other','Anonymous description','urgent',gen_random_uuid()); RAISE EXCEPTION 'anon created ticket'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM count(*) FROM public.support_tickets; RAISE EXCEPTION 'anon read tickets'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_queue(); RAISE EXCEPTION 'anon read queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- Rep One reports an urgent issue; a retry of the same request creates nothing new.
SELECT set_config('request.jwt.claim.sub', :'rep1', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT public.support_ticket_create(:'s1','  Cannot print stickers ','printing_qr','The label printer shows offline since this morning.','urgent','30000000-0000-4000-8000-000000000001')->>'id' AS t1 \gset
SELECT public.support_ticket_create(:'s1','Cannot print stickers','printing_qr','The label printer shows offline since this morning.','urgent','30000000-0000-4000-8000-000000000001')->>'id' AS t1b \gset
SELECT set_config('fx.t1', :'t1', true), set_config('fx.t1b', :'t1b', true);
DO $$ DECLARE t uuid := current_setting('fx.t1')::uuid; BEGIN
 IF current_setting('fx.t1') <> current_setting('fx.t1b') THEN RAISE EXCEPTION 'retry created a second ticket'; END IF;
 IF (SELECT count(*) FROM public.support_tickets) <> 1 THEN RAISE EXCEPTION 'reporter must see exactly own ticket'; END IF;
 IF (SELECT ticket_number FROM public.support_tickets) <> 1001 OR (SELECT subject FROM public.support_tickets) <> 'Cannot print stickers' THEN RAISE EXCEPTION 'number or trimmed subject wrong'; END IF;
 IF (SELECT count(*) FROM public.support_alerts) <> 0 THEN RAISE EXCEPTION 'reporter must not be alerted about own ticket'; END IF;
 -- Spoofing and direct writes
 BEGIN INSERT INTO public.support_tickets(dealership_id,reporter_id,subject,category,priority,description,request_id) VALUES('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','Spoofed subject','other','urgent','Spoofed description text',gen_random_uuid()); RAISE EXCEPTION 'direct ticket insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.support_ticket_messages(ticket_id,author_id,from_staff,body,request_id) VALUES(t,'20000000-0000-4000-8000-000000000011',true,'Fake staff reply',gen_random_uuid()); RAISE EXCEPTION 'direct message insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.support_alerts(user_id,ticket_id,dealership_id,audience,kind,priority,title) VALUES('20000000-0000-4000-8000-000000000002',t,'10000000-0000-4000-8000-000000000001','reporter','staff_reply','urgent','Fake alert'); RAISE EXCEPTION 'direct alert insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.support_tickets SET status='resolved'; RAISE EXCEPTION 'direct ticket update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.support_tickets; RAISE EXCEPTION 'direct ticket delete allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_notify((SELECT s FROM public.support_tickets s LIMIT 1),'staff','new_ticket','x','y',gen_random_uuid()); RAISE EXCEPTION 'internal fan-out callable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Wrong store, staff-only actions and invalid input
 BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000002','Other store issue','other','Trying to file under another store.','normal',gen_random_uuid()); RAISE EXCEPTION 'cross-store create allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_set_status(t,'resolved'); RAISE EXCEPTION 'reporter changed status'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_queue(); RAISE EXCEPTION 'reporter read staff queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000001','ab','other','A valid long description.','normal',gen_random_uuid()); RAISE EXCEPTION 'short subject allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000001','Valid subject','other','A valid long description.','critical',gen_random_uuid()); RAISE EXCEPTION 'unknown priority allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000001','Valid subject','other',repeat('a',4001),'normal',gen_random_uuid()); RAISE EXCEPTION 'oversized description allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET ROLE;

-- Fan-out: every platform administrator, nobody else.
DO $$ BEGIN
 IF (SELECT count(*) FROM public.support_alerts WHERE audience='staff' AND kind='new_ticket' AND priority='urgent') <> 3 THEN RAISE EXCEPTION 'new ticket must alert 3 admins once'; END IF;
 IF EXISTS (SELECT 1 FROM public.support_alerts a WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=a.user_id)) THEN RAISE EXCEPTION 'non-admin alerted'; END IF;
 IF (SELECT title FROM public.support_alerts LIMIT 1) <> 'Urgent ticket DIQ-1001' OR (SELECT body FROM public.support_alerts LIMIT 1) <> 'Fixture Store One' THEN RAISE EXCEPTION 'alert text wrong'; END IF;
END $$;

-- Same-store manager who is not the reporter: nothing.
SELECT set_config('request.jwt.claim.sub', :'rep2', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE t uuid := current_setting('fx.t1')::uuid; BEGIN
 IF (SELECT count(*) FROM public.support_tickets)+(SELECT count(*) FROM public.support_ticket_messages)+(SELECT count(*) FROM public.support_alerts) <> 0 THEN RAISE EXCEPTION 'teammate read another reporter ticket'; END IF;
 IF public.support_my_tickets('10000000-0000-4000-8000-000000000001') <> '[]'::jsonb THEN RAISE EXCEPTION 'teammate listed ticket'; END IF;
 BEGIN PERFORM public.support_ticket_thread(t); RAISE EXCEPTION 'teammate opened thread'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_reply(t,'Teammate reply',gen_random_uuid()); RAISE EXCEPTION 'teammate replied'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.support_alerts_mark_read(t) <> 0 THEN RAISE EXCEPTION 'teammate cleared someone else alerts'; END IF;
END $$;
RESET ROLE;

-- Other store, inactive member, and account with no store.
SELECT set_config('request.jwt.claim.sub', :'owner2', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE t uuid := current_setting('fx.t1')::uuid; BEGIN
 IF (SELECT count(*) FROM public.support_tickets)+(SELECT count(*) FROM public.support_ticket_messages)+(SELECT count(*) FROM public.support_alerts) <> 0 THEN RAISE EXCEPTION 'cross-store read'; END IF;
 BEGIN PERFORM public.support_my_tickets('10000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'cross-store list'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_thread(t); RAISE EXCEPTION 'cross-store thread'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_reply(t,'Cross store',gen_random_uuid()); RAISE EXCEPTION 'cross-store reply'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'inactive', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000001','Inactive member','other','Inactive member description.','normal',gen_random_uuid()); RAISE EXCEPTION 'inactive member created ticket'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'out', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000001','Outsider issue','other','Outsider description here.','normal',gen_random_uuid()); RAISE EXCEPTION 'outsider created ticket'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;

-- Platform administrator WITHOUT two-step: sees the alert badge row, no ticket content, no actions.
SELECT set_config('request.jwt.claim.sub', :'adm3', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE t uuid := current_setting('fx.t1')::uuid; BEGIN
 IF (SELECT count(*) FROM public.support_alerts WHERE read_at IS NULL) <> 1 THEN RAISE EXCEPTION 'admin must see exactly own unread alert'; END IF;
 IF (SELECT count(*) FROM public.support_tickets)+(SELECT count(*) FROM public.support_ticket_messages) <> 0 THEN RAISE EXCEPTION 'aal1 admin read ticket content'; END IF;
 BEGIN PERFORM public.support_ticket_queue(); RAISE EXCEPTION 'aal1 admin read queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_thread(t); RAISE EXCEPTION 'aal1 admin opened thread'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_reply(t,'aal1 reply',gen_random_uuid()); RAISE EXCEPTION 'aal1 admin replied'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_set_status(t,'resolved'); RAISE EXCEPTION 'aal1 admin changed status'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_create('10000000-0000-4000-8000-000000000001','Admin as dealer','other','Admin is not a store member.','normal',gen_random_uuid()); RAISE EXCEPTION 'non-member admin filed store ticket'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- Admin One with two-step works the ticket.
SELECT set_config('request.jwt.claim.sub', :'adm1', true), set_config('request.jwt.claims','{"aal":"aal2"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE t uuid := current_setting('fx.t1')::uuid; q jsonb; th jsonb; BEGIN
 q := public.support_ticket_queue('active', NULL, NULL);
 IF jsonb_array_length(q->'items') <> 1 OR (q->>'urgent_active')::int <> 1 OR (q->'items'->0->>'unread')::int <> 1 OR q->'items'->0->>'dealership_name' <> 'Fixture Store One' OR q->'items'->0->>'reporter_email' <> 'rep1@fixture.invalid' OR NOT (q->'items'->0->>'urgent_active')::boolean THEN RAISE EXCEPTION 'queue wrong: %', q; END IF;
 IF jsonb_array_length(public.support_ticket_queue('resolved', NULL, NULL)->'items') <> 0 OR jsonb_array_length(public.support_ticket_queue(NULL,'low',NULL)->'items') <> 0 OR jsonb_array_length(public.support_ticket_queue(NULL,NULL,'10000000-0000-4000-8000-000000000002')->'items') <> 0 THEN RAISE EXCEPTION 'queue filters wrong'; END IF;
 th := public.support_ticket_thread(t);
 IF th->>'viewer' <> 'staff' OR th->'ticket'->>'description' NOT LIKE 'The label printer%' THEN RAISE EXCEPTION 'staff thread wrong'; END IF;
 PERFORM public.support_ticket_reply(t,'We are looking into it.','30000000-0000-4000-8000-000000000002');
 PERFORM public.support_ticket_reply(t,'We are looking into it.','30000000-0000-4000-8000-000000000002');
 IF (SELECT count(*) FROM public.support_ticket_messages WHERE kind='reply') <> 1 THEN RAISE EXCEPTION 'reply retry duplicated'; END IF;
 IF (SELECT count(*) FROM public.support_alerts WHERE read_at IS NULL) <> 0 THEN RAISE EXCEPTION 'replying must clear own unread for the ticket'; END IF;
 IF (public.support_ticket_set_status(t,'in_progress')->>'changed')::boolean IS NOT TRUE OR (public.support_ticket_set_status(t,'in_progress')->>'changed')::boolean THEN RAISE EXCEPTION 'status change/no-op wrong'; END IF;
 PERFORM public.support_ticket_set_status(t,'resolved');
 IF (SELECT resolved_at FROM public.support_tickets) IS NULL THEN RAISE EXCEPTION 'resolved_at missing'; END IF;
 BEGIN PERFORM public.support_ticket_set_status(t,'closed'); RAISE EXCEPTION 'unknown status allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.support_ticket_messages WHERE author_id <> '20000000-0000-4000-8000-000000000011' OR NOT from_staff) <> 0 THEN RAISE EXCEPTION 'author or staff flag not taken from the session'; END IF;
 IF (SELECT count(*) FROM public.support_alerts WHERE audience='reporter') <> 3 OR EXISTS (SELECT 1 FROM public.support_alerts WHERE audience='reporter' AND user_id <> '20000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'reporter must get reply + 2 status alerts, only the reporter'; END IF;
END $$;

-- Reporter comes back later (offline catch-up), reads, then replies which reopens.
SELECT set_config('request.jwt.claim.sub', :'rep1', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE t uuid := current_setting('fx.t1')::uuid; th jsonb; BEGIN
 IF (SELECT count(*) FROM public.support_alerts WHERE read_at IS NULL) <> 3 THEN RAISE EXCEPTION 'reporter must have 3 unread waiting'; END IF;
 IF (public.support_my_tickets('10000000-0000-4000-8000-000000000001')->0->>'unread')::int <> 3 OR public.support_my_tickets('10000000-0000-4000-8000-000000000001')->0->>'status' <> 'resolved' THEN RAISE EXCEPTION 'my tickets wrong'; END IF;
 th := public.support_ticket_thread(t);
 IF th->>'viewer' <> 'reporter' OR th->'ticket'->>'reporter_email' IS NOT NULL OR jsonb_array_length(th->'messages') <> 3 OR th->'messages'->0->>'author' <> 'DealerIQ Support' THEN RAISE EXCEPTION 'reporter thread wrong: %', th; END IF;
 BEGIN UPDATE public.support_alerts SET read_at = NULL; RAISE EXCEPTION 'direct alert update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.support_alerts_mark_read(t) <> 3 THEN RAISE EXCEPTION 'mark read count wrong'; END IF;
 IF (SELECT count(*) FROM public.support_alerts WHERE read_at IS NULL) <> 0 THEN RAISE EXCEPTION 'mark read failed'; END IF;
 IF public.support_ticket_reply(t,'Still offline after restart.','30000000-0000-4000-8000-000000000003')->>'status' <> 'open' THEN RAISE EXCEPTION 'dealer reply must reopen a resolved ticket'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.support_alerts WHERE kind='reopened' AND audience='staff') <> 3 THEN RAISE EXCEPTION 'dealer reply must alert 3 admins'; END IF;
 -- Per-user read state: Admin One read the first alert, Admin Two did not.
 IF (SELECT count(*) FROM public.support_alerts WHERE user_id='20000000-0000-4000-8000-000000000011' AND read_at IS NULL) <> 1 THEN RAISE EXCEPTION 'admin one should have 1 unread'; END IF;
 IF (SELECT count(*) FROM public.support_alerts WHERE user_id='20000000-0000-4000-8000-000000000012' AND read_at IS NULL) <> 2 THEN RAISE EXCEPTION 'admin two should have 2 unread waiting'; END IF;
 IF (SELECT from_staff FROM public.support_ticket_messages WHERE body LIKE 'Still offline%') THEN RAISE EXCEPTION 'dealer reply flagged as staff'; END IF;
END $$;

-- Revoked administrator loses alerts; removed store member loses ticket and alerts.
DELETE FROM public.user_roles WHERE user_id = :'adm2';
SELECT set_config('request.jwt.claim.sub', :'adm2', true), set_config('request.jwt.claims','{"aal":"aal2"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.support_alerts)+(SELECT count(*) FROM public.support_tickets) <> 0 THEN RAISE EXCEPTION 'revoked admin still reads'; END IF;
 BEGIN PERFORM public.support_ticket_queue(); RAISE EXCEPTION 'revoked admin read queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE public.memberships SET active = false WHERE user_id = :'rep1';
SELECT set_config('request.jwt.claim.sub', :'rep1', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE t uuid := current_setting('fx.t1')::uuid; BEGIN
 IF (SELECT count(*) FROM public.support_alerts)+(SELECT count(*) FROM public.support_tickets)+(SELECT count(*) FROM public.support_ticket_messages) <> 0 THEN RAISE EXCEPTION 'removed member still reads'; END IF;
 BEGIN PERFORM public.support_ticket_reply(t,'After removal',gen_random_uuid()); RAISE EXCEPTION 'removed member replied'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.support_ticket_thread(t); RAISE EXCEPTION 'removed member opened thread'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND tablename='support_alerts') THEN RAISE EXCEPTION 'alerts not published for live updates'; END IF; END $$;
-- Table permissions themselves: read-only for signed-in users, nothing for signed-out visitors, no direct use of the number sequence or internal fan-out.
DO $$ DECLARE tbl text; priv text; BEGIN
 FOREACH tbl IN ARRAY ARRAY['support_tickets','support_ticket_messages','support_alerts'] LOOP
  IF NOT has_table_privilege('authenticated','public.'||tbl,'SELECT') THEN RAISE EXCEPTION 'signed-in read missing on %', tbl; END IF;
  FOREACH priv IN ARRAY ARRAY['INSERT','UPDATE','DELETE','TRUNCATE'] LOOP
   IF has_table_privilege('authenticated','public.'||tbl,priv) THEN RAISE EXCEPTION 'signed-in % allowed on %', priv, tbl; END IF;
  END LOOP;
  FOREACH priv IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE'] LOOP
   IF has_table_privilege('anon','public.'||tbl,priv) THEN RAISE EXCEPTION 'signed-out % allowed on %', priv, tbl; END IF;
  END LOOP;
 END LOOP;
 IF has_sequence_privilege('authenticated','public.support_ticket_number_seq','USAGE') OR has_sequence_privilege('anon','public.support_ticket_number_seq','USAGE') THEN RAISE EXCEPTION 'ticket number sequence reachable'; END IF;
 IF has_function_privilege('authenticated','public.support_notify(public.support_tickets,text,text,text,text,uuid)','EXECUTE') OR has_function_privilege('anon','public.support_ticket_create(uuid,text,text,text,text,uuid)','EXECUTE') OR has_function_privilege('anon','public.support_ticket_queue(text,text,uuid)','EXECUTE') THEN RAISE EXCEPTION 'function reachable by the wrong role'; END IF;
END $$;
SELECT 'SUPPORT TICKET AUTHORIZATION PASSED' AS result;
ROLLBACK;
