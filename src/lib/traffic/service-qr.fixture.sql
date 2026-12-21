-- Runs only against the disposable local PostgreSQL created by tests/sql/service_qr_traffic_local_test.sh. Fixture data only; rolled back at the end.
BEGIN;
INSERT INTO public.dealerships(id,name) VALUES('10000000-0000-4000-8000-000000000001','Fixture Store One'),('10000000-0000-4000-8000-000000000002','Fixture Store Two');
INSERT INTO public.memberships(dealership_id,user_id,role,active) VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consultant',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','sales_manager',true),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner',true);
INSERT INTO public.vehicles(id,dealership_id,public_token) VALUES('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaa1');
INSERT INTO public.business_cards VALUES('80000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','cardtoken1',true);
INSERT INTO public.signage_signs(id,dealership_id,token,active,journey,config) VALUES
('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000001',true,'showroom','{"layout":"clay-cooley-tabletop"}'),
('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000002',true,'service','{"layout":"service-check-in"}'),
('70000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000003',true,'service','{"layout":"clay-cooley-service-lounge"}'),
('70000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000004',true,'service','{"layout":"service-pickup"}'),
('70000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000005',true,'service','{"layout":"service-pickup-postcard"}'),
('70000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000006',true,'service','{"layout":"<script>pickup_postcard"}'),
('70000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000007',false,'service','{"layout":"service-pickup-postcard"}'),
-- A showroom sign that merely carries a service layout stays showroom: the journey decides.
('70000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000001','c0000000000000000000000000000008',true,'showroom','{"layout":"service-pickup-postcard"}'),
('70000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000002','d0000000000000000000000000000001',true,'service','{"layout":"service-pickup-postcard"}');
INSERT INTO public.lot_guest_settings(dealership_id,mode,limits) VALUES('10000000-0000-4000-8000-000000000001','progressive','{"vehicle_qr":7,"showroom_qr":9,"lanyard_qr":11}');

SET LOCAL ROLE anon;
DO $$ DECLARE v jsonb; sh jsonb; a jsonb; b jsonb; c jsonb; p jsonb; x jsonb; o jsonb; l jsonb; BEGIN
 v := public.lot_guest_open('vehicle_qr','aaaaaaaaaaaaaaa1',NULL,NULL,'en');
 l := public.lot_guest_open('lanyard_qr','cardtoken1',NULL,NULL,'en');
 sh := public.lot_guest_open('showroom_qr','c0000000000000000000000000000001',NULL,NULL,'en');
 -- The browser only ever says "sign link". The sign makes it a service visit.
 a := public.lot_guest_open('showroom_qr','c0000000000000000000000000000002',NULL,NULL,'en');
 IF a->>'session' IS NULL OR (a->>'limit')::int <> 9 OR a->>'mode' <> 'progressive' THEN RAISE EXCEPTION 'service sign changed the guest gate: %', a; END IF;
 -- Reload, and the same link opened again off-site on the same phone: one visit, not two.
 b := public.lot_guest_open('showroom_qr','c0000000000000000000000000000002',a->>'session',a->>'device','en');
 IF (b->>'resumed')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'service reload was counted twice: %', b; END IF;
 -- A showroom visit is never continued as a service visit, and the reverse.
 c := public.lot_guest_open('showroom_qr','c0000000000000000000000000000003',sh->>'session',sh->>'device','en');
 IF (c->>'resumed')::boolean THEN RAISE EXCEPTION 'showroom visit absorbed a service scan'; END IF;
 x := public.lot_guest_open('showroom_qr','c0000000000000000000000000000001',a->>'session',a->>'device','en');
 IF (x->>'resumed')::boolean THEN RAISE EXCEPTION 'service visit absorbed a showroom scan'; END IF;
 PERFORM public.lot_guest_open('showroom_qr','c0000000000000000000000000000004',NULL,NULL,'en');
 p := public.lot_guest_open('showroom_qr','c0000000000000000000000000000005',NULL,NULL,'es');
 PERFORM public.lot_guest_open('showroom_qr','c0000000000000000000000000000006',NULL,NULL,'en');
 PERFORM public.lot_guest_open('showroom_qr','c0000000000000000000000000000008',NULL,NULL,'en');
 IF public.lot_guest_open('showroom_qr','c0000000000000000000000000000007',NULL,NULL,'en') IS NOT NULL THEN RAISE EXCEPTION 'inactive service sign opened a visit'; END IF;
 -- A browser cannot claim the service source itself, with a real token or not.
 IF public.lot_guest_open('service_qr','c0000000000000000000000000000001',NULL,NULL,'en') IS NOT NULL OR public.lot_guest_open('service_qr','c0000000000000000000000000000005',NULL,NULL,'en') IS NOT NULL THEN RAISE EXCEPTION 'browser claimed the service source'; END IF;
 o := public.lot_guest_open('showroom_qr','d0000000000000000000000000000001',p->>'session',p->>'device','en');
 IF (o->>'resumed')::boolean OR (o->>'visit')::int <> 1 THEN RAISE EXCEPTION 'service visit crossed stores: %', o; END IF;
 IF public.lot_guest_policy('showroom_qr','c0000000000000000000000000000005')->>'limit' <> '9' THEN RAISE EXCEPTION 'policy changed'; END IF;
 BEGIN PERFORM public.lot_service_placement('{}'::jsonb); RAISE EXCEPTION 'signed-out visitor reached the placement helper'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fx.a', a->>'session', false);
END $$;
RESET ROLE;
DO $$ DECLARE n jsonb; BEGIN
 SELECT jsonb_object_agg(source, c) INTO n FROM (SELECT source, count(*) c FROM public.lot_guest_sessions WHERE dealership_id='10000000-0000-4000-8000-000000000001' GROUP BY 1) q;
 -- showroom: sh, x and the showroom-journey sign carrying a service layout. service: check-in, lounge, cashier, postcard, unknown.
 IF n <> '{"vehicle_qr":1,"lanyard_qr":1,"showroom_qr":3,"service_qr":5}'::jsonb THEN RAISE EXCEPTION 'source counts wrong: %', n; END IF;
 SELECT jsonb_object_agg(coalesce(pl,'-'), c) INTO n FROM (SELECT e.detail->>'placement' pl, count(*) c FROM public.lot_guest_events e JOIN public.lot_guest_sessions s ON s.id=e.session_id WHERE e.kind='open' AND s.dealership_id='10000000-0000-4000-8000-000000000001' GROUP BY 1) q;
 IF n <> '{"-":5,"check_in":1,"lounge":1,"cashier_exit":1,"pickup_postcard":1,"unknown":1}'::jsonb THEN RAISE EXCEPTION 'placements wrong: %', n; END IF;
 IF (SELECT count(*) FROM public.lot_guest_events e JOIN public.lot_guest_sessions s ON s.id=e.session_id WHERE s.secret_hash = public.lot_guest_hash(current_setting('fx.a')) AND e.kind='open') <> 1 THEN RAISE EXCEPTION 'service reload duplicated the open event'; END IF;
 -- Existing sources keep their original open-event shape, and nothing about the request is stored for any source.
 IF EXISTS (SELECT 1 FROM public.lot_guest_events e JOIN public.lot_guest_sessions s ON s.id=e.session_id WHERE e.kind='open' AND s.source <> 'service_qr' AND (e.detail ? 'placement' OR e.detail->>'source' <> s.source)) THEN RAISE EXCEPTION 'existing open events changed'; END IF;
 IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name LIKE 'lot_guest_%' AND column_name IN ('ip','ip_address','user_agent','fingerprint','email','phone','name','gps','location')) THEN RAISE EXCEPTION 'personal column present'; END IF;
 IF EXISTS (SELECT 1 FROM public.notifications) OR EXISTS (SELECT 1 FROM public.customers) THEN RAISE EXCEPTION 'a scan sent an alert or created a lead'; END IF;
 -- Scan requests and chats on those signs (fixture rows): two postcard scans, one check-in scan, one showroom scan, one other-store scan; chats: one sent, one not, one test.
 INSERT INTO public.signage_scans(dealership_id,sign_id) VALUES
 ('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000005'),('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000005'),
 ('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002'),('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000009');
 INSERT INTO public.signage_scans(dealership_id,sign_id,scanned_at) VALUES('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000005', now() - interval '60 days');
 INSERT INTO public.dave_qr_chats(dealership_id,sign_id,test,conversation_id) VALUES
 ('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000005',false,gen_random_uuid()),('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000005',false,NULL),
 ('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000005',true,gen_random_uuid()),('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',false,gen_random_uuid()),
 ('10000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000009',false,gen_random_uuid());
END $$;

-- Salesperson: nothing. Manager of the store: the service block. Other store's owner: only their own.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001', true), set_config('request.jwt.claims','{"aal":"aal1"}', true);
DO $$ BEGIN
 BEGIN PERFORM public.lot_traffic_summary('10000000-0000-4000-8000-000000000001', NULL, NULL); RAISE EXCEPTION 'salesperson read the summary'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM public.lot_guest_sessions) <> 0 THEN RAISE EXCEPTION 'salesperson read visits'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002', true);
DO $$ DECLARE t jsonb; s jsonb; pc jsonb; BEGIN
 t := public.lot_traffic_summary('10000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '1 minute'); s := t->'service';
 IF (t->>'sessions')::int <> 10 OR t->'by_source' <> '{"vehicle_qr":1,"lanyard_qr":1,"showroom_qr":3,"service_qr":5}'::jsonb THEN RAISE EXCEPTION 'totals wrong: %', t; END IF;
 IF (s->>'scans')::int <> 3 OR (s->>'visits')::int <> 5 THEN RAISE EXCEPTION 'service totals wrong: %', s; END IF;
 SELECT e INTO pc FROM jsonb_array_elements(s->'by_placement') e WHERE e->>'placement' = 'pickup_postcard';
 IF pc <> '{"placement":"pickup_postcard","scans":2,"visits":1,"chats":2,"requests":1}'::jsonb THEN RAISE EXCEPTION 'postcard row wrong: %', pc; END IF;
 IF (SELECT array_agg(e->>'placement' ORDER BY e->>'placement') FROM jsonb_array_elements(s->'by_placement') e) <> ARRAY['cashier_exit','check_in','lounge','pickup_postcard','unknown'] THEN RAISE EXCEPTION 'placements wrong: %', s; END IF;
 BEGIN PERFORM public.lot_traffic_summary('10000000-0000-4000-8000-000000000002', NULL, NULL); RAISE EXCEPTION 'manager read another store'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS (SELECT 1 FROM public.lot_guest_sessions WHERE dealership_id <> '10000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'manager read another store visits'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003', true);
DO $$ DECLARE s jsonb; BEGIN
 s := public.lot_traffic_summary('10000000-0000-4000-8000-000000000002', now() - interval '1 day', now() + interval '1 minute')->'service';
 IF (s->>'scans')::int <> 1 OR (s->>'visits')::int <> 1 OR jsonb_array_length(s->'by_placement') <> 1 OR s->'by_placement'->0->>'requests' <> '1' THEN RAISE EXCEPTION 'other store sees wrong service data: %', s; END IF;
END $$;
RESET ROLE;
SELECT 'SERVICE QR TRAFFIC PASSED' AS result;
ROLLBACK;
