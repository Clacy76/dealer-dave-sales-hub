CREATE OR REPLACE FUNCTION public.platform_require_admin()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'platform_admin') THEN
  RAISE EXCEPTION 'Platform administrator role required' USING ERRCODE='42501';
 END IF;
 IF coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' THEN
  RAISE EXCEPTION 'Two-step verification required for platform administration' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END $function$;