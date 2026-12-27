-- Velox Connect — Encrypted Government ID & Document Vault with Owner-Approval Gate
-- All ID numbers, notes, and optional private file links are AES-256-GCM encrypted before storage.
-- Public NFC taps NEVER receive ID numbers or files — only the document type label + Request to View.
-- RLS-locked to service_role only. Zero breaking changes.

CREATE TABLE IF NOT EXISTS public.id_vault_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN (
    'aadhaar',
    'pan',
    'driving_license',
    'passport',
    'voter_id',
    'gst_cert',
    'msme_udyam',
    'business_reg',
    'health_card',
    'other'
  )),
  doc_label text NOT NULL CHECK (char_length(doc_label) BETWEEN 2 AND 80),
  holder_name text,
  issuer text,
  number_ciphertext text NOT NULL,
  masked_hint text NOT NULL,
  file_url_ciphertext text,
  notes_ciphertext text,
  is_shareable boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS id_vault_docs_tenant_idx ON public.id_vault_documents (tenant_id, is_shareable, created_at DESC);

CREATE TABLE IF NOT EXISTS public.id_access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.id_vault_documents(id) ON DELETE CASCADE,
  requester_name text NOT NULL CHECK (char_length(requester_name) BETWEEN 2 AND 120),
  requester_phone text,
  requester_email text,
  purpose text NOT NULL CHECK (char_length(purpose) BETWEEN 2 AND 300),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'revoked')),
  approved_at timestamptz,
  expires_at timestamptz,
  view_count integer NOT NULL DEFAULT 0,
  max_views integer NOT NULL DEFAULT 3,
  last_viewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS id_access_req_tenant_idx ON public.id_access_requests (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS id_access_req_doc_idx ON public.id_access_requests (document_id);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['id_vault_documents', 'id_access_requests']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;
