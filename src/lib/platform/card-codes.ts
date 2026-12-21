import { randomInt } from 'node:crypto';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { CARD_CODE_ALPHABET } from '@/lib/validators/velox';

// Pre-written cards. Velox writes blank NFC cards with <site>/t/<code> before
// anyone owns them; the member who activates a code links that card to their
// card page. Stored in the central project (card_codes).

export const PENDING_CARD_COOKIE = 'velox_pending_card';
export const MAX_CARDS_PER_MEMBER = 25;
export const MAX_BATCH_SIZE = 500;

export type CardCodeStatus = 'new' | 'written' | 'linked' | 'off';

export interface CardCode {
  code: string;
  batch: string;
  tenant_id: string | null;
  label: string | null;
  chip_uid: string | null;
  created_at: string;
  written_at: string | null;
  claimed_at: string | null;
  disabled_at: string | null;
}

export interface CardCodeWithMember extends CardCode {
  member_slug: string | null;
  member_name: string | null;
}

export type ClaimResult = 'claimed' | 'already_yours' | 'taken' | 'disabled' | 'not_found' | 'limit';

const CODE_COLUMNS = 'code, batch, tenant_id, label, chip_uid, created_at, written_at, claimed_at, disabled_at';

export function cardCodeStatus(card: Pick<CardCode, 'tenant_id' | 'written_at' | 'disabled_at'>): CardCodeStatus {
  if (card.disabled_at) return 'off';
  if (card.tenant_id) return 'linked';
  return card.written_at ? 'written' : 'new';
}

export function claimMessage(result: ClaimResult): string {
  switch (result) {
    case 'claimed':
      return 'Card linked. A tap on it now opens your card page.';
    case 'already_yours':
      return 'This card is already linked to your card page.';
    case 'taken':
      return 'This card is already linked to another member. Check the code, or contact Velox support.';
    case 'disabled':
      return 'This card has been switched off. Contact Velox support.';
    case 'limit':
      return `You can link up to ${MAX_CARDS_PER_MEMBER} cards. Remove one first, or contact Velox support.`;
    default:
      return 'We could not find that card code. Check the 8 characters printed on your card.';
  }
}

function generateCode(): string {
  let code = '';
  for (let i = 0; i < 8; i += 1) code += CARD_CODE_ALPHABET[randomInt(CARD_CODE_ALPHABET.length)];
  return code;
}

/** Creates `count` new codes in one batch (retrying the rare clash with an existing code). */
export async function createCardBatch(batch: string, count: number): Promise<string[]> {
  const admin = getControlPlaneAdmin();
  const created: string[] = [];
  for (let attempt = 0; attempt < 5 && created.length < count; attempt += 1) {
    const wanted = new Set<string>();
    while (wanted.size < count - created.length) wanted.add(generateCode());
    const { data, error } = await admin
      .from('card_codes')
      .upsert(
        [...wanted].map((code) => ({ code, batch })),
        { onConflict: 'code', ignoreDuplicates: true }
      )
      .select('code');
    if (error) throw new Error(`Could not create card codes: ${error.message}`);
    created.push(...((data ?? []) as Array<{ code: string }>).map((row) => row.code));
  }
  if (created.length < count) throw new Error('Could not create enough unique card codes. Please try again.');
  return created;
}

export async function getCardCode(code: string): Promise<CardCodeWithMember | null> {
  const admin = getControlPlaneAdmin();
  const { data, error } = await admin.from('card_codes').select(CODE_COLUMNS).eq('code', code).maybeSingle();
  if (error) throw new Error(`Could not look up the card: ${error.message}`);
  if (!data) return null;
  const card = data as CardCode;
  if (!card.tenant_id) return { ...card, member_slug: null, member_name: null };
  const { data: tenant, error: tenantError } = await admin
    .from('tenants')
    .select('slug, full_name')
    .eq('id', card.tenant_id)
    .maybeSingle();
  if (tenantError) throw new Error(`Could not look up the card: ${tenantError.message}`);
  return { ...card, member_slug: tenant?.slug ?? null, member_name: tenant?.full_name ?? null };
}

export async function claimCardCode(code: string, tenantId: string): Promise<ClaimResult> {
  const { data, error } = await getControlPlaneAdmin().rpc('claim_card_code', {
    p_code: code,
    p_tenant_id: tenantId,
    p_max_cards: MAX_CARDS_PER_MEMBER,
  });
  if (error) throw new Error(`Could not link the card: ${error.message}`);
  return data as ClaimResult;
}

export async function listMemberCards(tenantId: string): Promise<CardCode[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_codes')
    .select(CODE_COLUMNS)
    .eq('tenant_id', tenantId)
    .order('claimed_at', { ascending: false });
  if (error) throw new Error(`Could not load your cards: ${error.message}`);
  return (data ?? []) as CardCode[];
}

/** Switches one of the member's own cards off (lost card) or back on. */
export async function setMemberCardOff(code: string, tenantId: string, off: boolean): Promise<boolean> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_codes')
    .update({ disabled_at: off ? new Date().toISOString() : null })
    .eq('code', code)
    .eq('tenant_id', tenantId)
    .select('code');
  if (error) throw new Error(`Could not update the card: ${error.message}`);
  return (data ?? []).length === 1;
}

export async function setMemberCardLabel(code: string, tenantId: string, label: string | null): Promise<boolean> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_codes')
    .update({ label })
    .eq('code', code)
    .eq('tenant_id', tenantId)
    .select('code');
  if (error) throw new Error(`Could not rename the card: ${error.message}`);
  return (data ?? []).length === 1;
}

// ---------------------------------------------------------------------------
// Owner console
// ---------------------------------------------------------------------------

export interface CardCodeFilter {
  batch?: string;
  status?: CardCodeStatus;
  limit?: number;
}

export async function listCardCodes(filter: CardCodeFilter = {}): Promise<CardCodeWithMember[]> {
  const admin = getControlPlaneAdmin();
  let query = admin.from('card_codes').select(CODE_COLUMNS);
  if (filter.batch !== undefined) query = query.eq('batch', filter.batch);
  if (filter.status === 'off') query = query.not('disabled_at', 'is', null);
  if (filter.status === 'linked') query = query.is('disabled_at', null).not('tenant_id', 'is', null);
  if (filter.status === 'written') query = query.is('disabled_at', null).is('tenant_id', null).not('written_at', 'is', null);
  if (filter.status === 'new') query = query.is('disabled_at', null).is('tenant_id', null).is('written_at', null);
  const { data, error } = await query.order('created_at', { ascending: false }).order('code').limit(filter.limit ?? 200);
  if (error) throw new Error(`Could not load card codes: ${error.message}`);
  const cards = (data ?? []) as CardCode[];

  const tenantIds = [...new Set(cards.map((card) => card.tenant_id).filter((id): id is string => Boolean(id)))];
  const members = new Map<string, { slug: string; full_name: string }>();
  if (tenantIds.length) {
    const { data: tenants, error: tenantError } = await admin.from('tenants').select('id, slug, full_name').in('id', tenantIds);
    if (tenantError) throw new Error(`Could not load card owners: ${tenantError.message}`);
    for (const tenant of (tenants ?? []) as Array<{ id: string; slug: string; full_name: string }>) members.set(tenant.id, tenant);
  }
  return cards.map((card) => ({
    ...card,
    member_slug: card.tenant_id ? members.get(card.tenant_id)?.slug ?? null : null,
    member_name: card.tenant_id ? members.get(card.tenant_id)?.full_name ?? null : null,
  }));
}

/** Batch names with their counts, newest batch first. */
export async function cardBatches(): Promise<Array<{ batch: string; total: number; written: number; linked: number; off: number; created_at: string }>> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_codes')
    .select('batch, tenant_id, written_at, disabled_at, created_at')
    .order('created_at', { ascending: false })
    .limit(20000);
  if (error) throw new Error(`Could not load card batches: ${error.message}`);
  const batches = new Map<string, { batch: string; total: number; written: number; linked: number; off: number; created_at: string }>();
  for (const row of (data ?? []) as Array<Pick<CardCode, 'batch' | 'tenant_id' | 'written_at' | 'disabled_at' | 'created_at'>>) {
    const entry = batches.get(row.batch) ?? { batch: row.batch, total: 0, written: 0, linked: 0, off: 0, created_at: row.created_at };
    entry.total += 1;
    if (row.written_at) entry.written += 1;
    if (row.tenant_id) entry.linked += 1;
    if (row.disabled_at) entry.off += 1;
    batches.set(row.batch, entry);
  }
  return [...batches.values()];
}

export async function markCardWritten(code: string, chipUid: string | null): Promise<void> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_codes')
    .update({ written_at: new Date().toISOString(), chip_uid: chipUid })
    .eq('code', code)
    .select('code');
  if (error) throw new Error(`Could not mark the card as written: ${error.message}`);
  if (!(data ?? []).length) throw new Error('That card code does not exist.');
}

export async function setCardCodeOff(code: string, off: boolean): Promise<CardCode> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_codes')
    .update({ disabled_at: off ? new Date().toISOString() : null })
    .eq('code', code)
    .select(CODE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not update the card: ${error.message}`);
  if (!data) throw new Error('That card code does not exist.');
  return data as CardCode;
}

/** Unlinks a card from its member (for example a card returned or given to the wrong person). */
export async function unlinkCardCode(code: string): Promise<CardCode> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_codes')
    .update({ tenant_id: null, claimed_at: null, label: null })
    .eq('code', code)
    .select(CODE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not unlink the card: ${error.message}`);
  if (!data) throw new Error('That card code does not exist.');
  return data as CardCode;
}
