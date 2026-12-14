-- Replace one selected role, never the person's unrelated roles or identity.
-- Keep the unique role constraint and preserve both membership ids on collision.
CREATE OR REPLACE FUNCTION public.update_team_member(_membership_id uuid, _role public.dealership_role, _active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.memberships; target public.memberships; dealer uuid; actor uuid := auth.uid();
 actor_owner boolean; remaining_owners integer; changed boolean := false;
BEGIN
 IF actor IS NULL OR _role IS NULL OR _active IS NULL THEN RAISE EXCEPTION 'Signed-in store administrator and valid access values required'; END IF;
 SELECT dealership_id INTO dealer FROM public.memberships WHERE id=_membership_id;
 IF dealer IS NULL THEN RAISE EXCEPTION 'Team member not found'; END IF;
 -- Same lock order as profile removal. Serializes role swaps and last-owner checks.
 PERFORM 1 FROM public.dealerships WHERE id=dealer FOR UPDATE;
 IF NOT public.dealership_is_active(dealer) OR NOT public.is_dealer_manager(actor,dealer) THEN
  RAISE EXCEPTION 'Active dealership Owner or Admin access required' USING ERRCODE='42501';
 END IF;
 SELECT * INTO m FROM public.memberships WHERE id=_membership_id AND dealership_id=dealer FOR UPDATE;
 IF m.id IS NULL THEN RAISE EXCEPTION 'Team member not found'; END IF;
 actor_owner := public.is_dealer_owner(actor,dealer);
 IF m.user_id=actor THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
 IF NOT actor_owner AND (m.role=ANY(public.dealership_role_group('owner')) OR _role=ANY(public.dealership_role_group('owner')) OR EXISTS(
  SELECT 1 FROM public.memberships protected WHERE protected.dealership_id=dealer AND protected.user_id=m.user_id AND protected.role=ANY(public.dealership_role_group('owner'))
 )) THEN RAISE EXCEPTION 'Only dealership owners can manage owner access'; END IF;
 SELECT * INTO target FROM public.memberships WHERE dealership_id=dealer AND user_id=m.user_id AND role=_role FOR UPDATE;
 -- Check the projected result, counting the retained target exactly once.
 IF m.active AND m.role=ANY(public.dealership_role_group('owner')) THEN
  SELECT count(*) INTO remaining_owners FROM public.memberships
   WHERE dealership_id=dealer AND active AND role=ANY(public.dealership_role_group('owner'))
   AND id<>m.id AND (target.id IS NULL OR id<>target.id);
  IF _active AND _role=ANY(public.dealership_role_group('owner')) THEN remaining_owners := remaining_owners+1; END IF;
  IF remaining_owners=0 THEN RAISE EXCEPTION 'The dealership must keep at least one active owner'; END IF;
 END IF;
 IF target.id IS NULL OR target.id=m.id THEN
  changed := m.role IS DISTINCT FROM _role OR m.active IS DISTINCT FROM _active OR (_active AND m.removed_at IS NOT NULL);
  IF NOT changed THEN RETURN; END IF;
  BEGIN
   UPDATE public.memberships SET role=_role,active=_active WHERE id=m.id;
  EXCEPTION WHEN unique_violation THEN
   -- An invitation/onboarding upsert may add the target while the role edit waits.
   -- Its unique constraint is authoritative; reconcile only that exact target.
   SELECT * INTO target FROM public.memberships WHERE dealership_id=dealer AND user_id=m.user_id AND role=_role FOR UPDATE;
   IF target.id IS NULL OR target.id=m.id THEN RAISE; END IF;
  END;
 END IF;
 IF target.id IS NOT NULL AND target.id<>m.id THEN
  -- Retire only the selected source; retain its original role/id/location for history.
  -- The target keeps its id/location, and its existing restore trigger clears removed_at.
  changed := m.active OR m.removed_at IS NULL OR target.active IS DISTINCT FROM _active OR (_active AND target.removed_at IS NOT NULL);
  IF NOT changed THEN RETURN; END IF;
  UPDATE public.memberships SET active=false,removed_at=coalesce(removed_at,now()) WHERE id=m.id;
  UPDATE public.memberships SET active=_active WHERE id=target.id;
 END IF;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
 VALUES(dealer,actor,'membership.updated','membership',m.id,jsonb_build_object(
  'from_role',m.role,'to_role',_role,'from_active',m.active,'to_active',_active,
  'reconciled_membership_id',CASE WHEN target.id<>m.id THEN target.id ELSE NULL END,
  'target_from_active',target.active));
END $$;
REVOKE ALL ON FUNCTION public.update_team_member(uuid,public.dealership_role,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_team_member(uuid,public.dealership_role,boolean) TO authenticated;

-- The Team screen binds its mutation to the currently selected dealership.
CREATE OR REPLACE FUNCTION public.update_dealership_team_member(_dealership_id uuid,_membership_id uuid,_role public.dealership_role,_active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR _dealership_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.memberships WHERE id=_membership_id AND dealership_id=_dealership_id
 ) THEN RAISE EXCEPTION 'Team member not found in this dealership' USING ERRCODE='42501'; END IF;
 PERFORM public.update_team_member(_membership_id,_role,_active);
END $$;
REVOKE ALL ON FUNCTION public.update_dealership_team_member(uuid,uuid,public.dealership_role,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_dealership_team_member(uuid,uuid,public.dealership_role,boolean) TO authenticated;
