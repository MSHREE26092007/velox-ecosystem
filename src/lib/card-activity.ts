/** What a visitor did on a card, by the kind of notice it gave the card's owner. */
const VISITOR_KINDS: Record<string, [one: string, many: string]> = {
  lead: ['shared details', 'shared details'],
  requirement: ['requirement', 'requirements'],
  booking: ['meeting request', 'meeting requests'],
  callback: ['callback', 'callbacks'],
  handshake: ['handshake', 'handshakes'],
  appreciation: ['appreciation', 'appreciations'],
  waitlist: ['waitlist sign-up', 'waitlist sign-ups'],
  waiting_room: ['queue token', 'queue tokens'],
  service_ticket: ['support ticket', 'support tickets'],
  location: ['location shared', 'locations shared'],
  id_request: ['ID request', 'ID requests'],
  quote_accepted: ['quote accepted', 'quotes accepted'],
  lost_card_found: ['found-card notice', 'found-card notices'],
};
export const VISITOR_MESSAGE_KINDS = Object.keys(VISITOR_KINDS);

const indiaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });

export type CardActivityInput = {
  cards: Array<{ id: string; full_name: string; slug: string }>;
  views: Array<{ tenant_id: string; day: string; views: number; nfc_taps: number }>;
  messages: Array<{ tenant_id: string; kind: string; created_at: string }>;
};
export type CardActivityRow = {
  id: string;
  full_name: string;
  slug: string;
  views: number;
  taps: number;
  messages: number;
  /** "2 callbacks", most frequent first. Never who sent them. */
  kinds: string[];
  /** The last day something happened, in India, as YYYY-MM-DD. */
  lastDay: string;
};
export type CardActivity = { totals: { views: number; taps: number; messages: number }; cards: CardActivityRow[] };

/** Adds up what happened on each card. It counts messages and never says who sent them. */
export function summarizeCardActivity({ cards, views, messages }: CardActivityInput): CardActivity {
  const rows = new Map(
    cards.map((card) => [card.id, { ...card, views: 0, taps: 0, messages: 0, counts: new Map<string, number>(), lastDay: '' }])
  );
  for (const item of views) {
    const row = rows.get(item.tenant_id);
    if (!row) continue;
    row.views += item.views;
    row.taps += item.nfc_taps;
    if (item.day > row.lastDay) row.lastDay = item.day;
  }
  for (const item of messages) {
    const row = rows.get(item.tenant_id);
    if (!row || !(item.kind in VISITOR_KINDS)) continue;
    row.messages += 1;
    row.counts.set(item.kind, (row.counts.get(item.kind) ?? 0) + 1);
    const day = indiaDay.format(new Date(item.created_at));
    if (day > row.lastDay) row.lastDay = day;
  }
  const active = [...rows.values()]
    .filter((row) => row.lastDay)
    .sort((a, b) => b.lastDay.localeCompare(a.lastDay) || b.messages - a.messages || b.views - a.views)
    .map(({ counts, ...row }) => ({
      ...row,
      kinds: [...counts].sort((a, b) => b[1] - a[1]).map(([kind, count]) => `${count} ${VISITOR_KINDS[kind][count === 1 ? 0 : 1]}`),
    }));
  const total = (key: 'views' | 'taps' | 'messages') => active.reduce((sum, row) => sum + row[key], 0);
  return { totals: { views: total('views'), taps: total('taps'), messages: total('messages') }, cards: active };
}
