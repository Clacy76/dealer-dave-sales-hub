CREATE TABLE public.qr_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id),
  outcome text NOT NULL CHECK (outcome IN ('redirected','fallback')),
  source text CHECK (source IS NULL OR length(source) <= 40),
  consultant_ref text CHECK (consultant_ref IS NULL OR length(consultant_ref) <= 64),
  scanned_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX qr_scans_vehicle_idx ON public.qr_scans(vehicle_id, scanned_at DESC);
CREATE INDEX qr_scans_dealer_idx ON public.qr_scans(dealership_id, scanned_at DESC);
GRANT SELECT ON public.qr_scans TO authenticated;
GRANT ALL ON public.qr_scans TO service_role;
ALTER TABLE public.qr_scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own dealership scans" ON public.qr_scans FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) OR public.has_role(auth.uid(), 'platform_admin'));

-- Public permanent QR resolver: returns only a verified, dealer-matched destination, else a fallback.
CREATE OR REPLACE FUNCTION public.resolve_vehicle_qr(_token text, _source text DEFAULT NULL, _ref text DEFAULT NULL)
RETURNS TABLE(target_url text, vehicle_title text, dealership_name text, available boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v record; d record; c record; ok boolean := false; recent int;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-z0-9]{8,32}$' THEN RETURN; END IF;
  SELECT ve.id, ve.dealership_id, ve.year, ve.make, ve.model, ve.trim_level, ve.status, ve.public_visible, de.name AS dname
    INTO v FROM vehicles ve JOIN dealerships de ON de.id = ve.dealership_id WHERE ve.public_token = _token;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO c FROM print_connections WHERE dealership_id = v.dealership_id;
  SELECT * INTO d FROM vehicle_destinations WHERE vehicle_id = v.id AND dealership_id = v.dealership_id;
  IF c.dealership_id IS NOT NULL AND d.vehicle_id IS NOT NULL AND d.status = 'verified' AND d.verified_at IS NOT NULL
     AND d.external_dealer_id = c.external_dealer_id AND v.status <> 'sold'
     AND public.print_mapping_safe(v.dealership_id, d.external_vehicle_id, d.destination_url) THEN ok := true; END IF;
  -- light abuse guard: at most 30 recorded scans per vehicle per minute
  SELECT count(*) INTO recent FROM qr_scans WHERE vehicle_id = v.id AND scanned_at > now() - interval '1 minute';
  IF recent < 30 THEN
    INSERT INTO qr_scans(dealership_id, vehicle_id, outcome, source, consultant_ref)
    VALUES (v.dealership_id, v.id, CASE WHEN ok THEN 'redirected' ELSE 'fallback' END,
            left(nullif(regexp_replace(coalesce(_source,''), '[^a-zA-Z0-9_-]', '', 'g'), ''), 40),
            left(nullif(regexp_replace(coalesce(_ref,''), '[^a-zA-Z0-9_-]', '', 'g'), ''), 64));
  END IF;
  RETURN QUERY SELECT CASE WHEN ok THEN d.destination_url END,
    concat_ws(' ', v.year::text, v.make, v.model, v.trim_level), v.dname::text, (v.status <> 'sold');
END $$;
REVOKE ALL ON FUNCTION public.resolve_vehicle_qr(text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.resolve_vehicle_qr(text, text, text) TO anon, authenticated, service_role;