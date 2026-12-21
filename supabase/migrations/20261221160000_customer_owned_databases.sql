-- Customer-owned databases.
--
-- A member's card data can live in a Supabase project that belongs to the member (in their own
-- Supabase account), connected by the Velox owner from the owner console. This project then keeps
-- only the member list: account details, the card details the owner records (card model and the
-- date it was given), usage figures, and the database address with its key encrypted, so the site
-- can show the member's card.
--
-- Safe to run more than once.

alter table public.tenants
  add column if not exists database_owner text not null default 'velox',
  add column if not exists card_model text,
  add column if not exists card_given_on date,
  add column if not exists owner_note text,
  add column if not exists usage_database_bytes bigint,
  add column if not exists usage_file_bytes bigint,
  add column if not exists usage_file_count integer,
  add column if not exists usage_checked_at timestamptz,
  add column if not exists database_check_error text;

alter table public.tenants drop constraint if exists tenants_database_owner_check;
alter table public.tenants add constraint tenants_database_owner_check
  check (database_owner in ('velox', 'customer'));

-- A member's own database is always reached the way a separate database is.
alter table public.tenants drop constraint if exists tenants_customer_database_check;
alter table public.tenants add constraint tenants_customer_database_check
  check (database_owner = 'velox' or database_mode = 'dedicated');

alter table public.tenants drop constraint if exists tenants_card_details_check;
alter table public.tenants add constraint tenants_card_details_check check (
  (card_model is null or char_length(card_model) between 1 and 80)
  and (owner_note is null or char_length(owner_note) <= 500)
  and (card_given_on is null or card_given_on between date '2020-01-01' and date '2100-12-31')
);

alter table public.tenants drop constraint if exists tenants_usage_check;
alter table public.tenants add constraint tenants_usage_check check (
  coalesce(usage_database_bytes, 0) >= 0
  and coalesce(usage_file_bytes, 0) >= 0
  and coalesce(usage_file_count, 0) >= 0
  and (database_check_error is null or char_length(database_check_error) <= 300)
);

-- New state: the member signed up and waits for the owner to connect their own database.
alter table public.tenants drop constraint if exists tenants_provisioning_state_check;
alter table public.tenants add constraint tenants_provisioning_state_check check (provisioning_state in (
  'pending',
  'creating_project',
  'waiting_for_project',
  'applying_schema',
  'storing_keys',
  'seeding',
  'active',
  'failed',
  'suspended',
  'waiting_for_owner'
));

-- The owner can also find members by card model or note. Members never see these columns: they are
-- not in the column list granted to signed-in users.
create or replace function public.tenants_before_write()
returns trigger
language plpgsql
as $$
begin
  new.slug := lower(btrim(new.slug));
  new.card_uid := nullif(upper(btrim(coalesce(new.card_uid, ''))), '');
  new.card_model := nullif(btrim(coalesce(new.card_model, '')), '');
  new.owner_note := nullif(btrim(coalesce(new.owner_note, '')), '');
  new.search_blob := lower(concat_ws(' ',
    new.slug, new.full_name, new.business_name, new.job_title, new.owner_email,
    new.phone, new.card_uid, new.project_ref, new.provisioning_state, new.card_model, new.owner_note));
  new.updated_at := now();
  return new;
end;
$$;

-- Stored file sizes of one member in the shared database (their files sit under a folder named
-- after their member id). Sizes only. Server key only.
create or replace function public.tenant_file_usage(p_tenant_id uuid)
returns table (file_bytes bigint, file_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if to_regclass('storage.objects') is null then
    return query select 0::bigint, 0::bigint;
    return;
  end if;
  return query execute
    'select coalesce(sum(coalesce((metadata->>''size'')::bigint, 0)), 0)::bigint, count(*)::bigint
       from storage.objects
      where bucket_id in (''public-media'', ''received-catalogs'')
        and name like $1'
    using p_tenant_id::text || '/%';
end;
$$;
revoke all on function public.tenant_file_usage(uuid) from public, anon, authenticated;
grant execute on function public.tenant_file_usage(uuid) to service_role;

notify pgrst, 'reload schema';
