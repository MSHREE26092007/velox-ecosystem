// End-to-end walk through Velox Connect against the local Supabase stand-in.
// Usage: bash e2e/run.sh dedicated   (builds and starts the app on :3000 and the stand-in on :54321)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// Playwright comes from e2e/node_modules or a copy already installed on the computer (see e2e/README.md).
const { chromium } = require('playwright');

const APP = 'http://localhost:3000';
const MOCK = 'http://localhost:54321';
const SHOTS = new URL('./.run/shots/', import.meta.url).pathname;
const REPO = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
fs.mkdirSync(SHOTS, { recursive: true });

const A = { name: 'Ananya Sharma', email: 'ananya@shree.example', password: 'Velox-pass-2026', slug: 'ananya', business: 'Shree Groups' };
const B = { name: 'Rohan Iyer', email: 'rohan@iyer.example', password: 'Rohan-pass-2026', slug: 'rohan-iyer', business: 'Iyer Textiles' };
const C = { name: 'Meera Nair', email: 'meera@nair.example', password: 'Meera-pass-2026', slug: 'meera', business: 'Nair Foods' };
const E = { name: 'Esha Kapoor', email: 'esha@kapoor.example', password: 'Esha-pass-2026', slug: 'esha', business: 'Kapoor Prints' };
// Test-only keys come from e2e/run.sh, which makes them once per checkout.
const MGMT_TOKEN = process.env.MOCK_MGMT_TOKEN;
assert.ok(MGMT_TOKEN && process.env.MOCK_CP_ANON_KEY, 'Run the suites with e2e/run.sh, which makes the test-only keys.');

// ---------------------------------------------------------------- helpers
let passed = 0;
let failed = 0;
const problems = [];
async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    passed += 1;
    console.log(`  ok   ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    failed += 1;
    problems.push(`${name}: ${error.message.split('\n')[0]}`);
    console.log(`  FAIL ${name}\n       ${error.message.split('\n').slice(0, 4).join('\n       ')}`);
  }
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    let c = (crc ^ byte) & 0xff;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(width, height, color) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = color(x / width, y / height);
      const o = y * (width * 3 + 1) + 1 + x * 3;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
const AVATAR = png(160, 160, (x, y) => [16 + 40 * x, 120 + 100 * y, 110 + 60 * x]);
const PRODUCT_PHOTO = png(240, 180, (x, y) => [230 - 60 * y, 150 + 80 * x, 40]);
const BROCHURE = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n' +
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'
);

async function mockSql(query, params = [], project = 'cp') {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: 'POST', body: JSON.stringify({ query, params, project }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`mock sql failed: ${body.message}`);
  return body;
}
async function mockState() {
  return (await fetch(`${MOCK}/__mock/state`)).json();
}

// CHROMIUM_PATH can point at an installed Chromium when Playwright's own browser download doesn't match it.
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const browserErrors = [];
function watch(page, who) {
  page.on('pageerror', (error) => browserErrors.push(`${who}: ${error.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') browserErrors.push(`${who} console: ${msg.text().slice(0, 300)}`);
  });
  page.on('dialog', (dialog) => dialog.accept());
  page.on('response', (response) => {
    if (response.status() >= 400) browserErrors.push(`${who} HTTP ${response.status()} ${response.url().replace(/token=[^&]+/, 'token=…')}`);
  });
  return page;
}
async function newPage(who, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'Asia/Kolkata', locale: 'en-IN', ...options });
  return watch(await context.newPage(), who);
}
async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage });
}

async function signUpAndOnboard(page, person, { phone }) {
  await page.goto(`${APP}/signup`);
  await page.getByLabel('Full name').fill(person.name);
  await page.getByLabel('Work email').fill(person.email);
  await page.getByLabel('Password').fill(person.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/onboarding', { timeout: 20000 });
  const fullName = page.getByLabel('Your full name');
  if (!(await fullName.inputValue())) await fullName.fill(person.name);
  await page.getByLabel('Business name').fill(person.business);
  await page.getByLabel('Role').fill('Founder');
  await page.getByLabel('Phone / WhatsApp').fill(phone);
  await page.getByLabel('Card address').fill(person.slug);
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Create my private workspace' }).click();
}

// ---------------------------------------------------------------- run
console.log('Velox Connect end-to-end run');
const pageA = await newPage('A');
const pageB = await newPage('B');
const visitor = await newPage('visitor', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
let tenantA;
let tenantB;

await step('home page shows sign-up, directory and no setup warning', async () => {
  await pageA.goto(APP);
  await pageA.getByRole('link', { name: 'Get your Velox card' }).waitFor();
  assert.equal(await pageA.getByText('Platform setup needed').count(), 0);
  await shot(pageA, '01-home');
});

// The app runs without SUPABASE_ACCESS_TOKEN: the owner pastes it on /setup instead.
const early = await newPage('early');
await step('without a Supabase token, a new member\u2019s setup waits for the owner', async () => {
  await signUpAndOnboard(early, E, { phone: '+91 95555 01234' });
  await early.getByText(/Waiting for the Velox team/).waitFor({ timeout: 20000 });
  const [tenantE] = await mockSql(`select provisioning_state, project_ref from public.tenants where slug = $1`, [E.slug]);
  assert.equal(tenantE.provisioning_state, 'pending');
  assert.equal(tenantE.project_ref, null);
});

await step('owner connects Supabase on the setup page: wrong keys are refused with plain messages', async () => {
  const setup = await newPage('setup', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await setup.goto(`${APP}/setup`);
  await setup.getByRole('heading', { name: 'Connect Supabase' }).waitFor();
  assert.equal(await setup.getByRole('link', { name: /your Supabase access tokens/ }).getAttribute('href'), 'https://supabase.com/dashboard/account/tokens');
  const field = setup.getByLabel('Supabase access token');
  const connect = setup.getByRole('button', { name: 'Connect Supabase' });
  await field.fill(`sb_secret_test_${crypto.randomBytes(8).toString('hex')}`);
  await connect.click();
  await setup.getByText('That is a project API key, not an access token.').waitFor();
  await field.fill('my token');
  await connect.click();
  await setup.getByText(/doesn.t look like a Supabase access token/).waitFor();
  await field.fill('sbp_' + 'f'.repeat(40));
  await connect.click();
  await setup.getByText('Supabase did not accept this token.').waitFor();
  assert.equal((await mockSql(`select count(*)::int as n from public.platform_settings`))[0].n, 0, 'nothing saved yet');
  await field.fill(`  ${MGMT_TOKEN}  `);
  await connect.click();
  await setup.getByText('Connected. New members now get their own private database automatically.').waitFor({ timeout: 20000 });
  await setup.getByRole('heading', { name: 'Supabase is connected' }).waitFor();
  await setup.getByRole('button', { name: 'Replace token' }).waitFor();
  const [row] = await mockSql(`select management_token_ciphertext, management_token_set_by from public.platform_settings`);
  assert.ok(row.management_token_ciphertext.startsWith('v1:'), 'token stored encrypted');
  assert.ok(!row.management_token_ciphertext.includes(MGMT_TOKEN), 'ciphertext does not contain the token');
  assert.equal(row.management_token_set_by, 'setup page');
  const html = await (await fetch(`${APP}/setup`)).text();
  assert.ok(!html.includes(MGMT_TOKEN), 'the page never shows the token');
  await shot(setup, '00-setup-connected', false);
  await setup.context().close();
});

await step('the waiting member\u2019s setup carries on by itself once Supabase is connected', async () => {
  await early.waitForURL('**/dashboard', { timeout: 60000 });
  const [tenantE] = await mockSql(`select provisioning_state, project_ref, provisioning_error from public.tenants where slug = $1`, [E.slug]);
  assert.equal(tenantE.provisioning_state, 'active');
  assert.match(tenantE.project_ref, /^[a-z]{20}$/);
  assert.equal(tenantE.provisioning_error, null);
  await early.context().close();
});

await step('member A signs up and a private database is created for them', async () => {
  await signUpAndOnboard(pageA, A, { phone: '+91 98765 43210' });
  await pageA.getByText('Your card link').waitFor();
  await shot(pageA, '02-onboarding-progress', false);
  await pageA.waitForURL('**/dashboard', { timeout: 60000 });
  [tenantA] = await mockSql(`select * from public.tenants where slug = $1`, [A.slug]);
  assert.equal(tenantA.provisioning_state, 'active');
  assert.match(tenantA.project_ref, /^[a-z]{20}$/);
  assert.ok(tenantA.secret_key_ciphertext.startsWith('v1:'), 'secret key is stored encrypted');
  const migrationNames = fs
    .readdirSync(path.join(REPO, 'supabase/tenant-migrations'))
    .filter((file) => /^\d{4}_[a-z0-9_]+\.sql$/.test(file))
    .sort()
    .map((file) => file.replace(/\.sql$/, ''));
  assert.equal(tenantA.schema_version, migrationNames.at(-1));
  const state = await mockState();
  const project = state.projects.find((p) => p.ref === tenantA.project_ref);
  assert.deepEqual(project.migrations.map((m) => m.name), migrationNames, 'every tenant setup file applied once, in order');
  const secret = project.keys.find((k) => k.type === 'secret').api_key;
  assert.ok(!tenantA.secret_key_ciphertext.includes(secret), 'ciphertext does not contain the key');
  const [profile] = await mockSql(`select slug, full_name, email from public.profiles`, [], tenantA.project_ref);
  assert.deepEqual(profile, { slug: A.slug, full_name: A.name, email: A.email });
});

await step('A edits the card: details, photo and catalog PDF', async () => {
  await pageA.goto(`${APP}/dashboard`);
  await pageA.getByLabel('Industry').first().fill('NFC hardware & events');
  await pageA.getByLabel('Short bio').fill('We make smart NFC business cards for founders and event teams.');
  await pageA.getByLabel('Website').fill('https://shree.example');
  await pageA.getByLabel('City / location').fill('Ahmedabad, Gujarat');
  await pageA.getByLabel('UPI ID').fill('ananya@okaxis');
  await pageA.getByRole('button', { name: 'Save card' }).click();
  await pageA.getByText('Card saved.').waitFor();
  await pageA.locator('input[type=file][accept*="image"]').first().setInputFiles({ name: 'ananya.png', mimeType: 'image/png', buffer: AVATAR });
  await pageA.getByText('Photo updated.').waitFor({ timeout: 20000 });
  await pageA.locator('input[type=file][accept*="pdf"]').first().setInputFiles({ name: 'Shree Catalog 2027.pdf', mimeType: 'application/pdf', buffer: BROCHURE });
  await pageA.getByText('Catalog PDF uploaded.').waitFor({ timeout: 20000 });
  const [profile] = await mockSql(`select industry, location, upi_id, avatar_url, catalog_pdf_url from public.profiles`, [], tenantA.project_ref);
  assert.equal(profile.upi_id, 'ananya@okaxis');
  assert.match(profile.avatar_url, new RegExp(`/t/${tenantA.project_ref}/storage/v1/object/public/public-media/`));
  assert.match(profile.catalog_pdf_url, /public-media\/catalog\//);
  const photo = await fetch(profile.avatar_url);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  await shot(pageA, '03-dashboard-card');
});

await step('A lists themselves in the founder directory', async () => {
  await pageA.getByText('List me in the founder directory').click();
  await pageA.getByLabel('One-line pitch').fill('Smart NFC cards for founders.');
  await pageA.getByLabel('Tags').fill('nfc, events, b2b');
  await pageA.getByRole('button', { name: 'Save directory listing' }).click();
  await pageA.getByText('You are listed in the founder directory.').waitFor();
  const notListed = await (await fetch(`${APP}/directory?q=rohan`)).text();
  assert.ok(notListed.includes('No founders match'), 'members who did not opt in are not listed');
  await pageA.goto(`${APP}/directory?q=nfc ahmedabad`);
  await pageA.getByRole('heading', { name: A.name }).waitFor();
  await shot(pageA, '04-directory');
});

await step('A adds products with photos to the catalog', async () => {
  await pageA.goto(`${APP}/dashboard?tab=catalog`);
  await pageA.getByRole('button', { name: 'Add product' }).click();
  await pageA.getByLabel('Name', { exact: true }).fill('NFC PVC Card (NTAG213)');
  await pageA.getByLabel('Price (₹)').fill('149');
  await pageA.getByLabel('Unit').fill('card');
  await pageA.getByLabel('SKU / code').fill('VX-213');
  await pageA.getByLabel('Description').fill('Matte PVC card with your link and QR backup.');
  await pageA.locator('form input[type=file]').setInputFiles({ name: 'pvc-card.png', mimeType: 'image/png', buffer: PRODUCT_PHOTO });
  await pageA.getByRole('button', { name: 'Save product' }).click();
  await pageA.getByText('NFC PVC Card (NTAG213) saved.').waitFor({ timeout: 20000 });
  await pageA.getByRole('button', { name: 'Add product' }).click();
  await pageA.getByLabel('Name', { exact: true }).fill('Metal NFC Card with a very long name that should wrap neatly on small phone screens');
  await pageA.getByLabel('Price (₹)').fill('999');
  await pageA.getByRole('button', { name: 'Save product' }).click();
  await pageA.getByText('saved.').waitFor({ timeout: 20000 });
  const products = await mockSql(`select name, price, image_url from public.products order by price`, [], tenantA.project_ref);
  assert.equal(products.length, 2);
  assert.match(products[0].image_url, /public-media\/products\//);
  await shot(pageA, '05-catalog');
});

await step('visitor taps A\u2019s card on a phone: details, Call, Email, products with photos', async () => {
  await visitor.goto(`${APP}/c/${A.slug}`);
  await visitor.getByRole('heading', { name: A.name }).first().waitFor();
  assert.ok((await visitor.getByRole('link', { name: 'Call' }).getAttribute('href')).startsWith('tel:'));
  assert.ok((await visitor.getByRole('link', { name: 'Email' }).getAttribute('href')).startsWith(`mailto:${A.email}`));
  assert.equal(await visitor.getByText('This is your card').count(), 0);
  const productImages = visitor.locator(`img[src*="/storage/v1/object/public/public-media/products/"]`);
  assert.ok((await productImages.count()) >= 1, 'product photo shown');
  const overflow = await visitor.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `page scrolls sideways by ${overflow}px on a phone`);
  await shot(visitor, '06-card-mobile');
});

await step('visitor sends their details and a brochure PDF to A', async () => {
  await visitor.getByRole('button', { name: /Connect Back/ }).click();
  await visitor.getByPlaceholder('Aarav Sharma').fill('Kabir Mehta');
  await visitor.getByPlaceholder('+91 98765 43210').fill('+91 99887 76655');
  await visitor.getByPlaceholder('Acme Packaging Pvt Ltd').fill('Mehta Packaging');
  await visitor.getByPlaceholder('you@company.com').fill('kabir@mehta.example');
  await visitor.getByPlaceholder(/Met at booth/).fill('Met at the Ahmedabad founders meetup. Need 500 cards.');
  await visitor.locator('input[type=file][accept*=".pdf"]').setInputFiles({ name: 'Mehta brochure.pdf', mimeType: 'application/pdf', buffer: BROCHURE });
  await visitor.getByRole('button', { name: /Submit Connection/ }).click();
  await visitor.getByText('Catalog & Contact Shared!').waitFor({ timeout: 20000 });
  await shot(visitor, '07-lead-sent-mobile', false);
  const leads = await mockSql(`select customer_name, catalog_storage_path, visitor_slug from public.connections`, [], tenantA.project_ref);
  assert.equal(leads.length, 1);
  assert.match(leads[0].catalog_storage_path, /^leads\/[0-9a-f-]{36}\/.+\.pdf$/);
  const state = await mockState();
  const project = state.projects.find((p) => p.ref === tenantA.project_ref);
  assert.ok(project.objects.includes(`received-catalogs/${leads[0].catalog_storage_path}`), 'brochure stored in A\u2019s own storage');
});

await step('member B signs up and gets a separate database', async () => {
  await signUpAndOnboard(pageB, B, { phone: '+91 91234 56789' });
  await pageB.waitForURL('**/dashboard', { timeout: 60000 });
  [tenantB] = await mockSql(`select * from public.tenants where slug = $1`, [B.slug]);
  assert.equal(tenantB.provisioning_state, 'active');
  assert.notEqual(tenantB.project_ref, tenantA.project_ref);
  const leadsInB = await mockSql(`select count(*)::int as n from public.connections`, [], tenantB.project_ref);
  assert.equal(leadsInB[0].n, 0, 'B cannot see A\u2019s leads: they live in a different database');
});

await step('B saves A\u2019s card to contacts and sends a prefilled intro', async () => {
  await pageB.goto(`${APP}/c/${A.slug}`);
  await pageB.getByRole('button', { name: 'Save to my Velox contacts' }).click();
  await pageB.getByText('Saved to your Velox contacts').waitFor();
  await pageB.getByRole('button', { name: /Connect Back/ }).click();
  assert.equal(await pageB.getByPlaceholder('Aarav Sharma').inputValue(), B.name, 'name prefilled for members');
  await pageB.getByRole('button', { name: /Submit Connection/ }).click();
  await pageB.getByText('Catalog & Contact Shared!').waitFor({ timeout: 20000 });
  await pageB.goto(`${APP}/dashboard?tab=contacts`);
  await pageB.getByText(A.name).first().waitFor();
  const note = pageB.getByPlaceholder(/Private note/).first();
  await note.fill('Ask about bulk pricing for the textile fair.');
  await note.blur();
  await pageB.waitForTimeout(1200);
  const saved = await mockSql(`select full_name, slug, notes from public.saved_contacts`, [], tenantB.project_ref);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].slug, A.slug);
  assert.equal(saved[0].notes, 'Ask about bulk pricing for the textile fair.');
  await shot(pageB, '08-contacts');
});

await step('A sees both leads, opens the brochure, and B is marked as a Velox member', async () => {
  await pageA.goto(`${APP}/dashboard?tab=leads`);
  await pageA.getByText('Kabir Mehta').first().waitFor();
  await pageA.getByText(B.name).first().waitFor();
  const member = pageA.getByRole('link', { name: /Velox member/ });
  assert.equal(await member.getAttribute('href'), `/c/${B.slug}`);
  const signedRequest = pageA.context().waitForEvent('request', {
    predicate: (request) => request.url().includes('/storage/v1/object/sign/received-catalogs/'),
    timeout: 15000,
  });
  const popupOpened = pageA.context().waitForEvent('page');
  await pageA.getByRole('button', { name: /Download Brochure/ }).first().click();
  const [popup, request] = await Promise.all([popupOpened, signedRequest]);
  const file = await fetch(request.url());
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  await popup.close();
  await shot(pageA, '09-leads');
});

await step('wallets: issue a card with ₹500, top up ₹250', async () => {
  await pageA.goto(`${APP}/dashboard?tab=wallets`);
  await pageA.getByPlaceholder('04:A1:B2:C3:D4:E5:80').fill('04:a1:b2:c3:d4:e5:80');
  await pageA.getByPlaceholder('Rohan Verma').fill('Rohan Verma');
  await pageA.getByPlaceholder('+91 98...').fill('+91 90000 11111');
  await pageA.locator('form', { has: pageA.getByRole('button', { name: 'Issue' }) }).locator('input[type=number]').fill('500');
  await pageA.getByRole('button', { name: 'Issue' }).click();
  await pageA.getByText('₹500.00').first().waitFor({ timeout: 15000 });
  await pageA.getByRole('button', { name: '+ Top Up' }).click();
  await pageA.getByPlaceholder('Amount ₹').fill('250');
  await pageA.getByPlaceholder('Top-up note').fill('Event pass top-up');
  await pageA.getByRole('button', { name: 'Confirm Credit' }).click();
  await pageA.getByText('₹750.00').first().waitFor({ timeout: 15000 });
  const [wallet] = await mockSql(`select card_uid, balance::text as balance from public.wallets`, [], tenantA.project_ref);
  assert.deepEqual(wallet, { card_uid: '04:A1:B2:C3:D4:E5:80', balance: '750.00' });
  await shot(pageA, '10-wallets');
});

await step('POS: charge ₹120 to the card, then refuse an amount above the balance', async () => {
  await pageA.goto(`${APP}/pos`);
  await pageA.getByPlaceholder('0.00').fill('120');
  await pageA.getByPlaceholder('Canteen combo / Event pass').fill('Lunch combo');
  await pageA.getByRole('button', { name: 'Desktop QA / Manual UID Entry' }).click();
  await pageA.getByPlaceholder('04:A1:B2:C3:D4:E5:80').fill('04:A1:B2:C3:D4:E5:80');
  await pageA.getByRole('button', { name: 'Charge', exact: true }).click();
  await pageA.getByText('Remaining Balance').waitFor({ timeout: 15000 });
  await pageA.getByText('₹630').first().waitFor();
  await shot(pageA, '11-pos-success');
  const [wallet] = await mockSql(`select balance::text as balance from public.wallets`, [], tenantA.project_ref);
  assert.equal(wallet.balance, '630.00');
  const ledger = await mockSql(`select type, amount::text as amount from public.wallet_transactions order by created_at`, [], tenantA.project_ref);
  assert.deepEqual(ledger.map((row) => row.type), ['TOPUP', 'TOPUP', 'SPEND']);
});

await step('POS refuses a charge larger than the balance', async () => {
  await pageA.goto(`${APP}/pos`);
  await pageA.getByPlaceholder('0.00').fill('5000');
  await pageA.getByRole('button', { name: 'Desktop QA / Manual UID Entry' }).click();
  await pageA.getByPlaceholder('04:A1:B2:C3:D4:E5:80').fill('04:A1:B2:C3:D4:E5:80');
  await pageA.getByRole('button', { name: 'Charge', exact: true }).click();
  await pageA.getByText(/insufficient/i).first().waitFor({ timeout: 15000 });
  const [wallet] = await mockSql(`select balance::text as balance from public.wallets`, [], tenantA.project_ref);
  assert.equal(wallet.balance, '630.00', 'balance unchanged');
});

await step('A searches their own workspace (lead, wallet card, product)', async () => {
  await pageA.goto(`${APP}/dashboard?tab=search`);
  const box = pageA.getByPlaceholder('Try a name, company, phone, product or card UID');
  await box.fill('Kabir');
  await pageA.getByText('Mehta Packaging').first().waitFor({ timeout: 10000 });
  await box.fill('04:A1');
  await pageA.getByText('Rohan Verma').first().waitFor({ timeout: 10000 });
  await box.fill('NTAG213');
  await pageA.getByText('VX-213').first().waitFor({ timeout: 10000 });
  await shot(pageA, '12-search');
});

await step('card encoder page loads for A on a phone', async () => {
  const phone = await newPage('A-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await pageA.context().storageState() });
  await phone.goto(`${APP}/admin/encode`);
  await phone.getByText(`/c/${A.slug}`).first().waitFor();
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `encoder scrolls sideways by ${overflow}px`);
  // Cards must point at this site (NEXT_PUBLIC_SITE_URL), never at a domain that is not connected.
  const html = await phone.content();
  assert.ok(html.includes(`${APP}/c/`), 'encoder shows the site address as the card link');
  assert.ok(!html.includes('veloxconnect.app'), 'encoder never mentions veloxconnect.app');
  await shot(phone, '13-encoder-mobile');
  await phone.context().close();
});

await step('saved contact file and tap-mode text use the site address', async () => {
  const visitor = await newPage('vcard-visitor');
  await visitor.goto(`${APP}/c/${A.slug}`);
  const saveLink = visitor.getByRole('link', { name: /save contact/i }).first();
  assert.equal(await saveLink.getAttribute('href'), `/c/${A.slug}/vcard`);
  const [download] = await Promise.all([visitor.waitForEvent('download'), saveLink.click()]);
  assert.equal(download.suggestedFilename(), `${A.slug}.vcf`);
  const vcf = fs.readFileSync(await download.path(), 'utf8');
  assert.ok(vcf.includes(`Velox Connect card: ${APP}/c/${A.slug}`), 'vCard note links to this site');
  assert.ok(vcf.includes(`FN:${A.name}\r\n`), 'vCard has the name from A\u2019s own database');
  await visitor.context().close();
  await pageA.goto(`${APP}/dashboard`);
  const dash = await pageA.content();
  assert.ok(!dash.includes('veloxconnect.app'), 'dashboard never mentions veloxconnect.app');
});

await step('data export returns the member\u2019s own records', async () => {
  const res = await pageA.request.get(`${APP}/dashboard/export`);
  assert.equal(res.status(), 200);
  assert.match(res.headers()['content-disposition'], /attachment; filename="velox-ananya-\d{4}-\d{2}-\d{2}\.json"/);
  const data = await res.json();
  assert.equal(data.leads.length, 2);
  assert.equal(data.products.length, 2);
  assert.equal(data.wallets.length, 1);
});

await step('isolation: browser keys cannot read customer tables or other customers', async () => {
  const projectUrl = (ref) => `${MOCK}/t/${ref}`;
  const pkA = tenantA.publishable_key;
  const own = await fetch(`${projectUrl(tenantA.project_ref)}/rest/v1/connections?select=*`, { headers: { apikey: pkA, Authorization: `Bearer ${pkA}` } });
  assert.equal(own.status, 401, 'publishable key cannot read leads');
  const rpc = await fetch(`${projectUrl(tenantA.project_ref)}/rest/v1/rpc/search_workspace`, {
    method: 'POST',
    headers: { apikey: pkA, Authorization: `Bearer ${pkA}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_query: 'kabir' }),
  });
  assert.equal(rpc.status, 401, 'publishable key cannot call search');
  const other = await fetch(`${projectUrl(tenantB.project_ref)}/rest/v1/profiles?select=*`, { headers: { apikey: pkA } });
  assert.equal(other.status, 401, 'A\u2019s key is rejected by B\u2019s project');
  const sign = await fetch(`${projectUrl(tenantA.project_ref)}/storage/v1/object/sign/received-catalogs/x.pdf`, {
    method: 'POST',
    headers: { apikey: pkA, Authorization: `Bearer ${pkA}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 60 }),
  });
  assert.equal(sign.status, 400, 'publishable key cannot sign brochure downloads');
  const cpAnon = process.env.MOCK_CP_ANON_KEY;
  const tenants = await fetch(`${MOCK}/cp/rest/v1/tenants?select=*`, { headers: { apikey: cpAnon } });
  assert.equal(tenants.status, 401, 'tenant registry is private');
  const cookies = await pageB.context().cookies();
  const session = cookies.find((c) => /^sb-.*-auth-token/.test(c.name));
  assert.ok(session, 'B has a session cookie');
});

await step('owner console: admin sees members, searches every database, suspends and reactivates', async () => {
  const owner = pageA;
  assert.equal((await owner.request.get(`${APP}/owner`)).status(), 404, 'not an admin yet');
  await mockSql(`insert into public.platform_admins (user_id) values ($1) on conflict do nothing`, [tenantA.owner_user_id]);
  await owner.goto(`${APP}/owner`);
  await owner.getByRole('heading', { name: 'Members & their workspaces' }).waitFor();
  await owner.getByRole('link', { name: B.name }).waitFor();
  await owner.getByPlaceholder(/Phone, email, name or card UID/).fill('99887 76655');
  await owner.getByRole('button', { name: 'Search all workspaces' }).click();
  await owner.getByText('Kabir Mehta').first().waitFor({ timeout: 15000 });
  await shot(owner, '14-owner-console');
  await owner.goto(`${APP}/owner?q=iyer`);
  await owner.getByRole('link', { name: B.name }).click();
  await owner.waitForURL(`**/owner/t/${tenantB.id}`);
  await owner.getByText('0 leads · 0 products · 0 wallets · 1 saved contact').waitFor();
  await owner.getByPlaceholder(/Lead, phone, wallet UID/).fill('Ananya');
  await owner.getByRole('button', { name: 'Search this workspace' }).click();
  await owner.getByText('Shree Groups').first().waitFor({ timeout: 15000 });
  await owner.getByRole('button', { name: 'Suspend card' }).click();
  await owner.getByRole('button', { name: 'Reactivate card' }).waitFor({ timeout: 15000 });
  await owner.getByText('Card suspended.').waitFor();
  await owner.getByText('Searched this workspace for “Ananya”').waitFor();
  const suspendedCard = await fetch(`${APP}/c/${B.slug}`);
  assert.ok((await suspendedCard.text()).includes('This card is paused'), 'suspended card explains it is paused');
  await pageB.goto(`${APP}/dashboard`);
  await pageB.waitForURL('**/onboarding');
  await pageB.getByText('Your Velox card is paused').waitFor();
  await shot(pageB, '16-member-paused', false);
  await shot(owner, '15-owner-member');
  await owner.getByRole('button', { name: 'Reactivate card' }).click();
  await owner.getByRole('button', { name: 'Suspend card' }).waitFor({ timeout: 15000 });
  const log = await mockSql(`select action from public.support_access_log order by id`);
  assert.deepEqual(log.map((row) => row.action), ['deep_search', 'tenant_search', 'suspend', 'reactivate']);
  await owner.goto(`${APP}/owner`);
  const logSection = owner.locator('section', { has: owner.getByRole('heading', { name: 'Support access log' }) });
  await logSection.getByText('Searched every member workspace for “99887 76655”').waitFor();
  for (const text of [`Searched ${B.name}’s workspace for “Ananya”`, `Suspended ${B.name}’s card`, `Reactivated ${B.name}’s card`]) {
    assert.equal(await logSection.locator('li', { hasText: text }).count(), 1, `log line: ${text}`);
  }
  assert.equal(await logSection.getByRole('link', { name: B.name }).first().getAttribute('href'), `/owner/t/${tenantB.id}`);
  assert.equal((await pageB.request.get(`${APP}/owner`)).status(), 404, 'members cannot open the owner console');
});

await step('a lost response while creating the project does not create a second database', async () => {
  await fetch(`${MOCK}/__mock/faults`, { method: 'POST', body: JSON.stringify({ method: 'POST', pattern: '^/v1/projects$', status: 504, mode: 'after', times: 1 }) });
  const pageC = await newPage('C');
  await signUpAndOnboard(pageC, C, { phone: '+91 95555 00000' });
  await pageC.getByText('Your card link').waitFor();
  const early = await (await fetch(`${APP}/c/${C.slug}`)).text();
  assert.ok(early.includes('This card is almost ready'), 'a card still being set up says so');
  await pageC.waitForURL('**/dashboard', { timeout: 90000 });
  const [tenantC] = await mockSql(`select * from public.tenants where slug = $1`, [C.slug]);
  const state = await mockState();
  const named = state.projects.filter((p) => p.name.startsWith(`velox-${C.slug}-`));
  assert.equal(named.length, 1, `projects created for C: ${named.length}`);
  assert.equal(named[0].ref, tenantC.project_ref);
  await pageC.context().close();
});

await step('owner re-stores a member\u2019s keys with Continue setup (key rotation in the guide)', async () => {
  const [before] = await mockSql(`select id, secret_key_ciphertext from public.tenants where slug = $1`, [C.slug]);
  await mockSql(`update public.tenants set provisioning_state = 'storing_keys' where slug = $1`, [C.slug]);
  await pageA.goto(`${APP}/owner/t/${before.id}`);
  await pageA.getByRole('button', { name: 'Continue setup' }).click();
  await pageA.getByText('Setup finished. The workspace is active.').waitFor({ timeout: 20000 });
  await pageA.getByText('Continued setup').first().waitFor();
  const [after] = await mockSql(`select provisioning_state, secret_key_ciphertext from public.tenants where slug = $1`, [C.slug]);
  assert.equal(after.provisioning_state, 'active');
  assert.notEqual(after.secret_key_ciphertext, before.secret_key_ciphertext, 'secret key stored again');
  const card = await fetch(`${APP}/c/${C.slug}`);
  assert.equal(card.status, 200);
  assert.ok((await card.text()).includes(C.name), 'card still reads the member database');
  const [last] = await mockSql(`select action, tenant_id from public.support_access_log order by id desc limit 1`);
  assert.deepEqual(last, { action: 'setup_continue', tenant_id: before.id });
});

await step('password reset by email link, then sign in with the new password', async () => {
  await pageB.goto(`${APP}/dashboard`);
  await pageB.getByRole('button', { name: 'Sign out' }).click();
  await pageB.waitForURL('**/login');
  await pageB.goto(`${APP}/forgot-password`);
  await pageB.getByLabel('Email').fill(B.email);
  await pageB.getByRole('button', { name: 'Send reset link' }).click();
  await pageB.getByRole('status').first().waitFor();
  const outbox = await (await fetch(`${MOCK}/__mock/outbox`)).json();
  const mail = outbox.filter((m) => m.to === B.email && m.kind === 'recovery').pop();
  assert.ok(mail, 'reset email sent');
  await pageB.goto(mail.link);
  await pageB.waitForURL('**/reset-password', { timeout: 15000 });
  await pageB.getByLabel(/^New password/).fill('Rohan-new-pass-2027');
  await pageB.getByLabel(/^Repeat new password/).fill('Rohan-new-pass-2027');
  await pageB.getByRole('button', { name: 'Save new password' }).click();
  await pageB.waitForURL('**/dashboard', { timeout: 15000 });
  await pageB.getByRole('button', { name: 'Sign out' }).click();
  await pageB.waitForURL('**/login');
  await pageB.getByLabel('Email').fill(B.email);
  await pageB.getByLabel('Password').fill(B.password);
  await pageB.getByRole('button', { name: 'Sign in' }).click();
  await pageB.getByText('Email or password is incorrect.').waitFor();
  await pageB.getByLabel('Password').fill('Rohan-new-pass-2027');
  await pageB.getByRole('button', { name: 'Sign in' }).click();
  await pageB.waitForURL('**/dashboard', { timeout: 15000 });
});

await step('Google sign-in: a new member continues with Google, lands on setup with their name filled in; an owner without a card reaches the console', async () => {
  const pageD = await newPage('D', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await pageD.goto(`${APP}/signup`);
  await pageD.getByRole('button', { name: 'Continue with Google' }).click();
  await pageD.waitForURL('**/onboarding', { timeout: 20000 });
  assert.equal(await pageD.getByLabel('Your full name').inputValue(), 'Meera Nair');
  await shot(pageD, 'google-onboarding');
  // Coming back later through the sign-in page reuses the same account.
  await pageD.context().clearCookies();
  await pageD.goto(`${APP}/login`);
  await pageD.getByRole('button', { name: 'Continue with Google' }).click();
  await pageD.waitForURL('**/onboarding', { timeout: 20000 });
  const [row] = await mockSql(`select count(*)::int as n from auth.users where email = $1`, ['meera.google@nair.example']);
  assert.equal(row.n, 1);

  // An owner without a card of their own reaches the owner console from the setup page.
  await mockSql(`insert into public.platform_admins (user_id) select id from auth.users where email = $1`, ['meera.google@nair.example']);
  await pageD.reload();
  await pageD.getByRole('link', { name: 'Go to the owner console' }).click();
  await pageD.waitForURL('**/owner');
  await pageD.getByText(A.business).first().waitFor();
});

await step('Google sign-in: cancelling, or an expired email link, returns to sign-in with a clear message', async () => {
  const pageE = await newPage('E');
  await pageE.goto(`${APP}/auth/callback?error=access_denied&error_description=The+user+cancelled&next=%2Fonboarding`);
  await pageE.waitForURL('**/login?**');
  await pageE.getByText('Sign-in was cancelled or did not finish. Please try again.').waitFor();
  await pageE.goto(`${APP}/auth/callback?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&next=%2Fonboarding`);
  await pageE.getByText('That link has expired or was opened on another device.', { exact: false }).waitFor();
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) console.log(problems.map((p) => ` - ${p}`).join('\n'));
if (browserErrors.length) {
  console.log('\nBrowser errors (these fail the run):');
  for (const error of [...new Set(browserErrors)].slice(0, 30)) console.log(` - ${error}`);
}
process.exitCode = failed || browserErrors.length ? 1 : 0;
