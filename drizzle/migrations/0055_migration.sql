-- Consumer trade-in intake: dealer opt-in, consented submissions, private photos.
ALTER TABLE public.dealerships ADD COLUMN IF NOT EXISTS trade_in_intake_enabled boolean NOT NULL DEFAULT false;

CREATE TABLE public.trade_in_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  consumer_user_id uuid NOT NULL,
  contact jsonb NOT NULL DEFAULT '{}'::jsonb,
  vehicle jsonb NOT NULL DEFAULT '{}'::jsonb,
  disclosures jsonb NOT NULL DEFAULT '{}'::jsonb,
  condition_notes jsonb,
  shots jsonb NOT NULL DEFAULT '[]'::jsonb,
  photo_paths text[] NOT NULL DEFAULT '{}',
  consent_text text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewing','appraisal_scheduled','closed')),
  assigned_to uuid,
  staff_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.trade_in_submissions TO authenticated;
GRANT ALL ON public.trade_in_submissions TO service_role;
ALTER TABLE public.trade_in_submissions ENABLE ROW LEVEL SECURITY;
CREATE INDEX trade_in_submissions_dealer_idx ON public.trade_in_submissions(dealership_id, created_at DESC);

CREATE POLICY "consumer reads own trade-ins" ON public.trade_in_submissions FOR SELECT TO authenticated USING (consumer_user_id = auth.uid());
CREATE POLICY "dealer staff read trade-ins" ON public.trade_in_submissions FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY "dealer staff update trade-ins" ON public.trade_in_submissions FOR UPDATE TO authenticated USING (public.is_member(auth.uid(), dealership_id)) WITH CHECK (public.is_member(auth.uid(), dealership_id));

-- Staff may only change workflow fields; identity, consent and customer data are immutable.
CREATE OR REPLACE FUNCTION public.trade_in_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.dealership_id <> OLD.dealership_id OR NEW.consumer_user_id <> OLD.consumer_user_id OR NEW.contact <> OLD.contact
     OR NEW.vehicle <> OLD.vehicle OR NEW.disclosures <> OLD.disclosures OR NEW.condition_notes IS DISTINCT FROM OLD.condition_notes
     OR NEW.shots <> OLD.shots OR NEW.photo_paths <> OLD.photo_paths OR NEW.consent_text <> OLD.consent_text OR NEW.consented_at <> OLD.consented_at
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Only status, assignment and staff note can change';
  END IF;
  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL
     AND NEW.assigned_to <> auth.uid() AND NOT public.is_dealer_manager(auth.uid(), NEW.dealership_id) THEN
    RAISE EXCEPTION 'Only managers can assign a trade-in to someone else';
  END IF;
  IF NEW.assigned_to IS NOT NULL AND NOT public.is_member(NEW.assigned_to, NEW.dealership_id) THEN
    RAISE EXCEPTION 'Assignee must be on this dealership team';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trade_in_guard BEFORE UPDATE ON public.trade_in_submissions FOR EACH ROW EXECUTE FUNCTION public.trade_in_guard();

-- Participating dealers (name only) for the shopper's picker.
CREATE OR REPLACE FUNCTION public.trade_in_dealers() RETURNS TABLE(id uuid, name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.id, d.name FROM public.dealerships d WHERE d.trade_in_intake_enabled AND auth.uid() IS NOT NULL ORDER BY d.name
$$;
REVOKE ALL ON FUNCTION public.trade_in_dealers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trade_in_dealers() TO authenticated;

-- Owners toggle participation.
CREATE OR REPLACE FUNCTION public.set_trade_in_intake(_d uuid, _enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_dealership_role(auth.uid(), _d, ARRAY['owner']::dealership_role[]) THEN RAISE EXCEPTION 'Owner access required'; END IF;
  UPDATE public.dealerships SET trade_in_intake_enabled = _enabled WHERE id = _d;
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, details) VALUES (_d, auth.uid(), 'trade_in.intake_toggled', 'dealership', jsonb_build_object('enabled', _enabled));
END $$;
REVOKE ALL ON FUNCTION public.set_trade_in_intake(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_trade_in_intake(uuid, boolean) TO authenticated;

-- Consented submission: validates dealer opt-in, consent, photo ownership/prefix, rate limit; notifies managers.
CREATE OR REPLACE FUNCTION public.submit_trade_in(_d uuid, _submission uuid, _contact jsonb, _vehicle jsonb, _disclosures jsonb, _notes jsonb, _shots jsonb, _photos text[], _consent_text text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); p text; mgrs uuid[];
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM dealerships WHERE id = _d AND trade_in_intake_enabled) THEN RAISE EXCEPTION 'This dealership is not accepting trade-in photos'; END IF;
  IF coalesce(length(_consent_text),0) < 40 THEN RAISE EXCEPTION 'Consent is required'; END IF;
  IF coalesce(array_length(_photos,1),0) < 1 OR array_length(_photos,1) > 40 THEN RAISE EXCEPTION 'Between 1 and 40 photos are required'; END IF;
  IF length(_contact::text) > 2000 OR length(_vehicle::text) > 4000 OR length(_disclosures::text) > 6000 OR length(coalesce(_notes::text,'')) > 20000 OR length(_shots::text) > 8000 THEN RAISE EXCEPTION 'Submission too large'; END IF;
  IF coalesce(_contact->>'name','') = '' OR (coalesce(_contact->>'phone','') = '' AND coalesce(_contact->>'email','') = '') THEN RAISE EXCEPTION 'Name and a phone or email are required'; END IF;
  FOREACH p IN ARRAY _photos LOOP
    IF p !~ ('^' || _d::text || '/' || u::text || '/' || _submission::text || '/[a-z0-9_-]{1,40}\.jpg$') THEN RAISE EXCEPTION 'Invalid photo path'; END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'trade-in-photos' AND o.name = p) THEN RAISE EXCEPTION 'Photo upload missing'; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM trade_in_submissions WHERE id = _submission) THEN RAISE EXCEPTION 'Already submitted'; END IF;
  IF (SELECT count(*) FROM trade_in_submissions WHERE consumer_user_id = u AND created_at > now() - interval '1 day') >= 5 THEN RAISE EXCEPTION 'Daily trade-in submission limit reached'; END IF;
  INSERT INTO trade_in_submissions(id, dealership_id, consumer_user_id, contact, vehicle, disclosures, condition_notes, shots, photo_paths, consent_text)
  VALUES (_submission, _d, u, _contact, _vehicle, _disclosures, _notes, _shots, _photos, _consent_text);
  SELECT array_agg(m.user_id) INTO mgrs FROM memberships m WHERE m.dealership_id = _d AND m.active AND m.role IN ('owner','sales_manager');
  IF mgrs IS NOT NULL THEN
    PERFORM alert_send(_d, mgrs, 'trade_in', 'high', 'New trade-in photos',
      left(concat_ws(' ', _vehicle->>'year', _vehicle->>'make', _vehicle->>'model') || ' from ' || (_contact->>'name'), 200),
      '/d/' || _d::text || '/trade-ins', 'trade_in', _submission, 'trade_in:' || _submission::text);
  END IF;
  RETURN _submission;
END $$;
REVOKE ALL ON FUNCTION public.submit_trade_in(uuid, uuid, jsonb, jsonb, jsonb, jsonb, jsonb, text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_trade_in(uuid, uuid, jsonb, jsonb, jsonb, jsonb, jsonb, text[], text) TO authenticated;