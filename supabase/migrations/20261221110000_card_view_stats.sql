-- ============================================================================
-- Card view and tap counts (central project, every member).
--
-- Only daily totals are kept: no IP address, device or visitor details. A view is
-- counted when someone opens a member's card page; it is marked as an NFC tap when
-- the link came from a Velox card (?src=nfc) and as a QR scan for ?src=qr.
-- Days follow India time.
-- ============================================================================

create table if not exists public.card_view_stats (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  day date not null,
  views integer not null default 0 check (views >= 0),
  nfc_taps integer not null default 0 check (nfc_taps >= 0),
  qr_scans integer not null default 0 check (qr_scans >= 0),
  primary key (tenant_id, day)
);

alter table public.card_view_stats enable row level security;
revoke all on public.card_view_stats from anon, authenticated;
grant all on public.card_view_stats to service_role;

create or replace function public.record_card_view(p_tenant_id uuid, p_source text default null)
returns void
language sql
set search_path = public
as $$
  insert into public.card_view_stats as s (tenant_id, day, views, nfc_taps, qr_scans)
  values (
    p_tenant_id,
    (now() at time zone 'Asia/Kolkata')::date,
    1,
    case when p_source = 'nfc' then 1 else 0 end,
    case when p_source = 'qr' then 1 else 0 end
  )
  on conflict (tenant_id, day) do update
    set views = s.views + 1,
        nfc_taps = s.nfc_taps + excluded.nfc_taps,
        qr_scans = s.qr_scans + excluded.qr_scans;
$$;

revoke execute on function public.record_card_view(uuid, text) from public, anon, authenticated;
grant execute on function public.record_card_view(uuid, text) to service_role;

notify pgrst, 'reload schema';
