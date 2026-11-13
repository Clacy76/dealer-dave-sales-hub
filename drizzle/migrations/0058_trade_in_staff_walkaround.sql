ALTER TABLE public.trade_in_submissions ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'customer' CHECK (source IN ('customer','staff'));
ALTER TABLE public.trade_in_submissions ADD COLUMN IF NOT EXISTS captured_by uuid;

-- Uploads: shopper to an opted-in dealership, or active staff member to their own dealership (salesperson walkaround).
CREATE OR REPLACE FUNCTION public.trade_in_upload_allowed(_name text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND (storage.foldername(_name))[2] = auth.uid()::text
    AND _name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[a-z0-9_-]{1,40}\.jpg$'
    AND (EXISTS (SELECT 1 FROM public.dealerships d WHERE d.id::text = (storage.foldername(_name))[1] AND d.trade_in_intake_enabled)
         OR EXISTS (SELECT 1 FROM public.memberships m WHERE m.dealership_id::text = (storage.foldername(_name))[1] AND m.user_id = auth.uid() AND m.active))
    AND NOT EXISTS (SELECT 1 FROM public.trade_in_submissions s WHERE s.id::text = (storage.foldername(_name))[3])
$$;

CREATE OR REPLACE FUNCTION public.submit_trade_in_staff(_d uuid, _submission uuid, _contact jsonb, _vehicle jsonb, _disclosures jsonb, _notes jsonb, _shots jsonb, _photos text[], _consent_text text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); p text; mgrs uuid[];
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM memberships WHERE dealership_id = _d AND user_id = u AND active) THEN RAISE EXCEPTION 'Not a member of this dealership'; END IF;
  IF coalesce(length(_consent_text),0) < 40 THEN RAISE EXCEPTION 'Customer consent is required'; END IF;
  IF coalesce(array_length(_photos,1),0) < 1 OR array_length(_photos,1) > 40 THEN RAISE EXCEPTION 'Between 1 and 40 photos are required'; END IF;
  IF length(_contact::text) > 2000 OR length(_vehicle::text) > 4000 OR length(_disclosures::text) > 6000 OR length(coalesce(_notes::text,'')) > 20000 OR length(_shots::text) > 8000 THEN RAISE EXCEPTION 'Submission too large'; END IF;
  IF coalesce(_contact->>'name','') = '' OR (coalesce(_contact->>'phone','') = '' AND coalesce(_contact->>'email','') = '') THEN RAISE EXCEPTION 'Customer name and a phone or email are required'; END IF;
  FOREACH p IN ARRAY _photos LOOP
    IF p !~ ('^' || _d::text || '/' || u::text || '/' || _submission::text || '/[a-z0-9_-]{1,40}\.jpg$') THEN RAISE EXCEPTION 'Invalid photo path'; END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'trade-in-photos' AND o.name = p) THEN RAISE EXCEPTION 'Photo upload missing'; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM trade_in_submissions WHERE id = _submission) THEN RAISE EXCEPTION 'Already submitted'; END IF;
  IF (SELECT count(*) FROM trade_in_submissions WHERE captured_by = u AND created_at > now() - interval '1 day') >= 60 THEN RAISE EXCEPTION 'Daily walkaround limit reached'; END IF;
  INSERT INTO trade_in_submissions(id, dealership_id, consumer_user_id, contact, vehicle, disclosures, condition_notes, shots, photo_paths, consent_text, source, captured_by, assigned_to)
  VALUES (_submission, _d, u, _contact, _vehicle, _disclosures, _notes, _shots, _photos, _consent_text, 'staff', u, u);
  SELECT array_agg(m.user_id) INTO mgrs FROM memberships m WHERE m.dealership_id = _d AND m.active AND m.role IN ('owner','sales_manager') AND m.user_id <> u;
  IF mgrs IS NOT NULL THEN
    PERFORM alert_send(_d, mgrs, 'trade_in', 'high', 'Trade walkaround ready for appraisal',
      left(concat_ws(' ', _vehicle->>'year', _vehicle->>'make', _vehicle->>'model') || ' for ' || (_contact->>'name'), 200),
      '/d/' || _d::text || '/trade-ins', 'trade_in', _submission, 'trade_in:' || _submission::text);
  END IF;
  RETURN _submission;
END $$;
REVOKE ALL ON FUNCTION public.submit_trade_in_staff(uuid, uuid, jsonb, jsonb, jsonb, jsonb, jsonb, text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_trade_in_staff(uuid, uuid, jsonb, jsonb, jsonb, jsonb, jsonb, text[], text) TO authenticated;