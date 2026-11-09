CREATE TABLE public.stip_settings (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  enabled_kinds text[] NOT NULL DEFAULT ARRAY['income','residence','insurance','id'],
  reminder_hours integer[] NOT NULL DEFAULT ARRAY[24,72,168],
  link_ttl_hours integer NOT NULL DEFAULT 72 CHECK (link_ttl_hours BETWEEN 1 AND 336),
  retention_days integer NOT NULL DEFAULT 365 CHECK (retention_days BETWEEN 30 AND 3650),
  updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.stip_settings TO authenticated;
GRANT ALL ON public.stip_settings TO service_role;
ALTER TABLE public.stip_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY ss_read ON public.stip_settings FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));

CREATE TABLE public.deal_stips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('income','residence','insurance','id','references','employment')),
  status text NOT NULL DEFAULT 'missing' CHECK (status IN ('missing','requested','uploaded','under_review','accepted','rejected','expired')),
  reject_reason text CHECK (reject_reason IS NULL OR length(reject_reason) <= 200),
  file_path text, file_mime text, file_size integer,
  scan_status text NOT NULL DEFAULT 'none' CHECK (scan_status IN ('none','not_scanned','clean','infected')),
  uploaded_at timestamptz, reviewed_by uuid, reviewed_at timestamptz,
  retention_until timestamptz, file_deleted_at timestamptz,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (deal_id, kind)
);
COMMENT ON TABLE public.deal_stips IS 'Stipulation status per deal. Files are encrypted server-side in the private deal-stips bucket; never sent to AI or notifications.';
GRANT SELECT ON public.deal_stips TO authenticated;
GRANT ALL ON public.deal_stips TO service_role;
ALTER TABLE public.deal_stips ENABLE ROW LEVEL SECURITY;
CREATE POLICY ds_read ON public.deal_stips FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) AND EXISTS (SELECT 1 FROM public.deals d WHERE d.id = deal_id));

CREATE TABLE public.stip_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  channel text NOT NULL CHECK (channel IN ('link','email','sms')),
  delivery_status text NOT NULL CHECK (delivery_status IN ('link_copied','held_no_provider')),
  expires_at timestamptz NOT NULL, revoked_at timestamptz, completed_at timestamptz, last_viewed_at timestamptz,
  uploads integer NOT NULL DEFAULT 0,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.stip_links TO authenticated;
GRANT ALL ON public.stip_links TO service_role;
ALTER TABLE public.stip_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY sl_read ON public.stip_links FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) AND EXISTS (SELECT 1 FROM public.deals d WHERE d.id = deal_id));

CREATE TABLE public.stip_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  target text NOT NULL CHECK (target IN ('employer','landlord')),
  recipient_name text NOT NULL CHECK (length(recipient_name) BETWEEN 1 AND 120),
  recipient_verified boolean NOT NULL DEFAULT false,
  purpose text NOT NULL CHECK (length(purpose) BETWEEN 10 AND 300),
  authorization_ref text NOT NULL CHECK (length(authorization_ref) BETWEEN 3 AND 200),
  status text NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval','approved','rejected','cancelled')),
  approved_by uuid, approved_at timestamptz,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.stip_verifications IS 'Employer/landlord verification requests. Approval records human sign-off only; no outreach is sent without an approved provider and template.';
GRANT SELECT ON public.stip_verifications TO authenticated;
GRANT ALL ON public.stip_verifications TO service_role;
ALTER TABLE public.stip_verifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY sv_read ON public.stip_verifications FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) AND EXISTS (SELECT 1 FROM public.deals d WHERE d.id = deal_id));

CREATE OR REPLACE FUNCTION public.stip_deal_staff(_deal uuid) RETURNS public.deals
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE d deals;
BEGIN
  SELECT * INTO d FROM deals WHERE id = _deal;
  IF d.id IS NULL OR NOT is_member(auth.uid(), d.dealership_id) THEN RAISE EXCEPTION 'Deal not found'; END IF;
  IF NOT is_dealer_manager(auth.uid(), d.dealership_id) AND d.created_by <> auth.uid()
     AND NOT EXISTS (SELECT 1 FROM customers c WHERE c.id = d.customer_id AND c.assigned_to = auth.uid()) THEN
    RAISE EXCEPTION 'Only the deal''s salesperson or a manager (F&I) can manage stips'; END IF;
  RETURN d;
END $$;

CREATE OR REPLACE FUNCTION public.stip_save_settings(_d uuid, _kinds text[], _hours integer[], _ttl integer, _retention integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_dealer_manager(auth.uid(), _d) THEN RAISE EXCEPTION 'Only owners and sales managers can change stip settings'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(_kinds) k WHERE k NOT IN ('income','residence','insurance','id','references','employment')) THEN RAISE EXCEPTION 'Unknown stip type'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(_hours) h WHERE h < 1 OR h > 720) OR coalesce(array_length(_hours,1),0) > 6 THEN RAISE EXCEPTION 'Reminders must be 1–720 hours, at most 6'; END IF;
  INSERT INTO stip_settings (dealership_id, enabled_kinds, reminder_hours, link_ttl_hours, retention_days, updated_by, updated_at)
  VALUES (_d, _kinds, _hours, _ttl, _retention, auth.uid(), now())
  ON CONFLICT (dealership_id) DO UPDATE SET enabled_kinds=EXCLUDED.enabled_kinds, reminder_hours=EXCLUDED.reminder_hours,
    link_ttl_hours=EXCLUDED.link_ttl_hours, retention_days=EXCLUDED.retention_days, updated_by=auth.uid(), updated_at=now();
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, details)
  VALUES (_d, auth.uid(), 'stips.settings_saved', 'stip_settings', jsonb_build_object('kinds',_kinds,'hours',_hours,'ttl',_ttl,'retention',_retention));
END $$;

CREATE OR REPLACE FUNCTION public.stip_add(_deal uuid, _kinds text[]) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d deals; n integer;
BEGIN
  d := stip_deal_staff(_deal);
  IF EXISTS (SELECT 1 FROM unnest(_kinds) k WHERE k NOT IN ('income','residence','insurance','id','references','employment')) THEN RAISE EXCEPTION 'Unknown stip type'; END IF;
  INSERT INTO deal_stips (dealership_id, deal_id, kind, created_by)
  SELECT d.dealership_id, _deal, k, auth.uid() FROM unnest(_kinds) k ON CONFLICT (deal_id, kind) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (d.dealership_id, auth.uid(), 'stips.added', 'deals', _deal, jsonb_build_object('kinds',_kinds,'added',n));
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.stip_transition(_stip uuid, _action text, _reason text DEFAULT NULL) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s deal_stips; d deals; _mgr boolean; _next text;
BEGIN
  SELECT * INTO s FROM deal_stips WHERE id = _stip FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Stip not found'; END IF;
  d := stip_deal_staff(s.deal_id);
  _mgr := is_dealer_manager(auth.uid(), s.dealership_id);
  IF _action IN ('start_review','accept','reject') AND NOT _mgr THEN RAISE EXCEPTION 'Only a manager (F&I) can review stips'; END IF;
  IF _action = 'accept' AND s.scan_status = 'infected' THEN RAISE EXCEPTION 'This file failed a malware scan and cannot be accepted'; END IF;
  IF _action = 'reject' AND (_reason IS NULL OR length(trim(_reason)) < 3) THEN RAISE EXCEPTION 'Give the customer a short reason'; END IF;
  _next := CASE _action
    WHEN 'mark_requested' THEN CASE WHEN s.status IN ('missing','rejected','expired') THEN 'requested' END
    WHEN 'start_review' THEN CASE WHEN s.status = 'uploaded' THEN 'under_review' END
    WHEN 'accept' THEN CASE WHEN s.status IN ('uploaded','under_review') THEN 'accepted' END
    WHEN 'reject' THEN CASE WHEN s.status IN ('uploaded','under_review') THEN 'rejected' END
    WHEN 'expire' THEN CASE WHEN s.status = 'requested' THEN 'expired' END
    WHEN 'remove' THEN CASE WHEN s.status IN ('missing','requested','expired') THEN 'removed' END END;
  IF _next IS NULL THEN RAISE EXCEPTION 'That step is not allowed from the current status'; END IF;
  IF _next = 'removed' THEN DELETE FROM deal_stips WHERE id = _stip;
  ELSE
    UPDATE deal_stips SET status=_next, updated_at=now(),
      reject_reason = CASE WHEN _action='reject' THEN left(trim(_reason),200) WHEN _action='mark_requested' THEN NULL ELSE reject_reason END,
      reviewed_by = CASE WHEN _action IN ('accept','reject') THEN auth.uid() ELSE reviewed_by END,
      reviewed_at = CASE WHEN _action IN ('accept','reject') THEN now() ELSE reviewed_at END
    WHERE id=_stip;
  END IF;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (s.dealership_id, auth.uid(), 'stips.'||_action, 'deal_stips', _stip, jsonb_build_object('deal_id',s.deal_id,'kind',s.kind,'from',s.status,'to',_next));
  RETURN _next;
END $$;

-- Staff create a secure upload link. Email/SMS require current per-channel consent; delivery is held until a provider is connected.
CREATE OR REPLACE FUNCTION public.stip_create_link(_deal uuid, _channel text)
RETURNS TABLE (link_id uuid, token text, expires_at timestamptz, delivery_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d deals; st stip_settings; tok text; _id uuid; _exp timestamptz; _ds text; _consent text;
BEGIN
  d := stip_deal_staff(_deal);
  IF _channel NOT IN ('link','email','sms') THEN RAISE EXCEPTION 'Unknown channel'; END IF;
  IF NOT EXISTS (SELECT 1 FROM deal_stips WHERE deal_id=_deal AND status IN ('missing','requested','rejected','expired')) THEN
    RAISE EXCEPTION 'Nothing is missing on this deal'; END IF;
  IF _channel <> 'link' THEN
    SELECT c.status INTO _consent FROM followup_consents c WHERE c.customer_id=d.customer_id AND c.channel=_channel ORDER BY c.created_at DESC LIMIT 1;
    IF _consent IS DISTINCT FROM 'granted' THEN RAISE EXCEPTION 'The customer has not opted in to % — record consent first or share the link in person', _channel; END IF;
  END IF;
  SELECT * INTO st FROM stip_settings WHERE dealership_id=d.dealership_id;
  _exp := now() + make_interval(hours => coalesce(st.link_ttl_hours, 72));
  _ds := CASE WHEN _channel='link' THEN 'link_copied' ELSE 'held_no_provider' END;
  UPDATE stip_links SET revoked_at=now() WHERE deal_id=_deal AND revoked_at IS NULL AND completed_at IS NULL;
  tok := encode(gen_random_bytes(32), 'hex');
  INSERT INTO stip_links (dealership_id, deal_id, customer_id, token_hash, channel, delivery_status, expires_at, created_by)
  VALUES (d.dealership_id, _deal, d.customer_id, encode(digest(tok,'sha256'),'hex'), _channel, _ds, _exp, auth.uid()) RETURNING id INTO _id;
  UPDATE deal_stips SET status='requested', reject_reason = CASE WHEN status='rejected' THEN reject_reason ELSE NULL END, updated_at=now()
    WHERE deal_id=_deal AND status IN ('missing','expired');
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (d.dealership_id, auth.uid(), 'stips.link_created', 'stip_links', _id, jsonb_build_object('deal_id',_deal,'channel',_channel,'delivery',_ds,'expires_at',_exp));
  RETURN QUERY SELECT _id, tok, _exp, _ds;
END $$;

CREATE OR REPLACE FUNCTION public.stip_revoke_link(_link uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l stip_links; d deals;
BEGIN
  SELECT * INTO l FROM stip_links WHERE id=_link; IF l.id IS NULL THEN RAISE EXCEPTION 'Link not found'; END IF;
  d := stip_deal_staff(l.deal_id);
  UPDATE stip_links SET revoked_at=now() WHERE id=_link AND revoked_at IS NULL;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (l.dealership_id, auth.uid(), 'stips.link_revoked', 'stip_links', _link, jsonb_build_object('deal_id',l.deal_id));
END $$;

-- Customer portal (no sign-in). Returns only first name, dealer name and item labels/statuses.
CREATE OR REPLACE FUNCTION public.stip_portal_view(_token text)
RETURNS TABLE (dealership_name text, customer_first_name text, expires_at timestamptz, link_state text, items jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l stip_links;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RETURN; END IF;
  SELECT * INTO l FROM stip_links WHERE token_hash = encode(digest(_token,'sha256'),'hex');
  IF l.id IS NULL THEN RETURN; END IF;
  UPDATE stip_links SET last_viewed_at=now() WHERE id=l.id;
  RETURN QUERY SELECT dl.name, c.first_name, l.expires_at,
    CASE WHEN l.revoked_at IS NOT NULL THEN 'revoked' WHEN l.expires_at < now() THEN 'expired' WHEN l.completed_at IS NOT NULL THEN 'complete' ELSE 'open' END,
    coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'kind',s.kind,'status',s.status,'reason',s.reject_reason) ORDER BY s.created_at) FROM deal_stips s WHERE s.deal_id=l.deal_id), '[]'::jsonb)
  FROM dealerships dl, customers c WHERE dl.id=l.dealership_id AND c.id=l.customer_id;
END $$;

-- Server-only: check a token may upload to a stip. Returns the storage folder ids.
CREATE OR REPLACE FUNCTION public.stip_portal_check(_token text, _stip uuid)
RETURNS TABLE (dealership_id uuid, deal_id uuid, link_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l stip_links; s deal_stips;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid link'; END IF;
  SELECT * INTO l FROM stip_links WHERE token_hash = encode(digest(_token,'sha256'),'hex');
  IF l.id IS NULL OR l.revoked_at IS NOT NULL OR l.expires_at < now() OR l.completed_at IS NOT NULL THEN RAISE EXCEPTION 'This link is no longer active. Ask your dealership for a new one.'; END IF;
  IF l.uploads >= 30 THEN RAISE EXCEPTION 'Upload limit reached for this link'; END IF;
  SELECT * INTO s FROM deal_stips WHERE id=_stip AND deal_stips.deal_id=l.deal_id;
  IF s.id IS NULL OR s.status NOT IN ('requested','rejected','missing') THEN RAISE EXCEPTION 'This item is not waiting for an upload'; END IF;
  RETURN QUERY SELECT l.dealership_id, l.deal_id, l.id;
END $$;

CREATE OR REPLACE FUNCTION public.stip_portal_record(_token text, _stip uuid, _path text, _mime text, _size integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l stip_links; s deal_stips; d deals; st stip_settings; _left integer; _users uuid[];
BEGIN
  PERFORM stip_portal_check(_token, _stip);
  SELECT * INTO l FROM stip_links WHERE token_hash = encode(digest(_token,'sha256'),'hex') FOR UPDATE;
  SELECT * INTO s FROM deal_stips WHERE id=_stip;
  SELECT * INTO d FROM deals WHERE id=l.deal_id;
  SELECT * INTO st FROM stip_settings WHERE dealership_id=l.dealership_id;
  UPDATE deal_stips SET status='uploaded', file_path=_path, file_mime=_mime, file_size=_size, scan_status='not_scanned',
    uploaded_at=now(), reject_reason=NULL, updated_at=now(), file_deleted_at=NULL,
    retention_until = now() + make_interval(days => coalesce(st.retention_days,365)) WHERE id=_stip;
  SELECT count(*) INTO _left FROM deal_stips WHERE deal_id=l.deal_id AND status IN ('missing','requested','rejected','expired');
  UPDATE stip_links SET uploads=uploads+1, completed_at = CASE WHEN _left=0 THEN now() END WHERE id=l.id;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (l.dealership_id, NULL, 'stips.customer_uploaded', 'deal_stips', _stip, jsonb_build_object('deal_id',l.deal_id,'kind',s.kind,'size',_size,'remaining',_left));
  _users := array(SELECT DISTINCT u FROM unnest(array_append(alert_managers(l.dealership_id), d.created_by)) u WHERE u IS NOT NULL);
  -- Notification text never includes customer names or document contents.
  PERFORM alert_send(l.dealership_id, _users, 'deal_task', CASE WHEN _left=0 THEN 'high' ELSE 'normal' END,
    CASE WHEN _left=0 THEN 'All requested stips uploaded' ELSE 'Stip uploaded' END,
    CASE WHEN _left=0 THEN 'A deal is ready for F&I review.' ELSE 'A requested document was uploaded for review.' END,
    '/d/'||l.dealership_id||'/deals/'||l.deal_id, 'deals', l.deal_id, 'stip:'||_stip||':'||extract(epoch from now())::bigint);
  RETURN CASE WHEN _left=0 THEN 'complete' ELSE 'uploaded' END;
END $$;

CREATE OR REPLACE FUNCTION public.stip_file_purged(_stip uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE deal_stips SET file_path=NULL, file_deleted_at=now() WHERE id=_stip;
$$;

CREATE OR REPLACE FUNCTION public.stip_verification_create(_deal uuid, _target text, _recipient text, _verified boolean, _purpose text, _auth_ref text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d deals; _id uuid;
BEGIN
  d := stip_deal_staff(_deal);
  INSERT INTO stip_verifications (dealership_id, deal_id, target, recipient_name, recipient_verified, purpose, authorization_ref, created_by)
  VALUES (d.dealership_id, _deal, _target, trim(_recipient), _verified, trim(_purpose), trim(_auth_ref), auth.uid()) RETURNING id INTO _id;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (d.dealership_id, auth.uid(), 'stips.verification_requested', 'stip_verifications', _id, jsonb_build_object('deal_id',_deal,'target',_target,'recipient_verified',_verified));
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.stip_verification_decide(_id uuid, _action text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v stip_verifications; _next text;
BEGIN
  SELECT * INTO v FROM stip_verifications WHERE id=_id FOR UPDATE;
  IF v.id IS NULL OR NOT is_member(auth.uid(), v.dealership_id) THEN RAISE EXCEPTION 'Not found'; END IF;
  IF _action = 'cancel' THEN PERFORM stip_deal_staff(v.deal_id);
  ELSIF NOT is_dealer_manager(auth.uid(), v.dealership_id) THEN RAISE EXCEPTION 'Only a manager (F&I) can approve verification outreach'; END IF;
  IF _action = 'approve' AND NOT v.recipient_verified THEN RAISE EXCEPTION 'Verify the recipient before approving'; END IF;
  _next := CASE WHEN v.status <> 'pending_approval' THEN NULL WHEN _action='approve' THEN 'approved' WHEN _action='reject' THEN 'rejected' WHEN _action='cancel' THEN 'cancelled' END;
  IF _next IS NULL THEN RAISE EXCEPTION 'That step is not allowed'; END IF;
  UPDATE stip_verifications SET status=_next, approved_by = CASE WHEN _next='approved' THEN auth.uid() END, approved_at = CASE WHEN _next='approved' THEN now() END WHERE id=_id;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (v.dealership_id, auth.uid(), 'stips.verification_'||_action, 'stip_verifications', _id, jsonb_build_object('deal_id',v.deal_id));
  RETURN _next;
END $$;

REVOKE ALL ON FUNCTION public.stip_deal_staff(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_save_settings(uuid,text[],integer[],integer,integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_add(uuid,text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_transition(uuid,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_create_link(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_revoke_link(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_verification_create(uuid,text,text,boolean,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_verification_decide(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stip_portal_check(text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stip_portal_record(text,uuid,text,text,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stip_file_purged(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stip_deal_staff(uuid), public.stip_save_settings(uuid,text[],integer[],integer,integer), public.stip_add(uuid,text[]),
  public.stip_transition(uuid,text,text), public.stip_create_link(uuid,text), public.stip_revoke_link(uuid),
  public.stip_verification_create(uuid,text,text,boolean,text,text), public.stip_verification_decide(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.stip_portal_view(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stip_portal_check(text,uuid), public.stip_portal_record(text,uuid,text,text,integer), public.stip_file_purged(uuid) TO service_role;