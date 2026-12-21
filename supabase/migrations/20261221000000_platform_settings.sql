-- Velox Connect control plane: settings the owner can save from the site.
--
-- The Supabase access token that creates each member's database can be pasted on the
-- site's /setup page instead of being added to the hosting settings. It is stored here
-- AES-256-GCM encrypted with TENANT_SECRETS_KEY, like the members' database keys.
-- One row only. Only the Velox server (service role) can read or write it.

create table if not exists public.platform_settings (
  id boolean primary key default true check (id),
  management_token_ciphertext text,
  management_token_set_at timestamptz,
  management_token_set_by text,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;
grant all on public.platform_settings to service_role;
