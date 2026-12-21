import { NextResponse } from 'next/server';
import { csvCell } from '@/lib/csv';
import { formatDate, formatTime } from '@/lib/format';
import { loadEntryLogs } from '@/lib/platform/entry';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import type { EntryLog } from '@/types/velox';

export const dynamic = 'force-dynamic';

const REASON_TEXT: Record<EntryLog['reason'], string> = {
  ok: 'Let in',
  unknown: 'No pass for this card',
  paused: 'Pass paused',
  expired: 'Pass ended',
};

/** The check-in station's entry log as CSV (newest first), for attendance records. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ error: 'Your workspace is not ready yet.' }, { status: 409 });
  }

  const entries = await loadEntryLogs(getTenantDb(tenant), 10000);
  const rows = [
    ['date', 'time', 'name', 'card_number', 'let_in', 'result'].map(csvCell).join(','),
    ...entries.map((entry) =>
      [
        formatDate(entry.created_at),
        formatTime(entry.created_at),
        entry.holder_name ?? '',
        entry.card_uid,
        entry.allowed ? 'yes' : 'no',
        REASON_TEXT[entry.reason],
      ]
        .map(csvCell)
        .join(',')
    ),
  ];
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(`${rows.join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="velox-entries-${tenant.slug}-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
