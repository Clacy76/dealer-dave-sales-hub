CREATE OR REPLACE FUNCTION public.update_team_member(_membership_id uuid, _role public.dealership_role, _active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.memberships; owners int;
BEGIN
  SELECT * INTO m FROM public.memberships WHERE id = _membership_id FOR UPDATE;
  IF m.id IS NULL THEN RAISE EXCEPTION 'Team member not found'; END IF;
  IF NOT public.has_dealership_role(auth.uid(), m.dealership_id, ARRAY['owner'::public.dealership_role]) THEN
    RAISE EXCEPTION 'Only dealership owners can change team access';
  END IF;
  IF m.user_id = auth.uid() THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
  IF m.role = 'owner' AND m.active AND (_role <> 'owner' OR NOT _active) THEN
    SELECT count(*) INTO owners FROM public.memberships WHERE dealership_id = m.dealership_id AND role = 'owner' AND active;
    IF owners <= 1 THEN RAISE EXCEPTION 'The dealership must keep at least one active owner'; END IF;
  END IF;
  UPDATE public.memberships SET role = _role, active = _active WHERE id = _membership_id;
  INSERT INTO public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  VALUES (m.dealership_id, auth.uid(), 'membership.updated', 'membership', m.id,
    jsonb_build_object('from_role', m.role, 'to_role', _role, 'from_active', m.active, 'to_active', _active));
END $$;
REVOKE ALL ON FUNCTION public.update_team_member(uuid, public.dealership_role, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.update_team_member(uuid, public.dealership_role, boolean) TO authenticated;