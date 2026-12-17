CREATE TABLE public.my_game_plans (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  day date NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  generated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, dealership_id, day),
  CONSTRAINT my_game_plans_items_shape CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) <= 60 AND pg_column_size(items) <= 20000)
);
CREATE INDEX my_game_plans_dealership_idx ON public.my_game_plans (dealership_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.my_game_plans TO authenticated;
GRANT ALL ON public.my_game_plans TO service_role;
ALTER TABLE public.my_game_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY my_game_plans_own ON public.my_game_plans FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_member(auth.uid(), dealership_id))
  WITH CHECK (user_id = auth.uid() AND public.is_member(auth.uid(), dealership_id));