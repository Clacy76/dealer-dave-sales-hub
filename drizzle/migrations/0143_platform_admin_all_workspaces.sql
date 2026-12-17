-- Owner decision Dec 17 2026: a platform administrator has owner-level access in every dealership
-- workspace, now and for dealerships added later. Access is a real owner membership marked
-- platform_granted, usable only while the person still holds platform_admin and (for their own
-- session) has completed two-step verification.
ALTER TABLE public.memberships ADD COLUMN IF NOT EXISTS platform_granted boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.memberships.platform_granted IS 'True when this owner membership exists only because the person is a platform administrator; honoured only with platform_admin role and an aal2 session.';

CREATE OR REPLACE FUNCTION public.is_member(_user_id uuid, _dealership_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.memberships m join public.dealerships d on d.id = m.dealership_id
    where m.user_id = _user_id and m.dealership_id = _dealership_id and m.active and d.deleted_at is null
      and (not m.platform_granted or (
        exists (select 1 from public.user_roles r where r.user_id = m.user_id and r.role = 'platform_admin')
        and (auth.uid() is null or auth.uid() <> _user_id or coalesce(auth.jwt()->>'aal','aal1') = 'aal2'))))
$function$;

CREATE OR REPLACE FUNCTION public.has_dealership_role(_user_id uuid, _dealership_id uuid, _roles dealership_role[])
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.memberships m join public.dealerships d on d.id = m.dealership_id
    where m.user_id = _user_id and m.dealership_id = _dealership_id and m.active and m.role = any(_roles) and d.deleted_at is null
      and (not m.platform_granted or (
        exists (select 1 from public.user_roles r where r.user_id = m.user_id and r.role = 'platform_admin')
        and (auth.uid() is null or auth.uid() <> _user_id or coalesce(auth.jwt()->>'aal','aal1') = 'aal2'))))
$function$;

-- Administrator-only memberships never receive store alerts, never get a store business card and
-- never count as the store's last remaining owner.
DO $do$
DECLARE def text; n text;
BEGIN
  FOREACH n IN ARRAY ARRAY['alert_managers','alert_route'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=n;
    IF position('NOT platform_granted' in def) = 0 THEN
      IF position('WHERE dealership_id = _d AND active AND role' in def) = 0 THEN RAISE EXCEPTION 'unexpected % body', n; END IF;
      EXECUTE replace(def, 'WHERE dealership_id = _d AND active AND role', 'WHERE dealership_id = _d AND active AND NOT platform_granted AND role');
    END IF;
  END LOOP;
  SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='ensure_member_profile_card';
  IF position('NOT platform_granted' in def) = 0 THEN
    IF position('AND user_id=_user AND active AND removed_at IS NULL' in def) = 0 THEN RAISE EXCEPTION 'unexpected ensure_member_profile_card body'; END IF;
    EXECUTE replace(def, 'AND user_id=_user AND active AND removed_at IS NULL', 'AND user_id=_user AND active AND removed_at IS NULL AND NOT platform_granted');
  END IF;
  SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='update_team_member';
  IF position('NOT platform_granted' in def) = 0 THEN
    IF def !~ 'INTO remaining_owners FROM public\.memberships\s+WHERE dealership_id=dealer AND active AND role' THEN RAISE EXCEPTION 'unexpected update_team_member body'; END IF;
    EXECUTE regexp_replace(def, '(INTO remaining_owners FROM public\.memberships\s+WHERE dealership_id=dealer AND active) AND role', '\1 AND NOT platform_granted AND role');
  END IF;
END $do$;

CREATE OR REPLACE FUNCTION public.platform_admin_sync_workspaces(_user uuid DEFAULT NULL, _dealer uuid DEFAULT NULL)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  INSERT INTO public.memberships(dealership_id, user_id, role, platform_granted)
  SELECT d.id, r.user_id, 'owner', true
  FROM public.dealerships d CROSS JOIN public.user_roles r
  WHERE r.role = 'platform_admin' AND d.deleted_at IS NULL
    AND (_user IS NULL OR r.user_id = _user) AND (_dealer IS NULL OR d.id = _dealer)
    AND NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.dealership_id = d.id AND m.user_id = r.user_id
                    AND m.role = 'owner' AND m.active AND m.removed_at IS NULL)
  ON CONFLICT (dealership_id, user_id, role) DO UPDATE SET active = true, platform_granted = true;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;
REVOKE EXECUTE ON FUNCTION public.platform_admin_sync_workspaces(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.platform_admin_role_workspaces()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'platform_admin' THEN PERFORM public.platform_admin_sync_workspaces(NEW.user_id, NULL); END IF;
    RETURN NEW;
  END IF;
  IF OLD.role = 'platform_admin' THEN
    UPDATE public.memberships SET active = false, removed_at = now()
    WHERE user_id = OLD.user_id AND platform_granted AND active;
  END IF;
  RETURN OLD;
END $function$;
REVOKE EXECUTE ON FUNCTION public.platform_admin_role_workspaces() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS platform_admin_role_workspaces ON public.user_roles;
CREATE TRIGGER platform_admin_role_workspaces AFTER INSERT OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.platform_admin_role_workspaces();

CREATE OR REPLACE FUNCTION public.platform_admin_dealership_workspaces()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.deleted_at IS NULL THEN PERFORM public.platform_admin_sync_workspaces(NULL, NEW.id); END IF;
  RETURN NULL;
END $function$;
REVOKE EXECUTE ON FUNCTION public.platform_admin_dealership_workspaces() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS platform_admin_dealership_created ON public.dealerships;
-- Deferred to commit so the creator's own owner membership is written first.
CREATE CONSTRAINT TRIGGER platform_admin_dealership_created AFTER INSERT ON public.dealerships
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.platform_admin_dealership_workspaces();
DROP TRIGGER IF EXISTS platform_admin_dealership_restored ON public.dealerships;
CREATE TRIGGER platform_admin_dealership_restored AFTER UPDATE OF deleted_at ON public.dealerships
  FOR EACH ROW WHEN (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION public.platform_admin_dealership_workspaces();

-- Current administrators receive every existing dealership.
SELECT public.platform_admin_sync_workspaces(NULL, NULL);