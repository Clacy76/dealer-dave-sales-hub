CREATE TABLE public.marketing_settings (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  brand_guidelines text NOT NULL DEFAULT '' CHECK (length(brand_guidelines) <= 4000),
  banned_phrases text[] NOT NULL DEFAULT ARRAY['guaranteed approval','everyone approved','no credit check','lowest price guaranteed']::text[],
  allowed_channels text[] NOT NULL DEFAULT ARRAY['facebook','instagram','tiktok','blog','google_business','x']::text[],
  rep_self_approve_personal boolean NOT NULL DEFAULT false,
  official_requires_manager boolean NOT NULL DEFAULT true,
  posting_start time NOT NULL DEFAULT '08:00',
  posting_end time NOT NULL DEFAULT '20:00',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.marketing_settings TO authenticated;
GRANT ALL ON public.marketing_settings TO service_role;
ALTER TABLE public.marketing_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY ms_read ON public.marketing_settings FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY ms_ins ON public.marketing_settings FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY ms_upd ON public.marketing_settings FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

CREATE TABLE public.marketing_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  details text NOT NULL DEFAULT '' CHECK (length(details) <= 1000),
  disclaimer text NOT NULL DEFAULT '' CHECK (length(disclaimer) <= 1000),
  starts_on date, ends_on date,
  approved boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_promotions TO authenticated;
GRANT ALL ON public.marketing_promotions TO service_role;
ALTER TABLE public.marketing_promotions ENABLE ROW LEVEL SECURITY;
CREATE POLICY mp_read ON public.marketing_promotions FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY mp_write ON public.marketing_promotions FOR ALL TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

CREATE TABLE public.marketing_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('facebook','instagram','tiktok','blog','google_business','x','linkedin','youtube')),
  scope text NOT NULL CHECK (scope IN ('official','personal')),
  owner_user_id uuid,
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 120),
  handle_or_url text CHECK (length(handle_or_url) <= 300),
  allowed boolean NOT NULL DEFAULT true,
  connection_status text NOT NULL DEFAULT 'not_connected' CHECK (connection_status IN ('not_connected')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.marketing_accounts.connection_status IS 'Only not_connected exists until an authorized OAuth publishing adapter is built; never store tokens here.';
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_accounts TO authenticated;
GRANT ALL ON public.marketing_accounts TO service_role;
ALTER TABLE public.marketing_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY ma_read ON public.marketing_accounts FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY ma_write ON public.marketing_accounts FOR ALL TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

CREATE TABLE public.marketing_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  scope text NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal','official')),
  channel text NOT NULL CHECK (channel IN ('facebook','instagram','tiktok','blog','google_business','x','linkedin','youtube')),
  account_id uuid REFERENCES public.marketing_accounts(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected','scheduled','published','failed')),
  title text NOT NULL DEFAULT '' CHECK (length(title) <= 200),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 20000),
  hashtags text[] NOT NULL DEFAULT '{}',
  media_concept text NOT NULL DEFAULT '' CHECK (length(media_concept) <= 2000),
  vehicle_ids uuid[] NOT NULL DEFAULT '{}',
  photo_ids uuid[] NOT NULL DEFAULT '{}',
  promotion_id uuid REFERENCES public.marketing_promotions(id) ON DELETE SET NULL,
  ai_generated boolean NOT NULL DEFAULT false,
  guard_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  version integer NOT NULL DEFAULT 1,
  scheduled_for timestamptz,
  submitted_at timestamptz,
  decided_by uuid, decided_at timestamptz,
  rejection_reason text CHECK (length(rejection_reason) <= 500),
  published_at timestamptz, published_by uuid,
  published_url text CHECK (published_url IS NULL OR published_url ~ '^https://'),
  publish_method text CHECK (publish_method IN ('manual')),
  failure_reason text CHECK (length(failure_reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketing_posts_dealer ON public.marketing_posts (dealership_id, status, updated_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_posts TO authenticated;
GRANT ALL ON public.marketing_posts TO service_role;
ALTER TABLE public.marketing_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY mpost_read ON public.marketing_posts FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) AND (author_id = auth.uid() OR public.is_dealer_manager(auth.uid(), dealership_id) OR status = 'published'));
CREATE POLICY mpost_ins ON public.marketing_posts FOR INSERT TO authenticated
  WITH CHECK (public.is_member(auth.uid(), dealership_id) AND author_id = auth.uid() AND status = 'draft');
CREATE POLICY mpost_upd ON public.marketing_posts FOR UPDATE TO authenticated
  USING (author_id = auth.uid() AND status IN ('draft','rejected') AND public.is_member(auth.uid(), dealership_id))
  WITH CHECK (author_id = auth.uid() AND status IN ('draft','rejected'));
CREATE POLICY mpost_del ON public.marketing_posts FOR DELETE TO authenticated
  USING (author_id = auth.uid() AND status = 'draft');

CREATE TABLE public.marketing_post_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.marketing_posts(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  version integer NOT NULL,
  status text NOT NULL,
  snapshot jsonb NOT NULL,
  changed_by uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mpv_post ON public.marketing_post_versions (post_id, created_at);
GRANT SELECT ON public.marketing_post_versions TO authenticated;
GRANT ALL ON public.marketing_post_versions TO service_role;
ALTER TABLE public.marketing_post_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY mpv_read ON public.marketing_post_versions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.marketing_posts p WHERE p.id = post_id AND public.is_member(auth.uid(), p.dealership_id) AND (p.author_id = auth.uid() OR public.is_dealer_manager(auth.uid(), p.dealership_id))));

CREATE TABLE public.marketing_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','agent')),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 8000),
  proposals jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mcm_user ON public.marketing_chat_messages (dealership_id, user_id, created_at);
GRANT SELECT ON public.marketing_chat_messages TO authenticated;
GRANT ALL ON public.marketing_chat_messages TO service_role;
ALTER TABLE public.marketing_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY mcm_read ON public.marketing_chat_messages FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_member(auth.uid(), dealership_id));

-- Guard: status/decision fields change only through marketing_transition; content edits bump version; every change is versioned.
CREATE OR REPLACE FUNCTION public.marketing_post_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF current_setting('dq.mkt_rpc', true) IS DISTINCT FROM '1' THEN
      NEW.status := 'draft'; NEW.version := 1; NEW.decided_by := NULL; NEW.decided_at := NULL; NEW.published_at := NULL;
      NEW.published_by := NULL; NEW.published_url := NULL; NEW.publish_method := NULL; NEW.submitted_at := NULL; NEW.scheduled_for := NULL;
    END IF;
  ELSE
    IF current_setting('dq.mkt_rpc', true) IS DISTINCT FROM '1' THEN
      IF NEW.status IS DISTINCT FROM OLD.status OR NEW.decided_by IS DISTINCT FROM OLD.decided_by OR NEW.decided_at IS DISTINCT FROM OLD.decided_at
        OR NEW.published_at IS DISTINCT FROM OLD.published_at OR NEW.published_url IS DISTINCT FROM OLD.published_url OR NEW.published_by IS DISTINCT FROM OLD.published_by
        OR NEW.publish_method IS DISTINCT FROM OLD.publish_method OR NEW.scheduled_for IS DISTINCT FROM OLD.scheduled_for OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at
        OR NEW.author_id IS DISTINCT FROM OLD.author_id OR NEW.dealership_id IS DISTINCT FROM OLD.dealership_id OR NEW.ai_generated IS DISTINCT FROM OLD.ai_generated THEN
        RAISE EXCEPTION 'Status, approval and publishing fields change only through the approval workflow';
      END IF;
      IF NEW.status = 'rejected' THEN NEW.status := 'draft'; END IF;
    END IF;
    IF (NEW.body, NEW.title, NEW.hashtags, NEW.media_concept, NEW.channel, NEW.scope, NEW.vehicle_ids, NEW.photo_ids, NEW.promotion_id)
       IS DISTINCT FROM (OLD.body, OLD.title, OLD.hashtags, OLD.media_concept, OLD.channel, OLD.scope, OLD.vehicle_ids, OLD.photo_ids, OLD.promotion_id) THEN
      NEW.version := OLD.version + 1;
    ELSE
      NEW.version := OLD.version;
    END IF;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER marketing_post_guard BEFORE INSERT OR UPDATE ON public.marketing_posts FOR EACH ROW EXECUTE FUNCTION public.marketing_post_guard();

CREATE OR REPLACE FUNCTION public.marketing_post_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.marketing_post_versions (post_id, dealership_id, version, status, snapshot, changed_by, note)
  VALUES (NEW.id, NEW.dealership_id, NEW.version, NEW.status,
    jsonb_build_object('title', NEW.title, 'body', NEW.body, 'hashtags', NEW.hashtags, 'media_concept', NEW.media_concept, 'channel', NEW.channel, 'scope', NEW.scope,
      'vehicle_ids', NEW.vehicle_ids, 'photo_ids', NEW.photo_ids, 'promotion_id', NEW.promotion_id, 'scheduled_for', NEW.scheduled_for, 'published_url', NEW.published_url,
      'rejection_reason', NEW.rejection_reason, 'failure_reason', NEW.failure_reason),
    auth.uid(), CASE WHEN TG_OP = 'INSERT' THEN 'created' WHEN NEW.status IS DISTINCT FROM OLD.status THEN OLD.status || ' -> ' || NEW.status ELSE 'edited' END);
  INSERT INTO public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (NEW.dealership_id, auth.uid(), CASE WHEN TG_OP = 'INSERT' THEN 'marketing.created' WHEN NEW.status IS DISTINCT FROM OLD.status THEN 'marketing.' || NEW.status ELSE 'marketing.edited' END,
    'marketing_post', NEW.id, jsonb_build_object('version', NEW.version, 'channel', NEW.channel, 'scope', NEW.scope, 'ai_generated', NEW.ai_generated));
  RETURN NEW;
END $$;
CREATE TRIGGER marketing_post_history AFTER INSERT OR UPDATE ON public.marketing_posts FOR EACH ROW EXECUTE FUNCTION public.marketing_post_history();

-- Lifecycle authority. Publishing is manual confirmation only (no platform API connected): requires the live post's https URL.
CREATE OR REPLACE FUNCTION public.marketing_transition(_post uuid, _action text, _reason text DEFAULT NULL, _when timestamptz DEFAULT NULL, _url text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.marketing_posts; s public.marketing_settings; uid uuid := auth.uid(); mgr boolean; can_approve boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO p FROM public.marketing_posts WHERE id = _post FOR UPDATE;
  IF NOT FOUND OR NOT public.is_member(uid, p.dealership_id) THEN RAISE EXCEPTION 'Post not found'; END IF;
  SELECT * INTO s FROM public.marketing_settings WHERE dealership_id = p.dealership_id;
  mgr := public.is_dealer_manager(uid, p.dealership_id);
  IF p.author_id <> uid AND NOT mgr THEN RAISE EXCEPTION 'Post not found'; END IF;
  can_approve := mgr OR (p.scope = 'personal' AND p.author_id = uid AND coalesce(s.rep_self_approve_personal, false));
  PERFORM set_config('dq.mkt_rpc', '1', true);
  IF _action = 'submit' THEN
    IF p.author_id <> uid OR p.status NOT IN ('draft','rejected') THEN RAISE EXCEPTION 'Only the author can submit a draft'; END IF;
    IF s.allowed_channels IS NOT NULL AND NOT (p.channel = ANY (s.allowed_channels)) THEN RAISE EXCEPTION 'This channel is not allowed by your dealership'; END IF;
    UPDATE public.marketing_posts SET status = 'submitted', submitted_at = now(), rejection_reason = NULL, decided_by = NULL, decided_at = NULL WHERE id = _post;
  ELSIF _action IN ('approve','reject') THEN
    IF p.status <> 'submitted' THEN RAISE EXCEPTION 'Only submitted posts can be reviewed'; END IF;
    IF NOT can_approve THEN RAISE EXCEPTION 'You are not allowed to approve this post'; END IF;
    IF _action = 'reject' AND coalesce(trim(_reason), '') = '' THEN RAISE EXCEPTION 'Give a reason for rejecting'; END IF;
    UPDATE public.marketing_posts SET status = CASE WHEN _action = 'approve' THEN 'approved' ELSE 'rejected' END, decided_by = uid, decided_at = now(),
      rejection_reason = CASE WHEN _action = 'reject' THEN left(_reason, 500) END WHERE id = _post;
  ELSIF _action = 'schedule' THEN
    IF p.status NOT IN ('approved','scheduled') THEN RAISE EXCEPTION 'Only approved posts can be scheduled'; END IF;
    IF _when IS NULL OR _when <= now() THEN RAISE EXCEPTION 'Pick a future time'; END IF;
    UPDATE public.marketing_posts SET status = 'scheduled', scheduled_for = _when WHERE id = _post;
  ELSIF _action = 'mark_published' THEN
    IF p.status NOT IN ('approved','scheduled') THEN RAISE EXCEPTION 'Only approved posts can be marked published'; END IF;
    IF _url IS NULL OR _url !~ '^https://' THEN RAISE EXCEPTION 'Paste the https link of the live post'; END IF;
    UPDATE public.marketing_posts SET status = 'published', published_at = now(), published_by = uid, published_url = left(_url, 500), publish_method = 'manual' WHERE id = _post;
  ELSIF _action = 'mark_failed' THEN
    IF p.status NOT IN ('approved','scheduled') THEN RAISE EXCEPTION 'Only approved or scheduled posts can fail'; END IF;
    UPDATE public.marketing_posts SET status = 'failed', failure_reason = left(coalesce(_reason, 'Not posted'), 500) WHERE id = _post;
  ELSIF _action = 'reopen' THEN
    IF p.status IN ('published') THEN RAISE EXCEPTION 'Published posts cannot be reopened'; END IF;
    IF p.author_id <> uid THEN RAISE EXCEPTION 'Only the author can reopen'; END IF;
    UPDATE public.marketing_posts SET status = 'draft', scheduled_for = NULL, decided_by = NULL, decided_at = NULL, submitted_at = NULL WHERE id = _post;
  ELSE RAISE EXCEPTION 'Unknown action';
  END IF;
  PERFORM set_config('dq.mkt_rpc', '0', true);
  RETURN (SELECT status FROM public.marketing_posts WHERE id = _post);
END $$;
REVOKE ALL ON FUNCTION public.marketing_transition(uuid, text, text, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.marketing_transition(uuid, text, text, timestamptz, text) TO authenticated;