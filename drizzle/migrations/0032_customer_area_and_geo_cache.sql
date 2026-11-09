ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS city text CHECK (city IS NULL OR char_length(city) BETWEEN 1 AND 80),
  ADD COLUMN IF NOT EXISTS region text CHECK (region IS NULL OR char_length(region) BETWEEN 1 AND 40),
  ADD COLUMN IF NOT EXISTS postal_code text CHECK (postal_code IS NULL OR postal_code ~ '^[A-Za-z0-9 -]{3,10}$'),
  ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'US' CHECK (country ~ '^[A-Z]{2}$');
COMMENT ON COLUMN public.customers.postal_code IS 'Voluntarily supplied area for the opportunity map. Street addresses are intentionally not stored.';

-- Area centroids (ZIP / city) only — public geographic facts, never customer rows.
CREATE TABLE public.geo_cache (
  key text PRIMARY KEY CHECK (char_length(key) <= 140),
  lat double precision,
  lng double precision,
  label text,
  status text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','not_found')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.geo_cache TO authenticated;
GRANT ALL ON public.geo_cache TO service_role;
ALTER TABLE public.geo_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in users read area centroids" ON public.geo_cache FOR SELECT TO authenticated USING (true);