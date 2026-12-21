-- ============================================================================
-- Pre-written cards (central project).
--
-- Velox writes blank NFC cards in bulk with a short link, <site>/t/<code>, before
-- anyone owns them. The first member to activate a code links that card to their
-- card page; after that, a tap on the card opens their page. Codes use 8 letters
-- and digits without look-alikes (no I, L, O, 0 or 1).
-- ============================================================================

create table if not exists public.card_codes (
  code text primary key check (code ~ '^[A-HJKMNP-Z2-9]{8}$'),
  batch text not null default '' check (char_length(batch) <= 60),
  tenant_id uuid references public.tenants (id) on delete set null,
  label text check (label is null or char_length(label) between 1 and 40),
  chip_uid text check (chip_uid is null or chip_uid ~ '^[0-9A-F:]{8,40}$'),
  created_at timestamptz not null default now(),
  written_at timestamptz,
  claimed_at timestamptz,
  disabled_at timestamptz
);

create index if not exists idx_card_codes_tenant on public.card_codes (tenant_id, claimed_at desc) where tenant_id is not null;
create index if not exists idx_card_codes_batch on public.card_codes (batch, created_at desc);

alter table public.card_codes enable row level security;
revoke all on public.card_codes from anon, authenticated;
grant all on public.card_codes to service_role;

-- Links an unclaimed, switched-on code to a member. Returns one of: claimed,
-- already_yours, taken, disabled, not_found, limit (too many cards already).
create or replace function public.claim_card_code(p_code text, p_tenant_id uuid, p_max_cards integer default 25)
returns text
language plpgsql
set search_path = public
as $$
declare
  v public.card_codes%rowtype;
begin
  select * into v from public.card_codes where code = p_code for update;
  if not found then
    return 'not_found';
  end if;
  if v.tenant_id = p_tenant_id then
    return 'already_yours';
  end if;
  if v.tenant_id is not null then
    return 'taken';
  end if;
  if v.disabled_at is not null then
    return 'disabled';
  end if;
  if (select count(*) from public.card_codes where tenant_id = p_tenant_id) >= p_max_cards then
    return 'limit';
  end if;
  update public.card_codes
     set tenant_id = p_tenant_id, claimed_at = now()
   where code = p_code;
  return 'claimed';
end;
$$;

revoke execute on function public.claim_card_code(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_card_code(text, uuid, integer) to service_role;

notify pgrst, 'reload schema';
