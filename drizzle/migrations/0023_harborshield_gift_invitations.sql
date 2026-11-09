CREATE TABLE public.hs36_programs (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  gift_months integer NOT NULL DEFAULT 0 CHECK (gift_months BETWEEN 0 AND 24),
  gift_commercially_approved boolean NOT NULL DEFAULT false,
  eligible_stages text[] NOT NULL DEFAULT ARRAY['sold']::text[],
  gift_roles dealership_role[] NOT NULL DEFAULT ARRAY['owner','sales_manager','consultant']::dealership_role[],
  invite_days integer NOT NULL DEFAULT 14 CHECK (invite_days BETWEEN 1 AND 30),
  welcome_note text NOT NULL DEFAULT '' CHECK (length(welcome_note) <= 500),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.hs36_programs TO authenticated;
GRANT ALL ON public.hs36_programs TO service_role;
ALTER TABLE public.hs36_programs ENABLE ROW LEVEL SECURITY;
CREATE POLICY hp_read ON public.hs36_programs FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY hp_ins ON public.hs36_programs FOR INSERT TO authenticated WITH CHECK (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::dealership_role[]));
CREATE POLICY hp_upd ON public.hs36_programs FOR UPDATE TO authenticated USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::dealership_role[])) WITH CHECK (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner']::dealership_role[]));

CREATE TABLE public.hs36_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  invited_by uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  channel text NOT NULL CHECK (channel IN ('link','email','sms')),
  delivery_status text NOT NULL DEFAULT 'link_copied' CHECK (delivery_status IN ('link_copied','held_no_provider')),
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','accepted','declined','expired','cancelled')),
  gift_months integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  share_vehicle boolean NOT NULL DEFAULT false,
  share_documents boolean NOT NULL DEFAULT false,
  share_photos boolean NOT NULL DEFAULT false,
  share_with_dealer boolean NOT NULL DEFAULT false,
  sharing_revoked_at timestamptz,
  hs36_sync_status text NOT NULL DEFAULT 'not_started' CHECK (hs36_sync_status IN ('not_started','pending_partner_setup','sent','failed')),
  hs36_link_id text,
  marketplace_clicks integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.hs36_invitations IS 'Dealer-initiated HarborShield ThreeSixty invitations. Only a SHA-256 hash of the token is stored. Acceptance is not marketing consent.';
CREATE UNIQUE INDEX hs36_one_open_invite ON public.hs36_invitations (dealership_id, customer_id) WHERE status IN ('invited','accepted');
CREATE INDEX hs36_inv_dealer ON public.hs36_invitations (dealership_id, created_at DESC);
GRANT SELECT ON public.hs36_invitations TO authenticated;
GRANT ALL ON public.hs36_invitations TO service_role;
ALTER TABLE public.hs36_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY hi_read ON public.hs36_invitations FOR SELECT TO authenticated USING (
  public.is_member(auth.uid(), dealership_id) AND (invited_by = auth.uid() OR public.is_dealer_manager(auth.uid(), dealership_id)
    OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.assigned_to = auth.uid())));

CREATE OR REPLACE FUNCTION public.hs36_audit(_inv public.hs36_invitations, _action text, _actor uuid, _details jsonb DEFAULT '{}'::jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (_inv.dealership_id, _actor, 'hs36.' || _action, 'hs36_invitation', _inv.id, jsonb_build_object('status', _inv.status, 'customer_id', _inv.customer_id) || _details);
$$;
REVOKE ALL ON FUNCTION public.hs36_audit(public.hs36_invitations, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- Staff create. Returns the raw token once; only its hash is stored.
CREATE OR REPLACE FUNCTION public.hs36_create_invitation(_customer uuid, _deal uuid, _channel text)
RETURNS TABLE (invitation_id uuid, token text, expires_at timestamptz, gift_months integer, delivery_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE uid uuid := auth.uid(); c public.customers; d public.deals; p public.hs36_programs; tok text; inv public.hs36_invitations; ok_consent boolean; stage text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO c FROM public.customers WHERE id = _customer;
  IF NOT FOUND OR NOT public.is_member(uid, c.dealership_id) THEN RAISE EXCEPTION 'Customer not found'; END IF;
  IF NOT (public.is_dealer_manager(uid, c.dealership_id) OR c.assigned_to = uid) THEN RAISE EXCEPTION 'Only the assigned salesperson or a manager can gift this customer'; END IF;
  SELECT * INTO p FROM public.hs36_programs WHERE dealership_id = c.dealership_id;
  IF NOT FOUND OR NOT p.enabled THEN RAISE EXCEPTION 'Your dealership has not turned on the HarborShield ThreeSixty program'; END IF;
  IF NOT public.has_dealership_role(uid, c.dealership_id, p.gift_roles) THEN RAISE EXCEPTION 'Your role is not allowed to send HarborShield gifts'; END IF;
  IF _deal IS NOT NULL THEN
    SELECT * INTO d FROM public.deals WHERE id = _deal AND customer_id = _customer AND dealership_id = c.dealership_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Deal not found for this customer'; END IF;
    stage := d.status;
  ELSE
    SELECT dl.status INTO stage FROM public.deals dl WHERE dl.customer_id = _customer AND dl.dealership_id = c.dealership_id AND dl.status = ANY (p.eligible_stages) ORDER BY dl.updated_at DESC LIMIT 1;
    IF stage IS NULL AND c.status = ANY (p.eligible_stages) THEN stage := c.status; END IF;
  END IF;
  IF stage IS NULL OR NOT (stage = ANY (p.eligible_stages)) THEN RAISE EXCEPTION 'This customer is not at an eligible stage (%)', array_to_string(p.eligible_stages, ', '); END IF;
  IF _channel NOT IN ('link','email','sms') THEN RAISE EXCEPTION 'Unknown channel'; END IF;
  IF _channel IN ('email','sms') THEN
    SELECT (fc.status = 'granted') INTO ok_consent FROM public.followup_consents fc WHERE fc.customer_id = _customer AND fc.channel = _channel ORDER BY fc.created_at DESC LIMIT 1;
    IF NOT coalesce(ok_consent, false) THEN RAISE EXCEPTION 'No recorded % consent for this customer. Use the copyable link and share it in person.', _channel; END IF;
    IF (_channel = 'email' AND c.email IS NULL) OR (_channel = 'sms' AND c.phone IS NULL) THEN RAISE EXCEPTION 'Customer has no % on file', _channel; END IF;
  END IF;
  UPDATE public.hs36_invitations SET status = 'expired', updated_at = now() WHERE dealership_id = c.dealership_id AND customer_id = _customer AND status = 'invited' AND hs36_invitations.expires_at < now();
  IF EXISTS (SELECT 1 FROM public.hs36_invitations WHERE dealership_id = c.dealership_id AND customer_id = _customer AND status IN ('invited','accepted')) THEN
    RAISE EXCEPTION 'This customer already has an open or accepted HarborShield invitation';
  END IF;
  tok := encode(gen_random_bytes(32), 'hex');
  INSERT INTO public.hs36_invitations (dealership_id, customer_id, deal_id, vehicle_id, invited_by, token_hash, channel, delivery_status, gift_months, expires_at)
  VALUES (c.dealership_id, _customer, _deal, coalesce(d.vehicle_id, c.vehicle_id), uid, encode(digest(tok, 'sha256'), 'hex'), _channel,
    CASE WHEN _channel = 'link' THEN 'link_copied' ELSE 'held_no_provider' END,
    CASE WHEN p.gift_commercially_approved THEN p.gift_months ELSE 0 END, now() + make_interval(days => p.invite_days))
  RETURNING * INTO inv;
  PERFORM public.hs36_audit(inv, 'invited', uid, jsonb_build_object('channel', _channel, 'gift_months', inv.gift_months, 'stage', stage));
  RETURN QUERY SELECT inv.id, tok, inv.expires_at, inv.gift_months, inv.delivery_status;
END $$;
REVOKE ALL ON FUNCTION public.hs36_create_invitation(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hs36_create_invitation(uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.hs36_cancel_invitation(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); inv public.hs36_invitations;
BEGIN
  SELECT * INTO inv FROM public.hs36_invitations WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_member(uid, inv.dealership_id) OR NOT (inv.invited_by = uid OR public.is_dealer_manager(uid, inv.dealership_id)) THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  IF inv.status <> 'invited' THEN RAISE EXCEPTION 'Only unanswered invitations can be cancelled'; END IF;
  UPDATE public.hs36_invitations SET status = 'cancelled', updated_at = now() WHERE id = _id RETURNING * INTO inv;
  PERFORM public.hs36_audit(inv, 'cancelled', uid);
END $$;
REVOKE ALL ON FUNCTION public.hs36_cancel_invitation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hs36_cancel_invitation(uuid) TO authenticated;

-- Customer-facing (no sign-in): token holder sees only what they need.
CREATE OR REPLACE FUNCTION public.hs36_invitation_view(_token text)
RETURNS TABLE (dealership_name text, salesperson_name text, customer_first_name text, vehicle_title text, gift_months integer, status text, expires_at timestamptz,
  share_vehicle boolean, share_documents boolean, share_photos boolean, share_with_dealer boolean, sharing_revoked_at timestamptz, hs36_sync_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE inv public.hs36_invitations;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RETURN; END IF;
  SELECT * INTO inv FROM public.hs36_invitations WHERE token_hash = encode(digest(_token, 'sha256'), 'hex');
  IF NOT FOUND THEN RETURN; END IF;
  IF inv.status = 'invited' AND inv.expires_at < now() THEN
    UPDATE public.hs36_invitations SET status = 'expired', updated_at = now() WHERE id = inv.id RETURNING * INTO inv;
    PERFORM public.hs36_audit(inv, 'expired', NULL);
  END IF;
  RETURN QUERY SELECT dl.name, coalesce(bc.display_name, pr.full_name, 'Your salesperson'), cu.first_name,
    nullif(trim(concat_ws(' ', v.year::text, v.make, v.model, v.trim_level)), ''), inv.gift_months, inv.status, inv.expires_at,
    inv.share_vehicle, inv.share_documents, inv.share_photos, inv.share_with_dealer, inv.sharing_revoked_at, inv.hs36_sync_status
  FROM public.dealerships dl JOIN public.customers cu ON cu.id = inv.customer_id
  LEFT JOIN public.vehicles v ON v.id = inv.vehicle_id
  LEFT JOIN public.business_cards bc ON bc.user_id = inv.invited_by AND bc.dealership_id = inv.dealership_id
  LEFT JOIN public.profiles pr ON pr.id = inv.invited_by
  WHERE dl.id = inv.dealership_id;
END $$;

CREATE OR REPLACE FUNCTION public.hs36_respond(_token text, _accept boolean, _share_vehicle boolean, _share_documents boolean, _share_photos boolean, _share_with_dealer boolean, _terms boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE inv public.hs36_invitations;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  SELECT * INTO inv FROM public.hs36_invitations WHERE token_hash = encode(digest(_token, 'sha256'), 'hex') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  IF inv.status = 'invited' AND inv.expires_at < now() THEN
    UPDATE public.hs36_invitations SET status = 'expired', updated_at = now() WHERE id = inv.id RETURNING * INTO inv;
    PERFORM public.hs36_audit(inv, 'expired', NULL);
    RETURN 'expired';
  END IF;
  IF inv.status <> 'invited' THEN RAISE EXCEPTION 'This invitation was already used or is no longer active'; END IF;
  IF _accept AND NOT coalesce(_terms, false) THEN RAISE EXCEPTION 'Please confirm you want to join'; END IF;
  IF _accept THEN
    UPDATE public.hs36_invitations SET status = 'accepted', responded_at = now(), updated_at = now(),
      share_vehicle = coalesce(_share_vehicle, false), share_documents = coalesce(_share_vehicle, false) AND coalesce(_share_documents, false),
      share_photos = coalesce(_share_vehicle, false) AND coalesce(_share_photos, false), share_with_dealer = coalesce(_share_with_dealer, false),
      hs36_sync_status = 'pending_partner_setup'
    WHERE id = inv.id RETURNING * INTO inv;
    PERFORM public.hs36_audit(inv, 'accepted', NULL, jsonb_build_object('share_vehicle', inv.share_vehicle, 'share_documents', inv.share_documents, 'share_photos', inv.share_photos, 'share_with_dealer', inv.share_with_dealer));
  ELSE
    UPDATE public.hs36_invitations SET status = 'declined', responded_at = now(), updated_at = now() WHERE id = inv.id RETURNING * INTO inv;
    PERFORM public.hs36_audit(inv, 'declined', NULL);
  END IF;
  RETURN inv.status;
END $$;

CREATE OR REPLACE FUNCTION public.hs36_update_sharing(_token text, _share_vehicle boolean, _share_documents boolean, _share_photos boolean, _share_with_dealer boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE inv public.hs36_invitations; revoking boolean;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  SELECT * INTO inv FROM public.hs36_invitations WHERE token_hash = encode(digest(_token, 'sha256'), 'hex') FOR UPDATE;
  IF NOT FOUND OR inv.status <> 'accepted' THEN RAISE EXCEPTION 'Only accepted memberships can change sharing'; END IF;
  revoking := (inv.share_with_dealer AND NOT coalesce(_share_with_dealer, false)) OR (inv.share_vehicle AND NOT coalesce(_share_vehicle, false));
  UPDATE public.hs36_invitations SET share_vehicle = coalesce(_share_vehicle, false), share_documents = coalesce(_share_vehicle, false) AND coalesce(_share_documents, false),
    share_photos = coalesce(_share_vehicle, false) AND coalesce(_share_photos, false), share_with_dealer = coalesce(_share_with_dealer, false),
    sharing_revoked_at = CASE WHEN revoking THEN now() ELSE sharing_revoked_at END, updated_at = now()
  WHERE id = inv.id RETURNING * INTO inv;
  PERFORM public.hs36_audit(inv, CASE WHEN revoking THEN 'sharing_revoked' ELSE 'sharing_updated' END, NULL,
    jsonb_build_object('share_vehicle', inv.share_vehicle, 'share_documents', inv.share_documents, 'share_photos', inv.share_photos, 'share_with_dealer', inv.share_with_dealer));
END $$;

CREATE OR REPLACE FUNCTION public.hs36_track_marketplace(_token text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS $$
  UPDATE public.hs36_invitations SET marketplace_clicks = least(marketplace_clicks + 1, 1000)
  WHERE _token ~ '^[a-f0-9]{64}$' AND token_hash = encode(digest(_token, 'sha256'), 'hex') AND status = 'accepted';
$$;
REVOKE ALL ON FUNCTION public.hs36_invitation_view(text), public.hs36_respond(text, boolean, boolean, boolean, boolean, boolean, boolean), public.hs36_update_sharing(text, boolean, boolean, boolean, boolean), public.hs36_track_marketplace(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hs36_invitation_view(text), public.hs36_respond(text, boolean, boolean, boolean, boolean, boolean, boolean), public.hs36_update_sharing(text, boolean, boolean, boolean, boolean), public.hs36_track_marketplace(text) TO anon, authenticated;

-- Aggregate counts only, for managers.
CREATE OR REPLACE FUNCTION public.hs36_retention_stats(_dealership uuid)
RETURNS TABLE (invited bigint, accepted bigint, declined bigint, expired bigint, cancelled bigint, open_invites bigint, sharing_with_dealer bigint, vehicle_linked bigint, sharing_revoked bigint, marketplace_referrals bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_dealer_manager(auth.uid(), _dealership) THEN RAISE EXCEPTION 'Managers only'; END IF;
  RETURN QUERY SELECT count(*), count(*) FILTER (WHERE status = 'accepted'), count(*) FILTER (WHERE status = 'declined'),
    count(*) FILTER (WHERE status = 'expired' OR (status = 'invited' AND hs36_invitations.expires_at < now())), count(*) FILTER (WHERE status = 'cancelled'),
    count(*) FILTER (WHERE status = 'invited' AND hs36_invitations.expires_at >= now()),
    count(*) FILTER (WHERE status = 'accepted' AND share_with_dealer), count(*) FILTER (WHERE status = 'accepted' AND share_vehicle),
    count(*) FILTER (WHERE sharing_revoked_at IS NOT NULL), coalesce(sum(marketplace_clicks), 0)::bigint
  FROM public.hs36_invitations WHERE dealership_id = _dealership;
END $$;
REVOKE ALL ON FUNCTION public.hs36_retention_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hs36_retention_stats(uuid) TO authenticated;