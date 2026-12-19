ALTER TABLE public.diq_sales_prospects
  ADD COLUMN company_type text NOT NULL DEFAULT 'dealership';
ALTER TABLE public.diq_sales_prospects
  ADD CONSTRAINT diq_sales_prospects_company_type_check
  CHECK (company_type = ANY (ARRAY['dealership','finance','warranty_fi','crm_dms','other_vendor']));

DROP FUNCTION public.diq_sales_open_directory_lead(text,text,text,text,text,text,text,text);

CREATE FUNCTION public.diq_sales_open_directory_lead(
  _store_name text, _address_line text, _city text, _state text, _phone text, _website text,
  _source_provider text, _source_reference text, _company_type text DEFAULT 'dealership'
)
 RETURNS TABLE(prospect_id uuid, already_exists boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _id uuid;
BEGIN
  IF _uid IS NULL OR public.diq_sales_role(_uid) IS NULL THEN
    RAISE EXCEPTION 'DealerIQ Sales access required' USING ERRCODE='42501';
  END IF;
  IF _source_provider <> 'google_maps' OR length(trim(_source_reference)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'A valid directory source reference is required' USING ERRCODE='22023';
  END IF;
  IF length(trim(_store_name)) NOT BETWEEN 1 AND 200 OR length(trim(_address_line)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Business name and address are required' USING ERRCODE='22023';
  END IF;
  IF _company_type IS NULL OR _company_type NOT IN ('dealership','finance','warranty_fi','crm_dms','other_vendor') THEN
    RAISE EXCEPTION 'A valid company type is required' USING ERRCODE='22023';
  END IF;

  SELECT p.id INTO _id FROM public.diq_sales_prospects p
    WHERE p.source_provider=_source_provider AND p.source_reference=_source_reference;
  IF FOUND THEN
    IF NOT (public.diq_sales_is_manager(_uid) OR EXISTS (
      SELECT 1 FROM public.diq_sales_prospects p WHERE p.id=_id
        AND (p.assigned_rep=_uid OR (p.assigned_rep IS NULL AND p.created_by=_uid))
    )) THEN
      RAISE EXCEPTION 'This business is already assigned to another sales rep' USING ERRCODE='42501';
    END IF;
    RETURN QUERY SELECT _id, true;
    RETURN;
  END IF;

  SELECT p.id INTO _id FROM public.diq_sales_prospects p
    WHERE lower(trim(p.store_name))=lower(trim(_store_name))
      AND p.address_line IS NOT NULL
      AND lower(trim(p.address_line))=lower(trim(_address_line))
      AND (public.diq_sales_is_manager(_uid) OR p.assigned_rep=_uid OR (p.assigned_rep IS NULL AND p.created_by=_uid))
    ORDER BY p.created_at LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT _id, true;
    RETURN;
  END IF;

  INSERT INTO public.diq_sales_prospects(
    store_name,address_line,city,state,phone,website,
    source_provider,source_reference,dealership_kind,company_type,
    assigned_rep,stage,created_by
  ) VALUES (
    trim(_store_name),trim(_address_line),nullif(trim(_city),''),nullif(trim(_state),''),
    nullif(trim(_phone),''),nullif(trim(_website),''),
    _source_provider,trim(_source_reference),'unknown',_company_type,
    _uid,'new',_uid
  ) RETURNING id INTO _id;
  RETURN QUERY SELECT _id, false;
EXCEPTION
  WHEN unique_violation THEN
    SELECT p.id INTO _id FROM public.diq_sales_prospects p
      WHERE p.source_provider=_source_provider AND p.source_reference=_source_reference;
    IF _id IS NULL OR NOT (public.diq_sales_is_manager(_uid) OR EXISTS (
      SELECT 1 FROM public.diq_sales_prospects p WHERE p.id=_id
        AND (p.assigned_rep=_uid OR (p.assigned_rep IS NULL AND p.created_by=_uid))
    )) THEN
      RAISE EXCEPTION 'This business is already assigned to another sales rep' USING ERRCODE='42501';
    END IF;
    RETURN QUERY SELECT _id, true;
END;
$function$;

REVOKE ALL ON FUNCTION public.diq_sales_open_directory_lead(text,text,text,text,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_open_directory_lead(text,text,text,text,text,text,text,text,text) TO authenticated, service_role;
COMMENT ON FUNCTION public.diq_sales_open_directory_lead(text,text,text,text,text,text,text,text,text) IS 'Authorized internal Sales CRM only: atomically reopens a caller-visible directory lead or creates one assigned to the caller, recording the searched company type on new leads. Public business fields only.';