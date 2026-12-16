-- Sales League: an optional logo on each person's own helmet. Presentation only.
ALTER TABLE public.league_helmets ADD COLUMN logo_path text;
ALTER TABLE public.league_helmets ADD CONSTRAINT league_helmets_logo_path_own
  CHECK (logo_path IS NULL OR logo_path ~ ('^' || dealership_id::text || '/' || user_id::text || '/[a-z0-9-]{1,40}\.png$'));

CREATE POLICY league_logos_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'league-logos' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[a-z0-9-]{1,40}\.png$'
    AND public.league_can_view(((storage.foldername(name))[1])::uuid));
CREATE POLICY league_logos_add_own ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'league-logos' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[a-z0-9-]{1,40}\.png$'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND public.league_can_view(((storage.foldername(name))[1])::uuid));
CREATE POLICY league_logos_remove_own ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'league-logos' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[a-z0-9-]{1,40}\.png$'
    AND (storage.foldername(name))[2] = auth.uid()::text);

-- A person sets or clears only their own helmet logo; the file must already be in their own folder for that dealership.
CREATE FUNCTION public.league_set_helmet_logo(_d uuid, _path text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.league_can_view(_d) THEN RAISE EXCEPTION 'Not authorized for this dealership' USING ERRCODE = '42501'; END IF;
  IF _path IS NOT NULL THEN
    IF _path !~ ('^' || _d::text || '/' || auth.uid()::text || '/[a-z0-9-]{1,40}\.png$') THEN RAISE EXCEPTION 'Unsupported logo' USING ERRCODE = '22023'; END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'league-logos' AND name = _path) THEN RAISE EXCEPTION 'Logo file not found' USING ERRCODE = '22023'; END IF;
  END IF;
  UPDATE public.league_helmets SET logo_path = _path, updated_at = now() WHERE dealership_id = _d AND user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Save your helmet colors first' USING ERRCODE = '22023'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.league_set_helmet_logo(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.league_set_helmet_logo(uuid, text) TO authenticated, service_role;