-- DealerIQ Sales: partner companies (business-development prospects) and simulation-only campaigns.
-- Separate from dealerships, showroom customers and finance applications. No outbound delivery exists here.

CREATE FUNCTION public.diq_sales_company_key(_name text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT regexp_replace(regexp_replace(lower(coalesce(_name,'')), '\m(incorporated|inc|llc|ltd|corp|corporation|company|co)\M\.?', '', 'g'), '[^a-z0-9]+', '', 'g')
$$;

CREATE TABLE public.diq_sales_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  name_key text NOT NULL CHECK (name_key <> ''),
  domain text CHECK (domain IS NULL OR domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  website text CHECK (website IS NULL OR (website ~* '^https?://' AND length(website) <= 500)),
  category text NOT NULL DEFAULT 'other' CHECK (category IN ('crm','dms','fi','warranty','lender','floorplan','inventory','website','marketing','auction','vehicle_history','reconditioning','training','service_tech','association','tax_services','gps','recruiting','insurance','signage','other')),
  region text NOT NULL DEFAULT 'unknown' CHECK (region IN ('unknown','us','canada','europe','latam','apac','international')),
  hq_location text CHECK (hq_location IS NULL OR length(hq_location) <= 200),
  size_tier text NOT NULL DEFAULT 'unknown' CHECK (size_tier IN ('unknown','small','mid','large','enterprise')),
  stage text NOT NULL DEFAULT 'research' CHECK (stage IN ('research','qualified','outreach','meeting','pilot','agreement','active','closed')),
  next_step text CHECK (next_step IS NULL OR length(next_step) <= 500),
  next_step_at timestamptz,
  notes text CHECK (notes IS NULL OR length(notes) <= 5000),
  family_note text CHECK (family_note IS NULL OR length(family_note) <= 300),
  source text NOT NULL CHECK (source IN ('starter_research','manual','csv_import')),
  source_note text CHECK (source_note IS NULL OR length(source_note) <= 500),
  source_date date NOT NULL DEFAULT current_date,
  catalog_key text,
  owner_id uuid,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX diq_sales_partners_name_key_uq ON public.diq_sales_partners (name_key);
CREATE UNIQUE INDEX diq_sales_partners_domain_uq ON public.diq_sales_partners (domain) WHERE domain IS NOT NULL;
CREATE INDEX diq_sales_partners_owner_idx ON public.diq_sales_partners (owner_id);
GRANT SELECT, UPDATE, DELETE ON public.diq_sales_partners TO authenticated;
GRANT ALL ON public.diq_sales_partners TO service_role;
ALTER TABLE public.diq_sales_partners ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.diq_sales_partner_can_access(_uid uuid, _partner uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.diq_sales_role(_uid) IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.diq_sales_partners p WHERE p.id=_partner
      AND (public.diq_sales_is_manager(_uid) OR p.owner_id=_uid OR (p.owner_id IS NULL AND p.created_by=_uid)))
$$;

CREATE POLICY "read own or managed partners" ON public.diq_sales_partners FOR SELECT TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND (public.diq_sales_is_manager(auth.uid()) OR owner_id=auth.uid() OR (owner_id IS NULL AND created_by=auth.uid())));
CREATE POLICY "edit own or managed partners" ON public.diq_sales_partners FOR UPDATE TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND (public.diq_sales_is_manager(auth.uid()) OR owner_id=auth.uid() OR (owner_id IS NULL AND created_by=auth.uid())))
  WITH CHECK (public.diq_sales_role(auth.uid()) IS NOT NULL);
CREATE POLICY "managers delete partners" ON public.diq_sales_partners FOR DELETE TO authenticated USING (public.diq_sales_is_manager(auth.uid()));

CREATE FUNCTION public.diq_sales_partner_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  NEW.name_key := public.diq_sales_company_key(NEW.name);
  NEW.domain := nullif(lower(btrim(NEW.domain)), '');
  IF TG_OP='UPDATE' AND _uid IS NOT NULL THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.source IS DISTINCT FROM OLD.source OR NEW.catalog_key IS DISTINCT FROM OLD.catalog_key THEN
      RAISE EXCEPTION 'Partner origin fields cannot be changed' USING ERRCODE='42501';
    END IF;
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id AND NOT public.diq_sales_is_manager(_uid) THEN
      RAISE EXCEPTION 'Only a sales manager can reassign partner companies' USING ERRCODE='42501';
    END IF;
  END IF;
  IF NEW.owner_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.owner_id IS DISTINCT FROM OLD.owner_id) AND NOT public.diq_sales_assignment_eligible(NEW.owner_id) THEN
    RAISE EXCEPTION 'Owner must have active DealerIQ Sales access';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_partner_guard BEFORE INSERT OR UPDATE ON public.diq_sales_partners FOR EACH ROW EXECUTE FUNCTION public.diq_sales_partner_guard();

-- Saves a company for the caller, or reopens the existing record. Never creates a second record for the same company.
CREATE FUNCTION public.diq_sales_partner_save(_name text, _domain text, _website text, _category text, _region text, _size_tier text, _source text, _source_note text, _catalog_key text, _family_note text, _notes text)
RETURNS TABLE(partner_id uuid, already_exists boolean, accessible boolean) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _key text := public.diq_sales_company_key(_name); _dom text := nullif(lower(btrim(coalesce(_domain,''))), ''); _id uuid;
BEGIN
  IF public.diq_sales_role(_uid) IS NULL THEN RAISE EXCEPTION 'DealerIQ Sales access required' USING ERRCODE='42501'; END IF;
  IF _key = '' THEN RAISE EXCEPTION 'Company name is required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('diq_sales_partner:' || _key));
  SELECT p.id INTO _id FROM public.diq_sales_partners p WHERE p.name_key=_key OR (_dom IS NOT NULL AND p.domain=_dom) ORDER BY (p.name_key=_key) DESC LIMIT 1;
  IF _id IS NOT NULL THEN
    RETURN QUERY SELECT CASE WHEN public.diq_sales_partner_can_access(_uid,_id) THEN _id END, true, public.diq_sales_partner_can_access(_uid,_id);
    RETURN;
  END IF;
  INSERT INTO public.diq_sales_partners (name, name_key, domain, website, category, region, size_tier, source, source_note, catalog_key, family_note, notes, owner_id, created_by)
  VALUES (btrim(_name), _key, _dom, nullif(btrim(coalesce(_website,'')),''), coalesce(nullif(_category,''),'other'), coalesce(nullif(_region,''),'unknown'), coalesce(nullif(_size_tier,''),'unknown'),
          _source, nullif(btrim(coalesce(_source_note,'')),''), nullif(_catalog_key,''), nullif(btrim(coalesce(_family_note,'')),''), nullif(btrim(coalesce(_notes,'')),''), _uid, _uid)
  RETURNING id INTO _id;
  RETURN QUERY SELECT _id, false, true;
END $$;

CREATE TABLE public.diq_sales_partner_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.diq_sales_partners(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 200),
  role_title text CHECK (role_title IS NULL OR length(role_title) <= 200),
  email text CHECK (email IS NULL OR (length(email) <= 320 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  email_key text GENERATED ALWAYS AS (nullif(lower(btrim(email)), '')) STORED,
  phone text CHECK (phone IS NULL OR length(phone) <= 80),
  source text NOT NULL DEFAULT '' CHECK (source IN ('','company_website','referral','event','inbound','existing_relationship','other')),
  source_note text CHECK (source_note IS NULL OR length(source_note) <= 500),
  source_date date,
  permission text NOT NULL DEFAULT 'unknown' CHECK (permission IN ('unknown','business_role','existing_relationship','requested_contact','opted_in')),
  eligibility text NOT NULL DEFAULT 'unreviewed' CHECK (eligibility IN ('unreviewed','eligible','not_eligible')),
  verification text NOT NULL DEFAULT 'unverified' CHECK (verification IN ('unverified','verified')),
  do_not_contact boolean NOT NULL DEFAULT false,
  country text CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  country_reviewed boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX diq_sales_partner_contacts_email_uq ON public.diq_sales_partner_contacts (partner_id, email_key) WHERE email_key IS NOT NULL;
CREATE INDEX diq_sales_partner_contacts_partner_idx ON public.diq_sales_partner_contacts (partner_id);
CREATE INDEX diq_sales_partner_contacts_email_idx ON public.diq_sales_partner_contacts (email_key);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diq_sales_partner_contacts TO authenticated;
GRANT ALL ON public.diq_sales_partner_contacts TO service_role;
ALTER TABLE public.diq_sales_partner_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read partner contacts" ON public.diq_sales_partner_contacts FOR SELECT TO authenticated USING (public.diq_sales_partner_can_access(auth.uid(), partner_id));
CREATE POLICY "add partner contacts" ON public.diq_sales_partner_contacts FOR INSERT TO authenticated WITH CHECK (created_by=auth.uid() AND public.diq_sales_partner_can_access(auth.uid(), partner_id));
CREATE POLICY "edit partner contacts" ON public.diq_sales_partner_contacts FOR UPDATE TO authenticated USING (public.diq_sales_partner_can_access(auth.uid(), partner_id)) WITH CHECK (public.diq_sales_partner_can_access(auth.uid(), partner_id));
CREATE POLICY "delete partner contacts" ON public.diq_sales_partner_contacts FOR DELETE TO authenticated USING (public.diq_sales_partner_can_access(auth.uid(), partner_id));
CREATE FUNCTION public.diq_sales_contact_touch() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP='UPDATE' AND (NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.partner_id IS DISTINCT FROM OLD.partner_id) THEN RAISE EXCEPTION 'Contact origin cannot be changed' USING ERRCODE='42501'; END IF;
  NEW.updated_at := now(); RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_contact_touch BEFORE INSERT OR UPDATE ON public.diq_sales_partner_contacts FOR EACH ROW EXECUTE FUNCTION public.diq_sales_contact_touch();

-- Shared do-not-email list for the whole corporate Sales team.
CREATE TABLE public.diq_sales_suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_key text NOT NULL UNIQUE CHECK (email_key = lower(btrim(email_key)) AND email_key ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  reason text NOT NULL CHECK (reason IN ('opt_out','bounce','do_not_contact','manual')),
  note text CHECK (note IS NULL OR length(note) <= 500),
  campaign_id uuid,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.diq_sales_suppressions TO authenticated;
GRANT ALL ON public.diq_sales_suppressions TO service_role;
ALTER TABLE public.diq_sales_suppressions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read suppressions" ON public.diq_sales_suppressions FOR SELECT TO authenticated USING (public.diq_sales_is_manager(auth.uid()) OR (public.diq_sales_role(auth.uid()) IS NOT NULL AND created_by=auth.uid()));
CREATE POLICY "managers remove suppressions" ON public.diq_sales_suppressions FOR DELETE TO authenticated USING (public.diq_sales_is_manager(auth.uid()));

CREATE FUNCTION public.diq_sales_suppress(_email text, _reason text, _note text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _n int;
BEGIN
  IF public.diq_sales_role(_uid) IS NULL THEN RAISE EXCEPTION 'DealerIQ Sales access required' USING ERRCODE='42501'; END IF;
  INSERT INTO public.diq_sales_suppressions (email_key, reason, note, created_by)
  VALUES (lower(btrim(_email)), coalesce(nullif(_reason,''),'manual'), nullif(btrim(coalesce(_note,'')),''), _uid) ON CONFLICT (email_key) DO NOTHING;
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n > 0;
END $$;

-- Live reasons a contact must not be emailed. Internal: used only by the checked campaign steps below.
CREATE FUNCTION public.diq_sales_contact_holds(_c public.diq_sales_partner_contacts) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN _c.email_key IS NULL THEN 'missing_email' END,
    CASE WHEN _c.source = '' THEN 'missing_source' END,
    CASE WHEN _c.permission = 'unknown' THEN 'missing_permission' END,
    CASE WHEN _c.eligibility = 'unreviewed' THEN 'eligibility_unreviewed' WHEN _c.eligibility = 'not_eligible' THEN 'not_eligible' END,
    CASE WHEN _c.country IS NULL THEN 'country_unknown' WHEN _c.country <> 'US' AND NOT _c.country_reviewed THEN 'country_unreviewed' END,
    CASE WHEN _c.do_not_contact THEN 'do_not_contact' END,
    (SELECT 'suppressed_' || s.reason FROM public.diq_sales_suppressions s WHERE s.email_key = _c.email_key)
  ], NULL)
$$;
REVOKE ALL ON FUNCTION public.diq_sales_contact_holds(public.diq_sales_partner_contacts) FROM PUBLIC, anon, authenticated;

CREATE TABLE public.diq_sales_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  owner_id uuid NOT NULL,
  created_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','approved','stopped')),
  segment jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(segment) = 'object'),
  subject text NOT NULL DEFAULT '' CHECK (length(subject) <= 300),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 10000),
  followup_subject text NOT NULL DEFAULT '' CHECK (length(followup_subject) <= 300),
  followup_body text NOT NULL DEFAULT '' CHECK (length(followup_body) <= 10000),
  sender_name text NOT NULL DEFAULT '' CHECK (length(sender_name) <= 200),
  sender_email text NOT NULL DEFAULT '' CHECK (length(sender_email) <= 320),
  reply_to text NOT NULL DEFAULT '' CHECK (length(reply_to) <= 320),
  postal_address text NOT NULL DEFAULT '' CHECK (length(postal_address) <= 500),
  schedule_note text NOT NULL DEFAULT '' CHECK (length(schedule_note) <= 300),
  batch_cap integer NOT NULL DEFAULT 25 CHECK (batch_cap BETWEEN 1 AND 100),
  content_version integer NOT NULL DEFAULT 1,
  audience_version integer NOT NULL DEFAULT 0,
  approved_content_version integer,
  approved_audience_version integer,
  approved_by uuid,
  approved_at timestamptz,
  approved_snapshot jsonb,
  submitted_by uuid,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diq_sales_campaigns_owner_idx ON public.diq_sales_campaigns (owner_id);
GRANT SELECT, DELETE ON public.diq_sales_campaigns TO authenticated;
GRANT INSERT (name, owner_id, created_by, segment, subject, body, followup_subject, followup_body, sender_name, sender_email, reply_to, postal_address, schedule_note, batch_cap) ON public.diq_sales_campaigns TO authenticated;
GRANT UPDATE (name, segment, subject, body, followup_subject, followup_body, sender_name, sender_email, reply_to, postal_address, schedule_note, batch_cap) ON public.diq_sales_campaigns TO authenticated;
GRANT ALL ON public.diq_sales_campaigns TO service_role;
ALTER TABLE public.diq_sales_campaigns ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.diq_sales_campaign_can_access(_uid uuid, _campaign uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.diq_sales_role(_uid) IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.diq_sales_campaigns c WHERE c.id=_campaign AND (public.diq_sales_is_manager(_uid) OR c.owner_id=_uid))
$$;

CREATE TABLE public.diq_sales_campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.diq_sales_campaigns(id) ON DELETE CASCADE,
  audience_version integer NOT NULL,
  partner_id uuid NOT NULL,
  contact_id uuid NOT NULL,
  email_key text,
  full_name text NOT NULL,
  company_name text NOT NULL,
  category text NOT NULL,
  country text,
  hold_reasons text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diq_sales_campaign_recipients_campaign_idx ON public.diq_sales_campaign_recipients (campaign_id, audience_version);
GRANT SELECT ON public.diq_sales_campaign_recipients TO authenticated;
GRANT ALL ON public.diq_sales_campaign_recipients TO service_role;
ALTER TABLE public.diq_sales_campaign_recipients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read campaign recipients" ON public.diq_sales_campaign_recipients FOR SELECT TO authenticated USING (public.diq_sales_campaign_can_access(auth.uid(), campaign_id));

-- Every row is a simulation record. No table or column here represents a delivered email.
CREATE TABLE public.diq_sales_campaign_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.diq_sales_campaigns(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL,
  contact_id uuid NOT NULL,
  email_key text NOT NULL,
  full_name text NOT NULL,
  company_name text NOT NULL,
  step integer NOT NULL CHECK (step IN (1,2)),
  idempotency_key text NOT NULL UNIQUE,
  mode text NOT NULL DEFAULT 'simulation' CHECK (mode = 'simulation'),
  status text NOT NULL DEFAULT 'simulated' CHECK (status = 'simulated'),
  content_version integer NOT NULL,
  audience_version integer NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, step, email_key)
);
CREATE INDEX diq_sales_campaign_messages_campaign_idx ON public.diq_sales_campaign_messages (campaign_id);
GRANT SELECT ON public.diq_sales_campaign_messages TO authenticated;
GRANT ALL ON public.diq_sales_campaign_messages TO service_role;
ALTER TABLE public.diq_sales_campaign_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read campaign messages" ON public.diq_sales_campaign_messages FOR SELECT TO authenticated USING (public.diq_sales_campaign_can_access(auth.uid(), campaign_id));

CREATE TABLE public.diq_sales_campaign_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.diq_sales_campaigns(id) ON DELETE CASCADE,
  actor_id uuid,
  kind text NOT NULL CHECK (kind IN ('created','content_edited','audience_built','submitted','approved','approval_invalidated','returned','dispatch_simulated','outcome_reply','outcome_meeting','outcome_bounce','outcome_opt_out','live_send_blocked','stopped')),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  message_id uuid,
  email_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diq_sales_campaign_events_campaign_idx ON public.diq_sales_campaign_events (campaign_id, created_at);
CREATE INDEX diq_sales_campaign_events_email_idx ON public.diq_sales_campaign_events (campaign_id, email_key);
CREATE UNIQUE INDEX diq_sales_campaign_events_outcome_uq ON public.diq_sales_campaign_events (message_id, kind) WHERE message_id IS NOT NULL;
GRANT SELECT ON public.diq_sales_campaign_events TO authenticated;
GRANT ALL ON public.diq_sales_campaign_events TO service_role;
ALTER TABLE public.diq_sales_campaign_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read campaign events" ON public.diq_sales_campaign_events FOR SELECT TO authenticated USING (public.diq_sales_campaign_can_access(auth.uid(), campaign_id));

CREATE POLICY "read own or managed campaigns" ON public.diq_sales_campaigns FOR SELECT TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND (public.diq_sales_is_manager(auth.uid()) OR owner_id=auth.uid()));
CREATE POLICY "staff create own campaigns" ON public.diq_sales_campaigns FOR INSERT TO authenticated
  WITH CHECK (public.diq_sales_role(auth.uid()) IS NOT NULL AND owner_id=auth.uid() AND created_by=auth.uid());
CREATE POLICY "edit own or managed campaigns" ON public.diq_sales_campaigns FOR UPDATE TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND status <> 'stopped' AND (public.diq_sales_is_manager(auth.uid()) OR owner_id=auth.uid()))
  WITH CHECK (public.diq_sales_role(auth.uid()) IS NOT NULL);
CREATE POLICY "delete unsent campaigns" ON public.diq_sales_campaigns FOR DELETE TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND (public.diq_sales_is_manager(auth.uid()) OR owner_id=auth.uid())
         AND NOT EXISTS (SELECT 1 FROM public.diq_sales_campaign_messages m WHERE m.campaign_id = id));

-- Any change to the message, sender, timing or audience filter cancels an existing review or approval.
CREATE FUNCTION public.diq_sales_campaign_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'draft'; NEW.content_version := 1; NEW.audience_version := 0;
    NEW.approved_content_version := NULL; NEW.approved_audience_version := NULL; NEW.approved_by := NULL; NEW.approved_at := NULL; NEW.approved_snapshot := NULL;
    RETURN NEW;
  END IF;
  IF (NEW.name, NEW.segment, NEW.subject, NEW.body, NEW.followup_subject, NEW.followup_body, NEW.sender_name, NEW.sender_email, NEW.reply_to, NEW.postal_address, NEW.schedule_note, NEW.batch_cap)
     IS DISTINCT FROM (OLD.name, OLD.segment, OLD.subject, OLD.body, OLD.followup_subject, OLD.followup_body, OLD.sender_name, OLD.sender_email, OLD.reply_to, OLD.postal_address, OLD.schedule_note, OLD.batch_cap) THEN
    IF OLD.status = 'stopped' THEN RAISE EXCEPTION 'A stopped campaign cannot be edited' USING ERRCODE='42501'; END IF;
    NEW.content_version := OLD.content_version + 1;
    IF OLD.status IN ('in_review','approved') THEN
      NEW.status := 'draft'; NEW.approved_content_version := NULL; NEW.approved_audience_version := NULL; NEW.approved_by := NULL; NEW.approved_at := NULL; NEW.approved_snapshot := NULL;
      INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (OLD.id, auth.uid(), 'approval_invalidated', jsonb_build_object('reason','content_edited','was',OLD.status));
    END IF;
    INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (OLD.id, auth.uid(), 'content_edited', jsonb_build_object('content_version', NEW.content_version));
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_campaign_guard BEFORE INSERT OR UPDATE ON public.diq_sales_campaigns FOR EACH ROW EXECUTE FUNCTION public.diq_sales_campaign_guard();
CREATE FUNCTION public.diq_sales_campaign_created() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind) VALUES (NEW.id, auth.uid(), 'created'); RETURN NULL;
END $$;
CREATE TRIGGER diq_sales_campaign_created AFTER INSERT ON public.diq_sales_campaigns FOR EACH ROW EXECUTE FUNCTION public.diq_sales_campaign_created();

-- Rebuilds the versioned audience from the saved partner segment, with a hold reason on every person who must not be emailed.
CREATE FUNCTION public.diq_sales_campaign_build_audience(_campaign uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); c public.diq_sales_campaigns; v int; seg jsonb; scope text; _total int; _ready int;
BEGIN
  IF NOT public.diq_sales_campaign_can_access(_uid, _campaign) THEN RAISE EXCEPTION 'Campaign not found or not yours' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM public.diq_sales_campaigns WHERE id=_campaign FOR UPDATE;
  IF c.status = 'stopped' THEN RAISE EXCEPTION 'This campaign is stopped'; END IF;
  seg := c.segment; scope := coalesce(seg->>'owner', 'mine');
  IF scope <> 'mine' AND NOT (public.diq_sales_is_manager(_uid) AND c.owner_id = _uid AND (scope = 'all' OR scope ~ '^[0-9a-f-]{36}$')) THEN scope := 'mine'; END IF;
  v := c.audience_version + 1;
  INSERT INTO public.diq_sales_campaign_recipients (campaign_id, audience_version, partner_id, contact_id, email_key, full_name, company_name, category, country, hold_reasons)
  SELECT c.id, v, p.id, ct.id, ct.email_key, ct.full_name, p.name, p.category, ct.country,
    public.diq_sales_contact_holds(ct)
    || CASE WHEN ct.email_key IS NOT NULL AND row_number() OVER (PARTITION BY coalesce(ct.email_key, ct.id::text) ORDER BY ct.created_at, ct.id) > 1 THEN ARRAY['duplicate'] ELSE '{}'::text[] END
    || CASE WHEN EXISTS (SELECT 1 FROM public.diq_sales_campaign_events e WHERE e.campaign_id=c.id AND e.email_key=ct.email_key AND e.kind IN ('outcome_reply','outcome_meeting','outcome_bounce','outcome_opt_out')) THEN ARRAY['prior_outcome'] ELSE '{}'::text[] END
  FROM public.diq_sales_partner_contacts ct JOIN public.diq_sales_partners p ON p.id = ct.partner_id
  WHERE p.stage <> 'closed'
    AND (scope = 'all' OR p.owner_id = CASE WHEN scope = 'mine' THEN c.owner_id ELSE scope::uuid END)
    AND (coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(seg->'categories')='array' THEN seg->'categories' END),0) = 0 OR seg->'categories' ? p.category)
    AND (coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(seg->'regions')='array' THEN seg->'regions' END),0) = 0 OR seg->'regions' ? p.region)
    AND (coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(seg->'stages')='array' THEN seg->'stages' END),0) = 0 OR seg->'stages' ? p.stage)
    AND (coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(seg->'size_tiers')='array' THEN seg->'size_tiers' END),0) = 0 OR seg->'size_tiers' ? p.size_tier);
  SELECT count(*), count(*) FILTER (WHERE hold_reasons = '{}') INTO _total, _ready FROM public.diq_sales_campaign_recipients WHERE campaign_id=c.id AND audience_version=v;
  IF c.status IN ('in_review','approved') THEN
    INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (c.id, _uid, 'approval_invalidated', jsonb_build_object('reason','audience_changed','was',c.status));
  END IF;
  UPDATE public.diq_sales_campaigns SET audience_version = v,
    status = CASE WHEN status IN ('in_review','approved') THEN 'draft' ELSE status END,
    approved_content_version = NULL, approved_audience_version = NULL, approved_by = NULL, approved_at = NULL, approved_snapshot = NULL
  WHERE id = c.id;
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (c.id, _uid, 'audience_built', jsonb_build_object('audience_version', v, 'total', _total, 'ready', _ready, 'held', _total - _ready));
  RETURN jsonb_build_object('audience_version', v, 'total', _total, 'ready', _ready, 'held', _total - _ready);
END $$;

CREATE FUNCTION public.diq_sales_campaign_submit(_campaign uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); c public.diq_sales_campaigns; _ready int;
BEGIN
  IF NOT public.diq_sales_campaign_can_access(_uid, _campaign) THEN RAISE EXCEPTION 'Campaign not found or not yours' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM public.diq_sales_campaigns WHERE id=_campaign FOR UPDATE;
  IF c.status <> 'draft' THEN RAISE EXCEPTION 'Only a draft can be sent for review'; END IF;
  IF btrim(c.subject) = '' OR btrim(c.body) = '' THEN RAISE EXCEPTION 'Add a subject and message first'; END IF;
  IF btrim(c.sender_name) = '' OR c.sender_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR c.reply_to !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Add the exact sender name, sender email and reply-to address first'; END IF;
  IF btrim(c.postal_address) = '' THEN RAISE EXCEPTION 'Add the business postal address first'; END IF;
  IF position('{{unsubscribe}}' in c.body) = 0 OR (btrim(c.followup_body) <> '' AND position('{{unsubscribe}}' in c.followup_body) = 0) THEN RAISE EXCEPTION 'Every message needs the {{unsubscribe}} line'; END IF;
  IF c.audience_version = 0 THEN RAISE EXCEPTION 'Build the audience first'; END IF;
  SELECT count(*) INTO _ready FROM public.diq_sales_campaign_recipients WHERE campaign_id=c.id AND audience_version=c.audience_version AND hold_reasons='{}';
  IF _ready = 0 THEN RAISE EXCEPTION 'No one in this audience is cleared to email yet'; END IF;
  UPDATE public.diq_sales_campaigns SET status='in_review', submitted_by=_uid, submitted_at=now() WHERE id=c.id;
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (c.id, _uid, 'submitted', jsonb_build_object('content_version', c.content_version, 'audience_version', c.audience_version, 'ready', _ready));
END $$;

CREATE FUNCTION public.diq_sales_campaign_approve(_campaign uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); c public.diq_sales_campaigns; _ready int; _snap jsonb;
BEGIN
  IF NOT public.diq_sales_is_manager(_uid) THEN RAISE EXCEPTION 'Only a sales manager can approve a campaign' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM public.diq_sales_campaigns WHERE id=_campaign FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Campaign not found'; END IF;
  IF c.status <> 'in_review' THEN RAISE EXCEPTION 'Only a campaign waiting for review can be approved'; END IF;
  -- Re-check the shared do-not-email list and every contact's current state at approval time.
  UPDATE public.diq_sales_campaign_recipients r SET hold_reasons = (
      SELECT coalesce(array_agg(DISTINCT x), '{}') FROM unnest(
        coalesce((SELECT public.diq_sales_contact_holds(ct) FROM public.diq_sales_partner_contacts ct WHERE ct.id = r.contact_id AND ct.email_key IS NOT DISTINCT FROM r.email_key), ARRAY['contact_changed'])
        || ARRAY(SELECT h FROM unnest(r.hold_reasons) h WHERE h IN ('duplicate','prior_outcome'))) x)
  WHERE r.campaign_id = c.id AND r.audience_version = c.audience_version;
  SELECT count(*) INTO _ready FROM public.diq_sales_campaign_recipients WHERE campaign_id=c.id AND audience_version=c.audience_version AND hold_reasons='{}';
  IF _ready = 0 THEN RAISE EXCEPTION 'No one in this audience is cleared to email any more'; END IF;
  _snap := jsonb_build_object('subject', c.subject, 'body', c.body, 'followup_subject', c.followup_subject, 'followup_body', c.followup_body, 'sender_name', c.sender_name, 'sender_email', c.sender_email,
    'reply_to', c.reply_to, 'postal_address', c.postal_address, 'schedule_note', c.schedule_note, 'batch_cap', c.batch_cap, 'segment', c.segment, 'ready', _ready);
  UPDATE public.diq_sales_campaigns SET status='approved', approved_content_version=c.content_version, approved_audience_version=c.audience_version, approved_by=_uid, approved_at=now(), approved_snapshot=_snap WHERE id=c.id;
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (c.id, _uid, 'approved', jsonb_build_object('content_version', c.content_version, 'audience_version', c.audience_version, 'ready', _ready));
  RETURN jsonb_build_object('ready', _ready);
END $$;

CREATE FUNCTION public.diq_sales_campaign_return(_campaign uuid, _note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); c public.diq_sales_campaigns;
BEGIN
  IF NOT public.diq_sales_is_manager(_uid) THEN RAISE EXCEPTION 'Only a sales manager can return a campaign' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM public.diq_sales_campaigns WHERE id=_campaign FOR UPDATE;
  IF c.id IS NULL OR c.status NOT IN ('in_review','approved') THEN RAISE EXCEPTION 'Only a campaign in review or approved can be returned'; END IF;
  UPDATE public.diq_sales_campaigns SET status='draft', approved_content_version=NULL, approved_audience_version=NULL, approved_by=NULL, approved_at=NULL, approved_snapshot=NULL WHERE id=c.id;
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (c.id, _uid, 'returned', jsonb_build_object('note', left(coalesce(_note,''), 500)));
END $$;

CREATE FUNCTION public.diq_sales_campaign_stop(_campaign uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF NOT public.diq_sales_campaign_can_access(_uid, _campaign) THEN RAISE EXCEPTION 'Campaign not found or not yours' USING ERRCODE='42501'; END IF;
  UPDATE public.diq_sales_campaigns SET status='stopped', approved_content_version=NULL, approved_audience_version=NULL, approved_by=NULL, approved_at=NULL WHERE id=_campaign AND status <> 'stopped';
  IF FOUND THEN INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind) VALUES (_campaign, _uid, 'stopped'); END IF;
END $$;

-- Simulated dispatch of one step. Records simulation rows only; nothing leaves the database.
CREATE FUNCTION public.diq_sales_campaign_dispatch_sim(_campaign uuid, _step integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); c public.diq_sales_campaigns; r record; _holds text[]; _sim int := 0; _held int := 0; _left int := 0; _n int;
BEGIN
  IF NOT public.diq_sales_campaign_can_access(_uid, _campaign) THEN RAISE EXCEPTION 'Campaign not found or not yours' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM public.diq_sales_campaigns WHERE id=_campaign FOR UPDATE;
  IF c.status <> 'approved' OR c.approved_content_version IS DISTINCT FROM c.content_version OR c.approved_audience_version IS DISTINCT FROM c.audience_version THEN
    RAISE EXCEPTION 'This exact message and audience must be approved by a sales manager first';
  END IF;
  IF _step NOT IN (1,2) THEN RAISE EXCEPTION 'Unknown step'; END IF;
  IF _step = 2 AND btrim(c.followup_body) = '' THEN RAISE EXCEPTION 'This campaign has no follow-up message'; END IF;
  FOR r IN
    SELECT rc.* FROM public.diq_sales_campaign_recipients rc
    WHERE rc.campaign_id=c.id AND rc.audience_version=c.audience_version AND rc.hold_reasons='{}' AND rc.email_key IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.diq_sales_campaign_messages m WHERE m.campaign_id=c.id AND m.step=_step AND m.email_key=rc.email_key)
      AND (_step = 1 OR EXISTS (SELECT 1 FROM public.diq_sales_campaign_messages m WHERE m.campaign_id=c.id AND m.step=1 AND m.email_key=rc.email_key))
    ORDER BY rc.created_at, rc.id
  LOOP
    SELECT coalesce((SELECT public.diq_sales_contact_holds(ct) FROM public.diq_sales_partner_contacts ct WHERE ct.id=r.contact_id AND ct.email_key IS NOT DISTINCT FROM r.email_key), ARRAY['contact_changed']) INTO _holds;
    IF EXISTS (SELECT 1 FROM public.diq_sales_campaign_events e WHERE e.campaign_id=c.id AND e.email_key=r.email_key AND e.kind IN ('outcome_reply','outcome_meeting','outcome_bounce','outcome_opt_out')) THEN
      _holds := _holds || ARRAY['prior_outcome'];
    END IF;
    IF _holds <> '{}' THEN
      UPDATE public.diq_sales_campaign_recipients SET hold_reasons = _holds WHERE id = r.id;
      _held := _held + 1; CONTINUE;
    END IF;
    IF _sim >= least(c.batch_cap, 100) THEN _left := _left + 1; CONTINUE; END IF;
    INSERT INTO public.diq_sales_campaign_messages (campaign_id, recipient_id, contact_id, email_key, full_name, company_name, step, idempotency_key, content_version, audience_version, created_by)
    VALUES (c.id, r.id, r.contact_id, r.email_key, r.full_name, r.company_name, _step, c.id::text || ':' || _step::text || ':' || r.email_key, c.content_version, c.audience_version, _uid)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS _n = ROW_COUNT;
    _sim := _sim + _n;
  END LOOP;
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (c.id, _uid, 'dispatch_simulated', jsonb_build_object('mode','simulation','step',_step,'simulated',_sim,'held',_held,'remaining',_left,'batch_cap',c.batch_cap));
  RETURN jsonb_build_object('mode','simulation','step',_step,'simulated',_sim,'held',_held,'remaining',_left);
END $$;

-- Staff record what happened. Opt-outs and bounces go on the shared do-not-email list; any outcome stops follow-ups.
CREATE FUNCTION public.diq_sales_campaign_record_outcome(_message uuid, _kind text, _note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); m public.diq_sales_campaign_messages;
BEGIN
  SELECT * INTO m FROM public.diq_sales_campaign_messages WHERE id=_message;
  IF m.id IS NULL OR NOT public.diq_sales_campaign_can_access(_uid, m.campaign_id) THEN RAISE EXCEPTION 'Message not found or not yours' USING ERRCODE='42501'; END IF;
  IF _kind NOT IN ('reply','meeting','bounce','opt_out') THEN RAISE EXCEPTION 'Unknown outcome'; END IF;
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail, message_id, email_key)
  VALUES (m.campaign_id, _uid, 'outcome_' || _kind, jsonb_build_object('note', left(coalesce(_note,''), 500), 'step', m.step, 'recorded_by_staff', true), m.id, m.email_key)
  ON CONFLICT DO NOTHING;
  IF _kind IN ('bounce','opt_out') THEN
    INSERT INTO public.diq_sales_suppressions (email_key, reason, note, campaign_id, created_by) VALUES (m.email_key, _kind, 'Recorded from a campaign outcome', m.campaign_id, _uid) ON CONFLICT (email_key) DO NOTHING;
  END IF;
  UPDATE public.diq_sales_campaign_recipients SET hold_reasons = array_append(hold_reasons, 'prior_outcome')
  WHERE campaign_id = m.campaign_id AND email_key = m.email_key AND NOT ('prior_outcome' = ANY(hold_reasons));
END $$;

-- Records that a live send was attempted and refused. There is no live path.
CREATE FUNCTION public.diq_sales_campaign_log_live_block(_campaign uuid, _reasons text[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF NOT public.diq_sales_campaign_can_access(_uid, _campaign) THEN RAISE EXCEPTION 'Campaign not found or not yours' USING ERRCODE='42501'; END IF;
  INSERT INTO public.diq_sales_campaign_events (campaign_id, actor_id, kind, detail) VALUES (_campaign, _uid, 'live_send_blocked', jsonb_build_object('reasons', to_jsonb(coalesce(_reasons, '{}'::text[]))));
END $$;

REVOKE ALL ON FUNCTION public.diq_sales_partner_save(text,text,text,text,text,text,text,text,text,text,text), public.diq_sales_suppress(text,text,text), public.diq_sales_campaign_build_audience(uuid),
  public.diq_sales_campaign_submit(uuid), public.diq_sales_campaign_approve(uuid), public.diq_sales_campaign_return(uuid,text), public.diq_sales_campaign_stop(uuid),
  public.diq_sales_campaign_dispatch_sim(uuid,integer), public.diq_sales_campaign_record_outcome(uuid,text,text), public.diq_sales_campaign_log_live_block(uuid,text[]),
  public.diq_sales_partner_can_access(uuid,uuid), public.diq_sales_campaign_can_access(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_partner_save(text,text,text,text,text,text,text,text,text,text,text), public.diq_sales_suppress(text,text,text), public.diq_sales_campaign_build_audience(uuid),
  public.diq_sales_campaign_submit(uuid), public.diq_sales_campaign_approve(uuid), public.diq_sales_campaign_return(uuid,text), public.diq_sales_campaign_stop(uuid),
  public.diq_sales_campaign_dispatch_sim(uuid,integer), public.diq_sales_campaign_record_outcome(uuid,text,text), public.diq_sales_campaign_log_live_block(uuid,text[]),
  public.diq_sales_partner_can_access(uuid,uuid), public.diq_sales_campaign_can_access(uuid,uuid) TO authenticated, service_role;