-- Dealership support tickets with per-user alerts. Additive only: new sequence, tables, functions and one realtime publication entry.
-- All writes go through security-definer RPCs; tables are read-only to signed-in users under RLS.

CREATE SEQUENCE public.support_ticket_number_seq START WITH 1001;

CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number bigint NOT NULL UNIQUE DEFAULT nextval('public.support_ticket_number_seq'),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL,
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 140),
  category text NOT NULL CHECK (category IN ('login_access','inventory_feeds','leads_crm','printing_qr','dave_assistant','billing_account','other')),
  priority text NOT NULL CHECK (priority IN ('low','normal','high','urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved')),
  description text NOT NULL CHECK (char_length(description) BETWEEN 10 AND 4000),
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (reporter_id, request_id)
);
ALTER SEQUENCE public.support_ticket_number_seq OWNED BY public.support_tickets.ticket_number;
CREATE INDEX support_tickets_dealership_idx ON public.support_tickets (dealership_id, last_activity_at DESC);
CREATE INDEX support_tickets_reporter_idx ON public.support_tickets (reporter_id, last_activity_at DESC);
CREATE INDEX support_tickets_activity_idx ON public.support_tickets (last_activity_at DESC);

CREATE TABLE public.support_ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  from_staff boolean NOT NULL,
  kind text NOT NULL DEFAULT 'reply' CHECK (kind IN ('reply','status')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (author_id, request_id)
);
CREATE INDEX support_ticket_messages_ticket_idx ON public.support_ticket_messages (ticket_id, created_at);

CREATE TABLE public.support_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('staff','reporter')),
  kind text NOT NULL CHECK (kind IN ('new_ticket','dealer_reply','reopened','staff_reply','status_change')),
  priority text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX support_alerts_user_idx ON public.support_alerts (user_id, created_at DESC);
CREATE INDEX support_alerts_ticket_idx ON public.support_alerts (ticket_id);
CREATE INDEX support_alerts_dealership_idx ON public.support_alerts (dealership_id);

GRANT SELECT ON public.support_tickets, public.support_ticket_messages, public.support_alerts TO authenticated;
GRANT ALL ON public.support_tickets, public.support_ticket_messages, public.support_alerts TO service_role;
GRANT USAGE ON SEQUENCE public.support_ticket_number_seq TO service_role;

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_alerts ENABLE ROW LEVEL SECURITY;

-- DealerIQ support staff = verified platform administrator on a two-step (aal2) session.
CREATE FUNCTION public.support_is_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'platform_admin')
    AND coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
$$;
REVOKE ALL ON FUNCTION public.support_is_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_is_staff() TO authenticated, service_role;

CREATE POLICY "support tickets: reporter in store or support staff" ON public.support_tickets FOR SELECT TO authenticated
  USING ((reporter_id = (select auth.uid()) AND public.is_member((select auth.uid()), dealership_id)) OR (select public.support_is_staff()));
CREATE POLICY "support messages: readable with ticket" ON public.support_ticket_messages FOR SELECT TO authenticated
  USING (ticket_id IN (SELECT id FROM public.support_tickets));
CREATE POLICY "support alerts: own and still authorized" ON public.support_alerts FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND (
    (audience = 'reporter' AND public.is_member((select auth.uid()), dealership_id))
    OR (audience = 'staff' AND (select public.has_role((select auth.uid()), 'platform_admin')))));

-- Internal fan-out. Staff alerts carry the ticket number and store only (readable before two-step); never the description.
CREATE FUNCTION public.support_notify(_ticket public.support_tickets, _audience text, _kind text, _title text, _body text, _actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _audience = 'staff' THEN
    INSERT INTO support_alerts (user_id, ticket_id, dealership_id, audience, kind, priority, title, body)
    SELECT DISTINCT r.user_id, _ticket.id, _ticket.dealership_id, 'staff', _kind, _ticket.priority, left(_title,140), left(coalesce(_body,''),280)
    FROM user_roles r WHERE r.role = 'platform_admin' AND r.user_id <> _actor;
  ELSIF _ticket.reporter_id <> _actor THEN
    INSERT INTO support_alerts (user_id, ticket_id, dealership_id, audience, kind, priority, title, body)
    VALUES (_ticket.reporter_id, _ticket.id, _ticket.dealership_id, 'reporter', _kind, _ticket.priority, left(_title,140), left(coalesce(_body,''),280));
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.support_notify(public.support_tickets, text, text, text, text, uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.support_ticket_create(_dealership_id uuid, _subject text, _category text, _description text, _priority text, _request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); t support_tickets; s text := btrim(coalesce(_subject,'')); d text := btrim(coalesce(_description,'')); store text;
BEGIN
  IF u IS NULL OR _dealership_id IS NULL OR NOT is_member(u, _dealership_id) THEN
    RAISE EXCEPTION 'Active dealership membership required' USING ERRCODE = '42501';
  END IF;
  IF _request_id IS NULL OR char_length(s) NOT BETWEEN 3 AND 140 OR char_length(d) NOT BETWEEN 10 AND 4000
     OR _category IS NULL OR _category NOT IN ('login_access','inventory_feeds','leads_crm','printing_qr','dave_assistant','billing_account','other')
     OR _priority IS NULL OR _priority NOT IN ('low','normal','high','urgent') THEN
    RAISE EXCEPTION 'Invalid ticket details' USING ERRCODE = '22023';
  END IF;
  INSERT INTO support_tickets (dealership_id, reporter_id, subject, category, priority, description, request_id)
  VALUES (_dealership_id, u, s, _category, _priority, d, _request_id)
  ON CONFLICT (reporter_id, request_id) DO NOTHING RETURNING * INTO t;
  IF t.id IS NULL THEN
    SELECT * INTO t FROM support_tickets WHERE reporter_id = u AND request_id = _request_id AND dealership_id = _dealership_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invalid ticket details' USING ERRCODE = '22023'; END IF;
    RETURN jsonb_build_object('id', t.id, 'ticket_number', t.ticket_number, 'duplicate', true);
  END IF;
  SELECT name INTO store FROM dealerships WHERE id = _dealership_id;
  PERFORM support_notify(t, 'staff', 'new_ticket',
    CASE WHEN t.priority = 'urgent' THEN 'Urgent ticket DIQ-' ELSE 'New ticket DIQ-' END || t.ticket_number, coalesce(store, 'Dealership'), u);
  RETURN jsonb_build_object('id', t.id, 'ticket_number', t.ticket_number, 'duplicate', false);
END $$;

CREATE FUNCTION public.support_ticket_reply(_ticket_id uuid, _body text, _request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); t support_tickets; b text := btrim(coalesce(_body,'')); staff boolean; m uuid; reopened boolean := false; store text;
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Ticket not available' USING ERRCODE = '42501'; END IF;
  SELECT * INTO t FROM support_tickets WHERE id = _ticket_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ticket not available' USING ERRCODE = '42501'; END IF;
  IF t.reporter_id = u AND is_member(u, t.dealership_id) THEN staff := false;
  ELSIF support_is_staff() THEN staff := true;
  ELSE RAISE EXCEPTION 'Ticket not available' USING ERRCODE = '42501';
  END IF;
  IF _request_id IS NULL OR char_length(b) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Invalid reply' USING ERRCODE = '22023'; END IF;
  INSERT INTO support_ticket_messages (ticket_id, author_id, from_staff, kind, body, request_id)
  VALUES (t.id, u, staff, 'reply', b, _request_id)
  ON CONFLICT (author_id, request_id) DO NOTHING RETURNING id INTO m;
  IF m IS NULL THEN RETURN jsonb_build_object('duplicate', true, 'status', t.status); END IF;
  reopened := NOT staff AND t.status = 'resolved';
  UPDATE support_tickets SET last_activity_at = now(), updated_at = now(),
    status = CASE WHEN reopened THEN 'open' ELSE status END,
    resolved_at = CASE WHEN reopened THEN NULL ELSE resolved_at END
  WHERE id = t.id RETURNING * INTO t;
  IF staff THEN
    PERFORM support_notify(t, 'reporter', 'staff_reply', 'DealerIQ Support replied to DIQ-' || t.ticket_number, t.subject, u);
  ELSE
    SELECT name INTO store FROM dealerships WHERE id = t.dealership_id;
    PERFORM support_notify(t, 'staff', CASE WHEN reopened THEN 'reopened' ELSE 'dealer_reply' END,
      CASE WHEN reopened THEN 'Reopened by dealer: DIQ-' ELSE 'Dealer replied on DIQ-' END || t.ticket_number, coalesce(store, 'Dealership'), u);
  END IF;
  UPDATE support_alerts SET read_at = now() WHERE user_id = u AND ticket_id = t.id AND read_at IS NULL;
  RETURN jsonb_build_object('duplicate', false, 'id', m, 'status', t.status);
END $$;

CREATE FUNCTION public.support_ticket_set_status(_ticket_id uuid, _status text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); t support_tickets; label text;
BEGIN
  IF NOT support_is_staff() THEN
    RAISE EXCEPTION 'Platform administrator with two-step verification required' USING ERRCODE = '42501';
  END IF;
  IF _status IS NULL OR _status NOT IN ('open','in_progress','resolved') THEN RAISE EXCEPTION 'Invalid status' USING ERRCODE = '22023'; END IF;
  SELECT * INTO t FROM support_tickets WHERE id = _ticket_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ticket not available' USING ERRCODE = '42501'; END IF;
  IF t.status = _status THEN RETURN jsonb_build_object('changed', false, 'status', t.status); END IF;
  label := CASE WHEN _status = 'resolved' THEN 'Marked resolved' WHEN _status = 'in_progress' THEN 'Marked in progress'
                WHEN t.status = 'resolved' THEN 'Reopened' ELSE 'Marked open' END;
  UPDATE support_tickets SET status = _status, updated_at = now(), last_activity_at = now(),
    resolved_at = CASE WHEN _status = 'resolved' THEN now() ELSE NULL END
  WHERE id = t.id RETURNING * INTO t;
  INSERT INTO support_ticket_messages (ticket_id, author_id, from_staff, kind, body, request_id)
  VALUES (t.id, u, true, 'status', label, gen_random_uuid());
  PERFORM support_notify(t, 'reporter', 'status_change', 'DIQ-' || t.ticket_number || ': ' || label, t.subject, u);
  RETURN jsonb_build_object('changed', true, 'status', t.status);
END $$;

CREATE FUNCTION public.support_alerts_mark_read(_ticket_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE support_alerts SET read_at = now()
  WHERE user_id = auth.uid() AND read_at IS NULL AND (_ticket_id IS NULL OR ticket_id = _ticket_id);
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;

CREATE FUNCTION public.support_my_tickets(_dealership_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid();
BEGIN
  IF u IS NULL OR _dealership_id IS NULL OR NOT is_member(u, _dealership_id) THEN
    RAISE EXCEPTION 'Active dealership membership required' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.last_activity_at DESC), '[]'::jsonb) FROM (
    SELECT t.id, t.ticket_number, t.subject, t.category, t.priority, t.status, t.created_at, t.last_activity_at,
      (SELECT count(*) FROM support_alerts a WHERE a.user_id = u AND a.ticket_id = t.id AND a.read_at IS NULL)::int AS unread
    FROM support_tickets t WHERE t.reporter_id = u AND t.dealership_id = _dealership_id
    ORDER BY t.last_activity_at DESC LIMIT 200) x);
END $$;

CREATE FUNCTION public.support_ticket_queue(_status text DEFAULT NULL, _priority text DEFAULT NULL, _dealership_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid();
BEGIN
  IF NOT support_is_staff() THEN
    RAISE EXCEPTION 'Platform administrator with two-step verification required' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'active', (SELECT count(*) FROM support_tickets WHERE status <> 'resolved'),
    'urgent_active', (SELECT count(*) FROM support_tickets WHERE status <> 'resolved' AND priority = 'urgent'),
    'matching', (SELECT count(*) FROM support_tickets t
      WHERE (_status IS NULL OR (_status = 'active' AND t.status <> 'resolved') OR t.status = _status)
        AND (_priority IS NULL OR t.priority = _priority) AND (_dealership_id IS NULL OR t.dealership_id = _dealership_id)),
    'stores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) ORDER BY d.name), '[]'::jsonb)
      FROM dealerships d WHERE d.id IN (SELECT dealership_id FROM support_tickets)),
    'items', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.urgent_active DESC, x.last_activity_at DESC), '[]'::jsonb) FROM (
      SELECT t.id, t.ticket_number, t.subject, t.category, t.priority, t.status, t.created_at, t.last_activity_at,
        t.dealership_id, d.name AS dealership_name, p.full_name AS reporter_name, p.email AS reporter_email,
        (t.priority = 'urgent' AND t.status <> 'resolved') AS urgent_active,
        (SELECT count(*) FROM support_alerts a WHERE a.user_id = u AND a.ticket_id = t.id AND a.read_at IS NULL)::int AS unread
      FROM support_tickets t JOIN dealerships d ON d.id = t.dealership_id LEFT JOIN profiles p ON p.id = t.reporter_id
      WHERE (_status IS NULL OR (_status = 'active' AND t.status <> 'resolved') OR t.status = _status)
        AND (_priority IS NULL OR t.priority = _priority) AND (_dealership_id IS NULL OR t.dealership_id = _dealership_id)
      ORDER BY (t.priority = 'urgent' AND t.status <> 'resolved') DESC, t.last_activity_at DESC LIMIT 200) x));
END $$;

CREATE FUNCTION public.support_ticket_thread(_ticket_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); t support_tickets; staff boolean; reporter boolean;
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Ticket not available' USING ERRCODE = '42501'; END IF;
  SELECT * INTO t FROM support_tickets WHERE id = _ticket_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ticket not available' USING ERRCODE = '42501'; END IF;
  reporter := t.reporter_id = u AND is_member(u, t.dealership_id);
  staff := support_is_staff();
  IF NOT reporter AND NOT staff THEN RAISE EXCEPTION 'Ticket not available' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'viewer', CASE WHEN staff THEN 'staff' ELSE 'reporter' END,
    'is_reporter', reporter,
    'ticket', jsonb_build_object('id', t.id, 'ticket_number', t.ticket_number, 'subject', t.subject, 'category', t.category,
      'priority', t.priority, 'status', t.status, 'description', t.description, 'created_at', t.created_at,
      'last_activity_at', t.last_activity_at, 'resolved_at', t.resolved_at, 'dealership_id', t.dealership_id,
      'dealership_name', (SELECT name FROM dealerships WHERE id = t.dealership_id),
      'reporter_name', (SELECT full_name FROM profiles WHERE id = t.reporter_id),
      'reporter_email', CASE WHEN staff THEN (SELECT email FROM profiles WHERE id = t.reporter_id) END),
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'from_staff', m.from_staff, 'body', m.body,
        'created_at', m.created_at, 'mine', m.author_id = u,
        'author', CASE WHEN m.from_staff AND NOT staff THEN 'DealerIQ Support'
                       ELSE coalesce((SELECT full_name FROM profiles WHERE id = m.author_id), CASE WHEN m.from_staff THEN 'DealerIQ Support' ELSE 'Reporter' END) END)
      ORDER BY m.created_at, m.id), '[]'::jsonb) FROM support_ticket_messages m WHERE m.ticket_id = t.id));
END $$;

REVOKE ALL ON FUNCTION public.support_ticket_create(uuid, text, text, text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.support_ticket_reply(uuid, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.support_ticket_set_status(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.support_alerts_mark_read(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.support_my_tickets(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.support_ticket_queue(text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.support_ticket_thread(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_ticket_create(uuid, text, text, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_ticket_reply(uuid, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_ticket_set_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_alerts_mark_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_my_tickets(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_ticket_queue(text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_ticket_thread(uuid) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.support_alerts;
