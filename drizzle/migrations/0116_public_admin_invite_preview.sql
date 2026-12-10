CREATE OR REPLACE FUNCTION public.platform_admin_invite_preview(_token text)
RETURNS TABLE(email text, expired boolean, accepted boolean, revoked boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT i.email, i.expires_at < now(), i.accepted_at IS NOT NULL, i.revoked_at IS NOT NULL
  FROM public.platform_admin_invites i
  WHERE _token ~ '^[0-9a-f]{64}$'
    AND i.token_hash = encode(extensions.digest(_token, 'sha256'), 'hex')
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.platform_admin_invite_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.platform_admin_invite_preview(text) TO anon, authenticated;