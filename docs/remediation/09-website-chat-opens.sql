-- PROPOSAL ONLY (not applied). Website chat opens reuse the existing showroom-sign source events
-- (signage_scans): the website is another entrance to the same D.A.I.V.E. sign, conversation and CRM handoff.
-- Small additive extension: an entry type so a widget open is never counted as a scan, a vehicle-page flag,
-- and a random per-page-visit id for idempotent retries. No IP, email, URL, VIN or text.
ALTER TABLE public.signage_scans
  ADD COLUMN entry text NOT NULL DEFAULT 'scan' CHECK (entry IN ('scan','website_open')),
  ADD COLUMN has_vehicle boolean,
  ADD COLUMN visit_id uuid;
CREATE UNIQUE INDEX signage_scans_visit_once ON public.signage_scans(sign_id, visit_id) WHERE visit_id IS NOT NULL;
CREATE INDEX signage_scans_entry_day ON public.signage_scans(dealership_id, entry, scanned_at);

-- Existing sign scan counts keep meaning "scans" only.
CREATE OR REPLACE FUNCTION public.signage_counts(_dealer uuid) RETURNS TABLE(sign_id uuid,scans bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT s.id,count(q.id) FROM public.signage_signs s LEFT JOIN public.signage_scans q ON q.sign_id=s.id AND q.entry='scan' WHERE s.dealership_id=_dealer AND public.is_member(auth.uid(),_dealer) AND (public.can_edit_inventory(auth.uid(),_dealer) OR s.created_by=auth.uid() OR s.assigned_to=auth.uid()) GROUP BY s.id $$;

-- Server-only. Caller (public route) has already matched the exact reviewed site origin to dealer + sign token.
-- Returns 'counted' | 'duplicate' | 'rejected' | 'limited'.
CREATE OR REPLACE FUNCTION public.record_website_chat_open(_dealer uuid, _sign_token text, _visit uuid, _with_vehicle boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.signage_signs; ins int;
BEGIN
  SELECT * INTO s FROM public.signage_signs WHERE token = _sign_token AND dealership_id = _dealer;
  IF NOT FOUND OR _visit IS NULL THEN RETURN 'rejected'; END IF;
  IF EXISTS (SELECT 1 FROM public.signage_scans WHERE sign_id = s.id AND visit_id = _visit) THEN RETURN 'duplicate'; END IF;
  IF (SELECT count(*) FROM public.signage_scans WHERE sign_id = s.id AND entry = 'website_open' AND scanned_at > now() - interval '1 minute') >= 120 THEN RETURN 'limited'; END IF;
  INSERT INTO public.signage_scans(dealership_id, sign_id, campaign, placement, assigned_to, entry, has_vehicle, visit_id)
  VALUES (s.dealership_id, s.id, s.campaign, s.placement, s.assigned_to, 'website_open', _with_vehicle, _visit)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS ins = ROW_COUNT;
  RETURN CASE WHEN ins = 0 THEN 'duplicate' ELSE 'counted' END;
END $$;
REVOKE ALL ON FUNCTION public.record_website_chat_open(uuid, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_website_chat_open(uuid, text, uuid, boolean) TO service_role;
-- Activation = WEBSITE_CHAT_OPENS_ENABLED in code. No website_open rows exist before then; nothing is backfilled.
