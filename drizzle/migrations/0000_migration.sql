-- Phase 1 foundation: profiles, platform roles, dealerships, locations, memberships, invitations, audit
create type public.app_role as enum ('platform_admin');
create type public.dealership_role as enum ('owner','sales_manager','consultant','inventory_staff');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create table public.dealerships (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique,
  dealer_type text not null default 'independent' check (dealer_type in ('independent','franchise','group_store')),
  timezone text not null default 'America/Chicago',
  phone text,
  email text,
  website text,
  brand_color text default '#E8772E',
  logo_url text,
  dave_greeting text default 'Hi, I''m Dave. Ask me anything about this vehicle.',
  default_language text not null default 'en' check (default_language in ('en','es')),
  lead_routing text not null default 'round_robin' check (lead_routing in ('round_robin','referral_first','manager_assign')),
  print_paper_size text not null default 'letter',
  inventory_source text not null default 'manual',
  onboarding_completed boolean not null default false,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, update on public.dealerships to authenticated;
grant all on public.dealerships to service_role;
alter table public.dealerships enable row level security;

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  name text not null,
  address text, city text, state text, postal_code text, phone text,
  timezone text not null default 'America/Chicago',
  business_hours jsonb not null default '{"mon":"9:00-19:00","tue":"9:00-19:00","wed":"9:00-19:00","thu":"9:00-19:00","fri":"9:00-19:00","sat":"9:00-18:00","sun":"closed"}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.locations(dealership_id);
grant select, insert, update, delete on public.locations to authenticated;
grant all on public.locations to service_role;
alter table public.locations enable row level security;

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  user_id uuid not null,
  role public.dealership_role not null,
  location_id uuid references public.locations(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (dealership_id, user_id, role)
);
create index on public.memberships(user_id);
create index on public.memberships(dealership_id);
grant select, insert, update, delete on public.memberships to authenticated;
grant all on public.memberships to service_role;
alter table public.memberships enable row level security;

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  email text not null,
  role public.dealership_role not null,
  location_id uuid references public.locations(id) on delete set null,
  token text not null unique default encode(gen_random_bytes(24),'hex'),
  invited_by uuid not null,
  accepted_at timestamptz,
  accepted_by uuid,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);
create index on public.invitations(dealership_id);
grant select, insert, delete on public.invitations to authenticated;
grant all on public.invitations to service_role;
alter table public.invitations enable row level security;

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid references public.dealerships(id) on delete cascade,
  actor_id uuid,
  action text not null,
  entity text,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_events(dealership_id, created_at desc);
grant select, insert on public.audit_events to authenticated;
grant all on public.audit_events to service_role;
alter table public.audit_events enable row level security;

-- Helper functions (security definer avoids RLS recursion)
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_member(_user_id uuid, _dealership_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships
    where user_id = _user_id and dealership_id = _dealership_id and active)
$$;

create or replace function public.has_dealership_role(_user_id uuid, _dealership_id uuid, _roles public.dealership_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships
    where user_id = _user_id and dealership_id = _dealership_id and active and role = any(_roles))
$$;

create or replace function public.shares_dealership(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m1 join public.memberships m2
    on m1.dealership_id = m2.dealership_id
    where m1.user_id = _a and m2.user_id = _b and m1.active)
$$;

-- Policies
create policy "profiles self or teammates" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_dealership(auth.uid(), id) or public.has_role(auth.uid(),'platform_admin'));
create policy "profiles insert self" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles update self" on public.profiles for update to authenticated using (id = auth.uid());

create policy "own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create policy "dealership members read" on public.dealerships for select to authenticated
  using (public.is_member(auth.uid(), id) or public.has_role(auth.uid(),'platform_admin'));
create policy "dealership owners update" on public.dealerships for update to authenticated
  using (public.has_dealership_role(auth.uid(), id, array['owner','sales_manager']::public.dealership_role[]));

create policy "locations members read" on public.locations for select to authenticated
  using (public.is_member(auth.uid(), dealership_id) or public.has_role(auth.uid(),'platform_admin'));
create policy "locations owners write" on public.locations for all to authenticated
  using (public.has_dealership_role(auth.uid(), dealership_id, array['owner']::public.dealership_role[]))
  with check (public.has_dealership_role(auth.uid(), dealership_id, array['owner']::public.dealership_role[]));

create policy "memberships members read" on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.is_member(auth.uid(), dealership_id) or public.has_role(auth.uid(),'platform_admin'));
create policy "memberships owners write" on public.memberships for all to authenticated
  using (public.has_dealership_role(auth.uid(), dealership_id, array['owner']::public.dealership_role[]))
  with check (public.has_dealership_role(auth.uid(), dealership_id, array['owner']::public.dealership_role[]));

create policy "invites managers read" on public.invitations for select to authenticated
  using (public.has_dealership_role(auth.uid(), dealership_id, array['owner','sales_manager']::public.dealership_role[]));
create policy "invites managers create" on public.invitations for insert to authenticated
  with check (invited_by = auth.uid()
    and public.has_dealership_role(auth.uid(), dealership_id, array['owner','sales_manager']::public.dealership_role[])
    and (role <> 'owner' or public.has_dealership_role(auth.uid(), dealership_id, array['owner']::public.dealership_role[])));
create policy "invites managers delete" on public.invitations for delete to authenticated
  using (public.has_dealership_role(auth.uid(), dealership_id, array['owner','sales_manager']::public.dealership_role[]));

create policy "audit managers read" on public.audit_events for select to authenticated
  using (public.has_dealership_role(auth.uid(), dealership_id, array['owner','sales_manager']::public.dealership_role[])
    or public.has_role(auth.uid(),'platform_admin'));
create policy "audit members insert" on public.audit_events for insert to authenticated
  with check (actor_id = auth.uid() and public.is_member(auth.uid(), dealership_id));

-- New user -> profile
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Create a dealership; caller becomes owner
create or replace function public.create_dealership(_name text, _timezone text, _phone text, _email text, _website text,
  _location_name text, _address text, _city text, _state text, _postal text, _dealer_type text default 'independent')
returns uuid language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _id uuid; _slug text; _loc uuid;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  if char_length(coalesce(_name,'')) < 2 then raise exception 'Dealership name is required'; end if;
  _slug := trim(both '-' from regexp_replace(lower(_name), '[^a-z0-9]+', '-', 'g')) || '-' || substr(encode(gen_random_bytes(3),'hex'),1,5);
  insert into public.dealerships (name, slug, timezone, phone, email, website, dealer_type, created_by)
  values (_name, _slug, coalesce(nullif(_timezone,''),'America/Chicago'), _phone, _email, _website, coalesce(_dealer_type,'independent'), _uid)
  returning id into _id;
  insert into public.locations (dealership_id, name, address, city, state, postal_code, phone, timezone)
  values (_id, coalesce(nullif(_location_name,''), 'Main Store'), _address, _city, _state, _postal, _phone, coalesce(nullif(_timezone,''),'America/Chicago'))
  returning id into _loc;
  insert into public.memberships (dealership_id, user_id, role, location_id) values (_id, _uid, 'owner', _loc);
  insert into public.audit_events (dealership_id, actor_id, action, entity, entity_id) values (_id, _uid, 'dealership.created', 'dealership', _id);
  return _id;
end $$;
revoke all on function public.create_dealership from public, anon;
grant execute on function public.create_dealership to authenticated;

-- Accept an invitation by token; email must match the signed-in user
create or replace function public.accept_invitation(_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _inv public.invitations; _email text;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  select * into _inv from public.invitations where token = _token;
  if not found then raise exception 'Invitation not found'; end if;
  if _inv.accepted_at is not null then raise exception 'Invitation already used'; end if;
  if _inv.expires_at < now() then raise exception 'Invitation expired'; end if;
  select email into _email from auth.users where id = _uid;
  if lower(_email) <> lower(_inv.email) then raise exception 'This invitation was sent to a different email address'; end if;
  insert into public.memberships (dealership_id, user_id, role, location_id)
  values (_inv.dealership_id, _uid, _inv.role, _inv.location_id)
  on conflict (dealership_id, user_id, role) do update set active = true;
  update public.invitations set accepted_at = now(), accepted_by = _uid where id = _inv.id;
  insert into public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  values (_inv.dealership_id, _uid, 'invitation.accepted', 'membership', _inv.id, jsonb_build_object('role', _inv.role));
  return _inv.dealership_id;
end $$;
revoke all on function public.accept_invitation from public, anon;
grant execute on function public.accept_invitation to authenticated;

-- Public-safe invitation preview (no token enumeration beyond the exact token)
create or replace function public.invitation_preview(_token text)
returns table (dealership_name text, role public.dealership_role, email text, expired boolean, accepted boolean)
language sql stable security definer set search_path = public as $$
  select d.name, i.role, i.email, i.expires_at < now(), i.accepted_at is not null
  from public.invitations i join public.dealerships d on d.id = i.dealership_id where i.token = _token
$$;
grant execute on function public.invitation_preview to anon, authenticated;