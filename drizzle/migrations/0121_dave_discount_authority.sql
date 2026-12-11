ALTER TABLE public.dealer_programs ADD COLUMN IF NOT EXISTS min_credit_score integer CHECK (min_credit_score IS NULL OR min_credit_score BETWEEN 300 AND 900);

CREATE TABLE IF NOT EXISTS public.dealer_dave_limits (
  dealership_id uuid PRIMARY KEY REFERENCES public.dealerships(id) ON DELETE CASCADE,
  max_discount_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (max_discount_pct BETWEEN 0 AND 25),
  escalation_roles text[] NOT NULL DEFAULT ARRAY['sales_manager','finance_manager','general_sales_manager']::text[]
    CHECK (escalation_roles <@ ARRAY['owner','general_manager','general_sales_manager','sales_manager','finance_manager']::text[] AND cardinality(escalation_roles) >= 1),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.dealer_dave_limits TO authenticated;
ALTER TABLE public.dealer_dave_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read dave limits" ON public.dealer_dave_limits FOR SELECT TO authenticated USING (public.is_member(auth.uid(), dealership_id));
CREATE POLICY "managers insert dave limits" ON public.dealer_dave_limits FOR INSERT TO authenticated WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id) AND updated_by = auth.uid());
CREATE POLICY "managers update dave limits" ON public.dealer_dave_limits FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id) AND updated_by = auth.uid());