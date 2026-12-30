import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertSettingsSchema, composeAlert, mailErrorMessage } from '../../src/lib/email-alerts.ts';

const site = new URL('https://velox.example');

test('an alert says who and what in the subject, and links to the page that shows it', () => {
  const mail = composeAlert({ title: 'Rohan Das shared their details', body: 'Wants 20 cards', href: '/dashboard?tab=leads' }, site);
  assert.equal(mail.subject, 'Velox: Rohan Das shared their details');
  assert.match(mail.text, /Wants 20 cards/);
  assert.match(mail.text, /https:\/\/velox\.example\/dashboard\?tab=leads/);
  assert.match(mail.html, /href="https:\/\/velox\.example\/dashboard\?tab=leads"/);
});

test('what a visitor typed cannot add mail headers, markup or a link to another site', () => {
  const mail = composeAlert({ title: 'Eve\r\nBcc: all@example.com <b>hi</b>', body: '<img src=x onerror=alert(1)> & "quotes"', href: 'https://evil.example/x' }, site);
  assert.doesNotMatch(mail.subject, /[\r\n]/);
  assert.doesNotMatch(mail.html, /<img|<b>hi/);
  assert.match(mail.html, /&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;quotes&quot;/);
  assert.doesNotMatch(mail.html + mail.text, /evil\.example/);
});

test('a very long title is shortened', () => {
  assert.ok(composeAlert({ title: 'x'.repeat(500), href: '/owner' }, site).subject.length <= 130);
});

test('the app password works with or without the spaces Google shows; a normal password is explained', () => {
  const base = { from: ' Owner@Gmail.com ', to: 'owner@gmail.com' };
  assert.deepEqual(alertSettingsSchema.parse({ ...base, password: 'abcd efgh ijkl mnop' }), { from: 'owner@gmail.com', to: 'owner@gmail.com', password: 'abcdefghijklmnop' });
  const wrong = alertSettingsSchema.safeParse({ ...base, password: 'MyNormalPass#1' });
  assert.equal(wrong.success, false);
  assert.match(wrong.error.issues[0].message, /16 letters/);
  assert.equal(alertSettingsSchema.safeParse({ from: 'nope', to: 'owner@gmail.com', password: 'abcdefghijklmnop' }).success, false);
});

test('mail problems are explained in plain words, without the server’s own text', () => {
  assert.match(mailErrorMessage({ code: 'EAUTH', responseCode: 535, message: '535-5.7.8 secret' }), /did not accept/);
  assert.match(mailErrorMessage({ code: 'ETIMEDOUT' }), /Could not reach Gmail/);
  assert.match(mailErrorMessage({ code: 'EENVELOPE', responseCode: 550 }), /address/);
  assert.match(mailErrorMessage({ responseCode: 454 }), /Gmail could not send/);
  for (const error of [{ code: 'EAUTH', message: 'secret' }, new Error('secret'), null]) assert.doesNotMatch(mailErrorMessage(error), /secret/);
});
