ALTER TABLE public.vehicle_chats ADD COLUMN IF NOT EXISTS voice_tts_count integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS live_sessions integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION public.vehicle_chat_voice_use(_secret text, _kind text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  IF _secret IS NULL OR _secret !~ '^[a-f0-9]{64}$' OR _kind NOT IN ('tts','live') THEN RETURN false; END IF;
  IF _kind='tts' THEN
    UPDATE public.vehicle_chats SET voice_tts_count=voice_tts_count+1
     WHERE secret_hash=encode(extensions.digest(convert_to(_secret,'UTF8'),'sha256'),'hex') AND expires_at>now() AND voice_tts_count<120 RETURNING id INTO n;
  ELSE
    UPDATE public.vehicle_chats SET live_sessions=live_sessions+1
     WHERE secret_hash=encode(extensions.digest(convert_to(_secret,'UTF8'),'sha256'),'hex') AND expires_at>now() AND live_sessions<6 RETURNING 1 INTO n;
  END IF;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.vehicle_chat_voice_use(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vehicle_chat_voice_use(text,text) TO anon, authenticated, service_role;