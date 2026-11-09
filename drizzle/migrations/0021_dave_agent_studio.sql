CREATE TABLE public.dave_agent_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  version integer NOT NULL,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','published','archived')),
  config jsonb NOT NULL,
  note text CHECK (length(note) <= 300),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  published_by uuid,
  UNIQUE (dealership_id, version)
);
CREATE UNIQUE INDEX dave_one_published ON public.dave_agent_versions (dealership_id) WHERE state = 'published';
GRANT SELECT ON public.dave_agent_versions TO authenticated;
GRANT ALL ON public.dave_agent_versions TO service_role;
ALTER TABLE public.dave_agent_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY dav_read ON public.dave_agent_versions FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));

CREATE TABLE public.dave_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  agent_version_id uuid REFERENCES public.dave_agent_versions(id) ON DELETE SET NULL,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  mode text NOT NULL DEFAULT 'sandbox' CHECK (mode IN ('sandbox','live')),
  stage text NOT NULL DEFAULT 'greet',
  language text NOT NULL DEFAULT 'en',
  facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  declined text[] NOT NULL DEFAULT '{}',
  stage_completed jsonb NOT NULL DEFAULT '{}'::jsonb,
  next_action text,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  handed_off_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dave_sessions_dealer ON public.dave_sessions (dealership_id, created_at DESC);
GRANT SELECT ON public.dave_sessions TO authenticated;
GRANT ALL ON public.dave_sessions TO service_role;
ALTER TABLE public.dave_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY ds_read ON public.dave_sessions FOR SELECT TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id) OR created_by = auth.uid());

CREATE TABLE public.dave_session_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.dave_sessions(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('customer','dave')),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  stage text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dave_msgs_session ON public.dave_session_messages (session_id, created_at);
GRANT SELECT ON public.dave_session_messages TO authenticated;
GRANT ALL ON public.dave_session_messages TO service_role;
ALTER TABLE public.dave_session_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY dsm_read ON public.dave_session_messages FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.dave_sessions s WHERE s.id = session_id AND (public.is_dealer_manager(auth.uid(), s.dealership_id) OR s.created_by = auth.uid())));