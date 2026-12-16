-- Disposable local PostgreSQL only. Minimal stand-ins for the platform objects the support migration depends on.
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE TYPE public.app_role AS ENUM ('platform_admin');
CREATE TABLE public.dealerships (id uuid PRIMARY KEY, name text NOT NULL, deleted_at timestamptz);
CREATE TABLE public.profiles (id uuid PRIMARY KEY, full_name text, email text);
CREATE TABLE public.memberships (dealership_id uuid NOT NULL, user_id uuid NOT NULL, role text NOT NULL, active boolean NOT NULL DEFAULT true);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL);
CREATE FUNCTION public.is_member(_user_id uuid, _dealership_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select exists (select 1 from public.memberships m join public.dealerships d on d.id = m.dealership_id
    where m.user_id = _user_id and m.dealership_id = _dealership_id and m.active and d.deleted_at is null) $$;
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
    and (auth.uid() is null or _user_id = auth.uid() or exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'platform_admin')) $$;
CREATE PUBLICATION supabase_realtime;
-- Mirror the hosted platform: new public tables, sequences and functions are granted to these roles by default,
-- so the fixture proves the migrations themselves remove what must not be reachable.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
