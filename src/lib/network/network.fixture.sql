-- Runs only against the disposable local PostgreSQL created by tests/sql/network_local_test.sh. Synthetic data only; rolled back at the end.
BEGIN;
INSERT INTO public.dealerships(id,name) VALUES('10000000-0000-4000-8000-000000000001','Fixture Store One'),('10000000-0000-4000-8000-000000000002','Fixture Store Two'),('10000000-0000-4000-8000-000000000003','Fixture Store Three');
INSERT INTO public.memberships(dealership_id,user_id,role,active) VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','owner',true),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner',true),
('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000004','owner',true);
INSERT INTO public.user_roles VALUES('20000000-0000-4000-8000-000000000011','platform_admin');
INSERT INTO auth.users VALUES
('50000000-0000-4000-8000-000000000001','shopper@fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000002','unconfirmed@fixture.invalid',NULL,false),
('50000000-0000-4000-8000-000000000003','other@fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000005','hr@fixture.invalid',now(),false),
('20000000-0000-4000-8000-000000000001','rep@fixture.invalid',now(),false),('20000000-0000-4000-8000-000000000002','owner1@fixture.invalid',now(),false),
('20000000-0000-4000-8000-000000000003','owner2@fixture.invalid',now(),false),('20000000-0000-4000-8000-000000000004','owner3@fixture.invalid',now(),false),('20000000-0000-4000-8000-000000000011','admin@fixture.invalid',now(),false);
INSERT INTO public.profiles(id,full_name) VALUES('50000000-0000-4000-8000-000000000001','Synthetic Shopper');
INSERT INTO public.vehicles(id,dealership_id,public_token,year,make,model,stock_number,vin) VALUES
('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa1',2025,'Fixture','Sedan','S1','VINFIXTURE0000001'),
('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa2',2024,'Fixture','Truck','S2','VINFIXTURE0000002'),
('60000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','bbbbbbbbbbbbbbb1',2023,'Other','Coupe','O1','VINFIXTURE0000003'),
('60000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000003','ccccccccccccccc1',2022,'Third','Wagon','T1','VINFIXTURE0000004');
INSERT INTO public.network_listing_map VALUES ('mkt-listing-0001','60000000-0000-4000-8000-000000000001'),('mkt-listing-0003','60000000-0000-4000-8000-000000000004');
CREATE FUNCTION pg_temp.as_user(_u text, _aal text DEFAULT 'aal1') RETURNS void LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', _u, true), set_config('request.jwt.claims', json_build_object('aal', _aal)::text, true) $$;

-- Signed out: only the two public lookups answer, and they answer nothing yet (no approved organization, no participating store).
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM 1 FROM public.network_orgs; RAISE EXCEPTION 'anon read orgs'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM public.network_offers; RAISE EXCEPTION 'anon read offers'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_my_requests(); RAISE EXCEPTION 'anon requests'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_inbox('10000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'anon inbox'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_vehicle_ok('60000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'anon internal helper'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.network_vehicle_ref('aaaaaaaaaaaaaaa1', NULL) IS NOT NULL OR public.network_vehicle_ref(NULL, 'mkt-listing-0001') IS NOT NULL THEN RAISE EXCEPTION 'vehicle shown before the store consented'; END IF;
 IF public.network_code_info('00000000000000000000') IS NOT NULL THEN RAISE EXCEPTION 'unknown code answered'; END IF;
END $$;
RESET ROLE;

-- Organization enrollment: verified account only, employer size required, always pending, no self-approval.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000002'); SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.network_org_enroll('employer','Unverified Co','A Person','HR','20+',NULL,true,'v1'); RAISE EXCEPTION 'unverified enrolled'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000005'); SET LOCAL ROLE authenticated;
DO $$ DECLARE a uuid; b uuid; m jsonb; BEGIN
 BEGIN PERFORM public.network_org_enroll('employer','Small Co','A Person','HR',NULL,NULL,true,'v1'); RAISE EXCEPTION 'employer without 10+ attestation'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_org_enroll('employer','No Attest Co','A Person','HR','20+',NULL,false,'v1'); RAISE EXCEPTION 'enrolled without authorization'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_org_enroll('lender','Bad Link CU','A Person','Lending',NULL,'http://insecure.example',true,'v1'); RAISE EXCEPTION 'non-https apply link'; EXCEPTION WHEN check_violation THEN NULL; END;
 a := public.network_org_enroll('employer','Synthetic Employer','A Person','HR','20+','https://ignored.example',true,'v1');
 b := public.network_org_enroll('employer','Synthetic Employer','A Person','HR','20+',NULL,true,'v1');
 IF a <> b THEN RAISE EXCEPTION 'repeat enrollment made a second organization'; END IF;
 PERFORM public.network_org_enroll('lender','Synthetic Credit Union','A Person','Lending',NULL,'https://apply.synthetic-cu.example/auto',true,'v1');
 m := public.network_org_mine();
 IF jsonb_array_length(m) <> 2 OR m::text LIKE '%approved%' OR m->0->>'code' IS NOT NULL THEN RAISE EXCEPTION 'enrollment not pending: %', m; END IF;
 BEGIN PERFORM public.network_org_review(a, 'approve'); RAISE EXCEPTION 'contact approved their own organization'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_org_queue(); RAISE EXCEPTION 'contact read the queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fx.org', a::text, false);
END $$;
RESET ROLE;
-- Platform administrator: two-step verification required; approval issues the link code.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000011'); SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.network_org_review(current_setting('fx.org')::uuid, 'approve'); RAISE EXCEPTION 'admin without two-step approved'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000011','aal2'); SET LOCAL ROLE authenticated;
DO $$ DECLARE q jsonb; BEGIN
 q := public.network_org_queue();
 IF jsonb_array_length(q) <> 2 OR q->0->>'contact_email' <> 'hr@fixture.invalid' THEN RAISE EXCEPTION 'queue wrong: %', q; END IF;
 IF public.network_org_review(current_setting('fx.org')::uuid, 'approve') <> 'approved' THEN RAISE EXCEPTION 'approve failed'; END IF;
 PERFORM public.network_org_review((SELECT (e->>'id')::uuid FROM jsonb_array_elements(q) e WHERE e->>'kind' = 'lender'), 'approve');
END $$;
RESET ROLE;
SELECT set_config('fx.code', (SELECT code FROM public.network_orgs WHERE id = current_setting('fx.org')::uuid), false);
SELECT set_config('fx.lcode', (SELECT code FROM public.network_orgs WHERE kind = 'lender'), false);
SET LOCAL ROLE anon;
DO $$ DECLARE i jsonb; BEGIN
 i := public.network_code_info(current_setting('fx.code'));
 IF i->>'name' <> 'Synthetic Employer' OR i->>'apply_url' IS NOT NULL OR i::text LIKE '%fixture.invalid%' THEN RAISE EXCEPTION 'code info wrong: %', i; END IF;
 IF public.network_code_info(current_setting('fx.lcode'))->>'apply_url' <> 'https://apply.synthetic-cu.example/auto' THEN RAISE EXCEPTION 'lender link missing'; END IF;
END $$;
RESET ROLE;

-- Dealer participation: managers only, explicit consent, the cap is not theirs, no access to another store.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000001'); SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.network_dealer_save('10000000-0000-4000-8000-000000000001','{"participate":true,"consent":true}'); RAISE EXCEPTION 'salesperson changed participation'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_inbox('10000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'salesperson read the inbox'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000002'); SET LOCAL ROLE authenticated;
DO $$ DECLARE g jsonb; BEGIN
 BEGIN PERFORM public.network_dealer_save('10000000-0000-4000-8000-000000000001','{"participate":true}'); RAISE EXCEPTION 'joined without display consent'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_dealer_save('10000000-0000-4000-8000-000000000002','{"participate":true,"consent":true}'); RAISE EXCEPTION 'manager changed another store'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.network_dealer_save('10000000-0000-4000-8000-000000000001','{"participate":true,"consent":true,"accepts_requests":true,"outside_financing":"yes","methods":["cash","credit_union"],"cu_friendly":true}') <> 'active' THEN RAISE EXCEPTION 'join failed'; END IF;
 BEGIN PERFORM public.network_dealer_cap('10000000-0000-4000-8000-000000000001', 500); RAISE EXCEPTION 'manager raised their own cap'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 g := public.network_dealer_get('10000000-0000-4000-8000-000000000001');
 IF (g->>'cap')::int <> 10 OR (g->>'used')::int <> 0 OR (g->>'listed')::int <> 2 OR g->>'plan' <> 'free' THEN RAISE EXCEPTION 'dealer view wrong: %', g; END IF;
END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
SELECT public.network_dealer_save('10000000-0000-4000-8000-000000000002','{"participate":true,"consent":true,"accepts_requests":true,"alt_financing":true}');
RESET ROLE;
-- Store Three joins for display only (no requests).
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000004'); SET LOCAL ROLE authenticated;
SELECT public.network_dealer_save('10000000-0000-4000-8000-000000000003','{"participate":true,"consent":true,"accepts_requests":false}');
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ DECLARE r jsonb; BEGIN
 r := public.network_vehicle_ref(NULL, 'mkt-listing-0001');
 IF r->>'token' <> 'aaaaaaaaaaaaaaa1' OR r->>'dealer' <> 'Fixture Store One' THEN RAISE EXCEPTION 'mapped listing not resolved: %', r; END IF;
 IF public.network_vehicle_ref(NULL, 'mkt-listing-9999') IS NOT NULL OR public.network_vehicle_ref('zzzzzzzzzzzzzzzz', NULL) IS NOT NULL THEN RAISE EXCEPTION 'unmapped listing resolved'; END IF;
END $$;
RESET ROLE;
UPDATE public.vehicles SET status = 'sold' WHERE id = '60000000-0000-4000-8000-000000000002';
SET LOCAL ROLE anon;
DO $$ BEGIN IF public.network_vehicle_ref('aaaaaaaaaaaaaaa2', NULL) IS NOT NULL THEN RAISE EXCEPTION 'sold car resolved'; END IF; END $$;
RESET ROLE;
UPDATE public.vehicles SET status = 'available' WHERE id = '60000000-0000-4000-8000-000000000002';

-- Shopper: attribution, saving a car creates nothing for the store, request needs confirmation, goes only to owning stores, repeats do not duplicate.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000001'); SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; b jsonb; m jsonb; prefs jsonb := '{"financing":"credit_union","timing":"this_month","term":60,"down":2000,"budget_payment":450,"trade":{"year":2018,"make":"Fixture","model":"Hatch","payoff":4000,"email":"leak@fixture.invalid"},"alt_ok":true,"email":"leak@fixture.invalid","phone":"555-0100","credit_score":700}'; BEGIN
 IF NOT public.network_attribute(current_setting('fx.code')) OR public.network_attribute('00000000000000000000') THEN RAISE EXCEPTION 'attribution wrong'; END IF;
 PERFORM public.network_attribute(current_setting('fx.lcode'));
 PERFORM public.garage_save('aaaaaaaaaaaaaaa1'); PERFORM public.garage_save('aaaaaaaaaaaaaaa2'); PERFORM public.garage_save('bbbbbbbbbbbbbbb1'); PERFORM public.garage_save('ccccccccccccccc1');
 BEGIN PERFORM public.network_request_send('idem-0001', ARRAY['aaaaaaaaaaaaaaa1'], prefs, false); RAISE EXCEPTION 'sent without confirmation'; EXCEPTION WHEN raise_exception THEN NULL; END;
 a := public.network_request_send('idem-0001', ARRAY['aaaaaaaaaaaaaaa1','aaaaaaaaaaaaaaa2','bbbbbbbbbbbbbbb1','ccccccccccccccc1','zzzzzzzzzzzzzzzz'], prefs, true);
 IF (SELECT count(*) FROM jsonb_array_elements(a->'results') e WHERE (e->>'sent')::boolean) <> 3 THEN RAISE EXCEPTION 'expected three cars sent: %', a; END IF;
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(a->'results') e WHERE e->>'token' = 'ccccccccccccccc1' AND e->>'reason' = 'no_requests')
    OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(a->'results') e WHERE e->>'token' = 'zzzzzzzzzzzzzzzz' AND e->>'reason' = 'not_saved') THEN RAISE EXCEPTION 'refusal reasons wrong: %', a; END IF;
 b := public.network_request_send('idem-0001', ARRAY['aaaaaaaaaaaaaaa1'], prefs, true);
 IF b->>'request' <> a->>'request' OR NOT (b->>'repeat')::boolean THEN RAISE EXCEPTION 'repeat made a new request'; END IF;
 m := public.network_my_requests();
 IF jsonb_array_length(m) <> 1 OR jsonb_array_length(m->0->'rows') <> 3 THEN RAISE EXCEPTION 'own requests wrong: %', m; END IF;
 IF jsonb_array_length(public.network_alt_dealers()) <> 1 THEN RAISE EXCEPTION 'alternative financing list wrong'; END IF;
 BEGIN PERFORM 1 FROM public.network_requests; RAISE EXCEPTION 'direct table read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fx.req', a->>'request', false);
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.network_requests) <> 1 OR (SELECT count(*) FROM public.network_request_dealers) <> 3 THEN RAISE EXCEPTION 'duplicate rows stored'; END IF;
 IF (SELECT count(*) FROM public.network_attributions) <> 1 THEN RAISE EXCEPTION 'second link replaced the first attribution'; END IF;
 IF EXISTS (SELECT 1 FROM public.network_requests q WHERE q::text ~* 'leak@|555-0100|700|shopper@') THEN RAISE EXCEPTION 'contact or credit data stored on the request'; END IF;
 IF (SELECT count(*) FROM public.customers) <> 0 OR (SELECT count(*) FROM public.conversations) <> 0 THEN RAISE EXCEPTION 'a lead was created'; END IF;
 IF (SELECT count(*) FROM public.notifications WHERE dealership_id = '10000000-0000-4000-8000-000000000001') <> 2 OR EXISTS (SELECT 1 FROM public.notifications WHERE user_id = '20000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'manager alerts wrong'; END IF;
 IF (SELECT count(*) FROM public.network_outbox WHERE status = 'held') <> 3 THEN RAISE EXCEPTION 'outbox wrong'; END IF;
END $$;

-- Managers: each store sees only its own rows and no shopper identity; answers are itemized and totals are computed here.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ DECLARE i jsonb; rd uuid; o uuid; BEGIN
 i := public.network_inbox('10000000-0000-4000-8000-000000000002');
 IF jsonb_array_length(i) <> 1 OR i::text ~* 'shopper@|Synthetic Shopper|Synthetic Employer|Fixture Sedan' OR i->0->>'contact' IS NOT NULL THEN RAISE EXCEPTION 'store two inbox leaks: %', i; END IF;
 IF i->0->'trade'->>'make' <> 'Fixture' OR i->0->'trade' ? 'email' THEN RAISE EXCEPTION 'trade summary wrong: %', i; END IF;
 rd := (i->0->>'id')::uuid;
 BEGIN PERFORM public.network_respond(rd, 'offer', jsonb_build_object('price',21000,'fees',500,'tax',1300,'funding','dealer','expires_on',current_date + 5)); RAISE EXCEPTION 'dealer financing without APR and term'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN PERFORM public.network_respond(rd, 'offer', jsonb_build_object('price',21000,'funding','cash','expires_on',current_date + 5)); RAISE EXCEPTION 'offer without fees and taxes'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_respond(rd, 'offer', jsonb_build_object('price',21000,'fees',500,'tax',1300,'funding','cash','expires_on',current_date + 60)); RAISE EXCEPTION 'expiry beyond 30 days'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_respond(rd, 'counter', jsonb_build_object('stock','S1','price',21000,'fees',500,'tax',1300,'funding','cash','expires_on',current_date + 5)); RAISE EXCEPTION 'countered with another store''s car'; EXCEPTION WHEN raise_exception THEN NULL; END;
 o := public.network_respond(rd, 'offer', jsonb_build_object('price',21000,'fees',500,'tax',1300,'otd',1,'funding','credit_union','down',2000,'expires_on',current_date + 5,'conditions','Subject to vehicle availability.'));
 PERFORM set_config('fx.offer2', o::text, false);
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT otd FROM public.network_offers WHERE id = current_setting('fx.offer2')::uuid) <> 22800 THEN RAISE EXCEPTION 'out-the-door total taken from the caller'; END IF; END $$;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.network_respond((SELECT id FROM public.network_request_dealers LIMIT 1), 'pass', '{}'); RAISE EXCEPTION 'direct table read by a manager'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('fx.rd1', (SELECT id::text FROM public.network_request_dealers WHERE vehicle_token = 'aaaaaaaaaaaaaaa1'), false);
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.network_respond(current_setting('fx.rd1')::uuid, 'pass', '{}'); RAISE EXCEPTION 'store two answered store one''s request'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000002'); SET LOCAL ROLE authenticated;
DO $$ DECLARE i jsonb; o1 uuid; o2 uuid; BEGIN
 i := public.network_inbox('10000000-0000-4000-8000-000000000001');
 IF jsonb_array_length(i) <> 2 OR i::text LIKE '%Other Coupe%' OR i::text LIKE '%21000%' THEN RAISE EXCEPTION 'store one sees another store''s row or bid: %', i; END IF;
 IF (public.network_dealer_get('10000000-0000-4000-8000-000000000001')->>'used')::int <> 1 THEN RAISE EXCEPTION 'one request with two cars must count once'; END IF;
 o1 := public.network_respond(current_setting('fx.rd1')::uuid, 'offer', jsonb_build_object('price',24000,'fees',600,'tax',1500,'funding','dealer','apr',6.9,'term',60,'down',2000,'expires_on',current_date + 3));
 o2 := public.network_respond(current_setting('fx.rd1')::uuid, 'counter', jsonb_build_object('stock','S2','price',23000,'fees',600,'tax',1450,'funding','dealer','apr',6.9,'term',60,'down',2000,'protection','Service plan','protection_price',900,'expires_on',current_date + 3));
 PERFORM set_config('fx.old', o1::text, false); PERFORM set_config('fx.new', o2::text, false);
END $$;
RESET ROLE;

-- Another shopper cannot see or choose; the owner must agree to share, cannot pick a replaced offer, and picks exactly one.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF jsonb_array_length(public.network_my_requests()) <> 0 THEN RAISE EXCEPTION 'another shopper sees requests'; END IF;
 BEGIN PERFORM public.network_select(current_setting('fx.new')::uuid, true); RAISE EXCEPTION 'another shopper selected'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.network_withdraw(current_setting('fx.req')::uuid) THEN RAISE EXCEPTION 'another shopper withdrew'; END IF;
END $$;
RESET ROLE;
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000001'); SET LOCAL ROLE authenticated;
DO $$ DECLARE m jsonb; BEGIN
 m := public.network_my_requests();
 IF (SELECT count(*) FROM jsonb_array_elements(m->0->'rows') r WHERE r->'offer'->>'id' IS NOT NULL) <> 2 OR m::text NOT LIKE '%25950%' THEN RAISE EXCEPTION 'offers not visible to their shopper: %', m; END IF;
 BEGIN PERFORM public.network_select(current_setting('fx.new')::uuid, false); RAISE EXCEPTION 'selected without agreeing to share'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_select(current_setting('fx.old')::uuid, true); RAISE EXCEPTION 'selected a replaced offer'; EXCEPTION WHEN raise_exception THEN NULL; END;
 IF NOT public.network_select(current_setting('fx.new')::uuid, true) OR NOT public.network_select(current_setting('fx.new')::uuid, true) THEN RAISE EXCEPTION 'select failed'; END IF;
 BEGIN PERFORM public.network_select(current_setting('fx.offer2')::uuid, true); RAISE EXCEPTION 'second selection allowed'; EXCEPTION WHEN raise_exception THEN NULL; END;
END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000002'); SET LOCAL ROLE authenticated;
DO $$ DECLARE i jsonb := public.network_inbox('10000000-0000-4000-8000-000000000001'); BEGIN
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(i) e WHERE e->>'status' = 'selected' AND e->'contact'->>'email' = 'shopper@fixture.invalid' AND e->'contact'->>'name' = 'Synthetic Shopper')
    OR (SELECT count(*) FROM jsonb_array_elements(i) e WHERE e->>'contact' IS NOT NULL) <> 1 THEN RAISE EXCEPTION 'chosen store contact wrong: %', i; END IF;
END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ DECLARE i jsonb := public.network_inbox('10000000-0000-4000-8000-000000000002'); BEGIN
 IF i->0->>'status' <> 'closed' OR i::text ~* 'shopper@|Synthetic Shopper|Fixture Store One' THEN RAISE EXCEPTION 'store not chosen learned who won or who the shopper is: %', i; END IF;
 BEGIN PERFORM public.network_respond((i->0->>'id')::uuid, 'offer', jsonb_build_object('price',1,'fees',0,'tax',0,'funding','cash','expires_on',current_date)); RAISE EXCEPTION 'answered a closed request'; EXCEPTION WHEN raise_exception THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM public.customers) <> 0 OR (SELECT count(*) FROM public.appointments) <> 0 THEN RAISE EXCEPTION 'selection created a lead or appointment'; END IF; END $$;

-- Monthly cap: a full store receives nothing new; earlier requests stay answerable; withdrawal hides inventory at once.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000011','aal2'); SET LOCAL ROLE authenticated;
SELECT public.network_dealer_cap('10000000-0000-4000-8000-000000000001', 1);
RESET ROLE;
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; BEGIN
 PERFORM public.garage_save('aaaaaaaaaaaaaaa1'); PERFORM public.garage_save('bbbbbbbbbbbbbbb1');
 a := public.network_request_send('idem-0002', ARRAY['aaaaaaaaaaaaaaa1'], '{"financing":"cash","timing":"later"}', true);
 IF a->>'request' IS NOT NULL OR a->'results'->0->>'reason' <> 'dealer_full' THEN RAISE EXCEPTION 'cap not enforced: %', a; END IF;
 a := public.network_request_send('idem-0003', ARRAY['bbbbbbbbbbbbbbb1'], '{"financing":"cash","timing":"later","term":60}', true);
 IF a->>'request' IS NULL THEN RAISE EXCEPTION 'open store refused: %', a; END IF;
 PERFORM set_config('fx.req3', a->>'request', false);
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT term FROM public.network_requests WHERE id = current_setting('fx.req3')::uuid) IS NOT NULL THEN RAISE EXCEPTION 'cash request kept a loan term'; END IF; END $$;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ DECLARE rd uuid; BEGIN
 IF public.network_dealer_save('10000000-0000-4000-8000-000000000002','{"participate":false}') <> 'withdrawn' THEN RAISE EXCEPTION 'withdraw failed'; END IF;
 rd := (SELECT (e->>'id')::uuid FROM jsonb_array_elements(public.network_inbox('10000000-0000-4000-8000-000000000002')) e WHERE e->>'status' = 'sent');
 PERFORM public.network_respond(rd, 'pass', '{}');
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN IF public.network_vehicle_ref('bbbbbbbbbbbbbbb1', NULL) IS NOT NULL THEN RAISE EXCEPTION 'withdrawn store still shown'; END IF; END $$;
RESET ROLE;
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb := public.network_request_send('idem-0004', ARRAY['bbbbbbbbbbbbbbb1'], '{"financing":"cash","timing":"later"}', true); BEGIN
 IF a->>'request' IS NOT NULL OR a->'results'->0->>'reason' <> 'not_available' THEN RAISE EXCEPTION 'withdrawn store received a request: %', a; END IF; END $$;
RESET ROLE;

-- Partner reporting is totals only, withheld while small; revoking the organization stops its link.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000005'); SET LOCAL ROLE authenticated;
DO $$ DECLARE m jsonb := public.network_org_mine(); BEGIN
 IF m->0->>'signups' IS NOT NULL OR m::text ~* 'shopper@|50000000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'partner report exposes a small group or an identity: %', m; END IF;
 IF m->0->>'code' <> current_setting('fx.code') THEN RAISE EXCEPTION 'approved contact missing their link code'; END IF; END $$;
RESET ROLE;
INSERT INTO public.network_attributions(user_id, org_id) SELECT gen_random_uuid(), current_setting('fx.org')::uuid FROM generate_series(1, 5);
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000005'); SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (public.network_org_mine()->0->>'signups')::int <> 6 THEN RAISE EXCEPTION 'aggregate total wrong'; END IF; END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000011','aal2'); SET LOCAL ROLE authenticated;
SELECT public.network_org_review(current_setting('fx.org')::uuid, 'revoke');
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN IF public.network_code_info(current_setting('fx.code')) IS NOT NULL THEN RAISE EXCEPTION 'revoked link still works'; END IF; END $$;
RESET ROLE;
SELECT 'marketplace network fixture passed';
ROLLBACK;
