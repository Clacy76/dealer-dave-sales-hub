-- Sales League: each person's own helmet look, and a names-only weekly schedule for every league viewer.
CREATE TABLE public.league_helmets (
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  shell text NOT NULL CHECK (shell ~ '^[a-z]{2,16}$'),
  grill text NOT NULL CHECK (grill ~ '^[a-z]{2,16}$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dealership_id, user_id)
);
REVOKE ALL ON public.league_helmets FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.league_helmets TO authenticated;
GRANT ALL ON public.league_helmets TO service_role;
ALTER TABLE public.league_helmets ENABLE ROW LEVEL SECURITY;
CREATE POLICY league_helmets_read ON public.league_helmets FOR SELECT TO authenticated USING (public.league_can_view(dealership_id));

-- A person sets only their own helmet, at a dealership whose league they may open. Presentation only: no score is read or written.
CREATE FUNCTION public.league_set_helmet(_d uuid, _shell text, _grill text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.league_can_view(_d) THEN RAISE EXCEPTION 'Not authorized for this dealership' USING ERRCODE = '42501'; END IF;
  IF _shell IS NULL OR _grill IS NULL OR _shell !~ '^[a-z]{2,16}$' OR _grill !~ '^[a-z]{2,16}$' THEN RAISE EXCEPTION 'Unsupported helmet choice' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.league_helmets(dealership_id, user_id, shell, grill) VALUES (_d, auth.uid(), _shell, _grill)
    ON CONFLICT (dealership_id, user_id) DO UPDATE SET shell = excluded.shell, grill = excluded.grill, updated_at = now();
END $$;

-- Who plays whom in a week, for anyone who may view the dealership's league. Names only: no points, stats or game ids.
CREATE FUNCTION public.league_schedule(_d uuid, _week date DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cur date; wk date; res jsonb;
BEGIN
  IF NOT public.league_can_view(_d) THEN RAISE EXCEPTION 'Not authorized for this dealership' USING ERRCODE = '42501'; END IF;
  cur := public.league_week_start(_d);
  wk := coalesce(_week, cur);
  IF wk > cur OR extract(isodow FROM wk) <> 1 THEN RAISE EXCEPTION 'Invalid league week' USING ERRCODE = '22023'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('home', x.home_user, 'away', x.away_user,
      'home_name', (SELECT coalesce(nullif(btrim(p.full_name), ''), 'Team member') FROM public.profiles p WHERE p.id = x.home_user),
      'away_name', (SELECT coalesce(nullif(btrim(p.full_name), ''), 'Team member') FROM public.profiles p WHERE p.id = x.away_user))
      ORDER BY (x.away_user IS NULL), x.id), '[]'::jsonb) INTO res
    FROM public.league_matchups x WHERE x.dealership_id = _d AND x.week_start = wk;
  RETURN res;
END $$;

REVOKE ALL ON FUNCTION public.league_set_helmet(uuid, text, text), public.league_schedule(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.league_set_helmet(uuid, text, text), public.league_schedule(uuid, date) TO authenticated, service_role;