-- Rolled-back fixture test for renquest_apply_access (run with psql -v ON_ERROR_STOP=1 -f). Never touches real roles.
BEGIN;
DO $$
DECLARE u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); d uuid; r jsonb; owner_id uuid;
BEGIN
  INSERT INTO auth.users(id, email, email_confirmed_at, aud, role) VALUES (u1, 'rq-fixture-1@example.invalid', now(), 'authenticated', 'authenticated'), (u2, 'rq-fixture-2@example.invalid', NULL, 'authenticated', 'authenticated');
  SELECT id INTO d FROM public.dealerships LIMIT 1;
  r := public.renquest_apply_access('t1','i1','grant','RQ-Fixture-1@example.invalid','manager',d::text,'{"email":"x@y.z"}');
  IF NOT (r->>'ok')::boolean OR NOT EXISTS (SELECT 1 FROM memberships WHERE user_id=u1 AND dealership_id=d AND role='sales_manager' AND active) THEN RAISE EXCEPTION 'manager grant failed %', r; END IF;
  r := public.renquest_apply_access('t1','i1','grant','rq-fixture-1@example.invalid','manager',d::text,'{}');
  IF NOT (r ? 'replayed') THEN RAISE EXCEPTION 'idempotent replay failed %', r; END IF;
  r := public.renquest_apply_access('t1','iX','grant','rq-fixture-1@example.invalid','manager',d::text,'{}');
  IF r->>'error' <> 'request_id_reused' THEN RAISE EXCEPTION 'reuse check failed %', r; END IF;
  r := public.renquest_apply_access('t2','i2','revoke','rq-fixture-1@example.invalid','manager',d::text,'{}');
  IF EXISTS (SELECT 1 FROM memberships WHERE user_id=u1 AND dealership_id=d AND role='sales_manager' AND active) THEN RAISE EXCEPTION 'revoke failed'; END IF;
  r := public.renquest_apply_access('t3','i3','grant','rq-fixture-2@example.invalid','admin','all','{}');
  IF r->>'error' <> 'target_not_verified' THEN RAISE EXCEPTION 'unverified target accepted %', r; END IF;
  r := public.renquest_apply_access('t4','i4','grant','rq-fixture-1@example.invalid','viewer',d::text,'{}');
  IF r->>'error' <> 'unsupported_role_or_tenant' THEN RAISE EXCEPTION 'viewer accepted %', r; END IF;
  r := public.renquest_apply_access('t5','i5','grant','rq-fixture-1@example.invalid','manager','00000000-0000-4000-8000-000000000000','{}');
  IF r->>'error' <> 'unknown_tenant' THEN RAISE EXCEPTION 'wrong tenant accepted %', r; END IF;
  r := public.renquest_apply_access('t6','i6','grant','rq-fixture-1@example.invalid','admin','all','{}');
  IF NOT public.has_role(u1,'platform_admin') OR EXISTS (SELECT 1 FROM platform_owners WHERE user_id=u1) THEN RAISE EXCEPTION 'admin grant wrong'; END IF;
  SELECT user_id INTO owner_id FROM platform_owners LIMIT 1;
  r := public.renquest_apply_access('t7','i7','revoke',(SELECT email FROM auth.users WHERE id=owner_id),'admin','all','{}');
  IF r->>'error' <> 'owner_protected' THEN RAISE EXCEPTION 'owner revoke allowed %', r; END IF;
  r := public.renquest_apply_access('t8','i8','revoke','rq-fixture-1@example.invalid','admin','all','{}');
  IF public.has_role(u1,'platform_admin') THEN RAISE EXCEPTION 'admin revoke failed'; END IF;
  -- Last-admin/owner rules tested via the pure guard; real roles are never removed, even inside this transaction.
  IF public.renquest_admin_revoke_guard(false, 0) <> 'last_admin_protected' THEN RAISE EXCEPTION 'last admin guard'; END IF;
  IF public.renquest_admin_revoke_guard(true, 5) <> 'owner_protected' THEN RAISE EXCEPTION 'owner guard'; END IF;
  IF public.renquest_admin_revoke_guard(false, 1) IS NOT NULL THEN RAISE EXCEPTION 'guard too strict'; END IF;
  IF NOT public.renquest_claim_nonce(repeat('ab',16)) OR public.renquest_claim_nonce(repeat('ab',16)) THEN RAISE EXCEPTION 'nonce replay not blocked'; END IF;
  RAISE NOTICE 'ALL RENQUEST DB FIXTURE CHECKS PASSED';
END $$;
SELECT 'ALL RENQUEST DB FIXTURE CHECKS PASSED' AS result;
ROLLBACK;
