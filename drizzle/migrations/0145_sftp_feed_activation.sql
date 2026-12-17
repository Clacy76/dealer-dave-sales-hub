-- Owner activation of SFTP inventory feeds (Curtis Lacy, Dec 17 2026).
-- Replaces the blanket "SFTP delivery is not available yet" refusal with real prerequisites:
-- a saved password and at least one successful read-only SFTP connection test.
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
  IF s.mapping = '{}'::jsonb THEN RAISE EXCEPTION 'Map columns before approval'; END IF;
  IF s.transport = 'https_pull' AND NOT EXISTS (
       SELECT 1 FROM feed_runs WHERE source_id = s.id AND trigger = 'test' AND status = 'succeeded') THEN
    RAISE EXCEPTION 'Run a successful test preview before approval';
  END IF;
  IF s.transport = 'sftp' THEN
    IF NOT EXISTS (SELECT 1 FROM feed_source_secrets WHERE source_id = s.id AND credential IS NOT NULL AND credential <> '') THEN
      RAISE EXCEPTION 'Save the SFTP password before approval';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM audit_events
      WHERE entity = 'feed_source' AND entity_id = s.id AND action = 'feed.sftp_preview_completed'
    ) THEN
      RAISE EXCEPTION 'Run a successful SFTP connection test before approval';
    END IF;
  END IF;
  PERFORM set_config('diq.feed_approval', '1', true);
  UPDATE feed_sources SET status = 'active', approved_by = auth.uid(), approved_at = now(),
    consecutive_failures = 0, last_error = NULL, next_run_at = now() WHERE id = s.id;
  INSERT INTO audit_events(dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (s.dealership_id, auth.uid(), 'feed.approved', 'feed_source', s.id, jsonb_build_object('provider', s.provider, 'transport', s.transport));
END $$;

REVOKE ALL ON FUNCTION public.approve_feed_source(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.approve_feed_source(uuid) TO authenticated;