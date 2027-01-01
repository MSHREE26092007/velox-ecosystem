import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const template = fs.readFileSync(new URL('../../supabase/templates/card-request-received.html', import.meta.url), 'utf8');

test('the confirmation links to the customer’s request and only uses what Supabase fills in for this email', () => {
  assert.match(template, /href="\{\{ \.SiteURL \}\}\/onboarding"/);
  const filledIn = [...template.matchAll(/\{\{(.*?)\}\}/g)].map((match) => match[1].trim());
  assert.deepEqual([...new Set(filledIn)].sort(), ['.Email', '.SiteURL']);
});

test('the confirmation shows no security code and nothing another person could have typed', () => {
  assert.doesNotMatch(template, /\.Token|\.Data|\.ConfirmationURL/);
});
