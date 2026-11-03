alter table public.invitations alter column token set default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

create or replace function public.create_dealership(_name text, _timezone text, _phone text, _email text, _website text,
  _location_name text, _address text, _city text, _state text, _postal text, _dealer_type text default 'independent')
returns uuid language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _id uuid; _slug text; _loc uuid;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  if char_length(coalesce(_name,'')) < 2 then raise exception 'Dealership name is required'; end if;
  _slug := trim(both '-' from regexp_replace(lower(_name), '[^a-z0-9]+', '-', 'g')) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,6);
  insert into public.dealerships (name, slug, timezone, phone, email, website, dealer_type, created_by)
  values (_name, _slug, coalesce(nullif(_timezone,''),'America/Chicago'), _phone, _email, _website, coalesce(_dealer_type,'independent'), _uid)
  returning id into _id;
  insert into public.locations (dealership_id, name, address, city, state, postal_code, phone, timezone)
  values (_id, coalesce(nullif(_location_name,''), 'Main Store'), _address, _city, _state, _postal, _phone, coalesce(nullif(_timezone,''),'America/Chicago'))
  returning id into _loc;
  insert into public.memberships (dealership_id, user_id, role, location_id) values (_id, _uid, 'owner', _loc);
  insert into public.audit_events (dealership_id, actor_id, action, entity, entity_id) values (_id, _uid, 'dealership.created', 'dealership', _id);
  return _id;
end $$;