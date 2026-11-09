CREATE TABLE public.followup_settings (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  business_start time NOT NULL DEFAULT '09:00',
  business_end time NOT NULL DEFAULT '19:00',
  quiet_start time NOT NULL DEFAULT '20:00',
  quiet_end time NOT NULL DEFAULT '09:00',
  max_touches_per_week integer NOT NULL DEFAULT 3 CHECK (max_touches_per_week BETWEEN 1 AND 14),
  paused boolean NOT NULL DEFAULT false,
  reps_can_pause boolean NOT NULL DEFAULT true,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.followup_settings TO authenticated;
GRANT ALL ON public.followup_settings TO service_role;
ALTER TABLE public.followup_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY fs_read ON public.followup_settings FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY fs_ins ON public.followup_settings FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY fs_upd ON public.followup_settings FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

CREATE TABLE public.followup_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  channel text NOT NULL CHECK (channel IN ('sms','email','phone')),
  subject text CHECK (length(subject) <= 200),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 1600),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
  approved_by uuid,
  approved_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.followup_templates TO authenticated;
GRANT ALL ON public.followup_templates TO service_role;
ALTER TABLE public.followup_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY ft_read ON public.followup_templates FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY ft_ins ON public.followup_templates FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id) AND created_by = auth.uid());
CREATE POLICY ft_upd ON public.followup_templates FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

-- Editing an approved template's text sends it back to draft; approval fields are set only by a manager here.
CREATE OR REPLACE FUNCTION public.followup_template_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.body IS DISTINCT FROM OLD.body OR NEW.subject IS DISTINCT FROM OLD.subject OR NEW.channel IS DISTINCT FROM OLD.channel) AND NEW.status = 'approved' AND OLD.status = 'approved' THEN
    NEW.status := 'draft';
  END IF;
  IF NEW.status = 'approved' AND (TG_OP = 'INSERT' OR OLD.status <> 'approved') THEN
    NEW.approved_by := auth.uid(); NEW.approved_at := now();
  ELSIF NEW.status = 'draft' THEN
    NEW.approved_by := NULL; NEW.approved_at := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER followup_template_guard BEFORE INSERT OR UPDATE ON public.followup_templates FOR EACH ROW EXECUTE FUNCTION public.followup_template_guard();

CREATE TABLE public.followup_cadences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  trigger_kind text NOT NULL CHECK (trigger_kind IN ('new_qr_lead','unanswered_inquiry','post_test_drive','missed_appointment','stalled_deal','long_term_nurture')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  active boolean NOT NULL DEFAULT false,
  steps jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(steps) = 'array' AND jsonb_array_length(steps) <= 12),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dealership_id, trigger_kind)
);
GRANT SELECT, INSERT, UPDATE ON public.followup_cadences TO authenticated;
GRANT ALL ON public.followup_cadences TO service_role;
ALTER TABLE public.followup_cadences ENABLE ROW LEVEL SECURITY;
CREATE POLICY fc_read ON public.followup_cadences FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY fc_ins ON public.followup_cadences FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY fc_upd ON public.followup_cadences FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

CREATE TABLE public.followup_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('sms','email','phone')),
  status text NOT NULL CHECK (status IN ('granted','revoked')),
  source text NOT NULL CHECK (length(source) BETWEEN 1 AND 300),
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX followup_consents_cust ON public.followup_consents (customer_id, channel, created_at DESC);
GRANT SELECT, INSERT ON public.followup_consents TO authenticated;
GRANT ALL ON public.followup_consents TO service_role;
ALTER TABLE public.followup_consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY fco_read ON public.followup_consents FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.dealership_id = followup_consents.dealership_id));
CREATE POLICY fco_ins ON public.followup_consents FOR INSERT TO authenticated WITH CHECK (recorded_by = auth.uid() AND EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.dealership_id = followup_consents.dealership_id));

CREATE TABLE public.followup_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  cadence_id uuid NOT NULL REFERENCES public.followup_cadences(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','stopped','completed')),
  stop_reason text,
  started_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX followup_one_live ON public.followup_enrollments (customer_id, cadence_id) WHERE status IN ('active','paused');
GRANT SELECT ON public.followup_enrollments TO authenticated;
GRANT ALL ON public.followup_enrollments TO service_role;
ALTER TABLE public.followup_enrollments ENABLE ROW LEVEL SECURITY;
CREATE POLICY fe_read ON public.followup_enrollments FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.dealership_id = followup_enrollments.dealership_id));

CREATE TABLE public.followup_touches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES public.followup_enrollments(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  step_index integer NOT NULL,
  channel text NOT NULL CHECK (channel IN ('sms','email','phone')),
  template_id uuid REFERENCES public.followup_templates(id) ON DELETE SET NULL,
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','held','sent','failed','skipped','cancelled')),
  reason text,
  attempts integer NOT NULL DEFAULT 0,
  idempotency_key text NOT NULL UNIQUE,
  provider_message_id text,
  body_preview text,
  last_attempt_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX followup_touches_due ON public.followup_touches (dealership_id, status, scheduled_for);
GRANT SELECT ON public.followup_touches TO authenticated;
GRANT ALL ON public.followup_touches TO service_role;
ALTER TABLE public.followup_touches ENABLE ROW LEVEL SECURITY;
CREATE POLICY ftc_read ON public.followup_touches FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.dealership_id = followup_touches.dealership_id));

CREATE TABLE public.followup_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL,
  request text NOT NULL CHECK (length(request) BETWEEN 1 AND 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','declined')),
  resolved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.followup_change_requests TO authenticated;
GRANT ALL ON public.followup_change_requests TO service_role;
ALTER TABLE public.followup_change_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY fcr_read ON public.followup_change_requests FOR SELECT TO authenticated USING (requested_by = auth.uid() OR public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY fcr_ins ON public.followup_change_requests FOR INSERT TO authenticated WITH CHECK (requested_by = auth.uid() AND status = 'open' AND EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.dealership_id = followup_change_requests.dealership_id));
CREATE POLICY fcr_upd ON public.followup_change_requests FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

-- Stops follow-ups for a customer and skips their pending touches.
CREATE OR REPLACE FUNCTION public.followup_stop_customer(_customer uuid, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d uuid;
BEGIN
  SELECT dealership_id INTO d FROM customers WHERE id = _customer;
  UPDATE followup_enrollments SET status = 'stopped', stop_reason = _reason, updated_at = now() WHERE customer_id = _customer AND status IN ('active','paused');
  IF FOUND THEN
    UPDATE followup_touches SET status = 'skipped', reason = _reason, updated_at = now() WHERE customer_id = _customer AND status IN ('scheduled','held');
    INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details) VALUES (d, auth.uid(), 'followup.stopped', 'customer', _customer, jsonb_build_object('reason', _reason));
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.followup_stop_customer(uuid, text) FROM PUBLIC, anon, authenticated;

-- Customer replies stop Dave; STOP-style words revoke all consent; buying signals escalate to the salesperson.
CREATE OR REPLACE FUNCTION public.followup_on_customer_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cust uuid; rep uuid; live boolean;
BEGIN
  IF NEW.kind <> 'customer' THEN RETURN NEW; END IF;
  SELECT v.customer_id, c.assigned_to INTO cust, rep FROM conversations v JOIN customers c ON c.id = v.customer_id WHERE v.id = NEW.conversation_id;
  IF cust IS NULL THEN RETURN NEW; END IF;
  IF upper(btrim(NEW.body)) ~ '^(STOP|STOPALL|UNSUBSCRIBE|CANCEL|END|QUIT|OPT ?OUT|REVOKE)[.! ]*$' THEN
    INSERT INTO followup_consents (dealership_id, customer_id, channel, status, source)
      SELECT NEW.dealership_id, cust, ch, 'revoked', 'Customer opted out: "' || left(NEW.body, 40) || '"' FROM unnest(ARRAY['sms','email','phone']) ch;
    PERFORM followup_stop_customer(cust, 'opted_out');
    RETURN NEW;
  END IF;
  SELECT EXISTS (SELECT 1 FROM followup_enrollments WHERE customer_id = cust AND status IN ('active','paused')) INTO live;
  IF live THEN
    PERFORM followup_stop_customer(cust, 'customer_replied');
    IF NEW.body ~* '(test ?drive|come in|stop by|appointment|ready to buy|buy (it|today)|best price|out the door|today|tomorrow|available\?)' AND rep IS NOT NULL THEN
      INSERT INTO sales_tasks (dealership_id, customer_id, assigned_to, kind, title, due_at, source, created_by)
        VALUES (NEW.dealership_id, cust, rep, 'call', 'Hot reply to Dave follow-up — respond now', now() + interval '15 minutes', 'dave', rep);
      INSERT INTO audit_events (dealership_id, actor_id, action, entity, entity_id, details) VALUES (NEW.dealership_id, NULL, 'followup.escalated', 'customer', cust, jsonb_build_object('reason', 'buying_signal'));
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER followup_on_customer_message AFTER INSERT ON public.conversation_messages FOR EACH ROW EXECUTE FUNCTION public.followup_on_customer_message();

CREATE OR REPLACE FUNCTION public.followup_on_customer_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IN ('sold','lost') AND OLD.status IS DISTINCT FROM NEW.status THEN PERFORM followup_stop_customer(NEW.id, 'lead_' || NEW.status); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER followup_on_customer_status AFTER UPDATE OF status ON public.customers FOR EACH ROW EXECUTE FUNCTION public.followup_on_customer_status();

CREATE OR REPLACE FUNCTION public.followup_on_takeover() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.taken_over_by IS NOT NULL AND OLD.taken_over_by IS NULL THEN PERFORM followup_stop_customer(NEW.customer_id, 'salesperson_takeover'); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER followup_on_takeover AFTER UPDATE OF taken_over_by ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.followup_on_takeover();