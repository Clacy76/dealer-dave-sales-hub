CREATE TABLE public.dealer_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('rebate','special_rate','incentive','free_item','guarantee','special')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  details text CHECK (char_length(details) <= 2000),
  amount numeric(10,2) CHECK (amount IS NULL OR amount >= 0),
  apr_pct numeric(5,2) CHECK (apr_pct IS NULL OR (apr_pct >= 0 AND apr_pct <= 36)),
  term_min int CHECK (term_min IS NULL OR term_min BETWEEN 12 AND 96),
  term_max int CHECK (term_max IS NULL OR term_max BETWEEN 12 AND 96),
  vehicle_condition text NOT NULL DEFAULT 'any' CHECK (vehicle_condition IN ('any','new','used','certified')),
  applies_to text CHECK (char_length(applies_to) <= 200),
  starts_on date,
  ends_on date,
  fine_print text CHECK (char_length(fine_print) <= 2000),
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'special_rate' OR apr_pct IS NOT NULL),
  CHECK (term_min IS NULL OR term_max IS NULL OR term_min <= term_max),
  CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dealer_programs TO authenticated;
GRANT ALL ON public.dealer_programs TO service_role;
ALTER TABLE public.dealer_programs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read programs" ON public.dealer_programs FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY "managers insert programs" ON public.dealer_programs FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY "managers update programs" ON public.dealer_programs FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY "managers delete programs" ON public.dealer_programs FOR DELETE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE INDEX dealer_programs_dealer_idx ON public.dealer_programs(dealership_id, active);

CREATE TABLE public.dealer_protection_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('service_contract','gap','tire_wheel','maintenance','appearance','key','theft','other')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  provider text CHECK (char_length(provider) <= 120),
  coverage text CHECK (char_length(coverage) <= 2000),
  term_months int CHECK (term_months IS NULL OR term_months BETWEEN 1 AND 240),
  mileage_limit int CHECK (mileage_limit IS NULL OR mileage_limit >= 0),
  price_from numeric(10,2) CHECK (price_from IS NULL OR price_from >= 0),
  price_to numeric(10,2) CHECK (price_to IS NULL OR price_to >= 0),
  vehicle_condition text NOT NULL DEFAULT 'any' CHECK (vehicle_condition IN ('any','new','used','certified')),
  eligibility text CHECK (char_length(eligibility) <= 1000),
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (price_from IS NULL OR price_to IS NULL OR price_from <= price_to)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dealer_protection_products TO authenticated;
GRANT ALL ON public.dealer_protection_products TO service_role;
ALTER TABLE public.dealer_protection_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read protection" ON public.dealer_protection_products FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY "managers insert protection" ON public.dealer_protection_products FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY "managers update protection" ON public.dealer_protection_products FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY "managers delete protection" ON public.dealer_protection_products FOR DELETE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE INDEX dealer_protection_dealer_idx ON public.dealer_protection_products(dealership_id, active);