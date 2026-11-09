-- PROPOSAL ONLY. Shared backend: do not apply until isolated staging is confirmed.
-- Same RPC signature/return shape, zero customer reads for EVERY token state.
CREATE OR REPLACE FUNCTION public.stip_portal_view(_token text)
RETURNS TABLE (dealership_name text, customer_first_name text, expires_at timestamptz, link_state text, items jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS $$
  SELECT NULL::text, NULL::text, NULL::timestamptz, NULL::text, NULL::jsonb WHERE false;
$$;
REVOKE ALL ON FUNCTION public.stip_portal_view(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stip_portal_view(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.stip_portal_check(_token text, _stip uuid)
RETURNS TABLE (dealership_id uuid, deal_id uuid, link_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Document intake disabled' USING ERRCODE = '42501'; END;
$$;
CREATE OR REPLACE FUNCTION public.stip_portal_record(_token text, _stip uuid, _path text, _mime text, _size integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Document intake disabled' USING ERRCODE = '42501'; END;
$$;
CREATE OR REPLACE FUNCTION public.stip_create_link(_deal uuid, _channel text)
RETURNS TABLE (link_id uuid, token text, expires_at timestamptz, delivery_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Document intake disabled' USING ERRCODE = '42501'; END;
$$;
REVOKE ALL ON FUNCTION public.stip_portal_check(text,uuid), public.stip_portal_record(text,uuid,text,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stip_portal_check(text,uuid), public.stip_portal_record(text,uuid,text,text,integer) TO service_role;
REVOKE ALL ON FUNCTION public.stip_create_link(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stip_create_link(uuid,text) TO authenticated;