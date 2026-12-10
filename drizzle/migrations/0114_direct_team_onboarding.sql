CREATE OR REPLACE FUNCTION public.direct_onboard_team_member(
  _dealership_id uuid,
  _email text,
  _role public.dealership_role
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _actor uuid := auth.uid();
  _target uuid;
  _confirmed timestamptz;
  _membership_id uuid;
  _actor_owner boolean;
BEGIN
  IF _actor IS NULL OR _dealership_id IS NULL OR _email IS NULL OR _role IS NULL THEN
    RAISE EXCEPTION 'Signed-in store administrator and valid onboarding details required';
  END IF;
  IF _role = 'owner' THEN
    RAISE EXCEPTION 'Owner access cannot be granted through direct salesperson onboarding';
  END IF;
  IF NOT public.dealership_is_active(_dealership_id)
    OR NOT public.has_dealership_role(_actor, _dealership_id, ARRAY['owner','sales_manager']::public.dealership_role[]) THEN
    RAISE EXCEPTION 'Active dealership Owner or Admin access required';
  END IF;

  SELECT id, email_confirmed_at INTO _target, _confirmed
  FROM auth.users
  WHERE lower(email) = lower(trim(_email))
  LIMIT 1;

  IF _target IS NULL THEN
    RETURN NULL;
  END IF;
  IF _confirmed IS NULL THEN
    RAISE EXCEPTION 'This account must confirm its email before direct onboarding';
  END IF;
  IF _target = _actor THEN
    RAISE EXCEPTION 'You cannot change your own access';
  END IF;

  _actor_owner := public.has_dealership_role(_actor, _dealership_id, ARRAY['owner']::public.dealership_role[]);
  IF NOT _actor_owner AND EXISTS(
    SELECT 1 FROM public.memberships protected
    WHERE protected.dealership_id = _dealership_id
      AND protected.user_id = _target
      AND protected.role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Only dealership owners can manage owner access';
  END IF;
  IF EXISTS(
    SELECT 1 FROM public.memberships existing
    WHERE existing.dealership_id = _dealership_id
      AND existing.user_id = _target
      AND existing.role = _role
      AND existing.active
  ) THEN
    RAISE EXCEPTION 'This person already has that active role';
  END IF;

  INSERT INTO public.memberships (dealership_id, user_id, role)
  VALUES (_dealership_id, _target, _role)
  ON CONFLICT (dealership_id, user_id, role)
  DO UPDATE SET active = true
  RETURNING id INTO _membership_id;

  INSERT INTO public.audit_events (
    dealership_id, actor_id, action, entity, entity_id, details
  ) VALUES (
    _dealership_id,
    _actor,
    'membership.direct_onboarded',
    'membership',
    _membership_id,
    jsonb_build_object('user_id', _target, 'role', _role, 'source', 'sales_team_direct')
  );
  RETURN _membership_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.direct_onboard_team_member(uuid, text, public.dealership_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.direct_onboard_team_member(uuid, text, public.dealership_role) TO authenticated, service_role;