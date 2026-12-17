DO $do$
DECLARE f record; def text; changed int := 0;
  rules text[][] := ARRAY[
    ARRAY['dave_qr_hiline_start', ' AND active AND role = any(public.dealership_role_group(''manager'')) ORDER BY CASE', ' AND active AND NOT platform_granted AND role = any(public.dealership_role_group(''manager'')) ORDER BY CASE'],
    ARRAY['dave_qr_submit_legacy', ' AND active AND role = any(public.dealership_role_group(''manager'')) ORDER BY CASE', ' AND active AND NOT platform_granted AND role = any(public.dealership_role_group(''manager'')) ORDER BY CASE'],
    ARRAY['lot_guest_attach', ' AND active AND role = any(public.dealership_role_group(''manager'')) ORDER BY CASE', ' AND active AND NOT platform_granted AND role = any(public.dealership_role_group(''manager'')) ORDER BY CASE'],
    ARRAY['game_plan_publish', 'FROM public.memberships WHERE dealership_id=p.dealership_id AND active GROUP BY user_id', 'FROM public.memberships WHERE dealership_id=p.dealership_id AND active AND NOT platform_granted GROUP BY user_id'],
    ARRAY['staff_call_meeting', 'FROM public.memberships WHERE dealership_id=_d AND active GROUP BY user_id', 'FROM public.memberships WHERE dealership_id=_d AND active AND NOT platform_granted GROUP BY user_id'],
    ARRAY['renquest_metrics', 'FROM public.memberships WHERE active)', 'FROM public.memberships WHERE active AND NOT platform_granted)'],
    ARRAY['platform_dealership_directory', 'm.dealership_id=d.id AND m.active)', 'm.dealership_id=d.id AND m.active AND NOT m.platform_granted)'],
    ARRAY['staff_active', 'EXISTS(SELECT 1 FROM public.memberships WHERE dealership_id=_d AND user_id=_u AND active)', 'public.is_member(_u,_d)']
  ];
  i int;
BEGIN
  FOR i IN 1..array_length(rules, 1) LOOP
    changed := 0;
    FOR f IN SELECT p.oid FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname = rules[i][1] LOOP
      def := pg_get_functiondef(f.oid);
      IF position(rules[i][3] in def) > 0 THEN changed := changed + 1; CONTINUE; END IF;
      IF position(rules[i][2] in def) > 0 THEN
        EXECUTE replace(def, rules[i][2], rules[i][3]);
        changed := changed + 1;
      END IF;
    END LOOP;
    IF changed = 0 THEN RAISE EXCEPTION 'unexpected body for %', rules[i][1]; END IF;
  END LOOP;
END $do$;