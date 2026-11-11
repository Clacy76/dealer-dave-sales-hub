CREATE OR REPLACE FUNCTION public.vehicle_chat_voice_use(_secret text, _kind text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _secret IS NULL OR _secret !~ '^[a-f0-9]{64}$' OR _kind NOT IN ('tts','live') THEN RETURN false; END IF;
  IF _kind='tts' THEN
    UPDATE public.vehicle_chats SET voice_tts_count=voice_tts_count+1
     WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now() AND voice_tts_count<120;
  ELSE
    UPDATE public.vehicle_chats SET live_sessions=live_sessions+1
     WHERE secret_hash=encode(sha256(convert_to(_secret,'UTF8')),'hex') AND expires_at>now() AND live_sessions<6;
  END IF;
  RETURN FOUND;
END $$;