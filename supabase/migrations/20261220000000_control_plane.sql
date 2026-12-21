-- ============================================================================
-- VELOX CONNECT — CONTROL PLANE (the one central Supabase project)
-- Organization: SHREE GROUPS
--
-- Holds:   accounts (Supabase Auth), the registry of every customer's OWN
--          Supabase project, platform admins, and the public founder directory.
-- Not here: customer data. Profiles, products, leads, saved contacts and
--          wallets live in each customer's own project, created by the Velox
--          provisioner from supabase/tenant-migrations/.
--
-- Apply to the central project with `supabase db push` or the SQL editor.
-- All writes come from the Velox server with the service role; browsers only
-- ever read what the policies below allow.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Platform admins (you and your support staff)
--    Grant access with:
--      insert into public.platform_admins (user_id)
--      select id from auth.users where email = 'you@yourcompany.com';
-- ----------------------------------------------------------------------------
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

drop policy if exists "Admins can see their own admin row" on public.platform_admins;
create policy "Admins can see their own admin row"
  on public.platform_admins
  for select
  to authenticated
  using (user_id = auth.uid());

revoke all on public.platform_admins from anon, authenticated;
grant select on public.platform_admins to authenticated;
grant all on public.platform_admins to service_role;

-- True when the signed-in user is a platform admin (used by the policies below).
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid());
$$;

revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Tenants: one row per Velox Connect customer, pointing at their own project
-- ----------------------------------------------------------------------------
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users (id) on delete restrict,
  owner_email text not null,
  slug text not null unique
    check (slug ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$' and char_length(slug) between 2 and 18),
  full_name text not null check (char_length(full_name) between 2 and 120),
  business_name text,
  job_title text,
  phone text,
  card_uid text unique,

  -- The customer's own Supabase project
  project_ref text unique,
  project_name text,
  project_region text not null default 'ap-south-1',
  project_status text,
  project_url text,
  publishable_key text,
  secret_key_ciphertext text,
  schema_version text,

  provisioning_state text not null default 'pending'
    check (provisioning_state in (
      'pending',
      'creating_project',
      'waiting_for_project',
      'applying_schema',
      'storing_keys',
      'seeding',
      'active',
      'failed',
      'suspended'
    )),
  provisioning_error text,
  provisioning_attempts integer not null default 0,
  provisioning_lock_until timestamptz,

  search_blob text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  activated_at timestamptz
);

create index if not exists idx_tenants_state on public.tenants (provisioning_state);
create index if not exists idx_tenants_created on public.tenants (created_at desc);

create or replace function public.tenants_before_write()
returns trigger
language plpgsql
as $$
begin
  new.slug := lower(btrim(new.slug));
  new.card_uid := nullif(upper(btrim(coalesce(new.card_uid, ''))), '');
  new.search_blob := lower(concat_ws(' ',
    new.slug, new.full_name, new.business_name, new.job_title, new.owner_email,
    new.phone, new.card_uid, new.project_ref, new.provisioning_state));
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_tenants_before_write on public.tenants;
create trigger trg_tenants_before_write
  before insert or update on public.tenants
  for each row execute function public.tenants_before_write();

alter table public.tenants enable row level security;

drop policy if exists "Owners can read their own tenant" on public.tenants;
create policy "Owners can read their own tenant"
  on public.tenants
  for select
  to authenticated
  using (owner_user_id = auth.uid());

drop policy if exists "Platform admins can read every tenant" on public.tenants;
create policy "Platform admins can read every tenant"
  on public.tenants
  for select
  to authenticated
  using (public.is_platform_admin());

-- Browsers never see the encrypted key or the provisioning lease, and never write.
revoke all on public.tenants from anon, authenticated;
grant select (
  id, owner_user_id, owner_email, slug, full_name, business_name, job_title, phone,
  card_uid, project_ref, project_name, project_region, project_status, project_url,
  publishable_key, schema_version, provisioning_state, provisioning_error,
  provisioning_attempts, created_at, updated_at, activated_at
) on public.tenants to authenticated;
grant all on public.tenants to service_role;

-- Lease so only one request advances a tenant's provisioning at a time.
create or replace function public.claim_tenant_provisioning(
  p_tenant_id uuid,
  p_lease_seconds integer default 45
)
returns setof public.tenants
language sql
volatile
security definer
set search_path = public
as $$
  update public.tenants
     set provisioning_lock_until = now() + make_interval(secs => greatest(coalesce(p_lease_seconds, 45), 5))
   where id = p_tenant_id
     and (provisioning_lock_until is null or provisioning_lock_until < now())
  returning *;
$$;

-- Owner console search: every word must appear somewhere in the tenant row.
create or replace function public.search_tenants(
  p_query text default '',
  p_limit integer default 50
)
returns setof public.tenants
language sql
stable
security definer
set search_path = public
as $$
  select t.*
  from public.tenants t
  where not exists (
    select 1
    from unnest(regexp_split_to_array(lower(btrim(coalesce(p_query, ''))), '\s+')) as w(word)
    where w.word <> '' and position(w.word in t.search_blob) = 0
  )
  order by t.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

revoke execute on function public.claim_tenant_provisioning(uuid, integer) from public, anon, authenticated;
revoke execute on function public.search_tenants(text, integer) from public, anon, authenticated;
grant execute on function public.claim_tenant_provisioning(uuid, integer) to service_role;
grant execute on function public.search_tenants(text, integer) to service_role;

-- ----------------------------------------------------------------------------
-- 3. Founder directory: opt-in public listings, searchable by anyone
-- ----------------------------------------------------------------------------
create table if not exists public.directory_listings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  slug text not null unique,
  full_name text not null,
  business_name text,
  job_title text,
  industry text,
  city text,
  bio text,
  avatar_url text,
  tags text[] not null default '{}',
  is_listed boolean not null default false,
  search_blob text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_directory_listed on public.directory_listings (is_listed, updated_at desc);

create or replace function public.directory_before_write()
returns trigger
language plpgsql
as $$
begin
  new.search_blob := lower(concat_ws(' ',
    new.slug, new.full_name, new.business_name, new.job_title, new.industry,
    new.city, new.bio, array_to_string(new.tags, ' ')));
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_directory_before_write on public.directory_listings;
create trigger trg_directory_before_write
  before insert or update on public.directory_listings
  for each row execute function public.directory_before_write();

-- Browsers never read this table directly: the public way in is
-- search_directory(), which also hides members whose workspace is suspended.
alter table public.directory_listings enable row level security;
revoke all on public.directory_listings from anon, authenticated;
grant all on public.directory_listings to service_role;

create or replace function public.search_directory(
  p_query text default '',
  p_limit integer default 30
)
returns setof public.directory_listings
language sql
stable
security definer
set search_path = public
as $$
  select d.*
  from public.directory_listings d
  join public.tenants t on t.id = d.tenant_id
  where d.is_listed
    and t.provisioning_state = 'active'
    and not exists (
      select 1
      from unnest(regexp_split_to_array(lower(btrim(coalesce(p_query, ''))), '\s+')) as w(word)
      where w.word <> '' and position(w.word in d.search_blob) = 0
    )
  order by d.updated_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

grant execute on function public.search_directory(text, integer) to anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Support access log: every time Velox staff search inside a customer's
--    own database from the owner console, it is recorded here.
-- ----------------------------------------------------------------------------
create table if not exists public.support_access_log (
  id bigint generated always as identity primary key,
  admin_user_id uuid not null references auth.users (id) on delete restrict,
  tenant_id uuid references public.tenants (id) on delete set null,
  action text not null check (char_length(action) between 1 and 60),
  query text check (char_length(query) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists idx_support_access_created on public.support_access_log (created_at desc);
create index if not exists idx_support_access_tenant on public.support_access_log (tenant_id, created_at desc);

alter table public.support_access_log enable row level security;
revoke all on public.support_access_log from anon, authenticated;
grant all on public.support_access_log to service_role;
