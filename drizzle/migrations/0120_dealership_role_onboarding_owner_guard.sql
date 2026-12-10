-- Two onboarding guards still compared the protected row's role to the single
-- 'owner' value; they must recognise every owner-level title.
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
      and pg_get_functiondef(p.oid) like '%protected.role = ''owner''%'
  loop
    body := replace(
      rec.def,
      'protected.role = ''owner''',
      'protected.role = any(public.dealership_role_group(''owner''))'
    );
    execute body;
  end loop;
end
$$;