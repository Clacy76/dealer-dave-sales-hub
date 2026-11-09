CREATE TABLE public.alert_settings (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  routing text NOT NULL DEFAULT 'pool' CHECK (routing IN ('pool','round_robin','managers')),
  pool_user_ids uuid[] NOT NULL DEFAULT '{}',
  escalate_minutes integer NOT NULL DEFAULT 15 CHECK (escalate_minutes BETWEEN 5 AND 240),
  qr_throttle_minutes integer NOT NULL DEFAULT 30 CHECK (qr_throttle_minutes BETWEEN 5 AND 1440),
  rr_cursor integer NOT NULL DEFAULT 0,
  updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.alert_settings TO authenticated;
GRANT ALL ON public.alert_settings TO service_role;
ALTER TABLE public.alert_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY alert_settings_read ON public.alert_settings FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY alert_settings_ins ON public.alert_settings FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY alert_settings_upd ON public.alert_settings FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

CREATE TABLE public.alert_prefs (
  user_id uuid NOT NULL, dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  muted_kinds text[] NOT NULL DEFAULT '{}',
  quiet_start time, quiet_end time,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, dealership_id)
);
GRANT SELECT, INSERT, UPDATE ON public.alert_prefs TO authenticated;
GRANT ALL ON public.alert_prefs TO service_role;
ALTER TABLE public.alert_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY alert_prefs_own ON public.alert_prefs FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND public.is_member(auth.uid(), dealership_id));

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('qr_scan','dave_started','lead','customer_message','handoff','handoff_escalation','appointment','followup_overdue','deal_approval','manager_task')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','high')),
  title text NOT NULL, body text NOT NULL DEFAULT '',
  link_path text, entity text, entity_id uuid,
  dedupe_key text NOT NULL,
  event_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX notifications_inbox ON public.notifications (user_id, dealership_id, created_at DESC);
GRANT SELECT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY notifications_own ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.is_member(auth.uid(), dealership_id));

-- Who gets an unassigned alert: on-duty pool, one round-robin rep, or managers. Never every salesperson.
CREATE OR REPLACE FUNCTION public.alert_route(_d uuid, _assigned uuid) RETURNS uuid[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s alert_settings; pool uuid[]; pick uuid;
BEGIN
  IF _assigned IS NOT NULL AND is_member(_assigned, _d) THEN RETURN ARRAY[_assigned]; END IF;
  SELECT * INTO s FROM alert_settings WHERE dealership_id = _d;
  SELECT coalesce(array_agg(u ORDER BY u), '{}') INTO pool FROM unnest(coalesce(s.pool_user_ids,'{}')) u WHERE is_member(u, _d);
  IF s.routing IS NOT NULL AND s.routing <> 'managers' AND cardinality(pool) > 0 THEN
    IF s.routing = 'round_robin' THEN
      pick := pool[(s.rr_cursor % cardinality(pool)) + 1];
      UPDATE alert_settings SET rr_cursor = rr_cursor + 1 WHERE dealership_id = _d;
      RETURN ARRAY[pick];
    END IF;
    RETURN pool;
  END IF;
  RETURN (SELECT coalesce(array_agg(user_id), '{}') FROM memberships WHERE dealership_id = _d AND active AND role IN ('owner','sales_manager'));
END $$;

CREATE OR REPLACE FUNCTION public.alert_managers(_d uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(user_id), '{}') FROM memberships WHERE dealership_id = _d AND active AND role IN ('owner','sales_manager') $$;

CREATE OR REPLACE FUNCTION public.alert_send(_d uuid, _users uuid[], _kind text, _priority text, _title text, _body text, _link text, _entity text, _entity_id uuid, _dedupe text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid; n integer := 0;
BEGIN
  FOREACH u IN ARRAY coalesce(_users,'{}') LOOP
    CONTINUE WHEN u IS NULL OR NOT is_member(u, _d);
    -- Muted kinds are skipped unless the alert is high priority (handoffs, escalations, approvals).
    CONTINUE WHEN _priority <> 'high' AND EXISTS (SELECT 1 FROM alert_prefs p WHERE p.user_id = u AND p.dealership_id = _d AND _kind = ANY(p.muted_kinds));
    INSERT INTO notifications (dealership_id, user_id, kind, priority, title, body, link_path, entity, entity_id, dedupe_key)
    VALUES (_d, u, _kind, _priority, left(_title,140), left(coalesce(_body,''),280), _link, _entity, _entity_id, _dedupe)
    ON CONFLICT (user_id, dedupe_key) DO NOTHING;
    IF FOUND THEN n := n + 1; END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.alert_send(uuid,uuid[],text,text,text,text,text,text,uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_route(uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_managers(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.alerts_on_qr_scan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v vehicles; mins integer;
BEGIN
  SELECT * INTO v FROM vehicles WHERE id = NEW.vehicle_id;
  SELECT coalesce(qr_throttle_minutes, 30) INTO mins FROM alert_settings WHERE dealership_id = NEW.dealership_id;
  mins := coalesce(mins, 30);
  -- One alert per vehicle per throttle window.
  PERFORM alert_send(NEW.dealership_id, alert_route(NEW.dealership_id, NULL), 'qr_scan', 'normal',
    'Vehicle QR scanned', concat_ws(' ', v.year, v.make, v.model) || ' — anonymous scan, not a confirmed visit',
    '/d/' || NEW.dealership_id || '/inventory/' || NEW.vehicle_id, 'vehicle', NEW.vehicle_id,
    'qr:' || NEW.vehicle_id || ':' || floor(extract(epoch FROM NEW.scanned_at) / (mins * 60))::bigint);
  RETURN NEW;
END $$;
CREATE TRIGGER alerts_qr AFTER INSERT ON public.qr_scans FOR EACH ROW EXECUTE FUNCTION public.alerts_on_qr_scan();

CREATE OR REPLACE FUNCTION public.alerts_on_customer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
    IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to = auth.uid() THEN RETURN NEW; END IF;
    PERFORM alert_send(NEW.dealership_id, alert_route(NEW.dealership_id, NEW.assigned_to), 'lead', 'normal',
      CASE WHEN NEW.assigned_to IS NULL THEN 'New unassigned lead' ELSE 'New lead assigned to you' END,
      NEW.first_name || ' · ' || replace(NEW.source, '_', ' ') || CASE WHEN NEW.contact_consent_at IS NOT NULL THEN ' · contact consent given' ELSE '' END,
      '/d/' || NEW.dealership_id || '/leads', 'customer', NEW.id, 'lead:' || NEW.id || ':' || coalesce(NEW.assigned_to::text, 'pool'));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER alerts_customer AFTER INSERT OR UPDATE OF assigned_to ON public.customers FOR EACH ROW EXECUTE FUNCTION public.alerts_on_customer();

CREATE OR REPLACE FUNCTION public.alerts_on_conversation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c customers; who uuid;
BEGIN
  SELECT * INTO c FROM customers WHERE id = NEW.customer_id;
  who := coalesce(NEW.assigned_to, c.assigned_to);
  IF TG_OP = 'INSERT' AND NEW.handler = 'dave' THEN
    PERFORM alert_send(NEW.dealership_id, alert_route(NEW.dealership_id, who), 'dave_started', 'normal',
      'Dave started a conversation', c.first_name || ' is chatting with Dave', '/d/' || NEW.dealership_id || '/conversations', 'conversation', NEW.id, 'dave:' || NEW.id);
  END IF;
  IF NEW.handoff_status = 'requested' AND (TG_OP = 'INSERT' OR OLD.handoff_status IS DISTINCT FROM 'requested') THEN
    PERFORM alert_send(NEW.dealership_id, alert_route(NEW.dealership_id, who) || CASE WHEN who IS NULL THEN '{}'::uuid[] ELSE alert_managers(NEW.dealership_id) END,
      'handoff', 'high', 'Handoff requested', c.first_name || ' asked for a person' || coalesce(' · ' || NEW.handoff_reason, ''),
      '/d/' || NEW.dealership_id || '/conversations', 'conversation', NEW.id, 'handoff:' || NEW.id || ':' || coalesce(NEW.handoff_requested_at, now()));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER alerts_conversation AFTER INSERT OR UPDATE OF handoff_status ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.alerts_on_conversation();

CREATE OR REPLACE FUNCTION public.alerts_on_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v conversations; c customers;
BEGIN
  IF NEW.kind <> 'customer' THEN RETURN NEW; END IF;
  SELECT * INTO v FROM conversations WHERE id = NEW.conversation_id;
  SELECT * INTO c FROM customers WHERE id = v.customer_id;
  PERFORM alert_send(NEW.dealership_id, alert_route(NEW.dealership_id, coalesce(v.assigned_to, c.assigned_to)), 'customer_message', 'normal',
    'New customer message', c.first_name || ' sent a message', '/d/' || NEW.dealership_id || '/conversations', 'conversation', v.id,
    'msg:' || v.id || ':' || floor(extract(epoch FROM NEW.created_at) / 300)::bigint);
  RETURN NEW;
END $$;
CREATE TRIGGER alerts_message AFTER INSERT ON public.conversation_messages FOR EACH ROW EXECUTE FUNCTION public.alerts_on_message();

CREATE OR REPLACE FUNCTION public.alerts_on_appointment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c customers;
BEGIN
  IF NEW.assigned_to = auth.uid() THEN RETURN NEW; END IF;
  SELECT * INTO c FROM customers WHERE id = NEW.customer_id;
  PERFORM alert_send(NEW.dealership_id, ARRAY[NEW.assigned_to], 'appointment', 'normal',
    CASE WHEN NEW.kind = 'test_drive' THEN 'Test drive booked' ELSE 'Appointment booked' END,
    c.first_name || ' · ' || to_char(NEW.starts_at AT TIME ZONE coalesce((SELECT timezone FROM dealerships WHERE id = NEW.dealership_id), 'UTC'), 'Mon DD HH12:MI AM'),
    '/d/' || NEW.dealership_id || '/leads', 'appointment', NEW.id, 'appt:' || NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER alerts_appointment AFTER INSERT ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.alerts_on_appointment();

CREATE OR REPLACE FUNCTION public.alerts_on_deal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c customers;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  SELECT * INTO c FROM customers WHERE id = NEW.customer_id;
  IF NEW.status = 'pending_approval' THEN
    PERFORM alert_send(NEW.dealership_id, alert_managers(NEW.dealership_id), 'deal_approval', 'high', 'Deal needs approval', c.first_name || '''s deal is waiting for you',
      '/d/' || NEW.dealership_id || '/deals/' || NEW.id, 'deal', NEW.id, 'deal:' || NEW.id || ':pending:' || NEW.updated_at);
  ELSIF NEW.status IN ('approved','declined') AND OLD.status = 'pending_approval' THEN
    PERFORM alert_send(NEW.dealership_id, ARRAY[NEW.created_by], 'deal_approval', 'high', 'Deal ' || NEW.status, c.first_name || '''s deal was ' || NEW.status,
      '/d/' || NEW.dealership_id || '/deals/' || NEW.id, 'deal', NEW.id, 'deal:' || NEW.id || ':' || NEW.status || ':' || NEW.updated_at);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER alerts_deal AFTER UPDATE OF status ON public.deals FOR EACH ROW EXECUTE FUNCTION public.alerts_on_deal();

CREATE OR REPLACE FUNCTION public.alerts_on_task() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.assigned_to IS DISTINCT FROM NEW.created_by THEN
    PERFORM alert_send(NEW.dealership_id, ARRAY[NEW.assigned_to], 'manager_task', 'normal', 'New task for you', left(NEW.title, 120),
      '/c/' || NEW.dealership_id, 'task', NEW.id, 'task:' || NEW.id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER alerts_task AFTER INSERT ON public.sales_tasks FOR EACH ROW EXECUTE FUNCTION public.alerts_on_task();

-- Time-based alerts (overdue follow-ups, unclaimed handoff escalation). Idempotent; run when a member opens the inbox.
CREATE OR REPLACE FUNCTION public.alerts_sweep(_d uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer := 0; t record; esc integer;
BEGIN
  IF NOT is_member(auth.uid(), _d) THEN RAISE EXCEPTION 'Not a member'; END IF;
  FOR t IN SELECT * FROM sales_tasks WHERE dealership_id = _d AND status = 'open' AND due_at < now() AND due_at > now() - interval '14 days' LOOP
    n := n + alert_send(_d, ARRAY[t.assigned_to], 'followup_overdue', 'normal', 'Follow-up overdue', left(t.title,120), '/c/' || _d, 'task', t.id, 'overdue:' || t.id);
  END LOOP;
  SELECT coalesce(escalate_minutes, 15) INTO esc FROM alert_settings WHERE dealership_id = _d; esc := coalesce(esc, 15);
  FOR t IN SELECT id, handoff_sla_due_at FROM conversations WHERE dealership_id = _d AND handoff_status = 'requested'
           AND coalesce(handoff_sla_due_at, handoff_requested_at) + make_interval(mins => esc) < now() LOOP
    n := n + alert_send(_d, alert_managers(_d), 'handoff_escalation', 'high', 'Handoff not claimed', 'A customer has waited past the reply target',
      '/d/' || _d || '/conversations', 'conversation', t.id, 'esc:' || t.id || ':' || coalesce(t.handoff_sla_due_at::text, ''));
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.alerts_mark_read(_d uuid, _ids uuid[]) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE notifications SET read_at = now() WHERE user_id = auth.uid() AND dealership_id = _d AND read_at IS NULL AND (_ids IS NULL OR id = ANY(_ids));
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.alerts_sweep(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.alerts_mark_read(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alerts_sweep(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.alerts_mark_read(uuid, uuid[]) TO authenticated;