ALTER POLICY "carfax report files members read" ON storage.objects
USING (
  bucket_id = 'vehicle-carfax-reports'
  AND array_length(storage.foldername(name), 1) = 2
  AND public.is_member(auth.uid(), ((storage.foldername(name))[1])::uuid)
);

ALTER POLICY "carfax report files editors insert" ON storage.objects
WITH CHECK (
  bucket_id = 'vehicle-carfax-reports'
  AND lower(storage.extension(name)) = 'pdf'
  AND array_length(storage.foldername(name), 1) = 2
  AND public.can_edit_inventory(auth.uid(), ((storage.foldername(name))[1])::uuid)
  AND EXISTS (
    SELECT 1 FROM public.vehicles v
    WHERE v.id = ((storage.foldername(name))[2])::uuid
      AND v.dealership_id = ((storage.foldername(name))[1])::uuid
      AND v.condition IN ('used', 'cpo')
  )
);

ALTER POLICY "carfax report files editors delete" ON storage.objects
USING (
  bucket_id = 'vehicle-carfax-reports'
  AND array_length(storage.foldername(name), 1) = 2
  AND public.can_edit_inventory(auth.uid(), ((storage.foldername(name))[1])::uuid)
);