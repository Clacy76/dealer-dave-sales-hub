ALTER TABLE public.dave_sessions ADD COLUMN IF NOT EXISTS language_source text NOT NULL DEFAULT 'default' CHECK (language_source IN ('default','auto','customer'));
ALTER TABLE public.dave_session_messages ADD COLUMN IF NOT EXISTS language text;
ALTER TABLE public.dave_session_messages ADD COLUMN IF NOT EXISTS ai_translated boolean NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS preferred_language text;
COMMENT ON COLUMN public.customers.preferred_language IS 'Saved only when the customer gave contact consent in Dave chat.';