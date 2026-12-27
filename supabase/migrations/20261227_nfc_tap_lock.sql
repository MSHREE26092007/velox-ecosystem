-- Velox Connect — NFC-Tap-Only Gate & Cryptographic Card Lock Policy
-- Additive, RLS-locked (service_role only). Zero breaking changes to existing cards.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS nfc_tap_only boolean NOT NULL DEFAULT false;

ALTER TABLE public.card_codes
  ADD COLUMN IF NOT EXISTS tap_key_ciphertext text,
  ADD COLUMN IF NOT EXISTS locked_pwd_ciphertext text,
  ADD COLUMN IF NOT EXISTS lock_mode text NOT NULL DEFAULT 'standard'
    CHECK (lock_mode IN ('standard', 'password_locked', 'ntag424_cmac', 'permanent_ro'));

CREATE TABLE IF NOT EXISTS public.nfc_security_policy (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  global_nfc_tap_only boolean NOT NULL DEFAULT false,
  tap_session_minutes integer NOT NULL DEFAULT 15 CHECK (tap_session_minutes BETWEEN 1 AND 120),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.nfc_security_policy (id, global_nfc_tap_only, tap_session_minutes)
VALUES (1, false, 15)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.nfc_security_policy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.nfc_security_policy FROM anon, authenticated;
GRANT ALL ON TABLE public.nfc_security_policy TO service_role;
