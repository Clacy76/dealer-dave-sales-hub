-- PROPOSAL ONLY — NOT APPLIED. Service Trade-Up v1 (Curtis, Dec 21 2026).
-- Additive, backward compatible: existing promotions keep service_category NULL and behave exactly as today.
-- Apply only through the migration tool after owner approval and an isolated check, then set
-- SERVICE_OFFERS_STORAGE_READY = true in src/lib/release-gates.ts. Before flipping the gate, add
-- `.is("service_category", null)` to the three Marketing Studio promotion reads so service offers never
-- become selectable for social posts.
--
-- Access stays as it is on this table: managers of the dealership write (mp_write), members of the same
-- dealership read (mp_read), nobody else. Shoppers never read the table; the server decides eligibility.

ALTER TABLE public.marketing_promotions
  ADD COLUMN IF NOT EXISTS service_category text,
  ADD COLUMN IF NOT EXISTS amount numeric,
  ADD COLUMN IF NOT EXISTS eligibility jsonb,
  ADD COLUMN IF NOT EXISTS stacking text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid;

ALTER TABLE public.marketing_promotions
  ADD CONSTRAINT marketing_promotions_service_category_chk CHECK (service_category IS NULL OR service_category IN ('service','used_acquisition','cpo_candidate','upgrade_rebate')),
  ADD CONSTRAINT marketing_promotions_amount_chk CHECK (amount IS NULL OR amount >= 0),
  ADD CONSTRAINT marketing_promotions_stacking_chk CHECK (stacking IN ('none','stackable')),
  ADD CONSTRAINT marketing_promotions_eligibility_chk CHECK (eligibility IS NULL OR (jsonb_typeof(eligibility) = 'object' AND pg_column_size(eligibility) <= 8000)),
  -- A service offer always carries an effective start date; a rebate always carries an amount and documented eligibility.
  ADD CONSTRAINT marketing_promotions_service_dates_chk CHECK (service_category IS NULL OR starts_on IS NOT NULL),
  ADD CONSTRAINT marketing_promotions_rebate_chk CHECK (service_category IS DISTINCT FROM 'upgrade_rebate' OR (amount IS NOT NULL AND eligibility IS NOT NULL));

COMMENT ON COLUMN public.marketing_promotions.service_category IS 'NULL = general marketing promotion. Otherwise a Service Trade-Up offer; never selectable for social posts.';
COMMENT ON COLUMN public.marketing_promotions.eligibility IS '{"vins":[...],"rule":{"condition","make","model","minYear","maxYear"}}. Eligibility is never inferred from title/details text.';

-- Rollback: drop the six constraints, then the six columns (no existing data is touched either way).
