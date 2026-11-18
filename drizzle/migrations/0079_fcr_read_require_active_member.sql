DROP POLICY IF EXISTS fcr_read ON public.followup_change_requests;
CREATE POLICY fcr_read ON public.followup_change_requests FOR SELECT TO authenticated
USING ((requested_by = auth.uid() AND public.is_member(auth.uid(), dealership_id)) OR public.is_dealer_manager(auth.uid(), dealership_id));