-- ============================================================================
-- Support inbox (central project).
--
-- site_settings: the owner's public contact details, shown on the Contact us
--   page. The owner fills them in on the owner console's Support page.
-- support_messages: what people send with the "Send us a message" form on the
--   Contact us page. Anyone can write one through the server; only the server
--   (service role) reads or changes these rows, and the owner reads them on the
--   owner console's Support page.
-- ============================================================================

create table if not exists public.site_settings (
  id boolean primary key default true check (id),
  business_address text check (business_address is null or char_length(business_address) between 5 and 300),
  support_email text check (support_email is null or char_length(support_email) between 5 and 254),
  support_phone text check (support_phone is null or support_phone ~ '^[0-9+() -]{8,20}$'),
  support_hours text check (support_hours is null or char_length(support_hours) between 3 and 80),
  grievance_officer text check (grievance_officer is null or char_length(grievance_officer) between 2 and 80),
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  topic text not null default 'other'
    check (topic in ('order', 'card', 'account', 'privacy', 'complaint', 'other')),
  name text not null check (char_length(name) between 2 and 80),
  email text check (email is null or char_length(email) between 5 and 254),
  phone text check (phone is null or phone ~ '^[0-9+() -]{8,20}$'),
  order_number text check (order_number is null or order_number ~ '^VC-[0-9]{4,10}$'),
  message text not null check (char_length(message) between 10 and 2000),
  -- The signed-in account that sent the message, if any.
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  -- There must be a way to reply.
  constraint support_messages_reply_to check (email is not null or phone is not null)
);

create index if not exists idx_support_messages_status on public.support_messages (status, created_at desc);

drop trigger if exists site_settings_updated_at on public.site_settings;
create trigger site_settings_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();
drop trigger if exists support_messages_updated_at on public.support_messages;
create trigger support_messages_updated_at before update on public.support_messages
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.site_settings, public.support_messages from anon, authenticated;
grant all on public.site_settings, public.support_messages to service_role;
