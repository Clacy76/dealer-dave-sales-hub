ALTER TABLE public.notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_kind_check CHECK (kind = ANY (ARRAY['qr_scan','dave_started','lead','customer_message','handoff','handoff_escalation','appointment','followup_overdue','deal_approval','manager_task','stip_upload','trade_in']));

CREATE POLICY "trade-in photos consumer upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'trade-in-photos' AND (storage.foldername(name))[2] = auth.uid()::text
    AND EXISTS (SELECT 1 FROM public.dealerships d WHERE d.id::text = (storage.foldername(name))[1] AND d.trade_in_intake_enabled)
    AND NOT EXISTS (SELECT 1 FROM public.trade_in_submissions s WHERE s.id::text = (storage.foldername(name))[3]));
CREATE POLICY "trade-in photos consumer read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'trade-in-photos' AND (storage.foldername(name))[2] = auth.uid()::text);
CREATE POLICY "trade-in photos dealer read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'trade-in-photos' AND public.is_member(auth.uid(), ((storage.foldername(name))[1])::uuid));