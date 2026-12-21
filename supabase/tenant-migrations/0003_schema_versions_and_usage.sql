-- Velox member database, part 3: a record of which Velox setup files have run here, and a usage
-- summary (database size and stored files) that the Velox owner console reads.
--
-- Safe to run more than once. Every later setup file adds its own name to velox_schema_versions
-- at its end, so a database set up by pasting the SQL by hand reports its version too.

create table if not exists public.velox_schema_versions (
  name text primary key check (name ~ '^[0-9]{4}_[a-z0-9_]+$'),
  applied_at timestamptz not null default now()
);
alter table public.velox_schema_versions enable row level security;
revoke all on public.velox_schema_versions from anon, authenticated;
grant select, insert, update, delete on public.velox_schema_versions to service_role;

-- Sizes only: no names, no contents. Callable with the server key alone.
create or replace function public.velox_usage()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored_bytes bigint := 0;
  stored_files bigint := 0;
begin
  if to_regclass('storage.objects') is not null then
    execute 'select coalesce(sum(coalesce((metadata->>''size'')::bigint, 0)), 0), count(*)
               from storage.objects
              where bucket_id in (''public-media'', ''received-catalogs'')'
      into stored_bytes, stored_files;
  end if;
  return jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'file_bytes', stored_bytes,
    'file_count', stored_files
  );
end;
$$;
revoke all on function public.velox_usage() from public, anon, authenticated;
grant execute on function public.velox_usage() to service_role;

-- Record the earlier files only if their tables are really here.
insert into public.velox_schema_versions (name)
select v.name
from (values
  ('0001_velox_tenant', to_regclass('public.profiles') is not null),
  ('0002_card_links_and_entry_check_in', to_regclass('public.entry_passes') is not null),
  ('0003_schema_versions_and_usage', true)
) as v(name, present)
where v.present
on conflict (name) do nothing;

notify pgrst, 'reload schema';
