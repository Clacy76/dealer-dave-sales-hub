DROP POLICY "delete unsent campaigns" ON public.diq_sales_campaigns;
CREATE POLICY "delete unsent campaigns" ON public.diq_sales_campaigns FOR DELETE TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND (public.diq_sales_is_manager(auth.uid()) OR owner_id=auth.uid())
         AND NOT EXISTS (SELECT 1 FROM public.diq_sales_campaign_messages m WHERE m.campaign_id = diq_sales_campaigns.id));