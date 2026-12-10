-- ============================================================================
-- Dealership role capability groups (owner request, 2026-12-10)
--
--   owner-level   : Owner, General Manager, General Sales Manager
--   manager-level : owner-level + Sales Manager, Finance Manager
--   staff-level   : manager-level + Inventory / Printing
--   member        : every dealership role
--
-- Policies and functions that previously inlined ARRAY['owner'] or
-- ARRAY['owner','sales_manager'] now call public.dealership_role_group(), so
-- the three new titles inherit the access the owner described without
-- duplicating role lists in 30+ places.
-- ============================================================================

create or replace function public.dealership_role_group(_group text)
returns public.dealership_role[]
language sql
stable
set search_path = public
as $$
  select case _group
    when 'owner'   then array['owner','general_manager','general_sales_manager']::public.dealership_role[]
    when 'manager' then array['owner','general_manager','general_sales_manager','sales_manager','finance_manager']::public.dealership_role[]
    when 'staff'   then array['owner','general_manager','general_sales_manager','sales_manager','finance_manager','inventory_staff']::public.dealership_role[]
    when 'member'  then array['owner','general_manager','general_sales_manager','sales_manager','finance_manager','consultant','inventory_staff']::public.dealership_role[]
    else '{}'::public.dealership_role[]
  end;
$$;

grant execute on function public.dealership_role_group(text) to anon, authenticated, service_role;

create or replace function public.is_dealer_owner(_u uuid, _d uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_dealership_role(_u, _d, public.dealership_role_group('owner'))
$$;

grant execute on function public.is_dealer_owner(uuid, uuid) to anon, authenticated, service_role;

create or replace function public.is_dealer_manager(_u uuid, _d uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_dealership_role(_u, _d, public.dealership_role_group('manager'))
$$;

create or replace function public.is_dealer_staff(_u uuid, _d uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_dealership_role(_u, _d, public.dealership_role_group('staff'))
$$;

-- Team access changes: owner-level members manage owner-level access, and the
-- last-owner lockout protection now counts every owner-level member.
create or replace function public.update_team_member(_membership_id uuid, _role public.dealership_role, _active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
DECLARE m public.memberships; owners int; actor_owner boolean;
BEGIN
 IF auth.uid() IS NULL OR _role IS NULL OR _active IS NULL THEN RAISE EXCEPTION 'Signed-in store administrator and valid access values required'; END IF;
 SELECT * INTO m FROM public.memberships WHERE id=_membership_id FOR UPDATE;
 IF m.id IS NULL THEN RAISE EXCEPTION 'Team member not found'; END IF;
 IF NOT public.dealership_is_active(m.dealership_id) OR NOT public.is_dealer_manager(auth.uid(), m.dealership_id) THEN RAISE EXCEPTION 'Active dealership Owner or Admin access required'; END IF;
 actor_owner = public.is_dealer_owner(auth.uid(), m.dealership_id);
 IF m.user_id=auth.uid() THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
 IF NOT actor_owner AND (m.role = any(public.dealership_role_group('owner')) OR _role = any(public.dealership_role_group('owner')) OR EXISTS(SELECT 1 FROM public.memberships protected WHERE protected.dealership_id=m.dealership_id AND protected.user_id=m.user_id AND protected.role = any(public.dealership_role_group('owner')))) THEN RAISE EXCEPTION 'Only dealership owners can manage owner access'; END IF;
 IF m.role = any(public.dealership_role_group('owner')) AND m.active AND (NOT (_role = any(public.dealership_role_group('owner'))) OR NOT _active) THEN
  SELECT count(*) INTO owners FROM public.memberships WHERE dealership_id=m.dealership_id AND role = any(public.dealership_role_group('owner')) AND active;
  IF owners<=1 THEN RAISE EXCEPTION 'The dealership must keep at least one active owner'; END IF;
 END IF;
 UPDATE public.memberships SET role=_role,active=_active WHERE id=_membership_id;
 INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details) VALUES(m.dealership_id,auth.uid(),'membership.updated','membership',m.id,jsonb_build_object('from_role',m.role,'to_role',_role,'from_active',m.active,'to_active',_active));
END
$$;

-- Textual rewriter used by the two loops below, then dropped.
create or replace function public.map_role_arrays(_sql text)
returns text
language plpgsql
immutable
as $$
declare
  rec record;
  mapped text := coalesce(_sql, '');
begin
  for rec in
    select p.from_text, p.to_text
    from (values
      (1,  'ARRAY[''owner'',''sales_manager'',''inventory_staff'']::public.dealership_role[]', 'public.dealership_role_group(''staff'')'),
      (2,  'ARRAY[''owner'',''sales_manager'',''inventory_staff'']::dealership_role[]', 'public.dealership_role_group(''staff'')'),
      (3,  'ARRAY[''owner'',''sales_manager'']::public.dealership_role[]', 'public.dealership_role_group(''manager'')'),
      (4,  'ARRAY[''owner''::dealership_role, ''sales_manager''::dealership_role]', 'public.dealership_role_group(''manager'')'),
      (5,  'ARRAY[''owner'']::public.dealership_role[]', 'public.dealership_role_group(''owner'')'),
      (6,  'ARRAY[''owner'']::dealership_role[]', 'public.dealership_role_group(''owner'')'),
      (7,  'ARRAY[''owner''::dealership_role]', 'public.dealership_role_group(''owner'')'),
      (8,  'role IN (''owner'',''sales_manager'')', 'role = any(public.dealership_role_group(''manager''))'),
      (9,  'role IN(''owner'',''sales_manager'')', 'role = any(public.dealership_role_group(''manager''))'),
      (10, 'protected.role=''owner''', 'protected.role = any(public.dealership_role_group(''owner''))'),
      (11, 'm.role=''owner''', 'm.role = any(public.dealership_role_group(''owner''))'),
      (12, '_inv.role = ''owner''', '_inv.role = any(public.dealership_role_group(''owner''))'),
      (13, 'e.role = ''owner''', 'e.role = any(public.dealership_role_group(''owner''))'),
      (14, '_role = ''owner''', '_role = any(public.dealership_role_group(''owner''))'),
      (15, '_role=''''owner''''', '_role = any(public.dealership_role_group(''owner''))'),
      (16, '_role<>''owner''', 'not (_role = any(public.dealership_role_group(''owner'')))'),
      (17, '_role <> ''owner''', 'not (_role = any(public.dealership_role_group(''owner'')))')
    ) as p(n, from_text, to_text)
    order by p.n
  loop
    mapped := replace(mapped, rec.from_text, rec.to_text);
  end loop;
  return mapped;
end
$$;

do $$
declare
  rec record;
  body text;
begin
  for rec in
    select pg_get_functiondef(p.oid) as def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname not in ('map_role_arrays', 'dealership_role_group')
      and pg_get_functiondef(p.oid) like '%''owner''%'
  loop
    body := public.map_role_arrays(rec.def);
    if body is distinct from rec.def then
      execute body;
    end if;
  end loop;
end
$$;

do $$
declare
  rec record;
  q text;
  c text;
  stmt text;
begin
  for rec in
    select schemaname, tablename, policyname, cmd, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') like '%dealership_role%' or coalesce(with_check, '') like '%dealership_role%')
  loop
    q := public.map_role_arrays(coalesce(rec.qual, ''));
    c := public.map_role_arrays(coalesce(rec.with_check, ''));
    if q = coalesce(rec.qual, '') and c = coalesce(rec.with_check, '') then continue; end if;
    stmt := format('alter policy %I on %I.%I', rec.policyname, rec.schemaname, rec.tablename);
    if rec.cmd in ('SELECT', 'UPDATE', 'DELETE', 'ALL') and coalesce(rec.qual, '') <> '' then
      stmt := stmt || format(' using (%s)', q);
    end if;
    if rec.cmd in ('INSERT', 'UPDATE', 'ALL') and coalesce(rec.with_check, '') <> '' then
      stmt := stmt || format(' with check (%s)', c);
    end if;
    execute stmt;
  end loop;
end
$$;

drop function public.map_role_arrays(text);