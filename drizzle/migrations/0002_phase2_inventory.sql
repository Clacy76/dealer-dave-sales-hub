CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  public_token text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  vin text,
  stock_number text,
  source text NOT NULL DEFAULT 'manual',
  source_key text,
  year int CHECK (year IS NULL OR year BETWEEN 1900 AND 2100),
  make text,
  model text,
  trim_level text,
  body_style text,
  exterior_color text,
  interior_color text,
  mileage int CHECK (mileage IS NULL OR mileage >= 0),
  price numeric(12,2) CHECK (price IS NULL OR price >= 0),
  msrp numeric(12,2) CHECK (msrp IS NULL OR msrp >= 0),
  condition text NOT NULL DEFAULT 'used' CHECK (condition IN ('new','used','cpo')),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available','pending','sold','in_transit','hidden')),
  engine text,
  transmission text,
  drivetrain text,
  fuel_type text,
  description text,
  specs_verified boolean NOT NULL DEFAULT false,
  public_visible boolean NOT NULL DEFAULT false,
  manual_overrides text[] NOT NULL DEFAULT '{}',
  source_updated_at timestamptz,
  last_import_id uuid,
  last_seen_at timestamptz,
  missing_since timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vehicles_identity CHECK (vin IS NOT NULL OR stock_number IS NOT NULL)
);
CREATE UNIQUE INDEX vehicles_dealer_vin ON public.vehicles(dealership_id, vin) WHERE vin IS NOT NULL;
CREATE UNIQUE INDEX vehicles_dealer_stock ON public.vehicles(dealership_id, stock_number) WHERE stock_number IS NOT NULL;
CREATE INDEX vehicles_dealer_status ON public.vehicles(dealership_id, status);

CREATE TABLE public.vehicle_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  position int NOT NULL DEFAULT 0,
  approved boolean NOT NULL DEFAULT false,
  caption text,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vehicle_photos_vehicle ON public.vehicle_photos(vehicle_id, position);

CREATE TABLE public.inventory_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'csv',
  file_name text,
  file_sha256 text,
  mode text NOT NULL CHECK (mode IN ('upsert','snapshot')),
  status text NOT NULL CHECK (status IN ('committed','rejected')),
  mapping jsonb NOT NULL DEFAULT '{}',
  total_rows int NOT NULL DEFAULT 0,
  valid_rows int NOT NULL DEFAULT 0,
  error_rows int NOT NULL DEFAULT 0,
  created_count int NOT NULL DEFAULT 0,
  updated_count int NOT NULL DEFAULT 0,
  unchanged_count int NOT NULL DEFAULT 0,
  conflict_count int NOT NULL DEFAULT 0,
  missing_flagged_count int NOT NULL DEFAULT 0,
  warning text,
  errors jsonb NOT NULL DEFAULT '[]',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.inventory_conflicts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES public.inventory_imports(id) ON DELETE CASCADE,
  kind text NOT NULL,
  row_number int,
  row_data jsonb NOT NULL DEFAULT '{}',
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  other_vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.vehicles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vehicle_photos TO authenticated;
GRANT SELECT ON public.inventory_imports TO authenticated;
GRANT SELECT, UPDATE ON public.inventory_conflicts TO authenticated;
GRANT ALL ON public.vehicles, public.vehicle_photos, public.inventory_imports, public.inventory_conflicts TO service_role;

ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_conflicts ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_edit_inventory(_user_id uuid, _dealership_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_dealership_role(_user_id, _dealership_id, ARRAY['owner','sales_manager','inventory_staff']::public.dealership_role[])
$$;

CREATE POLICY "vehicles members read" ON public.vehicles FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "vehicles editors insert" ON public.vehicles FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_inventory(auth.uid(), dealership_id) AND created_by = auth.uid());
CREATE POLICY "vehicles editors update" ON public.vehicles FOR UPDATE TO authenticated
  USING (public.can_edit_inventory(auth.uid(), dealership_id))
  WITH CHECK (public.can_edit_inventory(auth.uid(), dealership_id));

CREATE POLICY "photos members read" ON public.vehicle_photos FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "photos editors write" ON public.vehicle_photos FOR ALL TO authenticated
  USING (public.can_edit_inventory(auth.uid(), dealership_id))
  WITH CHECK (public.can_edit_inventory(auth.uid(), dealership_id)
    AND EXISTS (SELECT 1 FROM public.vehicles v WHERE v.id = vehicle_id AND v.dealership_id = vehicle_photos.dealership_id));

CREATE POLICY "imports editors read" ON public.inventory_imports FOR SELECT TO authenticated
  USING (public.can_edit_inventory(auth.uid(), dealership_id) OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "conflicts editors read" ON public.inventory_conflicts FOR SELECT TO authenticated
  USING (public.can_edit_inventory(auth.uid(), dealership_id));
CREATE POLICY "conflicts editors update" ON public.inventory_conflicts FOR UPDATE TO authenticated
  USING (public.can_edit_inventory(auth.uid(), dealership_id))
  WITH CHECK (public.can_edit_inventory(auth.uid(), dealership_id));

-- Normalize identity, protect permanent identifiers, keep location inside the dealership
CREATE OR REPLACE FUNCTION public.vehicles_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.vin := upper(nullif(btrim(NEW.vin), ''));
  NEW.stock_number := upper(nullif(btrim(NEW.stock_number), ''));
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id OR NEW.public_token <> OLD.public_token OR NEW.dealership_id <> OLD.dealership_id THEN
      RAISE EXCEPTION 'Permanent vehicle identifiers cannot change';
    END IF;
  END IF;
  IF NEW.location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.locations l WHERE l.id = NEW.location_id AND l.dealership_id = NEW.dealership_id) THEN
    RAISE EXCEPTION 'Location does not belong to this dealership';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER vehicles_guard BEFORE INSERT OR UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_guard();

CREATE OR REPLACE FUNCTION public.commit_inventory_import(
  _dealership_id uuid, _location_id uuid, _file_name text, _file_sha256 text, _mode text,
  _mapping jsonb, _rows jsonb, _errors jsonb, _total_rows int)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _import uuid;
  _allowed text[] := ARRAY['vin','stock_number','source_key','year','make','model','trim_level','body_style',
    'exterior_color','interior_color','mileage','price','msrp','condition','status','engine','transmission',
    'drivetrain','fuel_type','description','source_updated_at'];
  _item jsonb; _ord bigint; _rn int; _patch jsonb; _existing jsonb;
  _vin text; _stock text;
  _by_vin public.vehicles; _by_stock public.vehicles; _target public.vehicles;
  _seen_vin text[] := '{}'; _seen_stock text[] := '{}';
  _created int := 0; _updated int := 0; _unchanged int := 0; _conflicts int := 0; _flagged int := 0;
  _errs jsonb := coalesce(_errors, '[]'::jsonb);
  _valid int := coalesce(jsonb_array_length(_rows), 0);
  _changed boolean; _active int; _seen int; _warning text;
BEGIN
  IF _uid IS NULL OR NOT public.can_edit_inventory(_uid, _dealership_id) THEN
    RAISE EXCEPTION 'Not authorized to import inventory' USING ERRCODE = '42501';
  END IF;
  IF _mode NOT IN ('upsert','snapshot') THEN RAISE EXCEPTION 'Invalid import mode'; END IF;
  IF _valid > 5000 THEN RAISE EXCEPTION 'Import limited to 5000 rows per file'; END IF;
  IF _location_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.locations WHERE id = _location_id AND dealership_id = _dealership_id) THEN
    RAISE EXCEPTION 'Location does not belong to this dealership';
  END IF;

  INSERT INTO public.inventory_imports(dealership_id, location_id, file_name, file_sha256, mode, status, mapping,
    total_rows, valid_rows, error_rows, errors, created_by)
  VALUES (_dealership_id, _location_id, _file_name, _file_sha256, _mode,
    CASE WHEN _valid = 0 THEN 'rejected' ELSE 'committed' END, coalesce(_mapping, '{}'),
    coalesce(_total_rows, 0), _valid, jsonb_array_length(_errs), _errs, _uid)
  RETURNING id INTO _import;

  IF _valid = 0 THEN
    UPDATE public.inventory_imports SET warning = 'No valid rows. Nothing was changed.' WHERE id = _import;
    INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (_dealership_id, _uid, 'inventory.import_rejected', 'inventory_import', _import, jsonb_build_object('file', _file_name));
    RETURN _import;
  END IF;

  FOR _item, _ord IN SELECT value, ordinality FROM jsonb_array_elements(_rows) WITH ORDINALITY LOOP
    _rn := coalesce((_item->>'row_number')::int, _ord::int);
    SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb) INTO _patch
    FROM jsonb_each(coalesce(_item->'data', '{}'::jsonb))
    WHERE key = ANY(_allowed) AND value <> 'null'::jsonb AND value <> '""'::jsonb
      AND NOT (key = 'status' AND value #>> '{}' NOT IN ('available','pending','sold','in_transit','hidden'))
      AND NOT (key = 'condition' AND value #>> '{}' NOT IN ('new','used','cpo'));
    _vin := upper(nullif(btrim(_patch->>'vin'), ''));
    _stock := upper(nullif(btrim(_patch->>'stock_number'), ''));
    IF _vin IS NOT NULL THEN _patch := jsonb_set(_patch, '{vin}', to_jsonb(_vin)); END IF;
    IF _stock IS NOT NULL THEN _patch := jsonb_set(_patch, '{stock_number}', to_jsonb(_stock)); END IF;

    IF _vin IS NULL AND _stock IS NULL THEN
      _errs := _errs || jsonb_build_array(jsonb_build_object('row', _rn, 'field', 'vin', 'message', 'Row needs a VIN or stock number'));
      CONTINUE;
    END IF;

    IF (_vin IS NOT NULL AND _vin = ANY(_seen_vin)) OR (_stock IS NOT NULL AND _stock = ANY(_seen_stock)) THEN
      INSERT INTO public.inventory_conflicts(dealership_id, import_id, kind, row_number, row_data)
      VALUES (_dealership_id, _import, 'duplicate_in_file', _rn, _patch);
      _conflicts := _conflicts + 1; CONTINUE;
    END IF;
    IF _vin IS NOT NULL THEN _seen_vin := _seen_vin || _vin; END IF;
    IF _stock IS NOT NULL THEN _seen_stock := _seen_stock || _stock; END IF;

    _by_vin := NULL; _by_stock := NULL;
    IF _vin IS NOT NULL THEN SELECT * INTO _by_vin FROM public.vehicles WHERE dealership_id = _dealership_id AND vin = _vin; END IF;
    IF _stock IS NOT NULL THEN SELECT * INTO _by_stock FROM public.vehicles WHERE dealership_id = _dealership_id AND stock_number = _stock; END IF;

    IF _by_vin.id IS NOT NULL AND _by_stock.id IS NOT NULL AND _by_vin.id <> _by_stock.id THEN
      INSERT INTO public.inventory_conflicts(dealership_id, import_id, kind, row_number, row_data, vehicle_id, other_vehicle_id)
      VALUES (_dealership_id, _import, 'vin_stock_mismatch', _rn, _patch, _by_vin.id, _by_stock.id);
      _conflicts := _conflicts + 1; CONTINUE;
    END IF;
    IF _by_vin.id IS NULL AND _by_stock.id IS NOT NULL AND _by_stock.vin IS NOT NULL AND _vin IS NOT NULL AND _by_stock.vin <> _vin THEN
      INSERT INTO public.inventory_conflicts(dealership_id, import_id, kind, row_number, row_data, vehicle_id)
      VALUES (_dealership_id, _import, 'stock_number_has_different_vin', _rn, _patch, _by_stock.id);
      _conflicts := _conflicts + 1; CONTINUE;
    END IF;

    IF _by_vin.id IS NOT NULL THEN _target := _by_vin; ELSE _target := _by_stock; END IF;

    IF _target.id IS NULL THEN
      INSERT INTO public.vehicles(dealership_id, location_id, source, vin, stock_number, source_key, year, make, model,
        trim_level, body_style, exterior_color, interior_color, mileage, price, msrp, condition, status, engine,
        transmission, drivetrain, fuel_type, description, source_updated_at, last_import_id, last_seen_at, created_by)
      SELECT _dealership_id, _location_id, 'csv', r.vin, r.stock_number, r.source_key, r.year, r.make, r.model,
        r.trim_level, r.body_style, r.exterior_color, r.interior_color, r.mileage, r.price, r.msrp,
        coalesce(r.condition, 'used'), coalesce(r.status, 'available'), r.engine, r.transmission, r.drivetrain,
        r.fuel_type, r.description, r.source_updated_at, _import, now(), _uid
      FROM jsonb_populate_record(NULL::public.vehicles, _patch) r;
      _created := _created + 1;
    ELSE
      _patch := _patch - _target.manual_overrides;
      _existing := to_jsonb(_target);
      _changed := EXISTS (SELECT 1 FROM jsonb_each(_patch) e
                          WHERE e.key <> 'source_updated_at' AND _existing->e.key IS DISTINCT FROM e.value)
        OR (_patch ? 'source_updated_at' AND (_patch->>'source_updated_at')::timestamptz IS DISTINCT FROM _target.source_updated_at);
      IF _changed THEN
        UPDATE public.vehicles t SET vin = r.vin, stock_number = r.stock_number, source_key = r.source_key,
          year = r.year, make = r.make, model = r.model, trim_level = r.trim_level, body_style = r.body_style,
          exterior_color = r.exterior_color, interior_color = r.interior_color, mileage = r.mileage, price = r.price,
          msrp = r.msrp, condition = r.condition, status = r.status, engine = r.engine, transmission = r.transmission,
          drivetrain = r.drivetrain, fuel_type = r.fuel_type, description = r.description,
          source_updated_at = r.source_updated_at
        FROM jsonb_populate_record(_target, _patch) r WHERE t.id = _target.id;
        _updated := _updated + 1;
      ELSE
        _unchanged := _unchanged + 1;
      END IF;
      UPDATE public.vehicles SET last_import_id = _import, last_seen_at = now(), missing_since = NULL WHERE id = _target.id;
    END IF;
  END LOOP;

  _seen := _created + _updated + _unchanged;
  IF _mode = 'snapshot' THEN
    IF jsonb_array_length(_errs) > 0 OR _conflicts > 0 THEN
      _warning := 'Full snapshot had errors or conflicts, so vehicles missing from the file were not flagged.';
    ELSE
      SELECT count(*) INTO _active FROM public.vehicles
      WHERE dealership_id = _dealership_id AND source = 'csv' AND status <> 'sold'
        AND (_location_id IS NULL OR location_id = _location_id)
        AND last_import_id IS DISTINCT FROM _import;
      IF _active > 0 AND (_seen - _created) < (_seen - _created + _active) / 2.0 THEN
        _warning := format('File looks partial (%s missing of %s existing). Nothing was flagged.', _active, _seen - _created + _active);
      ELSE
        UPDATE public.vehicles SET missing_since = now()
        WHERE dealership_id = _dealership_id AND source = 'csv' AND status <> 'sold' AND missing_since IS NULL
          AND (_location_id IS NULL OR location_id = _location_id)
          AND last_import_id IS DISTINCT FROM _import;
        GET DIAGNOSTICS _flagged = ROW_COUNT;
      END IF;
    END IF;
  END IF;

  UPDATE public.inventory_imports SET created_count = _created, updated_count = _updated, unchanged_count = _unchanged,
    conflict_count = _conflicts, missing_flagged_count = _flagged, warning = _warning,
    errors = _errs, error_rows = jsonb_array_length(_errs)
  WHERE id = _import;

  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (_dealership_id, _uid, 'inventory.import_committed', 'inventory_import', _import,
    jsonb_build_object('file', _file_name, 'created', _created, 'updated', _updated, 'unchanged', _unchanged,
      'conflicts', _conflicts, 'flagged_missing', _flagged));
  RETURN _import;
END $$;
REVOKE ALL ON FUNCTION public.commit_inventory_import(uuid, uuid, text, text, text, jsonb, jsonb, jsonb, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.commit_inventory_import(uuid, uuid, text, text, text, jsonb, jsonb, jsonb, int) TO authenticated;

-- Private photo storage policies (bucket created separately): path = <dealership_id>/<vehicle_id>/<file>
CREATE POLICY "vehicle photos members read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'vehicle-photos' AND public.is_member(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "vehicle photos editors insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'vehicle-photos' AND public.can_edit_inventory(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "vehicle photos editors delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'vehicle-photos' AND public.can_edit_inventory(auth.uid(), ((storage.foldername(name))[1])::uuid));