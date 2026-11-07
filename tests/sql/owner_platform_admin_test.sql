-- Read-only owner handover checks. Both results must be true.
select count(*) = 1 and bool_and(public.has_role(u.id, 'platform_admin'::public.app_role)) as confirmed_owner_is_platform_admin
from auth.users u join public.user_roles r on r.user_id = u.id
where lower(u.email) = 'mrlacystoyotas@gmail.com'
  and u.email_confirmed_at is not null and r.role = 'platform_admin';

select not public.has_role('00000000-0000-0000-0000-000000000000'::uuid, 'platform_admin'::public.app_role) as unassigned_identity_is_not_admin;