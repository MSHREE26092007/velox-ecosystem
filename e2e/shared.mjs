// End-to-end walk through Velox Connect in shared-database mode (the default),
// against the local Supabase stand-in.
// Usage: bash e2e/run.sh shared   (builds and starts the app on :3000 and the stand-in on :54321)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

const require = createRequire(import.meta.url);
// Playwright comes from e2e/node_modules or a copy already installed on the computer (see e2e/README.md).
const { chromium } = require('playwright');

const APP = 'http://localhost:3000';
const MOCK = 'http://localhost:54321';
const SHOTS = new URL('./.run/shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });

const BOSS = { name: 'Farida Khan', email: 'farida@velox.example', password: 'Farida-pass-2026' };
const A = { name: 'Ananya Sharma', email: 'ananya@shree.example', password: 'Velox-pass-2026', slug: 'ananya', business: 'Shree Groups' };
const B = { name: 'Rohan Iyer', email: 'rohan@iyer.example', password: 'Rohan-pass-2026', slug: 'rohan-iyer', business: 'Iyer Textiles' };
const C = { name: 'Meera Nair', email: 'meera@nair.example', password: 'Meera-pass-2026', slug: 'meera', business: 'Nair Foods' };
const E = { name: 'Esha Kapoor', email: 'esha@kapoor.example', password: 'Esha-pass-2026', slug: 'esha', business: 'Kapoor Prints' };
// A real phone browser: card views from headless browsers and scripts are not counted.
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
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
  context.setDefaultTimeout(8000);
  // The card suite covers the welcome a tap opens with; here every card opens straight away.
  await context.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      return String(key).startsWith('vlx_welcomed_') ? '1' : read.call(this, key);
    };
  });
  return watch(await context.newPage(), who);
}
async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage });
}

async function signUp(page, person, { onSignupPage = false } = {}) {
  if (!onSignupPage) await page.goto(`${APP}/signup`);
  await page.getByLabel('Full name').fill(person.name);
  await page.getByLabel('Work email').fill(person.email);
  await page.getByLabel('Password').fill(person.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/onboarding', { timeout: 20000 });
}

async function signUpAndOnboard(page, person, { phone, onSignupPage = false, approve = true }) {
  await signUp(page, person, { onSignupPage });
  const fullName = page.getByLabel('Your full name');
  if (!(await fullName.inputValue())) await fullName.fill(person.name);
  await page.getByLabel('Business name').fill(person.business);
  await page.getByLabel('Role / title').fill('Founder');
  await page.getByLabel('Phone', { exact: true }).fill(phone);
  await page.getByLabel('Requested card address').fill(person.slug);
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: /Submit details for approval|Create my founder card/ }).click();
  if (!approve) return;
  // New cards wait for the founder. The card suite approves one in the console; here it is done directly.
  await page.getByText('Status: Awaiting founder approval').waitFor({ timeout: 20000 });
  await mockSql(`update public.tenants set provisioning_state = 'active', activated_at = now() where slug = $1`, [person.slug]);
  await page.goto(`${APP}/dashboard`);
}

// ---------------------------------------------------------------- run
console.log('Velox Connect end-to-end run');
const pageA = await newPage('A');
const pageB = await newPage('B');
const boss = await newPage('boss');
const visitor = await newPage('visitor', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
let tenantA;
let tenantB;

await step('home page shows sign-up, directory and no setup warning', async () => {
  await pageA.goto(APP);
  await pageA.getByRole('link', { name: 'Buy card' }).first().waitFor();
  assert.equal(await pageA.getByText('Platform setup needed').count(), 0);
  await shot(pageA, '01-home');
});

await step('home, sign-up, shop and sitemap link to the five policy pages, which are public and complete', async () => {
  const page = await newPage('home-links');
  await page.goto(APP);
  assert.equal(await page.getByRole('link', { name: 'Buy card', exact: true }).first().getAttribute('href'), '/shop');
  assert.equal(await page.getByRole('link', { name: 'Request card', exact: true }).first().getAttribute('href'), '/request');
  assert.equal(await page.getByRole('link', { name: 'Card shop' }).first().getAttribute('href'), '/shop');
  const pages = [
    ['Privacy Policy', '/privacy'],
    ['Terms', '/terms'],
    ['Refunds & cancellations', '/refunds'],
    ['Shipping', '/shipping'],
    ['Contact us', '/contact'],
  ];
  for (const [label, href] of pages) {
    assert.equal(await page.getByRole('link', { name: label, exact: true }).first().getAttribute('href'), href, `home links ${href}`);
  }
  await page.goto(`${APP}/signup`);
  assert.equal(await page.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href'), '/privacy', 'sign-up links the privacy policy');
  await page.goto(`${APP}/shop`);
  await page.getByText('The shop is closed right now').waitFor();
  await page.getByRole('heading', { name: 'How ordering works', level: 2 }).waitFor();
  assert.equal(await page.getByRole('link', { name: /Get a quote/ }).getAttribute('href'), '/bulk-orders', 'a closed shop still points teams to quotes');
  const shopLinks = page.getByRole('navigation', { name: 'Shop policies' });
  assert.equal(await shopLinks.getByRole('link', { name: 'Refunds & cancellations' }).getAttribute('href'), '/refunds');
  const sitemap = await (await fetch(`${APP}/sitemap.xml`)).text();
  for (const path of ['/shop', ...pages.map(([, href]) => href)]) assert.ok(sitemap.includes(`${APP}${path}`), `sitemap lists ${path}`);
  for (const [, path] of pages) {
    const res = await page.request.get(`${APP}${path}`);
    assert.equal(res.status(), 200, `${path} is public`);
    assert.ok(!(await res.text()).includes('noindex'), `${path} can be indexed`);
    await page.goto(`${APP}${path}`);
    const text = await page.locator('main').innerText();
    for (const banned of ['To confirm', 'Draft for review', 'SHREE GROUPS', 'Last updated']) {
      assert.ok(!text.includes(banned), `${path} still shows "${banned}"`);
    }
  }
  await page.goto(`${APP}/refunds`);
  await page.getByText('Velox card orders cannot be cancelled or refunded once paid, except in the cases below.').waitFor();
  await page.goto(`${APP}/shipping`);
  await page.getByText('Orders usually ship within 1–2 days after we confirm your payment.').waitFor();
  await page.context().close();
});

await step('setup page says no token is needed with the shared database', async () => {
  const setup = await newPage('setup', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await setup.goto(`${APP}/setup`);
  await setup.getByRole('heading', { name: 'No setup needed' }).waitFor();
  assert.equal(await setup.getByLabel('Supabase access token').count(), 0, 'no token form');
  await setup.context().close();
});

await step('member A signs up and is ready at once in the shared database', async () => {
  await signUpAndOnboard(pageA, A, { phone: '+91 98765 43210' });
  await pageA.waitForURL('**/dashboard', { timeout: 30000 });
  [tenantA] = await mockSql(`select * from public.tenants where slug = $1`, [A.slug]);
  assert.equal(tenantA.provisioning_state, 'active');
  assert.equal(tenantA.database_mode, 'shared');
  assert.equal(tenantA.project_ref, null);
  assert.equal(tenantA.secret_key_ciphertext, null);
  assert.equal(tenantA.schema_version, 'shared');
  const state = await mockState();
  assert.equal(state.projects.length, 1, 'no Supabase project is created per member');
  const [profile] = await mockSql(`select slug, full_name, email from public.profiles where tenant_id = $1`, [tenantA.id]);
  assert.deepEqual(profile, { slug: A.slug, full_name: A.name, email: A.email });
});

await step('the founder edits A’s card in the console: details, photo and catalog PDF; A’s own dashboard is read-only', async () => {
  await signUp(boss, BOSS);
  await mockSql(`insert into public.platform_admins (user_id) select id from auth.users where email = $1`, [BOSS.email]);
  await pageA.goto(`${APP}/dashboard`);
  await pageA.getByRole('heading', { name: 'Your synced card details' }).waitFor();
  assert.equal(await pageA.getByRole('button', { name: 'Save card', exact: true }).count(), 0);
  await boss.goto(`${APP}/owner/clients/${tenantA.id}`);
  await boss.getByLabel('Industry').first().fill('NFC hardware & events');
  await boss.getByLabel('Short bio').fill('We make smart NFC business cards for founders and event teams.');
  await boss.getByLabel('Website').fill('https://shree.example');
  await boss.getByLabel('City / location').fill('Ahmedabad, Gujarat');
  await boss.getByLabel('UPI ID').fill('ananya@okaxis');
  await boss.getByRole('button', { name: 'Save card', exact: true }).click();
  await boss.getByText('Card saved.').waitFor();
  await boss.locator('input[type=file][accept*="image"]').first().setInputFiles({ name: 'ananya.png', mimeType: 'image/png', buffer: AVATAR });
  await boss.getByText('Photo updated.').waitFor({ timeout: 20000 });
  await boss.locator('input[type=file][accept*="pdf"]').first().setInputFiles({ name: 'Shree Catalog 2027.pdf', mimeType: 'application/pdf', buffer: BROCHURE });
  await boss.getByText('Catalog PDF uploaded.').waitFor({ timeout: 20000 });
  const [profile] = await mockSql(`select industry, location, upi_id, avatar_url, catalog_pdf_url from public.profiles where tenant_id = $1`, [tenantA.id]);
  assert.equal(profile.upi_id, 'ananya@okaxis');
  assert.match(profile.avatar_url, new RegExp(`/cp/storage/v1/object/public/public-media/${tenantA.id}/avatar/`));
  assert.match(profile.catalog_pdf_url, new RegExp(`public-media/${tenantA.id}/catalog/`));
  const photo = await fetch(profile.avatar_url);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  await shot(boss, '03-dashboard-card');
});

await step('A lists themselves in the founder directory', async () => {
  await pageA.goto(`${APP}/dashboard`);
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
  const products = await mockSql(`select name, price, image_url from public.products where tenant_id = $1 order by price`, [tenantA.id]);
  assert.equal(products.length, 2);
  assert.match(products[0].image_url, new RegExp(`public-media/${tenantA.id}/products/`));
  await shot(pageA, '05-catalog');
});

await step('visitor taps A\u2019s card on a phone: details, Call, Email, products with photos', async () => {
  await visitor.goto(`${APP}/c/${A.slug}`);
  await visitor.getByRole('heading', { name: A.name }).first().waitFor();
  assert.ok((await visitor.getByRole('link', { name: 'Call' }).getAttribute('href')).startsWith('tel:'));
  assert.ok((await visitor.getByRole('link', { name: 'Email' }).getAttribute('href')).startsWith(`mailto:${A.email}`));
  assert.equal(await visitor.getByText('This is your card').count(), 0);
  const productImages = visitor.locator(`img[src*="/storage/v1/object/public/public-media/${tenantA.id}/products/"]`);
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
  const leads = await mockSql(`select customer_name, catalog_storage_path, visitor_slug from public.connections where tenant_id = $1`, [tenantA.id]);
  assert.equal(leads.length, 1);
  assert.match(leads[0].catalog_storage_path, /^leads\/[0-9a-f-]{36}\/.+\.pdf$/);
  const state = await mockState();
  const central = state.projects.find((p) => p.ref === state.controlPlane);
  assert.ok(central.objects.includes(`received-catalogs/${tenantA.id}/${leads[0].catalog_storage_path}`), 'brochure stored in A\u2019s folder');
});

await step('member B signs up and sees none of A\u2019s data', async () => {
  await signUpAndOnboard(pageB, B, { phone: '+91 91234 56789' });
  await pageB.waitForURL('**/dashboard', { timeout: 30000 });
  [tenantB] = await mockSql(`select * from public.tenants where slug = $1`, [B.slug]);
  assert.equal(tenantB.provisioning_state, 'active');
  assert.equal(tenantB.database_mode, 'shared');
  const leadsInB = await mockSql(`select count(*)::int as n from public.connections where tenant_id = $1`, [tenantB.id]);
  assert.equal(leadsInB[0].n, 0);
  await pageB.goto(`${APP}/dashboard?tab=leads`);
  await pageB.waitForLoadState('networkidle');
  assert.equal(await pageB.getByText('Kabir Mehta').count(), 0, 'B\u2019s inbox does not show A\u2019s lead');
  const exportB = await (await pageB.request.get(`${APP}/dashboard/export`)).json();
  assert.equal(exportB.leads.length, 0);
  assert.equal(exportB.products.length, 0);
  assert.equal(exportB.profile.slug, B.slug);
});

await step('B saves A\u2019s card to contacts and sends a prefilled intro', async () => {
  await pageB.goto(`${APP}/c/${A.slug}`);
  await pageB.getByRole('button', { name: 'Save to my list' }).click();
  await pageB.getByText(/Saved to your/).waitFor();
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
  const saved = await mockSql(`select full_name, slug, notes from public.saved_contacts where tenant_id = $1`, [tenantB.id]);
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
  const [wallet] = await mockSql(`select card_uid, balance::text as balance from public.wallets where tenant_id = $1`, [tenantA.id]);
  assert.deepEqual(wallet, { card_uid: '04:A1:B2:C3:D4:E5:80', balance: '750.00' });
  await shot(pageA, '10-wallets');
});

await step('POS: charge ₹120 to the card, then refuse an amount above the balance', async () => {
  await pageA.goto(`${APP}/pos`);
  await pageA.getByPlaceholder('0.00').fill('120');
  await pageA.getByPlaceholder('Canteen combo / Event pass').fill('Lunch combo');
  await pageA.getByRole('button', { name: 'Type the card number instead' }).click();
  await pageA.getByPlaceholder('04:A1:B2:C3:D4:E5:80').fill('04:A1:B2:C3:D4:E5:80');
  await pageA.getByRole('button', { name: 'Charge', exact: true }).click();
  await pageA.getByText('Remaining Balance').waitFor({ timeout: 15000 });
  await pageA.getByText('₹630').first().waitFor();
  await shot(pageA, '11-pos-success');
  const [wallet] = await mockSql(`select balance::text as balance from public.wallets where tenant_id = $1`, [tenantA.id]);
  assert.equal(wallet.balance, '630.00');
  const ledger = await mockSql(`select type, amount::text as amount from public.wallet_transactions where tenant_id = $1 order by created_at`, [tenantA.id]);
  assert.deepEqual(ledger.map((row) => row.type), ['TOPUP', 'TOPUP', 'SPEND']);
});

await step('POS refuses a charge larger than the balance', async () => {
  await pageA.goto(`${APP}/pos`);
  await pageA.getByPlaceholder('0.00').fill('5000');
  await pageA.getByRole('button', { name: 'Type the card number instead' }).click();
  await pageA.getByPlaceholder('04:A1:B2:C3:D4:E5:80').fill('04:A1:B2:C3:D4:E5:80');
  await pageA.getByRole('button', { name: 'Charge', exact: true }).click();
  await pageA.getByText(/insufficient/i).first().waitFor({ timeout: 15000 });
  const [wallet] = await mockSql(`select balance::text as balance from public.wallets where tenant_id = $1`, [tenantA.id]);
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
  await box.fill('bulk pricing');
  await pageA.getByText('Nothing matches every word of “bulk pricing”.').waitFor({ timeout: 10000 });
  await shot(pageA, '12-search');
});

await step('members cannot see or open NFC production tools, including their own encoder', async () => {
  for (const path of ['/', '/dashboard']) {
    await pageA.goto(APP + path);
    assert.equal(await pageA.locator('a[href^="/admin/encode"], a[href^="/owner/clients"], a[href="/owner/cards"]').count(), 0);
    assert.equal(await pageA.getByRole('button', { name: /link a card|write.*card/i }).count(), 0);
  }
  for (const path of ['/admin/encode', '/owner/clients', '/owner/clients/new', '/owner/cards']) {
    assert.equal((await pageA.request.get(APP + path)).status(), 404, path);
    const guest = await visitor.request.get(APP + path, { maxRedirects: 0 });
    assert.match(guest.headers().location, /login\?next=/);
  }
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
  assert.ok(vcf.includes(`URL:${APP}/c/${A.slug}\r\n`), 'vCard keeps the card link');
  for (const line of ['BEGIN:VCARD', 'VERSION:3.0', `FN:${A.name}`, 'N:Sharma;Ananya;;;', `ORG:${A.business}`, 'URL;TYPE=WORK:https://shree.example/', 'END:VCARD']) {
    assert.ok(vcf.includes(`${line}\r\n`), `vCard has ${line}`);
  }
  await visitor.context().close();
  await pageA.goto(`${APP}/dashboard`);
  const dash = await pageA.content();
  assert.ok(!dash.includes('veloxconnect.app'), 'dashboard never mentions veloxconnect.app');
});

await step('card stats: phone taps, QR scans and shared-link views are counted; previews, prefetches and the owner are not', async () => {
  const before = await mockSql(`select coalesce(sum(views),0)::int as views from public.card_view_stats where tenant_id = $1`, [tenantA.id]);
  assert.equal(before[0].views, 0, 'headless browsers, scripts and the owner were not counted so far');
  const phone = await newPage('stats-phone', { userAgent: PHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const suffix of ['?src=nfc', '?src=qr', '']) {
    await phone.goto(`${APP}/c/${A.slug}${suffix}`);
    await phone.getByRole('heading', { name: A.name }).first().waitFor();
  }
  await phone.context().close();
  // Not people: a WhatsApp link preview, a browser prefetch, a script.
  await fetch(`${APP}/c/${A.slug}`, { headers: { 'user-agent': 'WhatsApp/2.24.1.6 A' } });
  await fetch(`${APP}/c/${A.slug}?src=nfc`, { headers: { 'user-agent': PHONE_UA, 'sec-purpose': 'prefetch' } });
  await fetch(`${APP}/c/${A.slug}?src=nfc`, { headers: { 'user-agent': 'curl/8.5.0' } });
  // The owner opening their own card.
  const own = await newPage('A-own-card', { userAgent: PHONE_UA, storageState: await pageA.context().storageState() });
  await own.goto(`${APP}/c/${A.slug}?src=nfc`);
  await own.getByRole('heading', { name: A.name }).first().waitFor();
  await own.context().close();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const rows = await mockSql(`select day::text as day, views, nfc_taps, qr_scans from public.card_view_stats where tenant_id = $1`, [tenantA.id]);
  assert.equal(rows.length, 1);
  assert.deepEqual({ views: rows[0].views, nfc: rows[0].nfc_taps, qr: rows[0].qr_scans }, { views: 3, nfc: 1, qr: 1 });
  const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
  assert.equal(rows[0].day, today, 'counted on today’s date in India');
  // B's numbers are separate.
  const otherRows = await mockSql(`select count(*)::int as n from public.card_view_stats where tenant_id = $1`, [tenantB.id]);
  assert.equal(otherRows[0].n, 0);

  await pageA.goto(`${APP}/dashboard`);
  const panel = pageA.locator('section', { has: pageA.getByRole('heading', { name: 'Card activity' }) });
  await panel.waitFor();
  await panel.getByText('Last 30 days: 1 NFC tap · 1 QR scan · 1 from shared links').waitFor();
  assert.match(await panel.getByText('Views today').locator('..').innerText(), /Views today\s*3$/);
  await pageA.getByText(`${APP}/c/${A.slug}?src=qr`).first().waitFor();
  await shot(pageA, '13b-card-stats');
});

await step('data export returns the member\u2019s own records', async () => {
  const res = await pageA.request.get(`${APP}/dashboard/export`);
  assert.equal(res.status(), 200);
  assert.match(res.headers()['content-disposition'], /attachment; filename="velox-ananya-\d{4}-\d{2}-\d{2}\.json"/);
  const data = await res.json();
  assert.equal(data.leads.length, 2);
  assert.equal(data.products.length, 2);
  assert.equal(data.wallets.length, 1);
  assert.equal('database_project' in data, false);
});

await step('isolation: browser keys and member sign-ins cannot read member tables', async () => {
  const cp = `${MOCK}/cp`;
  const cpAnon = process.env.MOCK_CP_ANON_KEY;
  const anon = { apikey: cpAnon, Authorization: `Bearer ${cpAnon}` };
  for (const table of ['profiles', 'connections', 'products', 'saved_contacts', 'wallets', 'wallet_transactions', 'tenants', 'entry_passes', 'entry_logs']) {
    const res = await fetch(`${cp}/rest/v1/${table}?select=*`, { headers: anon });
    assert.ok([401, 403].includes(res.status), `browser key reads ${table}: HTTP ${res.status}`);
  }
  const rpc = await fetch(`${cp}/rest/v1/rpc/search_workspace`, {
    method: 'POST',
    headers: { ...anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_tenant_id: tenantA.id, p_query: 'kabir' }),
  });
  assert.ok([401, 403, 404].includes(rpc.status), `browser key calls search: HTTP ${rpc.status}`);
  const sign = await fetch(`${cp}/storage/v1/object/sign/received-catalogs/${tenantA.id}/x.pdf`, {
    method: 'POST',
    headers: { ...anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 60 }),
  });
  assert.ok(sign.status >= 400, 'browser key cannot sign brochure downloads');
  // B's own sign-in token cannot read A's rows either.
  const parts = (await pageB.context().cookies())
    .filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
    .sort((x, y) => x.name.localeCompare(y.name, 'en', { numeric: true }));
  assert.ok(parts.length, 'B has a session cookie');
  let raw = parts.map((c) => decodeURIComponent(c.value)).join('');
  if (raw.startsWith('base64-')) raw = Buffer.from(raw.slice(7), 'base64url').toString('utf8');
  const accessToken = JSON.parse(raw).access_token;
  assert.ok(accessToken, 'B has an access token');
  for (const table of ['profiles', 'connections', 'saved_contacts']) {
    const res = await fetch(`${cp}/rest/v1/${table}?select=*`, { headers: { apikey: cpAnon, Authorization: `Bearer ${accessToken}` } });
    assert.ok([401, 403].includes(res.status), `member token reads ${table}: HTTP ${res.status}`);
  }
});

await step('owner console: admin sees members, searches every database, suspends and reactivates', async () => {
  const owner = pageA;
  assert.equal((await owner.request.get(`${APP}/owner`)).status(), 404, 'not an admin yet');
  // One person runs the console. From here on that is A.
  await mockSql(`delete from public.platform_admins`);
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
  const log = await mockSql(`select action from public.support_access_log where admin_user_id = $1 order by id`, [tenantA.owner_user_id]);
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

await step('a failed first try during setup is retried by itself', async () => {
  await fetch(`${MOCK}/__mock/faults`, { method: 'POST', body: JSON.stringify({ method: 'POST', pattern: '^/cp/rest/v1/profiles$', status: 503, mode: 'before', times: 1 }) });
  const pageC = await newPage('C');
  await signUpAndOnboard(pageC, C, { phone: '+91 95555 00000' });
  await pageC.waitForURL('**/dashboard', { timeout: 60000 });
  const [tenantC] = await mockSql(`select provisioning_state, provisioning_error, provisioning_attempts from public.tenants where slug = $1`, [C.slug]);
  assert.deepEqual(tenantC, { provisioning_state: 'active', provisioning_error: null, provisioning_attempts: 0 });
  const faults = await (await fetch(`${MOCK}/__mock/faults`, { method: 'DELETE' })).json();
  assert.equal(faults.length, 0);
  await pageC.context().close();
});

await step('owner retries a failed setup with one button (no project buttons for shared members)', async () => {
  const [c] = await mockSql(`select id from public.tenants where slug = $1`, [C.slug]);
  await mockSql(`update public.tenants set provisioning_state = 'failed', provisioning_error = 'test failure' where slug = $1`, [C.slug]);
  await pageA.goto(`${APP}/owner/t/${c.id}`);
  await pageA.getByText('Shared Velox database (kept apart by member)').waitFor();
  assert.equal(await pageA.getByRole('button', { name: 'Start over with a new project' }).count(), 0);
  assert.equal(await pageA.getByRole('button', { name: 'Re-check project' }).count(), 0);
  await pageA.getByRole('button', { name: 'Try setup again' }).click();
  await pageA.getByText('Setup finished. The workspace is active.').waitFor({ timeout: 20000 });
  const [after] = await mockSql(`select provisioning_state, provisioning_error from public.tenants where slug = $1`, [C.slug]);
  assert.deepEqual(after, { provisioning_state: 'active', provisioning_error: null });
  const card = await fetch(`${APP}/c/${C.slug}`);
  assert.equal(card.status, 200);
  assert.ok((await card.text()).includes(C.name), 'card works after the retry');
  const [last] = await mockSql(`select action, tenant_id from public.support_access_log order by id desc limit 1`);
  assert.deepEqual(last, { action: 'setup_recheck', tenant_id: c.id });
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

await step('password reset link opened in another browser (as from a phone email app) works once, then sign in with the new password', async () => {
  // The live reset email links straight to the site with the token hash, the way the live template does.
  await pageB.goto(`${APP}/dashboard`);
  await pageB.getByRole('button', { name: 'Sign out' }).click();
  await pageB.waitForURL('**/login');
  await pageB.goto(`${APP}/forgot-password`);
  await pageB.getByLabel('Email').fill(B.email);
  await pageB.getByRole('button', { name: 'Send reset link' }).click();
  await pageB.getByRole('status').first().waitFor();
  const outbox = await (await fetch(`${MOCK}/__mock/outbox`)).json();
  const mail = outbox.filter((m) => m.to === B.email && m.kind === 'recovery').pop();
  assert.ok(mail?.tokenHash, 'reset email has a token hash');
  const link = `${APP}/auth/callback?token_hash=${mail.tokenHash}&type=recovery&next=/reset-password`;
  // A separate browser with no cookies from the one that asked.
  const mailApp = await newPage('B-mail-app', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mailApp.goto(link);
  await mailApp.waitForURL('**/reset-password', { timeout: 15000 });
  await mailApp.getByLabel(/^New password/).fill('Rohan-mail-app-2027');
  await mailApp.getByLabel(/^Repeat new password/).fill('Rohan-mail-app-2027');
  await mailApp.getByRole('button', { name: 'Save new password' }).click();
  await mailApp.waitForURL('**/dashboard', { timeout: 15000 });
  await mailApp.context().close();
  // The same link a second time is refused.
  const again = await newPage('B-link-again');
  await again.goto(link);
  await again.waitForURL(/\/login\?notice=link-expired/, { timeout: 15000 });
  await again.context().close();
  // A made-up token hash is refused the same way.
  const fake = await fetch(`${APP}/auth/callback?token_hash=${'0'.repeat(56)}&type=recovery&next=/reset-password`, { redirect: 'manual' });
  assert.equal(fake.status, 307);
  assert.match(fake.headers.get('location') ?? '', /\/login\?notice=link-expired&next=%2Freset-password$/);
  // Only the new password signs in.
  await pageB.goto(`${APP}/login`);
  await pageB.getByLabel('Email').fill(B.email);
  await pageB.getByLabel('Password').fill('Rohan-new-pass-2027');
  await pageB.getByRole('button', { name: 'Sign in' }).click();
  await pageB.getByText('Email or password is incorrect.').waitFor();
  await pageB.getByLabel('Password').fill('Rohan-mail-app-2027');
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
  assert.equal((await pageD.request.get(APP + '/admin/encode')).status(), 404, 'a second admin does not inherit card production');
  await mockSql(`delete from public.platform_admins where user_id = (select id from auth.users where email = $1)`, ['meera.google@nair.example']);
});

await step('Google sign-in: cancelling, or an expired email link, returns to sign-in with a clear message', async () => {
  const pageE = await newPage('E');
  await pageE.goto(`${APP}/auth/callback?error=access_denied&error_description=The+user+cancelled&next=%2Fonboarding`);
  await pageE.waitForURL('**/login?**');
  await pageE.getByText('Sign-in was cancelled or did not finish. Please try again.').waitFor();
  await pageE.goto(`${APP}/auth/callback?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&next=%2Fonboarding`);
  await pageE.getByText('That link has expired or was opened on another device.', { exact: false }).waitFor();
});

let cardCodes = [];
const fmt = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;
const onPath = (path, query = {}) => (url) => url.pathname === path && Object.entries(query).every(([key, value]) => url.searchParams.get(key) === value);

await step('pre-written cards: the owner creates a batch, sees it, and downloads it as CSV', async () => {
  await pageA.goto(`${APP}/owner`);
  await pageA.getByRole('link', { name: /Pre-written cards/ }).click();
  await pageA.waitForURL(onPath('/owner/cards'));
  await pageA.getByLabel('Batch name').fill('Launch batch');
  await pageA.getByLabel('How many').fill('3');
  await pageA.getByRole('button', { name: 'Create card codes' }).click();
  await pageA.waitForURL(onPath('/owner/cards', { batch: 'Launch batch' }), { timeout: 15000 });
  cardCodes = (await mockSql(`select code from public.card_codes where batch = $1 order by code`, ['Launch batch'])).map((row) => row.code);
  assert.equal(cardCodes.length, 3);
  for (const code of cardCodes) assert.match(code, /^[A-HJKMNP-Z2-9]{8}$/);
  const codesTable = pageA.locator('table').last();
  for (const code of cardCodes) await codesTable.getByText(fmt(code), { exact: true }).waitFor();
  assert.equal(await codesTable.getByText('Not written', { exact: true }).count(), 3);
  await pageA.getByText('3 cards left to write').waitFor();

  const csv = await pageA.request.get(`${APP}/owner/cards/export?batch=${encodeURIComponent('Launch batch')}`);
  assert.equal(csv.status(), 200);
  assert.match(csv.headers()['content-type'], /^text\/csv/);
  assert.match(csv.headers()['content-disposition'], /filename="velox-cards-Launch-batch\.csv"/);
  const lines = (await csv.text()).trim().split('\r\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0], '"code","printed_code","link","status","member","chip_uid"');
  for (const code of cardCodes) {
    assert.ok(lines.some((line) => line.startsWith(`"${code}","${fmt(code)}","${APP}/t/${code}","new"`)), `CSV row for ${code}`);
  }
  assert.ok(Buffer.byteLength(`${APP}/t/${cardCodes[0]}`) <= 120, 'card link fits an NTAG213 chip');
  assert.equal((await pageB.request.get(`${APP}/owner/cards/export?batch=x`)).status(), 404, 'members cannot download card codes');
  assert.equal((await pageB.request.get(`${APP}/owner/cards`)).status(), 404, 'members cannot open the card codes page');

  // Writing needs Web NFC on an Android phone; stand in for the "written" save it makes.
  await mockSql(`update public.card_codes set written_at = now(), chip_uid = '04:AB:CD:EF:12:34:80' where code = $1`, [cardCodes[0]]);
  await pageA.reload();
  await pageA.locator('table').last().getByText('Written, not linked', { exact: true }).waitFor();
  await pageA.getByText('2 cards left to write').waitFor();
  await shot(pageA, '17-owner-cards');
});

async function assignCode(page, code) {
  await page.getByLabel('Pre-written card code').fill(fmt(code));
  await page.getByRole('button', { name: 'Assign code' }).click();
  await page.getByText(`Card ${fmt(code)} assigned.`, { exact: false }).waitFor({ timeout: 15000 });
}

await step('pre-written cards: a tap never claims inventory and the founder can assign it to a new member', async () => {
  const pageE = await newPage('E-phone', { userAgent: PHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await pageE.goto(`${APP}/t/${cardCodes[0]}`);
  await pageE.waitForURL(onPath('/activate', { code: cardCodes[0] }));
  await pageE.getByRole('heading', { name: 'This card is awaiting setup' }).waitFor();
  assert.equal((await pageE.context().cookies()).some((c) => c.name === 'velox_pending_card'), false);
  await shot(pageE, '18-unassigned-card');
  await signUpAndOnboard(pageE, E, { phone: '+91 93333 44444' });
  await pageE.waitForURL('**/dashboard', { timeout: 30000 });
  assert.equal(await pageE.getByRole('button', { name: /Link this card|Link a card/ }).count(), 0);
  const [client] = await mockSql('select id from public.tenants where slug = $1', [E.slug]);
  assert.equal((await pageE.request.get(`${APP}/owner/clients/${client.id}`)).status(), 404);
  await pageA.goto(`${APP}/owner/clients?view=all&q=esha`);
  await pageA.getByRole('link', { name: 'Manage card' }).click();
  await pageA.waitForURL(onPath(`/owner/clients/${client.id}`));
  await assignCode(pageA, cardCodes[0]);
  // With a card of their own, E opens the dashboard by tapping it on the phone they are signed in on.
  await pageE.goto(`${APP}/dashboard`);
  await pageE.getByRole('heading', { name: 'Tap Your Velox Card to Unlock' }).waitFor();
  await pageE.goto(`${APP}/t/${cardCodes[0]}?dest=dashboard`);
  await pageE.waitForURL(onPath('/dashboard'));
  await pageE.locator('#my-cards').getByText(fmt(cardCodes[0]), { exact: true }).waitFor({ timeout: 15000 });
  assert.equal(await pageE.getByRole('button', { name: 'Save card', exact: true }).count(), 0);
  const [row] = await mockSql(`select t.slug, c.claimed_at is not null as claimed from public.card_codes c join public.tenants t on t.id = c.tenant_id where c.code = $1`, [cardCodes[0]]);
  assert.deepEqual(row, { slug: E.slug, claimed: true });
  await shot(pageE, '19-card-linked-mobile');
  // The dashboard lock is covered above; the later steps open dashboards without a tap.
  await mockSql(`insert into public.nfc_security_policy (id, global_dashboard_nfc_lock) values (1, false) on conflict (id) do update set global_dashboard_nfc_lock = false`);
  await pageE.context().close();

  // The card now opens E's card page, and the tap is counted as an NFC tap.
  const tapper = await newPage('tapper', { userAgent: PHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await tapper.goto(`${APP}/t/${cardCodes[0]}`);
  await tapper.waitForURL(onPath(`/c/${E.slug}`, { src: 'nfc' }));
  await tapper.getByRole('heading', { name: E.name }).first().waitFor();
  await tapper.context().close();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const [stats] = await mockSql(
    `select s.views, s.nfc_taps from public.card_view_stats s join public.tenants t on t.id = s.tenant_id where t.slug = $1`,
    [E.slug]
  );
  assert.deepEqual(stats, { views: 1, nfc_taps: 1 });
});

await step('pre-written cards: only the founder can assign additional cards or change issued details', async () => {
  await pageB.goto(`${APP}/t/${cardCodes[1]}`);
  await pageB.getByRole('heading', { name: 'This card is awaiting setup' }).waitFor();
  assert.equal(await pageB.getByRole('button', { name: /link/i }).count(), 0);
  await pageA.goto(`${APP}/owner/clients/${tenantB.id}`);
  await pageA.getByLabel('Pre-written card code').fill(fmt(cardCodes[0]));
  await pageA.getByRole('button', { name: 'Assign code' }).click();
  await pageA.getByText(/already linked to another member/).waitFor();
  await assignCode(pageA, cardCodes[1]);
  await assignCode(pageA, cardCodes[2]);
  await pageA.getByLabel('Short bio').fill('Prepared by the founder');
  await pageA.getByRole('button', { name: 'Save card', exact: true }).click();
  await pageA.getByText(/Card saved. Taps show/).waitFor();
  const [edited] = await mockSql('select bio from public.profiles where tenant_id = $1', [tenantB.id]);
  assert.equal(edited.bio, 'Prepared by the founder');
  await pageA.getByRole('button', { name: 'Direct WhatsApp' }).click();
  await pageA.getByText(/updated to Direct WhatsApp/).waitFor({ timeout: 10000 });
  const [destination] = await mockSql('select tap_mode, direct_redirect_url from public.profiles where tenant_id = $1', [tenantB.id]);
  assert.equal(destination.tap_mode, 'whatsapp');
  assert.ok(destination.direct_redirect_url.includes('wa.me/'));
  await pageA.getByRole('button', { name: 'Hub Mode' }).click();
  await pageA.getByText(/Card switched to Hub Mode/).waitFor({ timeout: 10000 });
  await pageB.goto(`${APP}/dashboard`);
  const cards = pageB.locator('#my-cards');
  await cards.getByText(fmt(cardCodes[2]), { exact: true }).waitFor({ timeout: 15000 });
  assert.equal(await cards.getByRole('button').count(), 0);
  const mine = await mockSql(`select code from public.card_codes where tenant_id = $1 order by code`, [tenantB.id]);
  assert.deepEqual(mine.map((r) => r.code), [cardCodes[1], cardCodes[2]].sort());
  await shot(pageB, '20-my-cards');
});

await step('pre-written cards: the owner can switch a lost card off, unlink it and reactivate it', async () => {
  await pageA.goto(`${APP}/owner/clients/${tenantB.id}`);
  const row = pageA.locator('li', { hasText: fmt(cardCodes[2]) });
  await row.getByRole('button', { name: 'Switch off' }).click();
  await row.getByRole('button', { name: 'Switch on' }).waitFor({ timeout: 15000 });
  const [off] = await mockSql(`select disabled_at is not null as off from public.card_codes where code = $1`, [cardCodes[2]]);
  assert.equal(off.off, true);

  const stranger = await newPage('stranger', { userAgent: PHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await stranger.goto(`${APP}/t/${cardCodes[2]}`);
  await stranger.getByRole('heading', { name: 'This card is switched off' }).waitFor();
  assert.equal((await stranger.context().cookies()).some((c) => c.name === 'velox_pending_card'), false, 'a switched-off card is not remembered');
  await stranger.goto(`${APP}/activate?code=${cardCodes[0]}`);
  await stranger.getByRole('heading', { name: 'This card is already linked' }).waitFor();
  await stranger.getByText(`belongs to ${E.name}`, { exact: false }).waitFor();
  await stranger.goto(`${APP}/t/ZZZZ2222`);
  await stranger.getByRole('heading', { name: 'Card not found' }).waitFor();
  await stranger.goto(`${APP}/t/hello`);
  await stranger.waitForURL(onPath('/activate'));
  await stranger.getByRole('heading', { name: 'Check a Velox card' }).waitFor();
  await stranger.getByLabel(/Card code/).fill(fmt(cardCodes[1]).toLowerCase());
  await stranger.getByRole('button', { name: 'Continue' }).click();
  await stranger.getByRole('heading', { name: 'This card is already linked' }).waitFor();

  // Owner: the batch shows who has each card; unlink one, switch the lost one back on.
  await pageA.goto(`${APP}/owner/cards?batch=${encodeURIComponent('Launch batch')}`);
  const table = pageA.locator('table').last();
  const rowOf = (code) => table.locator('tr', { hasText: fmt(code) });
  await rowOf(cardCodes[0]).getByText(E.name).waitFor();
  await rowOf(cardCodes[1]).getByText('Linked', { exact: true }).waitFor();
  await rowOf(cardCodes[2]).getByText('Switched off', { exact: true }).waitFor();
  await rowOf(cardCodes[1]).getByRole('button', { name: 'Unlink' }).click();
  await rowOf(cardCodes[1]).getByText('Not written', { exact: true }).waitFor({ timeout: 15000 });
  await rowOf(cardCodes[2]).getByRole('button', { name: 'Switch on' }).click();
  await rowOf(cardCodes[2]).getByText('Linked', { exact: true }).waitFor({ timeout: 15000 });
  await shot(pageA, '21-owner-cards-linked');

  await stranger.goto(`${APP}/t/${cardCodes[1]}`);
  await stranger.getByRole('heading', { name: 'This card is awaiting setup' }).waitFor();
  await stranger.goto(`${APP}/t/${cardCodes[2]}`);
  await stranger.waitForURL(onPath(`/c/${B.slug}`, { src: 'nfc' }));
  await stranger.context().close();
  const log = await mockSql(`select action, query, tenant_id from public.support_access_log where action in ('card_off','card_unlink','card_on') order by id`);
  assert.deepEqual(log, [
    { action: 'card_off', query: fmt(cardCodes[2]), tenant_id: tenantB.id },
    { action: 'card_unlink', query: fmt(cardCodes[1]), tenant_id: tenantB.id },
    { action: 'card_on', query: fmt(cardCodes[2]), tenant_id: tenantB.id },
  ]);
  await pageA.goto(`${APP}/owner`);
  const logSection = pageA.locator('section', { has: pageA.getByRole('heading', { name: 'Support access log' }) });
  await logSection.getByText(`Unlinked Velox card ${fmt(cardCodes[1])} from ${B.name}`).waitFor();
});

let firstOrderId;
let productId;
await step('card shop: publish a catalog for enquiries and enable checkout by saving the UPI details', async () => {
  const shopper = await newPage('shopper', { userAgent: PHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await shopper.goto(`${APP}/shop`);
  await shopper.getByRole('heading', { name: 'Request a card quote' }).waitFor();

  await pageA.goto(`${APP}/owner`);
  await pageA.getByRole('link', { name: /Card shop & orders/ }).click();
  await pageA.waitForURL(onPath('/owner/shop'));
  await pageA.getByText('The shop is closed', { exact: false }).first().waitFor();
  await pageA.getByLabel('UPI ID for payments').fill('velox@okaxis');
  await pageA.getByLabel('Shop is open').check();
  await pageA.getByRole('button', { name: 'Save shop settings' }).click();
  await pageA.getByText('Enter both the UPI ID and payee name, or leave both blank for enquiries only.').waitFor({ timeout: 15000 });
  assert.equal(await pageA.locator('input[name=upi_id]').inputValue(), 'velox@okaxis', 'incomplete edits survive validation');
  await pageA.getByLabel('UPI ID for payments').fill('');

  await pageA.getByRole('button', { name: 'Add product' }).click();
  await pageA.getByLabel('Product name').fill('Velox PVC NFC card');
  await pageA.getByLabel('Price (₹)').fill('299');
  await pageA.getByLabel('Description').fill('Matte black PVC card with your name printed.\nWorks with every NFC phone.');
  await pageA.locator('input[type=file][accept*="image/png"]').setInputFiles({ name: 'pvc card.png', mimeType: 'image/png', buffer: PRODUCT_PHOTO });
  await pageA.getByRole('button', { name: 'Save product' }).click();
  await pageA.getByText('₹299.00 · In the shop').waitFor({ timeout: 20000 });
  const [product] = await mockSql(`select id, price::text as price, image_url, is_active from public.shop_products`);
  productId = product.id;
  assert.equal(product.price, '299.00');
  assert.equal(product.is_active, true);
  assert.match(product.image_url, /\/storage\/v1\/object\/public\/public-media\/shop\/[0-9a-f-]{36}-pvc-card\.png$/);
  assert.equal((await fetch(product.image_url)).status, 200, 'product photo is served');

  await pageA.getByRole('button', { name: 'Save shop settings' }).click();
  await pageA.getByText('The shop is open for enquiries.', { exact: false }).waitFor();
  await shopper.goto(APP + '/shop');
  await shopper.getByText('Free delivery').waitFor();
  await shopper.getByRole('button', { name: 'One more Velox PVC NFC card' }).click();
  await shopper.getByRole('button', { name: 'Enquire now' }).click();
  await shopper.getByText('1 × Velox PVC NFC card').waitFor();
  assert.equal(await shopper.getByRole('link', { name: 'Checkout' }).count(), 0);
  await pageB.goto(APP + '/shop/checkout?items=' + productId + ':1');
  await pageB.getByText('The shop is not taking orders right now.', { exact: false }).waitFor();
  await pageA.getByLabel('UPI ID for payments').fill('velox@okaxis');
  await pageA.getByLabel('Payee name').fill('SHREE GROUPS');
  await pageA.getByLabel('Delivery fee (₹ per order)').fill('50');
  await pageA.getByLabel('Delivery note (shown in the shop)').fill('Ships in 3–5 working days across India.');
  await pageA.getByLabel('Shop is open').check();
  await pageA.getByRole('button', { name: 'Save shop settings' }).click();
  await pageA.getByText('Shop settings saved.').waitFor({ timeout: 15000 });
  await pageA.getByText('The shop is taking orders.').waitFor();
  const [settings] = await mockSql(`select is_open, upi_id, payee_name, delivery_fee::text as fee from public.shop_settings`);
  assert.deepEqual(settings, { is_open: true, upi_id: 'velox@okaxis', payee_name: 'SHREE GROUPS', fee: '50.00' });
  await pageA.reload();
  assert.equal(await pageA.locator('input[name=upi_id]').inputValue(), 'velox@okaxis');
  assert.equal(await pageA.locator('input[name=payee_name]').inputValue(), 'SHREE GROUPS');
  await shot(pageA, '22-owner-shop');

  await shopper.goto(`${APP}/shop`);
  await shopper.getByRole('heading', { name: 'Velox PVC NFC card' }).waitFor();
  await shopper.getByText('Ships in 3–5 working days across India.').waitFor();
  const overflow = await shopper.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `shop scrolls sideways by ${overflow}px on a phone`);
  await shot(shopper, '23-shop-mobile');
  // Checkout needs an account, and comes back to the order after sign-in.
  await shopper.getByRole('button', { name: 'One more Velox PVC NFC card' }).click();
  await shopper.getByRole('link', { name: 'Checkout' }).click();
  await shopper.waitForURL((url) => url.pathname === '/login' && (url.searchParams.get('next') ?? '').startsWith('/shop/checkout?items='));
  await shopper.context().close();
});

await step('card shop: a member orders 2 cards, pays by UPI and enters the reference number; the owner gets an email for each', async () => {
  await pageA.goto(`${APP}/owner/alerts`);
  await pageA.getByLabel('Gmail app password').fill('abcdefghijklmnop');
  await pageA.getByRole('button', { name: 'Turn on and send a test email' }).click();
  await pageA.getByRole('heading', { name: 'Alerts are on' }).waitFor({ timeout: 15000 });
  await pageB.goto(`${APP}/shop`);
  const more = pageB.getByRole('button', { name: 'One more Velox PVC NFC card' });
  await more.click();
  await more.click();
  await pageB.getByText('Items: ₹598.00').waitFor();
  await pageB.getByRole('link', { name: 'Checkout' }).click();
  await pageB.waitForURL(onPath('/shop/checkout', { items: `${productId}:2` }));
  await pageB.getByText('₹648.00').first().waitFor();
  assert.equal(await pageB.getByLabel('Your name').inputValue(), B.name, 'name filled in from the member');
  assert.equal(await pageB.getByLabel('Phone (for delivery)').inputValue(), '+91 91234 56789');
  await pageB.getByLabel('Address line 1').fill('12, Textile Market Road');
  await pageB.getByLabel('Address line 2 (optional)').fill('Near Ring Road');
  await pageB.getByLabel('City').fill('Surat');
  await pageB.getByLabel('State').selectOption('Gujarat');
  await pageB.getByLabel('PIN code').fill('395002');
  await pageB.getByLabel('Note for us (optional)').fill('Print “Rohan Iyer” on both cards.');
  await pageB.getByText('Paid orders cannot be cancelled or refunded, except when a card arrives damaged', { exact: false }).waitFor();
  await shot(pageB, '24-checkout');
  await pageB.getByRole('button', { name: 'Place order and pay by UPI' }).click();
  await pageB.waitForURL(/\/shop\/orders\/[0-9a-f-]{36}$/, { timeout: 20000 });
  firstOrderId = new URL(pageB.url()).pathname.split('/').pop();
  await pageB.getByRole('heading', { name: 'Order VC-1001' }).waitFor();
  await pageB.getByText('Waiting for payment').first().waitFor();
  await pageB.getByText('to SHREE GROUPS (velox@okaxis)', { exact: false }).waitFor();
  const upi = await pageB.locator('a[href^="upi://pay"]').getAttribute('href');
  const params = new URL(upi.replace('upi://pay', 'https://x/pay')).searchParams;
  assert.deepEqual(
    { pa: params.get('pa'), pn: params.get('pn'), am: params.get('am'), cu: params.get('cu'), tn: params.get('tn') },
    { pa: 'velox@okaxis', pn: 'SHREE GROUPS', am: '648.00', cu: 'INR', tn: 'VC-1001' }
  );
  await shot(pageB, '25-order-pay');
  const [order] = await mockSql(
    `select order_number, status, subtotal::text as subtotal, delivery_fee::text as fee, total::text as total, items, ship_state, ship_pincode
       from public.shop_orders where id = $1`,
    [firstOrderId]
  );
  assert.equal(order.order_number, 'VC-1001');
  assert.equal(order.status, 'awaiting_payment');
  assert.deepEqual({ subtotal: order.subtotal, fee: order.fee, total: order.total }, { subtotal: '598.00', fee: '50.00', total: '648.00' });
  assert.equal(order.items.length, 1);
  assert.deepEqual(
    { name: order.items[0].name, quantity: order.items[0].quantity, unit: Number(order.items[0].unit_price), line: Number(order.items[0].line_total) },
    { name: 'Velox PVC NFC card', quantity: 2, unit: 299, line: 598 }
  );

  await pageB.getByLabel('UPI reference number (UTR)').fill('12345678901');
  await pageB.getByRole('button', { name: 'I have paid' }).click();
  await pageB.getByText('The UPI reference number has 12 digits.', { exact: false }).waitFor({ timeout: 15000 });
  await pageB.getByLabel('UPI reference number (UTR)').fill('4321 0987 6543');
  await pageB.getByRole('button', { name: 'I have paid' }).click();
  await pageB.getByText('Payment being checked').first().waitFor({ timeout: 15000 });
  await pageB.getByText('We are checking payment reference 432109876543', { exact: false }).waitFor();
  await pageA.goto(APP + '/owner/clients');
  await pageA.getByText('No confirmed shop purchases yet.').waitFor({ timeout: 10000 });
  const [paid] = await mockSql(`select status, payment_reference from public.shop_orders where id = $1`, [firstOrderId]);
  assert.deepEqual(paid, { status: 'payment_submitted', payment_reference: '432109876543' });
  const mails = (await (await fetch('http://localhost:54321/__mock/mail')).json()).map((mail) => mail.raw);
  assert.ok(mails.some((raw) => raw.includes(`Subject: Velox: New order VC-1001 from ${B.name}`)), 'an email for the order');
  assert.ok(mails.some((raw) => raw.includes('Subject: Velox: Payment entered for order VC-1001')), 'an email for the payment');
  assert.ok(!mails.some((raw) => raw.includes('432109876543')), 'the payment reference stays on the site');
  assert.equal((await pageA.request.get(`${APP}/shop/orders/${firstOrderId}`)).status(), 404, 'nobody else can open the order');
});

await step('card shop: a reused UPI reference is refused; an unpaid order can be cancelled', async () => {
  await pageB.goto(`${APP}/shop/checkout?items=${productId}:1`);
  await pageB.getByLabel('Address line 1').fill('12, Textile Market Road');
  await pageB.getByLabel('City').fill('Surat');
  await pageB.getByLabel('State').selectOption('Gujarat');
  await pageB.getByLabel('PIN code').fill('395002');
  await pageB.getByRole('button', { name: 'Place order and pay by UPI' }).click();
  await pageB.getByRole('heading', { name: 'Order VC-1002' }).waitFor({ timeout: 20000 });
  await pageB.getByLabel('UPI reference number (UTR)').fill('432109876543');
  await pageB.getByRole('button', { name: 'I have paid' }).click();
  await pageB.getByText('This UPI reference number is already used for another order.', { exact: false }).waitFor({ timeout: 15000 });
  await pageB.getByRole('button', { name: 'Cancel this order' }).click();
  await pageB.getByText('This order was cancelled.').waitFor({ timeout: 15000 });
  await pageB.goto(`${APP}/shop/orders`);
  await pageB.getByText('VC-1001').first().waitFor();
  await pageB.getByText('VC-1002').first().waitFor();
  // Prices come from the server, never from the address bar.
  await pageB.goto(`${APP}/shop/checkout?items=00000000-0000-4000-8000-000000000000:1`);
  await pageB.getByText('An item in your order is no longer for sale.', { exact: false }).waitFor();
});

await step('card shop: the owner checks the payment, ships with tracking, and the buyer sees each step', async () => {
  // The new order shows from the dashboard on, and is no sale until its payment is confirmed.
  await pageA.goto(`${APP}/dashboard`);
  await pageA.getByRole('link', { name: /Owner console/ }).getByText('1 to do').waitFor();
  assert.equal(await pageB.request.get(`${APP}/dashboard`).then(async (r) => (await r.text()).includes('to do</')), false, 'a member sees the owner tasks');
  await pageA.goto(`${APP}/owner`);
  const shopLink = pageA.getByRole('link', { name: /Card shop & orders/ });
  await shopLink.getByText('1 to do').waitFor();
  await shopLink.click();
  await pageA.waitForURL(onPath('/owner/shop'));
  const sales = pageA.getByRole('region', { name: 'Sales' });
  const total = async (label) => (await sales.locator('dl > div', { hasText: label }).locator('dd').innerText()).replace(/\s+/g, ' ');
  for (const label of ['Today', 'This month', 'All time']) assert.equal(await total(label), '₹0.00 0 orders · 0 cards');
  await sales.getByText('Your best sellers show here after your first sale.').waitFor();
  assert.equal(await sales.getByRole('link', { name: '1 payment to check' }).getAttribute('href'), '/owner/shop?status=payment_submitted');
  const orderCard = pageA.locator('li', { hasText: 'VC-1001' });
  await orderCard.getByText('432109876543').waitFor();
  await orderCard.getByText('Surat', { exact: false }).first().waitFor();
  await pageA.locator('li', { hasText: 'VC-1002' }).getByText('Cancelled').first().waitFor();
  await shot(pageA, '26-owner-orders');
  await orderCard.getByRole('button', { name: 'Mark paid' }).click();
  await orderCard.getByRole('button', { name: 'Mark shipped' }).waitFor({ timeout: 15000 });
  await sales.getByRole('link', { name: '1 order to ship' }).waitFor({ timeout: 15000 });
  for (const label of ['Today', 'This month', 'All time']) assert.equal(await total(label), '₹648.00 1 order · 2 cards');
  await sales.getByText('2 cards · ₹598.00').waitFor();
  await shot(pageA, '26b-owner-sales');
  await pageB.goto(`${APP}/shop/orders/${firstOrderId}`);
  await pageB.getByText('Payment received. We are preparing your cards.').waitFor();
  await orderCard.getByLabel('Courier and tracking number').fill('DTDC D12345678');
  await orderCard.getByRole('button', { name: 'Mark shipped' }).click();
  await orderCard.getByRole('button', { name: 'Mark delivered' }).waitFor({ timeout: 15000 });
  await pageB.reload();
  await pageB.getByText('Your cards are on the way.').waitFor();
  await pageB.getByText('Delivery details: DTDC D12345678').waitFor();
  await orderCard.getByRole('button', { name: 'Mark delivered' }).click();
  await sales.getByText('Nothing to do right now.').waitFor({ timeout: 15000 });
  assert.equal(await total('All time'), '₹648.00 1 order · 2 cards', 'a delivered order stays a sale');
  const phone = await newPage('owner-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await pageA.context().storageState() });
  await phone.goto(`${APP}/owner`);
  assert.equal(await phone.getByRole('link', { name: /Card shop & orders/ }).getByText('to do').count(), 0, 'nothing is left to do');
  await phone.goto(`${APP}/owner/shop`);
  await phone.getByRole('region', { name: 'Sales' }).waitFor();
  const sideways = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(sideways <= 1, `the owner shop page scrolls sideways by ${sideways}px on a phone`);
  await shot(phone, '26c-owner-sales-mobile');
  await phone.context().close();
  const [done] = await mockSql(
    `select status, tracking_note, paid_at is not null as paid, shipped_at is not null as shipped, delivered_at is not null as delivered
       from public.shop_orders where id = $1`,
    [firstOrderId]
  );
  assert.deepEqual(done, { status: 'delivered', tracking_note: 'DTDC D12345678', paid: true, shipped: true, delivered: true });
  await pageB.reload();
  await pageB.getByText('Delivered. Tap your card to check your details. Contact us if you need changes.').waitFor();
  await shot(pageB, '27-order-delivered');
  // An order that is not paid yet cannot jump to shipped.
  const [wrong] = await mockSql(`select status from public.shop_orders where order_number = 'VC-1002'`);
  assert.equal(wrong.status, 'cancelled');
});

await step('Contact us: a visitor sends a message on a phone; a bot filling the hidden field is dropped', async () => {
  const guest = await newPage('contact-guest', { userAgent: PHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await guest.goto(`${APP}/contact`);
  await guest.getByRole('heading', { name: 'Contact us', level: 1 }).waitFor();
  await guest.getByLabel('What is it about?').selectOption('order');
  await guest.getByLabel('Your name').fill('Kabir Shah');
  await guest.getByLabel('Order number, if any').fill('vc 1001');
  await guest.getByLabel('Your message').fill('My cards have not arrived yet. Can you check the courier?');
  // Without an email address or phone number there is no way to reply.
  await guest.getByRole('button', { name: 'Send message' }).click();
  await guest.getByText('Give an email address or a phone number so we can reply.').waitFor({ timeout: 15000 });
  await guest.getByLabel('Phone or WhatsApp').fill('98765 43210');
  await guest.getByRole('button', { name: 'Send message' }).click();
  await guest.getByText('Thank you. Your message has reached us', { exact: false }).waitFor({ timeout: 15000 });
  assert.equal(await guest.getByLabel('Your message').inputValue(), '', 'the form is cleared');
  const overflow = await guest.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `contact page scrolls sideways by ${overflow}px on a phone`);
  await shot(guest, '28-contact-mobile');
  const saved = await mockSql(`select topic, name, email, phone, order_number, status, user_id from public.support_messages`);
  assert.deepEqual(saved, [{ topic: 'order', name: 'Kabir Shah', email: null, phone: '98765 43210', order_number: 'VC-1001', status: 'new', user_id: null }]);

  await guest.getByLabel('What is it about?').selectOption('other');
  await guest.getByLabel('Your name').fill('Spam Bot');
  await guest.getByLabel('Email').fill('bot@spam.example');
  await guest.getByLabel('Your message').fill('Buy cheap followers now, best prices!');
  await guest.locator('input[name=website]').evaluate((input) => { input.value = 'https://spam.example'; });
  await guest.getByRole('button', { name: 'Send message' }).click();
  await guest.getByText('Thank you. Your message has reached us', { exact: false }).waitFor({ timeout: 15000 });
  assert.equal((await mockSql(`select count(*)::int as n from public.support_messages`))[0].n, 1, 'the bot message was not saved');
  await guest.context().close();
});

await step('Support inbox: the owner sees the message, marks it done, and fills in the contact details shown on Contact us', async () => {
  await pageA.goto(`${APP}/owner`);
  const inboxLink = pageA.getByRole('link', { name: /Support inbox/ });
  await inboxLink.getByText('1 new').waitFor();
  await inboxLink.click();
  await pageA.waitForURL(onPath('/owner/support'));
  await pageA.getByText('Add these before you open the card shop').waitFor();
  const item = pageA.locator('li', { hasText: 'Kabir Shah' });
  await item.getByText('An order from the card shop', { exact: false }).waitFor();
  await item.getByText('Order VC-1001', { exact: false }).waitFor();
  assert.equal(await item.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'), 'https://wa.me/919876543210');
  assert.equal(await item.getByRole('link', { name: '98765 43210' }).getAttribute('href'), 'tel:9876543210');
  await shot(pageA, '29-owner-support');
  await item.getByRole('button', { name: 'Mark as done' }).click();
  await pageA.getByText('No new messages.').waitFor({ timeout: 15000 });
  await pageA.getByRole('link', { name: 'Done', exact: true }).click();
  await pageA.locator('li', { hasText: 'Kabir Shah' }).getByRole('button', { name: 'Move back to new' }).waitFor({ timeout: 15000 });
  const [message] = await mockSql(`select status, done_at is not null as stamped from public.support_messages`);
  assert.deepEqual(message, { status: 'done', stamped: true });

  await pageA.getByLabel('Support email').fill('help@velox.example');
  await pageA.getByLabel('Support phone or WhatsApp').fill('+91 98200 12345');
  await pageA.getByLabel('Support hours').fill('Mon–Sat, 10 am–6 pm IST');
  await pageA.getByLabel('Person who handles complaints').fill('Ananya Sharma');
  await pageA.getByLabel('Business address').fill('12 MG Road, Ahmedabad, Gujarat 380001');
  await pageA.getByRole('button', { name: 'Save contact details' }).click();
  await pageA.getByText('Saved. The Contact us page shows these details now.').waitFor({ timeout: 15000 });
  await pageA.getByText('Add these before you open the card shop').waitFor({ state: 'detached', timeout: 15000 });

  const reader = await newPage('contact-after');
  await reader.goto(`${APP}/contact`);
  for (const text of ['Address: 12 MG Road, Ahmedabad, Gujarat 380001', 'Hours: Mon–Sat, 10 am–6 pm IST', 'Grievance Officer, Ananya Sharma']) {
    await reader.getByText(text, { exact: false }).first().waitFor();
  }
  assert.equal(await reader.getByRole('link', { name: 'help@velox.example' }).first().getAttribute('href'), 'mailto:help@velox.example');
  assert.equal(await reader.getByRole('link', { name: '+91 98200 12345' }).getAttribute('href'), 'tel:+919820012345');
  await shot(reader, '30-contact-filled');
  await reader.context().close();

  await pageA.goto(`${APP}/owner/shop`);
  await pageA.getByText('The shop is taking orders.').waitFor();
  assert.equal(await pageA.getByText('Seller contact details').count(), 0, 'the shop reminder is gone');
  // Only the owner can change these details or read messages.
  assert.equal((await pageB.request.get(`${APP}/owner/support`)).status(), 404, 'members cannot open the Support page');
});

// ---------------------------------------------------------------- card links, Direct link mode, check-in
const indiaDay = (offsetDays = 0) => new Date(Date.now() + 330 * 60 * 1000 + offsetDays * 86_400_000).toISOString().slice(0, 10);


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

await step('shop: how ordering works sits under the open catalog, with five steps and a link to team quotes', async () => {
  const buyer = await newPage('shop-steps', PHONE_CONTEXT);
  await buyer.goto(`${APP}/shop`);
  assert.equal(await buyer.getByText('The shop is closed right now').count(), 0, 'the shop is open at this point');
  const how = buyer.locator('section', { has: buyer.getByRole('heading', { name: 'How ordering works', level: 2 }) });
  assert.equal(await how.locator('ol > li').count(), 5);
  for (const title of ['Choose your cards', 'Sign in and add your address', 'Pay by UPI', 'We ship it', 'Tap to share']) {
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
await step('home: once the shop is open, buyers are led there first and see the starting price', async () => {
  const [cheapest] = await mockSql(`select name, price::text as price from public.shop_products where is_active order by price limit 1`);
  const buyer = await newPage('open-shop-home', PHONE_CONTEXT);
  await buyer.goto(APP);
  assert.equal(await buyer.locator('[data-story-anchor="hero"]').getByRole('link', { name: 'Buy card' }).getAttribute('href'), '/shop');
  const card = buyer.getByRole('region', { name: 'The card' });
  await card.getByText(cheapest.name, { exact: false }).first().waitFor();
  await card.getByText(`From ₹${Number(cheapest.price).toLocaleString('en-IN')}`, { exact: true }).waitFor();
  assert.equal(await card.getByRole('link', { name: 'See the card shop' }).getAttribute('href'), '/shop');
  assert.equal(await card.getByText('The card shop opens soon').count(), 0);
  // The shop's own photo is shown, and it really loads once the buyer gets there.
  const photo = card.getByRole('img', { name: cheapest.name });
  await photo.scrollIntoViewIfNeeded();
  await buyer.waitForFunction((el) => el.complete && el.naturalWidth > 0, await photo.elementHandle(), { timeout: 10000 });
  await card.screenshot({ path: `${SHOTS}45-home-open-shop-card.png` });
  assert.equal(await buyer.getByRole('region', { name: 'Ready for your first tap?' }).getByRole('link', { name: 'Buy card' }).getAttribute('href'), '/shop');
  await shot(buyer, '44-home-open-shop');
  await buyer.context().close();
});

await step('links: the founder adds social media, a store, a payment page and a map; bad links are explained; order can change', async () => {
  await pageA.goto(`${APP}/owner/clients/${tenantA.id}`);
  const editor = pageA.getByTestId('links-editor');
  await editor.getByRole('button', { name: 'Facebook', exact: true }).click();
  await pageA.getByLabel('Link 1 address').fill('facebook.com/shreegroups');
  await editor.getByRole('button', { name: 'Online store', exact: true }).click();
  await pageA.getByLabel('Link 2 address').fill('https://shree.example/shop');
  await editor.getByRole('button', { name: 'Pay online', exact: true }).click();
  await pageA.getByLabel('Link 3 address').fill('https://razorpay.me/@shreegroups');
  await editor.getByRole('button', { name: 'Other link', exact: true }).click();
  await pageA.getByLabel('Link 4 address').fill('javascript:alert(1)');
  await pageA.getByRole('button', { name: 'Save card', exact: true }).click();
  await pageA.getByText('Link 4: Links must be web addresses, like https://facebook.com/yourpage.').waitFor();
  await pageA.getByLabel('Link 4 address').fill('https://maps.app.goo.gl/abc123');
  await editor.getByRole('button', { name: 'YouTube', exact: true }).click();
  await pageA.getByRole('button', { name: 'Save card', exact: true }).click();
  await pageA.getByText('Link 5 (“YouTube”): paste its address, or remove it.').waitFor();
  await pageA.getByLabel('Remove link 5').click();
  await pageA.getByLabel('Move link 2 up').click();
  await pageA.getByRole('button', { name: 'Save card', exact: true }).click();
  await pageA.getByText('Card saved. Taps show the new details right away.').waitFor({ timeout: 15000 });
  const [row] = await mockSql(`select links from public.profiles where tenant_id = $1`, [tenantA.id]);
  assert.deepEqual(
    row.links.map((link) => [link.label, link.url]),
    [
      ['Online store', 'https://shree.example/shop'],
      ['Facebook', 'https://facebook.com/shreegroups'],
      ['Pay online', 'https://razorpay.me/@shreegroups'],
      ['Find us on the map', 'https://maps.app.goo.gl/abc123'],
    ]
  );
  await shot(pageA, '31-links-editor');
});

await step('links: the founder shares a PDF price list straight from the editor', async () => {
  await pageA.getByTestId('link-file-input').setInputFiles({ name: 'Price_list-2027.pdf', mimeType: 'application/pdf', buffer: BROCHURE });
  await pageA.getByText('“Price list 2027” is on your card now.', { exact: false }).waitFor({ timeout: 20000 });
  await pageA.getByLabel('Link 5 name').waitFor();
  assert.equal(await pageA.getByLabel('Link 5 name').inputValue(), 'Price list 2027');
  const [row] = await mockSql(`select links from public.profiles where tenant_id = $1`, [tenantA.id]);
  assert.equal(row.links.length, 5);
  assert.match(row.links[4].url, new RegExp(`/cp/storage/v1/object/public/public-media/${tenantA.id}/files/[0-9a-f-]{36}-Price_list-2027\\.pdf$`));
  const file = await fetch(row.links[4].url);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  // Only PDFs and pictures can be shared.
  await pageA.getByTestId('link-file-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await pageA.getByText('Share a PDF or a photo (PNG, JPEG or WEBP).').waitFor();
});

await step('links: a visitor on a phone sees every link with its icon, opening in a new tab; Save Contact includes them', async () => {
  await visitor.goto(`${APP}/c/${A.slug}`);
  const list = visitor.getByTestId('card-links');
  await list.waitFor();
  const links = await list.locator('a').evaluateAll((anchors) =>
    anchors.map((a) => ({ text: a.innerText.split('\n')[0], href: a.getAttribute('href'), target: a.target, rel: a.rel }))
  );
  assert.deepEqual(links.map((link) => link.text), ['Online store', 'Facebook', 'Pay online', 'Find us on the map', 'Price list 2027']);
  assert.equal(links[1].href, 'https://facebook.com/shreegroups');
  assert.ok(links.every((link) => link.target === '_blank' && link.rel.includes('noopener')), 'links open safely in a new tab');
  const overflow = await visitor.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `card page scrolls sideways by ${overflow}px`);
  await list.scrollIntoViewIfNeeded();
  await shot(visitor, '32-card-links-mobile');

  const res = await fetch(`${APP}/c/${A.slug}/vcard`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/vcard; charset=utf-8');
  assert.equal(res.headers.get('content-disposition'), `attachment; filename="${A.slug}.vcf"`);
  const vcf = await res.text();
  for (const line of ['URL:https://shree.example/shop', 'URL:https://facebook.com/shreegroups', 'TEL;TYPE=CELL,VOICE:+919876543210']) {
    assert.ok(vcf.includes(`${line}\r\n`), `vCard has ${line}`);
  }
  assert.equal((await fetch(`${APP}/c/nobody-here/vcard`)).status, 404);
});

await step('Direct link mode: the founder picks the online store, a tap opens it, and removing that link brings back the full card', async () => {
  await pageA.goto(`${APP}/owner/clients/${tenantA.id}`);
  await pageA.getByRole('button', { name: 'Direct link', exact: true }).click();
  const picker = pageA.getByTestId('direct-link-picker');
  await picker.waitFor();
  assert.deepEqual(
    await picker.locator('button span.font-bold').allInnerTexts(),
    ['Website', 'Online store', 'Facebook', 'Pay online', 'Find us on the map', 'Price list 2027']
  );
  await picker.getByRole('button', { name: /Online store/ }).click();
  await pageA.getByText('Taps now open “Online store” directly. Your card does not need rewriting.').waitFor({ timeout: 15000 });
  let [profile] = await mockSql(`select tap_mode, direct_redirect_url from public.profiles where tenant_id = $1`, [tenantA.id]);
  assert.deepEqual(profile, { tap_mode: 'link', direct_redirect_url: 'https://shree.example/shop' });
  const tap = await fetch(`${APP}/c/${A.slug}?src=nfc`, { redirect: 'manual', headers: { 'user-agent': PHONE_UA } });
  assert.equal(tap.status, 307);
  assert.equal(tap.headers.get('location'), 'https://shree.example/shop');
  await shot(pageA, '33-direct-link-mode');

  // Remove the store link and the shared file; the file is deleted from storage too.
  const [before] = await mockSql(`select links from public.profiles where tenant_id = $1`, [tenantA.id]);
  const fileUrl = before.links[4].url;
  await pageA.reload();
  await pageA.getByLabel('Remove link 5').click();
  await pageA.getByLabel('Remove link 1').click();
  await pageA.getByRole('button', { name: 'Save card', exact: true }).click();
  await pageA.getByText('Card saved. Taps open your full card again, because the link your tap mode used is no longer on it.').waitFor({ timeout: 15000 });
  [profile] = await mockSql(`select tap_mode, direct_redirect_url, jsonb_array_length(links) as n from public.profiles where tenant_id = $1`, [tenantA.id]);
  assert.deepEqual(profile, { tap_mode: 'hub', direct_redirect_url: null, n: 3 });
  assert.ok((await fetch(fileUrl)).status >= 400, 'the removed file is gone from storage');
  const page = await fetch(`${APP}/c/${A.slug}`, { redirect: 'manual' });
  assert.equal(page.status, 200, 'taps open the full card again');
  await pageA.getByRole('button', { name: 'Hub Mode' }).waitFor();
});

await step('check-in: A adds passes from typed card numbers in any format; a card can only have one pass', async () => {
  await pageA.goto(`${APP}/dashboard`);
  await pageA.getByRole('link', { name: 'Entry check-in' }).click();
  await pageA.waitForURL('**/checkin');
  await pageA.getByRole('heading', { name: A.business }).waitFor();
  await pageA.getByRole('button', { name: 'Passes (0)' }).click();
  await pageA.getByText('No passes yet.', { exact: false }).waitFor();
  await pageA.getByRole('button', { name: 'Add a pass' }).click();
  const form = pageA.getByTestId('pass-form');
  const fill = async (name, card, { phone = '', plan = '', last = '' } = {}) => {
    await form.getByLabel('Name', { exact: true }).fill(name);
    await form.getByLabel('Phone (optional)').fill(phone);
    await form.getByLabel('Plan or role (optional)').fill(plan);
    await form.getByLabel('Last day').fill(last);
    await form.getByLabel('Card number').fill(card);
    await form.getByRole('button', { name: 'Save pass' }).click();
  };
  await fill('Ravi Kumar', '04 a2 3b 4c 5d 6e 7f', { phone: '+91 98765 11111', plan: 'Monthly member', last: indiaDay(30) });
  await pageA.getByText('Pass saved for Ravi Kumar.', { exact: false }).waitFor({ timeout: 15000 });
  await fill('Sita Rao', 'aabbccdd11223344', { plan: 'Staff', last: indiaDay(-1) });
  await pageA.getByText('Pass saved for Sita Rao.', { exact: false }).waitFor({ timeout: 15000 });
  await fill('Kiran Das', '04:11:22:33:44:55:66');
  await pageA.getByText('Pass saved for Kiran Das.', { exact: false }).waitFor({ timeout: 15000 });
  await fill('Someone Else', '04A23B4C5D6E7F');
  await pageA.getByText('This card already has a pass, for Ravi Kumar.').waitFor({ timeout: 15000 });
  await fill('No Card', 'hello!');
  await pageA.getByText('Card numbers look like 04:A2:3B:4C:5D:6E:7F.', { exact: false }).waitFor();
  await form.getByRole('button', { name: 'Close' }).click();

  const kiran = pageA.getByTestId('pass-list').locator('li', { hasText: 'Kiran Das' });
  await kiran.getByRole('button', { name: 'Pause' }).click();
  await kiran.getByRole('button', { name: 'Let in again' }).waitFor({ timeout: 15000 });
  await pageA.getByText('3 passes, 1 let in today.').waitFor();
  const passes = await mockSql(
    `select holder_name, card_uid, plan, valid_until::text as valid_until, is_active from public.entry_passes where tenant_id = $1 order by holder_name`,
    [tenantA.id]
  );
  assert.deepEqual(passes, [
    { holder_name: 'Kiran Das', card_uid: '04:11:22:33:44:55:66', plan: null, valid_until: null, is_active: false },
    { holder_name: 'Ravi Kumar', card_uid: '04:A2:3B:4C:5D:6E:7F', plan: 'Monthly member', valid_until: indiaDay(30), is_active: true },
    { holder_name: 'Sita Rao', card_uid: 'AA:BB:CC:DD:11:22:33:44', plan: 'Staff', valid_until: indiaDay(-1), is_active: true },
  ]);
  await shot(pageA, '34-checkin-passes');
});

await step('check-in: valid, unknown, ended and paused cards get the right answer, and each tap is logged', async () => {
  await pageA.getByRole('button', { name: 'Check in', exact: true }).click();
  await pageA.getByText('Tapping cards works in', { exact: false }).waitFor();
  assert.equal(await pageA.getByRole('button', { name: 'Start check-in' }).isDisabled(), true, 'no NFC in a desktop browser');
  const typed = pageA.getByLabel('Card number');
  const check = async (card, text) => {
    await typed.fill(card);
    await pageA.getByRole('button', { name: 'Check card' }).click();
    await pageA.getByTestId('station-panel').getByText(text, { exact: false }).waitFor({ timeout: 15000 });
  };
  await check('04:a2:3b:4c:5d:6e:7f', 'Welcome, Ravi Kumar');
  await pageA.waitForFunction(() => document.querySelector('[data-testid="today-count"]')?.textContent?.trim() === '1', null, { timeout: 15000 });
  await shot(pageA, '35-checkin-allowed');
  await check('99:88:77:66', 'This card is not on your pass list.');
  await shot(pageA, '36-checkin-denied');
  await check('AA BB CC DD 11 22 33 44', 'Sita Rao’s pass ended on');
  await check('04:11:22:33:44:55:66', 'Kiran Das’s pass is paused.');
  await check('04A23B4C5D6E7F', 'Welcome, Ravi Kumar');
  await pageA.waitForFunction(() => document.querySelector('[data-testid="today-count"]')?.textContent?.trim() === '2', null, { timeout: 15000 });
  const logs = await mockSql(`select holder_name, allowed, reason from public.entry_logs where tenant_id = $1 order by created_at`, [tenantA.id]);
  assert.deepEqual(logs.map((log) => [log.holder_name, log.allowed, log.reason]), [
    ['Ravi Kumar', true, 'ok'],
    [null, false, 'unknown'],
    ['Sita Rao', false, 'expired'],
    ['Kiran Das', false, 'paused'],
    ['Ravi Kumar', true, 'ok'],
  ]);

  // An unknown card can be given a pass straight from the answer.
  await check('99:88:77:66', 'This card is not on your pass list.');
  await pageA.getByRole('button', { name: 'Give this card a pass' }).click();
  assert.equal(await pageA.getByTestId('pass-form').getByLabel('Card number').inputValue(), '99:88:77:66');
  await pageA.getByTestId('pass-form').getByRole('button', { name: 'Close' }).click();
});

await step('check-in: the entry log filters, downloads as CSV, and is in the data export; other members see nothing', async () => {
  await pageA.getByRole('button', { name: 'Entry log' }).click();
  const list = pageA.getByTestId('entry-list');
  await list.waitFor();
  assert.equal(await list.locator('li').count(), 6);
  await pageA.getByRole('button', { name: 'Turned away' }).click();
  await pageA.waitForTimeout(200);
  assert.equal(await list.locator('li').count(), 4);
  await pageA.getByRole('button', { name: 'Let in', exact: true }).click();
  await pageA.waitForTimeout(200);
  assert.equal(await list.locator('li').count(), 2);
  await shot(pageA, '37-checkin-log');

  const csv = await pageA.request.get(`${APP}/checkin/export`);
  assert.equal(csv.status(), 200);
  assert.equal(csv.headers()['content-type'], 'text/csv; charset=utf-8');
  const lines = (await csv.text()).trim().split('\r\n');
  assert.equal(lines.length, 7);
  assert.equal(lines[0], '"date","time","name","card_number","let_in","result"');
  assert.ok(lines.some((line) => line.includes('"Ravi Kumar","04:A2:3B:4C:5D:6E:7F","yes","Let in"')));

  const data = await (await pageA.request.get(`${APP}/dashboard/export`)).json();
  assert.equal(data.entry_passes.length, 3);
  assert.equal(data.entry_log.length, 6);
  assert.equal(data.profile.links.length, 3);

  await pageB.goto(`${APP}/checkin`);
  await pageB.getByRole('button', { name: 'Passes (0)' }).waitFor();
  await pageB.getByLabel('Card number').fill('04:A2:3B:4C:5D:6E:7F');
  await pageB.getByRole('button', { name: 'Check card' }).click();
  await pageB.getByTestId('station-panel').getByText('This card is not on your pass list.').waitFor({ timeout: 15000 });
  const bLogs = await mockSql(`select count(*)::int as n from public.entry_logs where tenant_id = $1`, [tenantB.id]);
  assert.equal(bLogs[0].n, 1);
  assert.equal((await fetch(`${APP}/checkin/export`)).status, 401, 'signed-out visitors cannot download entries');
});

await step('check-in and the links editor fit a phone screen', async () => {
  const phone = await newPage('A-checkin-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await pageA.context().storageState() });
  for (const path of ['/checkin', '/dashboard']) {
    await phone.goto(`${APP}${path}`);
    await phone.waitForLoadState('networkidle');
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 1, `${path} scrolls sideways by ${overflow}px on a phone`);
  }
  await phone.goto(`${APP}/checkin`);
  await shot(phone, '38-checkin-mobile');
  await phone.getByRole('button', { name: /Passes/ }).click();
  await shot(phone, '39-checkin-passes-mobile');
  await phone.context().close();
});

await step('back buttons: card clients, POS, check-in, directory, shop, owner console and A\u2019s own card each have a clear back button to the dashboard', async () => {
  const phone = await newPage('A-back-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await pageA.context().storageState() });
  const back = phone.locator('[data-back-button]').first();
  const backToDashboard = async (where, expected = '/dashboard') => {
    await back.waitFor();
    const box = await back.boundingBox();
    assert.ok(box.height >= 40 && box.y < 160, `${where}: the back button is ${Math.round(box.height)}px tall at y=${Math.round(box.y)}`);
    await back.click();
    await phone.waitForURL((url) => url.pathname === expected && !url.search, { timeout: 15000 });
  };
  for (const [name, path] of [['Card clients', '/owner/clients'], ['Velox Pay POS', '/pos'], ['Entry check-in', '/checkin'], ['Directory', '/directory'], ['Buy cards', '/shop'], ['Owner console', '/owner']]) {
    // An owner reaches the clients from the home page, and everything else from the dashboard.
    await phone.goto(name === 'Card clients' ? APP : `${APP}/dashboard`);
    await phone.getByRole('link', { name: name === 'Owner console' ? /Owner console/ : name, exact: true }).first().click();
    await phone.waitForURL((url) => url.pathname === path, { timeout: 15000 });
    await backToDashboard(path, name === 'Card clients' ? '/' : '/dashboard');
  }
  // A opens their own card from the dashboard, and comes back.
  await phone.goto(`${APP}/dashboard`);
  await phone.locator(`a[href="/c/${A.slug}"]`).first().click();
  await phone.waitForURL((url) => url.pathname === `/c/${A.slug}`, { timeout: 15000 });
  await backToDashboard('own card');
  await phone.context().close();
  // Opened straight from a tap, the card page shows no back button: there is nowhere to go back to.
  const visitor = await newPage('back-visitor', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await visitor.goto(`${APP}/c/${A.slug}`);
  await visitor.waitForTimeout(800);
  assert.equal(await visitor.locator('[data-back-button]').count(), 0, 'a visitor who tapped the card sees a back button');
  await visitor.context().close();
});

/** A stand-in for Android Chrome's Web NFC and a blank NTAG card: writes are kept, and reading returns them. */
function fakeNfcReader(serialNumber = '04:a1:b2:c3:d4:e5:f6') {
  window.__nfcWrites = [];
  window.NDEFReader = class FakeNDEFReader {
    constructor() {
      this.onreading = null;
      this.onreadingerror = null;
    }
    async write(message) {
      window.__nfcWrites.push(JSON.parse(JSON.stringify(message)));
      window.__nfcCardUrl = message.records[0].data;
    }
    async scan({ signal } = {}) {
      setTimeout(() => {
        if (signal?.aborted) return;
        const bytes = new TextEncoder().encode(window.__nfcCardUrl ?? '');
        this.onreading?.({
          serialNumber,
          message: { records: [{ recordType: 'url', data: new DataView(bytes.buffer), encoding: 'utf-8' }] },
        });
      }, 200);
    }
  };
}

await step('card writer: on Android it writes the card link to the chip, reads it back, links the chip to the card, and refuses the same chip for another member', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN', storageState: await pageA.context().storageState() });
  await context.addInitScript(fakeNfcReader);
  const phone = watch(await context.newPage(), 'A-nfc-writer');
  await phone.goto(`${APP}/admin/encode`);
  const pick = async (slug) => {
    const member = phone.getByRole('list', { name: 'Member list' }).getByRole('button').filter({ hasText: `/c/${slug}` });
    await member.click();
    assert.equal(await member.getAttribute('aria-pressed'), 'true');
    await phone.getByRole('tab', { name: /NFC Read \/ Write/ }).click();
  };
  // This step has failed now and then on a busy computer, so a failure tells what the writer said instead.
  const says = (words) => phone.getByText(words).waitFor({ timeout: 20000 }).catch(async () => {
    const page = (await phone.locator('body').innerText()).replace(/\s+/g, ' ');
    throw new Error(`the writer never said ${words}. ${await phone.evaluate(() => window.__nfcWrites.length)} writes; the page says: ${page}`);
  });
  await pick(A.slug);
  await phone.getByRole('button', { name: 'Write & Verify Card' }).click();
  await says(/Encoded & verified .* bound UID 04:A1:B2:C3:D4:E5:F6/);
  const written = await phone.evaluate(() => window.__nfcWrites);
  assert.equal(written.length, 1, 'one write to the chip');
  assert.equal(written[0].records[0].recordType, 'url');
  assert.ok(written[0].records[0].data.startsWith(`${APP}/c/${A.slug}`), `the chip got ${written[0].records[0].data}`);
  const [tenant] = await mockSql(`select card_uid from public.tenants where slug = $1`, [A.slug]);
  assert.equal(tenant.card_uid, '04:A1:B2:C3:D4:E5:F6', 'the chip is linked to A\u2019s card');
  // A tap on the written link opens A's card.
  const tap = await newPage('nfc-tap', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await tap.goto(written[0].records[0].data);
  await tap.getByText(A.name).first().waitFor();
  await tap.context().close();
  // The same chip can't be linked to a second member. Writing someone else's card asks first, naming them.
  await pick(B.slug);
  // (The page helper accepts every dialog; this only records what was asked.)
  const asked = new Promise((resolve) => phone.once('dialog', (dialog) => resolve(dialog.message())));
  await phone.getByRole('button', { name: 'Write & Verify Card' }).click();
  assert.ok((await asked).includes(`Write ${B.name}'s card link to this chip?`), 'the owner is asked before writing another member\u2019s card');
  await says('This NFC card is already linked to another member');
  assert.deepEqual(await phone.evaluate(() => window.__nfcWrites), written, 'a rejected chip must keep its original URL');
  await pick(A.slug);
  // Writing a card also locks it with a password, so nobody can write over it without that password.
  await phone.getByRole('button', { name: 'Write & Verify Card' }).click();
  await says('NFC operation cancelled.');
  assert.deepEqual(await phone.evaluate(() => window.__nfcWrites), written, 'a locked card was written without its password');
  await mockSql('delete from public.ntag216_locks');
  await phone.evaluate(() => { window.__nfcCardUrl = 'https://example.com/t/ABCD2345'; });
  await phone.getByRole('button', { name: 'Write & Verify Card' }).click();
  await says(/already has an activation link/);
  assert.deepEqual(await phone.evaluate(() => window.__nfcWrites), written, 'a pre-written activation link is preserved');
  await context.close();
});

await step('card writer: stale sessions cannot refresh members or program after owner access is revoked', async () => {
  const owner = await newPage('stale-owner', { storageState: await pageA.context().storageState() });
  await owner.addInitScript(fakeNfcReader);
  await owner.goto(`${APP}/admin/encode?client=${tenantB.id}`);
  assert.equal(await owner.locator('#card-owner').inputValue(), tenantB.id);
  await mockSql('delete from public.platform_admins where user_id = $1', [tenantA.owner_user_id]);
  try {
    await owner.getByRole('button', { name: 'Refresh directory' }).click();
    await owner.getByText(/Failed to load members: Only Velox platform admins/).waitFor({ timeout: 10000 });
    await owner.getByRole('tab', { name: /NFC Read \/ Write/ }).click();
    await owner.getByRole('button', { name: 'Write & Verify Card' }).click();
    await owner.getByText('Only Velox platform admins can do this.', { exact: true }).waitFor({ timeout: 10000 });
    assert.deepEqual(await owner.evaluate(() => window.__nfcWrites), []);
  } finally {
    await mockSql('insert into public.platform_admins (user_id) values ($1)', [tenantA.owner_user_id]);
    await owner.context().close();
  }
});

await step('closed checkout sends card enquiries to the owner inbox without creating an order', async () => {
  await pageA.goto(APP + '/owner/shop');
  await pageA.getByLabel('Shop is open').uncheck();
  await pageA.getByRole('button', { name: 'Save shop settings' }).click();
  await pageA.getByText('Shop settings saved.').waitFor();
  const before = await mockSql('select count(*) as n from public.shop_orders');
  const guest = await newPage('quote', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await guest.goto(APP + '/shop');
  await guest.getByLabel('Your name').fill('Quote buyer');
  await guest.getByLabel('Email', { exact: true }).fill('cards@example.com');
  await guest.getByLabel('What cards do you need?').fill('I need twenty cards for my team.');
  await guest.getByRole('button', { name: 'Request quote' }).click();
  await guest.getByText('Your quote request reached Velox.', { exact: false }).waitFor();
  await pageA.goto(APP + '/owner/support');
  await pageA.getByText('Card quote request — I need twenty cards for my team.').waitFor();
  assert.deepEqual(await mockSql('select count(*) as n from public.shop_orders'), before);
  await guest.context().close();
});

await step('enquiries include selected quantities and leave payments and orders untouched', async () => {
  const before = await mockSql('select count(*) as n from public.shop_orders');
  await pageA.goto(APP + '/owner/shop');
  await pageA.getByLabel('UPI ID for payments').fill('');
  await pageA.getByLabel('Payee name').fill('');
  await pageA.getByLabel('Delivery fee (₹ per order)').fill('0');
  await pageA.getByLabel('Shop is open').check();
  await pageA.getByRole('button', { name: 'Save shop settings' }).click();
  await pageA.getByText('The shop is open for enquiries.', { exact: false }).waitFor();
  const guest = await newPage('free-delivery', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // Cards on show for enquiries lead buyers from the home page to the shop too.
  await guest.goto(APP);
  const card = guest.getByRole('region', { name: 'The card' });
  await card.getByText('From ₹299', { exact: true }).waitFor();
  assert.equal(await card.getByRole('link', { name: 'See the card shop' }).getAttribute('href'), '/shop');
  await guest.goto(APP + '/shop');
  const steps = guest.locator('section', { has: guest.getByRole('heading', { name: 'How ordering works', level: 2 }) }).locator('ol > li');
  assert.equal(await steps.count(), 4);
  assert.ok(!/pay by UPI/i.test(await guest.locator('body').innerText()), 'the shop offers UPI while it cannot take payments');
  const wide = await guest.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(wide <= 1, `the shop scrolls sideways by ${wide}px on a phone`);
  const more = guest.getByRole('button', { name: 'One more Velox PVC NFC card' });
  await more.click();
  await guest.getByRole('button', { name: 'Enquire now' }).click();
  await more.click();
  await guest.getByText('2 × Velox PVC NFC card').waitFor();
  await shot(guest, '46-shop-enquiry');
  await guest.getByLabel('Your name').fill('Visitor');
  await guest.getByLabel('Email', { exact: true }).fill('visitor@example.com');
  await guest.getByRole('button', { name: 'Send enquiry' }).click();
  await guest.getByText('Your enquiry reached Velox.', { exact: false }).waitFor();
  await pageA.goto(APP + '/owner/support');
  await pageA.getByText('Card quote request — 2 × Velox PVC NFC card').waitFor();
  assert.deepEqual(await mockSql('select count(*) as n from public.shop_orders'), before);
  await guest.context().close();
});

await step('owner signs in and saves payment settings without client JavaScript, and an older tab cannot overwrite the payee', async () => {
  const owner = await newPage('owner-server-forms', { javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await owner.goto(APP + '/owner/shop');
  await owner.getByText('Sign in with your Velox owner account', {exact:false}).waitFor();
  assert.equal(new URL(owner.url()).searchParams.get('next'), '/owner/shop');
  await owner.getByLabel('Email', {exact:true}).fill(A.email);
  await owner.getByLabel('Password', {exact:true}).fill('not the password');
  await owner.getByRole('button', { name: 'Sign in', exact:true }).click();
  await owner.getByText('Email or password is incorrect.').waitFor();
  assert.equal(await owner.getByLabel('Email', {exact:true}).inputValue(), A.email, 'the email is kept after a failed sign-in');
  assert.equal(await owner.getByLabel('Password', {exact:true}).inputValue(), '', 'the password never comes back');
  await owner.getByLabel('Password', {exact:true}).fill(A.password);
  await owner.getByRole('button', { name: 'Sign in', exact:true }).click();
  await owner.waitForURL(onPath('/owner/shop'));
  await pageA.goto(APP + '/owner/shop');
  // A mistake keeps what was typed, though the whole page is drawn again.
  await owner.locator('input[name=upi_id]').fill('merchant@testing');
  await owner.locator('input[name=payee_name]').fill('');
  await owner.locator('input[name=delivery_note]').fill('Ships from Chennai');
  await owner.getByRole('button', {name:'Save shop settings'}).click();
  await owner.getByText('Enter both the UPI ID and payee name', {exact:false}).waitFor();
  assert.equal(await owner.locator('input[name=upi_id]').inputValue(), 'merchant@testing');
  assert.equal(await owner.locator('input[name=delivery_note]').inputValue(), 'Ships from Chennai');
  await owner.locator('input[name=payee_name]').fill('DEMO MERCHANT');
  await owner.getByRole('button', {name:'Save shop settings'}).click();
  await owner.getByText('Shop settings saved.').waitFor();
  assert.equal(new URL(owner.url()).search, '');
  await owner.reload();
  assert.equal(await owner.locator('input[name=upi_id]').inputValue(), 'merchant@testing');
  await owner.getByText('The shop is taking orders.').waitFor();
  await pageA.locator('input[name=upi_id]').fill('stale@testing');
  await pageA.locator('input[name=payee_name]').fill('STALE FORM');
  // The fields are locked while saving, so nothing typed meanwhile can be lost.
  const slowly = async (route) => {
    if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  };
  await pageA.route('**/owner/shop', slowly);
  await pageA.getByRole('button', {name:'Save shop settings'}).click();
  await pageA.getByRole('button', {name:'Saving…'}).waitFor();
  assert.ok(await pageA.locator('input[name=upi_id]').isDisabled(), 'the fields can be edited while saving');
  await pageA.getByText('Shop settings changed in another tab.', {exact:false}).waitFor();
  await pageA.unroute('**/owner/shop', slowly);
  const [settings] = await mockSql('select upi_id, payee_name from public.shop_settings');
  assert.deepEqual(settings, {upi_id:'merchant@testing',payee_name:'DEMO MERCHANT'});
  await owner.context().close();
});

await step('every box has a name and every page one main heading, for people who listen to the page; filter buttons are easy to tap', async () => {
  const phone = await newPage('names', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, storageState: await pageA.context().storageState() });
  const paths = ['/dashboard', '/admin/encode', '/pos', '/checkin', '/activate', '/directory', '/contact', '/bulk-orders', '/owner', '/owner/clients', `/owner/clients/${tenantB.id}`, '/owner/cards', '/owner/shop', '/owner/support', `/owner/t/${tenantB.id}`, '/shop/orders', `/c/${B.slug}`];
  const wrong = [];
  for (const path of paths) {
    assert.equal((await phone.goto(`${APP}${path}`)).status(), 200, path);
    if (path === '/pos') await phone.getByRole('button', { name: 'Type the card number instead' }).click();
    const found = await phone.evaluate(() => {
      const shown = (el) => el.getBoundingClientRect().height > 0;
      return {
        headings: document.querySelectorAll('h1').length,
        nameless: [...document.querySelectorAll('input:not([type=hidden]), select, textarea')]
          .filter((el) => shown(el) && !el.labels.length && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby'))
          .map((el) => el.name || el.placeholder || el.tagName),
        low: [...document.querySelectorAll('nav[aria-label^="Filter"] a')].filter((el) => shown(el) && el.getBoundingClientRect().height < 36).map((el) => el.textContent.trim()),
      };
    });
    if (found.headings !== 1 || found.nameless.length || found.low.length) wrong.push(`${path} ${JSON.stringify(found)}`);
  }
  assert.equal(wrong.join(' | '), '');
  await phone.context().close();
});

// Fail a single read without changing member data or database grants.
async function failNext(method, pattern, status = 400) {
  const response = await fetch(`${MOCK}/__mock/delays`, {
    method: 'POST', body: JSON.stringify({ method, pattern, ms: 5, status }),
  });
  assert.ok(response.ok);
}

await step('dashboard: founder home has direct access to card clients and loads a fresh dashboard', async () => {
  await pageA.goto(APP);
  assert.equal(await pageA.getByRole('link', { name: 'Card clients' }).first().getAttribute('href'), '/owner/clients');
  await Promise.all([
    pageA.waitForRequest((req) => req.isNavigationRequest() && req.url() === APP + '/dashboard', { timeout: 30000 }),
    pageA.getByRole('link', { name: 'Open dashboard', exact: true }).click(),
  ]);
  await pageA.getByRole('heading', { name: 'Your synced card details' }).waitFor();
});

await step('dashboard: optional lookups fail closed without blocking a member’s card', async () => {
  await failNext('GET', '/rest/v1/platform_admins$');
  await failNext('GET', '/rest/v1/directory_listings$');
  await mockSql(`update public.nfc_security_policy set global_dashboard_nfc_lock = false`);
  await failNext('GET', '/rest/v1/card_codes$');
  await failNext('GET', '/rest/v1/card_codes$');
  assert.equal((await pageA.goto(APP + '/dashboard')).status(), 200);
  assert.equal(await pageA.getByRole('link', { name: 'Owner console' }).count(), 0);
  assert.equal(await pageA.getByRole('button', { name: 'Save directory listing' }).count(), 0);
  await pageA.getByText(/Linked cards are unavailable/).waitFor();
  assert.equal(await pageA.getByRole('button', { name: 'Save card', exact: true }).count(), 0);
  assert.equal(await pageA.getByRole('link', { name: 'Card clients' }).count(), 0);
  await pageA.getByRole('heading', { name: 'Share with a QR code' }).waitFor();
});

await step('dashboard: a failed profile read can be retried without losing the rest of the workspace', async () => {
  await failNext('GET', '/rest/v1/profiles$');
  assert.equal((await pageA.goto(APP + '/dashboard')).status(), 200);
  await pageA.getByRole('heading', { name: 'Card viewer unavailable' }).waitFor();
  assert.equal(await pageA.getByRole('button', { name: 'Save card', exact: true }).count(), 0);
  await pageA.getByRole('link', { name: /Owner console/ }).waitFor();
  await pageA.getByRole('link', { name: 'Reload card' }).click();
  await pageA.getByRole('heading', { name: 'Your synced card details' }).waitFor();
  await failNext('GET', '/rest/v1/products$');
  await visitor.goto(APP + '/c/' + A.slug + '?src=nfc');
  await visitor.getByRole('link', { name: /Save contact/i }).first().waitFor();
});

await step('password reset: a mail service error never promises delivery and offers Google sign-in', async () => {
  const page = await newPage('mail-error');
  await page.goto(APP + '/forgot-password');
  await failNext('POST', '/auth/v1/recover$', 500);
  await page.getByLabel('Email').fill(A.email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(), /on its way|XX000|failed on purpose/i);
  await page.context().close();
});

await step('forgotten password: whoever gets no email is told what else to do', async () => {
  const lost = await newPage('lost');
  await lost.goto(`${APP}/forgot-password`);
  await lost.getByLabel('Email').fill('nobody@example.com');
  await lost.getByRole('button', { name: 'Send reset link' }).click();
  await lost.getByText('Check your inbox and spam folder', { exact: false }).waitFor();
  assert.equal(await lost.getByRole('link', { name: 'contact us' }).getAttribute('href'), '/contact');
  await lost.context().close();
});

await step('card clients: confirmed purchases are matched by account, with client-specific encoding and handover', async () => {
  const phone = await newPage('owner-clients', { viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true, storageState: await pageA.context().storageState() });
  await phone.goto(APP + '/owner/clients');
  await phone.getByRole('heading', { name: B.name, exact: true }).waitFor({ timeout: 10000 });
  await phone.getByText('VC-1001', { exact: true }).waitFor();
  assert.equal(await phone.getByText('VC-1002').count(), 0);
  assert.equal(await phone.getByRole('heading', { name: A.name }).count(), 0);
  const fits = async () => assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), phone.url());
  await fits();
  await shot(phone, '40-client-list');
  await phone.getByRole('link', { name: 'Manage card' }).click();
  await phone.waitForURL(onPath(`/owner/clients/${tenantB.id}`));
  await fits();
  await phone.getByLabel('Card given on').fill('2026-12-25');
  await phone.getByRole('button', { name: 'Save card details' }).click();
  await phone.getByText('Card details saved.').waitFor({ timeout: 10000 });
  await shot(phone, '41-client-detail');
  await phone.getByRole('link', { name: 'Write NFC card' }).click();
  await phone.waitForURL(onPath('/admin/encode', { client: tenantB.id }));
  assert.equal(await phone.locator('#card-owner').inputValue(), tenantB.id);
  assert.equal(await phone.locator('#card-address').inputValue(), B.slug);
  await fits();
  await shot(phone, '42-client-writer');
  await phone.context().close();
});

await step('card clients: a paid buyer without a workspace can have a profile created by the founder', async () => {
  const buyerPage = await newPage('unregistered-buyer');
  await buyerPage.goto(APP + '/signup');
  await buyerPage.getByLabel('Full name').fill('New Buyer');
  await buyerPage.getByLabel('Work email').fill('buyer@example.org');
  await buyerPage.getByLabel('Password').fill('Buyer-pass-2026');
  await buyerPage.getByRole('button', { name: 'Create account' }).click();
  await buyerPage.waitForURL('**/onboarding', { timeout: 20000 });
  const [buyer] = await mockSql(`select id from auth.users where email = 'buyer@example.org'`);
  const [order] = await mockSql(`insert into public.shop_orders
    (user_id, items, subtotal, total, status, paid_at, upi_id, payee_name, contact_name, contact_phone, ship_line1, ship_city, ship_state, ship_pincode)
    select $1, items, subtotal, subtotal, 'paid', now(), upi_id, payee_name, 'New Buyer', contact_phone, ship_line1, ship_city, ship_state, ship_pincode
    from public.shop_orders where order_number = 'VC-1001' returning id`, [buyer.id]);
  await pageA.goto(APP + '/owner/clients');
  await pageA.getByRole('link', { name: 'Create profile' }).click({ timeout: 10000 });
  await pageA.waitForURL(onPath('/owner/clients/new', { order: order.id }));
  await pageA.getByRole('checkbox').check({ timeout: 10000 });
  await pageA.getByLabel('Card address').fill('new-buyer');
  await pageA.getByRole('button', { name: 'Create client profile' }).click();
  await pageA.getByRole('heading', { name: 'Client profile' }).waitFor({ timeout: 15000 });
  const [record] = await mockSql(`select owner_email, owner_user_id, provisioning_state from public.tenants where slug = 'new-buyer'`);
  assert.deepEqual(record, { owner_email: 'buyer@example.org', owner_user_id: buyer.id, provisioning_state: 'active' });
  // An externally programmed card can ship without any chip UID or inventory code.
  await mockSql(`update public.shop_orders set status = 'shipped', shipped_at = now() where id = $1`, [order.id]);
  await buyerPage.goto(APP + '/dashboard');
  await buyerPage.getByRole('heading', { name: 'Your synced card details' }).waitFor({ timeout: 10000 });
  assert.equal(await buyerPage.getByRole('button', { name: /Save card|Direct WhatsApp/ }).count(), 0);
  await buyerPage.context().close();
});

await step('batch writer: a stale queue cannot program a disabled code and a blank card is verified before recording it', async () => {
  const writer = await newPage('batch-writer', { storageState: await pageA.context().storageState() });
  await writer.addInitScript(fakeNfcReader, '04:a4:b2:c3:d4:e5:f6');
  await writer.goto(APP + '/owner/cards');
  await writer.getByLabel('Batch name').fill('Single tag');
  await writer.getByLabel('How many').fill('1');
  await writer.getByRole('button', { name: 'Create card codes' }).click();
  await writer.waitForURL(onPath('/owner/cards', { batch: 'Single tag' }), { timeout: 15000 });
  const start = writer.getByRole('button', { name: 'Start writing' });
  await start.waitFor();
  const [tag] = await mockSql("update public.card_codes set disabled_at = now() where batch = 'Single tag' returning code");
  await start.click();
  await writer.locator('table').last().getByText('Switched off', { exact: true }).waitFor({ timeout: 10000 });
  await writer.getByText(/code is no longer available/).waitFor({ timeout: 10000 });
  assert.deepEqual(await writer.evaluate(() => window.__nfcWrites), []);
  await mockSql('update public.card_codes set disabled_at = null where code = $1', [tag.code]);
  await writer.reload();
  await start.click();
  await writer.locator('table').last().getByText('Written, not linked', { exact: true }).waitFor({ timeout: 15000 });
  const [message] = await writer.evaluate(() => window.__nfcWrites);
  assert.equal(message.records[0].data, `${APP}/t/${tag.code}`);
  const [saved] = await mockSql('select chip_uid, written_at is not null as written, tenant_id from public.card_codes where code = $1', [tag.code]);
  assert.deepEqual(saved, { chip_uid: '04:A4:B2:C3:D4:E5:F6', written: true, tenant_id: null });
  await writer.context().close();
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) console.log(problems.map((p) => ` - ${p}`).join('\n'));
if (browserErrors.length) {
  console.log('\nBrowser errors (these fail the run):');
  for (const error of [...new Set(browserErrors)].slice(0, 30)) console.log(` - ${error}`);
}
process.exitCode = failed || browserErrors.length ? 1 : 0;
