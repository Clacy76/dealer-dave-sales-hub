alter table public.profiles add column if not exists title text check (length(title) <= 80);
alter table public.profiles add column if not exists phone text check (length(phone) <= 40);
alter table public.profiles add column if not exists avatar_path text check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$');

alter table public.customers drop constraint customers_source_check;
alter table public.customers add constraint customers_source_check check (source in ('walk_in','phone','website','qr_scan','referral','dave','business_card','other'));
alter table public.customers add column if not exists card_id uuid;
alter table public.customers add column if not exists contact_consent_at timestamptz;

create table public.business_cards (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  token text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,16),
  display_name text not null check (length(display_name) between 1 and 80),
  title text check (length(title) <= 80),
  phone text check (length(phone) <= 40),
  email text check (length(email) <= 200),
  bio text check (length(bio) <= 400),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dealership_id, user_id)
);
grant select, insert, update on public.business_cards to authenticated;
grant all on public.business_cards to service_role;
alter table public.business_cards enable row level security;
create policy bc_sel on public.business_cards for select to authenticated using (user_id = auth.uid() or public.is_dealer_staff(auth.uid(), dealership_id));
create policy bc_ins on public.business_cards for insert to authenticated with check (user_id = auth.uid() and public.is_member(auth.uid(), dealership_id));
create policy bc_upd on public.business_cards for update to authenticated using (user_id = auth.uid() or public.is_dealer_manager(auth.uid(), dealership_id)) with check (public.is_member(user_id, dealership_id));
create or replace function public.business_card_guard() returns trigger language plpgsql set search_path=public as $$
begin
  if new.token <> old.token or new.user_id <> old.user_id or new.dealership_id <> old.dealership_id then raise exception 'Card identity cannot change'; end if;
  new.updated_at := now(); return new;
end $$;
create trigger business_card_guard before update on public.business_cards for each row execute function public.business_card_guard();

create table public.card_events (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.business_cards(id) on delete cascade,
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  kind text not null check (kind in ('view','lead','duplicate_lead')),
  customer_id uuid,
  created_at timestamptz not null default now()
);
create index on public.card_events(card_id, created_at);
grant select on public.card_events to authenticated;
grant all on public.card_events to service_role;
alter table public.card_events enable row level security;
create policy ce_sel on public.card_events for select to authenticated using (exists (select 1 from public.business_cards b where b.id = card_id and (b.user_id = auth.uid() or public.is_dealer_staff(auth.uid(), b.dealership_id))));

-- Public card read: only safe display fields; records a view (rate limited).
create or replace function public.public_card(_token text)
returns table(display_name text, title text, phone text, email text, bio text, dealership_name text, dealership_phone text, dealership_website text, avatar_path text)
language plpgsql security definer set search_path=public as $$
declare b public.business_cards;
begin
  if _token is null or _token !~ '^[a-z0-9]{8,32}$' then return; end if;
  select * into b from business_cards where token = _token and active;
  if b.id is null or not is_member(b.user_id, b.dealership_id) then return; end if;
  if (select count(*) from card_events where card_id = b.id and kind='view' and created_at > now() - interval '1 minute') < 30 then
    insert into card_events(card_id, dealership_id, kind) values (b.id, b.dealership_id, 'view');
  end if;
  return query select b.display_name, b.title, b.phone, b.email, b.bio, d.name, d.phone, d.website, p.avatar_path
    from dealerships d left join profiles p on p.id = b.user_id where d.id = b.dealership_id;
end $$;
grant execute on function public.public_card(text) to anon, authenticated;

-- Consent-required lead capture from a card. A scan alone never creates a lead.
create or replace function public.submit_card_lead(_token text, _first text, _last text, _email text, _phone text, _message text, _consent boolean)
returns text language plpgsql security definer set search_path=public as $$
declare b public.business_cards; c public.customers; em text := lower(nullif(btrim(_email),'')); ph text := nullif(regexp_replace(coalesce(_phone,''),'[^0-9]','','g'),''); conv uuid; cid uuid;
begin
  if _consent is not true then raise exception 'Consent is required'; end if;
  if _token is null or _token !~ '^[a-z0-9]{8,32}$' then raise exception 'Card not found'; end if;
  select * into b from business_cards where token = _token and active;
  if b.id is null or not is_member(b.user_id, b.dealership_id) then raise exception 'Card not found'; end if;
  if length(btrim(coalesce(_first,''))) not between 1 and 80 or length(coalesce(_last,'')) > 80 or length(coalesce(_message,'')) > 1000 then raise exception 'Check your name and message'; end if;
  if em is null and ph is null then raise exception 'Enter an email or phone number'; end if;
  if em is not null and (length(em) > 200 or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then raise exception 'Enter a valid email'; end if;
  if ph is not null and length(ph) not between 7 and 15 then raise exception 'Enter a valid phone number'; end if;
  if (select count(*) from card_events where card_id = b.id and kind in ('lead','duplicate_lead') and created_at > now() - interval '10 minutes') >= 5 then raise exception 'Too many requests. Try again shortly.'; end if;
  select * into c from customers where dealership_id = b.dealership_id
    and ((em is not null and lower(email) = em) or (ph is not null and regexp_replace(coalesce(phone,''),'[^0-9]','','g') = ph)) order by created_at limit 1;
  if c.id is not null then
    cid := c.id;
    update customers set contact_consent_at = now(), assigned_to = coalesce(assigned_to, b.user_id) where id = c.id;
    insert into card_events(card_id, dealership_id, kind, customer_id) values (b.id, b.dealership_id, 'duplicate_lead', c.id);
  else
    insert into customers(dealership_id, first_name, last_name, email, phone, source, assigned_to, created_by, card_id, contact_consent_at)
      values (b.dealership_id, btrim(_first), nullif(btrim(_last),''), em, nullif(btrim(_phone),''), 'business_card', b.user_id, b.user_id, b.id, now()) returning id into cid;
    insert into card_events(card_id, dealership_id, kind, customer_id) values (b.id, b.dealership_id, 'lead', cid);
  end if;
  select id into conv from conversations where customer_id = cid order by created_at limit 1;
  if conv is null then
    insert into conversations(dealership_id, customer_id, channel, created_by, assigned_to, handler) values (b.dealership_id, cid, 'web_chat', b.user_id, b.user_id, 'staff') returning id into conv;
  end if;
  insert into conversation_messages(dealership_id, conversation_id, kind, body, author_id)
    values (b.dealership_id, conv, 'system', 'Contact request from ' || b.display_name || '''s digital card (customer consented to be contacted).' || coalesce(E'\nMessage: ' || nullif(btrim(_message),''), ''), null);
  insert into audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    values (b.dealership_id, null, 'card.lead', 'customer', cid, jsonb_build_object('card', b.id, 'duplicate', c.id is not null));
  return 'ok';
end $$;
grant execute on function public.submit_card_lead(text,text,text,text,text,text,boolean) to anon, authenticated;

-- Dedupe check for manual lead entry; reveals only whether a match exists and if it's yours.
create or replace function public.find_customer_duplicate(_dealership_id uuid, _email text, _phone text)
returns table(customer_id uuid, mine boolean, visible boolean) language sql stable security definer set search_path=public as $$
  select c.id, c.assigned_to = auth.uid(), (c.assigned_to = auth.uid() or public.is_dealer_staff(auth.uid(), _dealership_id))
  from customers c where public.is_member(auth.uid(), _dealership_id) and c.dealership_id = _dealership_id
    and ((nullif(btrim(_email),'') is not null and lower(c.email) = lower(btrim(_email)))
      or (length(regexp_replace(coalesce(_phone,''),'[^0-9]','','g')) >= 7 and regexp_replace(coalesce(c.phone,''),'[^0-9]','','g') = regexp_replace(_phone,'[^0-9]','','g')))
  limit 1
$$;
grant execute on function public.find_customer_duplicate(uuid,text,text) to authenticated;

-- Staff photos: private bucket, each user writes only their own folder, images only.
create policy "staff photos read own or teammates" on storage.objects for select to authenticated
  using (bucket_id = 'staff-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.shares_dealership(auth.uid(), ((storage.foldername(name))[1])::uuid)));
create policy "staff photos insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'staff-photos' and (storage.foldername(name))[1] = auth.uid()::text and lower(storage.extension(name)) in ('jpg','jpeg','png','webp'));
create policy "staff photos update own" on storage.objects for update to authenticated
  using (bucket_id = 'staff-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "staff photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'staff-photos' and (storage.foldername(name))[1] = auth.uid()::text);