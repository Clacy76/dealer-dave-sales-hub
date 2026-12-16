-- Support tables are written only through the support_* functions. Remove the platform's default table privileges so
-- signed-in users keep read access (still filtered by row-level security) and signed-out visitors have none.
REVOKE ALL ON public.support_tickets, public.support_ticket_messages, public.support_alerts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.support_tickets, public.support_ticket_messages, public.support_alerts TO authenticated;
REVOKE ALL ON SEQUENCE public.support_ticket_number_seq FROM PUBLIC, anon, authenticated;