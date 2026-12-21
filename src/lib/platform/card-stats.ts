import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

// Card views, NFC taps and QR scans per member and day (India time). Only daily
// totals are stored: nothing about the visitor.

export type CardViewSource = 'nfc' | 'qr' | null;

export interface CardStats {
  today: number;
  last7: number;
  last30: number;
  nfc30: number;
  qr30: number;
  /** Views per day for the last 14 days, oldest first. */
  daily: Array<{ day: string; views: number }>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 330 * 60 * 1000;

// Link previews, search engines and scripts are not people opening a card.
const NOT_A_PERSON =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|skype|discord|slack|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|go-http|java\/|okhttp|axios|node-fetch|undici|postman/i;

export function cardViewSource(value: unknown): CardViewSource {
  return value === 'nfc' || value === 'qr' ? value : null;
}

/** False for prefetches, link previews and bots. */
export function isCountableView(headerList: Headers): boolean {
  if (headerList.get('next-router-prefetch') || headerList.get('next-router-state-tree')) return false;
  const purpose = `${headerList.get('purpose') ?? ''} ${headerList.get('sec-purpose') ?? ''}`.toLowerCase();
  if (purpose.includes('prefetch') || purpose.includes('prerender')) return false;
  // Every phone and desktop browser starts its user agent with "Mozilla/"; scripts and tools do not.
  const agent = headerList.get('user-agent') ?? '';
  return agent.startsWith('Mozilla/') && !NOT_A_PERSON.test(agent);
}

export async function recordCardView(tenantId: string, source: CardViewSource): Promise<void> {
  try {
    const { error } = await getControlPlaneAdmin().rpc('record_card_view', { p_tenant_id: tenantId, p_source: source });
    if (error) console.error('[velox] could not count a card view:', error.message);
  } catch (error) {
    console.error('[velox] could not count a card view:', error instanceof Error ? error.message : error);
  }
}

/** A date as YYYY-MM-DD in India time, `daysAgo` days before today. */
export function indiaDay(daysAgo = 0, now = Date.now()): string {
  return new Date(now + IST_OFFSET_MS - daysAgo * DAY_MS).toISOString().slice(0, 10);
}

export async function loadCardStats(tenantId: string): Promise<CardStats> {
  const since = indiaDay(29);
  const { data, error } = await getControlPlaneAdmin()
    .from('card_view_stats')
    .select('day, views, nfc_taps, qr_scans')
    .eq('tenant_id', tenantId)
    .gte('day', since)
    .order('day', { ascending: true });
  if (error) throw new Error(`Could not load card stats: ${error.message}`);

  const rows = (data ?? []) as Array<{ day: string; views: number; nfc_taps: number; qr_scans: number }>;
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const sumSince = (days: number, pick: (row: (typeof rows)[number]) => number) => {
    const from = indiaDay(days - 1);
    return rows.filter((row) => row.day >= from).reduce((total, row) => total + pick(row), 0);
  };

  return {
    today: byDay.get(indiaDay(0))?.views ?? 0,
    last7: sumSince(7, (row) => row.views),
    last30: sumSince(30, (row) => row.views),
    nfc30: sumSince(30, (row) => row.nfc_taps),
    qr30: sumSince(30, (row) => row.qr_scans),
    daily: Array.from({ length: 14 }, (_, index) => {
      const day = indiaDay(13 - index);
      return { day, views: byDay.get(day)?.views ?? 0 };
    }),
  };
}
