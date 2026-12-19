REVOKE ALL ON public.diq_sales_partners, public.diq_sales_partner_contacts, public.diq_sales_suppressions, public.diq_sales_campaigns,
  public.diq_sales_campaign_recipients, public.diq_sales_campaign_messages, public.diq_sales_campaign_events FROM PUBLIC, anon, authenticated;

GRANT SELECT, UPDATE, DELETE ON public.diq_sales_partners TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diq_sales_partner_contacts TO authenticated;
GRANT SELECT, DELETE ON public.diq_sales_suppressions TO authenticated;
GRANT SELECT, DELETE ON public.diq_sales_campaigns TO authenticated;
GRANT INSERT (name, owner_id, created_by, segment, subject, body, followup_subject, followup_body, sender_name, sender_email, reply_to, postal_address, schedule_note, batch_cap) ON public.diq_sales_campaigns TO authenticated;
GRANT UPDATE (name, segment, subject, body, followup_subject, followup_body, sender_name, sender_email, reply_to, postal_address, schedule_note, batch_cap) ON public.diq_sales_campaigns TO authenticated;
GRANT SELECT ON public.diq_sales_campaign_recipients, public.diq_sales_campaign_messages, public.diq_sales_campaign_events TO authenticated;

REVOKE ALL ON FUNCTION public.diq_sales_partner_guard(), public.diq_sales_contact_touch(), public.diq_sales_campaign_guard(), public.diq_sales_campaign_created() FROM PUBLIC, anon, authenticated;