CREATE OR REPLACE FUNCTION public.diq_sales_campaign_partner_owner_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record;
BEGIN
  IF (NEW.owner_id,NEW.name,NEW.category,NEW.region,NEW.size_tier,NEW.stage) IS DISTINCT FROM (OLD.owner_id,OLD.name,OLD.category,OLD.region,OLD.size_tier,OLD.stage) THEN
    FOR c IN SELECT ca.id FROM public.diq_sales_campaigns ca WHERE ca.status IN ('approved','in_review') AND EXISTS (SELECT 1 FROM public.diq_sales_campaign_recipients r WHERE r.campaign_id=ca.id AND r.audience_version=ca.audience_version AND r.partner_id=OLD.id) FOR UPDATE LOOP
      UPDATE public.diq_sales_campaigns SET status='draft',audience_version=0,approved_content_version=NULL,approved_audience_version=NULL,approved_by=NULL,approved_at=NULL,approved_snapshot=NULL WHERE id=c.id;
      INSERT INTO public.diq_sales_campaign_events(campaign_id,actor_id,kind,detail) VALUES(c.id,auth.uid(),'approval_invalidated',jsonb_build_object('reason','company_changed','rebuild_required',true));
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
CREATE FUNCTION public.diq_sales_contact_suppression() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.do_not_contact AND NEW.email_key IS NOT NULL THEN
    INSERT INTO public.diq_sales_suppressions(email_key,reason,note,created_by) VALUES(NEW.email_key,'do_not_contact','Marked do not contact on a partner profile',coalesce(auth.uid(),NEW.created_by)) ON CONFLICT(email_key) DO NOTHING;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER diq_sales_contact_suppression AFTER INSERT OR UPDATE ON public.diq_sales_partner_contacts FOR EACH ROW EXECUTE FUNCTION public.diq_sales_contact_suppression();
REVOKE ALL ON FUNCTION public.diq_sales_contact_suppression() FROM PUBLIC,anon,authenticated;