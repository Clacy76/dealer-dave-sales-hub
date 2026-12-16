ALTER TABLE public.dealerships ADD COLUMN league_sport text NOT NULL DEFAULT 'baseball';
ALTER TABLE public.dealerships ADD CONSTRAINT dealerships_league_sport_check CHECK (league_sport IN ('football','baseball'));
ALTER TABLE public.league_weeks ADD COLUMN sport text NOT NULL DEFAULT 'baseball';
ALTER TABLE public.league_weeks ADD CONSTRAINT league_weeks_sport_check CHECK (sport IN ('football','baseball'));

CREATE FUNCTION public.league_week_sport_default() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT d.league_sport INTO NEW.sport FROM public.dealerships d WHERE d.id = NEW.dealership_id;
  NEW.sport := coalesce(NEW.sport, 'baseball');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.league_week_sport_default() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER league_week_sport_default BEFORE INSERT ON public.league_weeks
FOR EACH ROW EXECUTE FUNCTION public.league_week_sport_default();

CREATE FUNCTION public.league_game_sport(_d uuid, _week date DEFAULT NULL) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE wk date; result text;
BEGIN
  IF NOT public.league_can_view(_d) THEN RAISE EXCEPTION 'Not authorized for this dealership' USING ERRCODE = '42501'; END IF;
  wk := coalesce(_week, public.league_week_start(_d));
  IF wk > public.league_week_start(_d) OR extract(isodow FROM wk) <> 1 THEN RAISE EXCEPTION 'Invalid league week' USING ERRCODE = '22023'; END IF;
  SELECT coalesce((SELECT w.sport FROM public.league_weeks w WHERE w.dealership_id = _d AND w.week_start = wk), d.league_sport)
    INTO result FROM public.dealerships d WHERE d.id = _d;
  RETURN coalesce(result, 'baseball');
END $$;

CREATE FUNCTION public.league_set_sport(_d uuid, _sport text, _week date DEFAULT NULL) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cur date := public.league_week_start(_d); wk date; state text;
BEGIN
  IF NOT public.league_can_manage(_d) THEN RAISE EXCEPTION 'Only a manager can change the game' USING ERRCODE = '42501'; END IF;
  IF _sport NOT IN ('football','baseball') THEN RAISE EXCEPTION 'Invalid game sport' USING ERRCODE = '22023'; END IF;
  wk := coalesce(_week, cur);
  IF wk > cur OR extract(isodow FROM wk) <> 1 THEN RAISE EXCEPTION 'Invalid league week' USING ERRCODE = '22023'; END IF;
  IF wk = cur THEN PERFORM public.league_ensure_week(_d, wk); END IF;
  SELECT w.status INTO state FROM public.league_weeks w WHERE w.dealership_id = _d AND w.week_start = wk FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No league game is available for this week' USING ERRCODE = 'P0002'; END IF;
  IF state <> 'open' THEN RAISE EXCEPTION 'A finalized game cannot be changed' USING ERRCODE = '22023'; END IF;
  UPDATE public.league_weeks SET sport = _sport WHERE dealership_id = _d AND week_start = wk;
  UPDATE public.dealerships SET league_sport = _sport WHERE id = _d;
  RETURN _sport;
END $$;

REVOKE ALL ON FUNCTION public.league_game_sport(uuid, date), public.league_set_sport(uuid, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.league_game_sport(uuid, date), public.league_set_sport(uuid, text, date) TO authenticated, service_role;