// Unit tests for the owner's sales summary. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSales } from '../../src/lib/shop/sales.ts';

const NOW = new Date('2026-12-24T18:00:00+05:30');
const item = (id, name, quantity, price) => ({ product_id: id, name, quantity, line_total: quantity * price });
const order = (status, paid_at, total, items = [item('a', 'Classic', 1, total)]) => ({ status, paid_at, total, items });

test('no orders: everything is zero and nothing is listed', () => {
  const s = summarizeSales([], NOW);
  for (const span of [s.today, s.month, s.all]) assert.deepEqual(span, { money: 0, orders: 0, cards: 0 });
  assert.deepEqual(s.waiting, { toCheck: 0, toShip: 0, unpaid: 0, onTheWay: 0 });
  assert.deepEqual(s.bestSellers, []);
});

test('only orders whose payment the owner confirmed count as sales; cancelled ones never do', () => {
  const s = summarizeSales([
    order('awaiting_payment', null, 100),
    order('payment_submitted', null, 200),
    order('paid', '2026-12-24T05:00:00Z', 1000),
    order('shipped', '2026-12-10T05:00:00Z', 2000),
    order('delivered', '2026-11-10T05:00:00Z', 4000),
    order('cancelled', '2026-12-24T05:00:00Z', 8000),
  ], NOW);
  assert.deepEqual(s.today, { money: 1000, orders: 1, cards: 1 });
  assert.deepEqual(s.month, { money: 3000, orders: 2, cards: 2 });
  assert.deepEqual(s.all, { money: 7000, orders: 3, cards: 3 });
  assert.deepEqual(s.waiting, { toCheck: 1, toShip: 1, unpaid: 1, onTheWay: 1 });
});

test('days and months start at midnight in India, not in UTC', () => {
  const at = (paid, now) => summarizeSales([order('paid', paid, 10)], new Date(now));
  // 00:10 on 1 January in India is still 31 December in UTC.
  const newYear = at('2026-12-31T18:40:00Z', '2026-12-31T19:00:00Z');
  assert.equal(newYear.today.orders, 1);
  assert.equal(newYear.month.orders, 1);
  const before = at('2026-12-31T18:20:00Z', '2026-12-31T19:00:00Z');
  assert.equal(before.today.orders, 0);
  assert.equal(before.month.orders, 0);
  assert.equal(before.all.orders, 1);
});

test('best sellers add up each card over all sales, most cards first, five at most, under the newest name', () => {
  const s = summarizeSales([
    order('delivered', '2026-12-01T05:00:00Z', 998, [item('a', 'Old name', 2, 499)]),
    order('paid', '2026-12-20T05:00:00Z', 1298, [item('a', 'Classic', 1, 499), item('b', 'Custom', 1, 799)]),
    order('paid', '2026-12-21T05:00:00Z', 500, ['c', 'd', 'e', 'f'].map((id) => item(id, id, 1, 125))),
    order('cancelled', '2026-12-21T05:00:00Z', 7990, [item('b', 'Custom', 10, 799)]),
  ], NOW);
  assert.deepEqual(s.bestSellers[0], { name: 'Classic', cards: 3, money: 1497 });
  assert.deepEqual(s.bestSellers[1], { name: 'Custom', cards: 1, money: 799 });
  assert.equal(s.bestSellers.length, 5);
});

test('paise add up exactly', () => {
  const s = summarizeSales(Array.from({ length: 3 }, () => order('paid', '2026-12-24T05:00:00Z', 0.1)), NOW);
  assert.equal(s.all.money, 0.3);
});
