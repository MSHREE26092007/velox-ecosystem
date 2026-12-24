import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { ActionError } from '@/lib/platform/session';
import { summarizeSales, type SaleOrder, type SalesSummary } from '@/lib/shop/sales';
import type { OrderStatus } from '@/lib/validators/shop';

// Card shop data in the central project. All reads and writes go through the
// server; buyers only ever see their own orders.

export interface ShopSettings {
  is_open: boolean;
  upi_id: string | null;
  payee_name: string | null;
  delivery_fee: number;
  delivery_note: string | null;
  updated_at: string;
}

/** The settings form as it was typed. */
export interface ShopSettingsFields {
  version: string;
  is_open: boolean;
  upi_id: string;
  payee_name: string;
  delivery_fee: string;
  delivery_note: string;
}

export type ShopSettingsResult = { ok: true; data: ShopSettings } | { ok: false; error: string; submitted: ShopSettingsFields };

export interface ShopProduct {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface OrderItem {
  product_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface ShopOrder {
  id: string;
  order_number: string;
  user_id: string | null;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: OrderStatus;
  upi_id: string;
  payee_name: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  ship_line1: string;
  ship_line2: string | null;
  ship_city: string;
  ship_state: string;
  ship_pincode: string;
  customer_note: string | null;
  payment_reference: string | null;
  tracking_note: string | null;
  created_at: string;
  updated_at: string;
  payment_submitted_at: string | null;
  paid_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
}

const PRODUCT_COLUMNS = 'id, name, description, price, image_url, is_active, sort_order, created_at';
const ORDER_COLUMNS =
  'id, order_number, user_id, items, subtotal, delivery_fee, total, status, upi_id, payee_name, contact_name, contact_phone, contact_email, ship_line1, ship_line2, ship_city, ship_state, ship_pincode, customer_note, payment_reference, tracking_note, created_at, updated_at, payment_submitted_at, paid_at, shipped_at, delivered_at, cancelled_at';

const money = (value: unknown) => Math.round(Number(value) * 100) / 100;

function toProduct(row: Record<string, unknown>): ShopProduct {
  return { ...(row as unknown as ShopProduct), price: money(row.price) };
}

function toOrder(row: Record<string, unknown>): ShopOrder {
  const order = row as unknown as ShopOrder;
  return {
    ...order,
    subtotal: money(order.subtotal),
    delivery_fee: money(order.delivery_fee),
    total: money(order.total),
    items: (order.items ?? []).map((item) => ({
      ...item,
      unit_price: money(item.unit_price),
      line_total: money(item.line_total),
    })),
  };
}

const SETTINGS_COLUMNS = 'is_open, upi_id, payee_name, delivery_fee, delivery_note, updated_at';
/** The version of settings that were never saved. */
const NEVER_SAVED = new Date(0).toISOString();

const toSettings = (row: ShopSettings): ShopSettings => ({ ...row, delivery_fee: money(row.delivery_fee) });

export async function getShopSettings(): Promise<ShopSettings> {
  const { data, error } = await getControlPlaneAdmin()
    .from('shop_settings')
    .select(SETTINGS_COLUMNS)
    .eq('id', true)
    .maybeSingle();
  if (error) throw new Error(`Could not load the shop settings: ${error.message}`);
  if (!data) return { is_open: false, upi_id: null, payee_name: null, delivery_fee: 0, delivery_note: null, updated_at: NEVER_SAVED };
  return toSettings(data);
}

/** The shop takes orders only when it is open and has somewhere for payments to go. */
export function shopAcceptsOrders(settings: ShopSettings): boolean {
  return settings.is_open && Boolean(settings.upi_id && settings.payee_name);
}

export type ShopOffer = { name: string; price: number; image_url: string | null };

/** The cheapest card in the shop, or null while the shop shows no cards. A shop problem never breaks the page asking. */
export async function getShopOffer(): Promise<ShopOffer | null> {
  try {
    const [settings, products] = await Promise.all([getShopSettings(), listShopProducts({ activeOnly: true })]);
    if (!settings.is_open || !products.length) return null;
    const { name, price, image_url } = products.reduce((lowest, product) => (product.price < lowest.price ? product : lowest));
    return { name, price, image_url };
  } catch (error) {
    console.error('[velox] loading the shop offer failed:', error);
    return null;
  }
}

/** An older tab must never silently replace the payment details saved since it was opened. */
export async function saveShopSettings(values: Omit<ShopSettings, 'updated_at'>, version: string): Promise<ShopSettings> {
  const table = getControlPlaneAdmin().from('shop_settings');
  const write =
    version === NEVER_SAVED ? table.insert({ id: true, ...values }) : table.update(values).eq('id', true).eq('updated_at', version);
  const { data, error } = await write.select(SETTINGS_COLUMNS).maybeSingle();
  if (error && error.code !== '23505') throw new Error(`Could not save the shop settings: ${error.message}`);
  if (!data) throw new ActionError('Shop settings changed in another tab. Reload this page before saving again.');
  return toSettings(data);
}

export async function listShopProducts(options: { activeOnly: boolean }): Promise<ShopProduct[]> {
  let query = getControlPlaneAdmin().from('shop_products').select(PRODUCT_COLUMNS);
  if (options.activeOnly) query = query.eq('is_active', true);
  const { data, error } = await query.order('sort_order').order('created_at');
  if (error) throw new Error(`Could not load the shop products: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map(toProduct);
}

export async function saveShopProduct(
  id: string | null,
  values: Pick<ShopProduct, 'name' | 'description' | 'price' | 'is_active' | 'sort_order'> & { image_url?: string | null }
): Promise<ShopProduct> {
  const admin = getControlPlaneAdmin();
  const query = id ? admin.from('shop_products').update(values).eq('id', id) : admin.from('shop_products').insert(values);
  const { data, error } = await query.select(PRODUCT_COLUMNS).maybeSingle();
  if (error) throw new Error(`Could not save the product: ${error.message}`);
  if (!data) throw new ActionError('That product no longer exists.');
  return toProduct(data as Record<string, unknown>);
}

export async function getShopProduct(id: string): Promise<ShopProduct | null> {
  const { data, error } = await getControlPlaneAdmin().from('shop_products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(`Could not load the product: ${error.message}`);
  return data ? toProduct(data as Record<string, unknown>) : null;
}

/** Works out the order from current prices: the browser only says what and how many. */
export async function priceOrder(lines: Array<{ productId: string; quantity: number }>): Promise<{
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  settings: ShopSettings;
}> {
  const settings = await getShopSettings();
  const merged = new Map<string, number>();
  for (const line of lines) merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.quantity);
  const products = await listShopProducts({ activeOnly: true });
  const byId = new Map(products.map((product) => [product.id, product]));
  const items: OrderItem[] = [];
  for (const [productId, quantity] of merged) {
    const product = byId.get(productId);
    if (!product) throw new ActionError('An item in your order is no longer for sale. Please start again from the shop.');
    if (quantity > 50) throw new ActionError(`At most 50 of “${product.name}” per order.`);
    items.push({ product_id: productId, name: product.name, unit_price: product.price, quantity, line_total: money(product.price * quantity) });
  }
  if (!items.length) throw new ActionError('Your order is empty.');
  const subtotal = money(items.reduce((sum, item) => sum + item.line_total, 0));
  const deliveryFee = settings.delivery_fee;
  return { items, subtotal, deliveryFee, total: money(subtotal + deliveryFee), settings };
}

export async function createShopOrder(
  userId: string,
  priced: Awaited<ReturnType<typeof priceOrder>>,
  details: {
    contact_name: string;
    contact_phone: string;
    contact_email: string | null;
    ship_line1: string;
    ship_line2: string | null;
    ship_city: string;
    ship_state: string;
    ship_pincode: string;
    customer_note: string | null;
  }
): Promise<ShopOrder> {
  const { settings } = priced;
  if (!shopAcceptsOrders(settings)) throw new ActionError('The shop is not taking orders right now. Please try again later.');
  const { data, error } = await getControlPlaneAdmin()
    .from('shop_orders')
    .insert({
      user_id: userId,
      items: priced.items,
      subtotal: priced.subtotal,
      delivery_fee: priced.deliveryFee,
      total: priced.total,
      upi_id: settings.upi_id,
      payee_name: settings.payee_name,
      ...details,
    })
    .select(ORDER_COLUMNS)
    .single();
  if (error) throw new Error(`Could not place the order: ${error.message}`);
  return toOrder(data as Record<string, unknown>);
}

export async function getOrderForUser(orderId: string, userId: string): Promise<ShopOrder | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('shop_orders')
    .select(ORDER_COLUMNS)
    .eq('id', orderId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the order: ${error.message}`);
  return data ? toOrder(data as Record<string, unknown>) : null;
}

export async function listOrdersForUser(userId: string): Promise<ShopOrder[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('shop_orders')
    .select(ORDER_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load your orders: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map(toOrder);
}

/** The buyer says they have paid: saves the UPI reference for the owner to check. */
export async function submitPaymentReference(orderId: string, userId: string, reference: string): Promise<ShopOrder> {
  const { data, error } = await getControlPlaneAdmin()
    .from('shop_orders')
    .update({ payment_reference: reference, status: 'payment_submitted', payment_submitted_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('user_id', userId)
    .eq('status', 'awaiting_payment')
    .select(ORDER_COLUMNS)
    .maybeSingle();
  if (error) {
    if (error.code === '23505') throw new ActionError('This UPI reference number is already used for another order. Check the number in your UPI app.');
    throw new Error(`Could not save the payment reference: ${error.message}`);
  }
  if (!data) throw new ActionError('This order is not waiting for payment any more. Refresh the page.');
  return toOrder(data as Record<string, unknown>);
}

export async function cancelOrderByBuyer(orderId: string, userId: string): Promise<ShopOrder> {
  const { data, error } = await getControlPlaneAdmin()
    .from('shop_orders')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('user_id', userId)
    .eq('status', 'awaiting_payment')
    .select(ORDER_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not cancel the order: ${error.message}`);
  if (!data) throw new ActionError('Only orders that are still waiting for payment can be cancelled here. Contact us for help.');
  return toOrder(data as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Owner console
// ---------------------------------------------------------------------------

export async function listOrdersForOwner(status?: OrderStatus): Promise<ShopOrder[]> {
  let query = getControlPlaneAdmin().from('shop_orders').select(ORDER_COLUMNS);
  if (status) query = query.eq('status', status);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(`Could not load orders: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map(toOrder);
}

// Supabase returns at most 1,000 rows at a time.
const SALES_PAGE = 1000;

/** Totals over every order, not only the ones listed on the page. */
export async function getSalesSummary(): Promise<SalesSummary> {
  const orders: SaleOrder[] = [];
  for (let from = 0; ; from += SALES_PAGE) {
    const { data, error } = await getControlPlaneAdmin()
      .from('shop_orders')
      .select('status, total, items, paid_at')
      .neq('status', 'cancelled')
      .order('created_at')
      .order('id')
      .range(from, from + SALES_PAGE - 1);
    if (error) throw new Error(`Could not load the sales: ${error.message}`);
    const rows = (data ?? []) as SaleOrder[];
    orders.push(
      ...rows.map((row) => ({
        ...row,
        total: money(row.total),
        items: (row.items ?? []).map((item) => ({ ...item, line_total: money(item.line_total) })),
      }))
    );
    if (rows.length < SALES_PAGE) return summarizeSales(orders);
  }
}

/** Orders waiting for the owner: a payment to check, or cards to ship. */
export async function countOpenOrders(): Promise<number> {
  const { count, error } = await getControlPlaneAdmin()
    .from('shop_orders')
    .select('id', { count: 'exact', head: true })
    .in('status', ['payment_submitted', 'paid']);
  if (error) throw new Error(`Could not count orders: ${error.message}`);
  return count ?? 0;
}

const STATUS_TIME: Partial<Record<OrderStatus, keyof ShopOrder>> = {
  paid: 'paid_at',
  shipped: 'shipped_at',
  delivered: 'delivered_at',
  cancelled: 'cancelled_at',
};

export async function updateOrderByOwner(
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  trackingNote: string | null
): Promise<ShopOrder> {
  const patch: Record<string, unknown> = { status: to };
  const stamp = STATUS_TIME[to];
  if (stamp) patch[stamp] = new Date().toISOString();
  if (to === 'awaiting_payment') {
    // The payment could not be found: let the buyer enter the reference again.
    patch.payment_reference = null;
    patch.payment_submitted_at = null;
  }
  if (trackingNote !== null) patch.tracking_note = trackingNote;
  const { data, error } = await getControlPlaneAdmin()
    .from('shop_orders')
    .update(patch)
    .eq('id', orderId)
    .eq('status', from)
    .select(ORDER_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not update the order: ${error.message}`);
  if (!data) throw new ActionError('The order changed in the meantime. Refresh the page.');
  return toOrder(data as Record<string, unknown>);
}

export async function getOrderById(orderId: string): Promise<ShopOrder | null> {
  const { data, error } = await getControlPlaneAdmin().from('shop_orders').select(ORDER_COLUMNS).eq('id', orderId).maybeSingle();
  if (error) throw new Error(`Could not load the order: ${error.message}`);
  return data ? toOrder(data as Record<string, unknown>) : null;
}
