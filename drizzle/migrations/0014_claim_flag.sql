
drop trigger if exists conversations_handoff_guard on public.conversations;
create trigger conversations_handoff_guard before update on public.conversations for each row execute function public.handoff_guard();

create or replace function public.handoff_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(current_setting('app.claiming', true), '') = '1' then return new; end if;
  new.handoff_requested_at := old.handoff_requested_at; new.handoff_sla_due_at := old.handoff_sla_due_at;
  new.handoff_claimed_by := old.handoff_claimed_by; new.handoff_claimed_at := old.handoff_claimed_at; new.handoff_ack_at := old.handoff_ack_at;
  if new.handoff_status is distinct from old.handoff_status then
    if new.handoff_status = 'requested' then
      new.handoff_requested_at := now(); new.handoff_sla_due_at := now() + interval '15 minutes';
      new.handoff_claimed_by := null; new.handoff_claimed_at := null; new.handoff_ack_at := null; new.handler := 'staff';
      insert into public.conversation_messages(dealership_id, conversation_id, kind, body, author_id)
        values (new.dealership_id, new.id, 'system', 'Handoff to a salesperson requested' || coalesce(': ' || new.handoff_reason, '') || '. Reply target: 15 minutes.', auth.uid());
    elsif new.handoff_status = 'acknowledged' then
      if old.handoff_status <> 'claimed' or old.handoff_claimed_by is distinct from auth.uid() then raise exception 'Only the salesperson who claimed this handoff can acknowledge it'; end if;
      new.handoff_ack_at := now();
    elsif new.handoff_status = 'claimed' then
      raise exception 'Use claim_handoff to claim';
    end if;
    insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
      values (new.dealership_id, auth.uid(), 'handoff.' || new.handoff_status, 'conversation', new.id, jsonb_build_object('from', old.handoff_status, 'reason', new.handoff_reason));
  end if;
  return new;
end $$;

create or replace function public.assignment_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(current_setting('app.claiming', true), '') = '1' then return new; end if;
  if new.assigned_to is distinct from old.assigned_to and auth.uid() is not null
     and not public.is_dealer_staff(auth.uid(), new.dealership_id)
     and not (old.assigned_to is null and new.assigned_to = auth.uid()) then
    raise exception 'Only a manager can reassign';
  end if;
  return new;
end $$;

create or replace function public.claim_handoff(_conversation_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare v record;
begin
  select * into v from public.conversations where id = _conversation_id for update;
  if v is null or not public.is_member(auth.uid(), v.dealership_id) then raise exception 'Not found'; end if;
  if v.handoff_status <> 'requested' then raise exception 'This handoff was already claimed'; end if;
  perform set_config('app.claiming', '1', true);
  update public.conversations set handoff_status = 'claimed', handoff_claimed_by = auth.uid(), handoff_claimed_at = now(), assigned_to = auth.uid(), handler = 'staff'
    where id = _conversation_id;
  update public.customers set assigned_to = auth.uid() where id = v.customer_id and (assigned_to is null or assigned_to = auth.uid());
  perform set_config('app.claiming', '', true);
  insert into public.conversation_messages(dealership_id, conversation_id, kind, body, author_id)
    values (v.dealership_id, v.id, 'system', 'Handoff claimed.', auth.uid());
  insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    values (v.dealership_id, auth.uid(), 'handoff.claimed', 'conversation', v.id, jsonb_build_object('sla_met', now() <= v.handoff_sla_due_at));
end $$;
revoke execute on function public.claim_handoff(uuid) from anon;
