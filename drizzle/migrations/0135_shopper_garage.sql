-- My Garage: a verified shopper's private list of saved vehicles with private notes.
-- Only the shopper reads their own rows; every write goes through the checked functions below. No staff or store policy exists.
CREATE TABLE public.shopper_garage_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  vehicle_token text NOT NULL,
  title text NOT NULL,
  stock_number text,
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  saved_at timestamptz NOT NULL DEFAULT now(),
  notes_updated_at timestamptz,
  UNIQUE (user_id, vehicle_token)
);
CREATE INDEX shopper_garage_vehicles_user_saved ON public.shopper_garage_vehicles (user_id, saved_at DESC);
CREATE INDEX shopper_garage_vehicles_dealership ON public.shopper_garage_vehicles (dealership_id);
CREATE INDEX shopper_garage_vehicles_vehicle ON public.shopper_garage_vehicles (vehicle_id);
ALTER TABLE public.shopper_garage_vehicles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shopper_garage_vehicles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.shopper_garage_vehicles TO authenticated;
GRANT ALL ON public.shopper_garage_vehicles TO service_role;
CREATE POLICY shopper_garage_own_read ON public.shopper_garage_vehicles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

-- The signed-in account, only when its email is confirmed and it is not an anonymous account.
CREATE FUNCTION public.garage_shopper() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = uid AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND coalesce(u.is_anonymous, false) = false) THEN
    RAISE EXCEPTION 'Verify your email first' USING ERRCODE = '42501';
  END IF;
  RETURN uid;
END $$;

-- Save one vehicle by its permanent public link token. The store comes from the vehicle itself. Saving twice keeps one card.
CREATE FUNCTION public.garage_save(_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.garage_shopper(); v record; existing uuid; new_id uuid;
BEGIN
  IF _token IS NULL OR _token !~ '^[a-z0-9]{8,32}$' THEN RAISE EXCEPTION 'This vehicle is no longer listed'; END IF;
  SELECT id INTO existing FROM public.shopper_garage_vehicles WHERE user_id = uid AND vehicle_token = _token;
  IF existing IS NOT NULL THEN RETURN jsonb_build_object('id', existing, 'created', false); END IF;
  SELECT x.id, x.dealership_id, x.stock_number, nullif(btrim(concat_ws(' ', x.year::text, x.make, x.model, x.trim_level)), '') AS title INTO v
    FROM public.vehicles x JOIN public.dealerships d ON d.id = x.dealership_id WHERE x.public_token = _token AND d.deleted_at IS NULL;
  IF v.id IS NULL THEN RAISE EXCEPTION 'This vehicle is no longer listed'; END IF;
  IF (SELECT count(*) FROM public.shopper_garage_vehicles WHERE user_id = uid) >= 50 THEN RAISE EXCEPTION 'Your garage is full. Remove a vehicle to save another'; END IF;
  INSERT INTO public.shopper_garage_vehicles(user_id, dealership_id, vehicle_id, vehicle_token, title, stock_number)
    VALUES (uid, v.dealership_id, v.id, _token, left(coalesce(v.title, 'Vehicle'), 200), left(v.stock_number, 60))
    ON CONFLICT (user_id, vehicle_token) DO NOTHING RETURNING id INTO new_id;
  IF new_id IS NULL THEN
    SELECT id INTO existing FROM public.shopper_garage_vehicles WHERE user_id = uid AND vehicle_token = _token;
    RETURN jsonb_build_object('id', existing, 'created', false);
  END IF;
  RETURN jsonb_build_object('id', new_id, 'created', true);
END $$;

CREATE FUNCTION public.garage_note(_id uuid, _note text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.garage_shopper(); n text := btrim(coalesce(_note, ''));
BEGIN
  IF char_length(n) > 2000 THEN RAISE EXCEPTION 'Notes can be up to 2,000 characters'; END IF;
  UPDATE public.shopper_garage_vehicles SET notes = n, notes_updated_at = now() WHERE id = _id AND user_id = uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'This vehicle is not in your garage' USING ERRCODE = '42501'; END IF;
  RETURN true;
END $$;

CREATE FUNCTION public.garage_remove(_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.garage_shopper();
BEGIN
  DELETE FROM public.shopper_garage_vehicles WHERE id = _id AND user_id = uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'This vehicle is not in your garage' USING ERRCODE = '42501'; END IF;
  RETURN true;
END $$;

-- The caller's own saved vehicles with today's listing state. With a link token, only the cars saved at that link's store.
CREATE FUNCTION public.garage_list(_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.garage_shopper(); store uuid;
BEGIN
  IF _token IS NOT NULL THEN
    IF _token !~ '^[a-z0-9]{8,32}$' THEN RETURN '[]'::jsonb; END IF;
    SELECT x.dealership_id INTO store FROM public.vehicles x WHERE x.public_token = _token;
    IF store IS NULL THEN RETURN '[]'::jsonb; END IF;
  END IF;
  RETURN coalesce((SELECT jsonb_agg(r.j ORDER BY r.saved_at DESC) FROM (
    SELECT g.saved_at, jsonb_build_object('id', g.id, 'token', g.vehicle_token, 'saved_at', g.saved_at, 'notes', g.notes, 'dealer', coalesce(d.name, ''),
      'title', CASE WHEN x.id IS NULL THEN g.title ELSE coalesce(nullif(btrim(concat_ws(' ', x.year::text, x.make, x.model, x.trim_level)), ''), g.title) END,
      'stock', CASE WHEN x.id IS NULL THEN g.stock_number ELSE coalesce(x.stock_number, g.stock_number) END,
      'state', CASE WHEN x.id IS NULL OR d.deleted_at IS NOT NULL THEN 'removed' WHEN x.status = 'sold' THEN 'sold'
                    WHEN x.status = 'available' AND x.missing_since IS NULL THEN 'available' ELSE 'unavailable' END) AS j
    FROM public.shopper_garage_vehicles g LEFT JOIN public.vehicles x ON x.id = g.vehicle_id LEFT JOIN public.dealerships d ON d.id = g.dealership_id
    WHERE g.user_id = uid AND (store IS NULL OR g.dealership_id = store) ORDER BY g.saved_at DESC LIMIT 50) r), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.garage_shopper(), public.garage_save(text), public.garage_note(uuid, text), public.garage_remove(uuid), public.garage_list(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.garage_save(text), public.garage_note(uuid, text), public.garage_remove(uuid), public.garage_list(text) TO authenticated, service_role;
