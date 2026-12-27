import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterAndRankConnections,
  getAvailableLetters,
  mergeMemberConnections,
  normalizeCategory,
} from '../../src/lib/contacts/filter.ts';

test('filterAndRankConnections ranks prefix matches first (A -> A*, B -> B*) and filters by category', () => {
  const sample = [
    { id: '1', name: 'Bala Kumar', company: 'Apex Tech', phone: null, email: null, category: 'founder' },
    { id: '2', name: 'Arun Raj', company: 'Velox', phone: null, email: null, category: 'friend' },
    { id: '3', name: 'Aarav Mehta', company: 'Nova', phone: null, email: null, category: 'client' },
    { id: '4', name: 'Karthik Rao', company: 'Labs', phone: null, email: null, category: 'customer' },
  ];

  const aRes = filterAndRankConnections(sample, { query: 'a' });
  assert.deepEqual(
    aRes.slice(0, 2).map((x) => x.name),
    ['Aarav Mehta', 'Arun Raj']
  );

  const bRes = filterAndRankConnections(sample, { letter: 'B' });
  assert.deepEqual(bRes.map((x) => x.name), ['Bala Kumar']);

  const friends = filterAndRankConnections(sample, { category: 'friend' });
  assert.deepEqual(friends.map((x) => x.name), ['Arun Raj']);

  assert.deepEqual(getAvailableLetters(sample), ['A', 'B', 'K']);
  assert.equal(normalizeCategory('founder'), 'founder');
  assert.equal(normalizeCategory('unknown'), 'client');
});

test('mergeMemberConnections deduplicates saved contacts, tap leads, and handshakes keeping saved priority', () => {
  const saved = [
    { id: 's1', name: 'Aarav Mehta', company: 'Nova', jobTitle: 'CEO', phone: '+91 9876543210', email: 'aarav@nova.in', websiteUrl: null, location: null, slug: 'aarav', notes: null, category: 'founder', source: 'saved', createdAt: '' },
  ];
  const leads = [
    { id: 'l1', name: 'Aarav Mehta', company: 'Nova', jobTitle: null, phone: '9876543210', email: 'aarav@nova.in', websiteUrl: null, location: null, slug: null, notes: 'Tapped card', category: 'customer', source: 'lead', createdAt: '' },
    { id: 'l2', name: 'Bhavna Nair', company: 'Bloom', jobTitle: null, phone: '9123456789', email: null, websiteUrl: null, location: null, slug: null, notes: null, category: 'customer', source: 'lead', createdAt: '' },
  ];
  const handshakes = [
    { id: 'h1', name: 'Charan Dev', company: null, jobTitle: null, phone: '9988776655', email: null, websiteUrl: null, location: null, slug: null, notes: 'Handshake', category: 'friend', source: 'handshake', createdAt: '' },
  ];

  const merged = mergeMemberConnections({ saved, leads, handshakes });
  assert.equal(merged.length, 3);
  assert.equal(merged[0].name, 'Aarav Mehta');
  assert.equal(merged[0].source, 'saved');
  assert.equal(merged[0].category, 'founder');
  assert.equal(merged[1].name, 'Bhavna Nair');
  assert.equal(merged[2].name, 'Charan Dev');
});
