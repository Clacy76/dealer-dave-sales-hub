ALTER POLICY my_game_plans_own ON public.my_game_plans
  USING (user_id = (select auth.uid()) AND public.is_member((select auth.uid()), dealership_id))
  WITH CHECK (user_id = (select auth.uid()) AND public.is_member((select auth.uid()), dealership_id));