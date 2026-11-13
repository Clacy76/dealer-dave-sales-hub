CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
    and (
      auth.uid() is null
      or _user_id = auth.uid()
      or exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'platform_admin')
    )
$function$;

CREATE OR REPLACE FUNCTION public.stip_portal_view(_token text)
 RETURNS TABLE(dealership_name text, customer_first_name text, expires_at timestamp with time zone, link_state text, items jsonb)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE l stip_links;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RETURN; END IF;
  SELECT * INTO l FROM stip_links WHERE token_hash = encode(digest(_token,'sha256'),'hex');
  IF l.id IS NULL THEN RETURN; END IF;
  IF l.revoked_at IS NOT NULL THEN
    RETURN QUERY SELECT NULL::text, NULL::text, NULL::timestamptz, 'revoked'::text, '[]'::jsonb;
    RETURN;
  END IF;
  UPDATE stip_links SET last_viewed_at=now() WHERE id=l.id;
  RETURN QUERY SELECT dl.name, c.first_name, l.expires_at,
    CASE WHEN l.expires_at < now() THEN 'expired' WHEN l.completed_at IS NOT NULL THEN 'complete' ELSE 'open' END,
    coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'kind',s.kind,'status',s.status,'reason',s.reject_reason) ORDER BY s.created_at) FROM deal_stips s WHERE s.deal_id=l.deal_id), '[]'::jsonb)
  FROM dealerships dl, customers c WHERE dl.id=l.dealership_id AND c.id=l.customer_id;
END $function$;

DROP POLICY IF EXISTS ap_sel ON public.appointments;
CREATE POLICY ap_sel ON public.appointments FOR SELECT TO authenticated
  USING (((assigned_to = auth.uid()) AND public.is_member(auth.uid(), dealership_id)) OR public.is_dealer_staff(auth.uid(), dealership_id));

CREATE OR REPLACE FUNCTION public.public_ai_admit(_dealership uuid, _kind text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare n integer; total integer;
  cap integer := case _kind when 'voice' then 20 else 300 end;
  global_cap integer := case _kind when 'voice' then 200 else 2000 end;
begin
  if _dealership is null or _kind not in ('text','voice') then return false; end if;
  select coalesce(sum(calls),0) into total from public_ai_usage where kind = _kind and bucket = date_trunc('hour', now());
  if total >= global_cap then return false; end if;
  insert into public_ai_usage(dealership_id, kind, bucket, calls) values (_dealership, _kind, date_trunc('hour', now()), 1)
    on conflict (dealership_id, kind, bucket) do update set calls = public_ai_usage.calls + 1
    returning calls into n;
  delete from public_ai_usage where bucket < now() - interval '2 days';
  return n <= cap;
end $function$;
REVOKE EXECUTE ON FUNCTION public.public_ai_admit(uuid, text) FROM PUBLIC, anon, authenticated;