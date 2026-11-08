create table public.assistant_threads (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  agent text not null check (agent in ('sales','bdc','desk')),
  context_type text not null default 'general' check (context_type in ('general','lead','conversation','vehicle','appointment','deal')),
  context_id uuid,
  title text not null default 'New chat' check (length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.assistant_threads(user_id, dealership_id, updated_at desc);
grant select, insert, update on public.assistant_threads to authenticated;
grant all on public.assistant_threads to service_role;
alter table public.assistant_threads enable row level security;
create policy at_sel on public.assistant_threads for select to authenticated using (user_id = auth.uid() and public.is_member(auth.uid(), dealership_id));
create policy at_ins on public.assistant_threads for insert to authenticated with check (user_id = auth.uid() and public.is_member(auth.uid(), dealership_id)
  and (agent <> 'desk' or public.is_dealer_staff(auth.uid(), dealership_id)));
create policy at_upd on public.assistant_threads for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(auth.uid(), dealership_id));

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.assistant_threads(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  body text not null check (length(body) between 1 and 6000),
  proposals jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.assistant_messages(thread_id, created_at);
grant select, insert, update on public.assistant_messages to authenticated;
grant all on public.assistant_messages to service_role;
alter table public.assistant_messages enable row level security;
create policy am_sel on public.assistant_messages for select to authenticated using (exists (select 1 from public.assistant_threads t where t.id = thread_id and t.user_id = auth.uid()));
create policy am_ins on public.assistant_messages for insert to authenticated with check (exists (select 1 from public.assistant_threads t where t.id = thread_id and t.user_id = auth.uid()));
create policy am_upd on public.assistant_messages for update to authenticated using (exists (select 1 from public.assistant_threads t where t.id = thread_id and t.user_id = auth.uid())) with check (exists (select 1 from public.assistant_threads t where t.id = thread_id and t.user_id = auth.uid()));