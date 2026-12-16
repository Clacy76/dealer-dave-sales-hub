-- Disposable local PostgreSQL only. Extra stand-ins (on top of the support, lead-delete and lot-traffic setups) for what the My Garage migration reads.
ALTER TABLE public.vehicles ADD COLUMN missing_since timestamptz;
