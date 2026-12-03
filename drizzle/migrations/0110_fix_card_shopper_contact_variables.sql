CREATE OR REPLACE FUNCTION public.business_card_shopper_start(_token text,_name text,_phone text,_consent boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := public.dave_qr_verified_user();
  b public.business_cards;
  s public.business_card_shoppers;
  c public.customers;
  verified_email text;
  contact_phone text := nullif(btrim(_phone),'');
  clean_name text := btrim(coalesce(_name,''));
  cid uuid;
  conv uuid;
  duplicate boolean := false;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting' USING ERRCODE='42501'; END IF;
  IF _consent IS NOT true THEN RAISE EXCEPTION 'Consent is required'; END IF;
  IF _token IS NULL OR _token !~ '^[a-z0-9]{8,32}$' THEN RAISE EXCEPTION 'Card not found'; END IF;
  IF length(clean_name) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Enter your name'; END IF;
  IF contact_phone IS NULL OR contact_phone !~ '^\+[1-9][0-9]{9,14}$' OR substring(contact_phone FROM 2) ~ '^([0-9])\1+$' THEN
    RAISE EXCEPTION 'Valid contact phone required (not SMS verified)';
  END IF;
  SELECT * INTO b FROM public.business_cards WHERE token=_token AND active;
  IF b.id IS NULL OR NOT public.is_member(b.user_id,b.dealership_id) THEN RAISE EXCEPTION 'Card not found'; END IF;
  SELECT u.email INTO verified_email FROM auth.users u WHERE u.id=uid;
  IF verified_email IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(b.id::text||':'||uid::text,0));
  SELECT * INTO s FROM public.business_card_shoppers WHERE card_id=b.id AND shopper_user_id=uid FOR UPDATE;
  IF s.id IS NOT NULL AND s.customer_id IS NOT NULL THEN
    UPDATE public.business_card_shoppers SET name=clean_name,phone=contact_phone,consent_at=now(),updated_at=now() WHERE id=s.id;
    RETURN jsonb_build_object('ready',true,'name',clean_name,'phone',contact_phone);
  END IF;
  IF (SELECT count(*) FROM public.card_events WHERE card_id=b.id AND kind IN ('lead','duplicate_lead') AND created_at>now()-interval '10 minutes')>=5 THEN
    RAISE EXCEPTION 'Too many requests. Try again shortly.';
  END IF;
  SELECT * INTO c FROM public.customers AS existing
    WHERE existing.dealership_id=b.dealership_id
      AND (lower(existing.email)=lower(verified_email) OR regexp_replace(coalesce(existing.phone,''),'[^0-9]','','g')=regexp_replace(contact_phone,'[^0-9]','','g'))
    ORDER BY existing.created_at LIMIT 1;
  IF c.id IS NOT NULL THEN
    cid:=c.id; duplicate:=true;
    INSERT INTO public.card_events(card_id,dealership_id,kind,customer_id) VALUES(b.id,b.dealership_id,'duplicate_lead',cid);
  ELSE
    INSERT INTO public.customers(dealership_id,first_name,email,phone,source,assigned_to,created_by,card_id,contact_consent_at)
      VALUES(b.dealership_id,clean_name,lower(verified_email),contact_phone,'business_card',b.user_id,b.user_id,b.id,now()) RETURNING id INTO cid;
    INSERT INTO public.card_events(card_id,dealership_id,kind,customer_id) VALUES(b.id,b.dealership_id,'lead',cid);
  END IF;
  SELECT id INTO conv FROM public.conversations WHERE customer_id=cid ORDER BY created_at LIMIT 1;
  IF conv IS NULL THEN
    INSERT INTO public.conversations(dealership_id,customer_id,channel,created_by,assigned_to,handler)
      VALUES(b.dealership_id,cid,'web_chat',b.user_id,b.user_id,'staff') RETURNING id INTO conv;
  END IF;
  INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id)
    VALUES(b.dealership_id,conv,'system','Verified customer sign-up from '||b.display_name||'''s digital card. Email verified; contact phone is NOT SMS-verified. Customer consented to an inquiry response, not marketing or automated texts.'||CASE WHEN duplicate THEN ' Matched an existing customer; assignment and saved contact details were not changed.' ELSE '' END,NULL);
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
    VALUES(b.dealership_id,uid,'card.verified_intake','customer',cid,jsonb_build_object('card',b.id,'duplicate',duplicate,'emailVerified',true,'phoneVerified',false,'contactConsent',true));
  INSERT INTO public.business_card_shoppers(card_id,dealership_id,shopper_user_id,customer_id,name,phone)
    VALUES(b.id,b.dealership_id,uid,cid,clean_name,contact_phone)
  ON CONFLICT(card_id,shopper_user_id) DO UPDATE SET customer_id=EXCLUDED.customer_id,name=EXCLUDED.name,phone=EXCLUDED.phone,consent_at=now(),updated_at=now();
  RETURN jsonb_build_object('ready',true,'name',clean_name,'phone',contact_phone);
END $function$;
REVOKE ALL ON FUNCTION public.business_card_shopper_start(text,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.business_card_shopper_start(text,text,text,boolean) TO authenticated,service_role;