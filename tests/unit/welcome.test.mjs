import assert from 'node:assert/strict';
import test from 'node:test';
import { welcomeShortcuts, welcomeWords } from '../../src/lib/experience/welcome.ts';

const full = {
  slug: 'ananya',
  ownerName: 'Ananya Sharma',
  phone: '+91 98765 43210',
  whatsappDigits: '919876543210',
  hasUpi: true,
  hasCatalog: true,
};

test('the shortcuts are the real things this card can do, best first, at most four', () => {
  const list = welcomeShortcuts(full);
  assert.deepEqual(list.map((item) => item.id), ['save', 'whatsapp', 'call', 'pay']);
  assert.equal(list[0].href, '/c/ananya/vcard');
  assert.match(list[1].href, /^https:\/\/wa\.me\/919876543210\?text=/);
  assert.equal(list[2].href, 'tel:+919876543210');
  assert.equal(list[3].href, '#upi-pay-heading');
});

test('a card with few details only offers what works', () => {
  assert.deepEqual(
    welcomeShortcuts({ ...full, phone: null, whatsappDigits: '', hasUpi: false, hasCatalog: false }).map((item) => item.id),
    ['save']
  );
  assert.deepEqual(
    welcomeShortcuts({ ...full, whatsappDigits: '', hasUpi: false }).map((item) => item.id),
    ['save', 'call', 'catalog']
  );
});

test('a first visit greets with the owner’s name once and says what one tap can do', () => {
  const shortcuts = welcomeShortcuts(full);
  const words = welcomeWords({ ownerName: 'Ananya Sharma', shortcuts });
  assert.equal(words.badge, 'Nice to meet you');
  assert.equal(words.title, 'Hi, I’m Ananya Sharma');
  assert.equal(words.message, 'Save my contact, chat on WhatsApp, call me or pay by UPI. It all starts here.');
  const all = Object.values(words).join(' ');
  assert.equal(all.split('Ananya Sharma').length - 1, 1);
  assert.doesNotMatch(all, /visit|experience|private digital card/i);
});

test('a returning visitor is welcomed back without a visit number', () => {
  const words = welcomeWords({ ownerName: 'Ananya Sharma', shortcuts: [], returning: true });
  assert.equal(words.badge, 'Welcome back');
  assert.equal(words.title, 'Good to see you again');
  assert.equal(words.message, 'Tap View to open my card.');
  assert.doesNotMatch(Object.values(words).join(' '), /#|\d/);
});

test('a personal link greets the visitor by name; the owner’s own message and anniversary win', () => {
  assert.equal(welcomeWords({ ownerName: 'Ananya Sharma', shortcuts: [], visitorName: 'Rohan' }).title, 'Hi Rohan, I’m Ananya Sharma');
  assert.equal(
    welcomeWords({ ownerName: 'Ananya Sharma', shortcuts: [], visitorName: 'Rohan', returning: true }).title,
    'Good to see you again, Rohan'
  );
  const words = welcomeWords({
    ownerName: 'Ananya Sharma',
    shortcuts: [],
    welcomeMessage: '  Namaste! Come see our new saris.  ',
    anniversary: { active: true, years: 5 },
  });
  assert.equal(words.message, 'Namaste! Come see our new saris.');
  assert.equal(words.badge, 'Celebrating 5 years');
  assert.equal(welcomeWords({ ownerName: 'A B', shortcuts: [], anniversary: { active: true, years: 0 } }).badge, 'Celebrating our anniversary');
  assert.equal(welcomeWords({ ownerName: 'A B', shortcuts: [], anniversary: { active: true, years: 1 } }).badge, 'Celebrating 1 year');
});
