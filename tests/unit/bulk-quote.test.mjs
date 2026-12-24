import test from 'node:test';
import assert from 'node:assert/strict';
import { bulkQuoteSchema, CONTACT_TOPICS, SUPPORT_TOPICS, SUPPORT_TOPIC_LABEL, supportMessageSchema } from '../../src/lib/validators/support.ts';

const TODAY = '2027-01-10';
const valid = {
  company: '  Nimbus Robotics ', name: 'Priya Menon', email: 'priya@nimbus.example', phone: '',
  card_count: '25', card_type: 'custom', delivery_city: 'Chennai', delivery_pin: '600 042', needed_by: '', message: '',
};
const errorsFor = (input) => {
  const result = bulkQuoteSchema(TODAY).safeParse(input);
  assert.equal(result.success, false, 'expected the request to be refused');
  return result.error.issues.map((issue) => issue.message);
};

test('a complete quote request is cleaned up: trimmed, PIN spaces removed, count as a number, empty optional fields as null', () => {
  assert.deepEqual(bulkQuoteSchema(TODAY).parse(valid), {
    company: 'Nimbus Robotics', name: 'Priya Menon', email: 'priya@nimbus.example', phone: null, card_count: 25,
    card_type: 'custom', delivery_city: 'Chennai', delivery_pin: '600042', needed_by: null, message: null,
  });
});

test('a quote request needs an email address or a phone number', () => {
  assert.ok(errorsFor({ ...valid, email: '', phone: '' }).includes('Give an email address or a phone number so we can reply.'));
  assert.equal(bulkQuoteSchema(TODAY).parse({ ...valid, email: '', phone: '98765 43210' }).phone, '98765 43210');
});

test('the number of cards must be a whole number from 1 to 100000', () => {
  assert.ok(errorsFor({ ...valid, card_count: '' }).includes('Enter how many cards you need.'));
  assert.ok(errorsFor({ ...valid, card_count: '0' }).includes('Enter how many cards you need.'));
  assert.ok(errorsFor({ ...valid, card_count: '1,000' }).includes('Enter how many cards you need, as a number.'));
  assert.ok(errorsFor({ ...valid, card_count: '2.5' }).includes('Enter a whole number of cards.'));
  assert.ok(errorsFor({ ...valid, card_count: '100001' }).includes('For more than 1,00,000 cards, tell us the number in your message.'));
  assert.equal(bulkQuoteSchema(TODAY).parse({ ...valid, card_count: 100000 }).card_count, 100000);
});

test('the card type must be one of the three offered', () => {
  assert.ok(errorsFor({ ...valid, card_type: 'gold' }).includes('Choose a card type.'));
  assert.ok(errorsFor({ ...valid, card_type: '' }).includes('Choose a card type.'));
});

test('the PIN code must be 6 digits and cannot start with 0', () => {
  assert.ok(errorsFor({ ...valid, delivery_pin: '012345' }).includes('Enter a 6-digit PIN code.'));
  assert.ok(errorsFor({ ...valid, delivery_pin: '60004' }).includes('Enter a 6-digit PIN code.'));
});

test('company, name and city are required', () => {
  assert.ok(errorsFor({ ...valid, company: ' ' }).includes('Enter your company or organisation name.'));
  assert.ok(errorsFor({ ...valid, name: '' }).includes('Enter your name.'));
  assert.ok(errorsFor({ ...valid, delivery_city: 'x' }).includes('Enter the city to deliver to.'));
});

test('the date needed can be today in India or later, never earlier', () => {
  assert.equal(bulkQuoteSchema(TODAY).parse({ ...valid, needed_by: TODAY }).needed_by, TODAY);
  assert.equal(bulkQuoteSchema(TODAY).parse({ ...valid, needed_by: '2027-03-01' }).needed_by, '2027-03-01');
  assert.ok(errorsFor({ ...valid, needed_by: '2027-01-09' }).includes('Choose today or a later date.'));
  assert.ok(errorsFor({ ...valid, needed_by: '10/01/2027' }).includes('Choose today or a later date.'));
  assert.ok(errorsFor({ ...valid, needed_by: '2027-02-30' }).includes('Choose today or a later date.'));
});

test('a short note is fine on a quote request, a very long one is refused', () => {
  assert.equal(bulkQuoteSchema(TODAY).parse({ ...valid, message: ' Logo on the front, please. ' }).message, 'Logo on the front, please.');
  assert.ok(errorsFor({ ...valid, message: 'x'.repeat(2001) }).includes('Please keep your message under 2,000 characters.'));
});

test('the Contact us form keeps its six topics; bulk requests only come from the quote form', () => {
  assert.deepEqual([...CONTACT_TOPICS], ['order', 'card', 'account', 'privacy', 'complaint', 'other']);
  assert.deepEqual([...SUPPORT_TOPICS], [...CONTACT_TOPICS, 'bulk']);
  assert.equal(SUPPORT_TOPIC_LABEL.bulk, 'A bulk or corporate order');
  const viaContact = supportMessageSchema.safeParse({ topic: 'bulk', name: 'Priya Menon', email: 'priya@nimbus.example', message: 'Please send a quote for 25 cards.' });
  assert.equal(viaContact.success, false);
});
