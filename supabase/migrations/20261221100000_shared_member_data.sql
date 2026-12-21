-- ============================================================================
-- VELOX CONNECT — SHARED MEMBER DATA (in the central project)
--
-- Members created in "shared" mode keep their card, catalog, leads, saved
-- contacts and wallets here instead of in a Supabase project of their own.
-- Every row carries tenant_id. The Velox server reaches these tables only with
-- the service key, through a client that adds the member's tenant_id to every
-- read, write, function call and file path (src/lib/platform/tenant-db.ts).
-- Browsers get no access: RLS is on with no policies and grants are revoked.
--
-- Members in "dedicated" mode keep using their own project
-- (supabase/tenant-migrations); nothing here touches them.
-- Safe to run more than once.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Which kind of database each member uses. Rows that existed before this
--    migration were created with their own project, so they become 'dedicated';
--    new members default to 'shared'.
-- ----------------------------------------------------------------------------
alter table public.tenants
  add column if not exists database_mode text not null default 'dedicated'
    check (database_mode in ('shared', 'dedicated'));
alter table public.tenants alter column database_mode set default 'shared';
grant select (database_mode) on public.tenants to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Member tables: the same columns as a member's own project, plus tenant_id
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  slug text not null unique,
  full_name text not null,
  business_name text,
  job_title text,
  bio text,
  avatar_url text,
  phone text,
  whatsapp_number text,
  email text,
  website_url text,
  linkedin_handle text,
  instagram_handle text,
  location text,
  industry text,
  card_uid text unique,
  tap_mode text not null default 'hub'
    check (tap_mode in ('hub', 'linkedin', 'whatsapp', 'instagram', 'upi')),
  direct_redirect_url text,
  upi_id text,
  catalog_pdf_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text,
  price numeric(12, 2) not null default 0 check (price >= 0),
  unit text,
  image_url text,
  sku text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_tenant_active on public.products (tenant_id, is_active, name);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  company_name text,
  catalog_url text,
  catalog_storage_path text,
  notes text,
  visitor_slug text,
  created_at timestamptz not null default now()
);

create index if not exists idx_connections_tenant_created on public.connections (tenant_id, created_at desc);

create table if not exists public.saved_contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  slug text,
  full_name text not null,
  business_name text,
  job_title text,
  phone text,
  email text,
  website_url text,
  location text,
  notes text,
  created_at timestamptz not null default now(),
  unique (tenant_id, owner_id, slug)
);

create index if not exists idx_saved_contacts_tenant_created on public.saved_contacts (tenant_id, created_at desc);

-- A customer's NFC card can hold a wallet at several shops, so card_uid is unique per member.
create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  card_uid text not null,
  holder_name text not null,
  holder_phone text,
  pin_hash text,
  balance numeric(10, 2) not null default 0.00 check (balance >= 0),
  status text not null default 'active' check (status in ('active', 'frozen')),
  created_at timestamptz not null default now(),
  unique (tenant_id, card_uid)
);

-- No "on delete restrict" here: deleting a member removes their whole ledger in one statement.
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  wallet_id uuid not null references public.wallets (id),
  merchant_id uuid not null references public.profiles (id),
  type text not null check (type in ('TOPUP', 'SPEND', 'REFUND')),
  amount numeric(10, 2) not null check (amount > 0),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_wallets_tenant_card on public.wallets (tenant_id, upper(card_uid));
create index if not exists idx_wallet_tx_tenant_created on public.wallet_transactions (tenant_id, created_at desc);
create index if not exists idx_wallet_tx_wallet_created on public.wallet_transactions (wallet_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 3. Wallet and search functions, scoped to one member by p_tenant_id
-- ----------------------------------------------------------------------------
create or replace function public.assert_member_merchant(p_tenant_id uuid, p_merchant_id uuid)
returns void
language plpgsql
stable
set search_path = public
as $$
begin
  if p_tenant_id is null or p_merchant_id is null
     or not exists (select 1 from public.profiles where id = p_merchant_id and tenant_id = p_tenant_id) then
    raise exception 'This workspace is not set up for payments.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.process_nfc_payment(
  p_tenant_id uuid,
  p_card_uid text,
  p_merchant_id uuid,
  p_amount numeric,
  p_note text default null
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_wallet record;
  v_new_balance numeric(10, 2);
  v_tx_id uuid;
  v_normalized_uid text;
begin
  perform public.assert_member_merchant(p_tenant_id, p_merchant_id);
  v_normalized_uid := upper(btrim(coalesce(p_card_uid, '')));

  if v_normalized_uid = '' then
    raise exception 'Invalid NFC card UID: card_uid cannot be empty.' using errcode = '22023';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Invalid payment amount: amount must be greater than zero.' using errcode = '22023';
  end if;

  select id, holder_name, balance, status
    into v_wallet
    from public.wallets
   where tenant_id = p_tenant_id
     and upper(card_uid) = v_normalized_uid
   for update;

  if not found then
    raise exception 'Unregistered NFC card (%). No Velox Pay wallet linked.', v_normalized_uid
      using errcode = 'P0002';
  end if;

  if v_wallet.status <> 'active' then
    raise exception 'Card is FROZEN for %. Payment declined.', v_wallet.holder_name
      using errcode = 'P0001';
  end if;

  if v_wallet.balance < p_amount then
    raise exception 'Insufficient wallet balance for % (Available: ₹%, Required: ₹%).',
      v_wallet.holder_name,
      to_char(v_wallet.balance, 'FM999999990.00'),
      to_char(p_amount, 'FM999999990.00')
      using errcode = 'P0001';
  end if;

  update public.wallets
     set balance = balance - p_amount
   where id = v_wallet.id
  returning balance into v_new_balance;

  insert into public.wallet_transactions (tenant_id, wallet_id, merchant_id, type, amount, note)
  values (p_tenant_id, v_wallet.id, p_merchant_id, 'SPEND', p_amount, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_tx_id;

  return jsonb_build_object(
    'success', true,
    'new_balance', v_new_balance,
    'holder_name', v_wallet.holder_name,
    'transaction_id', v_tx_id
  );
end;
$$;

create or replace function public.topup_wallet(
  p_tenant_id uuid,
  p_wallet_id uuid,
  p_merchant_id uuid,
  p_amount numeric,
  p_note text default null
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_wallet record;
  v_new_balance numeric(10, 2);
  v_tx_id uuid;
begin
  perform public.assert_member_merchant(p_tenant_id, p_merchant_id);

  if p_amount is null or p_amount <= 0 then
    raise exception 'Top-up amount must be greater than zero.' using errcode = '22023';
  end if;

  if p_amount > 100000 then
    raise exception 'Single top-up limit is ₹1,00,000.' using errcode = '22023';
  end if;

  select id, holder_name
    into v_wallet
    from public.wallets
   where id = p_wallet_id
     and tenant_id = p_tenant_id
   for update;

  if not found then
    raise exception 'Wallet not found.' using errcode = 'P0002';
  end if;

  update public.wallets
     set balance = balance + p_amount
   where id = p_wallet_id
  returning balance into v_new_balance;

  insert into public.wallet_transactions (tenant_id, wallet_id, merchant_id, type, amount, note)
  values (
    p_tenant_id,
    p_wallet_id,
    p_merchant_id,
    'TOPUP',
    p_amount,
    coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Wallet top-up')
  )
  returning id into v_tx_id;

  return jsonb_build_object(
    'success', true,
    'new_balance', v_new_balance,
    'holder_name', v_wallet.holder_name,
    'transaction_id', v_tx_id
  );
end;
$$;

create or replace function public.register_wallet(
  p_tenant_id uuid,
  p_card_uid text,
  p_holder_name text,
  p_holder_phone text,
  p_opening_balance numeric,
  p_merchant_id uuid
)
returns public.wallets
language plpgsql
set search_path = public
as $$
declare
  v_wallet public.wallets;
  v_opening numeric(10, 2) := coalesce(p_opening_balance, 0);
begin
  perform public.assert_member_merchant(p_tenant_id, p_merchant_id);

  if v_opening < 0 then
    raise exception 'Opening balance cannot be negative.' using errcode = '22023';
  end if;

  insert into public.wallets (tenant_id, card_uid, holder_name, holder_phone, balance, status)
  values (
    p_tenant_id,
    upper(btrim(p_card_uid)),
    btrim(p_holder_name),
    nullif(btrim(coalesce(p_holder_phone, '')), ''),
    v_opening,
    'active'
  )
  returning * into v_wallet;

  if v_opening > 0 then
    insert into public.wallet_transactions (tenant_id, wallet_id, merchant_id, type, amount, note)
    values (p_tenant_id, v_wallet.id, p_merchant_id, 'TOPUP', v_opening, 'Opening wallet balance');
  end if;

  return v_wallet;
end;
$$;

-- Every word of the query must appear in a row for it to match.
create or replace function public.search_workspace(
  p_tenant_id uuid,
  p_query text,
  p_limit integer default 20
)
returns jsonb
language sql
stable
set search_path = public
as $$
  with words as (
    select w.word
    from unnest(regexp_split_to_array(lower(btrim(coalesce(p_query, ''))), '\s+')) as w(word)
    where w.word <> ''
  ),
  settings as (
    select least(greatest(coalesce(p_limit, 20), 1), 100) as lim,
           exists (select 1 from words) and p_tenant_id is not null as has_words
  )
  select jsonb_build_object(
    'leads', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select c.*
        from public.connections c, settings s
        where s.has_words
          and c.tenant_id = p_tenant_id
          and not exists (
            select 1 from words
            where position(words.word in lower(concat_ws(' ',
              c.customer_name, c.customer_phone, c.customer_email, c.company_name,
              c.catalog_url, c.notes))) = 0
          )
        order by c.created_at desc
        limit (select lim from settings)
      ) r
    ), '[]'::jsonb),
    'saved_contacts', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select sc.*
        from public.saved_contacts sc, settings s
        where s.has_words
          and sc.tenant_id = p_tenant_id
          and not exists (
            select 1 from words
            where position(words.word in lower(concat_ws(' ',
              sc.slug, sc.full_name, sc.business_name, sc.job_title, sc.phone,
              sc.email, sc.location, sc.notes))) = 0
          )
        order by sc.created_at desc
        limit (select lim from settings)
      ) r
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.name)
      from (
        select p.*
        from public.products p, settings s
        where s.has_words
          and p.tenant_id = p_tenant_id
          and not exists (
            select 1 from words
            where position(words.word in lower(concat_ws(' ', p.name, p.sku, p.description, p.unit))) = 0
          )
        order by p.name
        limit (select lim from settings)
      ) r
    ), '[]'::jsonb),
    'wallets', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select w.*
        from public.wallets w, settings s
        where s.has_words
          and w.tenant_id = p_tenant_id
          and not exists (
            select 1 from words
            where position(words.word in lower(concat_ws(' ',
              w.holder_name, w.holder_phone, w.card_uid, w.status))) = 0
          )
        order by w.created_at desc
        limit (select lim from settings)
      ) r
    ), '[]'::jsonb),
    'transactions', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select t.*, jsonb_build_object('holder_name', w.holder_name, 'card_uid', w.card_uid) as wallets
        from public.wallet_transactions t
        join public.wallets w on w.id = t.wallet_id and w.tenant_id = p_tenant_id, settings s
        where s.has_words
          and t.tenant_id = p_tenant_id
          and not exists (
            select 1 from words
            where position(words.word in lower(concat_ws(' ',
              t.type, t.note, w.holder_name, w.card_uid))) = 0
          )
        order by t.created_at desc
        limit (select lim from settings)
      ) r
    ), '[]'::jsonb)
  );
$$;

-- ----------------------------------------------------------------------------
-- 4. Storage buckets: one path folder per member (<tenant_id>/...)
--    received-catalogs: private brochures from visitors (signed URLs only)
--    public-media:      avatars, product photos and public PDF catalogs
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('received-catalogs', 'received-catalogs', false, 15728640,
   array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
  ('public-media', 'public-media', true, 10485760,
   array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 5. Server-only access
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.connections enable row level security;
alter table public.saved_contacts enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;

revoke all on public.profiles, public.products, public.connections, public.saved_contacts,
  public.wallets, public.wallet_transactions
  from anon, authenticated;

grant all on public.profiles, public.products, public.connections, public.saved_contacts,
  public.wallets, public.wallet_transactions
  to service_role;

revoke execute on function public.assert_member_merchant(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.process_nfc_payment(uuid, text, uuid, numeric, text) from public, anon, authenticated;
revoke execute on function public.topup_wallet(uuid, uuid, uuid, numeric, text) from public, anon, authenticated;
revoke execute on function public.register_wallet(uuid, text, text, text, numeric, uuid) from public, anon, authenticated;
revoke execute on function public.search_workspace(uuid, text, integer) from public, anon, authenticated;

grant execute on function public.assert_member_merchant(uuid, uuid) to service_role;
grant execute on function public.process_nfc_payment(uuid, text, uuid, numeric, text) to service_role;
grant execute on function public.topup_wallet(uuid, uuid, uuid, numeric, text) to service_role;
grant execute on function public.register_wallet(uuid, text, text, text, numeric, uuid) to service_role;
grant execute on function public.search_workspace(uuid, text, integer) to service_role;

notify pgrst, 'reload schema';
