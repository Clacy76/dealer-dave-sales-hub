
alter table public.deals drop constraint if exists deals_status_check;
alter table public.deals add constraint deals_status_check check (status in ('working','pending_approval','approved','declined','fi_handoff','sold','lost'));
alter table public.dealer_deal_settings add column if not exists fee_rules jsonb not null default '[]'::jsonb;
alter table public.dealer_deal_settings add column if not exists disclosure text check (length(disclosure) <= 2000);

create or replace function public.deal_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.dealership_id <> old.dealership_id or new.customer_id <> old.customer_id or new.created_by <> old.created_by then raise exception 'Deal ownership cannot change'; end if;
  if new.approved_pencil_id is distinct from old.approved_pencil_id and new.status <> 'approved' then raise exception 'Approved terms cannot be changed'; end if;
  if new.status is distinct from old.status then
    if new.status in ('approved','declined') then
      if not public.is_dealer_manager(auth.uid(), new.dealership_id) then raise exception 'Only a sales manager or owner can approve or decline a deal'; end if;
      if old.status <> 'pending_approval' then raise exception 'Deal must be submitted for approval first'; end if;
      new.decided_by := auth.uid(); new.decided_at := now();
      if new.status = 'approved' then new.approved_pencil_id := old.submitted_pencil_id; end if;
    elsif new.status = 'pending_approval' then
      if old.status not in ('working','declined') then raise exception 'Only a working or declined deal can be sent for approval'; end if;
      if new.submitted_pencil_id is null or not exists (select 1 from public.deal_pencils p where p.id = new.submitted_pencil_id and p.deal_id = new.id) then raise exception 'Submit a saved pencil from this deal'; end if;
    elsif new.status = 'fi_handoff' and old.status <> 'approved' then raise exception 'Only an approved deal can go to F&I';
    elsif new.status = 'sold' and old.status not in ('approved','fi_handoff') then raise exception 'Only an approved deal can be marked sold';
    elsif new.status = 'working' and old.status not in ('declined','pending_approval') then raise exception 'Approved or closed deals cannot be reopened here';
    end if;
    insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
      values (new.dealership_id, auth.uid(), 'deal.'||new.status, 'deal', new.id, jsonb_build_object('from', old.status, 'pencil', coalesce(new.approved_pencil_id, new.submitted_pencil_id), 'note', new.decision_note));
  elsif new.submitted_pencil_id is distinct from old.submitted_pencil_id and old.status <> 'working' and old.status <> 'declined' then
    raise exception 'Submitted pencil cannot change now';
  end if;
  new.updated_at := now();
  return new;
end $$;
