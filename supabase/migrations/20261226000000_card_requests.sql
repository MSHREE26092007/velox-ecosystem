-- Velox Connect — card requests sent from /request and reviewed in /owner/requests.
-- The live database already has this table, so everything here is safe to run again.

create table if not exists public.card_requests (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  full_name text not null check (char_length(full_name) between 2 and 120),
  business_name text,
  job_title text,
  phone text not null check (char_length(phone) between 7 and 30),
  whatsapp_number text,
  owner_email text not null,
  contact_email text,
  bio text,
  location text,
  industry text,
  upi_id text,
  website_url text,
  catalog_pdf_url text,
  linkedin_handle text,
  instagram_handle text,
  links jsonb not null default '[]'::jsonb
    check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 20 and octet_length(links::text) <= 16384),
  requested_slug text not null
    check (requested_slug ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$' and char_length(requested_slug) between 2 and 18),
  notes text,
  source text not null default 'request-portal',
  ip_hash text,
  tenant_id uuid references public.tenants(id) on delete set null,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists card_requests_status_created_idx on public.card_requests (status, created_at desc);
create index if not exists card_requests_slug_pending_idx on public.card_requests (requested_slug) where status = 'pending';
create index if not exists card_requests_email_idx on public.card_requests (lower(owner_email), created_at desc);
create index if not exists card_requests_ip_hash_idx on public.card_requests (ip_hash, created_at desc) where ip_hash is not null;

alter table public.card_requests enable row level security;
revoke all on public.card_requests from anon, authenticated;
grant all on public.card_requests to service_role;
