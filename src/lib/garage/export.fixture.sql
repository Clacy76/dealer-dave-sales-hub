-- Runs only against the disposable local PostgreSQL created by tests/sql/garage_export_local_test.sh. Fixture data only; rolled back at the end.
-- PKCE pair from RFC 7636 appendix B: verifier dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk, challenge E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
BEGIN;
INSERT INTO public.dealerships(id,name) VALUES('10000000-0000-4000-8000-000000000001','Fixture Store One'),('10000000-0000-4000-8000-000000000002','Fixture Store Two');
INSERT INTO auth.users VALUES
('50000000-0000-4000-8000-000000000001','shopper@fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000002','unconfirmed@fixture.invalid',NULL,false),
('50000000-0000-4000-8000-000000000003','other@fixture.invalid',now(),false),('20000000-0000-4000-8000-000000000002','owner@fixture.invalid',now(),false);
INSERT INTO public.memberships(dealership_id,user_id,role,active) VALUES('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','owner',true);
INSERT INTO public.vehicles(id,dealership_id,public_token,year,make,model,stock_number,vin) VALUES
('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa1',2025,'Fixture','Sedan','S1','VINFIXTURE0000001'),
('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa2',2024,'Fixture','Truck','S2','VINFIXTURE0000002'),
('60000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','bbbbbbbbbbbbbbb1',2023,'Other','Coupe','O1','VINFIXTURE0000003');
CREATE TEMP TABLE fx(k text PRIMARY KEY, v text); GRANT ALL ON fx TO PUBLIC;

-- Shopper saves two cars with a note on one; another shopper saves one.
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
INSERT INTO fx SELECT 'a', public.garage_save('aaaaaaaaaaaaaaa1')->>'id';
INSERT INTO fx SELECT 'b', public.garage_save('aaaaaaaaaaaaaaa2')->>'id';
SELECT public.garage_note((SELECT fx.v FROM fx WHERE fx.k='a')::uuid, 'PRIVATE NOTE ONE');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000003', true);
SET LOCAL ROLE authenticated;
INSERT INTO fx SELECT 'o', public.garage_save('bbbbbbbbbbbbbbb1')->>'id';
SELECT public.garage_note((SELECT fx.v FROM fx WHERE fx.k='o')::uuid, 'OTHER SHOPPER NOTE');
-- Isolation: another shopper cannot authorize someone else's car, alone or mixed with their own.
DO $$ DECLARE a uuid := (SELECT fx.v FROM fx WHERE fx.k='a'); o uuid := (SELECT fx.v FROM fx WHERE fx.k='o'); BEGIN
 BEGIN PERFORM public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[a], false); RAISE EXCEPTION 'foreign car authorized'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[o,a], false); RAISE EXCEPTION 'mixed foreign car authorized'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.garage_export_redeem(repeat('a',64), 'x'); RAISE EXCEPTION 'signed-in redeem allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM public.garage_export_grants; RAISE EXCEPTION 'signed-in grant read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
-- Signed out, unconfirmed and store owner: no authorization.
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[gen_random_uuid()], false); RAISE EXCEPTION 'signed-out authorize allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.garage_export_redeem(repeat('a',64), 'x'); RAISE EXCEPTION 'signed-out redeem allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid], false); RAISE EXCEPTION 'unconfirmed authorize allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid], true); RAISE EXCEPTION 'store owner exported a shopper car'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;

-- Shopper consents to one car, notes not included.
SELECT set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.garage_export_authorize('short', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid], false); RAISE EXCEPTION 'bad challenge accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'This request is not valid' THEN RAISE; END IF; END;
 BEGIN PERFORM public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[]::uuid[], false); RAISE EXCEPTION 'empty selection accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Choose at least one vehicle' THEN RAISE; END IF; END;
END $$;
INSERT INTO fx SELECT 'c1', public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid], false);
RESET ROLE;
DO $$ DECLARE c text := (SELECT fx.v FROM fx WHERE fx.k='c1'); r jsonb; BEGIN
 IF c !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'code is not high entropy hex'; END IF;
 IF EXISTS (SELECT 1 FROM public.garage_export_grants WHERE encode(code_hash,'hex') = c OR convert_from(code_hash,'LATIN1') = c) THEN RAISE EXCEPTION 'code stored in clear'; END IF;
 IF (SELECT expires_at - created_at FROM public.garage_export_grants LIMIT 1) <> interval '2 minutes' THEN RAISE EXCEPTION 'code does not expire in two minutes'; END IF;
 -- Wrong verifier: refused, and the code is spent so the right verifier no longer works either.
 IF public.garage_export_redeem(c, 'wrongwrongwrongwrongwrongwrongwrongwrongwrong') IS NOT NULL THEN RAISE EXCEPTION 'wrong verifier accepted'; END IF;
 IF public.garage_export_redeem(c, 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk') IS NOT NULL THEN RAISE EXCEPTION 'code reusable after a failed attempt'; END IF;
 IF (SELECT outcome FROM public.garage_export_grants WHERE used_at IS NOT NULL) <> 'verifier' THEN RAISE EXCEPTION 'failed attempt not recorded'; END IF;
END $$;

-- Consent again, one car without notes: exact contents, then replay refused.
SET LOCAL ROLE authenticated;
INSERT INTO fx SELECT 'c2', public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid], false);
RESET ROLE;
DO $$ DECLARE c text := (SELECT fx.v FROM fx WHERE fx.k='c2'); r jsonb; v jsonb; BEGIN
 IF (SELECT count(*) FROM public.garage_export_grants WHERE used_at IS NULL) <> 1 THEN RAISE EXCEPTION 'more than one open authorization'; END IF;
 r := public.garage_export_redeem(c, 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
 IF r IS NULL OR jsonb_array_length(r->'vehicles') <> 1 THEN RAISE EXCEPTION 'valid exchange failed: %', r; END IF;
 v := r->'vehicles'->0;
 IF v ? 'note' OR r::text LIKE '%PRIVATE NOTE%' THEN RAISE EXCEPTION 'note sent without consent'; END IF;
 IF v->>'make' <> 'Fixture' OR v->>'model' <> 'Sedan' OR (v->>'year')::int <> 2025 OR v->>'dealer' <> 'Fixture Store One' OR v->>'token' <> 'aaaaaaaaaaaaaaa1' THEN RAISE EXCEPTION 'wrong vehicle: %', v; END IF;
 IF v->>'id' !~ '^dq_[a-f0-9]{40}$' OR r::text LIKE '%' || (SELECT fx.v FROM fx WHERE fx.k='a') || '%' THEN RAISE EXCEPTION 'internal id exposed'; END IF;
 IF r::text LIKE '%Truck%' THEN RAISE EXCEPTION 'unselected car sent'; END IF;
 IF r::text LIKE '%fixture.invalid%' OR r::text LIKE '%50000000-0000%' OR r::text LIKE '%VINFIXTURE%' THEN RAISE EXCEPTION 'identity or VIN sent'; END IF;
 INSERT INTO fx VALUES('id_a', v->>'id');
 IF public.garage_export_redeem(c, 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk') IS NOT NULL THEN RAISE EXCEPTION 'replay accepted'; END IF;
END $$;

-- Both cars with notes: only the non-empty note travels, the id is stable, and a removed car drops out.
SET LOCAL ROLE authenticated;
INSERT INTO fx SELECT 'c3', public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid,(SELECT fx.v FROM fx WHERE fx.k='b')::uuid,(SELECT fx.v FROM fx WHERE fx.k='b')::uuid], true);
SELECT public.garage_remove((SELECT fx.v FROM fx WHERE fx.k='b')::uuid);
RESET ROLE;
DO $$ DECLARE r jsonb; BEGIN
 r := public.garage_export_redeem((SELECT fx.v FROM fx WHERE fx.k='c3'), 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
 IF jsonb_array_length(r->'vehicles') <> 1 OR r->'vehicles'->0->>'note' <> 'PRIVATE NOTE ONE' THEN RAISE EXCEPTION 'notes consent or removed car wrong: %', r; END IF;
 IF r->'vehicles'->0->>'id' <> (SELECT fx.v FROM fx WHERE fx.k='id_a') THEN RAISE EXCEPTION 'id not stable'; END IF;
 IF r::text LIKE '%OTHER SHOPPER%' THEN RAISE EXCEPTION 'another shopper''s note sent'; END IF;
END $$;

-- Expiry: an authorization older than two minutes is refused and spent.
SET LOCAL ROLE authenticated;
INSERT INTO fx SELECT 'c4', public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid], false);
RESET ROLE;
UPDATE public.garage_export_grants SET expires_at = now() - interval '1 second' WHERE used_at IS NULL;
DO $$ BEGIN
 IF public.garage_export_redeem((SELECT fx.v FROM fx WHERE fx.k='c4'), 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk') IS NOT NULL THEN RAISE EXCEPTION 'expired code accepted'; END IF;
 IF (SELECT outcome FROM public.garage_export_grants WHERE outcome = 'expired') IS NULL THEN RAISE EXCEPTION 'expiry not recorded'; END IF;
END $$;

-- A shopper whose email is no longer confirmed: refused.
SET LOCAL ROLE authenticated;
INSERT INTO fx SELECT 'c5', public.garage_export_authorize('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', ARRAY[(SELECT fx.v FROM fx WHERE fx.k='a')::uuid], false);
RESET ROLE;
UPDATE auth.users SET email_confirmed_at = NULL WHERE id = '50000000-0000-4000-8000-000000000001';
DO $$ BEGIN IF public.garage_export_redeem((SELECT fx.v FROM fx WHERE fx.k='c5'), 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk') IS NOT NULL THEN RAISE EXCEPTION 'unverified shopper exported'; END IF; END $$;

-- Nothing else is touched, originals stay, privileges are narrow.
DO $$ DECLARE priv text; BEGIN
 IF (SELECT count(*) FROM public.shopper_garage_vehicles) <> 2 THEN RAISE EXCEPTION 'originals changed'; END IF;
 IF (SELECT notes FROM public.shopper_garage_vehicles WHERE id = (SELECT fx.v FROM fx WHERE fx.k='a')::uuid) <> 'PRIVATE NOTE ONE' THEN RAISE EXCEPTION 'note changed'; END IF;
 IF EXISTS (SELECT 1 FROM public.customers) OR EXISTS (SELECT 1 FROM public.conversations) OR EXISTS (SELECT 1 FROM public.notifications) THEN RAISE EXCEPTION 'export wrote to store records'; END IF;
 FOREACH priv IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE'] LOOP
  IF has_table_privilege('authenticated','public.garage_export_grants',priv) OR has_table_privilege('anon','public.garage_export_grants',priv) THEN RAISE EXCEPTION '% on grants allowed', priv; END IF;
 END LOOP;
 IF has_function_privilege('anon','public.garage_export_authorize(text,uuid[],boolean)','EXECUTE') OR has_function_privilege('anon','public.garage_export_redeem(text,text)','EXECUTE')
    OR has_function_privilege('authenticated','public.garage_export_redeem(text,text)','EXECUTE') THEN RAISE EXCEPTION 'function privileges too wide'; END IF;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'garage_export_grants') <> 0 OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.garage_export_grants'::regclass) THEN RAISE EXCEPTION 'grant table not locked'; END IF;
END $$;
SELECT 'GARAGE EXPORT AUTHORIZATION PASSED' AS result;
ROLLBACK;
