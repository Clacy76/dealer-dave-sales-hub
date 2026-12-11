CREATE OR REPLACE FUNCTION public.auth_user_id_for_unconfirmed_email(_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM auth.users
  WHERE lower(email) = lower(trim(_email)) AND email_confirmed_at IS NULL
  LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.auth_user_id_for_unconfirmed_email(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_user_id_for_unconfirmed_email(text) TO service_role;