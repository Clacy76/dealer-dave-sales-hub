-- Read-only checks; expected values are concrete, independent of existing configuration.
SELECT public.signage_origin_safe('https://dealer.example.com') = true AS public_origin_allowed;
SELECT public.signage_origin_safe('https://localhost') = false AS localhost_blocked;
SELECT public.signage_origin_safe('http://dealer.example.com') = false AS http_blocked;
SELECT public.signage_origin_safe('https://dealer.example.com:8443') = false AS custom_port_blocked;
SELECT public.signage_target_safe('00000000-0000-0000-0000-000000000000','https://evil.example.com/') = false AS unrelated_destination_blocked;
SELECT count(*)=0 AS malformed_token_empty FROM public.resolve_general_qr('../admin');
SELECT count(*)=5 AS all_signage_tables_present FROM pg_tables WHERE schemaname='public' AND tablename IN('signage_settings','signage_destinations','signage_signs','signage_scans','signage_jobs');