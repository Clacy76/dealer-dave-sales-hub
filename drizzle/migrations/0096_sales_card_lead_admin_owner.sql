CREATE OR REPLACE FUNCTION public.diq_sales_card_lead(_token text, _visitor text, _name text, _store text, _phone text, _email text, _message text, _consent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _u uuid; _rep text; _assign uuid; _p uuid; _ph text := nullif(regexp_replace(coalesce(_phone,''),'[^0-9+]','','g'),''); _em text := nullif(lower(trim(coalesce(_email,''))),'');
BEGIN
  IF _consent IS NOT TRUE THEN RAISE EXCEPTION 'Please agree to be contacted.' USING ERRCODE='22023'; END IF;
  SELECT c.user_id, c.display_name INTO _u, _rep FROM public.diq_sales_cards c WHERE c.token = _token AND c.active
    AND (EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id = c.user_id AND s.active) OR public.has_role(c.user_id,'platform_admin'));
  IF _u IS NULL THEN RAISE EXCEPTION 'Card not found.' USING ERRCODE='22023'; END IF;
  IF length(trim(coalesce(_name,''))) NOT BETWEEN 1 AND 120 OR length(trim(coalesce(_store,''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Enter your name and dealership.' USING ERRCODE='22023'; END IF;
  IF _ph IS NULL AND _em IS NULL THEN RAISE EXCEPTION 'Enter a phone number or email.' USING ERRCODE='22023'; END IF;
  IF _em IS NOT NULL AND (length(_em) > 200 OR _em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN RAISE EXCEPTION 'Check the email address.' USING ERRCODE='22023'; END IF;
  IF _ph IS NOT NULL AND length(_ph) NOT BETWEEN 7 AND 20 THEN RAISE EXCEPTION 'Check the phone number.' USING ERRCODE='22023'; END IF;
  IF (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='lead' AND visitor=left(coalesce(_visitor,''),128) AND created_at > now()-interval '1 hour') >= 5
     OR (SELECT count(*) FROM public.diq_sales_card_events WHERE card_user=_u AND kind='lead' AND created_at > now()-interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'Too many requests. Please try again later.' USING ERRCODE='22023'; END IF;
  INSERT INTO public.diq_sales_card_events(card_user, kind, visitor) VALUES (_u, 'lead', left(coalesce(_visitor,''),128));
  -- Explicitly granted reps own the lead; a platform admin without a grant owns it as creator (visible in their leads; managers see all).
  _assign := CASE WHEN EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id=_u AND s.active) THEN _u END;
  SELECT p.id INTO _p FROM public.diq_sales_prospects p
    WHERE (p.assigned_rep = _u OR (p.assigned_rep IS NULL AND p.created_by = _u))
      AND ((_em IS NOT NULL AND lower(p.email) = _em) OR (_ph IS NOT NULL AND regexp_replace(coalesce(p.phone,''),'[^0-9+]','','g') = _ph))
    ORDER BY p.created_at LIMIT 1;
  IF _p IS NULL THEN
    INSERT INTO public.diq_sales_prospects(store_name, contact_name, phone, email, assigned_rep, stage, created_by)
      VALUES (trim(_store), trim(_name), _ph, _em, _assign, 'new', _u) RETURNING id INTO _p;
  END IF;
  INSERT INTO public.diq_sales_activities(prospect_id, author_id, kind, body)
    VALUES (_p, _u, 'note', left('Contact request from ' || _rep || '''s digital card (QR). Name: ' || trim(_name) || '. Dealership: ' || trim(_store)
      || coalesce('. Phone: ' || _ph, '') || coalesce('. Email: ' || _em, '') || '. Consent to be contacted: yes.'
      || coalesce(E'\n' || nullif(trim(_message),''), ''), 5000));
  RETURN true;
END $$;