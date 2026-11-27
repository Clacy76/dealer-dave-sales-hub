ALTER TABLE public.diq_sales_cards ADD COLUMN IF NOT EXISTS bio_es text CHECK (bio_es IS NULL OR length(bio_es) <= 400);
DROP FUNCTION public.diq_sales_public_card(text);
CREATE FUNCTION public.diq_sales_public_card(_token text)
 RETURNS TABLE(display_name text, title text, phone text, email text, bio text, avatar_path text, bio_es text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.display_name, c.title, c.phone, c.email, c.bio, c.avatar_path, c.bio_es
  FROM public.diq_sales_cards c
  WHERE _token ~ '^[a-z0-9]{8,32}$' AND c.token = _token AND c.active
    AND public.diq_sales_card_owner_live(c.linked_user_id, c.managed_by)
$$;
REVOKE ALL ON FUNCTION public.diq_sales_public_card(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diq_sales_public_card(text) TO anon, authenticated, service_role;