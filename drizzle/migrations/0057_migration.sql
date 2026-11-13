CREATE OR REPLACE FUNCTION public.trade_in_upload_allowed(_name text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND (storage.foldername(_name))[2] = auth.uid()::text
    AND _name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[a-z0-9_-]{1,40}\.jpg$'
    AND EXISTS (SELECT 1 FROM public.dealerships d WHERE d.id::text = (storage.foldername(_name))[1] AND d.trade_in_intake_enabled)
    AND NOT EXISTS (SELECT 1 FROM public.trade_in_submissions s WHERE s.id::text = (storage.foldername(_name))[3])
$$;
REVOKE ALL ON FUNCTION public.trade_in_upload_allowed(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trade_in_upload_allowed(text) TO authenticated;
DROP POLICY "trade-in photos consumer upload" ON storage.objects;
CREATE POLICY "trade-in photos consumer upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'trade-in-photos' AND public.trade_in_upload_allowed(name));