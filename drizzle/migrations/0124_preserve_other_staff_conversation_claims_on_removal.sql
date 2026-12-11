-- Owner-approved Dec 11 scoped exception: apply only after disposable SQL validation.
-- Additive removal; never deletes identities, clients, transcripts or historical work.
ALTER TABLE public.memberships ADD COLUMN IF NOT EXISTS removed_at timestamptz;
COMMENT ON COLUMN public.memberships.removed_at IS 'Removed from dealership team list; inactive membership and global identity retained for history.';
CREATE OR REPLACE FUNCTION public.team_membership_restore_marker() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.active THEN NEW.removed_at := NULL; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER team_membership_restore_marker BEFORE UPDATE ON public.memberships
 FOR EACH ROW EXECUTE FUNCTION public.team_membership_restore_marker();

CREATE OR REPLACE FUNCTION public.remove_team_profile(_dealership_id uuid, _user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor uuid := auth.uid(); member_count integer; client_count integer; chat_count integer; card_count integer; invite_count integer; work_count integer; appointment_count integer; result jsonb;
BEGIN
 IF actor IS NULL OR _dealership_id IS NULL OR _user_id IS NULL THEN RAISE EXCEPTION 'Sign in to remove a team profile'; END IF;
 -- Lock dealer before memberships to serialize removals and recheck the current caller.
 PERFORM 1 FROM public.dealerships WHERE id=_dealership_id FOR UPDATE;
 IF NOT public.dealership_is_active(_dealership_id) OR NOT public.is_dealer_manager(actor,_dealership_id) THEN
  RAISE EXCEPTION 'Active dealership Owner or Admin access required' USING ERRCODE='42501';
 END IF;
 IF actor=_user_id THEN RAISE EXCEPTION 'You cannot delete your own team profile'; END IF;
 PERFORM 1 FROM public.memberships WHERE dealership_id=_dealership_id AND user_id=_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Team profile not found in this dealership'; END IF;
 -- Protect every row of owner-level identities, including inactive/secondary roles.
 IF EXISTS(SELECT 1 FROM public.memberships WHERE dealership_id=_dealership_id AND user_id=_user_id AND role=ANY(public.dealership_role_group('owner'))) THEN
  RAISE EXCEPTION 'Owner, General Manager and GSM profiles are protected. Use the ownership access controls instead';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.memberships WHERE dealership_id=_dealership_id AND user_id=_user_id AND removed_at IS NULL) THEN
  RETURN jsonb_build_object('alreadyRemoved',true,'clients',0,'conversations',0,'memberships',0,'cards',0,'invitations',0,'tasksRetained',0,'appointmentsRetained',0);
 END IF;
 UPDATE public.customers SET assigned_to=NULL WHERE dealership_id=_dealership_id AND assigned_to=_user_id;
 GET DIAGNOSTICS client_count=ROW_COUNT;
 UPDATE public.conversations SET assigned_to=CASE WHEN assigned_to=_user_id THEN NULL ELSE assigned_to END,
  handoff_status=CASE WHEN handoff_claimed_by=_user_id AND handoff_status IN ('claimed','acknowledged') THEN 'requested' ELSE handoff_status END
 WHERE dealership_id=_dealership_id AND (assigned_to=_user_id OR (handoff_claimed_by=_user_id AND handoff_status IN ('claimed','acknowledged')));
 GET DIAGNOSTICS chat_count=ROW_COUNT;
 -- Never erase completed work or invent an assignee for open tasks/appointments.
 SELECT count(*) INTO work_count FROM public.sales_tasks WHERE dealership_id=_dealership_id AND assigned_to=_user_id;
 SELECT count(*) INTO appointment_count FROM public.appointments WHERE dealership_id=_dealership_id AND assigned_to=_user_id;
 UPDATE public.business_cards SET active=false WHERE dealership_id=_dealership_id AND user_id=_user_id AND active;
 GET DIAGNOSTICS card_count=ROW_COUNT;
 UPDATE public.invitations SET expires_at=least(expires_at,now())
 WHERE dealership_id=_dealership_id AND accepted_at IS NULL AND expires_at>now()
 AND lower(trim(email))=(SELECT lower(trim(email)) FROM public.profiles WHERE id=_user_id);
 GET DIAGNOSTICS invite_count=ROW_COUNT;
 UPDATE public.memberships SET active=false, removed_at=now() WHERE dealership_id=_dealership_id AND user_id=_user_id AND removed_at IS NULL;
 GET DIAGNOSTICS member_count=ROW_COUNT;
 result=jsonb_build_object('alreadyRemoved',false,'clients',client_count,'conversations',chat_count,'memberships',member_count,'cards',card_count,'invitations',invite_count,'tasksRetained',work_count,'appointmentsRetained',appointment_count);
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
 VALUES(_dealership_id,actor,'team.profile_removed','profile',_user_id,result || jsonb_build_object('destination','unassigned_dealership_pool','identity_retained',true));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.remove_team_profile(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.remove_team_profile(uuid,uuid) TO authenticated;
