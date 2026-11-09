ALTER FUNCTION public.stip_create_link(uuid,text) SET search_path = public, extensions;
ALTER FUNCTION public.stip_portal_view(text) SET search_path = public, extensions;
ALTER FUNCTION public.stip_portal_check(text,uuid) SET search_path = public, extensions;
ALTER FUNCTION public.stip_portal_record(text,uuid,text,text,integer) SET search_path = public, extensions;