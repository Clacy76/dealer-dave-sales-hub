UPDATE public.profiles SET avatar_path = NULL WHERE avatar_path IS NOT NULL AND split_part(avatar_path,'/',1) <> id::text;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_avatar_path_owner CHECK (avatar_path IS NULL OR split_part(avatar_path,'/',1) = id::text);
CREATE OR REPLACE FUNCTION public.public_card(_token text)
 RETURNS TABLE(display_name text, title text, phone text, email text, bio text, dealership_name text, dealership_phone text, dealership_website text, avatar_path text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare b public.business_cards;
begin
  if _token is null or _token !~ '^[a-z0-9]{8,32}$' then return; end if;
  select * into b from business_cards where token = _token and active;
  if b.id is null or not is_member(b.user_id, b.dealership_id) then return; end if;
  if (select count(*) from card_events where card_id = b.id and kind='view' and created_at > now() - interval '1 minute') < 30 then
    insert into card_events(card_id, dealership_id, kind) values (b.id, b.dealership_id, 'view');
  end if;
  return query select b.display_name, b.title, b.phone, b.email, b.bio, d.name, d.phone, d.website,
    case when p.avatar_path is not null and split_part(p.avatar_path,'/',1) = b.user_id::text then p.avatar_path end
    from dealerships d left join profiles p on p.id = b.user_id where d.id = b.dealership_id;
end $function$;