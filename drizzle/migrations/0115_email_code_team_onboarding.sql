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

  IF _target IS NULL OR _confirmed IS NULL THEN
    RETURN NULL;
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

CREATE OR REPLACE FUNCTION public.prepare_direct_onboarding(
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
  _invitation_id uuid;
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
  IF _target IS NULL THEN RAISE EXCEPTION 'Create the account before preparing email-code onboarding'; END IF;
  IF _confirmed IS NOT NULL THEN RAISE EXCEPTION 'Confirmed accounts can be added immediately'; END IF;
  IF _target = _actor THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;

  _actor_owner := public.has_dealership_role(_actor, _dealership_id, ARRAY['owner']::public.dealership_role[]);
  IF NOT _actor_owner AND EXISTS(
    SELECT 1 FROM public.memberships protected
    WHERE protected.dealership_id = _dealership_id
      AND protected.user_id = _target
      AND protected.role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Only dealership owners can manage owner access';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(_dealership_id::text || ':' || lower(trim(_email)), 0));
  SELECT id INTO _invitation_id
  FROM public.invitations
  WHERE dealership_id = _dealership_id
    AND lower(email) = lower(trim(_email))
    AND source = 'direct_email_code'
    AND accepted_at IS NULL
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;
  IF _invitation_id IS NOT NULL THEN RETURN _invitation_id; END IF;

  INSERT INTO public.invitations (dealership_id, email, role, invited_by, source)
  VALUES (_dealership_id, lower(trim(_email)), _role, _actor, 'direct_email_code')
  RETURNING id INTO _invitation_id;

  INSERT INTO public.audit_events (
    dealership_id, actor_id, action, entity, entity_id, details
  ) VALUES (
    _dealership_id,
    _actor,
    'invitation.direct_code_prepared',
    'invitation',
    _invitation_id,
    jsonb_build_object('user_id', _target, 'role', _role)
  );
  RETURN _invitation_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.claim_direct_onboarding()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _email text;
  _confirmed timestamptz;
  _inv record;
  _membership_id uuid;
  _claimed integer := 0;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT email, email_confirmed_at INTO _email, _confirmed FROM auth.users WHERE id = _uid;
  IF _email IS NULL OR _confirmed IS NULL THEN RETURN 0; END IF;

  FOR _inv IN
    SELECT * FROM public.invitations
    WHERE lower(email) = lower(_email)
      AND source = 'direct_email_code'
      AND accepted_at IS NULL
      AND expires_at > now()
    FOR UPDATE
  LOOP
    IF _inv.role = 'owner' THEN RAISE EXCEPTION 'Owner access cannot be claimed through direct salesperson onboarding'; END IF;
    INSERT INTO public.memberships (dealership_id, user_id, role, location_id)
    VALUES (_inv.dealership_id, _uid, _inv.role, _inv.location_id)
    ON CONFLICT (dealership_id, user_id, role) DO UPDATE SET active = true
    RETURNING id INTO _membership_id;
    UPDATE public.invitations SET accepted_at = now(), accepted_by = _uid WHERE id = _inv.id;
    INSERT INTO public.audit_events (
      dealership_id, actor_id, action, entity, entity_id, details
    ) VALUES (
      _inv.dealership_id,
      _uid,
      'invitation.accepted',
      'membership',
      _membership_id,
      jsonb_build_object('role', _inv.role, 'source', 'direct_email_code', 'invited_by', _inv.invited_by)
    );
    _claimed := _claimed + 1;
  END LOOP;
  RETURN _claimed;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.direct_onboard_team_member(uuid, text, public.dealership_role) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.prepare_direct_onboarding(uuid, text, public.dealership_role) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.claim_direct_onboarding() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.direct_onboard_team_member(uuid, text, public.dealership_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prepare_direct_onboarding(uuid, text, public.dealership_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_direct_onboarding() TO authenticated, service_role;