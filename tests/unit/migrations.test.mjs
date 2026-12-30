// The database scripts run in file-name order on a fresh install and in the end-to-end tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const dir = path.join(root, 'supabase', 'migrations');
const scripts = fs
  .readdirSync(dir)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => ({ name, sql: fs.readFileSync(path.join(dir, name), 'utf8').replace(/--.*$/gm, '') }));

test('a script only changes or links to tables that an earlier script, or itself, has created', () => {
  const made = new Set();
  for (const { name, sql } of scripts) {
    for (const [, table] of sql.matchAll(/create table (?:if not exists )?public\.(\w+)/gi)) made.add(table);
    for (const [, table] of sql.matchAll(/(?:alter table (?:if exists )?(?:only )?|references )public\.(\w+)/gi)) {
      assert.ok(made.has(table), `${name} needs ${table} before any script creates it`);
    }
  }
});

test('the scripts create the table behind the owner’s card requests', () => {
  assert.ok(scripts.some(({ sql }) => /create table (?:if not exists )?public\.card_requests/i.test(sql)));
});
