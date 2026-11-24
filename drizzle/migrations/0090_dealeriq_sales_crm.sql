CREATE TABLE public.diq_sales_staff (
  user_id uuid PRIMARY KEY,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('rep','manager')),
  active boolean NOT NULL DEFAULT true,
  granted_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.diq_sales_staff_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  action text NOT NULL,
  target_user_id uuid,
  target_email text,
  role text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.diq_sales_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_name text NOT NULL CHECK (length(trim(store_name)) BETWEEN 1 AND 200),
  group_name text,
  city text, state text,
  contact_name text, contact_title text, phone text, email text,
  assigned_rep uuid,
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new','contacted','follow_up','demo_scheduled','won','lost')),
  next_follow_up_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diq_sales_prospects_rep_idx ON public.diq_sales_prospects(assigned_rep);
CREATE TABLE public.diq_sales_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.diq_sales_prospects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('note','call')),
  call_result text CHECK (call_result IN ('no_answer','voicemail','gatekeeper','reached_decision_maker','callback','demo_booked','not_interested')),
  body text CHECK (body IS NULL OR length(body) <= 5000),
  follow_up_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind='note' OR call_result IS NOT NULL)
);
CREATE INDEX diq_sales_activities_prospect_idx ON public.diq_sales_activities(prospect_id, created_at DESC);
CREATE TABLE public.diq_sales_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.diq_sales_prospects(id) ON DELETE CASCADE,
  rep_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('demo','callback','meeting')),
  starts_at timestamptz NOT NULL,
  duration_minutes int NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 480),
  timezone text NOT NULL DEFAULT 'America/Chicago',
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diq_sales_appointments_start_idx ON public.diq_sales_appointments(starts_at);
CREATE TABLE public.diq_sales_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.diq_sales_prospects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('first_outreach','post_call','demo_confirmation','other')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','template','ai')),
  subject text NOT NULL DEFAULT '' CHECK (length(subject) <= 300),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 10000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.diq_sales_staff TO authenticated;
GRANT SELECT ON public.diq_sales_staff_audit TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diq_sales_prospects TO authenticated;
GRANT SELECT, INSERT ON public.diq_sales_activities TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.diq_sales_appointments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diq_sales_drafts TO authenticated;
GRANT ALL ON public.diq_sales_staff, public.diq_sales_staff_audit, public.diq_sales_prospects, public.diq_sales_activities, public.diq_sales_appointments, public.diq_sales_drafts TO service_role;

ALTER TABLE public.diq_sales_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diq_sales_staff_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diq_sales_prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diq_sales_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diq_sales_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diq_sales_drafts ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.diq_sales_role(_uid uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT role FROM public.diq_sales_staff WHERE user_id=_uid AND active
$$;
CREATE OR REPLACE FUNCTION public.diq_sales_is_manager(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT coalesce(public.diq_sales_role(_uid)='manager', false)
$$;
CREATE OR REPLACE FUNCTION public.diq_sales_can_access(_uid uuid, _prospect uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.diq_sales_role(_uid) IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.diq_sales_prospects p WHERE p.id=_prospect
      AND (public.diq_sales_is_manager(_uid) OR p.assigned_rep=_uid OR (p.assigned_rep IS NULL AND p.created_by=_uid)))
$$;
REVOKE ALL ON FUNCTION public.diq_sales_role(uuid), public.diq_sales_is_manager(uuid), public.diq_sales_can_access(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_role(uuid), public.diq_sales_is_manager(uuid), public.diq_sales_can_access(uuid,uuid) TO authenticated, service_role;

CREATE POLICY "own row or manager" ON public.diq_sales_staff FOR SELECT TO authenticated
  USING (user_id=auth.uid() OR public.diq_sales_is_manager(auth.uid()) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "platform admins read audit" ON public.diq_sales_staff_audit FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin'));

CREATE POLICY "read own or managed" ON public.diq_sales_prospects FOR SELECT TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND (public.diq_sales_is_manager(auth.uid()) OR assigned_rep=auth.uid() OR (assigned_rep IS NULL AND created_by=auth.uid())));
CREATE POLICY "staff create" ON public.diq_sales_prospects FOR INSERT TO authenticated
  WITH CHECK (public.diq_sales_role(auth.uid()) IS NOT NULL AND created_by=auth.uid());
CREATE POLICY "edit own or managed" ON public.diq_sales_prospects FOR UPDATE TO authenticated
  USING (public.diq_sales_role(auth.uid()) IS NOT NULL AND (public.diq_sales_is_manager(auth.uid()) OR assigned_rep=auth.uid() OR (assigned_rep IS NULL AND created_by=auth.uid())))
  WITH CHECK (public.diq_sales_role(auth.uid()) IS NOT NULL);
CREATE POLICY "managers delete" ON public.diq_sales_prospects FOR DELETE TO authenticated
  USING (public.diq_sales_is_manager(auth.uid()));

CREATE POLICY "read timeline" ON public.diq_sales_activities FOR SELECT TO authenticated
  USING (public.diq_sales_can_access(auth.uid(), prospect_id));
CREATE POLICY "add timeline" ON public.diq_sales_activities FOR INSERT TO authenticated
  WITH CHECK (author_id=auth.uid() AND public.diq_sales_can_access(auth.uid(), prospect_id));

CREATE POLICY "read appointments" ON public.diq_sales_appointments FOR SELECT TO authenticated
  USING (public.diq_sales_is_manager(auth.uid()) OR (rep_id=auth.uid() AND public.diq_sales_role(auth.uid()) IS NOT NULL) OR public.diq_sales_can_access(auth.uid(), prospect_id));
CREATE POLICY "create appointments" ON public.diq_sales_appointments FOR INSERT TO authenticated
  WITH CHECK (created_by=auth.uid() AND public.diq_sales_can_access(auth.uid(), prospect_id)
    AND (rep_id=auth.uid() OR public.diq_sales_is_manager(auth.uid())));
CREATE POLICY "edit appointments" ON public.diq_sales_appointments FOR UPDATE TO authenticated
  USING (public.diq_sales_is_manager(auth.uid()) OR (rep_id=auth.uid() AND public.diq_sales_role(auth.uid()) IS NOT NULL))
  WITH CHECK (public.diq_sales_can_access(auth.uid(), prospect_id) AND (rep_id=auth.uid() OR public.diq_sales_is_manager(auth.uid())));

CREATE POLICY "read drafts" ON public.diq_sales_drafts FOR SELECT TO authenticated
  USING (public.diq_sales_can_access(auth.uid(), prospect_id));
CREATE POLICY "create drafts" ON public.diq_sales_drafts FOR INSERT TO authenticated
  WITH CHECK (author_id=auth.uid() AND public.diq_sales_can_access(auth.uid(), prospect_id));
CREATE POLICY "edit own drafts" ON public.diq_sales_drafts FOR UPDATE TO authenticated
  USING (public.diq_sales_can_access(auth.uid(), prospect_id) AND (author_id=auth.uid() OR public.diq_sales_is_manager(auth.uid())))
  WITH CHECK (public.diq_sales_can_access(auth.uid(), prospect_id));
CREATE POLICY "delete own drafts" ON public.diq_sales_drafts FOR DELETE TO authenticated
  USING (public.diq_sales_can_access(auth.uid(), prospect_id) AND (author_id=auth.uid() OR public.diq_sales_is_manager(auth.uid())));

CREATE OR REPLACE FUNCTION public.diq_sales_prospect_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NOT NULL AND NOT public.diq_sales_is_manager(_uid) THEN
    IF TG_OP='INSERT' THEN NEW.assigned_rep := _uid;
    ELSIF NEW.assigned_rep IS DISTINCT FROM OLD.assigned_rep THEN
      RAISE EXCEPTION 'Only a sales manager can reassign prospects' USING ERRCODE='42501';
    END IF;
    IF TG_OP='UPDATE' AND NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'created_by is immutable' USING ERRCODE='42501';
    END IF;
  END IF;
  IF NEW.assigned_rep IS NOT NULL AND public.diq_sales_role(NEW.assigned_rep) IS NULL THEN
    RAISE EXCEPTION 'Assigned rep must have active DealerIQ Sales access';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_prospect_guard BEFORE INSERT OR UPDATE ON public.diq_sales_prospects
  FOR EACH ROW EXECUTE FUNCTION public.diq_sales_prospect_guard();

CREATE OR REPLACE FUNCTION public.diq_sales_appointment_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF public.diq_sales_role(NEW.rep_id) IS NULL THEN RAISE EXCEPTION 'Rep must have active DealerIQ Sales access'; END IF;
  IF TG_OP='UPDATE' AND (NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.prospect_id IS DISTINCT FROM OLD.prospect_id) THEN
    RAISE EXCEPTION 'Appointment owner and prospect cannot change' USING ERRCODE='42501';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_appointment_guard BEFORE INSERT OR UPDATE ON public.diq_sales_appointments
  FOR EACH ROW EXECUTE FUNCTION public.diq_sales_appointment_guard();

CREATE OR REPLACE FUNCTION public.diq_sales_draft_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF TG_OP='UPDATE' AND (NEW.author_id IS DISTINCT FROM OLD.author_id OR NEW.prospect_id IS DISTINCT FROM OLD.prospect_id) THEN
    RAISE EXCEPTION 'Draft author and prospect cannot change' USING ERRCODE='42501';
  END IF;
  NEW.updated_at := now(); RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_draft_touch BEFORE UPDATE ON public.diq_sales_drafts
  FOR EACH ROW EXECUTE FUNCTION public.diq_sales_draft_touch();

CREATE OR REPLACE FUNCTION public.diq_sales_activity_followup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.follow_up_at IS NOT NULL THEN
    UPDATE public.diq_sales_prospects SET next_follow_up_at=NEW.follow_up_at, updated_at=now() WHERE id=NEW.prospect_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER diq_sales_activity_followup AFTER INSERT ON public.diq_sales_activities
  FOR EACH ROW EXECUTE FUNCTION public.diq_sales_activity_followup();

CREATE OR REPLACE FUNCTION public.diq_sales_directory()
RETURNS TABLE(user_id uuid, email text, role text, active boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF public.diq_sales_role(auth.uid()) IS NULL AND NOT public.has_role(auth.uid(),'platform_admin') THEN
    RAISE EXCEPTION 'DealerIQ Sales access required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT s.user_id, s.email, s.role, s.active FROM public.diq_sales_staff s
    WHERE s.active OR public.has_role(auth.uid(),'platform_admin') ORDER BY s.email;
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_grant(_email text, _role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _actor uuid := public.platform_require_admin(); _target uuid; _norm text := lower(trim(_email));
BEGIN
  IF _role NOT IN ('rep','manager') THEN RAISE EXCEPTION 'Role must be rep or manager'; END IF;
  SELECT id INTO _target FROM auth.users WHERE lower(email)=_norm AND email_confirmed_at IS NOT NULL;
  IF _target IS NULL THEN RETURN jsonb_build_object('status','no_verified_account'); END IF;
  INSERT INTO public.diq_sales_staff(user_id,email,role,active,granted_by) VALUES (_target,_norm,_role,true,_actor)
    ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role, active=true, email=EXCLUDED.email, granted_by=_actor, updated_at=now();
  INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email,role) VALUES (_actor,'grant',_target,_norm,_role);
  RETURN jsonb_build_object('status','granted');
END $$;
CREATE OR REPLACE FUNCTION public.diq_sales_revoke(_user_id uuid, _confirm text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _actor uuid := public.platform_require_admin(); _email text;
BEGIN
  IF _confirm IS DISTINCT FROM 'REVOKE' THEN RAISE EXCEPTION 'Type REVOKE to confirm'; END IF;
  UPDATE public.diq_sales_staff SET active=false, updated_at=now() WHERE user_id=_user_id AND active RETURNING email INTO _email;
  IF _email IS NULL THEN RETURN jsonb_build_object('status','not_active'); END IF;
  INSERT INTO public.diq_sales_staff_audit(actor_id,action,target_user_id,target_email) VALUES (_actor,'revoke',_user_id,_email);
  RETURN jsonb_build_object('status','revoked');
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_directory(), public.diq_sales_grant(text,text), public.diq_sales_revoke(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_directory(), public.diq_sales_grant(text,text), public.diq_sales_revoke(uuid,text) TO authenticated;