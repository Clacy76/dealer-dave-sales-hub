
create or replace function public.is_dealer_manager(_u uuid, _d uuid) returns boolean language sql stable security definer set search_path=public as $$
  select public.has_dealership_role(_u,_d,array['owner','sales_manager']::dealership_role[]) $$;
create or replace function public.is_dealer_staff(_u uuid, _d uuid) returns boolean language sql stable security definer set search_path=public as $$
  select public.has_dealership_role(_u,_d,array['owner','sales_manager','inventory_staff']::dealership_role[]) $$;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  first_name text not null check (length(first_name) between 1 and 80),
  last_name text check (length(last_name) <= 80),
  email text check (length(email) <= 200),
  phone text check (length(phone) <= 40),
  source text not null default 'walk_in' check (source in ('walk_in','phone','website','qr_scan','referral','dave','other')),
  status text not null default 'new' check (status in ('new','contacted','qualified','appointment','negotiating','sold','lost')),
  assigned_to uuid,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.customers(dealership_id, status);
grant select, insert, update on public.customers to authenticated;
grant all on public.customers to service_role;
alter table public.customers enable row level security;
create policy cust_sel on public.customers for select to authenticated using (public.is_dealer_staff(auth.uid(), dealership_id) or (public.is_member(auth.uid(), dealership_id) and (assigned_to = auth.uid() or created_by = auth.uid())));
create policy cust_ins on public.customers for insert to authenticated with check (public.is_member(auth.uid(), dealership_id) and created_by = auth.uid());
create policy cust_upd on public.customers for update to authenticated using (public.is_dealer_staff(auth.uid(), dealership_id) or (public.is_member(auth.uid(), dealership_id) and assigned_to = auth.uid())) with check (public.is_member(auth.uid(), dealership_id));

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  channel text not null default 'in_person' check (channel in ('in_person','phone','web_chat','email_logged','sms_logged')),
  status text not null default 'open' check (status in ('open','waiting','closed')),
  handler text not null default 'staff' check (handler in ('staff','dave')),
  assigned_to uuid,
  taken_over_by uuid,
  taken_over_at timestamptz,
  last_message_at timestamptz not null default now(),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.conversations(dealership_id, last_message_at desc);
grant select, insert, update on public.conversations to authenticated;
grant all on public.conversations to service_role;
alter table public.conversations enable row level security;
create policy conv_sel on public.conversations for select to authenticated using (exists (select 1 from public.customers c where c.id = customer_id));
create policy conv_ins on public.conversations for insert to authenticated with check (public.is_member(auth.uid(), dealership_id) and exists (select 1 from public.customers c where c.id = customer_id and c.dealership_id = conversations.dealership_id));
create policy conv_upd on public.conversations for update to authenticated using (exists (select 1 from public.customers c where c.id = customer_id)) with check (public.is_member(auth.uid(), dealership_id));

create table public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  kind text not null check (kind in ('customer','staff','dave','note','system')),
  body text not null check (length(body) between 1 and 4000),
  author_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.conversation_messages(conversation_id, created_at);
grant select, insert on public.conversation_messages to authenticated;
grant all on public.conversation_messages to service_role;
alter table public.conversation_messages enable row level security;
create policy msg_sel on public.conversation_messages for select to authenticated using (exists (select 1 from public.conversations v where v.id = conversation_id));
create policy msg_ins on public.conversation_messages for insert to authenticated with check (kind in ('customer','staff','note') and author_id = auth.uid() and exists (select 1 from public.conversations v where v.id = conversation_id and v.dealership_id = conversation_messages.dealership_id));

create or replace function public.conversation_touch() returns trigger language plpgsql security definer set search_path=public as $$
begin update public.conversations set last_message_at = new.created_at where id = new.conversation_id; return new; end $$;
create trigger conversation_touch after insert on public.conversation_messages for each row execute function public.conversation_touch();

create table public.dealer_deal_settings (
  dealership_id uuid primary key references public.dealerships(id) on delete cascade,
  tax_rate_pct numeric not null default 0 check (tax_rate_pct between 0 and 20),
  doc_fee numeric not null default 0 check (doc_fee >= 0),
  title_reg_fee numeric not null default 0 check (title_reg_fee >= 0),
  trade_reduces_tax boolean not null default true,
  jurisdiction_label text,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.dealer_deal_settings to authenticated;
grant all on public.dealer_deal_settings to service_role;
alter table public.dealer_deal_settings enable row level security;
create policy dds_sel on public.dealer_deal_settings for select to authenticated using (public.is_member(auth.uid(), dealership_id));
create policy dds_ins on public.dealer_deal_settings for insert to authenticated with check (public.is_dealer_manager(auth.uid(), dealership_id));
create policy dds_upd on public.dealer_deal_settings for update to authenticated using (public.is_dealer_manager(auth.uid(), dealership_id));

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  status text not null default 'working' check (status in ('working','pending_approval','approved','declined','sold','lost')),
  submitted_pencil_id uuid,
  approved_pencil_id uuid,
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.deals to authenticated;
grant all on public.deals to service_role;
alter table public.deals enable row level security;
create policy deal_sel on public.deals for select to authenticated using (exists (select 1 from public.customers c where c.id = customer_id));
create policy deal_ins on public.deals for insert to authenticated with check (public.is_member(auth.uid(), dealership_id) and created_by = auth.uid() and exists (select 1 from public.customers c where c.id = customer_id and c.dealership_id = deals.dealership_id));
create policy deal_upd on public.deals for update to authenticated using (exists (select 1 from public.customers c where c.id = customer_id)) with check (public.is_member(auth.uid(), dealership_id));

create table public.deal_trades (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  deal_id uuid not null references public.deals(id) on delete cascade,
  description text not null check (length(description) between 1 and 200),
  vin text check (length(vin) <= 17),
  mileage integer check (mileage >= 0),
  acv numeric check (acv >= 0),
  allowance numeric not null default 0 check (allowance >= 0),
  payoff numeric not null default 0 check (payoff >= 0),
  payoff_lender text,
  payoff_good_through date,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.deal_trades to authenticated;
grant all on public.deal_trades to service_role;
alter table public.deal_trades enable row level security;
create policy tr_all on public.deal_trades for all to authenticated using (exists (select 1 from public.deals d where d.id = deal_id)) with check (exists (select 1 from public.deals d where d.id = deal_id and d.dealership_id = deal_trades.dealership_id and d.status in ('working','declined')));

create table public.deal_pencils (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  deal_id uuid not null references public.deals(id) on delete cascade,
  label text not null check (length(label) between 1 and 60),
  inputs jsonb not null,
  results jsonb not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
grant select, insert on public.deal_pencils to authenticated;
grant all on public.deal_pencils to service_role;
alter table public.deal_pencils enable row level security;
create policy pen_sel on public.deal_pencils for select to authenticated using (exists (select 1 from public.deals d where d.id = deal_id));
create policy pen_ins on public.deal_pencils for insert to authenticated with check (created_by = auth.uid() and exists (select 1 from public.deals d where d.id = deal_id and d.dealership_id = deal_pencils.dealership_id and d.status in ('working','declined')));

create or replace function public.deal_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.dealership_id <> old.dealership_id or new.customer_id <> old.customer_id or new.created_by <> old.created_by then raise exception 'Deal ownership cannot change'; end if;
  if new.status is distinct from old.status or new.approved_pencil_id is distinct from old.approved_pencil_id then
    if new.status in ('approved','declined') or new.approved_pencil_id is distinct from old.approved_pencil_id then
      if not public.is_dealer_manager(auth.uid(), new.dealership_id) then raise exception 'Only a sales manager or owner can approve or decline a deal'; end if;
      if old.status <> 'pending_approval' then raise exception 'Deal must be submitted for approval first'; end if;
      new.decided_by := auth.uid(); new.decided_at := now();
      if new.status = 'approved' then new.approved_pencil_id := old.submitted_pencil_id; end if;
    elsif new.status = 'pending_approval' then
      if new.submitted_pencil_id is null or not exists (select 1 from public.deal_pencils p where p.id = new.submitted_pencil_id and p.deal_id = new.id) then raise exception 'Submit a saved pencil from this deal'; end if;
    elsif new.status = 'sold' and old.status <> 'approved' then raise exception 'Only an approved deal can be marked sold';
    end if;
    insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
      values (new.dealership_id, auth.uid(), 'deal.'||new.status, 'deal', new.id, jsonb_build_object('from', old.status, 'pencil', coalesce(new.approved_pencil_id, new.submitted_pencil_id), 'note', new.decision_note));
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger deal_guard before update on public.deals for each row execute function public.deal_guard();

create or replace function public.status_audit() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status is distinct from old.status or new.assigned_to is distinct from old.assigned_to
     or (tg_table_name = 'conversations' and new.handler is distinct from old.handler) then
    if new.dealership_id <> old.dealership_id then raise exception 'Dealership cannot change'; end if;
    insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
      values (new.dealership_id, auth.uid(), tg_table_name||'.updated', tg_table_name, new.id,
        jsonb_build_object('status', jsonb_build_array(old.status, new.status), 'assigned_to', jsonb_build_array(old.assigned_to, new.assigned_to)));
  end if;
  return new;
end $$;
create trigger customers_audit before update on public.customers for each row execute function public.status_audit();

create or replace function public.conversation_audit() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.dealership_id <> old.dealership_id or new.customer_id <> old.customer_id then raise exception 'Conversation ownership cannot change'; end if;
  if new.handler is distinct from old.handler then
    if new.handler = 'staff' then new.taken_over_by := auth.uid(); new.taken_over_at := now(); end if;
    insert into public.conversation_messages(dealership_id, conversation_id, kind, body, author_id)
      values (new.dealership_id, new.id, 'system', case when new.handler='staff' then 'Staff took over this conversation. Dave is paused.' else 'Conversation handed back to Dave.' end, auth.uid());
  end if;
  if new.status is distinct from old.status or new.assigned_to is distinct from old.assigned_to or new.handler is distinct from old.handler then
    insert into public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
      values (new.dealership_id, auth.uid(), 'conversation.updated', 'conversation', new.id,
        jsonb_build_object('status', jsonb_build_array(old.status, new.status), 'handler', jsonb_build_array(old.handler, new.handler), 'assigned_to', jsonb_build_array(old.assigned_to, new.assigned_to)));
  end if;
  return new;
end $$;
create trigger conversations_audit before update on public.conversations for each row execute function public.conversation_audit();

create table public.lenders (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  contact_name text, contact_email text, contact_phone text,
  lender_type text not null default 'bank' check (lender_type in ('bank','credit_union','captive','finance_company','buy_here_pay_here','other')),
  program_notes text check (length(program_notes) <= 2000),
  submission_channel text not null default 'none' check (submission_channel in ('none','routeone','dealertrack','direct','other')),
  integration_status text not null default 'not_configured' check (integration_status in ('not_configured','requested')),
  active boolean not null default true,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.lenders.integration_status is 'Never "live": credit submission is disabled until a compliant provider integration, consent and security review are approved.';
grant select, insert, update on public.lenders to authenticated;
grant all on public.lenders to service_role;
alter table public.lenders enable row level security;
create policy lend_sel on public.lenders for select to authenticated using (public.is_member(auth.uid(), dealership_id));
create policy lend_ins on public.lenders for insert to authenticated with check (public.is_dealer_manager(auth.uid(), dealership_id));
create policy lend_upd on public.lenders for update to authenticated using (public.is_dealer_manager(auth.uid(), dealership_id)) with check (public.is_dealer_manager(auth.uid(), dealership_id));
