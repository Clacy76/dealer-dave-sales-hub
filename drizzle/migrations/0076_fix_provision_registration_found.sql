create or replace function public.provision_registration(_source text, _agreement_id text, _owner_email text, _request jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare _row public.registration_provisioning; _actor uuid; _cands uuid[]; _inv public.invitations; _name text; _host text; _exists boolean;
begin
  if _source !~ '^[a-z0-9_-]{2,40}$' or _agreement_id !~ '^[A-Za-z0-9_.:-]{1,128}$' then raise exception 'invalid_source'; end if;
  if _owner_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  _name := _request->'dealership'->>'name';
  if char_length(coalesce(_name,'')) < 2 then raise exception 'invalid_name'; end if;
  perform pg_advisory_xact_lock(hashtextextended(_source || '|' || _agreement_id, 0));
  select * into _row from public.registration_provisioning where source_system = _source and source_agreement_id = _agreement_id;
  _exists := found;
  select user_id into _actor from public.platform_owners limit 1;
  if _actor is null then raise exception 'platform_owner_missing'; end if;
  if _exists then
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