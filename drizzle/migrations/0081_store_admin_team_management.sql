CREATE OR REPLACE FUNCTION public.update_team_member(_membership_id uuid,_role public.dealership_role,_active boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.memberships; owners int; actor_owner boolean;
BEGIN
 IF auth.uid() IS NULL OR _role IS NULL OR _active IS NULL THEN RAISE EXCEPTION 'Signed-in store administrator and valid access values required'; END IF;
 SELECT * INTO m FROM public.memberships WHERE id=_membership_id FOR UPDATE;
 IF m.id IS NULL THEN RAISE EXCEPTION 'Team member not found'; END IF;
 IF NOT public.dealership_is_active(m.dealership_id) OR NOT public.has_dealership_role(auth.uid(),m.dealership_id,ARRAY['owner','sales_manager']::public.dealership_role[]) THEN RAISE EXCEPTION 'Active dealership Owner or Admin access required'; END IF;
 actor_owner=public.has_dealership_role(auth.uid(),m.dealership_id,ARRAY['owner']::public.dealership_role[]);
 IF m.user_id=auth.uid() THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
 IF NOT actor_owner AND (m.role='owner' OR _role='owner' OR EXISTS(SELECT 1 FROM public.memberships protected WHERE protected.dealership_id=m.dealership_id AND protected.user_id=m.user_id AND protected.role='owner')) THEN RAISE EXCEPTION 'Only dealership owners can manage owner access'; END IF;
 IF m.role='owner' AND m.active AND (_role<>'owner' OR NOT _active) THEN
  SELECT count(*) INTO owners FROM public.memberships WHERE dealership_id=m.dealership_id AND role='owner' AND active;
  IF owners<=1 THEN RAISE EXCEPTION 'The dealership must keep at least one active owner'; END IF;
 END IF;
 UPDATE public.memberships SET role=_role,active=_active WHERE id=_membership_id;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(m.dealership_id,auth.uid(),'membership.updated','membership',m.id,jsonb_build_object('from_role',m.role,'to_role',_role,'from_active',m.active,'to_active',_active));
END $$;
REVOKE ALL ON FUNCTION public.update_team_member(uuid,public.dealership_role,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_team_member(uuid,public.dealership_role,boolean) TO authenticated;