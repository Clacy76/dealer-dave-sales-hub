DROP POLICY "own recovery email read" ON public.staff_recovery_emails;
DROP POLICY "own recovery email insert" ON public.staff_recovery_emails;
DROP POLICY "own recovery email update" ON public.staff_recovery_emails;
DROP POLICY "own recovery email delete" ON public.staff_recovery_emails;
CREATE POLICY "own recovery email read" ON public.staff_recovery_emails FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "own recovery email insert" ON public.staff_recovery_emails FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND set_by = (select auth.uid()));
CREATE POLICY "own recovery email update" ON public.staff_recovery_emails FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()) AND set_by = (select auth.uid()));
CREATE POLICY "own recovery email delete" ON public.staff_recovery_emails FOR DELETE TO authenticated USING (user_id = (select auth.uid()));