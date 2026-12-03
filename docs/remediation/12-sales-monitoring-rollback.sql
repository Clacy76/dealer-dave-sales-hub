-- Recovery proposal only; restores reviewed pre-repair definitions without changing existing rows.
DROP TRIGGER IF EXISTS diq_sales_card_cancel_waiting ON public.diq_sales_cards;
DROP TRIGGER IF EXISTS diq_sales_prospect_assignment_note ON public.diq_sales_prospects;
DROP TRIGGER IF EXISTS diq_sales_appointment_assignment_note ON public.diq_sales_appointments;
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
    IF NEW.assigned_rep IS NULL THEN NEW.active := false; END IF;
    IF auth.uid() IS NOT NULL THEN
      NEW.token := substr(replace(gen_random_uuid()::text,'-',''),1,16);
    END IF;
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


CREATE OR REPLACE FUNCTION public.diq_sales_link_card(_card uuid, _rep uuid, _actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _old uuid;
BEGIN
  SELECT assigned_rep INTO _old FROM public.diq_sales_cards WHERE user_id=_card AND linked_user_id IS NULL;
  IF NOT FOUND OR _old IS NOT DISTINCT FROM _rep THEN RETURN; END IF;
  PERFORM set_config('diq.card_assign','on',true);
  UPDATE public.diq_sales_cards SET assigned_rep=_rep WHERE user_id=_card;
  PERFORM set_config('diq.card_assign','',true);
  INSERT INTO public.diq_sales_card_assignments(card_user, from_rep, to_rep, changed_by, reason) VALUES (_card,_old,_rep,coalesce(_actor,_rep),'approved Sales access');
END $$;
REVOKE ALL ON FUNCTION public.diq_sales_link_card(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION public.diq_sales_directory()
 RETURNS TABLE(user_id uuid, email text, role text, active boolean)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF public.diq_sales_role(auth.uid()) IS NULL AND NOT public.has_role(auth.uid(),'platform_admin') THEN
    RAISE EXCEPTION 'DealerIQ Sales access required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
    SELECT s.user_id, s.email, s.role, s.active FROM public.diq_sales_staff s
      WHERE s.active OR public.has_role(auth.uid(),'platform_admin')
    UNION ALL
    SELECT u.id, u.email::text, 'manager'::text, true FROM auth.users u
      WHERE u.id = auth.uid() AND public.diq_sales_role(auth.uid()) = 'manager'
        AND NOT EXISTS (SELECT 1 FROM public.diq_sales_staff s2 WHERE s2.user_id = u.id)
    ORDER BY 2;
END $function$;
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

