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
  insert into public.platform_admin_audit (actor_id, action, detail)
  values (_uid, 'provisioning.' || _action, jsonb_build_object('provisioning_id', _id, 'dealership_id', _row.dealership_id));
  return jsonb_build_object('status', _row.status, 'dealership_id', _row.dealership_id, 'claim_token', case when _inv.accepted_at is null then _inv.token end);
end $$;