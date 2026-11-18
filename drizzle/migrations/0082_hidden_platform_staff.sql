create or replace function public.platform_staff_in_dealership(_dealership_id uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select distinct m.user_id from public.memberships m
  join public.user_roles r on r.user_id = m.user_id and r.role = 'platform_admin'
  where m.dealership_id = _dealership_id
    and public.is_member(auth.uid(), _dealership_id)
$$;
revoke all on function public.platform_staff_in_dealership(uuid) from public, anon;
grant execute on function public.platform_staff_in_dealership(uuid) to authenticated;