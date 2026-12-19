CREATE FUNCTION public.diq_sales_campaign_approval_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.diq_sales_campaigns;
BEGIN
  IF NEW.kind='approved' THEN
    SELECT * INTO c FROM public.diq_sales_campaigns WHERE id=NEW.campaign_id;
    NEW.detail := NEW.detail || jsonb_build_object('approved_copy', c.approved_snapshot, 'recipient_set',
      (SELECT coalesce(jsonb_agg(jsonb_build_object('recipient_id',r.id,'email',r.email_key,'hold_reasons',r.hold_reasons) ORDER BY r.id),'[]'::jsonb) FROM public.diq_sales_campaign_recipients r WHERE r.campaign_id=c.id AND r.audience_version=c.audience_version));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_campaign_approval_history BEFORE INSERT ON public.diq_sales_campaign_events FOR EACH ROW EXECUTE FUNCTION public.diq_sales_campaign_approval_history();
REVOKE ALL ON FUNCTION public.diq_sales_campaign_approval_history() FROM PUBLIC,anon,authenticated;