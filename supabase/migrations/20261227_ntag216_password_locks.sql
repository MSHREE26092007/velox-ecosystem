-- Velox Connect — NTAG 216 Founder-Only Auto-Generated Write-Lock Passwords
-- Encrypted at rest with AES-256-GCM (TENANT_SECRETS_KEY). RLS-locked to service_role only.

CREATE TABLE IF NOT EXISTS public.ntag216_locks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  card_uid text NOT NULL UNIQUE,
  chip_model text NOT NULL DEFAULT 'NTAG216',
  pwd_ciphertext text NOT NULL,
  pack_ciphertext text NOT NULL,
  is_write_locked boolean NOT NULL DEFAULT true,
  hardware_applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ntag216_locks_tenant_idx ON public.ntag216_locks (tenant_id);

ALTER TABLE public.ntag216_locks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ntag216_locks FROM anon, authenticated;
GRANT ALL ON TABLE public.ntag216_locks TO service_role;
