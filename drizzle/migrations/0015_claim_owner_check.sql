
create or replace function public.claim_handoff(_conversation_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare v record; owner uuid;
begin
  select * into v from public.conversations where id = _conversation_id for update;
  if v is null or not public.is_member(auth.uid(), v.dealership_id) then raise exception 'Not found'; end if;
  if v.handoff_status <> 'requested' then raise exception 'This handoff was already claimed'; end if;
  select assigned_to into owner from public.customers where id = v.customer_id;
  if owner is not null and owner <> auth.uid() and not public.is_dealer_staff(auth.uid(), v.dealership_id) then
    raise exception 'This customer belongs to another salesperson. Ask a manager to reassign.';
  end if;
  perform set_config('app.claiming', '1', true);
  update public.conversations set handoff_status = 'claimed', handoff_claimed_by = auth.uid(), handoff_claimed_at = now(), assigned_to = auth.uid(), handler = 'staff'
    where id = _conversation_id;
  update public.customers set assigned_to = auth.uid() where id = v.customer_id and assigned_to is null;
  perform set_config('app.claiming', '', true);
  insert into public.conversation_messages(dealership_id, conversation_id, kind, body, author_id)
    values (v.dealership_id, v.id, 'system', 'Handoff claimed.', auth.uid());
  insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    values (v.dealership_id, auth.uid(), 'handoff.claimed', 'conversation', v.id, jsonb_build_object('sla_met', now() <= v.handoff_sla_due_at));
end $$;
revoke execute on function public.claim_handoff(uuid) from anon;
