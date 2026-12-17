-- Security fixes, Dec 17 2026. Additive; existing rows are not rewritten.

-- 0. Capture the live two-step requirement for platform administration in migration history (no behaviour change).
CREATE OR REPLACE FUNCTION public.platform_require_admin()
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'platform_admin') THEN
  RAISE EXCEPTION 'Platform administrator role required' USING ERRCODE='42501';
 END IF;
 IF coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' THEN
  RAISE EXCEPTION 'Two-step verification required for platform administration' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END $function$;

-- 1. League: a manager who plays cannot score for themselves or remove another player's activity.
CREATE OR REPLACE FUNCTION public.league_record_entry(_d uuid, _user uuid, _kind text, _day date, _quantity integer, _source_ref text, _note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE w public.league_weeks; today date; wk date := date_trunc('week', _day)::date; new_id uuid;
BEGIN
  IF NOT public.league_can_manage(_d) THEN RAISE EXCEPTION 'Only a manager can record league activity' USING ERRCODE = '42501'; END IF;
  IF _user = auth.uid() THEN RAISE EXCEPTION 'You cannot record league activity for yourself. Ask another manager to enter it.' USING ERRCODE = '42501'; END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.league_void_entry(_id uuid, _reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE e public.league_entries; w public.league_weeks;
BEGIN
  SELECT * INTO e FROM public.league_entries WHERE id = _id;
  IF NOT FOUND OR NOT public.league_can_manage(e.dealership_id) THEN RAISE EXCEPTION 'Only a manager can correct league activity' USING ERRCODE = '42501'; END IF;
  IF char_length(btrim(coalesce(_reason, ''))) < 2 THEN RAISE EXCEPTION 'A reason is required' USING ERRCODE = '22023'; END IF;
  SELECT * INTO w FROM public.league_weeks WHERE dealership_id = e.dealership_id AND week_start = date_trunc('week', e.local_day)::date FOR SHARE;
  IF FOUND AND w.status = 'final' THEN RAISE EXCEPTION 'That week is final and can no longer be changed' USING ERRCODE = '22023'; END IF;
  IF e.user_id IS DISTINCT FROM auth.uid() AND EXISTS (SELECT 1 FROM public.league_weeks lw WHERE lw.dealership_id = e.dealership_id AND lw.week_start = date_trunc('week', e.local_day)::date AND auth.uid() = ANY(lw.roster)) THEN
    RAISE EXCEPTION 'You are playing in this week''s league, so you cannot remove another player''s activity. Ask another manager.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.league_entries SET voided_at = now(), voided_by = auth.uid(), void_reason = left(btrim(_reason), 300) WHERE id = _id AND voided_at IS NULL;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO public.audit_events(dealership_id, actor_id, action, entity, entity_id, details)
    VALUES (e.dealership_id, auth.uid(), 'league.entry_voided', 'league_entry', _id, jsonb_build_object('reason', left(btrim(_reason), 300)));
END $function$;


-- 2. League: a chat a staff member started themselves never earns D.A.V.E. handoff points; channel is fixed once created.
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS staff_started boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.conversations.staff_started IS 'Trigger-written: true when a signed-in staff member created the conversation directly rather than a shopper flow.';
CREATE OR REPLACE FUNCTION public.conversation_origin_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  -- SECURITY INVOKER on purpose: current_user is the API role only for direct writes, not inside server-owned functions.
  IF current_user IN ('authenticated','anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.staff_started := true;
    ELSE
      NEW.channel := OLD.channel;
      NEW.staff_started := OLD.staff_started;
    END IF;
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS conversations_origin_guard ON public.conversations;
CREATE TRIGGER conversations_origin_guard BEFORE INSERT OR UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.conversation_origin_guard();

CREATE OR REPLACE FUNCTION public.league_week_stats(_d uuid, _week date)
 RETURNS TABLE(user_id uuid, ab integer, onb integer, hr integer, fouls integer, outs integer, lob integer, calls integer, csi integer, dave integer, scans integer, today_pts integer, pts integer, max_day_hr integer, sat_appts integer, weekend_appts integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    WHERE v.dealership_id = _d AND v.handoff_status = 'acknowledged' AND v.channel = 'web_chat' AND v.customer_id IS NOT NULL AND NOT v.staff_started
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
$function$;

-- 3. Card sign-up: match an existing customer only by the shopper's verified email, never by a typed phone number.
CREATE OR REPLACE FUNCTION public.business_card_shopper_start(_token text, _name text, _phone text, _consent boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := public.dave_qr_verified_user();
  b public.business_cards;
  s public.business_card_shoppers;
  c public.customers;
  verified_email text;
  contact_phone text := nullif(btrim(_phone),'');
  clean_name text := btrim(coalesce(_name,''));
  cid uuid;
  conv uuid;
  duplicate boolean := false;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting' USING ERRCODE='42501'; END IF;
  IF _consent IS NOT true THEN RAISE EXCEPTION 'Consent is required'; END IF;
  IF _token IS NULL OR _token !~ '^[a-z0-9]{8,32}$' THEN RAISE EXCEPTION 'Card not found'; END IF;
  IF length(clean_name) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Enter your name'; END IF;
  IF contact_phone IS NULL OR contact_phone !~ '^\+[1-9][0-9]{9,14}$' OR substring(contact_phone FROM 2) ~ '^([0-9])\1+$' THEN
    RAISE EXCEPTION 'Valid contact phone required (not SMS verified)';
  END IF;
  SELECT * INTO b FROM public.business_cards WHERE token=_token AND active;
  IF b.id IS NULL OR NOT public.is_member(b.user_id,b.dealership_id) THEN RAISE EXCEPTION 'Card not found'; END IF;
  SELECT u.email INTO verified_email FROM auth.users u WHERE u.id=uid;
  IF verified_email IS NULL THEN RAISE EXCEPTION 'Verify your email before chatting' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(b.id::text||':'||uid::text,0));
  SELECT * INTO s FROM public.business_card_shoppers WHERE card_id=b.id AND shopper_user_id=uid FOR UPDATE;
  IF s.id IS NOT NULL AND s.customer_id IS NOT NULL THEN
    UPDATE public.business_card_shoppers SET name=clean_name,phone=contact_phone,consent_at=now(),updated_at=now() WHERE id=s.id;
    RETURN jsonb_build_object('ready',true,'name',clean_name,'phone',contact_phone);
  END IF;
  IF (SELECT count(*) FROM public.card_events WHERE card_id=b.id AND kind IN ('lead','duplicate_lead') AND created_at>now()-interval '10 minutes')>=5 THEN
    RAISE EXCEPTION 'Too many requests. Try again shortly.';
  END IF;
  SELECT * INTO c FROM public.customers AS existing
    WHERE existing.dealership_id=b.dealership_id
      AND lower(existing.email)=lower(verified_email)
    ORDER BY existing.created_at LIMIT 1;
  IF c.id IS NOT NULL THEN
    cid:=c.id; duplicate:=true;
    INSERT INTO public.card_events(card_id,dealership_id,kind,customer_id) VALUES(b.id,b.dealership_id,'duplicate_lead',cid);
  ELSE
    INSERT INTO public.customers(dealership_id,first_name,email,phone,source,assigned_to,created_by,card_id,contact_consent_at)
      VALUES(b.dealership_id,clean_name,lower(verified_email),contact_phone,'business_card',b.user_id,b.user_id,b.id,now()) RETURNING id INTO cid;
    INSERT INTO public.card_events(card_id,dealership_id,kind,customer_id) VALUES(b.id,b.dealership_id,'lead',cid);
  END IF;
  SELECT id INTO conv FROM public.conversations WHERE customer_id=cid ORDER BY created_at LIMIT 1;
  IF conv IS NULL THEN
    INSERT INTO public.conversations(dealership_id,customer_id,channel,created_by,assigned_to,handler)
      VALUES(b.dealership_id,cid,'web_chat',b.user_id,b.user_id,'staff') RETURNING id INTO conv;
  END IF;
  INSERT INTO public.conversation_messages(dealership_id,conversation_id,kind,body,author_id)
    VALUES(b.dealership_id,conv,'system','Verified customer sign-up from '||b.display_name||'''s digital card. Email verified; contact phone is NOT SMS-verified. Customer consented to an inquiry response, not marketing or automated texts.'||CASE WHEN duplicate THEN ' Matched an existing customer; assignment and saved contact details were not changed.' ELSE '' END,NULL);
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
    VALUES(b.dealership_id,uid,'card.verified_intake','customer',cid,jsonb_build_object('card',b.id,'duplicate',duplicate,'emailVerified',true,'phoneVerified',false,'contactConsent',true));
  INSERT INTO public.business_card_shoppers(card_id,dealership_id,shopper_user_id,customer_id,name,phone)
    VALUES(b.id,b.dealership_id,uid,cid,clean_name,contact_phone)
  ON CONFLICT(card_id,shopper_user_id) DO UPDATE SET customer_id=EXCLUDED.customer_id,name=EXCLUDED.name,phone=EXCLUDED.phone,consent_at=now(),updated_at=now();
  RETURN jsonb_build_object('ready',true,'name',clean_name,'phone',contact_phone);
END $function$;

-- 4. Backup email: a manager's entry is only a request until the team member confirms it while signed in.
CREATE TABLE IF NOT EXISTS public.staff_recovery_email_requests (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  recovery_email text NOT NULL CHECK (char_length(recovery_email) BETWEEN 3 AND 254 AND recovery_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  set_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_recovery_email_requests_dealership_idx ON public.staff_recovery_email_requests (dealership_id);
REVOKE ALL ON public.staff_recovery_email_requests FROM anon, PUBLIC;
GRANT SELECT, DELETE ON public.staff_recovery_email_requests TO authenticated;
GRANT ALL ON public.staff_recovery_email_requests TO service_role;
ALTER TABLE public.staff_recovery_email_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own recovery request read" ON public.staff_recovery_email_requests FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own recovery request delete" ON public.staff_recovery_email_requests FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.set_team_recovery_email(_dealership_id uuid, _user_id uuid, _email text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE actor uuid := auth.uid(); clean text := lower(trim(coalesce(_email,''))); current_email text;
BEGIN
  IF actor IS NULL OR _dealership_id IS NULL OR _user_id IS NULL THEN RAISE EXCEPTION 'Sign in to set a recovery email'; END IF;
  IF clean = '' OR char_length(clean) > 254 OR clean !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid recovery email'; END IF;
  IF NOT public.dealership_is_active(_dealership_id) OR NOT public.is_dealer_manager(actor,_dealership_id) THEN
    RAISE EXCEPTION 'Active dealership Owner or Admin access required' USING ERRCODE='42501';
  END IF;
  IF actor = _user_id THEN RAISE EXCEPTION 'Set your own recovery email in My Card & Profile'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.memberships WHERE dealership_id=_dealership_id AND user_id=_user_id AND active AND removed_at IS NULL) THEN
    RAISE EXCEPTION 'Team member not found in this dealership';
  END IF;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE dealership_id=_dealership_id AND user_id=_user_id AND role=ANY(public.dealership_role_group('owner'))) THEN
    RAISE EXCEPTION 'Owner, General Manager and GSM profiles set their own recovery email';
  END IF;
  SELECT recovery_email INTO current_email FROM public.staff_recovery_emails WHERE user_id=_user_id;
  IF current_email = clean THEN RETURN; END IF;
  -- Never active until the team member confirms it: a manager's entry is stored as a request only.
  INSERT INTO public.staff_recovery_email_requests(user_id, recovery_email, dealership_id, set_by, created_at)
  VALUES (_user_id, clean, _dealership_id, actor, now())
  ON CONFLICT (user_id) DO UPDATE SET recovery_email=EXCLUDED.recovery_email, dealership_id=EXCLUDED.dealership_id, set_by=EXCLUDED.set_by, created_at=now();
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
  VALUES (_dealership_id, actor, 'team.recovery_email_requested', 'profile', _user_id, jsonb_build_object('set_by_manager', true, 'awaiting_member_confirmation', true));
END $function$;

CREATE OR REPLACE FUNCTION public.confirm_my_recovery_email()
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); r public.staff_recovery_email_requests;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in to confirm your recovery email' USING ERRCODE='42501'; END IF;
  DELETE FROM public.staff_recovery_email_requests WHERE user_id = me RETURNING * INTO r;
  IF r.user_id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.staff_recovery_emails(user_id, recovery_email, set_by, updated_at)
  VALUES (me, r.recovery_email, me, now())
  ON CONFLICT (user_id) DO UPDATE SET recovery_email=EXCLUDED.recovery_email, set_by=EXCLUDED.set_by, updated_at=now();
  INSERT INTO public.audit_events(dealership_id,actor_id,action,entity,entity_id,details)
  VALUES (r.dealership_id, me, 'team.recovery_email_confirmed', 'profile', me, jsonb_build_object('requested_by', r.set_by));
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.confirm_my_recovery_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_my_recovery_email() TO authenticated;

-- 5. In-person setup may finish an unfinished sign-up only when it belongs to this dealership and nowhere else.
CREATE OR REPLACE FUNCTION public.team_unfinished_account_for_setup(_dealership_id uuid, _email text)
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT u.id FROM auth.users u
  WHERE lower(u.email) = lower(trim(_email))
    AND u.email_confirmed_at IS NULL AND u.last_sign_in_at IS NULL
    AND (EXISTS (SELECT 1 FROM public.invitations i WHERE i.dealership_id = _dealership_id AND lower(i.email) = lower(u.email))
      OR EXISTS (SELECT 1 FROM public.memberships m WHERE m.dealership_id = _dealership_id AND m.user_id = u.id))
    AND NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = u.id AND m.dealership_id <> _dealership_id)
    AND NOT EXISTS (SELECT 1 FROM public.invitations i WHERE lower(i.email) = lower(u.email) AND i.dealership_id <> _dealership_id AND i.accepted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM public.platform_admin_invites p WHERE lower(p.email) = lower(u.email) AND p.accepted_at IS NULL AND p.revoked_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM public.diq_sales_staff s WHERE lower(s.email) = lower(u.email))
  LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.team_unfinished_account_for_setup(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.team_unfinished_account_for_setup(uuid, text) TO service_role;
COMMENT ON FUNCTION public.auth_user_id_for_unconfirmed_email(text) IS 'DEPRECATED: replaced by team_unfinished_account_for_setup, which also checks the dealership.';
