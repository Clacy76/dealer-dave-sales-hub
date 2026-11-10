DROP POLICY IF EXISTS "signed-in users read area centroids" ON public.geo_cache;
REVOKE SELECT ON public.geo_cache FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.submit_card_lead(_token text, _first text, _last text, _email text, _phone text, _message text, _consent boolean)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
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
    -- Unverified visitor input never modifies an existing customer record; staff review the note instead.
    cid := c.id;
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
    values (b.dealership_id, conv, 'system', 'Contact request from ' || b.display_name || '''s digital card' || case when c.id is not null then ' matching an existing customer (unverified; consent and assignment NOT changed).' else ' (customer consented to be contacted).' end || coalesce(E'\nMessage: ' || nullif(btrim(_message),''), ''), null);
  insert into audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    values (b.dealership_id, null, 'card.lead', 'customer', cid, jsonb_build_object('card', b.id, 'duplicate', c.id is not null));
  return 'ok';
end $function$;