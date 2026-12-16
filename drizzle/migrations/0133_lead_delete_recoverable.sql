-- Recoverable lead delete: manager-level store roles and two-step platform administrators only.
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid,
  ADD COLUMN IF NOT EXISTS delete_reason text;
CREATE INDEX IF NOT EXISTS customers_deleted_idx ON public.customers (dealership_id, deleted_at) WHERE deleted_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.lead_is_deleted(_customer uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.customers WHERE id = _customer AND deleted_at IS NOT NULL)
$$;

CREATE OR REPLACE FUNCTION public.lead_can_delete(_dealership uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_dealer_manager(auth.uid(), _dealership)
    OR (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'platform_admin')
        AND coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
        AND EXISTS (SELECT 1 FROM public.dealerships WHERE id = _dealership AND deleted_at IS NULL)))
$$;

-- The delete markers change only inside the functions below, never from a direct table write.
CREATE OR REPLACE FUNCTION public.lead_delete_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(current_setting('app.lead_delete', true), '') = '1' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.deleted_at := NULL; NEW.deleted_by := NULL; NEW.delete_reason := NULL;
  ELSIF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by OR NEW.delete_reason IS DISTINCT FROM OLD.delete_reason THEN
    RAISE EXCEPTION 'Leads are deleted and restored only through the manager delete action' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS customers_lead_delete_guard ON public.customers;
CREATE TRIGGER customers_lead_delete_guard BEFORE INSERT OR UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.lead_delete_guard();

CREATE OR REPLACE FUNCTION public.lead_delete(_dealership uuid, _customer uuid, _reason text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.customers; r text := nullif(left(btrim(coalesce(_reason, '')), 300), '');
BEGIN
  IF NOT public.lead_can_delete(_dealership) THEN RAISE EXCEPTION 'Only a manager or administrator can delete a lead' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.customers WHERE id = _customer AND dealership_id = _dealership FOR UPDATE;
  IF NOT FOUND OR c.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'P0002'; END IF;
  PERFORM set_config('app.lead_delete', '1', true);
  UPDATE public.customers SET deleted_at = now(), deleted_by = auth.uid(), delete_reason = r WHERE id = _customer;
  PERFORM set_config('app.lead_delete', '', true);
  PERFORM public.followup_stop_customer(_customer, 'lead_deleted');
  INSERT INTO public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (_dealership, auth.uid(), 'customers.deleted', 'customers', _customer, jsonb_build_object('reason', r, 'status', c.status, 'assigned_to', c.assigned_to));
END $$;

CREATE OR REPLACE FUNCTION public.lead_restore(_dealership uuid, _customer uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.customers;
BEGIN
  IF NOT public.lead_can_delete(_dealership) THEN RAISE EXCEPTION 'Only a manager or administrator can restore a lead' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.customers WHERE id = _customer AND dealership_id = _dealership FOR UPDATE;
  IF NOT FOUND OR c.deleted_at IS NULL THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'P0002'; END IF;
  PERFORM set_config('app.lead_delete', '1', true);
  UPDATE public.customers SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL WHERE id = _customer;
  PERFORM set_config('app.lead_delete', '', true);
  INSERT INTO public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (_dealership, auth.uid(), 'customers.restored', 'customers', _customer, jsonb_build_object('deleted_at', c.deleted_at, 'deleted_by', c.deleted_by));
END $$;

CREATE OR REPLACE FUNCTION public.lead_deleted_list(_dealership uuid)
RETURNS TABLE(id uuid, first_name text, last_name text, phone text, email text, status text, assigned_to uuid, deleted_at timestamptz, deleted_by uuid, delete_reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.lead_can_delete(_dealership) THEN RAISE EXCEPTION 'Only a manager or administrator can see deleted leads' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT c.id, c.first_name, c.last_name, c.phone, c.email, c.status, c.assigned_to, c.deleted_at, c.deleted_by, c.delete_reason
    FROM public.customers c WHERE c.dealership_id = _dealership AND c.deleted_at IS NOT NULL ORDER BY c.deleted_at DESC, c.id LIMIT 500;
END $$;

-- A deleted customer who gets in touch again comes back automatically instead of writing into a hidden record.
CREATE OR REPLACE FUNCTION public.lead_auto_restore() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cust uuid; d uuid;
BEGIN
  IF TG_TABLE_NAME = 'conversations' THEN cust := NEW.customer_id;
  ELSE SELECT v.customer_id INTO cust FROM public.conversations v WHERE v.id = NEW.conversation_id; END IF;
  IF cust IS NULL OR NOT public.lead_is_deleted(cust) THEN RETURN NEW; END IF;
  PERFORM set_config('app.lead_delete', '1', true);
  UPDATE public.customers SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL WHERE id = cust AND deleted_at IS NOT NULL RETURNING dealership_id INTO d;
  PERFORM set_config('app.lead_delete', '', true);
  IF d IS NOT NULL THEN
    INSERT INTO public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
      VALUES (d, NULL, 'customers.restored', 'customers', cust, jsonb_build_object('automatic', true, 'cause', 'customer_activity'));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS conversations_lead_auto_restore ON public.conversations;
CREATE TRIGGER conversations_lead_auto_restore AFTER INSERT ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.lead_auto_restore();
DROP TRIGGER IF EXISTS messages_lead_auto_restore ON public.conversation_messages;
CREATE TRIGGER messages_lead_auto_restore AFTER INSERT ON public.conversation_messages FOR EACH ROW WHEN (NEW.kind = 'customer') EXECUTE FUNCTION public.lead_auto_restore();

REVOKE ALL ON FUNCTION public.lead_is_deleted(uuid), public.lead_can_delete(uuid), public.lead_delete(uuid, uuid, text), public.lead_restore(uuid, uuid), public.lead_deleted_list(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lead_is_deleted(uuid), public.lead_can_delete(uuid), public.lead_delete(uuid, uuid, text), public.lead_restore(uuid, uuid), public.lead_deleted_list(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.lead_delete_guard(), public.lead_auto_restore() FROM PUBLIC, anon, authenticated;

-- Deleted leads disappear for everyone. Conversations, messages, deals and follow-up already follow lead visibility.
ALTER POLICY cust_sel ON public.customers USING (deleted_at IS NULL AND (is_dealer_manager(auth.uid(), dealership_id) OR (is_member(auth.uid(), dealership_id) AND ((assigned_to = auth.uid()) OR (created_by = auth.uid())))));
ALTER POLICY ap_sel ON public.appointments USING ((((assigned_to = auth.uid()) AND is_member(auth.uid(), dealership_id)) OR is_dealer_staff(auth.uid(), dealership_id)) AND NOT public.lead_is_deleted(customer_id));
ALTER POLICY st_sel ON public.sales_tasks USING ((is_dealer_staff(auth.uid(), dealership_id) OR (((assigned_to = auth.uid()) OR (created_by = auth.uid())) AND is_member(auth.uid(), dealership_id))) AND NOT public.lead_is_deleted(customer_id));

CREATE OR REPLACE FUNCTION public.handoff_queue(_dealership_id uuid)
 RETURNS TABLE(conversation_id uuid, customer_first_name text, channel text, reason text, status text, requested_at timestamp with time zone, sla_due_at timestamp with time zone, claimed_by uuid, claimed_at timestamp with time zone, ack_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select v.id, c.first_name, v.channel, v.handoff_reason, v.handoff_status, v.handoff_requested_at, v.handoff_sla_due_at, v.handoff_claimed_by, v.handoff_claimed_at, v.handoff_ack_at
  from public.conversations v join public.customers c on c.id = v.customer_id
  where v.dealership_id = _dealership_id and public.is_member(auth.uid(), _dealership_id)
    and c.deleted_at is null
    and v.handoff_status in ('requested','claimed') and v.status <> 'closed'
    and (v.handoff_status = 'requested' or v.handoff_claimed_by = auth.uid() or public.is_dealer_staff(auth.uid(), _dealership_id))
  order by v.handoff_sla_due_at nulls last
$function$;
