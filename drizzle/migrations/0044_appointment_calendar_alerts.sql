ALTER TABLE public.appointments DROP CONSTRAINT appointments_source_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_source_check CHECK (source = ANY (ARRAY['manual'::text, 'copilot'::text, 'assistant'::text, 'dave'::text]));
CREATE INDEX IF NOT EXISTS appointments_dealer_starts_idx ON public.appointments (dealership_id, starts_at);

-- New appointments alert the assigned salesperson and every manager (except whoever booked it).
CREATE OR REPLACE FUNCTION public.alerts_on_appointment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c customers; who text; body text; title text; mgrs uuid[];
BEGIN
  SELECT * INTO c FROM customers WHERE id = NEW.customer_id;
  who := CASE NEW.source WHEN 'dave' THEN 'Dave' WHEN 'assistant' THEN 'Assistant' WHEN 'copilot' THEN 'Assistant' ELSE NULL END;
  title := coalesce(who || ' booked ', 'New ') || CASE WHEN NEW.kind = 'test_drive' THEN 'test drive' WHEN NEW.kind = 'delivery' THEN 'delivery' WHEN NEW.kind = 'phone' THEN 'phone appointment' ELSE 'appointment' END;
  body := trim(coalesce(c.first_name,'Customer') || ' ' || coalesce(c.last_name,'')) || ' · ' || to_char(NEW.starts_at AT TIME ZONE coalesce((SELECT timezone FROM dealerships WHERE id = NEW.dealership_id), 'UTC'), 'Mon DD HH12:MI AM');
  mgrs := array(SELECT u FROM unnest(coalesce(alert_managers(NEW.dealership_id), '{}')) u WHERE u IS DISTINCT FROM auth.uid() AND u IS DISTINCT FROM NEW.assigned_to);
  IF NEW.assigned_to IS DISTINCT FROM auth.uid() THEN
    PERFORM alert_send(NEW.dealership_id, ARRAY[NEW.assigned_to], 'appointment', 'normal', title, body,
      '/c/' || NEW.dealership_id || '/calendar', 'appointment', NEW.id, 'appt:' || NEW.id);
  END IF;
  PERFORM alert_send(NEW.dealership_id, mgrs, 'appointment', 'normal', title, body,
    '/d/' || NEW.dealership_id || '/calendar', 'appointment', NEW.id, 'appt:' || NEW.id);
  RETURN NEW;
END $$;