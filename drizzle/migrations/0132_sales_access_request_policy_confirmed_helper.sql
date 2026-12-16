-- The "own sales access request" read rule looked up auth.users directly. Row rules run with the caller's permissions and
-- signed-in users cannot read auth.users, so every read failed with "permission denied for table users".
-- Same rule, with the confirmed-email check moved into a definer helper that only ever answers for the caller.
CREATE FUNCTION public.diq_sales_self_email_confirmed() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.diq_sales_self_email_confirmed() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diq_sales_self_email_confirmed() TO authenticated, service_role;

ALTER POLICY "own sales access request" ON public.diq_sales_access_requests
  USING (user_id = (select auth.uid())
    OR (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) AND (select public.diq_sales_self_email_confirmed())));