-- Disposable local PostgreSQL only. Stand-ins for the live lead tables, helpers and policies as they were before the lead-delete migration.
CREATE TYPE public.dealership_role AS ENUM ('owner','sales_manager','consultant','inventory_staff','finance_manager','general_sales_manager','general_manager');
CREATE FUNCTION public.dealership_role_group(_group text) RETURNS public.dealership_role[] LANGUAGE sql STABLE AS $$
  select case _group
    when 'manager' then array['owner','general_manager','general_sales_manager','sales_manager','finance_manager']::public.dealership_role[]
    when 'staff' then array['owner','general_manager','general_sales_manager','sales_manager','finance_manager','inventory_staff']::public.dealership_role[]
    else '{}'::public.dealership_role[] end $$;
CREATE FUNCTION public.has_dealership_role(_u uuid, _d uuid, _roles public.dealership_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select exists (select 1 from public.memberships m join public.dealerships d on d.id = m.dealership_id
    where m.user_id = _u and m.dealership_id = _d and m.active and m.role = any(_roles::text[]) and d.deleted_at is null) $$;
CREATE FUNCTION public.is_dealer_manager(_u uuid, _d uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ select public.has_dealership_role(_u, _d, public.dealership_role_group('manager')) $$;
CREATE FUNCTION public.is_dealer_staff(_u uuid, _d uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ select public.has_dealership_role(_u, _d, public.dealership_role_group('staff')) $$;
CREATE TABLE public.customers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, first_name text NOT NULL, last_name text, phone text, email text, status text NOT NULL DEFAULT 'new', assigned_to uuid, created_by uuid NOT NULL);
CREATE TABLE public.conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE, channel text NOT NULL DEFAULT 'web_chat', status text NOT NULL DEFAULT 'open',
  handoff_status text NOT NULL DEFAULT 'none', handoff_reason text, handoff_requested_at timestamptz, handoff_sla_due_at timestamptz, handoff_claimed_by uuid, handoff_claimed_at timestamptz, handoff_ack_at timestamptz);
CREATE TABLE public.conversation_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE, kind text NOT NULL, body text NOT NULL);
CREATE TABLE public.appointments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE, assigned_to uuid NOT NULL);
CREATE TABLE public.sales_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, customer_id uuid REFERENCES public.customers(id) ON DELETE CASCADE, assigned_to uuid NOT NULL, created_by uuid NOT NULL);
CREATE TABLE public.audit_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid, actor_id uuid, action text NOT NULL, entity text, entity_id uuid, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.followup_enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL, status text NOT NULL, stop_reason text, updated_at timestamptz);
CREATE FUNCTION public.followup_stop_customer(_customer uuid, _reason text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE followup_enrollments SET status = 'stopped', stop_reason = _reason, updated_at = now() WHERE customer_id = _customer AND status IN ('active','paused') $$;
REVOKE ALL ON FUNCTION public.followup_stop_customer(uuid, text) FROM PUBLIC, anon, authenticated;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY; ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY; ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY; ALTER TABLE public.sales_tasks ENABLE ROW LEVEL SECURITY; ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY; ALTER TABLE public.followup_enrollments ENABLE ROW LEVEL SECURITY;
CREATE POLICY cust_ins ON public.customers FOR INSERT TO authenticated WITH CHECK (is_member(auth.uid(), dealership_id) AND created_by = auth.uid());
CREATE POLICY cust_sel ON public.customers FOR SELECT TO authenticated USING (is_dealer_manager(auth.uid(), dealership_id) OR (is_member(auth.uid(), dealership_id) AND (assigned_to = auth.uid() OR created_by = auth.uid())));
CREATE POLICY cust_upd ON public.customers FOR UPDATE TO authenticated USING (is_dealer_staff(auth.uid(), dealership_id) OR (is_member(auth.uid(), dealership_id) AND assigned_to = auth.uid())) WITH CHECK (is_member(auth.uid(), dealership_id));
CREATE POLICY conv_sel ON public.conversations FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM customers c WHERE c.id = conversations.customer_id));
CREATE POLICY conv_ins ON public.conversations FOR INSERT TO authenticated WITH CHECK (is_member(auth.uid(), dealership_id));
CREATE POLICY msg_sel ON public.conversation_messages FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM conversations v WHERE v.id = conversation_messages.conversation_id));
CREATE POLICY ap_sel ON public.appointments FOR SELECT TO authenticated USING ((assigned_to = auth.uid() AND is_member(auth.uid(), dealership_id)) OR is_dealer_staff(auth.uid(), dealership_id));
CREATE POLICY st_sel ON public.sales_tasks FOR SELECT TO authenticated USING (is_dealer_staff(auth.uid(), dealership_id) OR ((assigned_to = auth.uid() OR created_by = auth.uid()) AND is_member(auth.uid(), dealership_id)));
CREATE FUNCTION public.handoff_queue(_dealership_id uuid)
 RETURNS TABLE(conversation_id uuid, customer_first_name text, channel text, reason text, status text, requested_at timestamp with time zone, sla_due_at timestamp with time zone, claimed_by uuid, claimed_at timestamp with time zone, ack_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select v.id, c.first_name, v.channel, v.handoff_reason, v.handoff_status, v.handoff_requested_at, v.handoff_sla_due_at, v.handoff_claimed_by, v.handoff_claimed_at, v.handoff_ack_at
  from public.conversations v join public.customers c on c.id = v.customer_id
  where v.dealership_id = _dealership_id and public.is_member(auth.uid(), _dealership_id) and v.handoff_status in ('requested','claimed') and v.status <> 'closed' $$;
