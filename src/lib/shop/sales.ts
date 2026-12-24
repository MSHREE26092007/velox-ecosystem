import type { OrderStatus } from '@/lib/validators/shop';

// The owner's sales summary. An order is a sale once the owner has confirmed its payment, dated by that moment.

export interface SaleOrder {
  status: OrderStatus;
  paid_at: string | null;
  total: number;
  items: Array<{ product_id: string; name: string; quantity: number; line_total: number }>;
}

export type SalesSpan = { money: number; orders: number; cards: number };

export interface SalesSummary {
  today: SalesSpan;
  month: SalesSpan;
  all: SalesSpan;
  waiting: { toCheck: number; toShip: number; unpaid: number; onTheWay: number };
  bestSellers: Array<{ name: string; cards: number; money: number }>;
}

const SOLD: OrderStatus[] = ['paid', 'shipped', 'delivered'];
const BEST_SELLERS = 5;

const indiaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const addMoney = (a: number, b: number) => Math.round((a + b) * 100) / 100;

export function summarizeSales(orders: SaleOrder[], now = new Date()): SalesSummary {
  const span = (): SalesSpan => ({ money: 0, orders: 0, cards: 0 });
  const [today, month, all] = [span(), span(), span()];
  const day = indiaDay.format(now);
  const products = new Map<string, { name: string; cards: number; money: number; named: string }>();

  for (const order of orders) {
    if (!SOLD.includes(order.status)) continue;
    const paidDay = order.paid_at ? indiaDay.format(new Date(order.paid_at)) : '';
    const cards = order.items.reduce((sum, item) => sum + item.quantity, 0);
    for (const [wanted, total] of [[paidDay === day, today], [paidDay.slice(0, 7) === day.slice(0, 7), month], [true, all]] as const) {
      if (!wanted) continue;
      total.money = addMoney(total.money, order.total);
      total.orders += 1;
      total.cards += cards;
    }
    for (const item of order.items) {
      const product = products.get(item.product_id) ?? { name: item.name, cards: 0, money: 0, named: '' };
      product.cards += item.quantity;
      product.money = addMoney(product.money, item.line_total);
      // A renamed card is listed once, under the name it was last sold with.
      if (paidDay >= product.named) Object.assign(product, { name: item.name, named: paidDay });
      products.set(item.product_id, product);
    }
  }

  const count = (status: OrderStatus) => orders.filter((order) => order.status === status).length;
  return {
    today,
    month,
    all,
    waiting: { toCheck: count('payment_submitted'), toShip: count('paid'), unpaid: count('awaiting_payment'), onTheWay: count('shipped') },
    bestSellers: [...products.values()]
      .sort((a, b) => b.cards - a.cards || b.money - a.money)
      .slice(0, BEST_SELLERS)
      .map(({ name, cards, money }) => ({ name, cards, money })),
  };
}
