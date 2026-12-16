-- Runs only against the disposable local PostgreSQL created by tests/sql/garage_local_test.sh. Fixture data only; rolled back at the end.
BEGIN;
INSERT INTO public.dealerships(id,name) VALUES('10000000-0000-4000-8000-000000000001','Fixture Store One'),('10000000-0000-4000-8000-000000000002','Fixture Store Two'),('10000000-0000-4000-8000-000000000003','Closed Store');
UPDATE public.dealerships SET deleted_at = now() WHERE id = '10000000-0000-4000-8000-000000000003';
INSERT INTO public.memberships(dealership_id,user_id,role,active) VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','owner',true);
INSERT INTO public.user_roles VALUES('20000000-0000-4000-8000-000000000011','platform_admin');
INSERT INTO auth.users VALUES
('50000000-0000-4000-8000-000000000001','shopper@fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000002','unconfirmed@fixture.invalid',NULL,false),
('50000000-0000-4000-8000-000000000003','other@fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000004','anon@fixture.invalid',now(),true),
('20000000-0000-4000-8000-000000000001','rep@fixture.invalid',now(),false),('20000000-0000-4000-8000-000000000002','owner@fixture.invalid',now(),false),('20000000-0000-4000-8000-000000000011','admin@fixture.invalid',now(),false);
INSERT INTO public.vehicles(id,dealership_id,public_token,year,make,model,stock_number,vin) VALUES
('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa1',2025,'Fixture','Sedan','S1','VINFIXTURE0000001'),
('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa2',2024,'Fixture','Truck','S2','VINFIXTURE0000002'),
('60000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa3',2022,'Fixture','Van','S3','VINFIXTURE0000004'),
('60000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','bbbbbbbbbbbbbbb1',2023,'Other','Coupe','O1','VINFIXTURE0000003'),
('60000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000003','ccccccccccccccc1',2021,'Closed','Wagon','C1','VINFIXTURE0000005');

-- Signed out: nothing is reachable.
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.garage_save('aaaaaaaaaaaaaaa1'); RAISE EXCEPTION 'signed-out save allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.garage_list(NULL); RAISE EXCEPTION 'signed-out list allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM public.shopper_garage_vehicles; RAISE EXCEPTION 'signed-out table read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- An unconfirmed email and an anonymous account are not verified shoppers.
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.garage_save('aaaaaaaaaaaaaaa1'); RAISE EXCEPTION 'unconfirmed email saved'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000004', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.garage_save('aaaaaaaaaaaaaaa1'); RAISE EXCEPTION 'anonymous account saved'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;

-- Verified shopper: save, duplicate save, another store, notes.
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; b jsonb; l jsonb; BEGIN
 a := public.garage_save('aaaaaaaaaaaaaaa1');
 IF (a->>'created')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'first save not created: %', a; END IF;
 b := public.garage_save('aaaaaaaaaaaaaaa1');
 IF (b->>'created')::boolean OR b->>'id' <> a->>'id' THEN RAISE EXCEPTION 'duplicate save made a second card: %', b; END IF;
 IF (SELECT count(*) FROM public.shopper_garage_vehicles) <> 1 THEN RAISE EXCEPTION 'duplicate row stored'; END IF;
 PERFORM set_config('fx.g1', a->>'id', false);
 BEGIN PERFORM public.garage_save('zzzzzzzzzzzzzzzz'); RAISE EXCEPTION 'unknown vehicle saved'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.garage_save('ccccccccccccccc1'); RAISE EXCEPTION 'closed store vehicle saved'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.garage_save('../../etc'); RAISE EXCEPTION 'malformed token saved'; EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM public.garage_save('aaaaaaaaaaaaaaa2'); PERFORM public.garage_save('aaaaaaaaaaaaaaa3'); PERFORM public.garage_save('bbbbbbbbbbbbbbb1');
 IF NOT public.garage_note((a->>'id')::uuid, '  Liked the seats. Ask about warranty.  ') THEN RAISE EXCEPTION 'note failed'; END IF;
 BEGIN PERFORM public.garage_note((a->>'id')::uuid, repeat('x', 2001)); RAISE EXCEPTION 'oversized note stored'; EXCEPTION WHEN raise_exception THEN NULL; END;
 l := public.garage_list(NULL);
 IF jsonb_array_length(l) <> 4 THEN RAISE EXCEPTION 'full garage should list 4: %', l; END IF;
 -- Opened from a store's link: only that store's cars.
 l := public.garage_list('aaaaaaaaaaaaaaa2');
 IF jsonb_array_length(l) <> 3 OR l::text LIKE '%Other%' THEN RAISE EXCEPTION 'store link listed another store''s car: %', l; END IF;
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(l) e WHERE e->>'id' = a->>'id' AND e->>'notes' = 'Liked the seats. Ask about warranty.' AND e->>'state' = 'available' AND e->>'stock' = 'S1' AND e->>'title' = '2025 Fixture Sedan') THEN RAISE EXCEPTION 'saved card wrong: %', l; END IF;
 IF jsonb_array_length(public.garage_list('bbbbbbbbbbbbbbb1')) <> 1 OR jsonb_array_length(public.garage_list('zzzzzzzzzzzzzzzz')) <> 0 THEN RAISE EXCEPTION 'store scoping wrong'; END IF;
 -- No direct writes, even to the shopper's own rows.
 BEGIN UPDATE public.shopper_garage_vehicles SET notes = 'direct'; RAISE EXCEPTION 'direct update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.shopper_garage_vehicles(user_id,dealership_id,vehicle_token,title) VALUES ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','direct000','x'); RAISE EXCEPTION 'direct insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.shopper_garage_vehicles; RAISE EXCEPTION 'direct delete allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- Another verified shopper sees and changes nothing of the first shopper's garage.
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000003', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.shopper_garage_vehicles) <> 0 OR jsonb_array_length(public.garage_list(NULL)) <> 0 OR jsonb_array_length(public.garage_list('aaaaaaaaaaaaaaa1')) <> 0 THEN RAISE EXCEPTION 'another shopper read the garage'; END IF;
 BEGIN PERFORM public.garage_note(current_setting('fx.g1')::uuid, 'hijack'); RAISE EXCEPTION 'another shopper edited a note'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.garage_remove(current_setting('fx.g1')::uuid); RAISE EXCEPTION 'another shopper removed a car'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Their own save of the same car is a separate card.
 IF (public.garage_save('aaaaaaaaaaaaaaa1')->>'created')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'second shopper could not save their own card'; END IF;
 IF (SELECT count(*) FROM public.shopper_garage_vehicles) <> 1 THEN RAISE EXCEPTION 'second shopper should see exactly their own card'; END IF;
END $$;
RESET ROLE;

-- Store staff (salesperson, owner) and a platform administrator with two-step read no shopper's garage or notes.
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.shopper_garage_vehicles) <> 0 OR jsonb_array_length(public.garage_list('aaaaaaaaaaaaaaa1')) <> 0 THEN RAISE EXCEPTION 'salesperson read a shopper garage'; END IF; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.shopper_garage_vehicles) <> 0 THEN RAISE EXCEPTION 'store owner read a shopper garage'; END IF;
 BEGIN PERFORM public.garage_note(current_setting('fx.g1')::uuid, 'staff'); RAISE EXCEPTION 'store owner edited a note'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000011', true), set_config('request.jwt.claims','{"aal":"aal2"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.shopper_garage_vehicles) <> 0 THEN RAISE EXCEPTION 'platform administrator read a shopper garage'; END IF; END $$;
RESET ROLE;

-- Listing changes: sold, dropped from the feed, deleted from inventory.
UPDATE public.vehicles SET status = 'sold' WHERE id = '60000000-0000-4000-8000-000000000001';
UPDATE public.vehicles SET missing_since = now() WHERE id = '60000000-0000-4000-8000-000000000002';
DELETE FROM public.vehicles WHERE id = '60000000-0000-4000-8000-000000000004';
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE l jsonb := public.garage_list(NULL); n int; BEGIN
 IF (SELECT e->>'state' FROM jsonb_array_elements(l) e WHERE e->>'token' = 'aaaaaaaaaaaaaaa1') <> 'sold' THEN RAISE EXCEPTION 'sold not shown: %', l; END IF;
 IF (SELECT e->>'state' FROM jsonb_array_elements(l) e WHERE e->>'token' = 'aaaaaaaaaaaaaaa2') <> 'unavailable' THEN RAISE EXCEPTION 'unavailable not shown: %', l; END IF;
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(l) e WHERE e->>'token' = 'aaaaaaaaaaaaaaa3' AND e->>'state' = 'removed' AND e->>'title' = '2022 Fixture Van' AND e->>'stock' = 'S3') THEN RAISE EXCEPTION 'deleted vehicle card lost: %', l; END IF;
 -- Remove once; a second remove is refused; the note stays private to the end.
 IF NOT public.garage_remove(current_setting('fx.g1')::uuid) THEN RAISE EXCEPTION 'remove failed'; END IF;
 BEGIN PERFORM public.garage_remove(current_setting('fx.g1')::uuid); RAISE EXCEPTION 'second remove succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF jsonb_array_length(public.garage_list(NULL)) <> 3 THEN RAISE EXCEPTION 'removed card still listed'; END IF;
END $$;
RESET ROLE;
-- The 50-car cap.
INSERT INTO public.vehicles(id,dealership_id,public_token,year,make,model) SELECT gen_random_uuid(),'10000000-0000-4000-8000-000000000001','cap'||lpad(i::text,10,'0'),2020,'Cap','Car' FROM generate_series(1,48) i;
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE i int; BEGIN
 FOR i IN 1..47 LOOP PERFORM public.garage_save('cap'||lpad(i::text,10,'0')); END LOOP;
 BEGIN PERFORM public.garage_save('cap0000000048'); RAISE EXCEPTION 'garage went past 50'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Your garage is full%' THEN RAISE; END IF; END;
 IF jsonb_array_length(public.garage_list(NULL)) <> 50 THEN RAISE EXCEPTION 'cap count wrong'; END IF;
END $$;
RESET ROLE;
-- Notes never reach CRM tables.
DO $$ DECLARE priv text; BEGIN
 IF EXISTS (SELECT 1 FROM public.customers) OR EXISTS (SELECT 1 FROM public.conversations) OR EXISTS (SELECT 1 FROM public.conversation_messages) OR EXISTS (SELECT 1 FROM public.notifications) THEN RAISE EXCEPTION 'garage activity wrote to store records'; END IF;
 FOREACH priv IN ARRAY ARRAY['INSERT','UPDATE','DELETE','TRUNCATE'] LOOP IF has_table_privilege('authenticated','public.shopper_garage_vehicles',priv) THEN RAISE EXCEPTION 'signed-in % allowed', priv; END IF; END LOOP;
 FOREACH priv IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE'] LOOP IF has_table_privilege('anon','public.shopper_garage_vehicles',priv) THEN RAISE EXCEPTION 'signed-out % allowed', priv; END IF; END LOOP;
 IF has_function_privilege('anon','public.garage_save(text)','EXECUTE') OR has_function_privilege('anon','public.garage_list(text)','EXECUTE') OR has_function_privilege('authenticated','public.garage_shopper()','EXECUTE') THEN RAISE EXCEPTION 'function privileges too wide'; END IF;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'shopper_garage_vehicles') <> 1 THEN RAISE EXCEPTION 'unexpected extra policy'; END IF;
END $$;
SELECT 'MY GARAGE AUTHORIZATION PASSED' AS result;
ROLLBACK;
