CREATE TABLE public.feed_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id),
  location_id uuid REFERENCES public.locations(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  provider text NOT NULL CHECK (provider IN ('vauto','cdk','tekion','custom')),
  transport text NOT NULL CHECK (transport IN ('https_pull','webhook_push','sftp','manual_file')),
  format text NOT NULL DEFAULT 'auto' CHECK (format IN ('auto','csv','json','xml')),
  url text CHECK (url IS NULL OR (url ~ '^https://' AND length(url) <= 2000)),
  auth_type text NOT NULL DEFAULT 'none' CHECK (auth_type IN ('none','bearer','basic','header')),
  auth_header_name text CHECK (auth_header_name IS NULL OR auth_header_name ~ '^[A-Za-z0-9-]{1,64}$'),
  has_credential boolean NOT NULL DEFAULT false,
  has_webhook_secret boolean NOT NULL DEFAULT false,
  mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  import_mode text NOT NULL DEFAULT 'upsert' CHECK (import_mode IN ('upsert','snapshot')),
  schedule_minutes integer NOT NULL DEFAULT 360 CHECK (schedule_minutes BETWEEN 15 AND 10080),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_approval','active','paused','error')),
  approved_by uuid,
  approved_at timestamptz,
  last_run_at timestamptz,
  last_success_at timestamptz,
  next_run_at timestamptz,
  consecutive_failures integer NOT NULL DEFAULT 0,
  last_error text,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.feed_sources TO authenticated;
GRANT ALL ON public.feed_sources TO service_role;
ALTER TABLE public.feed_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read feed sources" ON public.feed_sources FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Managers create feed sources" ON public.feed_sources FOR INSERT TO authenticated
  WITH CHECK (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner','sales_manager']::dealership_role[]) AND created_by = auth.uid());
CREATE POLICY "Managers update feed sources" ON public.feed_sources FOR UPDATE TO authenticated
  USING (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner','sales_manager']::dealership_role[]))
  WITH CHECK (public.has_dealership_role(auth.uid(), dealership_id, ARRAY['owner','sales_manager']::dealership_role[]));

-- Credentials never reach the browser: no grants to anon/authenticated.
CREATE TABLE public.feed_source_secrets (
  source_id uuid PRIMARY KEY REFERENCES public.feed_sources(id) ON DELETE CASCADE,
  credential text,
  webhook_secret text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.feed_source_secrets FROM anon, authenticated;
GRANT ALL ON public.feed_source_secrets TO service_role;
ALTER TABLE public.feed_source_secrets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.feed_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.feed_sources(id),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id),
  trigger text NOT NULL CHECK (trigger IN ('manual','schedule','webhook','test')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','succeeded','failed','skipped')),
  detected_format text,
  total_rows integer,
  valid_rows integer,
  error_rows integer,
  import_id uuid REFERENCES public.inventory_imports(id),
  content_sha256 text,
  error text,
  diagnosis text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX feed_runs_source_idx ON public.feed_runs(source_id, started_at DESC);
GRANT SELECT ON public.feed_runs TO authenticated;
GRANT ALL ON public.feed_runs TO service_role;
ALTER TABLE public.feed_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read feed runs" ON public.feed_runs FOR SELECT TO authenticated
  USING (public.is_member(auth.uid(), dealership_id) OR public.has_role(auth.uid(), 'platform_admin'));

-- Webhook replay protection.
CREATE TABLE public.feed_webhook_deliveries (
  source_id uuid NOT NULL REFERENCES public.feed_sources(id) ON DELETE CASCADE,
  delivery_id text NOT NULL CHECK (length(delivery_id) BETWEEN 8 AND 128),
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, delivery_id)
);
REVOKE ALL ON public.feed_webhook_deliveries FROM anon, authenticated;
GRANT ALL ON public.feed_webhook_deliveries TO service_role;
ALTER TABLE public.feed_webhook_deliveries ENABLE ROW LEVEL SECURITY;

-- Activation only through approve_feed_source; approval fields cannot be forged.
CREATE OR REPLACE FUNCTION public.feed_source_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('diq.feed_approval', true) = '1' OR current_user = 'service_role' THEN
    NEW.updated_at := now(); RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('draft','pending_approval') OR NEW.approved_by IS NOT NULL THEN
      RAISE EXCEPTION 'New feed sources start as draft';
    END IF;
    NEW.has_credential := false; NEW.has_webhook_secret := false;
    RETURN NEW;
  END IF;
  IF NEW.dealership_id <> OLD.dealership_id THEN RAISE EXCEPTION 'Feed source dealership cannot change'; END IF;
  IF NEW.approved_by IS DISTINCT FROM OLD.approved_by OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
     OR NEW.has_credential <> OLD.has_credential OR NEW.has_webhook_secret <> OLD.has_webhook_secret
     OR NEW.last_success_at IS DISTINCT FROM OLD.last_success_at OR NEW.consecutive_failures <> OLD.consecutive_failures THEN
    RAISE EXCEPTION 'Protected feed fields are managed by the server';
  END IF;
  IF NEW.status = 'active' AND OLD.status <> 'active' THEN RAISE EXCEPTION 'Activation requires owner approval'; END IF;
  IF NEW.status = 'error' AND OLD.status <> 'error' THEN RAISE EXCEPTION 'Error status is set by the server'; END IF;
  -- Any change to connection or mapping returns an active source to review.
  IF OLD.status = 'active' AND NEW.status = 'active' AND (NEW.url IS DISTINCT FROM OLD.url OR NEW.mapping <> OLD.mapping
     OR NEW.transport <> OLD.transport OR NEW.import_mode <> OLD.import_mode OR NEW.auth_type <> OLD.auth_type) THEN
    NEW.status := 'pending_approval'; NEW.approved_by := NULL; NEW.approved_at := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER feed_source_guard BEFORE INSERT OR UPDATE ON public.feed_sources
  FOR EACH ROW EXECUTE FUNCTION public.feed_source_guard();

CREATE OR REPLACE FUNCTION public.approve_feed_source(_source_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.feed_sources;
BEGIN
  SELECT * INTO s FROM feed_sources WHERE id = _source_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Feed source not found'; END IF;
  IF NOT (public.has_dealership_role(auth.uid(), s.dealership_id, ARRAY['owner']::dealership_role[]) OR public.has_role(auth.uid(), 'platform_admin')) THEN
    RAISE EXCEPTION 'Only the dealership owner can approve a feed' USING ERRCODE = '42501';
  END IF;
  IF s.status <> 'pending_approval' THEN RAISE EXCEPTION 'Submit the feed for approval first'; END IF;
  IF s.transport = 'sftp' THEN RAISE EXCEPTION 'SFTP delivery is not available yet'; END IF;
  IF s.mapping = '{}'::jsonb THEN RAISE EXCEPTION 'Map columns before approval'; END IF;
  IF NOT EXISTS (SELECT 1 FROM feed_runs WHERE source_id = s.id AND trigger = 'test' AND status = 'succeeded')
     AND s.transport = 'https_pull' THEN
    RAISE EXCEPTION 'Run a successful test preview before approval';
  END IF;
  PERFORM set_config('diq.feed_approval', '1', true);
  UPDATE feed_sources SET status = 'active', approved_by = auth.uid(), approved_at = now(),
    consecutive_failures = 0, last_error = NULL, next_run_at = now() WHERE id = s.id;
  INSERT INTO audit_events(dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (s.dealership_id, auth.uid(), 'feed.approved', 'feed_source', s.id, jsonb_build_object('provider', s.provider, 'transport', s.transport));
END $$;
REVOKE ALL ON FUNCTION public.approve_feed_source(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.approve_feed_source(uuid) TO authenticated;

-- Unattended (scheduled/webhook) commits run as the approving owner, and only while that owner keeps edit rights.
CREATE OR REPLACE FUNCTION public.commit_feed_import(_source_id uuid, _file_name text, _file_sha256 text, _rows jsonb, _errors jsonb, _total_rows int)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.feed_sources; _import uuid;
BEGIN
  SELECT * INTO s FROM feed_sources WHERE id = _source_id;
  IF NOT FOUND OR s.status <> 'active' OR s.approved_by IS NULL THEN RAISE EXCEPTION 'Feed is not approved and active'; END IF;
  IF NOT public.can_edit_inventory(s.approved_by, s.dealership_id) THEN RAISE EXCEPTION 'Approver no longer has inventory rights; re-approve the feed'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', s.approved_by, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', s.approved_by::text, true);
  _import := public.commit_inventory_import(s.dealership_id, s.location_id, _file_name, _file_sha256, s.import_mode, s.mapping, _rows, _errors, _total_rows);
  RETURN _import;
END $$;
REVOKE ALL ON FUNCTION public.commit_feed_import(uuid, text, text, jsonb, jsonb, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_feed_import(uuid, text, text, jsonb, jsonb, int) TO service_role;