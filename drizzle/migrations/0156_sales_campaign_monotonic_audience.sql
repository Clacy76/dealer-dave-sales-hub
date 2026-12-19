CREATE OR REPLACE FUNCTION public.diq_sales_campaign_contact_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record; _id uuid; _changed boolean;
BEGIN
  _id := OLD.id;
  IF TG_OP = 'DELETE' THEN _changed := true;
  ELSE _changed := (NEW.full_name,NEW.role_title,NEW.email,NEW.source,NEW.source_note,NEW.source_date,NEW.permission,NEW.eligibility,NEW.verification,NEW.do_not_contact,NEW.country,NEW.country_reviewed)
    IS DISTINCT FROM (OLD.full_name,OLD.role_title,OLD.email,OLD.source,OLD.source_note,OLD.source_date,OLD.permission,OLD.eligibility,OLD.verification,OLD.do_not_contact,OLD.country,OLD.country_reviewed); END IF;
  IF _changed THEN
    FOR c IN SELECT ca.id FROM public.diq_sales_campaigns ca WHERE ca.status IN ('approved','in_review') AND EXISTS (SELECT 1 FROM public.diq_sales_campaign_recipients r WHERE r.campaign_id=ca.id AND r.audience_version=ca.audience_version AND r.contact_id=_id) FOR UPDATE LOOP
      UPDATE public.diq_sales_campaigns SET status='draft',audience_version=audience_version+1,approved_content_version=NULL,approved_audience_version=NULL,approved_by=NULL,approved_at=NULL,approved_snapshot=NULL WHERE id=c.id;
      INSERT INTO public.diq_sales_campaign_events(campaign_id,actor_id,kind,detail) VALUES(c.id,auth.uid(),'approval_invalidated',jsonb_build_object('reason','recipient_changed','rebuild_required',true));
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION public.diq_sales_campaign_partner_owner_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record;
BEGIN
  IF (NEW.owner_id,NEW.name,NEW.category,NEW.region,NEW.size_tier,NEW.stage) IS DISTINCT FROM (OLD.owner_id,OLD.name,OLD.category,OLD.region,OLD.size_tier,OLD.stage) THEN
    FOR c IN SELECT ca.id FROM public.diq_sales_campaigns ca WHERE ca.status IN ('approved','in_review') AND EXISTS (SELECT 1 FROM public.diq_sales_campaign_recipients r WHERE r.campaign_id=ca.id AND r.audience_version=ca.audience_version AND r.partner_id=OLD.id) FOR UPDATE LOOP
      UPDATE public.diq_sales_campaigns SET status='draft',audience_version=audience_version+1,approved_content_version=NULL,approved_audience_version=NULL,approved_by=NULL,approved_at=NULL,approved_snapshot=NULL WHERE id=c.id;
      INSERT INTO public.diq_sales_campaign_events(campaign_id,actor_id,kind,detail) VALUES(c.id,auth.uid(),'approval_invalidated',jsonb_build_object('reason','company_changed','rebuild_required',true));
    END LOOP;
  END IF;
  RETURN NULL;
END $$;