-- Disposable local PostgreSQL only. Extra stand-ins (on top of the support and lead-delete setups) for what the lot-traffic migration reads and writes.
ALTER TABLE public.memberships ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
-- The live role column is the enum, not text.
ALTER TABLE public.memberships ALTER COLUMN role TYPE public.dealership_role USING role::public.dealership_role;
CREATE OR REPLACE FUNCTION public.has_dealership_role(_u uuid, _d uuid, _roles public.dealership_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select exists (select 1 from public.memberships m join public.dealerships d on d.id = m.dealership_id
    where m.user_id = _u and m.dealership_id = _d and m.active and m.role = any(_roles) and d.deleted_at is null) $$;
ALTER TABLE public.customers ADD COLUMN source text, ADD COLUMN inquiry_source text, ADD COLUMN vehicle_id uuid, ADD COLUMN contact_consent_at timestamptz, ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.conversations ADD COLUMN handler text, ADD COLUMN created_by uuid, ADD COLUMN assigned_to uuid, ADD COLUMN vehicle_id uuid;
ALTER TABLE public.conversation_messages ADD COLUMN dealership_id uuid, ADD COLUMN author_id uuid;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, is_anonymous boolean DEFAULT false);
CREATE TABLE public.vehicles (id uuid PRIMARY KEY, dealership_id uuid NOT NULL, public_token text NOT NULL UNIQUE, year int, make text, model text, trim_level text, stock_number text, vin text, status text NOT NULL DEFAULT 'available');
CREATE TABLE public.signage_signs (id uuid PRIMARY KEY, dealership_id uuid NOT NULL, token text NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true, assigned_to uuid);
CREATE TABLE public.business_cards (id uuid PRIMARY KEY, dealership_id uuid NOT NULL, user_id uuid NOT NULL, token text NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true);
CREATE TABLE public.vehicle_chats (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, vehicle_id uuid NOT NULL, secret_hash text NOT NULL, transcript jsonb NOT NULL DEFAULT '[]', turns int NOT NULL DEFAULT 0,
  contact_email text, customer_id uuid, conversation_id uuid, consumer_user_id uuid, expires_at timestamptz NOT NULL DEFAULT now() + interval '1 day');
CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid, user_id uuid, kind text, priority text, title text, body text, link_path text, dedupe_key text, UNIQUE (user_id, dedupe_key));
CREATE TABLE public.followup_consents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, customer_id uuid NOT NULL, channel text NOT NULL, status text NOT NULL, source text NOT NULL, recorded_by uuid);
CREATE FUNCTION public.alert_managers(_d uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(user_id), '{}') FROM memberships WHERE dealership_id = _d AND active AND role = any(public.dealership_role_group('manager')) $$;
CREATE FUNCTION public.alert_send(_d uuid, _users uuid[], _kind text, _priority text, _title text, _body text, _link text, _entity text, _entity_id uuid, _dedupe text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid; n int := 0; BEGIN
  FOREACH u IN ARRAY coalesce(_users,'{}') LOOP CONTINUE WHEN u IS NULL OR NOT is_member(u, _d);
    INSERT INTO notifications(dealership_id,user_id,kind,priority,title,body,link_path,dedupe_key) VALUES(_d,u,_kind,_priority,_title,_body,_link,_dedupe) ON CONFLICT DO NOTHING; n := n + 1; END LOOP;
  RETURN n; END $$;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY; ALTER TABLE public.vehicle_chats ENABLE ROW LEVEL SECURITY; ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY; ALTER TABLE public.followup_consents ENABLE ROW LEVEL SECURITY;
