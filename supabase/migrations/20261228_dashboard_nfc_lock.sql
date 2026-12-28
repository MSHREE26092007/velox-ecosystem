-- Dashboard NFC Tap-to-Unlock security lock:
-- Requires the member to tap their own physical Velox NFC card before /dashboard reveals or exports data.
-- Members without any linked NFC card remain accessible (anti-lockout) until their card UID / code is assigned.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS dashboard_nfc_lock_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE public.nfc_security_policy
  ADD COLUMN IF NOT EXISTS global_dashboard_nfc_lock boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS dashboard_unlock_minutes integer NOT NULL DEFAULT 15;
