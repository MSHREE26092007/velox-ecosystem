-- ============================================================================
-- Card links and entry check-in (central project, shared members).
--
-- profiles.links: the links a member shows on their card (social media, online
--   store, payment pages, maps and reviews, booking pages, documents), as a
--   list of {"label": ..., "url": ...} in the member's order. The server checks
--   each link; the database keeps the list a list, and at most 20 long.
-- profiles.tap_mode 'link': a tap opens one of those links (direct_redirect_url).
--
-- entry_passes: cards a member lets in at their door (a gym, office, club or
--   event), with the holder's name, an optional plan and an optional last day.
-- entry_logs: every card tapped at the member's check-in station, let in or not.
--   Rows keep the holder's name, so the log still reads after a pass is deleted.
--
-- Like the other member tables, only the server (service role) reads or writes
-- these rows, always for one member (tenant_id) at a time.
-- ============================================================================

alter table public.profiles
  add column if not exists links jsonb not null default '[]'::jsonb;

alter table public.profiles drop constraint if exists profiles_links_check;
alter table public.profiles add constraint profiles_links_check check (
  case
    when jsonb_typeof(links) = 'array' then jsonb_array_length(links) <= 20 and octet_length(links::text) <= 16384
    else false
  end
);

alter table public.profiles drop constraint if exists profiles_tap_mode_check;
alter table public.profiles add constraint profiles_tap_mode_check
  check (tap_mode in ('hub', 'linkedin', 'whatsapp', 'instagram', 'upi', 'link'));

-- ----------------------------------------------------------------------------
-- Entry passes and the entry log
-- ----------------------------------------------------------------------------
create table if not exists public.entry_passes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  card_uid text not null check (card_uid ~ '^[0-9A-Z:]{4,64}$'),
  holder_name text not null check (char_length(holder_name) between 2 and 120),
  holder_phone text check (holder_phone is null or holder_phone ~ '^[0-9+() -]{8,24}$'),
  plan text check (plan is null or char_length(plan) between 1 and 80),
  valid_until date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, card_uid)
);

create index if not exists entry_passes_tenant_name on public.entry_passes (tenant_id, holder_name);

drop trigger if exists trg_entry_passes_updated_at on public.entry_passes;
create trigger trg_entry_passes_updated_at
  before update on public.entry_passes
  for each row execute function public.set_updated_at();

create table if not exists public.entry_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  pass_id uuid references public.entry_passes (id) on delete set null,
  card_uid text not null check (card_uid ~ '^[0-9A-Z:]{4,64}$'),
  holder_name text check (holder_name is null or char_length(holder_name) between 1 and 120),
  allowed boolean not null,
  reason text not null check (reason in ('ok', 'unknown', 'paused', 'expired')),
  created_at timestamptz not null default now(),
  check (allowed = (reason = 'ok'))
);

create index if not exists entry_logs_tenant_time on public.entry_logs (tenant_id, created_at desc);
create index if not exists entry_logs_pass on public.entry_logs (pass_id);

alter table public.entry_passes enable row level security;
alter table public.entry_logs enable row level security;

revoke all on public.entry_passes, public.entry_logs from anon, authenticated;
grant all on public.entry_passes, public.entry_logs to service_role;

notify pgrst, 'reload schema';
