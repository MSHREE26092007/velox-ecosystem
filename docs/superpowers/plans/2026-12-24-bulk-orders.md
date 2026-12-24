# Bulk & Corporate Orders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public "Bulk & corporate orders" page whose quote form lands in the owner's Support inbox, plus "How ordering works" steps on the shop.

**Architecture:**
- Quote requests are a new `bulk` topic of the existing `support_messages` table (central project), with six nullable detail columns and checks.
- A zod schema factory validates them, and a server action saves them the way the Contact form does. The owner's Support page shows their details.
- The page and the shop section are static server components.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind 3, zod 3, Supabase (PGlite stand-in for tests), node:test, Playwright e2e (`e2e/run.sh`).

**Spec:** `docs/superpowers/specs/2026-12-24-bulk-orders-design.md`

## Global Constraints

- No prices, discounts, minimum quantities, GST invoices, logo-printing promises, client logos or reviews on the new page or the shop section.
- None of the reference site's wording, prices, client names or figures.
- Delivery wording says no more than the Shipping page does:
  - India addresses with a 6-digit PIN code
  - ready-made cards usually ship within 1–2 days after payment is confirmed
  - courier name and tracking number
  - transit depends on location and courier

  It may add exactly: "For team orders, the dispatch date is in your quote."
- Look: `bg-zinc-950` with emerald accents, `BackButton` at the top, and no sideways scroll at 390 px wide.
- Copy uses typographic apostrophes (’), like the rest of the site.
- The quote action follows `src/app/contact/actions.ts`: `runAction`, the hidden `website` field, `enforceRateLimit('bulk-quote', 5, 10 * 60_000)`, a zod parse and `getSessionUser`.
- Only the server (service role) reads or writes `support_messages`.
- Leave `velox-gravity/`, `prompts/` and the home page's "Velox Gravity CLI & Session Proxy" box untouched.
- Commit by explicit paths. Every commit message ends with this repo's two trailer lines (`Co-Authored-By: …`, `Claude-Session: …`).

## Review Focus

1. **The live database must be migrated before the new code runs.** The Support page selects the new columns, so deploying first breaks the owner's inbox. The Release section applies the migration and checks the columns before deploying.
2. **The Contact us form must keep working after the constraint change.** A contact message still needs 10 or more characters, and the bulk topic can't be sent through it. Covered by Task 1's unit test and Task 2's database refusals.
3. **"Needed by" set to today just after midnight in India is accepted.** The schema compares the date with India's day, which is passed in. Covered by Task 1's unit test at the `TODAY` boundary, and by the date field's `min` in Task 2.
4. **Odd card numbers get a clear message.** Covers "", "0", "2.5", "1,000" and 100001, in Task 1's unit test.
5. **A failed send keeps what was typed.** After the PIN error the person fixes only the PIN and sends again. Covered in Task 2's e2e step.

---

### Task 1: Quote request data and validation

**Files:**
- Create: `supabase/migrations/20261224120000_bulk_orders.sql`
- Modify: `src/lib/validators/support.ts`
- Modify: `src/components/policy/ContactForm.tsx`
- Modify: `src/lib/platform/support-inbox.ts`
- Test: `tests/unit/bulk-quote.test.mjs`

**Interfaces:**
- Consumes: nothing new.
- Produces, in `src/lib/validators/support.ts`, which keeps no runtime imports except `zod` so node can unit-test it:
  - `CONTACT_TOPICS = ['order', 'card', 'account', 'privacy', 'complaint', 'other'] as const`. These are the Contact form's choices, and `supportMessageSchema.topic` uses them.
  - `SUPPORT_TOPICS = [...CONTACT_TOPICS, 'bulk'] as const`, with `type SupportTopic`, and `SUPPORT_TOPIC_LABEL.bulk = 'A bulk or corporate order'`.
  - `BULK_CARD_TYPES = ['standard', 'custom', 'unsure'] as const`, with `type BulkCardType`. `BULK_CARD_TYPE_LABEL` maps them to `'Ready-made Velox card'`, `'With our logo or design (we confirm what’s possible)'` and `'Not sure yet'`.
  - `type BulkQuoteInput = { company: string; name: string; email?: string; phone?: string; card_count: string | number; card_type: string; delivery_city: string; delivery_pin: string; needed_by?: string; message?: string }`
  - `type BulkQuote = { company: string; name: string; email: string | null; phone: string | null; card_count: number; card_type: BulkCardType; delivery_city: string; delivery_pin: string; needed_by: string | null; message: string | null }`
  - `bulkQuoteSchema(today: string): z.ZodType<BulkQuote, z.ZodTypeDef, BulkQuoteInput>`, where `today` is `YYYY-MM-DD` in India.
- Produces, in `src/lib/platform/support-inbox.ts`:
  - `SupportMessage` gains `company`, `card_count`, `card_type`, `delivery_city`, `delivery_pin` and `needed_by`, all nullable, and its `message` becomes `string | null`. `MESSAGE_COLUMNS` selects the new columns.
  - `createBulkQuote(values: BulkQuote, userId: string | null): Promise<void>` inserts with `topic: 'bulk'` and `order_number: null`.

- [ ] **Step 1: Write the failing test `tests/unit/bulk-quote.test.mjs`**

```js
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
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test tests/unit/bulk-quote.test.mjs`
Expected: FAIL. `bulkQuoteSchema` is not a function, and `CONTACT_TOPICS` is undefined.

- [ ] **Step 3: Implement `bulkQuoteSchema(today)` and the topic split in `src/lib/validators/support.ts`**

- **Reuse:** the `optionalEmail` and `optionalPhone` helpers that are already there, and the same `email || phone` refine with `path: ['email']`.
- **Strings:** trim them. Use these minimum and maximum lengths and messages:
  - company: 2–120, "Enter your company or organisation name."
  - name: 2–80, "Enter your name."
  - delivery_city: 2–80, "Enter the city to deliver to."
- **`delivery_pin`:** remove whitespace, then check it against `/^[1-9][0-9]{5}$/`, with the message "Enter a 6-digit PIN code."
- **`card_count`:** accept a string or a number, and check in this order:
  1. empty: "Enter how many cards you need."
  2. `Number(value)` not finite: "… , as a number."
  3. not an integer: "Enter a whole number of cards."
  4. below 1: "Enter how many cards you need."
  5. above 100000: "For more than 1,00,000 cards, tell us the number in your message."
- **`card_type`:** `z.enum(BULK_CARD_TYPES)`, with the message "Choose a card type." for any other value.
- **`needed_by`:** empty becomes `null`. Otherwise it must be a real calendar date in `YYYY-MM-DD` form that is `>= today`. If not: "Choose today or a later date."
- **`message`:** optional and trimmed. Empty becomes `null`. The maximum is 2000, with the message "Please keep your message under 2,000 characters."

- [ ] **Step 4: Point the Contact form at `CONTACT_TOPICS`**

In `src/components/policy/ContactForm.tsx`, the topic `<select>` maps `CONTACT_TOPICS` (it shows labels from `SUPPORT_TOPIC_LABEL`).

- [ ] **Step 5: Write the migration `supabase/migrations/20261224120000_bulk_orders.sql`**

The constraint names come from the live table, which uses Postgres's default names:

```sql
-- Bulk & corporate quote requests, sent from the /bulk-orders page into the owner's Support inbox.
alter table public.support_messages drop constraint if exists support_messages_topic_check;
alter table public.support_messages add constraint support_messages_topic_check
  check (topic in ('order', 'card', 'account', 'privacy', 'complaint', 'other', 'bulk'));

alter table public.support_messages
  add column if not exists company text check (company is null or char_length(company) between 2 and 120),
  add column if not exists card_count integer check (card_count is null or card_count between 1 and 100000),
  add column if not exists card_type text check (card_type is null or card_type in ('standard', 'custom', 'unsure')),
  add column if not exists delivery_city text check (delivery_city is null or char_length(delivery_city) between 2 and 80),
  add column if not exists delivery_pin text check (delivery_pin is null or delivery_pin ~ '^[1-9][0-9]{5}$'),
  add column if not exists needed_by date;

-- A quote request may come without a message; every other topic still needs one of 10 or more characters.
alter table public.support_messages alter column message drop not null;
alter table public.support_messages drop constraint if exists support_messages_message_check;
alter table public.support_messages add constraint support_messages_message_check
  check (message is null or char_length(message) between 1 and 2000);
alter table public.support_messages drop constraint if exists support_messages_message_required;
alter table public.support_messages add constraint support_messages_message_required
  check (topic = 'bulk' or (message is not null and char_length(message) >= 10));

-- A quote request needs the details to quote on.
alter table public.support_messages drop constraint if exists support_messages_bulk_details;
alter table public.support_messages add constraint support_messages_bulk_details
  check (topic <> 'bulk' or (company is not null and card_count is not null and card_type is not null
                             and delivery_city is not null and delivery_pin is not null));
```

- [ ] **Step 6: Extend `SupportMessage`, `MESSAGE_COLUMNS` and add `createBulkQuote` in `src/lib/platform/support-inbox.ts`**

- [ ] **Step 7: Run the unit tests and the type check**

Run: `npm run test:unit && npx tsc --noEmit`
Expected: `# fail 0` (42 tests: 33 before, plus 9), and the type check exits 0.

- [ ] **Step 8: Commit**

```bash
git add supabase/migrations/20261224120000_bulk_orders.sql src/lib/validators/support.ts src/components/policy/ContactForm.tsx src/lib/platform/support-inbox.ts tests/unit/bulk-quote.test.mjs
git commit -m "Store bulk and corporate quote requests in the Support inbox"
```

---

### Task 2: The Bulk & corporate orders page, its quote form, and the owner's view

**Files:**
- Create: `src/app/bulk-orders/page.tsx`
- Create: `src/app/bulk-orders/actions.ts`
- Create: `src/components/bulk/BulkQuoteForm.tsx`
- Modify: `src/app/owner/support/page.tsx`
- Modify: `src/app/sitemap.ts`
- Modify: `src/app/page.tsx`
- Test: `e2e/shared.mjs` (three steps right after the "Support inbox: …" step)
- Test: `e2e/home.mjs` (add `/bulk-orders` to the "back buttons" step's list of public pages, expecting `/`)

**Interfaces:**
- Consumes (Task 1): `bulkQuoteSchema`, `BulkQuoteInput`, `BULK_CARD_TYPES`, `BULK_CARD_TYPE_LABEL`, `createBulkQuote` and `SupportMessage`.
- Produces:
  - `sendBulkQuoteAction(input: BulkQuoteInput & { website?: string }): Promise<ActionResult<null>>`, in `src/app/bulk-orders/actions.ts`. It parses with `bulkQuoteSchema(todayInIndia())`.
  - The client component `BulkQuoteForm()`.
  - The route `/bulk-orders`.

**Content the tests rely on:**
- **Metadata:** `policyMetadata('Bulk & corporate orders', 'Velox NFC cards for startups, companies and teams: how team orders, delivery and activation work, and how to get a quote.', '/bulk-orders')`.
- **Headings:**
  - The h1 is "Bulk & corporate orders", with a "Get a team quote" link to `#quote` near the top.
  - The h2s, in order: "Who it’s for", "How a team order works", "Delivery", "Common questions", "Get a team quote" (`id="quote"`).
- **Who it's for and the steps:** the three groups and the six steps, exactly as listed in the spec.
- **Delivery:** includes "We deliver to addresses in India with a valid 6-digit PIN code." and "For team orders, the dispatch date is in your quote.". It links to `/shipping` and `/refunds`.
- **Common questions:** each answered only with what's true today:
  - Does the other person need an app?
  - iPhone and Android
  - changing details later
  - a lost card, or someone who leaves
  - the fee for the card page (it's free)
  - the company logo (tell us; your quote confirms it)
  - delivery time
  - delivery outside India (not yet)
  - how to pay (your quote explains)
- **Form fields, by label:**
  - "Company or organisation", "Your name", "Email", "Phone or WhatsApp"
  - "Number of cards" (`type=number`, `min=1`)
  - "Card type": a select whose placeholder is "Choose one", with the `BULK_CARD_TYPE_LABEL` options
  - "Delivery city", "PIN code" (`inputMode=numeric`, no `pattern`)
  - "Needed by (optional)" (`type=date`, `min` = today in India)
  - "Anything else? (optional)"
- **Form text:**
  - The hint reads "Give an email address or a phone number, or both, so we can reply."
  - The button reads "Send quote request".
  - The success message reads "Thank you. Your request has reached us, and we will reply by email or phone with your quote." The form clears only on success.
  - "Need just one card? The card shop is quicker." links to `/shop`.
- **Page footer nav:** the five policy links from `PolicyPage`, plus "Card shop".
- **Home page:**
  - A footer link "Bulk & corporate orders" goes to `/bulk-orders`.
  - A header link "Bulk orders" shows only from the `sm` width up (`hidden sm:inline-flex`).
- **Sitemap:** `/bulk-orders`, `changeFrequency: 'monthly'`, `priority: 0.6`.
- **Owner Support page, for `topic === 'bulk'`:**
  - A details line: `{company} · {card_count} cards · {BULK_CARD_TYPE_LABEL[card_type]} · Deliver to {delivery_city} {delivery_pin}`, plus ` · Needed by {formatDay(needed_by)}` when there is a date. It uses `break-words`.
  - The message paragraph shows only when there is a message.
  - The email chip's subject is "Your Velox Connect quote". Other topics keep "Your message to Velox Connect".

- [ ] **Step 1: Write the failing tests**

In `e2e/home.mjs`, add `'/bulk-orders'` to the back-button step's list of pages whose Back button reaches `'/'`.

In `e2e/shared.mjs`, add these steps right after the "Support inbox: …" step:

```js
const indiaDay = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + offsetDays * 86_400_000));
const PHONE_CONTEXT = { userAgent: PHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

await step('bulk orders: the page is public and linked from the home page and the sitemap; it explains who it’s for, the steps, delivery and common questions, shows no prices, and fits a phone', async () => {
  const guest = await newPage('bulk-guest', PHONE_CONTEXT);
  await guest.goto(APP);
  const footerLink = guest.getByRole('link', { name: 'Bulk & corporate orders' });
  assert.equal(await footerLink.getAttribute('href'), '/bulk-orders');
  await footerLink.click();
  await guest.waitForURL(onPath('/bulk-orders'));
  await guest.getByRole('heading', { name: 'Bulk & corporate orders', level: 1 }).waitFor();
  for (const name of ['Who it’s for', 'How a team order works', 'Delivery', 'Common questions', 'Get a team quote']) {
    await guest.getByRole('heading', { name, level: 2 }).waitFor();
  }
  await guest.getByText('We deliver to addresses in India with a valid 6-digit PIN code.').waitFor();
  await guest.getByText('For team orders, the dispatch date is in your quote.', { exact: false }).first().waitFor();
  assert.ok(!(await guest.locator('main').innerText()).includes('₹'), 'the bulk orders page shows no prices');
  assert.equal(await guest.locator('[data-back-button]').count(), 1);
  const overflow = await guest.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `the bulk orders page scrolls sideways by ${overflow}px on a phone`);
  await shot(guest, '40-bulk-orders-mobile');
  const sitemap = await (await fetch(`${APP}/sitemap.xml`)).text();
  assert.ok(sitemap.includes(`${APP}/bulk-orders`), 'the sitemap lists /bulk-orders');
  await guest.goto(`${APP}/contact`);
  assert.equal(await guest.getByLabel('What is it about?').locator('option', { hasText: 'bulk' }).count(), 0, 'Contact us has no bulk topic');
  await guest.context().close();
});

await step('bulk orders: a company asks for a quote on a phone; mistakes are explained without losing what was typed, and a bot filling the hidden field is dropped', async () => {
  const guest = await newPage('bulk-quote', PHONE_CONTEXT);
  await guest.goto(`${APP}/bulk-orders`);
  const needed = indiaDay(30);
  assert.equal(await guest.getByLabel('Needed by (optional)').getAttribute('min'), indiaDay(0), 'dates before today in India cannot be picked');
  await guest.getByLabel('Company or organisation').fill('Nimbus Robotics');
  await guest.getByLabel('Your name').fill('Priya Menon');
  await guest.getByLabel('Number of cards').fill('25');
  await guest.getByLabel('Card type').selectOption('custom');
  await guest.getByLabel('Delivery city').fill('Chennai');
  await guest.getByLabel('PIN code').fill('012345');
  await guest.getByLabel('Needed by (optional)').fill(needed);
  await guest.getByLabel('Anything else? (optional)').fill('Logo on the front, please. Names in English.');
  const send = guest.getByRole('button', { name: 'Send quote request' });
  await send.click();
  await guest.getByText('Enter a 6-digit PIN code.').waitFor({ timeout: 15000 });
  await guest.getByLabel('PIN code').fill('600 042');
  await send.click();
  await guest.getByText('Give an email address or a phone number so we can reply.').waitFor({ timeout: 15000 });
  await guest.getByLabel('Email').fill('priya@nimbus.example');
  await send.click();
  await guest.getByText('Thank you. Your request has reached us', { exact: false }).waitFor({ timeout: 15000 });
  assert.equal(await guest.getByLabel('Company or organisation').inputValue(), '', 'the form is cleared after sending');
  await shot(guest, '41-bulk-quote-sent');
  const saved = await mockSql(
    `select topic, company, name, email, phone, card_count, card_type, delivery_city, delivery_pin, needed_by::text as needed_by, message, order_number, status
       from public.support_messages where topic = 'bulk'`
  );
  assert.deepEqual(saved, [{
    topic: 'bulk', company: 'Nimbus Robotics', name: 'Priya Menon', email: 'priya@nimbus.example', phone: null, card_count: 25,
    card_type: 'custom', delivery_city: 'Chennai', delivery_pin: '600042', needed_by: needed,
    message: 'Logo on the front, please. Names in English.', order_number: null, status: 'new',
  }]);

  await guest.getByLabel('Company or organisation').fill('Spam Corp');
  await guest.getByLabel('Your name').fill('Spam Bot');
  await guest.getByLabel('Email').fill('bot@spam.example');
  await guest.getByLabel('Number of cards').fill('5');
  await guest.getByLabel('Card type').selectOption('standard');
  await guest.getByLabel('Delivery city').fill('Mumbai');
  await guest.getByLabel('PIN code').fill('400001');
  await guest.locator('input[name=website]').evaluate((input) => { input.value = 'https://spam.example'; });
  await send.click();
  // The earlier "Thank you" is still on screen, so wait for this send to finish: a successful send clears the form.
  await guest.waitForFunction(() => document.querySelector('input[name=company]')?.value === '', null, { timeout: 15000 });
  assert.equal((await mockSql(`select count(*)::int as n from public.support_messages where topic = 'bulk'`))[0].n, 1, 'the bot request was not saved');

  // The database itself refuses a contact message without text, and a quote request without its details.
  await assert.rejects(() => mockSql(`insert into public.support_messages (topic, name, email, message) values ('other', 'No Text', 'a@b.example', null)`));
  await assert.rejects(() => mockSql(`insert into public.support_messages (topic, name, email) values ('bulk', 'No Details', 'a@b.example')`));
  await guest.context().close();
});

await step('bulk orders: the owner sees the quote request in the Support inbox with its details, replies with the quote subject, and marks it done', async () => {
  const needed = indiaDay(30);
  const neededLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(`${needed}T12:00:00+05:30`));
  await pageA.goto(`${APP}/owner`);
  const inboxLink = pageA.getByRole('link', { name: /Support inbox/ });
  await inboxLink.getByText('1 new').waitFor();
  await inboxLink.click();
  await pageA.waitForURL(onPath('/owner/support'));
  const item = pageA.locator('li', { hasText: 'Priya Menon' });
  await item.getByText('A bulk or corporate order', { exact: false }).waitFor();
  for (const text of ['Nimbus Robotics', '25 cards', 'With our logo or design', 'Deliver to Chennai 600042', `Needed by ${neededLabel}`, 'Logo on the front, please.']) {
    await item.getByText(text, { exact: false }).first().waitFor();
  }
  assert.equal(
    await item.getByRole('link', { name: 'priya@nimbus.example' }).getAttribute('href'),
    `mailto:priya@nimbus.example?subject=${encodeURIComponent('Your Velox Connect quote')}`
  );
  await shot(pageA, '42-owner-support-bulk');
  await item.getByRole('button', { name: 'Mark as done' }).click();
  await pageA.getByText('No new messages.').waitFor({ timeout: 15000 });
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `SKIP_BUILD=1 bash e2e/run.sh shared`. This reuses the last build, which has no bulk page.
Expected: FAIL at "bulk orders: the page is public…", because there's no link named "Bulk & corporate orders".

- [ ] **Step 3: Implement `sendBulkQuoteAction` in `src/app/bulk-orders/actions.ts`**
- [ ] **Step 4: Implement `BulkQuoteForm` in `src/components/bulk/BulkQuoteForm.tsx`**

Model it on `ContactForm`: the same `Field`/`TextInput`/`TextArea`/`Notice`/`PrimaryButton` parts and the hidden `website` field. Reset the form only when sending succeeds.

- [ ] **Step 5: Implement the page in `src/app/bulk-orders/page.tsx`**

It is static. Give it its own wide frame (`max-w-4xl`), with `BackButton href="/"` first.

- [ ] **Step 6: Show quote details on the owner's Support page**
- [ ] **Step 7: Add the home page links and the sitemap entry**
- [ ] **Step 8: Run the tests and see them pass**

Run: `npx tsc --noEmit && bash e2e/run.sh shared`, then `sleep 8 && SKIP_BUILD=1 bash e2e/run.sh home`.
Expected: `52 passed, 0 failed` for shared and `20 passed, 0 failed` for home.

- [ ] **Step 9: Commit**

```bash
git add src/app/bulk-orders/page.tsx src/app/bulk-orders/actions.ts src/components/bulk/BulkQuoteForm.tsx src/app/owner/support/page.tsx src/app/sitemap.ts src/app/page.tsx e2e/shared.mjs e2e/home.mjs
git commit -m "Add a Bulk & corporate orders page with a team quote form"
```

---

### Task 3: How ordering works, on the shop

**Files:**
- Create: `src/components/shop/HowOrderingWorks.tsx`
- Modify: `src/app/shop/page.tsx`
- Test: `e2e/shared.mjs` (the policy-links step near the top, and one step after Task 2's steps)

**Interfaces:**
- Consumes: nothing.
- Produces: the server component `HowOrderingWorks()` (no props), rendered after the catalog or the closed notice.

**Copy the tests rely on:**
- The h2 is "How ordering works", followed by an `<ol>` of five steps, each a title and a sentence:
  1. "Choose your cards": "Pick a card and how many you need."
  2. "Sign in and add your address": "Sign in, or create a free account, and tell us where to deliver in India."
  3. "Pay by UPI": "Pay with any UPI app, then enter the UPI reference number on your order page."
  4. "We ship it": "We confirm your payment and usually ship within 1–2 days. Your order page shows the courier and tracking number."
  5. "Tap to activate": "Tap the new card on your phone and link it to your Velox card page, or type the code printed on the card."
- A link reads "Ordering for a team or company? Get a quote" and goes to `/bulk-orders`.

- [ ] **Step 1: Write the failing tests**

In the step "home, sign-up, shop and sitemap link to the five policy pages…", right after `await page.goto(`${APP}/shop`);` (the shop is still closed there), add:

```js
  await page.getByText('The shop is closed right now').waitFor();
  await page.getByRole('heading', { name: 'How ordering works', level: 2 }).waitFor();
  assert.equal(await page.getByRole('link', { name: /Get a quote/ }).getAttribute('href'), '/bulk-orders', 'a closed shop still points teams to quotes');
```

After Task 2's three steps, add:

```js
await step('shop: how ordering works sits under the open catalog, with five steps and a link to team quotes', async () => {
  const buyer = await newPage('shop-steps', PHONE_CONTEXT);
  await buyer.goto(`${APP}/shop`);
  assert.equal(await buyer.getByText('The shop is closed right now').count(), 0, 'the shop is open at this point');
  const how = buyer.locator('section', { has: buyer.getByRole('heading', { name: 'How ordering works', level: 2 }) });
  assert.equal(await how.locator('ol > li').count(), 5);
  for (const title of ['Choose your cards', 'Sign in and add your address', 'Pay by UPI', 'We ship it', 'Tap to activate']) {
    await how.getByText(title, { exact: true }).waitFor();
  }
  await how.getByText('usually ship within 1–2 days', { exact: false }).waitFor();
  const overflow = await buyer.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `the shop scrolls sideways by ${overflow}px on a phone`);
  await shot(buyer, '43-shop-how-ordering');
  await how.getByRole('link', { name: /Get a quote/ }).click();
  await buyer.waitForURL(onPath('/bulk-orders'));
  await buyer.context().close();
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `SKIP_BUILD=1 bash e2e/run.sh shared`. This uses Task 2's build, which has no shop section.
Expected: FAIL in the policy-links step, because there's no "How ordering works" heading.

- [ ] **Step 3: Implement `HowOrderingWorks` and render it on `/shop` in both states**
- [ ] **Step 4: Run the tests and see them pass**

Run: `npx tsc --noEmit && bash e2e/run.sh shared`
Expected: `53 passed, 0 failed`.

- [ ] **Step 5: Commit**

```bash
git add src/components/shop/HowOrderingWorks.tsx src/app/shop/page.tsx e2e/shared.mjs
git commit -m "Show how ordering works on the shop, with a link to team quotes"
```

---

## Final checks

- `npm run test:unit`: expect `# fail 0`.
- `npx tsc --noEmit`: expect exit 0.
- Run `bash e2e/run.sh home`, then each of these with `sleep 8` before it:
  - `SKIP_BUILD=1 bash e2e/run.sh shared`: `53 passed, 0 failed`
  - `customer`: `28 passed, 0 failed`
  - `dedicated`: `27 passed, 0 failed`

  For home, expect `20 passed, 0 failed`.
- Take screenshots for the owner's preview, on a phone and a computer: `/bulk-orders`, the quote form after sending, the shop section and the owner's inbox.

## Release (only after the owner says to merge and deploy)

1. Apply `supabase/migrations/20261224120000_bulk_orders.sql` to the live central project with the Management API (read-write SQL).
2. With a read-only query, check that the six new columns and `support_messages_bulk_details` exist.
3. Merge the pull request and deploy. Then check that `/bulk-orders` and `/shop` return 200 on the live site and show their new headings.
