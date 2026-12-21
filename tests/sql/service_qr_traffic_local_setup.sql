-- Disposable local PostgreSQL only. Extra stand-ins for what the Service QR traffic proposal reads.
ALTER TABLE public.signage_signs ADD COLUMN journey text NOT NULL DEFAULT 'showroom', ADD COLUMN config jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE public.signage_scans (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, sign_id uuid NOT NULL, scanned_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.dave_qr_chats (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dealership_id uuid NOT NULL, sign_id uuid NOT NULL, test boolean NOT NULL DEFAULT false, conversation_id uuid, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.signage_scans ENABLE ROW LEVEL SECURITY; ALTER TABLE public.dave_qr_chats ENABLE ROW LEVEL SECURITY;
