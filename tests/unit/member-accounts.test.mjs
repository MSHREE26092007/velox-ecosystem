import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeAccounts } from '../../src/lib/member-accounts.ts';

const users = [
  { id: 'u1', email: 'ananya@shree.example', user_metadata: { full_name: 'Ananya' }, created_at: '2026-12-20T05:00:00Z', last_sign_in_at: '2026-12-28T05:00:00Z' },
  { id: 'u2', email: 'made-by-founder@velox.example', created_at: '2026-12-21T05:00:00Z' },
  { id: 'u3', email: 'stopped@velox.example', user_metadata: { name: 'Meera' }, created_at: '2026-12-22T05:00:00Z', last_sign_in_at: '2026-12-22T05:00:00Z' },
  { id: 'u4', email: 'later@velox.example', user_metadata: { full_name: '  ' }, created_at: '2026-12-25T05:00:00Z', last_sign_in_at: null },
  { id: 'admin', email: 'boss@velox.example', created_at: '2026-12-19T05:00:00Z', last_sign_in_at: '2026-12-29T05:00:00Z' },
];

test('gives each account its last sign-in, and null for one that never signed in', () => {
  const { lastSignIn } = summarizeAccounts({ users, memberIds: ['u1', 'u2'], adminIds: ['admin'] });
  assert.equal(lastSignIn.get('u1'), '2026-12-28T05:00:00Z');
  assert.equal(lastSignIn.get('u2'), null);
  assert.equal(lastSignIn.has('gone'), false, 'an unknown account is not reported as "never signed in"');
});

test('lists people who made an account but never sent their card details, newest first, without the admins', () => {
  const { withoutCard } = summarizeAccounts({ users, memberIds: ['u1', 'u2'], adminIds: ['admin'] });
  assert.deepEqual(withoutCard, [
    { id: 'u4', name: null, email: 'later@velox.example', joined: '2026-12-25T05:00:00Z' },
    { id: 'u3', name: 'Meera', email: 'stopped@velox.example', joined: '2026-12-22T05:00:00Z' },
  ]);
});
