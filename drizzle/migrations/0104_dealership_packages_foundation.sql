CREATE TABLE public.dealership_packages (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  package text NOT NULL DEFAULT 'premium' CHECK (package IN ('premium')),
  brand_key text NOT NULL DEFAULT 'dealeriq',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.dealership_packages IS 'Tenant package/brand. Missing row = premium. independent_base is intentionally not allowed by CHECK until server-side premium gating exists.';
GRANT SELECT ON public.dealership_packages TO authenticated;
GRANT ALL ON public.dealership_packages TO service_role;
ALTER TABLE public.dealership_packages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Platform admins read packages" ON public.dealership_packages FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'platform_admin'));
CREATE OR REPLACE FUNCTION public.dealership_package(_dealership_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT package FROM public.dealership_packages WHERE dealership_id = _dealership_id), 'premium')
$$;
REVOKE EXECUTE ON FUNCTION public.dealership_package(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.dealership_package(uuid) TO authenticated, service_role;