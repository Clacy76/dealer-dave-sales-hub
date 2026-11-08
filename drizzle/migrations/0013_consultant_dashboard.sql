
alter table public.conversations
  add column if not exists handoff_status text not null default 'none' check (handoff_status in ('none','requested','claimed','acknowledged')),
  add column if not exists handoff_reason text check (length(handoff_reason) <= 500),
  add column if not exists handoff_requested_at timestamptz,
  add column if not exists handoff_sla_due_at timestamptz,
  add column if not exists handoff_claimed_by uuid,
  add column if not exists handoff_claimed_at timestamptz,
  add column if not exists handoff_ack_at timestamptz;

create table public.conversation_reads (
  user_id uuid not null,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);
grant select, insert, update on public.conversation_reads to authenticated;
grant all on public.conversation_reads to service_role;
alter table public.conversation_reads enable row level security;
create policy cr_own on public.conversation_reads for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and exists (select 1 from public.conversations c where c.id = conversation_id));

create table public.sales_tasks (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  deal_id uuid references public.deals(id) on delete set null,
  assigned_to uuid not null,
  kind text not null default 'follow_up' check (kind in ('follow_up','call','email','task','deal_handoff')),
  title text not null check (length(title) between 1 and 200),
  due_at timestamptz not null,
  status text not null default 'open' check (status in ('open','done','cancelled')),
  source text not null default 'manual' check (source in ('manual','copilot')),
  completed_at timestamptz,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.sales_tasks(dealership_id, assigned_to, status, due_at);
grant select, insert, update on public.sales_tasks to authenticated;
grant all on public.sales_tasks to service_role;
alter table public.sales_tasks enable row level security;
create policy st_sel on public.sales_tasks for select to authenticated using (assigned_to = auth.uid() or created_by = auth.uid() or public.is_dealer_staff(auth.uid(), dealership_id));
create policy st_ins on public.sales_tasks for insert to authenticated with check (created_by = auth.uid() and public.is_member(auth.uid(), dealership_id)
  and (assigned_to = auth.uid() or public.is_dealer_manager(auth.uid(), dealership_id))
  and (customer_id is null or exists (select 1 from public.customers c where c.id = customer_id and c.dealership_id = sales_tasks.dealership_id)));
create policy st_upd on public.sales_tasks for update to authenticated using (assigned_to = auth.uid() or public.is_dealer_staff(auth.uid(), dealership_id)) with check (public.is_member(auth.uid(), dealership_id));

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  assigned_to uuid not null,
  kind text not null default 'visit' check (kind in ('test_drive','visit','delivery','phone')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','completed','no_show','cancelled')),
  notes text check (length(notes) <= 1000),
  source text not null default 'manual' check (source in ('manual','copilot')),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on public.appointments(dealership_id, starts_at);
grant select, insert, update on public.appointments to authenticated;
grant all on public.appointments to service_role;
alter table public.appointments enable row level security;
create policy ap_sel on public.appointments for select to authenticated using (assigned_to = auth.uid() or public.is_dealer_staff(auth.uid(), dealership_id));
create policy ap_ins on public.appointments for insert to authenticated with check (created_by = auth.uid()
  and (assigned_to = auth.uid() or public.is_dealer_manager(auth.uid(), dealership_id))
  and exists (select 1 from public.customers c where c.id = customer_id and c.dealership_id = appointments.dealership_id));
create policy ap_upd on public.appointments for update to authenticated using (assigned_to = auth.uid() or public.is_dealer_staff(auth.uid(), dealership_id)) with check (public.is_member(auth.uid(), dealership_id));

-- Only managers reassign. Consultants may only take an unassigned record for themselves (claim).
create or replace function public.assignment_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.assigned_to is distinct from old.assigned_to and auth.uid() is not null
     and not public.is_dealer_staff(auth.uid(), new.dealership_id)
     and not (old.assigned_to is null and new.assigned_to = auth.uid()) then
    raise exception 'Only a manager can reassign';
  end if;
  return new;
end $$;
create trigger customers_assignment_guard before update on public.customers for each row execute function public.assignment_guard();
create trigger conversations_assignment_guard before update on public.conversations for each row execute function public.assignment_guard();
create trigger tasks_assignment_guard before update on public.sales_tasks for each row execute function public.assignment_guard();
create trigger appts_assignment_guard before update on public.appointments for each row execute function public.assignment_guard();

-- Handoff lifecycle (timestamps/SLA written only here).
create or replace function public.handoff_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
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
create trigger conversations_handoff_guard before update on public.conversations for each row
  when (pg_trigger_depth() = 0) execute function public.handoff_guard();

-- Queue visible to every member (limited fields) so unassigned handoffs can be claimed.
create or replace function public.handoff_queue(_dealership_id uuid)
returns table(conversation_id uuid, customer_first_name text, channel text, reason text, status text, requested_at timestamptz, sla_due_at timestamptz, claimed_by uuid, claimed_at timestamptz, ack_at timestamptz)
language sql stable security definer set search_path=public as $$
  select v.id, c.first_name, v.channel, v.handoff_reason, v.handoff_status, v.handoff_requested_at, v.handoff_sla_due_at, v.handoff_claimed_by, v.handoff_claimed_at, v.handoff_ack_at
  from public.conversations v join public.customers c on c.id = v.customer_id
  where v.dealership_id = _dealership_id and public.is_member(auth.uid(), _dealership_id)
    and v.handoff_status in ('requested','claimed') and v.status <> 'closed'
    and (v.handoff_status = 'requested' or v.handoff_claimed_by = auth.uid() or public.is_dealer_staff(auth.uid(), _dealership_id))
  order by v.handoff_sla_due_at nulls last
$$;

create or replace function public.claim_handoff(_conversation_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare v record;
begin
  select * into v from public.conversations where id = _conversation_id for update;
  if v is null or not public.is_member(auth.uid(), v.dealership_id) then raise exception 'Not found'; end if;
  if v.handoff_status <> 'requested' then raise exception 'This handoff was already claimed'; end if;
  update public.conversations set handoff_status = 'claimed', handoff_claimed_by = auth.uid(), handoff_claimed_at = now(), assigned_to = auth.uid(), handler = 'staff'
    where id = _conversation_id;
  update public.customers set assigned_to = auth.uid() where id = v.customer_id and assigned_to is null;
  insert into public.conversation_messages(dealership_id, conversation_id, kind, body, author_id)
    values (v.dealership_id, v.id, 'system', 'Handoff claimed.', auth.uid());
  insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    values (v.dealership_id, auth.uid(), 'handoff.claimed', 'conversation', v.id, jsonb_build_object('sla_met', now() <= v.handoff_sla_due_at));
end $$;
revoke execute on function public.claim_handoff(uuid) from anon;
revoke execute on function public.handoff_queue(uuid) from anon;
