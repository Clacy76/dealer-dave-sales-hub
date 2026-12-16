-- Partial inventory file: when the received file ends inside one unfinished final row, an editor may explicitly import the complete rows only.
-- This entry point can only add and update. It has no "complete list" mode, so vehicles absent from the file are never flagged, hidden or removed.
CREATE FUNCTION public.commit_inventory_import_partial(_dealership_id uuid, _location_id uuid, _file_name text, _file_sha256 text, _mapping jsonb,
  _rows jsonb, _errors jsonb, _total_rows integer, _skipped_rows integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _import uuid; _flagged int;
BEGIN
  IF _skipped_rows IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'A partial import may skip only the one unfinished final row'; END IF;
  IF coalesce(jsonb_array_length(_rows), 0) = 0 THEN RAISE EXCEPTION 'No complete rows to import'; END IF;
  -- Authorization, matching, conflicts and manual overrides are the standard importer's, always in add-and-update mode.
  _import := public.commit_inventory_import(_dealership_id, _location_id, _file_name, _file_sha256, 'upsert', _mapping, _rows, _errors, _total_rows);
  SELECT missing_flagged_count INTO _flagged FROM public.inventory_imports WHERE id = _import;
  IF coalesce(_flagged, 0) <> 0 THEN RAISE EXCEPTION 'Partial import must not flag missing vehicles; nothing was changed'; END IF;
  UPDATE public.inventory_imports
     SET warning = concat_ws(' ', 'Partial file: the unfinished final row was skipped (1 row not imported). Add & update only; vehicles not in the file were left unchanged.', warning)
   WHERE id = _import;
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (_dealership_id, auth.uid(), 'inventory.import_partial', 'inventory_import', _import, jsonb_build_object('file', _file_name, 'skipped_final_rows', 1, 'complete_rows', _total_rows));
  RETURN _import;
END $$;
REVOKE ALL ON FUNCTION public.commit_inventory_import_partial(uuid, uuid, text, text, jsonb, jsonb, jsonb, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.commit_inventory_import_partial(uuid, uuid, text, text, jsonb, jsonb, jsonb, integer, integer) TO authenticated, service_role;
