-- Runs only against the disposable local PostgreSQL created by tests/sql/network_local_test.sh, with ONLY drizzle/migrations/0159_network_employer_enrollment.sql applied
-- (no requests, offers, dealers or lenders). Synthetic data only; rolled back at the end.
BEGIN;
INSERT INTO public.user_roles VALUES('20000000-0000-4000-8000-000000000011','platform_admin');
INSERT INTO auth.users VALUES
('50000000-0000-4000-8000-000000000001','shopper@fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000002','unconfirmed@fixture.invalid',NULL,false),
('50000000-0000-4000-8000-000000000003','other@fixture.invalid',now(),false),('50000000-0000-4000-8000-000000000005','hr@fixture.invalid',now(),false),
('50000000-0000-4000-8000-000000000006','hr2@fixture.invalid',now(),false),('20000000-0000-4000-8000-000000000011','admin@fixture.invalid',now(),false);
CREATE FUNCTION pg_temp.as_user(_u text, _aal text DEFAULT 'aal1') RETURNS void LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', _u, true), set_config('request.jwt.claims', json_build_object('aal', _aal)::text, true) $$;

-- The offer, request, dealer and listing parts do not exist at all in this release.
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'network\_%') <> 2 THEN RAISE EXCEPTION 'unexpected network tables'; END IF;
 IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname LIKE 'network\_%'
   AND p.proname NOT IN ('network_org_enroll','network_org_mine','network_org_queue','network_org_review','network_code_info','network_attribute')) THEN RAISE EXCEPTION 'a locked network function exists'; END IF;
END $$;

-- Signed out: tables closed, nothing but the public link lookup, which answers nothing yet.
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM 1 FROM public.network_orgs; RAISE EXCEPTION 'anon read orgs'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM public.network_attributions; RAISE EXCEPTION 'anon read attributions'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_org_enroll('employer','Anon Co',50,NULL,NULL,NULL,true,'v1'); RAISE EXCEPTION 'anon enrolled'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_org_queue(); RAISE EXCEPTION 'anon queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.network_code_info('00000000000000000000') IS NOT NULL THEN RAISE EXCEPTION 'unknown code answered'; END IF;
END $$;
RESET ROLE;

-- Unverified email cannot enroll or be counted.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000002'); SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.network_org_enroll('employer','Unverified Co',25,NULL,NULL,NULL,true,'v1'); RAISE EXCEPTION 'unverified enrolled'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM public.network_orgs; RAISE EXCEPTION 'signed-in read orgs directly'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- Verified contact: employer only, exact headcount of 10 or more, authorization required, name and role optional, always pending, repeat makes no second row.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000005'); SET LOCAL ROLE authenticated;
DO $$ DECLARE a uuid; b uuid; m jsonb; BEGIN
 BEGIN PERFORM public.network_org_enroll('lender','Synthetic Credit Union',NULL,NULL,NULL,'https://apply.synthetic-cu.example/auto',true,'v1'); RAISE EXCEPTION 'lender enrolled while locked'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_org_enroll('employer','Small Co',9,NULL,NULL,NULL,true,'v1'); RAISE EXCEPTION 'nine employees enrolled'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_org_enroll('employer','No Count Co',NULL,NULL,NULL,NULL,true,'v1'); RAISE EXCEPTION 'no headcount enrolled'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_org_enroll('employer','No Attest Co',25,NULL,NULL,NULL,false,'v1'); RAISE EXCEPTION 'enrolled without authorization'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN PERFORM public.network_org_enroll('employer','X',25,NULL,NULL,NULL,true,'v1'); RAISE EXCEPTION 'one-letter name'; EXCEPTION WHEN check_violation THEN NULL; END;
 a := public.network_org_enroll('employer','Synthetic Employer',137,NULL,'  ','https://ignored.example',true,'v1');
 b := public.network_org_enroll('employer',' synthetic EMPLOYER ',900,'A Person','HR',NULL,true,'v1');
 IF a <> b THEN RAISE EXCEPTION 'repeat enrollment made a second organization'; END IF;
 m := public.network_org_mine();
 IF jsonb_array_length(m) <> 1 OR m->0->>'status' <> 'pending' OR m->0->>'code' IS NOT NULL OR (m->0->>'employee_count')::int <> 137 THEN RAISE EXCEPTION 'own pending view wrong: %', m; END IF;
 BEGIN PERFORM public.network_org_review(a, 'approve'); RAISE EXCEPTION 'contact approved their own organization'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_org_queue(); RAISE EXCEPTION 'contact read the admin numbers'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fx.org', a::text, false);
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT contact_name IS NOT NULL OR contact_role IS NOT NULL OR apply_url IS NOT NULL FROM public.network_orgs WHERE id = current_setting('fx.org')::uuid) THEN RAISE EXCEPTION 'optional fields were filled in'; END IF; END $$;
-- A second contact reports the same company with a different headcount.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000006'); SET LOCAL ROLE authenticated;
SELECT set_config('fx.dup', public.network_org_enroll('employer','SYNTHETIC EMPLOYER',150,NULL,NULL,NULL,true,'v1')::text, false);
SELECT set_config('fx.two', public.network_org_enroll('employer','Second Synthetic Co',40,NULL,NULL,NULL,true,'v1')::text, false);
RESET ROLE;

-- Administrator: two-step verification required. Zero data reads as zero.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000011'); SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.network_org_queue(); RAISE EXCEPTION 'admin without two-step read numbers'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.network_org_review(current_setting('fx.org')::uuid, 'approve'); RAISE EXCEPTION 'admin without two-step approved'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000011','aal2'); SET LOCAL ROLE authenticated;
DO $$ DECLARE q jsonb := public.network_org_queue(); r jsonb; BEGIN
 IF q->'totals' <> '{"pending":3,"approved":0,"reach":0,"attributed":0}'::jsonb THEN RAISE EXCEPTION 'pending totals wrong: %', q->'totals'; END IF;
 IF jsonb_array_length(q->'orgs') <> 3 OR q->'orgs' @> '[{"status":"approved"}]' OR (q->'orgs')::text LIKE '%"code": "%' THEN RAISE EXCEPTION 'queue wrong: %', q; END IF;
 SELECT e INTO r FROM jsonb_array_elements(q->'orgs') e WHERE e->>'id' = current_setting('fx.org');
 IF r->>'contact_email' <> 'hr@fixture.invalid' OR (r->>'employee_count')::int <> 137 OR (r->>'same_name')::int <> 1 THEN RAISE EXCEPTION 'row wrong: %', r; END IF;
 PERFORM public.network_org_review(current_setting('fx.org')::uuid, 'approve'); PERFORM public.network_org_review(current_setting('fx.dup')::uuid, 'approve'); PERFORM public.network_org_review(current_setting('fx.two')::uuid, 'approve');
 q := public.network_org_queue();
 -- Same company approved twice counts once, with its largest reported headcount: 150 + 40.
 IF q->'totals' <> '{"pending":0,"approved":2,"reach":190,"attributed":0}'::jsonb THEN RAISE EXCEPTION 'approved totals wrong: %', q->'totals'; END IF;
END $$;
RESET ROLE;
SELECT set_config('fx.code', (SELECT code FROM public.network_orgs WHERE id = current_setting('fx.org')::uuid), false);
DO $$ BEGIN IF (SELECT count(*) FROM public.audit_events WHERE action = 'network.org_approve') <> 3 THEN RAISE EXCEPTION 'approval not audited'; END IF; END $$;
SET LOCAL ROLE anon;
DO $$ DECLARE i jsonb := public.network_code_info(current_setting('fx.code')); BEGIN
 IF i->>'name' <> 'Synthetic Employer' OR i->>'kind' <> 'employer' OR i->>'apply_url' IS NOT NULL OR i::text LIKE '%fixture.invalid%' THEN RAISE EXCEPTION 'code info wrong: %', i; END IF;
 BEGIN PERFORM public.network_attribute(current_setting('fx.code')); RAISE EXCEPTION 'signed-out visitor was counted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- Attribution: verified shopper only, once, first link wins; the contact's own test click is not counted.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000002'); SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.network_attribute(current_setting('fx.code')); RAISE EXCEPTION 'unverified visitor was counted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000005'); SET LOCAL ROLE authenticated;
SELECT public.network_attribute(current_setting('fx.code'));
RESET ROLE;
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000001'); SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF NOT public.network_attribute(current_setting('fx.code')) OR NOT public.network_attribute(current_setting('fx.code')) OR public.network_attribute('00000000000000000000') THEN RAISE EXCEPTION 'attribution wrong'; END IF;
 PERFORM public.network_attribute((SELECT 'x')); 
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM public.network_attributions) <> 1 THEN RAISE EXCEPTION 'attribution count wrong'; END IF; END $$;

-- Employer view: totals only, withheld under five, never an identity.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000005'); SET LOCAL ROLE authenticated;
DO $$ DECLARE m jsonb := public.network_org_mine(); BEGIN
 IF m->0->>'signups' IS NOT NULL OR m::text ~* 'shopper@|50000000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'employer view exposes a small group or an identity: %', m; END IF;
 IF m->0->>'code' <> current_setting('fx.code') OR m->0->>'status' <> 'approved' THEN RAISE EXCEPTION 'approved contact missing their link code'; END IF; END $$;
RESET ROLE;
INSERT INTO public.network_attributions(user_id, org_id) SELECT gen_random_uuid(), current_setting('fx.org')::uuid FROM generate_series(1, 5);
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000005'); SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (public.network_org_mine()->0->>'signups')::int <> 6 THEN RAISE EXCEPTION 'aggregate total wrong'; END IF; END $$;
RESET ROLE;

-- Administrator numbers, then revoke: link stops, the company leaves the approved totals, earlier verified accounts stay counted.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000011','aal2'); SET LOCAL ROLE authenticated;
DO $$ DECLARE q jsonb := public.network_org_queue(); BEGIN
 IF q->'totals' <> '{"pending":0,"approved":2,"reach":190,"attributed":6}'::jsonb OR q::text ~* 'shopper@' THEN RAISE EXCEPTION 'admin totals wrong: %', q->'totals'; END IF;
 IF (SELECT (e->>'attributed')::int FROM jsonb_array_elements(q->'orgs') e WHERE e->>'id' = current_setting('fx.org')) <> 6 THEN RAISE EXCEPTION 'row attributed wrong'; END IF;
 PERFORM public.network_org_review(current_setting('fx.org')::uuid, 'revoke'); PERFORM public.network_org_review(current_setting('fx.dup')::uuid, 'revoke');
 q := public.network_org_queue();
 IF q->'totals' <> '{"pending":0,"approved":1,"reach":40,"attributed":6}'::jsonb THEN RAISE EXCEPTION 'totals after revoke wrong: %', q->'totals'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN IF public.network_code_info(current_setting('fx.code')) IS NOT NULL THEN RAISE EXCEPTION 'revoked link still works'; END IF; END $$;
RESET ROLE;
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000003'); SET LOCAL ROLE authenticated;
DO $$ BEGIN IF public.network_attribute(current_setting('fx.code')) THEN RAISE EXCEPTION 'revoked link counted a shopper'; END IF; END $$;
RESET ROLE;
SELECT 'employer enrollment fixture passed';
ROLLBACK;
