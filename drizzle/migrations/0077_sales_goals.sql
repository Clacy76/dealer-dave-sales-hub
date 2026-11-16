create table public.sales_goals (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id),
  year int not null check (year between 2020 and 2100),
  month int not null check (month between 1 and 12),
  user_id uuid,
  units numeric(6,1) not null check (units >= 0 and units <= 10000),
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);
create unique index sales_goals_unique on public.sales_goals (dealership_id, year, month, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid));
grant select, insert, update, delete on public.sales_goals to authenticated;
grant all on public.sales_goals to service_role;
alter table public.sales_goals enable row level security;
create policy sg_read on public.sales_goals for select to authenticated using (public.is_member(auth.uid(), dealership_id));
create policy sg_ins on public.sales_goals for insert to authenticated with check (updated_by = auth.uid() and public.is_dealer_manager(auth.uid(), dealership_id));
create policy sg_upd on public.sales_goals for update to authenticated using (public.is_dealer_manager(auth.uid(), dealership_id)) with check (updated_by = auth.uid() and public.is_dealer_manager(auth.uid(), dealership_id));
create policy sg_del on public.sales_goals for delete to authenticated using (public.is_dealer_manager(auth.uid(), dealership_id));