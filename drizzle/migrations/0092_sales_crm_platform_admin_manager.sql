CREATE OR REPLACE FUNCTION public.platform_require_admin()
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'platform_admin') THEN
  RAISE EXCEPTION 'Platform administrator role required' USING ERRCODE='42501';
 END IF;
 IF coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' THEN
  RAISE EXCEPTION 'Two-step verification required for platform administration' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END $function$;

-- Explicit grant wins; otherwise the CURRENT caller gets implicit manager only when platform_admin AND aal2 session.
CREATE OR REPLACE FUNCTION public.diq_sales_role(_uid uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT coalesce(
    (SELECT role FROM public.diq_sales_staff WHERE user_id=_uid AND active),
    CASE WHEN _uid IS NOT NULL AND _uid = auth.uid()
          AND public.has_role(_uid,'platform_admin')
          AND coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
         THEN 'manager' END)
$$;

CREATE OR REPLACE FUNCTION public.diq_sales_directory()
 RETURNS TABLE(user_id uuid, email text, role text, active boolean)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF public.diq_sales_role(auth.uid()) IS NULL AND NOT public.has_role(auth.uid(),'platform_admin') THEN
    RAISE EXCEPTION 'DealerIQ Sales access required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
    SELECT s.user_id, s.email, s.role, s.active FROM public.diq_sales_staff s
      WHERE s.active OR public.has_role(auth.uid(),'platform_admin')
    UNION ALL
    SELECT u.id, u.email::text, 'manager'::text, true FROM auth.users u
      WHERE u.id = auth.uid() AND public.diq_sales_role(auth.uid()) = 'manager'
        AND NOT EXISTS (SELECT 1 FROM public.diq_sales_staff s2 WHERE s2.user_id = u.id)
    ORDER BY 2;
END $function$;