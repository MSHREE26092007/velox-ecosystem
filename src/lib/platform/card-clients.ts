import { summarizeCardActivity, VISITOR_MESSAGE_KINDS, type CardActivity, type CardActivityInput } from '@/lib/card-activity';
import { summarizeAccounts, type AccountRow, type AccountSummary } from '@/lib/member-accounts';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { formatCardCode } from '@/lib/validators/velox';
import type { ShopOrder } from '@/lib/platform/shop';
import type { TenantRecord } from '@/types/platform';

export const PURCHASE_STATUSES = ['paid', 'shipped', 'delivered'] as const;

type Purchase = Pick<ShopOrder, 'id' | 'user_id' | 'order_number' | 'contact_name' | 'contact_phone' | 'contact_email' | 'status' | 'items' | 'paid_at' | 'total'>;
type Member = Pick<TenantRecord, 'id' | 'owner_user_id' | 'full_name' | 'owner_email' | 'business_name' | 'phone' | 'slug' | 'provisioning_state' | 'database_mode' | 'database_owner' | 'card_model' | 'card_given_on' | 'card_uid'>;
type Assignment = { tenant_id: string; code: string; disabled_at: string | null };

export type CardClient = {
  member: Member | null;
  purchases: Purchase[];
  assignments: Assignment[];
};

async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const result: T[] = [];
  const size = 500;
  for (let start = 0; ; start += size) {
    const { data, error } = await load(start, start + size - 1);
    if (error) throw new Error(`Could not load card clients: ${error.message}`);
    if (data) result.push(...data);
    if (!data || data.length < size) return result;
  }
}

export const ACTIVITY_DAYS = 30;

/** Views, taps and visitor messages on every card in the last 30 days, for the owner console. Loads no visitor details. */
export async function loadCardActivity(now = new Date()): Promise<CardActivity> {
  const admin = getControlPlaneAdmin();
  const since = new Date(now.getTime() - ACTIVITY_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const [cards, views, messages] = await Promise.all([
    allRows<CardActivityInput['cards'][number]>((from, to) => admin.from('tenants').select('id, full_name, slug').order('id').range(from, to)),
    allRows<CardActivityInput['views'][number]>((from, to) => admin.from('card_view_stats')
      .select('tenant_id, day, views, nfc_taps').gte('day', since.slice(0, 10)).order('day').order('tenant_id').range(from, to)),
    allRows<CardActivityInput['messages'][number]>((from, to) => admin.from('user_notifications')
      .select('tenant_id, kind, created_at').in('kind', VISITOR_MESSAGE_KINDS).gte('created_at', since).order('created_at').order('id').range(from, to)),
  ]);
  return summarizeCardActivity({ cards, views, messages });
}

/** Who has signed in and when, who signed up without sending card details, and which members have a card linked. */
export async function loadMemberAccounts(): Promise<AccountSummary & { linkedCards: Set<string> }> {
  const admin = getControlPlaneAdmin();
  const users: AccountRow[] = [];
  const loadUsers = async () => {
    const perPage = 1000;
    for (let page = 1; ; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw new Error(`Could not load sign-ins: ${error.message}`);
      users.push(...data.users);
      if (data.users.length < perPage) return;
    }
  };
  const [members, admins, codes] = await Promise.all([
    allRows<{ id: string; owner_user_id: string; card_uid: string | null }>((from, to) => admin.from('tenants').select('id, owner_user_id, card_uid').order('id').range(from, to)),
    allRows<{ user_id: string }>((from, to) => admin.from('platform_admins').select('user_id').order('user_id').range(from, to)),
    allRows<{ tenant_id: string }>((from, to) => admin.from('card_codes')
      .select('tenant_id').not('tenant_id', 'is', null).is('disabled_at', null).order('code').range(from, to)),
    loadUsers(),
  ]);
  return {
    ...summarizeAccounts({ users, memberIds: members.map((member) => member.owner_user_id), adminIds: admins.map((row) => row.user_id) }),
    linkedCards: new Set([...members.filter((member) => member.card_uid).map((member) => member.id), ...codes.map((code) => code.tenant_id)]),
  };
}

// The shop accepts orders before onboarding. Never match by shipping name, phone or email.
// Keep orders whose account is gone visible as separate records without an editable target.
export async function listCardClients(): Promise<CardClient[]> {
  const admin = getControlPlaneAdmin();
  const [purchases, members, codes] = await Promise.all([
    allRows<Purchase>((from, to) => admin.from('shop_orders')
      .select('id, user_id, order_number, contact_name, contact_phone, contact_email, status, items, paid_at, total')
      .in('status', PURCHASE_STATUSES).order('paid_at', { ascending: false }).order('id').range(from, to)),
    allRows<Member>((from, to) => admin.from('tenants')
      .select('id, owner_user_id, full_name, owner_email, business_name, phone, slug, provisioning_state, database_mode, database_owner, card_model, card_given_on, card_uid')
      .order('full_name').order('id').range(from, to)),
    allRows<Assignment>((from, to) => admin.from('card_codes')
      .select('tenant_id, code, disabled_at').not('tenant_id', 'is', null).order('code').range(from, to)),
  ]);

  const clients = new Map<string, CardClient>();
  for (const purchase of purchases) {
    const key = purchase.user_id ?? `order:${purchase.id}`;
    const client: CardClient = clients.get(key) ?? { member: null, purchases: [], assignments: [] };
    client.purchases.push(purchase);
    clients.set(key, client);
  }
  const byTenant = new Map<string, CardClient>();
  for (const member of members) {
    const client = clients.get(member.owner_user_id) ?? { member, purchases: [], assignments: [] };
    client.member = member;
    clients.set(member.owner_user_id, client);
    byTenant.set(member.id, client);
  }
  for (const code of codes) byTenant.get(code.tenant_id)?.assignments.push(code);
  return [...clients.values()];
}

export function hasCardRecord(client: CardClient): boolean {
  return Boolean(client.assignments.length || client.member?.card_uid || client.member?.card_given_on || client.member?.card_model ||
    client.purchases.some((purchase) => purchase.status === 'shipped' || purchase.status === 'delivered'));
}

export function matchesClient({ member, purchases, assignments }: CardClient, query: string) {
  const term = query.toLowerCase();
  return !term || [
    member?.full_name, member?.owner_email, member?.business_name, member?.slug, member?.phone, member?.card_uid, member?.card_model,
    ...purchases.flatMap((order) => [order.order_number, order.contact_name, order.contact_phone, order.contact_email]),
    ...assignments.flatMap(({ code }) => [code, formatCardCode(code)]),
  ].some((value) => value?.toLowerCase().includes(term));
}

/** Resolve the Auth account again on submit, even if the page was opened on a paid order. */
export async function buyerForSetup(orderId: string) {
  const admin = getControlPlaneAdmin();
  const { data: order, error } = await admin.from('shop_orders')
    .select('user_id, order_number, contact_name').eq('id', orderId).in('status', PURCHASE_STATUSES).maybeSingle();
  if (error) throw new Error('Could not check the order.');
  if (!order?.user_id) return null;
  const { data, error: userError } = await admin.auth.admin.getUserById(order.user_id);
  if (userError || !data.user?.email) throw new Error('Could not verify the buyer’s account.');
  return { id: order.user_id as string, email: data.user.email, name: order.contact_name as string, orderNumber: order.order_number as string };
}
