-- Phase 2 inventory database test. Runs entirely inside one DO block and ends by
-- raising the result summary, so every synthetic row is rolled back.
DO $$
DECLARE
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  da uuid; db uuid; imp uuid; v record; n int; out text := '';
  r1 jsonb := '[{"row_number":2,"data":{"vin":"1HGCM82633A004352","stock_number":"A1","year":2021,"make":"Honda","price":24995}},
                {"row_number":3,"data":{"vin":"2T1BURHE0JC123456","stock_number":"A2","year":2018,"make":"Toyota","price":15000}},
                {"row_number":4,"data":{"stock_number":"A3","make":"Ford","price":9000}}]';
  ok boolean;
  PROCEDURE_NAME text;
BEGIN
  INSERT INTO auth.users(id, email, aud, role, instance_id) VALUES
    (a, 'p2-owner@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
    (b, 'p2-other@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
    (c, 'p2-consultant@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  db := public.create_dealership('Bravo Test', 'America/Chicago', null, null, null, 'Main', null, null, null, null, 'independent');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  da := public.create_dealership('Alpha Test', 'America/Chicago', null, null, null, 'Main', null, null, null, null, 'independent');
  INSERT INTO public.memberships(dealership_id, user_id, role) VALUES (da, c, 'consultant');

  -- 1. first import creates 3
  imp := public.commit_inventory_import(da, null, 'f.csv', 'h1', 'upsert', '{}', r1, '[]', 3);
  SELECT created_count, updated_count, unchanged_count INTO v FROM public.inventory_imports WHERE id = imp;
  out := out || format('T1 first import created=%s (expect 3) %s; ', v.created_count, CASE WHEN v.created_count = 3 THEN 'PASS' ELSE 'FAIL' END);

  -- 2. same file again: all unchanged, no duplicates
  imp := public.commit_inventory_import(da, null, 'f.csv', 'h1', 'upsert', '{}', r1, '[]', 3);
  SELECT created_count, updated_count, unchanged_count INTO v FROM public.inventory_imports WHERE id = imp;
  SELECT count(*) INTO n FROM public.vehicles WHERE dealership_id = da;
  out := out || format('T2 repeat unchanged=%s vehicles=%s %s; ', v.unchanged_count, n, CASE WHEN v.unchanged_count = 3 AND v.created_count = 0 AND n = 3 THEN 'PASS' ELSE 'FAIL' END);

  -- 3. manual override on price survives reimport with changed price; other changes apply
  UPDATE public.vehicles SET price = 22000, manual_overrides = ARRAY['price'] WHERE dealership_id = da AND stock_number = 'A1';
  imp := public.commit_inventory_import(da, null, 'f2.csv', 'h2', 'upsert', '{}',
    '[{"row_number":2,"data":{"vin":"1HGCM82633A004352","stock_number":"A1","price":26000,"mileage":12000}}]', '[]', 1);
  SELECT price, mileage INTO v FROM public.vehicles WHERE dealership_id = da AND stock_number = 'A1';
  out := out || format('T3 override price=%s mileage=%s %s; ', v.price, v.mileage, CASE WHEN v.price = 22000 AND v.mileage = 12000 THEN 'PASS' ELSE 'FAIL' END);

  -- 4. upsert file missing vehicles never marks sold or flags
  SELECT count(*) INTO n FROM public.vehicles WHERE dealership_id = da AND (status = 'sold' OR missing_since IS NOT NULL);
  out := out || format('T4 upsert omissions untouched=%s %s; ', n, CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  -- 5. VIN/stock conflict + in-file duplicate recorded, not applied
  imp := public.commit_inventory_import(da, null, 'c.csv', 'h3', 'upsert', '{}',
    '[{"row_number":2,"data":{"vin":"1HGCM82633A004352","stock_number":"A2"}},
      {"row_number":3,"data":{"vin":"3FAHP0HA6AR123456","stock_number":"N1"}},
      {"row_number":4,"data":{"vin":"3FAHP0HA6AR123456","stock_number":"N2"}}]', '[]', 3);
  SELECT conflict_count, created_count INTO v FROM public.inventory_imports WHERE id = imp;
  SELECT stock_number INTO PROCEDURE_NAME FROM public.vehicles WHERE dealership_id = da AND vin = '1HGCM82633A004352';
  out := out || format('T5 conflicts=%s created=%s A1-stock=%s %s; ', v.conflict_count, v.created_count, PROCEDURE_NAME,
    CASE WHEN v.conflict_count = 2 AND v.created_count = 1 AND PROCEDURE_NAME = 'A1' THEN 'PASS' ELSE 'FAIL' END);

  -- 6. empty / all-invalid file rejected, nothing changed
  imp := public.commit_inventory_import(da, null, 'empty.csv', 'h4', 'snapshot', '{}', '[]', '[{"row":2,"field":"vin","message":"bad"}]', 1);
  SELECT status INTO v FROM public.inventory_imports WHERE id = imp;
  SELECT count(*) INTO n FROM public.vehicles WHERE dealership_id = da AND missing_since IS NOT NULL;
  out := out || format('T6 empty status=%s flagged=%s %s; ', v.status, n, CASE WHEN v.status = 'rejected' AND n = 0 THEN 'PASS' ELSE 'FAIL' END);

  -- 7. partial snapshot (1 of 4) flags nothing
  imp := public.commit_inventory_import(da, null, 'p.csv', 'h5', 'snapshot', '{}',
    '[{"row_number":2,"data":{"stock_number":"A3"}}]', '[]', 1);
  SELECT missing_flagged_count, warning INTO v FROM public.inventory_imports WHERE id = imp;
  out := out || format('T7 partial snapshot flagged=%s %s; ', v.missing_flagged_count, CASE WHEN v.missing_flagged_count = 0 AND v.warning LIKE 'File looks partial%' THEN 'PASS' ELSE 'FAIL' END);

  -- 8. snapshot with errors flags nothing
  imp := public.commit_inventory_import(da, null, 'e.csv', 'h6', 'snapshot', '{}',
    '[{"row_number":2,"data":{"stock_number":"A1"}},{"row_number":3,"data":{"stock_number":"A2"}},{"row_number":4,"data":{"stock_number":"A3"}}]',
    '[{"row":5,"field":"vin","message":"bad"}]', 4);
  SELECT missing_flagged_count INTO v FROM public.inventory_imports WHERE id = imp;
  out := out || format('T8 snapshot with errors flagged=%s %s; ', v.missing_flagged_count, CASE WHEN v.missing_flagged_count = 0 THEN 'PASS' ELSE 'FAIL' END);

  -- 9. clean complete snapshot flags the one missing vehicle for review but does NOT mark it sold
  imp := public.commit_inventory_import(da, null, 's.csv', 'h7', 'snapshot', '{}',
    '[{"row_number":2,"data":{"stock_number":"A1"}},{"row_number":3,"data":{"stock_number":"A2"}},{"row_number":4,"data":{"stock_number":"A3"}}]', '[]', 3);
  SELECT missing_flagged_count INTO v FROM public.inventory_imports WHERE id = imp;
  SELECT count(*) INTO n FROM public.vehicles WHERE dealership_id = da AND status = 'sold';
  out := out || format('T9 clean snapshot flagged=%s sold=%s %s; ', v.missing_flagged_count, n, CASE WHEN v.missing_flagged_count = 1 AND n = 0 THEN 'PASS' ELSE 'FAIL' END);

  -- 10. permanent token cannot change
  BEGIN
    UPDATE public.vehicles SET public_token = 'hacked' WHERE dealership_id = da AND stock_number = 'A1';
    out := out || 'T10 token immutable FAIL; ';
  EXCEPTION WHEN others THEN out := out || 'T10 token immutable PASS; ';
  END;

  -- 11. consultant can read but not write or import
  PERFORM set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO n FROM public.vehicles WHERE dealership_id = da;
  UPDATE public.vehicles SET price = 1 WHERE dealership_id = da;
  GET DIAGNOSTICS ok = ROW_COUNT;
  BEGIN
    PERFORM public.commit_inventory_import(da, null, 'x.csv', 'x', 'upsert', '{}', r1, '[]', 3);
    out := out || format('T11 consultant read=%s import FAIL; ', n);
  EXCEPTION WHEN insufficient_privilege THEN
    out := out || format('T11 consultant read=%s updated=%s import-denied %s; ', n, ok::int, CASE WHEN n = 4 AND NOT ok THEN 'PASS' ELSE 'FAIL' END);
  END;

  -- 12. other dealership's owner sees nothing, cannot write or import into Alpha
  PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO n FROM public.vehicles WHERE dealership_id = da;
  UPDATE public.vehicles SET price = 1 WHERE dealership_id = da;
  GET DIAGNOSTICS ok = ROW_COUNT;
  BEGIN
    INSERT INTO public.vehicles(dealership_id, stock_number, created_by) VALUES (da, 'EVIL', b);
    out := out || 'T12 isolation insert FAIL; ';
  EXCEPTION WHEN others THEN
    BEGIN
      PERFORM public.commit_inventory_import(da, null, 'x.csv', 'x', 'upsert', '{}', r1, '[]', 3);
      out := out || 'T12 isolation import FAIL; ';
    EXCEPTION WHEN insufficient_privilege THEN
      out := out || format('T12 isolation read=%s updated=%s %s; ', n, ok::int, CASE WHEN n = 0 AND NOT ok THEN 'PASS' ELSE 'FAIL' END);
    END;
  END;

  -- 13. storage: other dealership cannot insert into Alpha's photo folder
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner) VALUES ('vehicle-photos', da::text || '/x/evil.jpg', b);
    out := out || 'T13 storage isolation FAIL; ';
  EXCEPTION WHEN others THEN out := out || 'T13 storage isolation PASS; ';
  END;

  RAISE EXCEPTION 'RESULTS: %', out;
END $$;
