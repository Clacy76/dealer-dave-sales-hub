CREATE TABLE public.business_card_shoppers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES public.business_cards(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  shopper_user_id uuid NOT NULL,
  customer_id uuid REFERENCES public.customers(id),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{9,14}$'),
  consent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (card_id, shopper_user_id)
);
CREATE INDEX business_card_shoppers_customer_idx ON public.business_card_shoppers(customer_id);
REVOKE ALL ON public.business_card_shoppers FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.business_card_shoppers TO service_role;
ALTER TABLE public.business_card_shoppers ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.business_card_shoppers IS 'Verified customer intake for dealership salesperson cards; security-definer RPCs only. Phone is contact-validated, not SMS-verified.';

CREATE OR REPLACE FUNCTION public.business_card_shopper_status(_token text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid := public.dave_qr_verified_user(); b public.business_cards; s public.business_card_shoppers;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting' USING ERRCODE='42501'; END IF;
  IF _token IS NULL OR _token !~ '^[a-z0-9]{8,32}$' THEN RETURN NULL; END IF;
  SELECT * INTO b FROM public.business_cards WHERE token=_token AND active;
  IF b.id IS NULL OR NOT public.is_member(b.user_id,b.dealership_id) THEN RETURN NULL; END IF;
  SELECT * INTO s FROM public.business_card_shoppers WHERE card_id=b.id AND shopper_user_id=uid AND customer_id IS NOT NULL;
  IF s.id IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('ready',true,'name',s.name,'phone',s.phone);
END $function$;

CREATE OR REPLACE FUNCTION public.business_card_shopper_access(_token text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.business_card_shoppers s
    JOIN public.business_cards b ON b.id=s.card_id
    WHERE b.token=_token AND b.active AND s.shopper_user_id=public.dave_qr_verified_user()
      AND s.customer_id IS NOT NULL AND public.is_member(b.user_id,b.dealership_id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.business_card_shopper_start(_token text,_name text,_phone text,_consent boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := public.dave_qr_verified_user();
  b public.business_cards;
  s public.business_card_shoppers;
  c public.customers;
  email text;
  phone text := nullif(btrim(_phone),'');
  clean_name text := btrim(coalesce(_name,''));
  cid uuid;
  conv uuid;
  duplicate boolean := false;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting' USING ERRCODE='42501'; END IF;
  IF _consent IS NOT true THEN RAISE EXCEPTION 'Consent is required'; END IF;
  IF _token IS NULL OR _token !~ '^[a-z0-9]{8,32}$' THEN RAISE EXCEPTION 'Card not found'; END IF;
  IF length(clean_name) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Enter your name'; END IF;
  IF phone IS NULL OR phone !~ '^\+[1-9][0-9]{9,14}$' OR substring(phone FROM 2) ~ '^([0-9])\1+$' THEN
    RAISE EXCEPTION 'Valid contact phone required (not SMS verified)';
  END IF;
  SELECT * INTO b FROM public.business_cards WHERE token=_token AND active;
  IF b.id IS NULL OR NOT public.is_member(b.user_id,b.dealership_id) THEN RAISE EXCEPTION 'Card not found'; END IF;
  SELECT u.email INTO email FROM auth.users u WHERE u.id=uid;
  IF email IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(b.id::text||':'||uid::text,0));
  SELECT * INTO s FROM public.business_card_shoppers WHERE card_id=b.id AND shopper_user_id=uid FOR UPDATE;
  IF s.id IS NOT NULL AND s.customer_id IS NOT NULL THEN
    UPDATE public.business_card_shoppers SET name=clean_name,phone=phone,consent_at=now(),updated_at=now() WHERE id=s.id;
    RETURN jsonb_build_object('ready',true,'name',clean_name,'phone',phone);
  END IF;
  IF (SELECT count(*) FROM public.card_events WHERE card_id=b.id AND kind IN ('lead','duplicate_lead') AND created_at>now()-interval '10 minutes')>=5 THEN
    RAISE EXCEPTION 'Too many requests. Try again shortly.';
  END IF;
  SELECT * INTO c FROM public.customers
    WHERE dealership_id=b.dealership_id
      AND (lower(email)=lower(business_card_shopper_start.email) OR regexp_replace(coalesce(phone,''),'[^0-9]','','g')=regexp_replace(business_card_shopper_start.phone,'[^0-9]','','g'))
    ORDER BY created_at LIMIT 1;
  IF c.id IS NOT NULL THEN
    cid:=c.id; duplicate:=true;
    INSERT INTO public.card_events(card_id,dealership_id,kind,customer_id) VALUES(b.id,b.dealership_id,'duplicate_lead',cid);
  ELSE
    INSERT INTO public.customers(dealership_id,first_name,email,phone,source,assigned_to,created_by,card_id,contact_consent_at)
      VALUES(b.dealership_id,clean_name,lower(email),phone,'business_card',b.user_id,b.user_id,b.id,now()) RETURNING id INTO cid;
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
    VALUES(b.id,b.dealership_id,uid,cid,clean_name,phone)
  ON CONFLICT(card_id,shopper_user_id) DO UPDATE SET customer_id=EXCLUDED.customer_id,name=EXCLUDED.name,phone=EXCLUDED.phone,consent_at=now(),updated_at=now();
  RETURN jsonb_build_object('ready',true,'name',clean_name,'phone',phone);
END $function$;

REVOKE ALL ON FUNCTION public.business_card_shopper_status(text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.business_card_shopper_access(text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.business_card_shopper_start(text,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.business_card_shopper_status(text) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.business_card_shopper_access(text) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.business_card_shopper_start(text,text,text,boolean) TO authenticated,service_role;