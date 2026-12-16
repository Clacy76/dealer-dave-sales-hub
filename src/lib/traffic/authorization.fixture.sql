-- Runs only against the disposable local PostgreSQL created by tests/sql/lot_traffic_local_test.sh. Fixture data only; rolled back at the end.
BEGIN;
INSERT INTO public.dealerships(id,name) VALUES('10000000-0000-4000-8000-000000000001','Fixture Store One'),('10000000-0000-4000-8000-000000000002','Fixture Store Two');
INSERT INTO public.memberships(dealership_id,user_id,role,active) VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','sales_manager',true),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner',true);
INSERT INTO public.user_roles VALUES('20000000-0000-4000-8000-000000000011','platform_admin');
INSERT INTO auth.users VALUES('50000000-0000-4000-8000-000000000001','Shopper@Fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000002','unconfirmed@fixture.invalid',NULL,false),('50000000-0000-4000-8000-000000000003','other@fixture.invalid',now(),false);
INSERT INTO public.vehicles(id,dealership_id,public_token,year,make,model,stock_number,vin) VALUES
('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa1',2025,'Fixture','Sedan','S1','VINFIXTURE0000001'),
('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa2',2024,'Fixture','Truck','S2','VINFIXTURE0000002'),
('60000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','bbbbbbbbbbbbbbb1',2023,'Other','Coupe','O1','VINFIXTURE0000003');
INSERT INTO public.signage_signs VALUES('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','cccccccccccccccccccccccccccccccc',true,NULL);
INSERT INTO public.business_cards VALUES('80000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','cardtoken1',true);
INSERT INTO public.customers(id,dealership_id,first_name,email,created_by) VALUES('30000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000002','Private Other Store','shopper@fixture.invalid','20000000-0000-4000-8000-000000000003');
\set chat1 'c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1'
\set chat2 'c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2'
INSERT INTO public.vehicle_chats(dealership_id,vehicle_id,secret_hash,transcript,turns) VALUES
('10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001',public.lot_guest_hash(:'chat1'),'[{"role":"dave","body":"Hi"},{"role":"customer","body":"Price?"},{"role":"dave","body":"Listed price shown"}]',1),
('10000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003',public.lot_guest_hash(:'chat2'),'[]',0);

-- A signed-out visitor opens a vehicle QR, reloads, then scans a second car and a lanyard.
SET LOCAL ROLE anon;
DO $$ DECLARE a jsonb; b jsonb; c jsonb; d jsonb; e jsonb; BEGIN
 IF public.lot_guest_open('vehicle_qr','zzzzzzzzzzzzzzzz',NULL,NULL,'en') IS NOT NULL THEN RAISE EXCEPTION 'unknown token opened a visit'; END IF;
 IF public.lot_guest_open('vehicle_qr','aaaaaaaaaaaaaaa1',NULL,NULL,'x') IS NULL THEN RAISE EXCEPTION 'open failed'; END IF;
 a := public.lot_guest_open('vehicle_qr','aaaaaaaaaaaaaaa1',NULL,NULL,'es');
 IF a->>'mode' <> 'progressive' OR (a->>'limit')::int <> 5 THEN RAISE EXCEPTION 'default must be progressive with 5 replies: %', a; END IF;
 IF a->>'session' !~ '^[a-f0-9]{64}$' OR a->>'device' !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'tokens not issued'; END IF;
 b := public.lot_guest_open('vehicle_qr','aaaaaaaaaaaaaaa1',a->>'session',a->>'device','es');
 IF (b->>'resumed')::boolean IS NOT TRUE OR b ? 'device' THEN RAISE EXCEPTION 'reload was not deduplicated: %', b; END IF;
 c := public.lot_guest_open('vehicle_qr','aaaaaaaaaaaaaaa2',a->>'session',a->>'device','es');
 IF (c->>'resumed')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'second vehicle should continue the visit'; END IF;
 -- Another store's link with this store's session and browser token starts an unrelated first visit.
 d := public.lot_guest_open('vehicle_qr','bbbbbbbbbbbbbbb1',a->>'session',a->>'device','en');
 IF (d->>'resumed')::boolean OR (d->>'visit')::int <> 1 OR d->>'device' IS NULL OR d->>'device' = a->>'device' THEN RAISE EXCEPTION 'visit or browser token crossed stores: %', d; END IF;
 e := public.lot_guest_open('lanyard_qr','cardtoken1',NULL,'none','en');
 IF e->>'device' IS NOT NULL THEN RAISE EXCEPTION 'declined browser token was issued anyway'; END IF;
 IF NOT public.lot_guest_track(a->>'session','gate_shown') OR NOT public.lot_guest_track(a->>'session','salesperson_request') OR NOT public.lot_guest_track(a->>'session','salesperson_request') THEN RAISE EXCEPTION 'track failed'; END IF;
 IF public.lot_guest_track(a->>'session','identified') THEN RAISE EXCEPTION 'guest forged an identified event'; END IF;
 IF NOT public.lot_guest_exchange(a->>'session','c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1',ARRAY['price','<script>']) THEN RAISE EXCEPTION 'exchange failed'; END IF;
 IF public.lot_guest_exchange(a->>'session','c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2',ARRAY['price']) THEN RAISE EXCEPTION 'other store chat counted on this visit'; END IF;
 IF public.lot_guest_ping(a->>'session', 999999999) THEN RAISE EXCEPTION 'instant ping should be ignored'; END IF;
 PERFORM set_config('fx.s1', a->>'session', false); PERFORM set_config('fx.dev', a->>'device', false); PERFORM set_config('fx.s2', d->>'session', false); PERFORM set_config('fx.lan', e->>'session', false);
 BEGIN PERFORM count(*) FROM public.lot_guest_sessions; RAISE EXCEPTION 'signed-out visitor read sessions'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM count(*) FROM public.lot_guest_events; RAISE EXCEPTION 'signed-out visitor read events'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.lot_traffic_summary('10000000-0000-4000-8000-000000000001', NULL, NULL); RAISE EXCEPTION 'signed-out visitor read summary'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.lot_guest_attach(a->>'session', NULL, 'Anon', NULL, false, 'none'); RAISE EXCEPTION 'signed-out visitor attached'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.lot_guest_settings_save('10000000-0000-4000-8000-000000000001','open','{"vehicle_qr":30,"showroom_qr":30,"lanyard_qr":30}'); RAISE EXCEPTION 'signed-out visitor changed settings'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ DECLARE s public.lot_guest_sessions; BEGIN
 SELECT * INTO s FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(current_setting('fx.s1'));
 IF s.vehicles_viewed <> 2 OR s.questions <> 1 OR s.language <> 'es' OR s.gate_shown_at IS NULL OR s.salesperson_requested_at IS NULL OR s.first_vehicle_id <> '60000000-0000-4000-8000-000000000001' OR s.last_vehicle_id <> '60000000-0000-4000-8000-000000000002' THEN RAISE EXCEPTION 'session totals wrong: %', row_to_json(s); END IF;
 IF (SELECT count(*) FROM public.lot_guest_events WHERE session_id = s.id AND kind = 'vehicle_view') <> 2 OR (SELECT count(*) FROM public.lot_guest_events WHERE session_id = s.id AND kind = 'open') <> 1 THEN RAISE EXCEPTION 'reload or revisit duplicated events'; END IF;
 IF (SELECT detail->'topics' FROM public.lot_guest_events WHERE session_id = s.id AND kind = 'exchange') <> '["price"]'::jsonb THEN RAISE EXCEPTION 'topics not filtered'; END IF;
 IF (SELECT count(*) FROM public.notifications WHERE dedupe_key = 'lot_guest_sp:' || s.id) <> 1 OR EXISTS (SELECT 1 FROM public.notifications WHERE user_id = '20000000-0000-4000-8000-000000000003') THEN RAISE EXCEPTION 'salesperson alert wrong or crossed stores'; END IF;
 IF (SELECT salesperson_id FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(current_setting('fx.lan'))) <> '20000000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'lanyard salesperson not attributed'; END IF;
 IF EXISTS (SELECT 1 FROM public.lot_guest_sessions WHERE secret_hash ~ current_setting('fx.s1')) THEN RAISE EXCEPTION 'session secret stored in the clear'; END IF;
 -- Engaged time cannot outrun the clock.
 UPDATE public.lot_guest_sessions SET last_seen_at = now() - interval '10 seconds' WHERE id = s.id;
 IF NOT public.lot_guest_ping(current_setting('fx.s1'), 999999999) THEN RAISE EXCEPTION 'ping refused'; END IF;
 IF (SELECT engaged_ms FROM public.lot_guest_sessions WHERE id = s.id) NOT BETWEEN 9000 AND 12000 THEN RAISE EXCEPTION 'engaged time not capped to the clock'; END IF;
 -- A later visit with the same browser token is recognised as returning, only at the same store.
 UPDATE public.lot_guest_sessions SET last_seen_at = now() - interval '2 hours', started_at = now() - interval '2 hours' WHERE id = s.id;
END $$;
SET LOCAL ROLE anon;
DO $$ DECLARE r jsonb; BEGIN
 r := public.lot_guest_open('vehicle_qr','aaaaaaaaaaaaaaa1',current_setting('fx.s1'),current_setting('fx.dev'),'en');
 IF (r->>'resumed')::boolean OR (r->>'visit')::int <> 2 OR r->>'device' IS NOT NULL THEN RAISE EXCEPTION 'returning browser not recognised: %', r; END IF;
 PERFORM set_config('fx.s3', r->>'session', false);
END $$;
RESET ROLE;

-- Salespeople, other stores and administrators without two-step see nothing; the store's manager sees only their store.
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.lot_guest_sessions) + (SELECT count(*) FROM public.lot_guest_events) + (SELECT count(*) FROM public.lot_guest_settings) <> 0 THEN RAISE EXCEPTION 'salesperson reads lot traffic'; END IF;
 BEGIN PERFORM public.lot_traffic_summary('10000000-0000-4000-8000-000000000001', NULL, NULL); RAISE EXCEPTION 'salesperson read summary'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.lot_guest_settings_save('10000000-0000-4000-8000-000000000001','open','{"vehicle_qr":9,"showroom_qr":9,"lanyard_qr":9}'); RAISE EXCEPTION 'salesperson changed settings'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.lot_guest_sessions(dealership_id, secret_hash, source) VALUES ('10000000-0000-4000-8000-000000000001','x','vehicle_qr'); RAISE EXCEPTION 'direct insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.lot_guest_sessions WHERE dealership_id = '10000000-0000-4000-8000-000000000001') <> 0 OR (SELECT count(*) FROM public.lot_guest_sessions) <> 1 THEN RAISE EXCEPTION 'other store owner sees wrong sessions'; END IF;
 BEGIN PERFORM public.lot_traffic_summary('10000000-0000-4000-8000-000000000001', NULL, NULL); RAISE EXCEPTION 'other store owner read summary'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000011', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.lot_guest_sessions) <> 0 THEN RAISE EXCEPTION 'administrator without two-step reads lot traffic'; END IF; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE j jsonb; BEGIN
 IF (SELECT count(*) FROM public.lot_guest_sessions) <> 4 OR EXISTS (SELECT 1 FROM public.lot_guest_sessions WHERE dealership_id <> '10000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'manager session scope wrong'; END IF;
 j := public.lot_traffic_summary('10000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '1 minute');
 IF (j->>'sessions')::int <> 4 OR (j->>'returning')::int <> 1 OR (j->>'asked')::int <> 1 OR (j->>'gate')::int <> 1 OR (j->>'identified')::int <> 0 OR (j->'by_source'->>'lanyard_qr')::int <> 1 OR j->'top_vehicles'->0->>'stock' <> 'S1' THEN RAISE EXCEPTION 'summary wrong: %', j; END IF;
 BEGIN PERFORM public.lot_guest_settings_save('10000000-0000-4000-8000-000000000001','open','{"vehicle_qr":0,"showroom_qr":5,"lanyard_qr":5}'); RAISE EXCEPTION 'zero limit accepted'; EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM public.lot_guest_settings_save('10000000-0000-4000-8000-000000000001','strict','{"vehicle_qr":3,"showroom_qr":8,"lanyard_qr":5}');
 BEGIN PERFORM public.lot_guest_settings_save('10000000-0000-4000-8000-000000000002','open','{"vehicle_qr":3,"showroom_qr":8,"lanyard_qr":5}'); RAISE EXCEPTION 'manager changed another store'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ DECLARE p jsonb; BEGIN
 p := public.lot_guest_policy('vehicle_qr','aaaaaaaaaaaaaaa1');
 IF p->>'mode' <> 'strict' OR (p->>'limit')::int <> 3 THEN RAISE EXCEPTION 'saved settings not applied: %', p; END IF;
 IF public.lot_guest_policy('vehicle_qr','bbbbbbbbbbbbbbb1')->>'mode' <> 'progressive' THEN RAISE EXCEPTION 'settings leaked across stores'; END IF;
END $$;
RESET ROLE;

-- Saving the conversation: confirmed email only, once, without touching or revealing another store's record.
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.lot_guest_attach(current_setting('fx.s3'), NULL, 'Una', NULL, false, 'none'); RAISE EXCEPTION 'unconfirmed email attached'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 BEGIN PERFORM public.lot_guest_attach(current_setting('fx.s3'), NULL, ' ', NULL, false, 'none'); RAISE EXCEPTION 'blank name accepted'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.lot_guest_attach(current_setting('fx.s3'), NULL, 'Sam', '12', false, 'none'); RAISE EXCEPTION 'bad phone accepted'; EXCEPTION WHEN raise_exception THEN NULL; END;
 r := public.lot_guest_attach(current_setting('fx.s3'), 'c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1', 'Sam', NULL, true, 'test_drive');
 IF r <> '{"saved": true}'::jsonb THEN RAISE EXCEPTION 'attach revealed more than saved: %', r; END IF;
 r := public.lot_guest_attach(current_setting('fx.s3'), 'c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1', 'Sam', NULL, true, 'test_drive');
 IF (SELECT count(*) FROM public.lot_guest_sessions) <> 0 OR (SELECT count(*) FROM public.customers) <> 0 THEN RAISE EXCEPTION 'shopper can read dealership records'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000003', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.lot_guest_attach(current_setting('fx.s3'), NULL, 'Mallory', NULL, false, 'none'); RAISE EXCEPTION 'second account took over a saved visit'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
DO $$ DECLARE cust uuid; conv uuid; BEGIN
 IF (SELECT count(*) FROM public.customers WHERE dealership_id = '10000000-0000-4000-8000-000000000001' AND email = 'shopper@fixture.invalid') <> 1 THEN RAISE EXCEPTION 'lead duplicated or missing'; END IF;
 SELECT id INTO cust FROM public.customers WHERE dealership_id = '10000000-0000-4000-8000-000000000001' AND email = 'shopper@fixture.invalid';
 IF cust = '30000000-0000-4000-8000-000000000009' OR (SELECT first_name FROM public.customers WHERE id = '30000000-0000-4000-8000-000000000009') <> 'Private Other Store' THEN RAISE EXCEPTION 'other store record reused or changed'; END IF;
 IF (SELECT count(*) FROM public.conversations WHERE customer_id = cust) <> 1 THEN RAISE EXCEPTION 'conversation duplicated'; END IF;
 SELECT id INTO conv FROM public.conversations WHERE customer_id = cust;
 IF (SELECT count(*) FROM public.conversation_messages WHERE conversation_id = conv AND kind IN ('customer','dave')) <> 3 OR (SELECT count(*) FROM public.conversation_messages WHERE conversation_id = conv AND kind = 'note') <> 1 THEN RAISE EXCEPTION 'transcript not attached exactly once'; END IF;
 IF (SELECT count(*) FROM public.lot_guest_sessions WHERE customer_id = cust) <> 2 THEN RAISE EXCEPTION 'earlier visit from the same browser not joined'; END IF;
 IF (SELECT count(*) FROM public.followup_consents WHERE customer_id = cust) <> 1 THEN RAISE EXCEPTION 'marketing choice not recorded once'; END IF;
 IF (SELECT consumer_user_id FROM public.vehicle_chats WHERE customer_id = cust) <> '50000000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'chat not linked to the verified account'; END IF;
END $$;
-- Opt out erases an unidentified visit and never an identified one.
SET LOCAL ROLE anon;
DO $$ BEGIN IF NOT public.lot_guest_opt_out(current_setting('fx.lan')) OR NOT public.lot_guest_opt_out(current_setting('fx.s3')) THEN RAISE EXCEPTION 'opt out failed'; END IF; END $$;
RESET ROLE;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(current_setting('fx.lan'))) THEN RAISE EXCEPTION 'opted-out visit kept'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.lot_guest_sessions WHERE secret_hash = public.lot_guest_hash(current_setting('fx.s3')) AND device_hash IS NULL) THEN RAISE EXCEPTION 'identified visit erased or browser token kept'; END IF;
END $$;
DO $$ DECLARE tbl text; priv text; BEGIN
 FOREACH tbl IN ARRAY ARRAY['lot_guest_sessions','lot_guest_events','lot_guest_settings'] LOOP
  FOREACH priv IN ARRAY ARRAY['INSERT','UPDATE','DELETE','TRUNCATE'] LOOP IF has_table_privilege('authenticated','public.'||tbl,priv) THEN RAISE EXCEPTION 'signed-in % allowed on %', priv, tbl; END IF; END LOOP;
  FOREACH priv IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE'] LOOP IF has_table_privilege('anon','public.'||tbl,priv) THEN RAISE EXCEPTION 'signed-out % allowed on %', priv, tbl; END IF; END LOOP;
 END LOOP;
 IF has_function_privilege('anon','public.lot_guest_resolve(text,text)','EXECUTE') OR has_function_privilege('anon','public.lot_guest_secret()','EXECUTE') OR has_function_privilege('anon','public.lot_guest_attach(text,text,text,text,boolean,text)','EXECUTE') THEN RAISE EXCEPTION 'internal function reachable'; END IF;
END $$;
SELECT 'LOT TRAFFIC AUTHORIZATION PASSED' AS result;
ROLLBACK;
