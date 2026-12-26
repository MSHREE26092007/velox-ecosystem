-- Velox Connect Phase 3 — Complete 50-Feature SaaS Schema (additive, RLS-locked)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_contexts jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS demo_url text;

ALTER TABLE public.smart_links
  ADD COLUMN IF NOT EXISTS portfolio_url text,
  ADD COLUMN IF NOT EXISTS context_key text;

ALTER TABLE public.sales_documents
  ADD COLUMN IF NOT EXISTS source_quote_id uuid REFERENCES public.sales_documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS attribution_channel text NOT NULL DEFAULT 'direct';

CREATE TABLE IF NOT EXISTS public.relationship_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  connection_id uuid NOT NULL REFERENCES public.connections(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'fact' CHECK (category IN ('fact','preference','objection','milestone','next_step')),
  memory_text text NOT NULL CHECK (char_length(memory_text) BETWEEN 2 AND 500),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','ai')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rel_memories_conn_idx ON public.relationship_memories (connection_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.referral_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text,
  reward_type text NOT NULL DEFAULT 'percent' CHECK (reward_type IN ('percent','flat_inr')),
  reward_value numeric(12,2) NOT NULL CHECK (reward_value > 0),
  category text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('investor','founder','buyer','supplier')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  industry text,
  city text,
  ticket_or_moq text,
  summary text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketplace_intents_kind_idx ON public.marketplace_intents (kind, is_active, created_at DESC);

CREATE TABLE IF NOT EXISTS public.business_introductions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  introducer_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  party_a_name text NOT NULL,
  party_a_email text,
  party_a_status text NOT NULL DEFAULT 'pending' CHECK (party_a_status IN ('pending','accepted','declined')),
  party_b_name text NOT NULL,
  party_b_email text,
  party_b_status text NOT NULL DEFAULT 'pending' CHECK (party_b_status IN ('pending','accepted','declined')),
  context_note text NOT NULL CHECK (char_length(context_note) BETWEEN 3 AND 600),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.card_tap_heatmap (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  weekday_ist smallint NOT NULL CHECK (weekday_ist BETWEEN 0 AND 6),
  hour_ist smallint NOT NULL CHECK (hour_ist BETWEEN 0 AND 23),
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, weekday_ist, hour_ist)
);

CREATE TABLE IF NOT EXISTS public.loyalty_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  points integer NOT NULL CHECK (points > 0),
  reward_label text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','fulfilled','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.nfc_hardware_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  tag_uid_hex text NOT NULL UNIQUE,
  key_label text NOT NULL DEFAULT 'NTAG424-SUN',
  aes_key_hex_ciphertext text NOT NULL,
  last_counter integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.professional_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  issuer text NOT NULL CHECK (char_length(issuer) BETWEEN 2 AND 120),
  credential_code text,
  evidence_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','revoked')),
  issued_at timestamptz,
  expires_at timestamptz,
  signature_payload jsonb,
  signature_b64 text,
  signer_key_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz
);
CREATE INDEX IF NOT EXISTS prof_creds_tenant_idx ON public.professional_credentials (tenant_id, status);

CREATE TABLE IF NOT EXISTS public.secure_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  document_url text NOT NULL,
  mime_label text DEFAULT 'PDF',
  sha256_hex text,
  passcode_hash text,
  watermark_text text,
  max_downloads integer CHECK (max_downloads IS NULL OR max_downloads > 0),
  download_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS secure_docs_tenant_idx ON public.secure_documents (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.impersonation_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL CHECK (source_type IN ('card_request','tenant')),
  source_id text NOT NULL,
  candidate_slug text,
  candidate_name text,
  matched_tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  matched_slug text,
  risk_score integer NOT NULL CHECK (risk_score BETWEEN 0 AND 100),
  reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','dismissed','confirmed_fraud')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS imp_alerts_status_idx ON public.impersonation_alerts (status, risk_score DESC);

CREATE TABLE IF NOT EXISTS public.signing_keys (
  key_id text PRIMARY KEY,
  algorithm text NOT NULL DEFAULT 'Ed25519',
  public_key_pem text NOT NULL,
  private_key_ciphertext text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'relationship_memories',
    'referral_offers',
    'marketplace_intents',
    'business_introductions',
    'card_tap_heatmap',
    'loyalty_redemptions',
    'nfc_hardware_keys',
    'professional_credentials',
    'secure_documents',
    'impersonation_alerts',
    'signing_keys'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;
