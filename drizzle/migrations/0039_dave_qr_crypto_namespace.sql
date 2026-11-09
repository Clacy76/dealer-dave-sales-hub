CREATE OR REPLACE FUNCTION public.dave_qr_start(_sign_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE ctx jsonb; s public.signage_signs; secret text; BEGIN
 ctx=public.dave_qr_context(_sign_token); IF ctx IS NULL THEN RAISE EXCEPTION 'Dave is not enabled for this sign'; END IF;
 SELECT * INTO s FROM public.signage_signs WHERE token=_sign_token FOR UPDATE;
 IF (SELECT count(*) FROM public.dave_qr_chats WHERE sign_id=s.id AND created_at>now()-interval '1 hour')>=100 THEN RAISE EXCEPTION 'This sign reached its hourly chat limit. Please ask the team for help'; END IF;
 secret=encode(extensions.gen_random_bytes(32),'hex');
 INSERT INTO public.dave_qr_chats(dealership_id,sign_id,secret_hash,test,transcript) VALUES(s.dealership_id,s.id,encode(sha256(convert_to(secret,'UTF8')),'hex'),(ctx->>'test')::boolean,jsonb_build_array(jsonb_build_object('role','dave','body','I am Dave, an AI assistant. ' || (ctx->>'greeting'))));
 RETURN jsonb_build_object('secret',secret,'context',ctx,'messages',jsonb_build_array(jsonb_build_object('role','dave','body','I am Dave, an AI assistant. ' || (ctx->>'greeting'))));
 END $$;