DROP POLICY IF EXISTS cust_sel ON public.customers;
CREATE POLICY cust_sel ON public.customers FOR SELECT TO authenticated USING (
  public.is_dealer_manager(auth.uid(), dealership_id)
  OR (public.is_member(auth.uid(), dealership_id) AND (assigned_to = auth.uid() OR created_by = auth.uid())));

DROP POLICY IF EXISTS deal_ins ON public.deals;
CREATE POLICY deal_ins ON public.deals FOR INSERT TO authenticated WITH CHECK (
  public.is_member(auth.uid(), dealership_id) AND created_by = auth.uid()
  AND status = 'working' AND submitted_pencil_id IS NULL AND approved_pencil_id IS NULL
  AND decided_by IS NULL AND decided_at IS NULL AND decision_note IS NULL
  AND EXISTS (SELECT 1 FROM public.customers c WHERE c.id = deals.customer_id AND c.dealership_id = deals.dealership_id));

DROP POLICY IF EXISTS ds_read ON public.dave_sessions;
CREATE POLICY ds_read ON public.dave_sessions FOR SELECT TO authenticated USING (
  public.is_dealer_manager(auth.uid(), dealership_id)
  OR (created_by = auth.uid() AND public.is_member(auth.uid(), dealership_id)));

DROP POLICY IF EXISTS dsm_read ON public.dave_session_messages;
CREATE POLICY dsm_read ON public.dave_session_messages FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.dave_sessions s WHERE s.id = dave_session_messages.session_id
    AND (public.is_dealer_manager(auth.uid(), s.dealership_id)
         OR (s.created_by = auth.uid() AND public.is_member(auth.uid(), s.dealership_id)))));

CREATE OR REPLACE FUNCTION public.can_edit_inventory(_user_id uuid, _dealership_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL OR _user_id = auth.uid() OR public.is_dealer_manager(auth.uid(), _dealership_id))
     AND public.has_dealership_role(_user_id, _dealership_id, ARRAY['owner','sales_manager','inventory_staff']::public.dealership_role[])
$function$;

CREATE OR REPLACE FUNCTION public.deal_paperwork_transition(_doc uuid, _action text, _mode text DEFAULT NULL::text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r record; _mgr boolean; _next text; _vault text;
BEGIN
  SELECT * INTO r FROM deal_documents WHERE id = _doc FOR UPDATE;
  IF r IS NULL OR NOT is_member(auth.uid(), r.dealership_id) THEN RAISE EXCEPTION 'Document not found'; END IF;
  _mgr := is_dealer_manager(auth.uid(), r.dealership_id);
  IF NOT _mgr AND r.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Document not found'; END IF;
  _next := r.status; _vault := r.vault_status;
  IF _action = 'approve' THEN
    IF r.kind <> 'contract' OR r.status <> 'draft' THEN RAISE EXCEPTION 'Only draft contracts can be approved'; END IF;
    IF NOT _mgr THEN RAISE EXCEPTION 'Only a manager (F&I) can approve contracts'; END IF;
    _next := 'approved';
  ELSIF NOT r.sandbox THEN
    RAISE EXCEPTION 'Not available: no % provider is connected. Use a TEST (sandbox) item to rehearse.',
      CASE WHEN r.kind='contract' THEN 'e-signature' ELSE 'credit application' END;
  ELSE
    IF r.kind = 'credit_application' THEN
      _next := CASE _action WHEN 'sim_invite' THEN CASE WHEN r.status='not_sent' THEN 'invited' END
                            WHEN 'sim_start' THEN CASE WHEN r.status='invited' THEN 'in_progress' END
                            WHEN 'sim_complete' THEN CASE WHEN r.status='in_progress' THEN 'completed' END END;
    ELSE
      IF _action IN ('sim_send') AND NOT _mgr THEN RAISE EXCEPTION 'Only a manager (F&I) can send contracts'; END IF;
      _next := CASE _action WHEN 'sim_send' THEN CASE WHEN r.status='approved' AND _mode IN ('in_store','remote_link') THEN 'sent' END
                            WHEN 'sim_view' THEN CASE WHEN r.status='sent' THEN 'viewed' END
                            WHEN 'sim_sign' THEN CASE WHEN r.status IN ('sent','viewed') THEN 'signed' END
                            WHEN 'sim_decline' THEN CASE WHEN r.status IN ('sent','viewed') THEN 'declined' END
                            WHEN 'sim_expire' THEN CASE WHEN r.status IN ('sent','viewed') THEN 'expired' END
                            WHEN 'vault_offer' THEN CASE WHEN r.status='signed' AND r.vault_status='not_offered' THEN r.status END
                            WHEN 'vault_accept' THEN CASE WHEN r.vault_status='offered' THEN r.status END
                            WHEN 'vault_decline' THEN CASE WHEN r.vault_status='offered' THEN r.status END
                            WHEN 'vault_deposit' THEN CASE WHEN r.vault_status='accepted' THEN r.status END END;
      _vault := CASE _action WHEN 'vault_offer' THEN 'offered' WHEN 'vault_accept' THEN 'accepted'
                             WHEN 'vault_decline' THEN 'declined' WHEN 'vault_deposit' THEN 'deposited' ELSE r.vault_status END;
    END IF;
    IF _next IS NULL THEN RAISE EXCEPTION 'That step is not allowed from the current status'; END IF;
  END IF;
  UPDATE deal_documents SET status=_next, vault_status=_vault, updated_at=now(),
    signing_mode = CASE WHEN _action='sim_send' THEN _mode ELSE signing_mode END,
    approved_by = CASE WHEN _action='approve' THEN auth.uid() ELSE approved_by END,
    approved_at = CASE WHEN _action='approve' THEN now() ELSE approved_at END
  WHERE id=_doc;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (r.dealership_id, auth.uid(), 'paperwork.'||_action, 'deal_documents', _doc,
          jsonb_build_object('from',r.status,'to',_next,'vault',_vault,'sandbox',r.sandbox,'mode',_mode));
  RETURN _next;
END $function$;

CREATE OR REPLACE FUNCTION public.diq_sales_card_lead(_token text, _visitor text, _name text, _store text, _phone text, _email text, _message text, _consent boolean)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _card uuid; _rep_id uuid; _owner uuid; _rep text; _assign uuid; _p uuid; _ph text := nullif(regexp_replace(coalesce(_phone,''),'[^0-9+]','','g'),''); _em text := nullif(lower(trim(coalesce(_email,''))),'');
BEGIN
  IF _consent IS NOT TRUE THEN RAISE EXCEPTION 'Please agree to be contacted.' USING ERRCODE='22023'; END IF;
  SELECT c.user_id, c.assigned_rep, coalesce(c.assigned_rep, c.linked_user_id, c.managed_by), c.display_name INTO _card, _rep_id, _owner, _rep
    FROM public.diq_sales_cards c WHERE c.token = _token AND c.active AND public.diq_sales_card_owner_live(coalesce(c.assigned_rep, c.linked_user_id), c.managed_by);
  IF _card IS NULL THEN RAISE EXCEPTION 'Card not found.' USING ERRCODE='22023'; END IF;
  IF length(trim(coalesce(_name,''))) NOT BETWEEN 1 AND 120 OR length(trim(coalesce(_store,''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Enter your name and dealership.' USING ERRCODE='22023'; END IF;
  IF _ph IS NULL AND _em IS NULL THEN RAISE EXCEPTION 'Enter a phone number or email.' USING ERRCODE='22023'; END IF;
  IF _em IS NOT NULL AND (length(_em) > 200 OR _em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN RAISE EXCEPTION 'Check the email address.' USING ERRCODE='22023'; END IF;
  IF _ph IS NOT NULL AND length(_ph) NOT BETWEEN 7 AND 20 THEN RAISE EXCEPTION 'Check the phone number.' USING ERRCODE='22023'; END IF;
  IF (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_card AND kind='lead' AND visitor=left(coalesce(_visitor,''),128) AND created_at > now()-interval '1 hour') >= 5
     OR (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_card AND kind='lead' AND created_at > now()-interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'Too many requests. Please try again later.' USING ERRCODE='22023'; END IF;
  INSERT INTO public.diq_sales_card_events(card_user, kind, visitor) VALUES (_card, 'lead', left(coalesce(_visitor,''),128));
  _assign := CASE WHEN public.diq_sales_card_rep_eligible(_rep_id) THEN _rep_id END;
  -- Unverified public submissions never attach to an existing prospect; staff review and merge duplicates.
  INSERT INTO public.diq_sales_prospects(store_name, contact_name, phone, email, assigned_rep, stage, created_by)
    VALUES (trim(_store), trim(_name), _ph, _em, _assign, 'new', _owner) RETURNING id INTO _p;
  INSERT INTO public.diq_sales_activities(prospect_id, author_id, kind, body)
    VALUES (_p, _owner, 'note', left('Contact request from ' || _rep || '''s digital card (QR)'
      || CASE WHEN _assign IS NULL THEN ' — card NEEDS A REP LINK; routed to the managing admin' ELSE '' END
      || '. Name: ' || trim(_name) || '. Dealership: ' || trim(_store)
      || coalesce('. Phone: ' || _ph, '') || coalesce('. Email: ' || _em, '') || '. Consent to be contacted: yes.'
      || coalesce(E'\n' || nullif(trim(_message),''), ''), 5000));
  RETURN true;
END $function$;