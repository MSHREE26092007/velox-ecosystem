import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// The SQL every customer database runs, read from supabase/tenant-migrations.
// Files are applied in name order and recorded by name, so add new files
// (0002_..., 0003_...) instead of editing ones customers already have.

export interface TenantMigration {
  name: string;
  query: string;
}

const MIGRATIONS_DIR = path.join(process.cwd(), 'supabase', 'tenant-migrations');
const FILE_PATTERN = /^\d{4}_[a-z0-9_]+\.sql$/;

let loaded: Promise<TenantMigration[]> | null = null;

export function loadTenantMigrations(): Promise<TenantMigration[]> {
  loaded ??= (async () => {
    const files = (await readdir(MIGRATIONS_DIR)).filter((file) => FILE_PATTERN.test(file)).sort();
    if (files.length === 0) {
      throw new Error('No customer database migrations found in supabase/tenant-migrations.');
    }
    return Promise.all(
      files.map(async (file) => ({
        name: file.replace(/\.sql$/, ''),
        query: await readFile(path.join(MIGRATIONS_DIR, file), 'utf8'),
      }))
    );
  })().catch((error) => {
    loaded = null;
    throw error;
  });
  return loaded;
}

export async function latestTenantSchemaVersion(): Promise<string> {
  const migrations = await loadTenantMigrations();
  return migrations[migrations.length - 1].name;
}
