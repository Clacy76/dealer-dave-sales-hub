-- Role checks are internal helpers; anonymous callers cannot probe identities.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_dealership_role(uuid, uuid, public.dealership_role[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_edit_inventory(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_dealership_role(uuid, uuid, public.dealership_role[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_edit_inventory(uuid, uuid) TO authenticated, service_role;

-- Teammate visibility requires BOTH memberships to be active.
CREATE OR REPLACE FUNCTION public.shares_dealership(_a uuid, _b uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.memberships m1 join public.memberships m2
    on m1.dealership_id = m2.dealership_id
    where m1.user_id = _a and m2.user_id = _b and m1.active and m2.active)
$function$;

-- Former members lose assigned/created task and chat access.
DROP POLICY IF EXISTS st_sel ON public.sales_tasks;
CREATE POLICY st_sel ON public.sales_tasks FOR SELECT TO authenticated
  USING (is_dealer_staff(auth.uid(), dealership_id)
    OR ((assigned_to = auth.uid() OR created_by = auth.uid()) AND is_member(auth.uid(), dealership_id)));
DROP POLICY IF EXISTS st_upd ON public.sales_tasks;
CREATE POLICY st_upd ON public.sales_tasks FOR UPDATE TO authenticated
  USING (is_dealer_staff(auth.uid(), dealership_id)
    OR (assigned_to = auth.uid() AND is_member(auth.uid(), dealership_id)));

DROP POLICY IF EXISTS dave_qr_chat_staff ON public.dave_qr_chats;
CREATE POLICY dave_qr_chat_staff ON public.dave_qr_chats FOR SELECT TO authenticated
  USING (is_dealer_manager(auth.uid(), dealership_id)
    OR (is_member(auth.uid(), dealership_id) AND EXISTS (SELECT 1 FROM public.customers c
        WHERE c.id = dave_qr_chats.customer_id AND c.assigned_to = auth.uid() AND c.dealership_id = dave_qr_chats.dealership_id)));

-- Canceled gift invitations reveal nothing.
CREATE OR REPLACE FUNCTION public.hs36_invitation_view(_token text)
 RETURNS TABLE(dealership_name text, salesperson_name text, customer_first_name text, vehicle_title text, gift_months integer, status text, expires_at timestamp with time zone, share_vehicle boolean, share_documents boolean, share_photos boolean, share_with_dealer boolean, sharing_revoked_at timestamp with time zone, hs36_sync_status text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE inv public.hs36_invitations;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RETURN; END IF;
  SELECT * INTO inv FROM public.hs36_invitations WHERE token_hash = encode(digest(_token, 'sha256'), 'hex');
  IF NOT FOUND THEN RETURN; END IF;
  IF inv.status IN ('cancelled', 'canceled') THEN RETURN; END IF;
  IF inv.status = 'invited' AND inv.expires_at < now() THEN
    UPDATE public.hs36_invitations SET status = 'expired', updated_at = now() WHERE id = inv.id RETURNING * INTO inv;
    PERFORM public.hs36_audit(inv, 'expired', NULL);
  END IF;
  RETURN QUERY SELECT dl.name, coalesce(bc.display_name, pr.full_name, 'Your salesperson'), cu.first_name,
    nullif(trim(concat_ws(' ', v.year::text, v.make, v.model, v.trim_level)), ''), inv.gift_months, inv.status, inv.expires_at,
    inv.share_vehicle, inv.share_documents, inv.share_photos, inv.share_with_dealer, inv.sharing_revoked_at, inv.hs36_sync_status
  FROM public.dealerships dl JOIN public.customers cu ON cu.id = inv.customer_id
  LEFT JOIN public.vehicles v ON v.id = inv.vehicle_id
  LEFT JOIN public.business_cards bc ON bc.user_id = inv.invited_by AND bc.dealership_id = inv.dealership_id
  LEFT JOIN public.profiles pr ON pr.id = inv.invited_by
  WHERE dl.id = inv.dealership_id;
END $function$;

-- Unverified card leads matching an existing customer never write into that customer's conversation.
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
    -- Record only a staff-visible duplicate event; no message is appended to the existing customer's conversation.
    insert into card_events(card_id, dealership_id, kind, customer_id) values (b.id, b.dealership_id, 'duplicate_lead', c.id);
    insert into audit_events(dealership_id, actor_id, action, entity, entity_id, details)
      values (b.dealership_id, null, 'card.lead', 'customer', c.id, jsonb_build_object('card', b.id, 'duplicate', true));
    return 'ok';
  end if;
  insert into customers(dealership_id, first_name, last_name, email, phone, source, assigned_to, created_by, card_id, contact_consent_at)
    values (b.dealership_id, btrim(_first), nullif(btrim(_last),''), em, nullif(btrim(_phone),''), 'business_card', b.user_id, b.user_id, b.id, now()) returning id into cid;
  insert into card_events(card_id, dealership_id, kind, customer_id) values (b.id, b.dealership_id, 'lead', cid);
  insert into conversations(dealership_id, customer_id, channel, created_by, assigned_to, handler) values (b.dealership_id, cid, 'web_chat', b.user_id, b.user_id, 'staff') returning id into conv;
  insert into conversation_messages(dealership_id, conversation_id, kind, body, author_id)
    values (b.dealership_id, conv, 'system', 'Contact request from ' || b.display_name || '''s digital card (customer consented to be contacted).' || coalesce(E'\nMessage: ' || nullif(btrim(_message),''), ''), null);
  insert into audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    values (b.dealership_id, null, 'card.lead', 'customer', cid, jsonb_build_object('card', b.id, 'duplicate', false));
  return 'ok';
end $function$;

-- Per-dealership hourly budget for public (anonymous) paid AI calls.
CREATE TABLE public.public_ai_usage (
  dealership_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('text','voice')),
  bucket timestamptz NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  PRIMARY KEY (dealership_id, kind, bucket)
);
GRANT ALL ON public.public_ai_usage TO service_role;
ALTER TABLE public.public_ai_usage ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.public_ai_admit(_dealership uuid, _kind text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare n integer; cap integer := case _kind when 'voice' then 20 else 300 end;
begin
  if _dealership is null or _kind not in ('text','voice') then return false; end if;
  insert into public_ai_usage(dealership_id, kind, bucket, calls) values (_dealership, _kind, date_trunc('hour', now()), 1)
    on conflict (dealership_id, kind, bucket) do update set calls = public_ai_usage.calls + 1
    returning calls into n;
  delete from public_ai_usage where bucket < now() - interval '2 days';
  return n <= cap;
end $function$;
REVOKE EXECUTE ON FUNCTION public.public_ai_admit(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_ai_admit(uuid, text) TO service_role;