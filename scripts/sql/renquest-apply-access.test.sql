-- Rolled-back fixture test for the Renquest connector database layer (psql -v ON_ERROR_STOP=1 -f).
-- Never touches real roles. Creating verified fixture accounts needs auth-schema access the sandbox lacks,
-- so successful grant/revoke paths are covered by the simulated protocol tests instead.
BEGIN;
DO $$
DECLARE r jsonb; d uuid; before_admins bigint; before_m bigint;
BEGIN
  SELECT count(*) INTO before_admins FROM user_roles WHERE role='platform_admin';
  SELECT count(*) INTO before_m FROM memberships;
  SELECT id INTO d FROM dealerships LIMIT 1;
  r := renquest_apply_access('t1','i1','grant','nobody-'||gen_random_uuid()||'@example.invalid','admin','all','{}');
  IF r->>'error' <> 'target_not_verified' THEN RAISE EXCEPTION 'unverified target accepted %', r; END IF;
  r := renquest_apply_access('t1','i1','grant',(SELECT email FROM renquest_access_requests WHERE request_id='t1'),'admin','all','{}');
  IF NOT (r ? 'replayed') THEN RAISE EXCEPTION 'idempotent replay failed %', r; END IF;
  r := renquest_apply_access('t1','iX','grant','x@example.invalid','admin','all','{}');
  IF r->>'error' <> 'request_id_reused' THEN RAISE EXCEPTION 'request reuse accepted %', r; END IF;
  r := renquest_apply_access('t2','i1','grant','x@example.invalid','admin','all','{}');
  IF r->>'error' <> 'idempotency_key_reused' THEN RAISE EXCEPTION 'idem reuse accepted %', r; END IF;
  r := renquest_apply_access('t3','i3','grant',(SELECT u.email FROM auth.users u JOIN platform_owners o ON o.user_id=u.id LIMIT 1),'viewer',d::text,'{}');
  IF r->>'error' <> 'unsupported_role_or_tenant' THEN RAISE EXCEPTION 'viewer accepted %', r; END IF;
  r := renquest_apply_access('t4','i4','grant',(SELECT u.email FROM auth.users u JOIN platform_owners o ON o.user_id=u.id LIMIT 1),'manager','00000000-0000-4000-8000-000000000000','{}');
  IF r->>'error' <> 'unknown_tenant' THEN RAISE EXCEPTION 'wrong tenant accepted %', r; END IF;
  r := renquest_apply_access('t5','i5','revoke',(SELECT u.email FROM auth.users u JOIN platform_owners o ON o.user_id=u.id LIMIT 1),'admin','all','{}');
  IF r->>'error' NOT IN ('owner_protected','last_admin_protected') THEN RAISE EXCEPTION 'owner revoke allowed %', r; END IF;
  IF renquest_admin_revoke_guard(false, 0) <> 'last_admin_protected' THEN RAISE EXCEPTION 'last admin guard'; END IF;
  IF renquest_admin_revoke_guard(true, 5) <> 'owner_protected' THEN RAISE EXCEPTION 'owner guard'; END IF;
  IF renquest_admin_revoke_guard(false, 1) IS NOT NULL THEN RAISE EXCEPTION 'guard too strict'; END IF;
  IF NOT renquest_claim_nonce(repeat('ab',16)) OR renquest_claim_nonce(repeat('ab',16)) THEN RAISE EXCEPTION 'nonce replay not blocked'; END IF;
  IF renquest_claim_nonce('not-hex') THEN RAISE EXCEPTION 'bad nonce accepted'; END IF;
  IF (SELECT count(*) FROM user_roles WHERE role='platform_admin') <> before_admins OR (SELECT count(*) FROM memberships) <> before_m THEN RAISE EXCEPTION 'roles changed'; END IF;
  RAISE NOTICE 'ALL RENQUEST DB FIXTURE CHECKS PASSED';
END $$;
ROLLBACK;
