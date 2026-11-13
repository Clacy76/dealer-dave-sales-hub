CREATE TABLE public.dealer_inspections (
  id uuid PRIMARY KEY,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  mode text NOT NULL DEFAULT 'inspect' CHECK (mode IN ('inspect','auction')),
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  trade_in_id uuid REFERENCES public.trade_in_submissions(id) ON DELETE SET NULL,
  acquisition_candidate boolean NOT NULL DEFAULT false,
  vin text NOT NULL DEFAULT '',
  vehicle jsonb NOT NULL DEFAULT '{}'::jsonb,
  photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  assessment jsonb,
  assessed_at timestamptz,
  auction jsonb,
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dealer_inspections TO authenticated;
GRANT ALL ON public.dealer_inspections TO service_role;
ALTER TABLE public.dealer_inspections ENABLE ROW LEVEL SECURITY;
CREATE INDEX dealer_inspections_dealer_idx ON public.dealer_inspections(dealership_id, updated_at DESC);

CREATE POLICY "members read dealer inspections" ON public.dealer_inspections FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY "members create own dealer inspections" ON public.dealer_inspections FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.is_member(auth.uid(), dealership_id));
CREATE POLICY "creator or manager updates dealer inspections" ON public.dealer_inspections FOR UPDATE TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) AND (created_by = auth.uid() OR public.is_dealer_manager(auth.uid(), dealership_id)))
  WITH CHECK (public.is_member(auth.uid(), dealership_id));
CREATE POLICY "creator or manager deletes dealer inspections" ON public.dealer_inspections FOR DELETE TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) AND (created_by = auth.uid() OR public.is_dealer_manager(auth.uid(), dealership_id)));

-- Links, owner and tenant are immutable-safe: linked vehicle/trade must belong to the same dealership.
CREATE OR REPLACE FUNCTION public.dealer_inspection_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.dealership_id <> OLD.dealership_id OR NEW.created_by <> OLD.created_by OR NEW.created_at <> OLD.created_at THEN
      RAISE EXCEPTION 'Inspection owner and dealership cannot change';
    END IF;
  END IF;
  IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM vehicles WHERE id = NEW.vehicle_id AND dealership_id = NEW.dealership_id) THEN
    RAISE EXCEPTION 'Vehicle is not in this dealership';
  END IF;
  IF NEW.trade_in_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM trade_in_submissions WHERE id = NEW.trade_in_id AND dealership_id = NEW.dealership_id) THEN
    RAISE EXCEPTION 'Trade-in is not in this dealership';
  END IF;
  IF jsonb_array_length(NEW.photos) > 40 THEN RAISE EXCEPTION 'Too many photos'; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER dealer_inspection_guard BEFORE INSERT OR UPDATE ON public.dealer_inspections FOR EACH ROW EXECUTE FUNCTION public.dealer_inspection_guard();

-- Private photos at <dealership_id>/<inspection_id>/<file>; members of that dealership only.
CREATE POLICY "dealer inspection photos read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'dealer-inspection-photos' AND public.is_member(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "dealer inspection photos insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dealer-inspection-photos' AND public.is_member(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "dealer inspection photos delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'dealer-inspection-photos' AND public.is_member(auth.uid(), ((storage.foldername(name))[1])::uuid));