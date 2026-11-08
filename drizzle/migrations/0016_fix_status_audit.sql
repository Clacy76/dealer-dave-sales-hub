
create or replace function public.status_audit() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status is distinct from old.status or new.assigned_to is distinct from old.assigned_to then
    if new.dealership_id <> old.dealership_id then raise exception 'Dealership cannot change'; end if;
    insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
      values (new.dealership_id, auth.uid(), tg_table_name||'.updated', tg_table_name, new.id,
        jsonb_build_object('status', jsonb_build_array(old.status, new.status), 'assigned_to', jsonb_build_array(old.assigned_to, new.assigned_to)));
  end if;
  return new;
end $$;
