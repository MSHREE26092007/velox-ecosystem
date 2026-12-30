-- Email alerts for the site owner: new leads on their own cards, shop orders, card requests and messages.
--
-- The owner saves a Gmail app password on /owner/alerts. It is stored AES-256-GCM encrypted with
-- TENANT_SECRETS_KEY, like the access token in the same one-row table, which only the Velox server can read.

alter table public.platform_settings
  add column if not exists alert_email_enabled boolean not null default false,
  add column if not exists alert_email_from text,
  add column if not exists alert_email_to text,
  add column if not exists alert_email_password_ciphertext text,
  add column if not exists alert_email_last_sent_at timestamptz,
  add column if not exists alert_email_last_error text,
  add column if not exists alert_email_last_error_at timestamptz;
