CREATE TABLE public.staff_recovery_emails (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  recovery_email text NOT NULL CHECK (char_length(recovery_email) BETWEEN 3 AND 254 AND recovery_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  set_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.staff_recovery_emails ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own recovery email read" ON public.staff_recovery_emails FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own recovery email insert" ON public.staff_recovery_emails FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND set_by = auth.uid());
CREATE POLICY "own recovery email update" ON public.staff_recovery_emails FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND set_by = auth.uid());
CREATE POLICY "own recovery email delete" ON public.staff_recovery_emails FOR DELETE TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.staff_recovery_emails FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_recovery_emails TO authenticated;

CREATE OR REPLACE FUNCTION public.set_team_recovery_email(_dealership_id uuid, _user_id uuid, _email text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE actor uuid := auth.uid(); clean text := lower(trim(coalesce(_email,'')));
BEGIN
  IF actor IS NULL OR _dealership_id IS NULL OR _user_id IS NULL THEN RAISE EXCEPTION 'Sign in to set a recovery email'; END IF;
  IF clean = '' OR char_length(clean) > 254 OR clean !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid recovery email'; END IF;
  IF NOT public.dealership_is_active(_dealership_id) OR NOT public.is_dealer_manager(actor,_dealership_id) THEN
    RAISE EXCEPTION 'Active dealership Owner or Admin access required' USING ERRCODE='42501';
  END IF;
  IF actor = _user_id THEN RAISE EXCEPTION 'Set your own recovery email in My Card & Profile'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.memberships WHERE dealership_id=_dealership_id AND user_id=_user_id AND active AND removed_at IS NULL) THEN
    RAISE EXCEPTION 'Team member not found in this dealership';
  END IF;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE dealership_id=_dealership_id AND user_id=_user_id AND role=ANY(public.dealership_role_group('owner'))) THEN
    RAISE EXCEPTION 'Owner, General Manager and GSM profiles set their own recovery email';
  END IF;
  INSERT INTO public.staff_recovery_emails(user_id, recovery_email, set_by, updated_at)
  VALUES (_user_id, clean, actor, now())
  ON CONFLICT (user_id) DO UPDATE SET recovery_email=EXCLUDED.recovery_email, set_by=EXCLUDED.set_by, updated_at=now();
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
  VALUES (_dealership_id, actor, 'team.recovery_email_set', 'profile', _user_id, jsonb_build_object('set_by_manager', true));
END $$;
REVOKE ALL ON FUNCTION public.set_team_recovery_email(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_team_recovery_email(uuid,uuid,text) TO authenticated;