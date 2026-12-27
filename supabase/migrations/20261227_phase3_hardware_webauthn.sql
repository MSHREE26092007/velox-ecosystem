-- Phase 3 Software Stack: WebAuthn Biometric Passkeys, Smart Hardware Companion (E-ink / LED / Buttons), and Lost-Card Freeze & Tracking.
-- RLS locked to service_role only (same security posture as all Velox control-plane tables).

CREATE TABLE IF NOT EXISTS public.webauthn_passkeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  credential_id text NOT NULL UNIQUE,
  public_key_spki text NOT NULL,
  algorithm integer NOT NULL DEFAULT -7,
  counter bigint NOT NULL DEFAULT 0,
  device_label text NOT NULL DEFAULT 'Passkey device',
  transports text[] NOT NULL DEFAULT '{}'::text[],
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webauthn_passkeys_user_idx ON public.webauthn_passkeys (user_id);

CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  challenge text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('register', 'verify')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webauthn_challenges_user_idx ON public.webauthn_challenges (user_id, purpose);

CREATE TABLE IF NOT EXISTS public.card_hardware_profiles (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  card_code text,
  single_tap_url text,
  double_tap_url text,
  long_press_url text,
  led_pattern text NOT NULL DEFAULT 'emerald_pulse' CHECK (led_pattern IN ('emerald_pulse', 'gold_shimmer', 'triple_flash', 'stealth_off')),
  led_color text NOT NULL DEFAULT '#10b981',
  eink_model text NOT NULL DEFAULT '296x128_bwr' CHECK (eink_model IN ('296x128_bw', '296x128_bwr', '400x300_bw', '400x300_bwr')),
  is_lost boolean NOT NULL DEFAULT false,
  lost_message text,
  lost_reward_note text,
  lost_contact_hint text,
  lost_last_lat double precision,
  lost_last_lng double precision,
  lost_last_seen_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS card_hardware_profiles_code_idx ON public.card_hardware_profiles (card_code) WHERE card_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS card_hardware_profiles_lost_idx ON public.card_hardware_profiles (is_lost) WHERE is_lost = true;

CREATE TABLE IF NOT EXISTS public.lost_card_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_code text NOT NULL,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  finder_name text NOT NULL DEFAULT 'Anonymous finder',
  finder_phone text,
  message text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lost_card_reports_tenant_idx ON public.lost_card_reports (tenant_id, created_at DESC);

ALTER TABLE public.webauthn_passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webauthn_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_hardware_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_card_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.webauthn_passkeys, public.webauthn_challenges, public.card_hardware_profiles, public.lost_card_reports FROM anon, authenticated;
GRANT ALL ON public.webauthn_passkeys, public.webauthn_challenges, public.card_hardware_profiles, public.lost_card_reports TO service_role;
