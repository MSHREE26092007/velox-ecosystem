import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeCardActivity } from '../../src/lib/card-activity.ts';

const cards = [
  { id: 'a', full_name: 'Ananya', slug: 'ananya' },
  { id: 'b', full_name: 'Bala', slug: 'bala' },
  { id: 'c', full_name: 'Quiet', slug: 'quiet' },
];

test('adds up views, taps and visitor messages for each card, newest activity first', () => {
  const result = summarizeCardActivity({
    cards,
    views: [
      { tenant_id: 'a', day: '2026-12-20', views: 5, nfc_taps: 3 },
      { tenant_id: 'a', day: '2026-12-21', views: 2, nfc_taps: 1 },
      { tenant_id: 'b', day: '2026-12-28', views: 1, nfc_taps: 0 },
    ],
    messages: [
      { tenant_id: 'a', kind: 'lead', created_at: '2026-12-21T06:00:00Z' },
      { tenant_id: 'a', kind: 'callback', created_at: '2026-12-22T06:00:00Z' },
      { tenant_id: 'a', kind: 'callback', created_at: '2026-12-20T06:00:00Z' },
    ],
  });
  assert.deepEqual(result.totals, { views: 8, taps: 4, messages: 3 });
  assert.deepEqual(result.cards.map((card) => card.slug), ['bala', 'ananya']);
  const ananya = result.cards[1];
  assert.deepEqual([ananya.views, ananya.taps, ananya.messages], [7, 4, 3]);
  assert.deepEqual(ananya.kinds, ['2 callbacks', '1 shared details']);
  assert.equal(ananya.lastDay, '2026-12-22');
});

test('members’ own notices, unknown cards and cards with no activity are left out', () => {
  const result = summarizeCardActivity({
    cards,
    views: [{ tenant_id: 'gone', day: '2026-12-20', views: 9, nfc_taps: 9 }],
    messages: [
      { tenant_id: 'a', kind: 'network_like', created_at: '2026-12-21T06:00:00Z' },
      { tenant_id: 'gone', kind: 'lead', created_at: '2026-12-21T06:00:00Z' },
    ],
  });
  assert.deepEqual(result, { totals: { views: 0, taps: 0, messages: 0 }, cards: [] });
});

test('the last day is the day in India', () => {
  const { cards: [card] } = summarizeCardActivity({
    cards,
    views: [],
    messages: [{ tenant_id: 'a', kind: 'booking', created_at: '2026-12-21T20:00:00Z' }],
  });
  assert.equal(card.lastDay, '2026-12-22');
  assert.deepEqual(card.kinds, ['1 meeting request']);
});
