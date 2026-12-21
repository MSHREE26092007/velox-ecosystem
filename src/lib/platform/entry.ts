import { todayInIndia } from '@/lib/format';
import type { TenantDb } from '@/lib/platform/tenant-db';
import type { EntryReason } from '@/lib/validators/entry';
import type { EntryLog, EntryPass } from '@/types/velox';

// Entry check-in: a member's passes and the log of taps at their check-in station.
// Always used through getTenantDb, which keeps every read and write to that one member.

export const ENTRY_PASS_COLUMNS = 'id, card_uid, holder_name, holder_phone, plan, valid_until, is_active, created_at, updated_at';
export const ENTRY_LOG_COLUMNS = 'id, pass_id, card_uid, holder_name, allowed, reason, created_at';

export { todayInIndia };

/** When today began in India (India has no daylight saving: always UTC+05:30). */
export function startOfTodayInIndia(now = new Date()): string {
  return new Date(`${todayInIndia(now)}T00:00:00+05:30`).toISOString();
}

/** Whether a card gets in today. */
export function decideEntry(pass: Pick<EntryPass, 'is_active' | 'valid_until'> | null, today: string): EntryReason {
  if (!pass) return 'unknown';
  if (!pass.is_active) return 'paused';
  if (pass.valid_until && pass.valid_until < today) return 'expired';
  return 'ok';
}

function check<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Could not load ${what}: ${result.error.message}`);
  return result.data as T;
}

export async function loadEntryPasses(db: TenantDb): Promise<EntryPass[]> {
  return (check(
    await db.from('entry_passes').select(ENTRY_PASS_COLUMNS).order('holder_name', { ascending: true }).limit(5000),
    'entry passes'
  ) ?? []) as EntryPass[];
}

export async function loadEntryLogs(db: TenantDb, limit = 200): Promise<EntryLog[]> {
  return (check(
    await db.from('entry_logs').select(ENTRY_LOG_COLUMNS).order('created_at', { ascending: false }).limit(limit),
    'the entry log'
  ) ?? []) as EntryLog[];
}

/** People let in since midnight in India. */
export async function countEntriesToday(db: TenantDb): Promise<number> {
  const { count, error } = await db
    .from('entry_logs')
    .select('id', { count: 'exact', head: true })
    .eq('allowed', true)
    .gte('created_at', startOfTodayInIndia());
  if (error) throw new Error(`Could not count today's entries: ${error.message}`);
  return count ?? 0;
}
