CREATE FUNCTION public.diq_sales_campaign_contact_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record; _id uuid; _changed boolean;
BEGIN
  _id := OLD.id;
  IF TG_OP = 'DELETE' THEN _changed := true;
  ELSE _changed := (NEW.full_name,NEW.role_title,NEW.email,NEW.source,NEW.source_note,NEW.source_date,NEW.permission,NEW.eligibility,NEW.verification,NEW.do_not_contact,NEW.country,NEW.country_reviewed)
    IS DISTINCT FROM (OLD.full_name,OLD.role_title,OLD.email,OLD.source,OLD.source_note,OLD.source_date,OLD.permission,OLD.eligibility,OLD.verification,OLD.do_not_contact,OLD.country,OLD.country_reviewed); END IF;
  IF _changed THEN
    FOR c IN SELECT ca.id FROM public.diq_sales_campaigns ca WHERE ca.status IN ('approved','in_review') AND EXISTS (SELECT 1 FROM public.diq_sales_campaign_recipients r WHERE r.campaign_id=ca.id AND r.audience_version=ca.audience_version AND r.contact_id=_id) FOR UPDATE LOOP
      UPDATE public.diq_sales_campaigns SET status='draft',audience_version=0,approved_content_version=NULL,approved_audience_version=NULL,approved_by=NULL,approved_at=NULL,approved_snapshot=NULL WHERE id=c.id;
      INSERT INTO public.diq_sales_campaign_events(campaign_id,actor_id,kind,detail) VALUES(c.id,auth.uid(),'approval_invalidated',jsonb_build_object('reason','recipient_changed','rebuild_required',true));
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER diq_sales_campaign_contact_changed AFTER UPDATE OR DELETE ON public.diq_sales_partner_contacts FOR EACH ROW EXECUTE FUNCTION public.diq_sales_campaign_contact_changed();
CREATE FUNCTION public.diq_sales_campaign_partner_owner_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record;
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    FOR c IN SELECT ca.id FROM public.diq_sales_campaigns ca WHERE ca.status IN ('approved','in_review') AND EXISTS (SELECT 1 FROM public.diq_sales_campaign_recipients r WHERE r.campaign_id=ca.id AND r.audience_version=ca.audience_version AND r.partner_id=OLD.id) FOR UPDATE LOOP
      UPDATE public.diq_sales_campaigns SET status='draft',audience_version=0,approved_content_version=NULL,approved_audience_version=NULL,approved_by=NULL,approved_at=NULL,approved_snapshot=NULL WHERE id=c.id;
      INSERT INTO public.diq_sales_campaign_events(campaign_id,actor_id,kind,detail) VALUES(c.id,auth.uid(),'approval_invalidated',jsonb_build_object('reason','partner_reassigned','rebuild_required',true));
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER diq_sales_campaign_partner_owner_changed AFTER UPDATE ON public.diq_sales_partners FOR EACH ROW EXECUTE FUNCTION public.diq_sales_campaign_partner_owner_changed();
CREATE FUNCTION public.diq_sales_campaign_merge_guard() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE field text;
BEGIN
  IF NEW.status = 'in_review' THEN
    FOR field IN SELECT lower(m[1]) FROM regexp_matches(NEW.subject||NEW.body||NEW.followup_subject||NEW.followup_body, '\{\{\s*([a-z_]+)\s*\}\}', 'gi') m LOOP
      IF field NOT IN ('first_name','full_name','company','sender_name','postal_address','unsubscribe') THEN RAISE EXCEPTION 'Unknown merge field: %',field; END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_campaign_merge_guard BEFORE UPDATE ON public.diq_sales_campaigns FOR EACH ROW EXECUTE FUNCTION public.diq_sales_campaign_merge_guard();
REVOKE ALL ON FUNCTION public.diq_sales_campaign_contact_changed(),public.diq_sales_campaign_partner_owner_changed(),public.diq_sales_campaign_merge_guard() FROM PUBLIC, anon, authenticated;