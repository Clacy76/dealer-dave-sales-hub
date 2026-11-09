CREATE POLICY "audit own actions read" ON public.audit_events FOR SELECT TO authenticated
  USING (actor_id = auth.uid() AND dealership_id IS NOT NULL AND public.is_member(auth.uid(), dealership_id));