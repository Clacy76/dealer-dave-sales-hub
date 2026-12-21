-- PROPOSAL ONLY — NOT APPLIED. Service Drive follow-up "Get an offer while I wait" (Curtis, Dec 21 2026).
-- Additive: one new table and one nullable settings column; nothing existing changes. Apply only through the
-- migration tool after owner approval and an isolated check (two stores, two managers, one shopper chat), then set
-- SERVICE_APPRAISAL_STORAGE_READY = true in src/lib/release-gates.ts. Until then the consented request still
-- reaches the existing manager queue through dave_qr_submit and offers are given in person.
--
-- Access: shoppers and signed-out callers get nothing (no anon/authenticated grant beyond the policies below;
-- the server decides what the original chat may see). Managers of the SAME dealership read and update; rows
-- are created only by the server after a consented submission (one per chat). State rules (claim, release,
-- held proposal) are enforced in src/lib/dave/appraisal.ts and optimistic `version`; this table enforces store and role.

ALTER TABLE public.dave_qr_settings ADD COLUMN IF NOT EXISTS appraisal_manager_id uuid;
COMMENT ON COLUMN public.dave_qr_settings.appraisal_manager_id IS 'Optional used-car manager/director who receives service appraisal requests; when empty or not an active manager of this store, the desk (first manager) receives them. One recipient, never both.';

CREATE TABLE IF NOT EXISTS public.service_appraisals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  chat_id uuid NOT NULL UNIQUE REFERENCES public.dave_qr_chats(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  assigned_to uuid,
  version integer NOT NULL DEFAULT 1,
  state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object' AND pg_column_size(state) <= 16000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS service_appraisals_conversation_idx ON public.service_appraisals(dealership_id, conversation_id);
ALTER TABLE public.service_appraisals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.service_appraisals FROM anon, authenticated;
GRANT SELECT, UPDATE (state, version, updated_at) ON public.service_appraisals TO authenticated;
GRANT ALL ON public.service_appraisals TO service_role;
CREATE POLICY service_appraisals_manager_read ON public.service_appraisals FOR SELECT TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id));
CREATE POLICY service_appraisals_manager_update ON public.service_appraisals FOR UPDATE TO authenticated USING (public.is_dealer_manager(auth.uid(), dealership_id)) WITH CHECK (public.is_dealer_manager(auth.uid(), dealership_id));

-- Private appraisal photos reuse the existing private `vehicle-photos` bucket under <dealership_id>/appraisals/<case id>/.
-- Before switching on, confirm in the isolated check that the bucket's existing dealer-folder policy lets a manager of
-- that store upload there and nobody else read it. The app never signs these paths for a shopper.

-- Rollback: DROP TABLE public.service_appraisals; ALTER TABLE public.dave_qr_settings DROP COLUMN appraisal_manager_id;
