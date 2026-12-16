-- Dealer IQ Baseball Sales League: dealership-scoped weekly matchups, durable finalization and audited manager entries.
CREATE TABLE public.league_weeks (
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  roster uuid[] NOT NULL,
  round_index integer NOT NULL CHECK (round_index >= 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','final')),
  finalized_by uuid,
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dealership_id, week_start)
);
CREATE TABLE public.league_matchups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL,
  week_start date NOT NULL,
  home_user uuid NOT NULL,
  away_user uuid, -- null = bye week (Saturday Challenge)
  home_points integer,
  away_points integer,
  bye_target numeric(8,2),
  bye_beaten boolean,
  FOREIGN KEY (dealership_id, week_start) REFERENCES public.league_weeks(dealership_id, week_start) ON DELETE CASCADE,
  UNIQUE (dealership_id, week_start, home_user),
  CHECK (away_user IS NULL OR away_user <> home_user)
);
CREATE UNIQUE INDEX league_matchups_away_idx ON public.league_matchups (dealership_id, week_start, away_user) WHERE away_user IS NOT NULL;
CREATE INDEX league_matchups_home_idx ON public.league_matchups (dealership_id, home_user);
CREATE TABLE public.league_scores (
  dealership_id uuid NOT NULL,
  week_start date NOT NULL,
  user_id uuid NOT NULL,
  points integer NOT NULL,
  stats jsonb NOT NULL,
  PRIMARY KEY (dealership_id, week_start, user_id),
  FOREIGN KEY (dealership_id, week_start) REFERENCES public.league_weeks(dealership_id, week_start) ON DELETE CASCADE
);
CREATE INDEX league_scores_user_idx ON public.league_scores (dealership_id, user_id, week_start);
CREATE TABLE public.league_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('call','csi')),
  local_day date NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 10),
  source_ref text NOT NULL CHECK (char_length(btrim(source_ref)) BETWEEN 2 AND 120),
  note text CHECK (note IS NULL OR char_length(note) <= 300),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  void_reason text CHECK (void_reason IS NULL OR char_length(void_reason) <= 300),
  CHECK (kind <> 'csi' OR quantity = 1)
);
CREATE UNIQUE INDEX league_entries_ref_idx ON public.league_entries (dealership_id, user_id, kind, lower(btrim(source_ref))) WHERE voided_at IS NULL;
CREATE INDEX league_entries_day_idx ON public.league_entries (dealership_id, local_day);
CREATE INDEX league_entries_user_idx ON public.league_entries (user_id);

REVOKE ALL ON public.league_weeks, public.league_matchups, public.league_scores, public.league_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.league_weeks, public.league_matchups, public.league_scores, public.league_entries TO authenticated;
GRANT ALL ON public.league_weeks, public.league_matchups, public.league_scores, public.league_entries TO service_role;
ALTER TABLE public.league_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_matchups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_entries ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.league_can_view(_d uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_member(auth.uid(), _d)
    OR (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'platform_admin')
        AND coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
        AND EXISTS (SELECT 1 FROM public.dealerships WHERE id = _d AND deleted_at IS NULL)))
$$;
CREATE FUNCTION public.league_can_manage(_d uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_dealer_manager(auth.uid(), _d)
    OR (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'platform_admin')
        AND coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
        AND EXISTS (SELECT 1 FROM public.dealerships WHERE id = _d AND deleted_at IS NULL)))
$$;

CREATE POLICY league_weeks_read ON public.league_weeks FOR SELECT TO authenticated USING ((SELECT public.league_can_view(dealership_id)));
CREATE POLICY league_matchups_read ON public.league_matchups FOR SELECT TO authenticated
  USING (public.league_can_manage(dealership_id) OR (public.league_can_view(dealership_id) AND (SELECT auth.uid()) IN (home_user, away_user)));
CREATE POLICY league_scores_read ON public.league_scores FOR SELECT TO authenticated
  USING (public.league_can_manage(dealership_id) OR (public.league_can_view(dealership_id) AND user_id = (SELECT auth.uid())));
CREATE POLICY league_entries_read ON public.league_entries FOR SELECT TO authenticated
  USING (public.league_can_manage(dealership_id) OR (public.league_can_view(dealership_id) AND user_id = (SELECT auth.uid())));

-- Monday of the dealership's local week.
CREATE FUNCTION public.league_week_start(_d uuid, _at timestamptz DEFAULT now()) RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT date_trunc('week', _at AT TIME ZONE coalesce(nullif(d.timezone,''),'America/Chicago'))::date FROM public.dealerships d WHERE d.id = _d
$$;

-- Deterministic circle-method round robin. An odd roster gets one bye per round: roster[(round mod n) + 1].
CREATE FUNCTION public.league_pairings(_roster uuid[], _round integer) RETURNS TABLE(home_user uuid, away_user uuid)
LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE n int := coalesce(array_length(_roster, 1), 0); m int; arr uuid[]; p uuid[]; i int;
BEGIN
  IF n < 2 OR _round < 0 THEN RETURN; END IF;
  arr := _roster;
  IF n % 2 = 1 THEN arr := arr || NULL::uuid; END IF;
  m := array_length(arr, 1);
  p := array_fill(NULL::uuid, ARRAY[m - 1]);
  FOR i IN 0..m - 2 LOOP p[i + 1] := arr[((i + _round) % (m - 1)) + 1]; END LOOP;
  home_user := p[1]; away_user := arr[m]; RETURN NEXT;
  FOR i IN 2..m / 2 LOOP home_user := p[i]; away_user := p[m + 1 - i]; RETURN NEXT; END LOOP;
END $$;

-- Schedules a week once. A stable roster continues the rotation; a changed roster restarts it with the
-- people who have waited longest for a bye first, so nobody repeats a bye early.
CREATE FUNCTION public.league_ensure_week(_d uuid, _week date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid[]; prev public.league_weeks; rnd int; c int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.league_weeks WHERE dealership_id = _d AND week_start = _week) THEN RETURN; END IF;
  SELECT array_agg(s.user_id ORDER BY s.first_at, s.user_id) INTO r FROM (
    SELECT m.user_id, min(m.created_at) first_at FROM public.memberships m
    WHERE m.dealership_id = _d AND m.active AND m.removed_at IS NULL AND m.role = 'consultant' GROUP BY m.user_id) s;
  IF coalesce(array_length(r, 1), 0) < 2 THEN RETURN; END IF;
  SELECT * INTO prev FROM public.league_weeks WHERE dealership_id = _d AND week_start < _week ORDER BY week_start DESC LIMIT 1;
  IF FOUND AND prev.roster @> r AND r @> prev.roster THEN
    r := prev.roster; rnd := prev.round_index + 1;
  ELSE
    rnd := 0;
    SELECT array_agg(t.u ORDER BY b.lb NULLS FIRST, t.ord) INTO r FROM unnest(r) WITH ORDINALITY t(u, ord)
      LEFT JOIN LATERAL (SELECT max(k.week_start) lb FROM public.league_matchups k WHERE k.dealership_id = _d AND k.home_user = t.u AND k.away_user IS NULL) b ON true;
  END IF;
  INSERT INTO public.league_weeks(dealership_id, week_start, roster, round_index) VALUES (_d, _week, r, rnd) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS c = ROW_COUNT;
  IF c = 0 THEN RETURN; END IF;
  INSERT INTO public.league_matchups(dealership_id, week_start, home_user, away_user)
    SELECT _d, _week, p.home_user, p.away_user FROM public.league_pairings(r, rnd) p;
END $$;

-- Live line score for one week, from existing authoritative records plus manager entries.
CREATE FUNCTION public.league_week_stats(_d uuid, _week date)
RETURNS TABLE(user_id uuid, ab int, onb int, hr int, fouls int, outs int, lob int, calls int, csi int, dave int, scans int, today_pts int, pts int, max_day_hr int, sat_appts int, weekend_appts int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH b AS (
    SELECT z, (_week::timestamp AT TIME ZONE z) s, ((_week + 7)::timestamp AT TIME ZONE z) e, (now() AT TIME ZONE z)::date today
    FROM (SELECT coalesce(nullif(timezone,''),'America/Chicago') z FROM public.dealerships WHERE id = _d) t),
  r AS (SELECT unnest(roster) uid FROM public.league_weeks WHERE dealership_id = _d AND week_start = _week),
  ap AS (
    SELECT a.assigned_to u, coalesce(a.customer_id, a.id) c, a.status, (a.starts_at AT TIME ZONE b.z)::date d
    FROM public.appointments a, b
    WHERE a.dealership_id = _d AND a.starts_at >= b.s AND a.starts_at < b.e AND a.status <> 'cancelled' AND a.kind <> 'phone'
      AND a.assigned_to IN (SELECT uid FROM r)),
  ab AS (SELECT u, c, min(d) d FROM ap GROUP BY u, c),
  arrived AS (SELECT u, c, min(d) d FROM ap WHERE status = 'completed' GROUP BY u, c),
  foul AS (SELECT a.u, count(DISTINCT a.c)::int n FROM ap a WHERE a.status = 'no_show'
    AND NOT EXISTS (SELECT 1 FROM arrived x WHERE x.u = a.u AND x.c = a.c) GROUP BY a.u),
  sold AS (SELECT c.assigned_to u, c.id c, (c.updated_at AT TIME ZONE b.z)::date d FROM public.customers c, b
    WHERE c.dealership_id = _d AND c.status = 'sold' AND c.deleted_at IS NULL AND c.updated_at >= b.s AND c.updated_at < b.e
      AND c.assigned_to IN (SELECT uid FROM r)),
  lost AS (SELECT c.assigned_to u, count(*)::int n FROM public.customers c, b
    WHERE c.dealership_id = _d AND c.status = 'lost' AND c.deleted_at IS NULL AND c.updated_at >= b.s AND c.updated_at < b.e
      AND c.assigned_to IN (SELECT uid FROM r) GROUP BY c.assigned_to),
  lob AS (SELECT x.u, count(*)::int n FROM arrived x JOIN public.customers c ON c.id = x.c
    WHERE c.status NOT IN ('sold','lost') AND c.deleted_at IS NULL GROUP BY x.u),
  dave AS (SELECT v.handoff_claimed_by u, v.customer_id c, min((v.handoff_ack_at AT TIME ZONE b.z)::date) d FROM public.conversations v, b
    WHERE v.dealership_id = _d AND v.handoff_status = 'acknowledged' AND v.channel = 'web_chat' AND v.customer_id IS NOT NULL
      AND v.handoff_ack_at >= b.s AND v.handoff_ack_at < b.e AND v.handoff_claimed_by IN (SELECT uid FROM r) GROUP BY 1, 2),
  scan AS (SELECT k.user_id u, s.shopper_user_id c, min((s.created_at AT TIME ZONE b.z)::date) d
    FROM public.business_card_shoppers s JOIN public.business_cards k ON k.id = s.card_id, b
    WHERE s.dealership_id = _d AND s.created_at >= b.s AND s.created_at < b.e AND k.user_id IN (SELECT uid FROM r) GROUP BY 1, 2),
  ent AS (SELECT e.user_id u, e.kind, e.local_day d, sum(e.quantity)::int q FROM public.league_entries e
    WHERE e.dealership_id = _d AND e.voided_at IS NULL AND e.local_day >= _week AND e.local_day < _week + 7 GROUP BY 1, 2, 3),
  ev AS (
    SELECT u, d, 3 p FROM ab UNION ALL
    SELECT u, d, 7 FROM arrived UNION ALL
    SELECT u, d, 25 FROM sold UNION ALL
    SELECT u, d, 5 FROM dave UNION ALL
    SELECT u, d, 2 FROM scan UNION ALL
    SELECT u, d, least(q, 10) FROM ent WHERE kind = 'call' UNION ALL
    SELECT u, d, 5 * q FROM ent WHERE kind = 'csi'),
  sched AS (SELECT a.assigned_to u, (a.starts_at AT TIME ZONE b.z)::date d FROM public.appointments a, b
    WHERE a.dealership_id = _d AND a.status = 'scheduled' AND a.kind <> 'phone' AND a.starts_at >= b.s AND a.starts_at < b.e
      AND a.assigned_to IN (SELECT uid FROM r))
  SELECT r.uid,
    (SELECT count(*) FROM ab WHERE u = r.uid)::int,
    (SELECT count(*) FROM arrived WHERE u = r.uid)::int,
    (SELECT count(*) FROM sold WHERE u = r.uid)::int,
    coalesce((SELECT n FROM foul WHERE u = r.uid), 0),
    coalesce((SELECT n FROM lost WHERE u = r.uid), 0),
    coalesce((SELECT n FROM lob WHERE u = r.uid), 0),
    coalesce((SELECT sum(least(q, 10)) FROM ent WHERE u = r.uid AND kind = 'call'), 0)::int,
    coalesce((SELECT sum(q) FROM ent WHERE u = r.uid AND kind = 'csi'), 0)::int,
    (SELECT count(*) FROM dave WHERE u = r.uid)::int,
    (SELECT count(*) FROM scan WHERE u = r.uid)::int,
    coalesce((SELECT sum(p) FROM ev WHERE u = r.uid AND d = b.today), 0)::int,
    coalesce((SELECT sum(p) FROM ev WHERE u = r.uid), 0)::int,
    coalesce((SELECT max(x.n) FROM (SELECT count(*) n FROM sold WHERE u = r.uid GROUP BY d) x), 0)::int,
    (SELECT count(*) FROM sched WHERE u = r.uid AND d = _week + 5)::int,
    (SELECT count(*) FROM sched WHERE u = r.uid AND d >= _week + 5)::int
  FROM r, b
$$;

-- Everything the game page and the dashboard card need, already filtered for the caller.
CREATE FUNCTION public.league_board(_d uuid, _week date DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); cur date; wk date; mgr boolean; w public.league_weeks; today date; eligible int;
  visible uuid[]; scores jsonb; matchups jsonb; names jsonb; standings jsonb; entries jsonb; weeks jsonb;
BEGIN
  IF NOT public.league_can_view(_d) THEN RAISE EXCEPTION 'Not authorized for this dealership' USING ERRCODE = '42501'; END IF;
  cur := public.league_week_start(_d);
  wk := coalesce(_week, cur);
  IF wk > cur OR extract(isodow FROM wk) <> 1 THEN RAISE EXCEPTION 'Invalid league week' USING ERRCODE = '22023'; END IF;
  IF wk = cur THEN PERFORM public.league_ensure_week(_d, wk); END IF;
  mgr := public.league_can_manage(_d);
  SELECT (now() AT TIME ZONE coalesce(nullif(timezone,''),'America/Chicago'))::date INTO today FROM public.dealerships WHERE id = _d;
  SELECT count(DISTINCT m.user_id) INTO eligible FROM public.memberships m WHERE m.dealership_id = _d AND m.active AND m.removed_at IS NULL AND m.role = 'consultant';
  SELECT * INTO w FROM public.league_weeks WHERE dealership_id = _d AND week_start = wk;

  SELECT coalesce(jsonb_agg(jsonb_build_object('week_start', k.week_start, 'status', k.status) ORDER BY k.week_start DESC), '[]'::jsonb) INTO weeks
    FROM (SELECT week_start, status FROM public.league_weeks WHERE dealership_id = _d ORDER BY week_start DESC LIMIT 26) k;

  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', s.u, 'w', s.w, 'l', s.l, 't', s.t, 'challenges', s.ch) ORDER BY s.u), '[]'::jsonb) INTO standings FROM (
    SELECT x.u, sum(x.w)::int w, sum(x.l)::int l, sum(x.t)::int t, sum(x.ch)::int ch FROM (
      SELECT m.home_user u, (m.home_points > m.away_points)::int w, (m.home_points < m.away_points)::int l, (m.home_points = m.away_points)::int t, 0 ch
        FROM public.league_matchups m JOIN public.league_weeks k USING (dealership_id, week_start)
        WHERE m.dealership_id = _d AND k.status = 'final' AND m.away_user IS NOT NULL
      UNION ALL
      SELECT m.away_user, (m.away_points > m.home_points)::int, (m.away_points < m.home_points)::int, (m.home_points = m.away_points)::int, 0
        FROM public.league_matchups m JOIN public.league_weeks k USING (dealership_id, week_start)
        WHERE m.dealership_id = _d AND k.status = 'final' AND m.away_user IS NOT NULL
      UNION ALL
      SELECT m.home_user, 0, 0, 0, coalesce(m.bye_beaten, false)::int
        FROM public.league_matchups m JOIN public.league_weeks k USING (dealership_id, week_start)
        WHERE m.dealership_id = _d AND k.status = 'final' AND m.away_user IS NULL
      UNION ALL
      SELECT unnest(w.roster), 0, 0, 0, 0
    ) x WHERE x.u IS NOT NULL GROUP BY x.u) s;

  SELECT coalesce(jsonb_object_agg(p.id, coalesce(nullif(btrim(p.full_name), ''), 'Team member')), '{}'::jsonb) INTO names
    FROM public.profiles p WHERE p.id IN (SELECT (e->>'user_id')::uuid FROM jsonb_array_elements(standings) e);

  IF w.dealership_id IS NULL THEN
    RETURN jsonb_build_object('week_start', wk, 'current_week', cur, 'today', today, 'status', 'none', 'is_manager', mgr, 'me', me,
      'eligible', eligible, 'can_finalize', false, 'matchups', '[]'::jsonb, 'scores', '[]'::jsonb, 'entries', '[]'::jsonb,
      'standings', standings, 'names', names, 'weeks', weeks);
  END IF;

  IF mgr THEN visible := w.roster;
  ELSE SELECT array_remove(ARRAY[m.home_user, m.away_user], NULL) INTO visible FROM public.league_matchups m
    WHERE m.dealership_id = _d AND m.week_start = wk AND me IN (m.home_user, m.away_user);
    visible := coalesce(visible, '{}'::uuid[]);
  END IF;

  IF w.status = 'final' THEN
    SELECT coalesce(jsonb_agg(s.stats || jsonb_build_object('user_id', s.user_id)), '[]'::jsonb) INTO scores
      FROM public.league_scores s WHERE s.dealership_id = _d AND s.week_start = wk AND s.user_id = ANY(visible);
  ELSE
    SELECT coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) INTO scores FROM public.league_week_stats(_d, wk) s WHERE s.user_id = ANY(visible);
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'home_user', m.home_user, 'away_user', m.away_user,
      'home_points', m.home_points, 'away_points', m.away_points, 'bye_beaten', m.bye_beaten,
      'bye_target', CASE WHEN m.away_user IS NOT NULL THEN NULL WHEN w.status = 'final' THEN m.bye_target ELSE (
        SELECT round(avg(s.points), 2) FROM public.league_scores s WHERE s.dealership_id = _d AND s.user_id = m.home_user AND s.week_start < wk) END)
      ORDER BY (m.away_user IS NULL), m.id), '[]'::jsonb) INTO matchups
    FROM public.league_matchups m WHERE m.dealership_id = _d AND m.week_start = wk AND (mgr OR me IN (m.home_user, m.away_user));

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'user_id', e.user_id, 'kind', e.kind, 'local_day', e.local_day, 'quantity', e.quantity,
      'source_ref', e.source_ref, 'note', e.note, 'created_at', e.created_at, 'voided_at', e.voided_at, 'void_reason', e.void_reason) ORDER BY e.created_at DESC), '[]'::jsonb) INTO entries
    FROM public.league_entries e WHERE e.dealership_id = _d AND e.local_day >= wk AND e.local_day < wk + 7 AND (mgr OR e.user_id = me);

  RETURN jsonb_build_object('week_start', wk, 'current_week', cur, 'today', today, 'status', w.status, 'is_manager', mgr, 'me', me,
    'eligible', eligible, 'finalized_at', w.finalized_at, 'can_finalize', mgr AND w.status = 'open' AND today >= wk + 6,
    'matchups', matchups, 'scores', scores, 'entries', entries, 'standings', standings, 'names', names, 'weeks', weeks);
END $$;

-- Durable, idempotent weekly finalization. The row lock makes concurrent manager requests wait; the second sees 'final'.
CREATE FUNCTION public.league_finalize_week(_d uuid, _week date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w public.league_weeks; today date;
BEGIN
  IF NOT public.league_can_manage(_d) THEN RAISE EXCEPTION 'Only a manager can finalize the week' USING ERRCODE = '42501'; END IF;
  SELECT * INTO w FROM public.league_weeks WHERE dealership_id = _d AND week_start = _week FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No league week to finalize' USING ERRCODE = 'P0002'; END IF;
  IF w.status = 'final' THEN RETURN jsonb_build_object('status', 'final', 'already_final', true, 'finalized_at', w.finalized_at); END IF;
  SELECT (now() AT TIME ZONE coalesce(nullif(timezone,''),'America/Chicago'))::date INTO today FROM public.dealerships WHERE id = _d;
  IF today < _week + 6 THEN RAISE EXCEPTION 'The week can be finalized on Sunday or later' USING ERRCODE = '22023'; END IF;

  INSERT INTO public.league_scores(dealership_id, week_start, user_id, points, stats)
    SELECT _d, _week, s.user_id, s.pts, to_jsonb(s) - 'user_id' - 'today_pts' || jsonb_build_object('today_pts', 0)
    FROM public.league_week_stats(_d, _week) s ON CONFLICT DO NOTHING;
  UPDATE public.league_matchups m SET
    home_points = (SELECT s.points FROM public.league_scores s WHERE s.dealership_id = _d AND s.week_start = _week AND s.user_id = m.home_user),
    away_points = (SELECT s.points FROM public.league_scores s WHERE s.dealership_id = _d AND s.week_start = _week AND s.user_id = m.away_user),
    bye_target = CASE WHEN m.away_user IS NULL THEN (SELECT round(avg(s.points), 2) FROM public.league_scores s
      WHERE s.dealership_id = _d AND s.user_id = m.home_user AND s.week_start < _week) END
    WHERE m.dealership_id = _d AND m.week_start = _week;
  UPDATE public.league_matchups m SET bye_beaten = (m.home_points > m.bye_target)
    WHERE m.dealership_id = _d AND m.week_start = _week AND m.away_user IS NULL AND m.bye_target IS NOT NULL;
  UPDATE public.league_weeks SET status = 'final', finalized_by = auth.uid(), finalized_at = now() WHERE dealership_id = _d AND week_start = _week;
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, details)
    VALUES (_d, auth.uid(), 'league.week_finalized', 'league_week', jsonb_build_object('week_start', _week));
  RETURN jsonb_build_object('status', 'final', 'already_final', false, 'finalized_at', now());
END $$;

-- Manager-only entry for activity with no connected verified source (connected calls, qualifying CSI).
CREATE FUNCTION public.league_record_entry(_d uuid, _user uuid, _kind text, _day date, _quantity integer, _source_ref text, _note text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w public.league_weeks; today date; wk date := date_trunc('week', _day)::date; new_id uuid;
BEGIN
  IF NOT public.league_can_manage(_d) THEN RAISE EXCEPTION 'Only a manager can record league activity' USING ERRCODE = '42501'; END IF;
  IF _kind NOT IN ('call','csi') THEN RAISE EXCEPTION 'Unsupported entry type' USING ERRCODE = '22023'; END IF;
  IF _quantity IS NULL OR _quantity < 1 OR _quantity > 10 OR (_kind = 'csi' AND _quantity <> 1) THEN RAISE EXCEPTION 'Quantity is out of range' USING ERRCODE = '22023'; END IF;
  IF char_length(btrim(coalesce(_source_ref, ''))) < 2 THEN RAISE EXCEPTION 'A source or reference is required' USING ERRCODE = '22023'; END IF;
  SELECT (now() AT TIME ZONE coalesce(nullif(timezone,''),'America/Chicago'))::date INTO today FROM public.dealerships WHERE id = _d;
  IF _day IS NULL OR _day > today THEN RAISE EXCEPTION 'The activity date cannot be in the future' USING ERRCODE = '22023'; END IF;
  SELECT * INTO w FROM public.league_weeks WHERE dealership_id = _d AND week_start = wk FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'There is no league week for that date' USING ERRCODE = 'P0002'; END IF;
  IF w.status = 'final' THEN RAISE EXCEPTION 'That week is final and can no longer be changed' USING ERRCODE = '22023'; END IF;
  IF NOT (_user = ANY(w.roster)) THEN RAISE EXCEPTION 'That person is not on this week''s league roster' USING ERRCODE = '22023'; END IF;
  BEGIN
    INSERT INTO public.league_entries(dealership_id, user_id, kind, local_day, quantity, source_ref, note, created_by)
      VALUES (_d, _user, _kind, _day, _quantity, btrim(_source_ref), nullif(btrim(coalesce(_note, '')), ''), auth.uid()) RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'That source or reference is already recorded for this rep' USING ERRCODE = '23505';
  END;
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (_d, auth.uid(), 'league.entry_recorded', 'league_entry', new_id, jsonb_build_object('user_id', _user, 'kind', _kind, 'local_day', _day, 'quantity', _quantity, 'source_ref', btrim(_source_ref)));
  RETURN new_id;
END $$;

CREATE FUNCTION public.league_void_entry(_id uuid, _reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e public.league_entries; w public.league_weeks;
BEGIN
  SELECT * INTO e FROM public.league_entries WHERE id = _id;
  IF NOT FOUND OR NOT public.league_can_manage(e.dealership_id) THEN RAISE EXCEPTION 'Only a manager can correct league activity' USING ERRCODE = '42501'; END IF;
  IF char_length(btrim(coalesce(_reason, ''))) < 2 THEN RAISE EXCEPTION 'A reason is required' USING ERRCODE = '22023'; END IF;
  SELECT * INTO w FROM public.league_weeks WHERE dealership_id = e.dealership_id AND week_start = date_trunc('week', e.local_day)::date FOR SHARE;
  IF FOUND AND w.status = 'final' THEN RAISE EXCEPTION 'That week is final and can no longer be changed' USING ERRCODE = '22023'; END IF;
  UPDATE public.league_entries SET voided_at = now(), voided_by = auth.uid(), void_reason = left(btrim(_reason), 300) WHERE id = _id AND voided_at IS NULL;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (e.dealership_id, auth.uid(), 'league.entry_voided', 'league_entry', _id, jsonb_build_object('reason', left(btrim(_reason), 300)));
END $$;

REVOKE ALL ON FUNCTION public.league_can_view(uuid), public.league_can_manage(uuid), public.league_week_start(uuid, timestamptz),
  public.league_pairings(uuid[], integer), public.league_ensure_week(uuid, date), public.league_week_stats(uuid, date),
  public.league_board(uuid, date), public.league_finalize_week(uuid, date),
  public.league_record_entry(uuid, uuid, text, date, integer, text, text), public.league_void_entry(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.league_can_view(uuid), public.league_can_manage(uuid), public.league_pairings(uuid[], integer),
  public.league_board(uuid, date), public.league_finalize_week(uuid, date),
  public.league_record_entry(uuid, uuid, text, date, integer, text, text), public.league_void_entry(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.league_can_view(uuid), public.league_can_manage(uuid), public.league_week_start(uuid, timestamptz),
  public.league_pairings(uuid[], integer), public.league_ensure_week(uuid, date), public.league_week_stats(uuid, date),
  public.league_board(uuid, date), public.league_finalize_week(uuid, date),
  public.league_record_entry(uuid, uuid, text, date, integer, text, text), public.league_void_entry(uuid, text) TO service_role;