ALTER TABLE public.dealerships ADD COLUMN IF NOT EXISTS assistant_name text
  CHECK (assistant_name IS NULL OR (char_length(btrim(assistant_name)) BETWEEN 1 AND 40 AND assistant_name !~ '[<>\r\n]' AND lower(btrim(assistant_name)) <> 'dave'));

CREATE OR REPLACE FUNCTION public.set_assistant_name(_dealership_id uuid, _name text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text := nullif(regexp_replace(btrim(coalesce(_name,'')), '\s+', ' ', 'g'), '');
BEGIN
  IF auth.uid() IS NULL OR NOT has_dealership_role(auth.uid(), _dealership_id, ARRAY['owner'::dealership_role]) THEN
    RAISE EXCEPTION 'Only the dealership owner can rename the assistant';
  END IF;
  UPDATE dealerships SET assistant_name = n WHERE id = _dealership_id;
  INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (_dealership_id, auth.uid(), 'assistant.renamed', 'dealership', _dealership_id, jsonb_build_object('name', n));
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.set_assistant_name(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_assistant_name(uuid, text) TO authenticated;