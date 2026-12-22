-- Disposable local PostgreSQL only. Extra stand-ins (on top of the support, lead-delete, lot-traffic and garage setups) for what the marketplace network proposal reads.
ALTER TABLE public.vehicles ADD COLUMN public_visible boolean NOT NULL DEFAULT true, ADD COLUMN price numeric;
CREATE FUNCTION public.platform_require_admin() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'platform_admin') THEN RAISE EXCEPTION 'Platform administrator role required' USING ERRCODE='42501'; END IF;
 IF coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' THEN RAISE EXCEPTION 'Two-step verification required for platform administration' USING ERRCODE='42501'; END IF;
 RETURN auth.uid();
END $$;
