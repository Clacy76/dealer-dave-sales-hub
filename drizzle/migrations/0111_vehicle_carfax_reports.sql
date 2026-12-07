CREATE TABLE public.vehicle_carfax_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  original_file_name text NOT NULL CHECK (char_length(original_file_name) BETWEEN 1 AND 255),
  file_size bigint NOT NULL CHECK (file_size BETWEEN 1 AND 20971520),
  mime_type text NOT NULL DEFAULT 'application/pdf' CHECK (mime_type = 'application/pdf'),
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX vehicle_carfax_reports_vehicle ON public.vehicle_carfax_reports(vehicle_id, created_at DESC);

GRANT SELECT, INSERT, DELETE ON public.vehicle_carfax_reports TO authenticated;
GRANT ALL ON public.vehicle_carfax_reports TO service_role;

ALTER TABLE public.vehicle_carfax_reports ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.vehicle_carfax_report_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  vehicle_dealership uuid;
  vehicle_condition text;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.id, NEW.dealership_id, NEW.vehicle_id, NEW.storage_path, NEW.uploaded_by, NEW.created_at)
    IS DISTINCT FROM (OLD.id, OLD.dealership_id, OLD.vehicle_id, OLD.storage_path, OLD.uploaded_by, OLD.created_at) THEN
    RAISE EXCEPTION 'CARFAX report identity and provenance are immutable';
  END IF;

  SELECT v.dealership_id, v.condition INTO vehicle_dealership, vehicle_condition
  FROM public.vehicles v WHERE v.id = NEW.vehicle_id;
  IF NOT FOUND OR vehicle_dealership IS DISTINCT FROM NEW.dealership_id THEN
    RAISE EXCEPTION 'CARFAX report must match a vehicle in the same dealership';
  END IF;
  IF vehicle_condition NOT IN ('used', 'cpo') THEN
    RAISE EXCEPTION 'CARFAX reports can only be attached to used or certified vehicles';
  END IF;
  IF NEW.storage_path <> NEW.dealership_id::text || '/' || NEW.vehicle_id::text || '/' || NEW.id::text || '.pdf' THEN
    RAISE EXCEPTION 'CARFAX report storage path does not match its vehicle';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER vehicle_carfax_report_guard
BEFORE INSERT OR UPDATE ON public.vehicle_carfax_reports
FOR EACH ROW EXECUTE FUNCTION public.vehicle_carfax_report_guard();

CREATE OR REPLACE FUNCTION public.vehicle_carfax_report_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (NEW.dealership_id, auth.uid(), 'vehicle.carfax_uploaded', 'vehicle', NEW.vehicle_id,
      jsonb_build_object('report_id', NEW.id, 'file_name', NEW.original_file_name, 'file_size', NEW.file_size));
    RETURN NEW;
  END IF;
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (OLD.dealership_id, auth.uid(), 'vehicle.carfax_deleted', 'vehicle', OLD.vehicle_id,
    jsonb_build_object('report_id', OLD.id, 'file_name', OLD.original_file_name));
  RETURN OLD;
END;
$$;

CREATE TRIGGER vehicle_carfax_report_audit
AFTER INSERT OR DELETE ON public.vehicle_carfax_reports
FOR EACH ROW EXECUTE FUNCTION public.vehicle_carfax_report_audit();

CREATE POLICY "carfax reports members read" ON public.vehicle_carfax_reports
FOR SELECT TO authenticated
USING (public.is_member(auth.uid(), dealership_id));

CREATE POLICY "carfax reports editors insert" ON public.vehicle_carfax_reports
FOR INSERT TO authenticated
WITH CHECK (
  public.can_edit_inventory(auth.uid(), dealership_id)
  AND uploaded_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.vehicles v
    WHERE v.id = vehicle_id AND v.dealership_id = vehicle_carfax_reports.dealership_id
      AND v.condition IN ('used', 'cpo')
  )
);

CREATE POLICY "carfax reports editors delete" ON public.vehicle_carfax_reports
FOR DELETE TO authenticated
USING (public.can_edit_inventory(auth.uid(), dealership_id));

CREATE POLICY "carfax report files members read" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'vehicle-carfax-reports'
  AND array_length(storage.foldername(name), 1) = 3
  AND public.is_member(auth.uid(), ((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "carfax report files editors insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'vehicle-carfax-reports'
  AND lower(storage.extension(name)) = 'pdf'
  AND array_length(storage.foldername(name), 1) = 3
  AND public.can_edit_inventory(auth.uid(), ((storage.foldername(name))[1])::uuid)
  AND EXISTS (
    SELECT 1 FROM public.vehicles v
    WHERE v.id = ((storage.foldername(name))[2])::uuid
      AND v.dealership_id = ((storage.foldername(name))[1])::uuid
      AND v.condition IN ('used', 'cpo')
  )
);

CREATE POLICY "carfax report files editors delete" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'vehicle-carfax-reports'
  AND array_length(storage.foldername(name), 1) = 3
  AND public.can_edit_inventory(auth.uid(), ((storage.foldername(name))[1])::uuid)
);