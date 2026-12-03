-- Historical isolated validation proposal, applied as migration 0106 after approval on Dec 3.
-- Do not apply this file again; executable regression tests use the actual migration.
ALTER TABLE public.diq_sales_cards ADD COLUMN IF NOT EXISTS awaiting_first_link boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.diq_sales_cards.awaiting_first_link IS 'New managed card awaiting its first verified approved rep link; legacy/manual-off cards default false.';
CREATE OR REPLACE FUNCTION public.diq_sales_card_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.token <> OLD.token OR NEW.user_id <> OLD.user_id
      OR NEW.linked_user_id IS DISTINCT FROM OLD.linked_user_id OR NEW.managed_by IS DISTINCT FROM OLD.managed_by) THEN
    RAISE EXCEPTION 'Card identity cannot change' USING ERRCODE='42501';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_rep IS DISTINCT FROM OLD.assigned_rep
     AND coalesce(current_setting('diq.card_assign', true),'') <> 'on' THEN
    RAISE EXCEPTION 'Assigned rep changes only through an authorized assignment' USING ERRCODE='42501';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.linked_user_id IS NULL AND NEW.managed_by IS NULL THEN
      NEW.linked_user_id := NEW.user_id;
    ELSIF NEW.linked_user_id IS NULL THEN
      IF auth.uid() IS NOT NULL AND (NOT public.diq_sales_card_admin(auth.uid()) OR NEW.managed_by <> auth.uid()) THEN
        RAISE EXCEPTION 'Only a verified platform admin can create a card for someone without an account' USING ERRCODE='42501';
      END IF;
      IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW.user_id) THEN
        RAISE EXCEPTION 'Card identity collides with an account' USING ERRCODE='42501';
      END IF;
    ELSIF NEW.linked_user_id <> NEW.user_id THEN
      RAISE EXCEPTION 'Linked card identity mismatch' USING ERRCODE='42501';
    END IF;
    IF NEW.linked_user_id IS NOT NULL THEN
      NEW.assigned_rep := NEW.linked_user_id;
    ELSIF NEW.assigned_rep IS NOT NULL AND NOT public.diq_sales_card_rep_eligible(NEW.assigned_rep) THEN
      RAISE EXCEPTION 'Assigned rep must be an active Sales team member' USING ERRCODE='42501';
    END IF;
    NEW.awaiting_first_link := NEW.assigned_rep IS NULL AND NEW.active;
    IF NEW.assigned_rep IS NULL THEN NEW.active := false; END IF;
    IF auth.uid() IS NOT NULL THEN
      NEW.token := substr(replace(gen_random_uuid()::text,'-',''),1,16);
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.awaiting_first_link AND NOT OLD.awaiting_first_link THEN
    RAISE EXCEPTION 'Pending activation is set only at card creation' USING ERRCODE='42501';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.active AND NOT OLD.active AND NEW.assigned_rep IS NULL THEN
    RAISE EXCEPTION 'Assign a sales rep before turning this card on' USING ERRCODE='42501';
  END IF;
  IF NEW.avatar_path IS NOT NULL AND split_part(NEW.avatar_path,'/',1) <> NEW.user_id::text THEN
    RAISE EXCEPTION 'Photo must belong to the card owner' USING ERRCODE='42501';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END $function$;


CREATE OR REPLACE FUNCTION public.diq_sales_card_cancel_waiting() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF coalesce(current_setting('diq.card_assign',true),'') <> 'on' AND NOT NEW.active THEN
    NEW.awaiting_first_link := false;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_card_cancel_waiting() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER diq_sales_card_cancel_waiting BEFORE UPDATE OF active ON public.diq_sales_cards
FOR EACH ROW EXECUTE FUNCTION public.diq_sales_card_cancel_waiting();

CREATE OR REPLACE FUNCTION public.diq_sales_link_card(_card uuid,_rep uuid,_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _old uuid; _waiting boolean;
BEGIN
  SELECT assigned_rep,awaiting_first_link INTO _old,_waiting FROM public.diq_sales_cards
    WHERE user_id=_card AND linked_user_id IS NULL FOR UPDATE;
  IF NOT FOUND OR _old IS NOT DISTINCT FROM _rep THEN RETURN; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.diq_sales_staff WHERE user_id=_rep AND active)
    OR NOT EXISTS(SELECT 1 FROM public.diq_sales_access_requests r WHERE r.card_user=_card
      AND r.status IN ('pending','preapproved','approved') AND public.diq_sales_confirmed_user(r.email)=_rep) THEN
    RAISE EXCEPTION 'Exact verified approved Sales identity required' USING ERRCODE='42501';
  END IF;
  PERFORM set_config('diq.card_assign','on',true);
  UPDATE public.diq_sales_cards SET assigned_rep=_rep,
    active=CASE WHEN _old IS NULL AND _waiting THEN true ELSE active END,
    awaiting_first_link=false WHERE user_id=_card;
  PERFORM set_config('diq.card_assign','',true);
  INSERT INTO public.diq_sales_card_assignments(card_user,from_rep,to_rep,changed_by,reason)
    VALUES(_card,_old,_rep,coalesce(_actor,_rep),'approved Sales access');
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_link_card(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

-- Target eligibility never grants calling-user access; diq_sales_role and its MFA rule stay unchanged.
CREATE OR REPLACE FUNCTION public.diq_sales_assignment_eligible(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT _uid IS NOT NULL AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=_uid
    AND u.email_confirmed_at IS NOT NULL AND NOT coalesce(u.is_anonymous,false))
    AND (EXISTS(SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id=_uid AND s.active)
      OR public.has_role(_uid,'platform_admin'))
$$;
REVOKE ALL ON FUNCTION public.diq_sales_assignment_eligible(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.diq_sales_directory()
RETURNS TABLE(user_id uuid,email text,role text,active boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF public.diq_sales_role(auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'DealerIQ Sales access required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
    SELECT s.user_id,s.email,s.role,s.active FROM public.diq_sales_staff s
      WHERE s.active OR public.diq_sales_card_admin(auth.uid())
    UNION ALL
    SELECT u.id,u.email::text,'manager'::text,true FROM auth.users u
      WHERE public.has_role(u.id,'platform_admin') AND public.diq_sales_assignment_eligible(u.id)
      AND (public.diq_sales_is_manager(auth.uid()) OR u.id=auth.uid())
      AND NOT EXISTS(SELECT 1 FROM public.diq_sales_staff s WHERE s.user_id=u.id AND s.active)
    ORDER BY 2;
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_prospect_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _uid uuid:=auth.uid();
BEGIN
  IF _uid IS NOT NULL AND NOT public.diq_sales_is_manager(_uid) THEN
    IF TG_OP='INSERT' THEN NEW.assigned_rep:=_uid;
    ELSIF NEW.assigned_rep IS DISTINCT FROM OLD.assigned_rep THEN
      RAISE EXCEPTION 'Only a sales manager can reassign prospects' USING ERRCODE='42501';
    END IF;
    IF TG_OP='UPDATE' AND NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'created_by is immutable' USING ERRCODE='42501';
    END IF;
  END IF;
  IF NEW.assigned_rep IS NOT NULL AND NOT public.diq_sales_assignment_eligible(NEW.assigned_rep) THEN
    RAISE EXCEPTION 'Assigned rep must have active DealerIQ Sales access';
  END IF;
  NEW.updated_at:=now(); RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_appointment_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.diq_sales_assignment_eligible(NEW.rep_id) THEN
    RAISE EXCEPTION 'Rep must have active DealerIQ Sales access';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.prospect_id IS DISTINCT FROM OLD.prospect_id) THEN
    RAISE EXCEPTION 'Appointment owner and prospect cannot change' USING ERRCODE='42501';
  END IF;
  IF TG_OP='UPDATE' AND NEW.rep_id IS DISTINCT FROM OLD.rep_id AND auth.uid() IS NOT NULL
    AND NOT public.diq_sales_is_manager(auth.uid()) THEN
    RAISE EXCEPTION 'Only a sales manager can reassign appointments' USING ERRCODE='42501';
  END IF;
  NEW.updated_at:=now(); RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.diq_sales_assignment_note() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _old uuid; _new uuid; _prospect uuid;
BEGIN
  IF TG_TABLE_NAME='diq_sales_prospects' THEN
    _old:=OLD.assigned_rep; _new:=NEW.assigned_rep; _prospect:=NEW.id;
  ELSE _old:=OLD.rep_id; _new:=NEW.rep_id; _prospect:=NEW.prospect_id; END IF;
  IF _old IS DISTINCT FROM _new AND auth.uid() IS NOT NULL THEN
    INSERT INTO public.diq_sales_activities(prospect_id,author_id,kind,body)
      VALUES(_prospect,auth.uid(),'note',
        CASE WHEN TG_TABLE_NAME='diq_sales_prospects' THEN 'Lead' ELSE 'Appointment' END
        || ' assignment changed from ' || coalesce(_old::text,'unassigned') || ' to ' || coalesce(_new::text,'unassigned'));
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_assignment_note() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER diq_sales_prospect_assignment_note AFTER UPDATE OF assigned_rep ON public.diq_sales_prospects
FOR EACH ROW EXECUTE FUNCTION public.diq_sales_assignment_note();
CREATE TRIGGER diq_sales_appointment_assignment_note AFTER UPDATE OF rep_id ON public.diq_sales_appointments
FOR EACH ROW EXECUTE FUNCTION public.diq_sales_assignment_note();
