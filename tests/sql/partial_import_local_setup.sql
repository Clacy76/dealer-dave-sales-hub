-- Disposable local PostgreSQL only. Column-for-column stand-ins (generated from the live catalog, no data) for what commit_inventory_import touches,
-- plus the live function body as it stood on 2026-12-16, so the partial-import wrapper is tested against the real importer.
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role; GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
CREATE TABLE public.fixture_editors (user_id uuid, dealership_id uuid);
CREATE FUNCTION public.can_edit_inventory(_user_id uuid, _dealership_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.fixture_editors e WHERE e.user_id = _user_id AND e.dealership_id = _dealership_id) $$;
CREATE TABLE public.audit_events (id uuid DEFAULT gen_random_uuid(), dealership_id uuid, actor_id uuid, action text, entity text, entity_id uuid, details jsonb DEFAULT '{}'::jsonb, created_at timestamp with time zone DEFAULT now());
CREATE TABLE public.inventory_conflicts (id uuid DEFAULT gen_random_uuid(), dealership_id uuid, import_id uuid, kind text, row_number integer, row_data jsonb DEFAULT '{}'::jsonb, vehicle_id uuid, other_vehicle_id uuid, status text DEFAULT 'open'::text, resolved_by uuid, resolved_at timestamp with time zone, created_at timestamp with time zone DEFAULT now());
CREATE TABLE public.inventory_imports (id uuid DEFAULT gen_random_uuid(), dealership_id uuid, location_id uuid, source text DEFAULT 'csv'::text, file_name text, file_sha256 text, mode text, status text, mapping jsonb DEFAULT '{}'::jsonb, total_rows integer DEFAULT 0, valid_rows integer DEFAULT 0, error_rows integer DEFAULT 0, created_count integer DEFAULT 0, updated_count integer DEFAULT 0, unchanged_count integer DEFAULT 0, conflict_count integer DEFAULT 0, missing_flagged_count integer DEFAULT 0, warning text, errors jsonb DEFAULT '[]'::jsonb, created_by uuid, created_at timestamp with time zone DEFAULT now());
CREATE TABLE public.locations (id uuid DEFAULT gen_random_uuid(), dealership_id uuid, name text, address text, city text, state text, postal_code text, phone text, timezone text DEFAULT 'America/Chicago'::text, business_hours jsonb DEFAULT '{"fri": "9:00-19:00", "mon": "9:00-19:00", "sat": "9:00-18:00", "sun": "closed", "thu": "9:00-19:00", "tue": "9:00-19:00", "wed": "9:00-19:00"}'::jsonb, created_at timestamp with time zone DEFAULT now());
CREATE TABLE public.vehicles (id uuid DEFAULT gen_random_uuid(), dealership_id uuid, location_id uuid, public_token text, vin text, stock_number text, source text DEFAULT 'manual'::text, source_key text, year integer, make text, model text, trim_level text, body_style text, exterior_color text, interior_color text, mileage integer, price numeric(12,2), msrp numeric(12,2), condition text DEFAULT 'used'::text, status text DEFAULT 'available'::text, engine text, transmission text, drivetrain text, fuel_type text, description text, specs_verified boolean DEFAULT false, public_visible boolean DEFAULT false, manual_overrides text[] DEFAULT '{}'::text[], source_updated_at timestamp with time zone, last_import_id uuid, last_seen_at timestamp with time zone, missing_since timestamp with time zone, created_by uuid, created_at timestamp with time zone DEFAULT now(), updated_at timestamp with time zone DEFAULT now(), inventory_received_at timestamp with time zone, listed_options jsonb DEFAULT '[]'::jsonb, sticker_arrival_at timestamp with time zone, source_photo_urls text[] DEFAULT '{}'::text[]);
CREATE OR REPLACE FUNCTION public.commit_inventory_import(_dealership_id uuid, _location_id uuid, _file_name text, _file_sha256 text, _mode text, _mapping jsonb, _rows jsonb, _errors jsonb, _total_rows integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _import uuid;
  _allowed text[] := ARRAY['vin','stock_number','source_key','year','make','model','trim_level','body_style',
    'exterior_color','interior_color','mileage','price','msrp','condition','status','engine','transmission',
    'drivetrain','fuel_type','description','source_updated_at','source_photo_urls'];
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
      AND NOT (key = 'condition' AND value #>> '{}' NOT IN ('new','used','cpo'))
      AND NOT (key = 'source_photo_urls' AND (jsonb_typeof(value) <> 'array' OR jsonb_array_length(value) = 0 OR jsonb_array_length(value) > 100));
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
        transmission, drivetrain, fuel_type, description, source_updated_at, source_photo_urls, last_import_id, last_seen_at, created_by)
      SELECT _dealership_id, _location_id, 'csv', r.vin, r.stock_number, r.source_key, r.year, r.make, r.model,
        r.trim_level, r.body_style, r.exterior_color, r.interior_color, r.mileage, r.price, r.msrp,
        coalesce(r.condition, 'used'), coalesce(r.status, 'available'), r.engine, r.transmission, r.drivetrain,
        r.fuel_type, r.description, r.source_updated_at, coalesce(r.source_photo_urls, '{}'), _import, now(), _uid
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
          source_updated_at = r.source_updated_at, source_photo_urls = coalesce(r.source_photo_urls, '{}')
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
END $function$
;
