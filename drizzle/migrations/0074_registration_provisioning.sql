
alter table public.invitations add column if not exists source text;

create table public.registration_provisioning (
  id uuid primary key default gen_random_uuid(),
  source_system text not null,
  source_agreement_id text not null,
  owner_email text not null,
  status text not null check (status in ('provisioned','review_required','mapped','dismissed')),
  dealership_id uuid references public.dealerships(id),
  invitation_id uuid references public.invitations(id),
  candidate_ids uuid[] not null default '{}',
  review_reason text,
  request jsonb not null default '{}'::jsonb,
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_system, source_agreement_id)
);
grant select on public.registration_provisioning to authenticated;
grant all on public.registration_provisioning to service_role;
alter table public.registration_provisioning enable row level security;
create policy rp_admin_read on public.registration_provisioning for select to authenticated using (public.has_role(auth.uid(), 'platform_admin'));

create table public.provisioning_nonces (nonce text primary key, expires_at timestamptz not null);
grant all on public.provisioning_nonces to service_role;
alter table public.provisioning_nonces enable row level security;

create or replace function public.provisioning_claim_nonce(_nonce text, _ttl_seconds integer default 900)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if _nonce !~ '^[0-9a-f]{32}$' then return false; end if;
  delete from public.provisioning_nonces where expires_at < now();
  insert into public.provisioning_nonces(nonce, expires_at) values (_nonce, now() + make_interval(secs => _ttl_seconds)) on conflict do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke all on function public.provisioning_claim_nonce(text, integer) from public, anon, authenticated;
grant execute on function public.provisioning_claim_nonce(text, integer) to service_role;

create or replace function public.provisioning_norm_name(_n text) returns text language sql immutable as $$
  select regexp_replace(lower(coalesce(_n,'')), '[^a-z0-9]+', '', 'g') $$;
create or replace function public.provisioning_host(_u text) returns text language sql immutable as $$
  select nullif(regexp_replace(regexp_replace(lower(coalesce(_u,'')), '^https?://(www\.)?', ''), '[/:?#].*$', ''), '') $$;

-- Issues (or reuses) a pending owner invitation for a provisioning row.
create or replace function public.provisioning_owner_invite(_row public.registration_provisioning, _actor uuid)
returns public.invitations language plpgsql security definer set search_path = public as $$
declare _inv public.invitations; _loc uuid;
begin
  select * into _inv from public.invitations where id = _row.invitation_id;
  if found and _inv.accepted_at is null and _inv.expires_at > now() + interval '1 day' then return _inv; end if;
  if found and _inv.accepted_at is not null then return _inv; end if;
  if found then update public.invitations set expires_at = least(expires_at, now()) where id = _inv.id; end if;
  select id into _loc from public.locations where dealership_id = _row.dealership_id order by created_at limit 1;
  insert into public.invitations (dealership_id, email, role, location_id, invited_by, expires_at, source)
  values (_row.dealership_id, lower(_row.owner_email), 'owner', _loc, _actor, now() + interval '14 days', 'registration:' || _row.source_system)
  returning * into _inv;
  update public.registration_provisioning set invitation_id = _inv.id, updated_at = now() where id = _row.id;
  return _inv;
end $$;
revoke all on function public.provisioning_owner_invite(public.registration_provisioning, uuid) from public, anon, authenticated;

create or replace function public.provisioning_create_dealership(_row public.registration_provisioning, _actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare d jsonb := _row.request->'dealership'; l jsonb := coalesce(_row.request->'dealership'->'location', '{}'::jsonb); _id uuid; _tz text;
begin
  _tz := coalesce(nullif(d->>'timezone',''), 'America/Chicago');
  insert into public.dealerships (name, slug, timezone, phone, email, website, dealer_type, created_by)
  values (d->>'name', trim(both '-' from regexp_replace(lower(d->>'name'), '[^a-z0-9]+', '-', 'g')) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,6),
          _tz, d->>'phone', lower(_row.owner_email), d->>'website', coalesce(nullif(d->>'dealer_type',''),'independent'), _actor)
  returning id into _id;
  insert into public.locations (dealership_id, name, address, city, state, postal_code, phone, timezone)
  values (_id, coalesce(nullif(l->>'name',''),'Main Store'), l->>'address', l->>'city', l->>'state', l->>'postal', d->>'phone', _tz);
  insert into public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  values (_id, _actor, 'dealership.provisioned', 'dealership', _id, jsonb_build_object('source', _row.source_system, 'source_agreement_id', _row.source_agreement_id));
  return _id;
end $$;
revoke all on function public.provisioning_create_dealership(public.registration_provisioning, uuid) from public, anon, authenticated;

create or replace function public.provisioning_result(_row public.registration_provisioning, _inv public.invitations, _replay boolean)
returns jsonb language sql stable as $$
  select jsonb_build_object('provisioning_id', _row.id, 'status', _row.status, 'replay', _replay, 'dealership_id', _row.dealership_id,
    'claim_token', case when _inv.accepted_at is null then _inv.token end, 'claim_expires_at', case when _inv.accepted_at is null then _inv.expires_at end,
    'owner_claimed', _inv.accepted_at is not null)
$$;

-- Service-role entry point; idempotent per (source, agreement id), serialized by advisory lock.
create or replace function public.provision_registration(_source text, _agreement_id text, _owner_email text, _request jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare _row public.registration_provisioning; _actor uuid; _cands uuid[]; _inv public.invitations; _name text; _host text;
begin
  if _source !~ '^[a-z0-9_-]{2,40}$' or _agreement_id !~ '^[A-Za-z0-9_.:-]{1,128}$' then raise exception 'invalid_source'; end if;
  if _owner_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  _name := _request->'dealership'->>'name';
  if char_length(coalesce(_name,'')) < 2 then raise exception 'invalid_name'; end if;
  perform pg_advisory_xact_lock(hashtextextended(_source || '|' || _agreement_id, 0));
  select * into _row from public.registration_provisioning where source_system = _source and source_agreement_id = _agreement_id;
  select user_id into _actor from public.platform_owners limit 1;
  if _actor is null then raise exception 'platform_owner_missing'; end if;
  if found then
    if lower(_row.owner_email) <> lower(_owner_email) then raise exception 'agreement_conflict'; end if;
    if _row.dealership_id is not null and _row.status in ('provisioned','mapped') then
      _inv := public.provisioning_owner_invite(_row, _actor);
      select * into _row from public.registration_provisioning where id = _row.id;
    end if;
    return public.provisioning_result(_row, _inv, true);
  end if;
  _host := public.provisioning_host(_request->'dealership'->>'website');
  select coalesce(array_agg(id), '{}') into _cands from public.dealerships
   where deleted_at is null and (public.provisioning_norm_name(name) = public.provisioning_norm_name(_name) or (_host is not null and public.provisioning_host(website) = _host));
  insert into public.registration_provisioning (source_system, source_agreement_id, owner_email, status, candidate_ids, review_reason, request)
  values (_source, _agreement_id, lower(_owner_email), case when cardinality(_cands) > 0 then 'review_required' else 'provisioned' end, _cands,
          case when cardinality(_cands) > 0 then 'existing_dealership_match' end, _request)
  returning * into _row;
  if _row.status = 'provisioned' then
    update public.registration_provisioning set dealership_id = public.provisioning_create_dealership(_row, _actor) where id = _row.id returning * into _row;
    _inv := public.provisioning_owner_invite(_row, _actor);
    select * into _row from public.registration_provisioning where id = _row.id;
  end if;
  return public.provisioning_result(_row, _inv, false);
end $$;
revoke all on function public.provision_registration(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.provision_registration(text, text, text, jsonb) to service_role;

-- Platform admin review: map to an existing dealership, create new, or dismiss.
create or replace function public.platform_provisioning_resolve(_id uuid, _action text, _dealership_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare _row public.registration_provisioning; _inv public.invitations; _uid uuid := auth.uid();
begin
  perform public.platform_require_admin();
  select * into _row from public.registration_provisioning where id = _id for update;
  if not found then raise exception 'not_found'; end if;
  if _row.status <> 'review_required' then raise exception 'already_resolved'; end if;
  if _action = 'map' then
    if _dealership_id is null or not public.dealership_is_active(_dealership_id) then raise exception 'dealership_inactive'; end if;
    update public.registration_provisioning set status='mapped', dealership_id=_dealership_id, resolved_by=_uid, resolved_at=now(), updated_at=now() where id=_id returning * into _row;
  elsif _action = 'create' then
    update public.registration_provisioning set status='provisioned', resolved_by=_uid, resolved_at=now(), updated_at=now() where id=_id returning * into _row;
    update public.registration_provisioning set dealership_id = public.provisioning_create_dealership(_row, _uid) where id=_id returning * into _row;
  elsif _action = 'dismiss' then
    update public.registration_provisioning set status='dismissed', resolved_by=_uid, resolved_at=now(), updated_at=now() where id=_id returning * into _row;
  else raise exception 'invalid_action'; end if;
  if _row.dealership_id is not null then
    _inv := public.provisioning_owner_invite(_row, _uid);
    select * into _row from public.registration_provisioning where id = _id;
  end if;
  insert into public.platform_admin_audit (actor_id, action, details)
  values (_uid, 'provisioning.' || _action, jsonb_build_object('provisioning_id', _id, 'dealership_id', _row.dealership_id));
  return jsonb_build_object('status', _row.status, 'dealership_id', _row.dealership_id, 'claim_token', case when _inv.accepted_at is null then _inv.token end);
end $$;
revoke all on function public.platform_provisioning_resolve(uuid, text, uuid) from public, anon;
grant execute on function public.platform_provisioning_resolve(uuid, text, uuid) to authenticated;

-- Registration-sourced invitations require a verified email at claim time.
create or replace function public.accept_invitation(_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _inv public.invitations; _email text; _confirmed timestamptz;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  select * into _inv from public.invitations where token = _token for update;
  if not found then raise exception 'Invitation not found'; end if;
  if _inv.accepted_at is not null then raise exception 'Invitation already used'; end if;
  if _inv.expires_at < now() then raise exception 'Invitation expired'; end if;
  select email, email_confirmed_at into _email, _confirmed from auth.users where id = _uid;
  if lower(_email) <> lower(_inv.email) then raise exception 'This invitation was sent to a different email address'; end if;
  if _inv.source is not null and _confirmed is null then raise exception 'Verify your email address before claiming this dealership'; end if;
  insert into public.memberships (dealership_id, user_id, role, location_id)
  values (_inv.dealership_id, _uid, _inv.role, _inv.location_id)
  on conflict (dealership_id, user_id, role) do update set active = true;
  update public.invitations set accepted_at = now(), accepted_by = _uid where id = _inv.id;
  insert into public.audit_events (dealership_id, actor_id, action, entity, entity_id, details)
  values (_inv.dealership_id, _uid, 'invitation.accepted', 'membership', _inv.id, jsonb_build_object('role', _inv.role, 'source', _inv.source));
  return _inv.dealership_id;
end $$;
