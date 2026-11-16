CREATE OR REPLACE FUNCTION public.dave_qr_context(_sign_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE s public.signage_signs; cfg public.dave_qr_settings; dl public.dealerships; nm text; BEGIN
 SELECT * INTO s FROM public.signage_signs WHERE token=_sign_token AND active AND _sign_token ~ '^[a-f0-9]{32}$'; IF s.id IS NULL THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.signage_destinations d WHERE d.id=s.destination_id AND d.dealership_id=s.dealership_id AND d.approved AND d.internal_dave AND d.kind='dave') THEN RETURN NULL; END IF;
 SELECT * INTO cfg FROM public.dave_qr_settings WHERE dealership_id=s.dealership_id AND enabled; IF cfg.dealership_id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO dl FROM public.dealerships WHERE id=s.dealership_id;
 SELECT nullif(btrim(v.config->>'displayName'),'') INTO nm FROM public.dave_agent_versions v WHERE v.dealership_id=s.dealership_id AND v.state='published' LIMIT 1;
 RETURN jsonb_build_object('dealer',dl.name,'logo',dl.logo_url,'assistant',left(coalesce(nm,'Dave'),40),'sign',s.name,'campaign',s.campaign,'placement',s.placement,'journey',s.journey,'test',cfg.test_only,'serviceTrade',cfg.service_trade_enabled AND s.journey='service','greeting',CASE WHEN s.journey='service' THEN cfg.service_script ELSE cfg.showroom_script END,'tradeScript',cfg.trade_script,'maxAgeHours',cfg.inventory_max_age_hours,'feedSuccess',(SELECT max(last_success_at) FROM public.feed_sources WHERE dealership_id=s.dealership_id AND status='active'));
 END $function$;