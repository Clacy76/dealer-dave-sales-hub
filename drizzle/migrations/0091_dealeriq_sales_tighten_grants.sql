REVOKE ALL ON public.diq_sales_staff, public.diq_sales_staff_audit, public.diq_sales_prospects, public.diq_sales_activities, public.diq_sales_appointments, public.diq_sales_drafts FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.diq_sales_staff, public.diq_sales_staff_audit FROM authenticated;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.diq_sales_activities FROM authenticated;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.diq_sales_appointments FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.diq_sales_prospects, public.diq_sales_drafts FROM authenticated;