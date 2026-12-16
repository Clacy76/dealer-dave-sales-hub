-- Runs only against the disposable local PostgreSQL created by tests/sql/partial_import_local_test.sh. Fixture data only; rolled back at the end.
BEGIN;
INSERT INTO public.fixture_editors VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
-- Existing inventory: A is in the file, B and C are not.
INSERT INTO public.vehicles(id,dealership_id,source,vin,stock_number,make,model,price,status,condition,created_by) VALUES
('60000000-0000-4000-8000-00000000000a','10000000-0000-4000-8000-000000000001','csv','1FIXTURE00000000A','A1','Fixture','Old',100,'available','used','20000000-0000-4000-8000-000000000001'),
('60000000-0000-4000-8000-00000000000b','10000000-0000-4000-8000-000000000001','csv','1FIXTURE00000000B','B1','Fixture','Absent',200,'available','used','20000000-0000-4000-8000-000000000001'),
('60000000-0000-4000-8000-00000000000c','10000000-0000-4000-8000-000000000001','csv','1FIXTURE00000000C','C1','Fixture','Absent',300,'pending','used','20000000-0000-4000-8000-000000000001');
CREATE TEMP TABLE before AS SELECT * FROM public.vehicles WHERE stock_number IN ('B1','C1'); GRANT ALL ON before TO PUBLIC;
CREATE TEMP TABLE fx(k text PRIMARY KEY, v uuid); GRANT ALL ON fx TO PUBLIC;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;

-- Signed out and a non-editor: refused, nothing written.
SET LOCAL ROLE anon;
DO $$ BEGIN BEGIN PERFORM public.commit_inventory_import_partial('10000000-0000-4000-8000-000000000001',NULL,'f.csv','h','{}','[{"row_number":2,"data":{"stock_number":"A1"}}]','[]',1,1); RAISE EXCEPTION 'signed-out partial import allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000009', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.commit_inventory_import_partial('10000000-0000-4000-8000-000000000001',NULL,'f.csv','h','{}','[{"row_number":2,"data":{"stock_number":"A1"}}]','[]',1,1); RAISE EXCEPTION 'non-editor partial import allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM public.inventory_imports) THEN RAISE EXCEPTION 'refused import left a record'; END IF; END $$;

-- Editor: must skip exactly one row, must have complete rows.
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE n int; BEGIN
 FOREACH n IN ARRAY ARRAY[0,2,-1] LOOP
  BEGIN PERFORM public.commit_inventory_import_partial('10000000-0000-4000-8000-000000000001',NULL,'f.csv','h','{}','[{"row_number":2,"data":{"stock_number":"A1"}}]','[]',1,n); RAISE EXCEPTION 'skip count % accepted', n;
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'A partial import may skip only%' THEN RAISE; END IF; END;
 END LOOP;
 BEGIN PERFORM public.commit_inventory_import_partial('10000000-0000-4000-8000-000000000001',NULL,'f.csv','h','{}','[]','[]',0,1); RAISE EXCEPTION 'empty partial import accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'No complete rows to import' THEN RAISE; END IF; END;
END $$;
-- The partial import: A updated, D added; B and C are not in the file.
INSERT INTO fx SELECT 'p', public.commit_inventory_import_partial('10000000-0000-4000-8000-000000000001',NULL,'truncated.csv','hash','{"vin":"VIN"}',
 '[{"row_number":2,"data":{"vin":"1FIXTURE00000000A","stock_number":"A1","model":"New","price":150}},{"row_number":3,"data":{"vin":"1FIXTURE00000000D","stock_number":"D1","make":"Fixture","model":"Added"}}]','[]',2,1);
RESET ROLE;
DO $$ DECLARE i public.inventory_imports; BEGIN
 SELECT * INTO i FROM public.inventory_imports WHERE id = (SELECT v FROM fx WHERE k='p');
 IF i.mode <> 'upsert' OR i.status <> 'committed' OR i.created_count <> 1 OR i.updated_count <> 1 OR i.missing_flagged_count <> 0 OR i.total_rows <> 2 THEN RAISE EXCEPTION 'unexpected import record: %', to_jsonb(i); END IF;
 IF i.warning NOT LIKE 'Partial file: the unfinished final row was skipped (1 row not imported)%' THEN RAISE EXCEPTION 'skipped row not recorded: %', i.warning; END IF;
 IF (SELECT model FROM public.vehicles WHERE stock_number='A1') <> 'New' OR (SELECT price FROM public.vehicles WHERE stock_number='A1') <> 150 THEN RAISE EXCEPTION 'matched vehicle not updated'; END IF;
 IF (SELECT count(*) FROM public.vehicles WHERE stock_number='D1' AND status='available') <> 1 THEN RAISE EXCEPTION 'new vehicle not added'; END IF;
 -- Absent vehicles are byte-for-byte unchanged.
 IF EXISTS (SELECT to_jsonb(v) FROM public.vehicles v WHERE stock_number IN ('B1','C1') EXCEPT SELECT to_jsonb(b) FROM before b) THEN RAISE EXCEPTION 'an absent vehicle was changed'; END IF;
 IF (SELECT count(*) FROM public.vehicles) <> 4 THEN RAISE EXCEPTION 'vehicle removed'; END IF;
 IF (SELECT count(*) FROM public.audit_events WHERE action = 'inventory.import_partial' AND details->>'skipped_final_rows' = '1') <> 1 THEN RAISE EXCEPTION 'partial import not audited'; END IF;
END $$;

-- Standard import is unchanged: the same complete-list call still flags absent vehicles (B, C), which the partial path can never do.
SET LOCAL ROLE authenticated;
INSERT INTO fx SELECT 's', public.commit_inventory_import('10000000-0000-4000-8000-000000000001',NULL,'full.csv','hash2','snapshot','{}',
 '[{"row_number":2,"data":{"vin":"1FIXTURE00000000A","stock_number":"A1"}},{"row_number":3,"data":{"vin":"1FIXTURE00000000D","stock_number":"D1"}}]','[]',2);
RESET ROLE;
DO $$ DECLARE i public.inventory_imports; BEGIN
 SELECT * INTO i FROM public.inventory_imports WHERE id = (SELECT v FROM fx WHERE k='s');
 IF i.mode <> 'snapshot' OR i.missing_flagged_count <> 2 OR i.warning IS NOT NULL THEN RAISE EXCEPTION 'standard snapshot behaviour changed: %', to_jsonb(i); END IF;
 IF has_function_privilege('anon','public.commit_inventory_import_partial(uuid,uuid,text,text,jsonb,jsonb,jsonb,integer,integer)','EXECUTE') THEN RAISE EXCEPTION 'signed-out execute allowed'; END IF;
END $$;
SELECT 'PARTIAL IMPORT AUTHORIZATION PASSED' AS result;
ROLLBACK;
