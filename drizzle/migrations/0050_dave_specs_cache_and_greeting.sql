CREATE TABLE public.vehicle_spec_sheets (
  vehicle_id uuid PRIMARY KEY REFERENCES public.vehicles(id) ON DELETE CASCADE,
  vin text NOT NULL,
  source text NOT NULL,
  specs jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.vehicle_spec_sheets TO service_role;
ALTER TABLE public.vehicle_spec_sheets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.vehicle_chat_start(_token text, _lang text DEFAULT 'en'::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v public.vehicles; dl public.dealerships; secret text; title text; greet text; lang text := CASE WHEN _lang='es' THEN 'es' ELSE 'en' END;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{16}$' THEN RAISE EXCEPTION 'Vehicle not found'; END IF;
  SELECT * INTO v FROM public.vehicles WHERE public_token=_token FOR UPDATE;
  IF v.id IS NULL OR v.status <> 'available' OR v.missing_since IS NOT NULL THEN RAISE EXCEPTION 'This vehicle is no longer available'; END IF;
  IF (SELECT count(*) FROM public.vehicle_chats WHERE vehicle_id=v.id AND created_at>now()-interval '1 hour')>=40 THEN RAISE EXCEPTION 'Dave is busy for this vehicle. Please try again shortly'; END IF;
  IF (SELECT count(*) FROM public.vehicle_chats WHERE dealership_id=v.dealership_id AND created_at>now()-interval '1 hour')>=400 THEN RAISE EXCEPTION 'Dave is busy right now. Please try again shortly'; END IF;
  SELECT * INTO dl FROM public.dealerships WHERE id=v.dealership_id;
  IF dl.id IS NULL OR coalesce(trim(dl.name),'')='' THEN RAISE EXCEPTION 'Dave is not set up for this dealership'; END IF;
  title := trim(concat_ws(' ', v.year::text, v.make, v.model, v.trim_level));
  greet := CASE WHEN lang='es'
    THEN 'Hola, bienvenido a ' || dl.name || '. Soy Dave. ¿En qué le puedo ayudar?'
    ELSE 'Hi, welcome to ' || dl.name || '. I''m Dave. How can I help you?' END;
  secret := encode(extensions.gen_random_bytes(32),'hex');
  INSERT INTO public.vehicle_chats(dealership_id,vehicle_id,vehicle_title,dealer_name,secret_hash,language,transcript)
  VALUES(v.dealership_id,v.id,title,dl.name,encode(sha256(convert_to(secret,'UTF8')),'hex'),lang,jsonb_build_array(jsonb_build_object('role','dave','body',greet)));
  RETURN jsonb_build_object('secret',secret,'greeting',greet,'title',title,'dealer',dl.name);
END $function$;