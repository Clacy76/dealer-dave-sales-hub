ALTER TABLE public.dealerships
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid,
  ADD COLUMN IF NOT EXISTS deletion_reason text;

CREATE OR REPLACE FUNCTION public.dealership_is_active(_dealership_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.dealerships WHERE id=_dealership_id AND deleted_at IS NULL)
$$;
GRANT EXECUTE ON FUNCTION public.dealership_is_active(uuid) TO anon, authenticated, service_role;

-- Lifecycle columns change only through the platform RPCs below.
CREATE OR REPLACE FUNCTION public.dealership_lifecycle_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF (NEW.deleted_at IS DISTINCT FROM OLD.deleted_at OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by OR NEW.deletion_reason IS DISTINCT FROM OLD.deletion_reason)
     AND coalesce(current_setting('app.dealership_lifecycle', true),'') <> 'on' THEN
    RAISE EXCEPTION 'Dealership deletion state changes only through platform administration' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS dealership_lifecycle_guard ON public.dealerships;
CREATE TRIGGER dealership_lifecycle_guard BEFORE UPDATE ON public.dealerships FOR EACH ROW EXECUTE FUNCTION public.dealership_lifecycle_guard();

-- Central membership helpers: deleted dealerships grant no staff access (memberships are preserved for restore).
CREATE OR REPLACE FUNCTION public.is_member(_user_id uuid, _dealership_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select exists (select 1 from public.memberships m join public.dealerships d on d.id = m.dealership_id
    where m.user_id = _user_id and m.dealership_id = _dealership_id and m.active and d.deleted_at is null)
$$;
CREATE OR REPLACE FUNCTION public.has_dealership_role(_user_id uuid, _dealership_id uuid, _roles dealership_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select exists (select 1 from public.memberships m join public.dealerships d on d.id = m.dealership_id
    where m.user_id = _user_id and m.dealership_id = _dealership_id and m.active and m.role = any(_roles) and d.deleted_at is null)
$$;

-- Public entry points: wrap existing implementations with an active-dealership check.
ALTER FUNCTION public.resolve_vehicle_qr(text,text,text) RENAME TO resolve_vehicle_qr_core;
REVOKE EXECUTE ON FUNCTION public.resolve_vehicle_qr_core(text,text,text) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.resolve_vehicle_qr(_token text, _source text DEFAULT NULL::text, _ref text DEFAULT NULL::text)
RETURNS TABLE(target_url text, vehicle_title text, dealership_name text, available boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.vehicles ve JOIN public.dealerships de ON de.id=ve.dealership_id WHERE ve.public_token=_token AND de.deleted_at IS NOT NULL) THEN RETURN; END IF;
  RETURN QUERY SELECT * FROM public.resolve_vehicle_qr_core(_token,_source,_ref);
END $$;
GRANT EXECUTE ON FUNCTION public.resolve_vehicle_qr(text,text,text) TO anon, authenticated, service_role;

ALTER FUNCTION public.resolve_general_qr(text) RENAME TO resolve_general_qr_core;
REVOKE EXECUTE ON FUNCTION public.resolve_general_qr_core(text) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.resolve_general_qr(_token text)
RETURNS TABLE(target_url text, sign_name text, dealer_name text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.signage_signs s JOIN public.dealerships de ON de.id=s.dealership_id WHERE s.token=_token AND de.deleted_at IS NOT NULL) THEN RETURN; END IF;
  RETURN QUERY SELECT * FROM public.resolve_general_qr_core(_token);
END $$;
GRANT EXECUTE ON FUNCTION public.resolve_general_qr(text) TO anon, authenticated, service_role;

ALTER FUNCTION public.dave_qr_context(text) RENAME TO dave_qr_context_core;
REVOKE EXECUTE ON FUNCTION public.dave_qr_context_core(text) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.dave_qr_context(_sign_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.signage_signs s JOIN public.dealerships de ON de.id=s.dealership_id WHERE s.token=_sign_token AND de.deleted_at IS NOT NULL) THEN RETURN NULL; END IF;
  RETURN public.dave_qr_context_core(_sign_token);
END $$;
GRANT EXECUTE ON FUNCTION public.dave_qr_context(text) TO anon, authenticated, service_role;

ALTER FUNCTION public.vehicle_chat_start(text,text) RENAME TO vehicle_chat_start_core;
REVOKE EXECUTE ON FUNCTION public.vehicle_chat_start_core(text,text) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.vehicle_chat_start(_token text, _lang text DEFAULT 'en'::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.vehicles ve JOIN public.dealerships de ON de.id=ve.dealership_id WHERE ve.public_token=_token AND de.deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This vehicle is no longer available';
  END IF;
  RETURN public.vehicle_chat_start_core(_token,_lang);
END $$;
GRANT EXECUTE ON FUNCTION public.vehicle_chat_start(text,text) TO anon, authenticated, service_role;

-- Directory with identifying counts (platform admins only; read).
CREATE OR REPLACE FUNCTION public.platform_dealership_directory()
RETURNS TABLE(id uuid, name text, dealer_type text, timezone text, created_at timestamptz, onboarding_completed boolean,
  deleted_at timestamptz, deletion_reason text, vehicles bigint, customers bigint, users bigint, feeds bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'platform_admin') THEN
    RAISE EXCEPTION 'Platform administrator role required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT d.id, d.name, d.dealer_type, d.timezone, d.created_at, d.onboarding_completed, d.deleted_at, d.deletion_reason,
    (SELECT count(*) FROM public.vehicles v WHERE v.dealership_id=d.id),
    (SELECT count(*) FROM public.customers c WHERE c.dealership_id=d.id),
    (SELECT count(DISTINCT m.user_id) FROM public.memberships m WHERE m.dealership_id=d.id AND m.active),
    (SELECT count(*) FROM public.feed_sources f WHERE f.dealership_id=d.id)
  FROM public.dealerships d ORDER BY d.created_at DESC;
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_dealership_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_dealership_directory() TO authenticated;

CREATE OR REPLACE FUNCTION public.platform_dealership_delete(_dealership_id uuid, _confirm text, _reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); d public.dealerships;
BEGIN
  SELECT * INTO d FROM public.dealerships WHERE id=_dealership_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Dealership not found'; END IF;
  IF d.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Dealership is already deleted'; END IF;
  IF _confirm IS DISTINCT FROM left(d.id::text,8) THEN RAISE EXCEPTION 'Type the dealership short ID to confirm'; END IF;
  PERFORM set_config('app.dealership_lifecycle','on',true);
  UPDATE public.dealerships SET deleted_at=now(), deleted_by=_actor, deletion_reason=left(nullif(trim(coalesce(_reason,'')),''),300) WHERE id=d.id;
  PERFORM set_config('app.dealership_lifecycle','',true);
  INSERT INTO public.platform_admin_audit(actor_id,action,detail) VALUES (_actor,'dealership_delete',jsonb_build_object('dealership_id',d.id,'name',d.name,'reason',_reason));
  RETURN jsonb_build_object('status','deleted','id',d.id);
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_dealership_delete(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_dealership_delete(uuid,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.platform_dealership_restore(_dealership_id uuid, _confirm text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _actor uuid := public.platform_require_admin(); d public.dealerships;
BEGIN
  SELECT * INTO d FROM public.dealerships WHERE id=_dealership_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Dealership not found'; END IF;
  IF d.deleted_at IS NULL THEN RAISE EXCEPTION 'Dealership is not deleted'; END IF;
  IF _confirm IS DISTINCT FROM 'RESTORE' THEN RAISE EXCEPTION 'Type RESTORE to confirm'; END IF;
  PERFORM set_config('app.dealership_lifecycle','on',true);
  UPDATE public.dealerships SET deleted_at=NULL, deleted_by=NULL, deletion_reason=NULL WHERE id=d.id;
  PERFORM set_config('app.dealership_lifecycle','',true);
  INSERT INTO public.platform_admin_audit(actor_id,action,detail) VALUES (_actor,'dealership_restore',jsonb_build_object('dealership_id',d.id,'name',d.name));
  RETURN jsonb_build_object('status','restored','id',d.id);
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_dealership_restore(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_dealership_restore(uuid,text) TO authenticated;