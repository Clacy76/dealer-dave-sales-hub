create table public.team_roster_entries (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id),
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 30),
  role public.dealership_role not null default 'consultant' check (role <> 'owner'),
  status text not null default 'draft' check (status in ('draft','invited')),
  invitation_id uuid references public.invitations(id) on delete set null,
  import_batch uuid not null,
  source_file text,
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create unique index team_roster_email_unique on public.team_roster_entries (dealership_id, lower(email)) where email is not null;
create unique index team_roster_noemail_unique on public.team_roster_entries (dealership_id, lower(full_name), coalesce(phone,'')) where email is null;
grant select, delete on public.team_roster_entries to authenticated;
grant all on public.team_roster_entries to service_role;
alter table public.team_roster_entries enable row level security;
create policy tre_read on public.team_roster_entries for select to authenticated using (public.is_dealer_manager(auth.uid(), dealership_id));
create policy tre_del on public.team_roster_entries for delete to authenticated using (public.is_dealer_manager(auth.uid(), dealership_id) and status = 'draft');

create or replace function public.import_team_roster(_dealership_id uuid, _rows jsonb, _source_file text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _batch uuid := gen_random_uuid(); r jsonb; _email text; _name text; _phone text; _role public.dealership_role;
  _imported int := 0; _skipped int := 0; _errors jsonb := '[]'::jsonb; _i int := 0; n int;
begin
  if _uid is null or not public.is_dealer_manager(_uid, _dealership_id) or not public.dealership_is_active(_dealership_id) then raise exception 'Only the dealership owner or a sales manager can import the team'; end if;
  if jsonb_typeof(_rows) <> 'array' or jsonb_array_length(_rows) > 500 then raise exception 'Up to 500 rows per import'; end if;
  for r in select * from jsonb_array_elements(_rows) loop
    _i := _i + 1;
    _name := nullif(btrim(regexp_replace(coalesce(r->>'full_name',''), '\s+', ' ', 'g')), '');
    _email := nullif(lower(btrim(coalesce(r->>'email',''))), '');
    _phone := nullif(left(btrim(coalesce(r->>'phone','')), 30), '');
    if _name is null or char_length(_name) > 120 then _errors := _errors || jsonb_build_object('row', _i, 'error', 'name_required'); continue; end if;
    if _email is not null and _email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then _errors := _errors || jsonb_build_object('row', _i, 'error', 'invalid_email'); continue; end if;
    begin _role := coalesce(nullif(r->>'role',''), 'consultant')::public.dealership_role; exception when others then _role := null; end;
    if _role is null or _role = 'owner' then _errors := _errors || jsonb_build_object('row', _i, 'error', 'role_not_allowed'); continue; end if;
    if _email is not null and (exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id where m.dealership_id = _dealership_id and lower(u.email) = _email)
       or exists (select 1 from public.invitations i where i.dealership_id = _dealership_id and lower(i.email) = _email and i.accepted_at is null and i.expires_at > now())) then
      _skipped := _skipped + 1; continue;
    end if;
    insert into public.team_roster_entries (dealership_id, full_name, email, phone, role, import_batch, source_file, created_by)
    values (_dealership_id, _name, _email, _phone, _role, _batch, left(_source_file, 200), _uid) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 1 then _imported := _imported + 1; else _skipped := _skipped + 1; end if;
  end loop;
  insert into public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  values (_dealership_id, _uid, 'team.roster_imported', 'team_roster', _batch, jsonb_build_object('imported', _imported, 'skipped', _skipped, 'errors', jsonb_array_length(_errors)));
  return jsonb_build_object('batch', _batch, 'imported', _imported, 'skipped', _skipped, 'errors', _errors);
end $$;
revoke all on function public.import_team_roster(uuid, jsonb, text) from public, anon;
grant execute on function public.import_team_roster(uuid, jsonb, text) to authenticated;

-- Creates normal email-bound invitations for selected draft entries. Sends nothing.
create or replace function public.roster_create_invitations(_dealership_id uuid, _entry_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); e public.team_roster_entries; _inv uuid; _created int := 0; _skipped int := 0;
begin
  if _uid is null or not public.is_dealer_manager(_uid, _dealership_id) or not public.dealership_is_active(_dealership_id) then raise exception 'Only the dealership owner or a sales manager can invite the team'; end if;
  if cardinality(_entry_ids) > 500 then raise exception 'Up to 500 at a time'; end if;
  for e in select * from public.team_roster_entries where dealership_id = _dealership_id and id = any(_entry_ids) for update loop
    if e.status <> 'draft' or e.email is null or e.role = 'owner'
       or exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id where m.dealership_id = _dealership_id and lower(u.email) = e.email)
       or exists (select 1 from public.invitations i where i.dealership_id = _dealership_id and lower(i.email) = e.email and i.accepted_at is null and i.expires_at > now()) then
      _skipped := _skipped + 1; continue;
    end if;
    insert into public.invitations (dealership_id, email, role, invited_by, source) values (_dealership_id, e.email, e.role, _uid, 'roster') returning id into _inv;
    update public.team_roster_entries set status = 'invited', invitation_id = _inv where id = e.id;
    _created := _created + 1;
  end loop;
  insert into public.audit_events (dealership_id, actor_id, action, entity, details)
  values (_dealership_id, _uid, 'team.roster_invitations_created', 'team_roster', jsonb_build_object('created', _created, 'skipped', _skipped));
  return jsonb_build_object('created', _created, 'skipped', _skipped);
end $$;
revoke all on function public.roster_create_invitations(uuid, uuid[]) from public, anon;
grant execute on function public.roster_create_invitations(uuid, uuid[]) to authenticated;