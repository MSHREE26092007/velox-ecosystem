// End-to-end walk through Velox Connect with members' own databases (TENANT_DATABASE_MODE=customer),
// against the local Supabase stand-in.
// Usage: bash e2e/run.sh customer   (builds and starts the app on :3000 and the stand-in on :54321)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// Playwright comes from e2e/node_modules or a copy already installed on the computer (see e2e/README.md).
const { chromium } = require('playwright');

const APP = 'http://localhost:3000';
const MOCK = 'http://localhost:54321';
const SHOTS = new URL('./.run/shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });

const A = { name: 'Ananya Sharma', email: 'ananya@shree.example', password: 'Velox-pass-2026', slug: 'ananya', business: 'Shree Groups' };
const B = { name: 'Rohan Iyer', email: 'rohan@iyer.example', password: 'Rohan-pass-2026', slug: 'rohan-iyer', business: 'Iyer Textiles' };
const C = { name: 'Meera Nair', email: 'meera@nair.example', password: 'Meera-pass-2026', slug: 'meera', business: 'Nair Foods' };
const E = { name: 'Esha Kapoor', email: 'esha@kapoor.example', password: 'Esha-pass-2026', slug: 'esha', business: 'Kapoor Prints' };
const F = { name: 'Farah Khan', email: 'farah@khan.example', password: 'Farah-pass-2026', slug: 'farah', business: 'Khan Leather' };
const G = { name: 'Gauri Menon', email: 'gauri@menon.example', password: 'Gauri-pass-2026', slug: 'gauri', business: 'Menon Spices' };
const H = { name: 'Harini Rao', email: 'harini@rao.example', password: 'Harini-pass-2026', slug: 'harini', business: 'Rao Weaves' };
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
  return watch(await context.newPage(), who);
}
async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage });
}

async function signUpAndOnboard(page, person, { phone, onSignupPage = false }) {
  if (!onSignupPage) await page.goto(`${APP}/signup`);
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
const REPO = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const MIGRATIONS = fs
  .readdirSync(`${REPO}/supabase/tenant-migrations`)
  .filter((file) => /^\d{4}_[a-z0-9_]+\.sql$/.test(file))
  .sort()
  .map((file) => file.replace(/\.sql$/, ''));
const LATEST = MIGRATIONS.at(-1);
const PREVIOUS = MIGRATIONS.at(-2);
const O = { name: 'Velox Owner', email: 'owner@velox.example', password: 'Owner-pass-2026' };

async function mockExec(query, project) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: 'POST', body: JSON.stringify({ query, project, exec: true }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`mock exec failed: ${body.message}`);
  return body;
}
async function makeProject(kind, name) {
  const res = await fetch(`${MOCK}/__mock/projects`, { method: 'POST', body: JSON.stringify({ kind, name }) });
  assert.equal(res.status, 201);
  return res.json();
}
const projectUrl = (ref) => `${MOCK}/t/${ref}`;
async function tenantBySlug(slug) {
  return (await mockSql(`select * from public.tenants where slug = $1`, [slug]))[0];
}
async function connectForm(page, { url, publishable, secret, button = 'Connect and switch on' }) {
  await page.getByLabel('Project URL').fill(url);
  await page.getByLabel('Publishable key').fill(publishable);
  await page.getByLabel('Secret key').fill(secret);
  await page.getByRole('button', { name: button }).click();
}
async function tileValue(page, label) {
  const tile = page.locator('div.rounded-2xl', { has: page.getByText(label, { exact: true }) });
  return (await tile.locator('p.font-mono').innerText()).trim();
}

let tenantA;
let tenantB;
let tenantC;
let projectA;
let projectC;
let setupSql;
const owner = await newPage('owner');
const pageA = await newPage('A');

await step('the owner signs up and opens the console; customer mode needs no access token', async () => {
  await owner.goto(`${APP}/signup`);
  await owner.getByLabel('Full name').fill(O.name);
  await owner.getByLabel('Work email').fill(O.email);
  await owner.getByLabel('Password').fill(O.password);
  await owner.getByRole('button', { name: 'Create account' }).click();
  await owner.waitForURL('**/onboarding', { timeout: 20000 });
  assert.equal((await owner.request.get(`${APP}/owner`)).status(), 404, 'not an owner yet');
  await mockSql(`insert into public.platform_admins (user_id) select id from auth.users where email = $1`, [O.email]);
  await owner.goto(`${APP}/owner`);
  await owner.getByRole('heading', { name: 'Members & their workspaces' }).waitFor();
  await owner.getByRole('heading', { name: 'Members keep their data in their own database' }).waitFor();
  assert.equal(await owner.getByText('Platform settings still missing').count(), 0, 'no settings are missing');
  assert.equal(await owner.getByRole('link', { name: 'Download setup SQL' }).getAttribute('href'), '/owner/customer-db/setup-sql');
});

await step('member A signs up and waits for their own database; Velox creates no project and the card says it is almost ready', async () => {
  await signUpAndOnboard(pageA, A, { phone: '+91 98765 43210' });
  await pageA.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  await pageA.getByText(/kept in a Supabase database of your own/).waitFor();
  tenantA = await tenantBySlug(A.slug);
  assert.equal(tenantA.provisioning_state, 'waiting_for_owner');
  assert.equal(tenantA.database_mode, 'dedicated');
  assert.equal(tenantA.database_owner, 'customer');
  assert.equal(tenantA.project_ref, null);
  assert.equal(tenantA.secret_key_ciphertext, null);
  assert.equal((await mockState()).projects.length, 1, 'only the central project exists');
  assert.equal((await mockSql(`select count(*)::int as n from public.profiles`))[0].n, 0, 'no card profile in the central project');
  assert.ok((await (await fetch(`${APP}/c/${A.slug}`)).text()).includes('This card is almost ready'));
  await shot(pageA, 'c01-member-waiting', false);
});

await step('the owner sees the member under Need a database', async () => {
  await owner.goto(`${APP}/owner`);
  assert.equal(await tileValue(owner, 'Need a database'), '1');
  assert.equal(await tileValue(owner, 'Active'), '0');
  await owner.locator('tr', { hasText: A.name }).getByText('Needs their database').waitFor();
  await shot(owner, 'c02-owner-list-waiting');
});

await step('setup SQL: the owner downloads every setup file; members and visitors get nothing', async () => {
  const res = await owner.request.get(`${APP}/owner/customer-db/setup-sql`);
  assert.equal(res.status(), 200);
  assert.equal(res.headers()['content-disposition'], 'attachment; filename="velox-member-database-setup.sql"');
  assert.equal(res.headers()['cache-control'], 'no-store');
  setupSql = await res.text();
  for (const name of MIGRATIONS) assert.ok(setupSql.includes(`-- ===== ${name} =====`), `setup SQL has ${name}`);
  assert.ok(setupSql.startsWith(`-- Velox Connect: setup of a member's own database (${MIGRATIONS.length} files).`));
  assert.equal((await pageA.request.get(`${APP}/owner/customer-db/setup-sql`)).status(), 404, 'members cannot download it');
  assert.equal((await fetch(`${APP}/owner/customer-db/setup-sql`)).status, 404, 'signed-out visitors cannot download it');
  assert.equal((await pageA.request.get(`${APP}/owner/customer-db/update-sql?member=${tenantA.id}`)).status(), 404);
  assert.equal((await owner.request.get(`${APP}/owner/customer-db/update-sql?member=not-a-member`)).status(), 404);
});

await step('connect form: swapped keys, a key from another project and missing tables are refused in plain words', async () => {
  projectA = await makeProject('customer', 'ananya-velox');
  const other = await makeProject('customer', 'someone-else');
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner.getByRole('heading', { name: 'Member’s own database' }).waitFor();
  await owner.getByText('South Asia (Mumbai)').waitFor();
  await shot(owner, 'c03-owner-member-connect');
  const url = projectUrl(projectA.ref);
  await connectForm(owner, { url, publishable: projectA.keys.secret, secret: projectA.keys.publishable });
  await owner.getByText('The secret key box has the publishable (anon) key. Paste the secret (service_role) key there.').waitFor({ timeout: 15000 });
  await connectForm(owner, { url: 'https://example.com/not-supabase', publishable: projectA.keys.publishable, secret: projectA.keys.secret });
  await owner.getByText(/Paste the project URL from Supabase/).waitFor({ timeout: 15000 });
  await connectForm(owner, { url, publishable: other.keys.publishable, secret: projectA.keys.secret });
  await owner.getByText(/The publishable key does not belong to this project/).waitFor({ timeout: 15000 });
  await connectForm(owner, { url, publishable: projectA.keys.publishable, secret: projectA.keys.secret });
  await owner.getByText('The Velox tables are not in this project yet. Run the setup SQL in its SQL Editor, then try again.').waitFor({ timeout: 15000 });
  // The member (or the owner, as a Developer in their organization) runs the setup SQL in the SQL Editor.
  await mockExec(setupSql, projectA.ref);
  await connectForm(owner, { url, publishable: projectA.keys.publishable, secret: other.keys.secret });
  await owner.getByText(/The secret key does not belong to this project/).waitFor({ timeout: 15000 });
  const row = await tenantBySlug(A.slug);
  assert.equal(row.provisioning_state, 'waiting_for_owner', 'nothing saved after refused attempts');
  assert.equal(row.project_ref, null);
  assert.equal(row.secret_key_ciphertext, null);
});

await step('the owner connects the member’s project: card published there, key stored encrypted, member taken to the dashboard', async () => {
  // The dashboard link form also accepts the project's dashboard address; here the URL is used.
  await connectForm(owner, { url: `${projectUrl(projectA.ref)}/rest/v1/`, publishable: projectA.keys.publishable, secret: projectA.keys.secret });
  await owner.getByText('Connected. The member’s card is switched on.').waitFor({ timeout: 20000 });
  tenantA = await tenantBySlug(A.slug);
  assert.equal(tenantA.provisioning_state, 'active');
  assert.equal(tenantA.project_ref, projectA.ref);
  assert.equal(tenantA.project_url, projectUrl(projectA.ref));
  assert.equal(tenantA.project_status, 'CONNECTED');
  assert.equal(tenantA.publishable_key, projectA.keys.publishable);
  assert.ok(tenantA.secret_key_ciphertext.startsWith('v1:'), 'secret key stored encrypted');
  assert.ok(!tenantA.secret_key_ciphertext.includes(projectA.keys.secret), 'ciphertext does not contain the key');
  assert.equal(tenantA.schema_version, LATEST);
  assert.ok(tenantA.activated_at, 'activation time saved');
  assert.ok(tenantA.usage_checked_at, 'storage use read straight away');
  assert.ok(Number(tenantA.usage_database_bytes) > 0, 'database size read');
  assert.equal(Number(tenantA.usage_file_count), 0);
  const [profile] = await mockSql(`select slug, full_name, email from public.profiles`, [], projectA.ref);
  assert.deepEqual(profile, { slug: A.slug, full_name: A.name, email: A.email });
  assert.equal((await mockSql(`select count(*)::int as n from public.profiles`))[0].n, 0, 'nothing in the central project');
  const html = await (await owner.request.get(`${APP}/owner/t/${tenantA.id}`)).text();
  assert.ok(!html.includes(projectA.keys.secret), 'the owner page never shows the secret key');
  await pageA.waitForURL('**/dashboard', { timeout: 40000 });
  await owner.reload();
  await owner.getByRole('button', { name: 'Check now' }).waitFor();
  await shot(owner, 'c04-owner-member-connected');
});

await step('A uses the card from their own database: details, photo, and a visitor’s lead with brochure', async () => {
  await pageA.goto(`${APP}/dashboard`);
  await pageA.getByLabel('Industry').first().fill('NFC hardware & events');
  await pageA.getByLabel('City / location').fill('Ahmedabad, Gujarat');
  await pageA.getByRole('button', { name: 'Save card' }).click();
  await pageA.getByText('Card saved.').waitFor();
  await pageA.locator('input[type=file][accept*="image"]').first().setInputFiles({ name: 'ananya.png', mimeType: 'image/png', buffer: AVATAR });
  await pageA.getByText('Photo updated.').waitFor({ timeout: 20000 });
  const [profile] = await mockSql(`select industry, location, avatar_url from public.profiles`, [], projectA.ref);
  assert.equal(profile.location, 'Ahmedabad, Gujarat');
  assert.match(profile.avatar_url, new RegExp(`/t/${projectA.ref}/storage/v1/object/public/public-media/`));
  assert.equal((await fetch(profile.avatar_url)).status, 200);

  const visitor = await newPage('visitor', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: PHONE_UA });
  await visitor.goto(`${APP}/c/${A.slug}`);
  await visitor.getByRole('heading', { name: A.name }).first().waitFor();
  await visitor.getByRole('button', { name: /Connect Back/ }).click();
  await visitor.getByPlaceholder('Aarav Sharma').fill('Kabir Mehta');
  await visitor.getByPlaceholder('+91 98765 43210').fill('+91 99887 76655');
  await visitor.getByPlaceholder('Acme Packaging Pvt Ltd').fill('Mehta Packaging');
  await visitor.getByPlaceholder('you@company.com').fill('kabir@mehta.example');
  await visitor.locator('input[type=file][accept*=".pdf"]').setInputFiles({ name: 'Mehta brochure.pdf', mimeType: 'application/pdf', buffer: BROCHURE });
  await visitor.getByRole('button', { name: /Submit Connection/ }).click();
  await visitor.getByText('Catalog & Contact Shared!').waitFor({ timeout: 20000 });
  const leads = await mockSql(`select customer_name, catalog_storage_path from public.connections`, [], projectA.ref);
  assert.equal(leads.length, 1);
  assert.equal(leads[0].customer_name, 'Kabir Mehta');
  const state = await mockState();
  assert.ok(state.projects.find((p) => p.ref === projectA.ref).objects.includes(`received-catalogs/${leads[0].catalog_storage_path}`), 'brochure stored in A’s own storage');
  assert.equal((await mockSql(`select count(*)::int as n from public.connections`))[0].n, 0, 'no lead in the central project');
  await visitor.context().close();
});

await step('the owner searches inside the member’s own database; the search is logged', async () => {
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner.getByPlaceholder(/Lead, phone, wallet UID/).fill('Kabir');
  await owner.getByRole('button', { name: 'Search this workspace' }).click();
  await owner.getByText('Mehta Packaging').first().waitFor({ timeout: 15000 });
  await owner.getByText('1 lead · 0 products · 0 wallets · 0 saved contacts').waitFor();
});

await step('storage use: the owner checks again and sees files counted against the free limits', async () => {
  // Stand-in for Supabase's storage table, which the local mock keeps in memory.
  await mockExec(
    `create table if not exists storage.objects (bucket_id text, name text, metadata jsonb);
     insert into storage.objects values ('public-media', 'avatar/a.png', '{"size": 2048}'), ('received-catalogs', 'leads/x/b.pdf', '{"size": 1048576}'), ('other-bucket', 'x', '{"size": 99999999}');`,
    projectA.ref
  );
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner.getByRole('button', { name: 'Check now' }).click();
  await owner.getByText('Checked. Storage use and version are up to date.').waitFor({ timeout: 15000 });
  const row = await tenantBySlug(A.slug);
  assert.equal(Number(row.usage_file_bytes), 2048 + 1048576, 'only Velox buckets are counted');
  assert.equal(Number(row.usage_file_count), 2);
  const files = owner.getByRole('meter', { name: 'Files' });
  await owner.waitForFunction(() => document.querySelector('[role=meter][aria-label=Files]')?.getAttribute('aria-valuetext') === '1.0 MB of 1.0 GB', null, { timeout: 15000 });
  assert.equal(await files.getAttribute('aria-valuetext'), '1.0 MB of 1.0 GB');
  const database = owner.getByRole('meter', { name: 'Database' });
  assert.match(await database.getAttribute('aria-valuetext'), / of 500 MB$/);
  await owner.getByText('2 files').waitFor();
  await owner.goto(`${APP}/owner`);
  await owner.locator('tr', { hasText: A.name }).getByText(/Their own account · .* data · 1\.0 MB files/).waitFor();
  assert.equal(await tileValue(owner, 'Need a database'), '0');
  assert.equal(await tileValue(owner, 'Active'), '1');
});

await step('card details: the owner records the card model, date and a note, and finds the member by model', async () => {
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner.getByLabel('Card model').fill('NTAG216 PVC card');
  await owner.getByLabel('Card given on').fill('2026-12-20');
  await owner.getByLabel('Private note').fill('Order 1042, delivered at the Ahmedabad meetup.');
  await owner.getByRole('button', { name: 'Save card details' }).click();
  await owner.getByText('Card details saved.').waitFor({ timeout: 15000 });
  const [row] = await mockSql(`select card_model, card_given_on::text as card_given_on, owner_note from public.tenants where slug = $1`, [A.slug]);
  assert.equal(row.card_model, 'NTAG216 PVC card');
  assert.equal(row.card_given_on, '2026-12-20');
  assert.equal(row.owner_note, 'Order 1042, delivered at the Ahmedabad meetup.');
  await owner.goto(`${APP}/owner?q=ntag216`);
  await owner.locator('table').getByRole('link', { name: A.name }).waitFor();
  assert.equal(await owner.locator('table tbody tr').count(), 1, 'only the member with that card model');
  await owner.locator('tr', { hasText: A.name }).getByText('NTAG216 PVC card · given 20 Dec 2026').waitFor();
  await shot(owner, 'c05-owner-list-active');
  // Members cannot see the owner's record of their card.
  const exported = await (await pageA.request.get(`${APP}/dashboard/export`)).text();
  assert.ok(!exported.includes('Order 1042'), 'the private note is not in the member’s data export');
  const dashboard = await (await pageA.request.get(`${APP}/dashboard`)).text();
  assert.ok(!dashboard.includes('Order 1042'), 'the private note is not on the member’s dashboard');
});

await step('updates: a database behind the latest setup file shows the update SQL; Velox cannot install it without access', async () => {
  // As if the member's database was set up before the latest file existed.
  await mockExec(`delete from public.velox_schema_versions where name = '${LATEST}'`, projectA.ref);
  await mockSql(`update public.tenants set schema_version = $1 where id = $2`, [PREVIOUS, tenantA.id]);
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner.getByText(`This database is missing one update (${LATEST})`, { exact: false }).waitFor();
  const res = await owner.request.get(`${APP}/owner/customer-db/update-sql?member=${tenantA.id}`);
  assert.equal(res.status(), 200);
  assert.equal(res.headers()['content-disposition'], `attachment; filename="velox-update-${A.slug}.sql"`);
  const updateSql = await res.text();
  assert.ok(updateSql.includes(`-- ===== ${LATEST} =====`));
  assert.ok(!updateSql.includes(`-- ===== ${MIGRATIONS[0]} =====`), 'only the missing file');
  await owner.getByRole('button', { name: 'Install updates' }).click();
  await owner.getByText(/Velox cannot install updates in this database by itself/).waitFor({ timeout: 15000 });
  await mockExec(updateSql, projectA.ref);
  await owner.getByRole('button', { name: 'Check now' }).click();
  await owner.getByText('Checked. Storage use and version are up to date.').waitFor({ timeout: 15000 });
  await owner.waitForFunction(() => !document.body.innerText.includes('This database is missing'), null, { timeout: 15000 });
  assert.equal((await tenantBySlug(A.slug)).schema_version, LATEST);
});

await step('new keys: after the member replaces the secret key the card pauses safely, and Change keys brings it back', async () => {
  const rotated = await (await fetch(`${MOCK}/__mock/projects/${projectA.ref}/keys`, { method: 'POST', body: JSON.stringify({ revoke: true }) })).json();
  const broken = await (await fetch(`${APP}/c/${A.slug}`)).text();
  assert.ok(broken.includes('Card temporarily unavailable'), 'visitors see a calm message, not an error page');
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner.getByRole('button', { name: 'Check now' }).click();
  await owner.getByText('The saved key no longer works. Paste the project’s current keys under Change keys.').first().waitFor({ timeout: 15000 });
  await owner.getByRole('button', { name: 'Change keys' }).click();
  const other = await makeProject('customer', 'not-ananya');
  await mockExec(setupSql, other.ref);
  await connectForm(owner, { url: projectUrl(other.ref), publishable: other.keys.publishable, secret: other.keys.secret, button: 'Save new keys' });
  await owner.getByText(/already runs on project/).waitFor({ timeout: 15000 });
  await connectForm(owner, { url: projectUrl(projectA.ref), publishable: projectA.keys.publishable, secret: rotated.secret, button: 'Save new keys' });
  await owner.getByText('New keys saved.').waitFor({ timeout: 15000 });
  const row = await tenantBySlug(A.slug);
  assert.equal(row.database_check_error, null);
  assert.equal(row.provisioning_state, 'active');
  const fixed = await (await fetch(`${APP}/c/${A.slug}`)).text();
  assert.ok(fixed.includes(A.name) && !fixed.includes('Card temporarily unavailable'), 'card works again');
});

await step('a waiting member can be moved to the shared database instead, and goes live at once', async () => {
  const pageB = await newPage('B');
  await signUpAndOnboard(pageB, B, { phone: '+91 91234 56789' });
  await pageB.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  tenantB = await tenantBySlug(B.slug);
  assert.equal(tenantB.provisioning_state, 'waiting_for_owner');
  await owner.goto(`${APP}/owner/t/${tenantB.id}`);
  await owner.getByRole('button', { name: 'Use the shared Velox database instead' }).click();
  await owner.getByRole('heading', { name: 'Member data' }).waitFor({ timeout: 20000 });
  tenantB = await tenantBySlug(B.slug);
  assert.equal(tenantB.provisioning_state, 'active');
  assert.equal(tenantB.database_mode, 'shared');
  assert.equal(tenantB.database_owner, 'velox');
  assert.equal(tenantB.schema_version, 'shared');
  const [profile] = await mockSql(`select slug from public.profiles where tenant_id = $1`, [tenantB.id]);
  assert.equal(profile.slug, B.slug, 'card profile created in the central project');
  await pageB.waitForURL('**/dashboard', { timeout: 40000 });
  assert.equal(await owner.getByRole('button', { name: 'Use the shared Velox database instead' }).count(), 0);
  await owner.getByRole('button', { name: 'Check now' }).click();
  await owner.getByText('Storage use checked.').waitFor({ timeout: 15000 });
  await pageB.context().close();
});

await step('with the owner invited to the member’s organization, Velox installs the tables and later updates by itself', async () => {
  // The owner's Supabase access token, saved on the setup page, can open this member's project.
  const setup = await newPage('setup', { storageState: await owner.context().storageState() });
  await setup.goto(`${APP}/setup`);
  await setup.getByLabel('Supabase access token').fill(MGMT_TOKEN);
  await setup.getByRole('button', { name: 'Connect Supabase' }).click();
  await setup.getByRole('heading', { name: 'Supabase is connected' }).waitFor({ timeout: 20000 });
  await setup.context().close();

  const pageC = await newPage('C');
  await signUpAndOnboard(pageC, C, { phone: '+91 95555 00000' });
  await pageC.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  tenantC = await tenantBySlug(C.slug);
  assert.equal(tenantC.provisioning_state, 'waiting_for_owner', 'a saved token does not create projects in customer mode');
  assert.equal((await mockState()).projects.filter((p) => p.kind === 'tenant').length, 0);
  projectC = await makeProject('tenant', 'meera-velox');
  // A secret key from another project: refused before Velox changes anything in this one.
  await owner.goto(`${APP}/owner/t/${tenantC.id}`);
  await connectForm(owner, { url: projectUrl(projectC.ref), publishable: projectC.keys.publishable, secret: projectA.keys.secret });
  await owner.getByText('The secret key does not belong to this project. Copy it again from the project’s API keys page.').waitFor({ timeout: 20000 });
  let project = (await mockState()).projects.find((p) => p.ref === projectC.ref);
  assert.equal(project.migrations.length, 0, 'nothing installed in a project whose keys did not match');
  assert.equal((await tenantBySlug(C.slug)).project_ref, null, 'nothing saved');
  await owner.goto(`${APP}/owner/t/${tenantC.id}`);
  await connectForm(owner, { url: `https://supabase.com/dashboard/project/${projectC.ref}`, publishable: projectC.keys.publishable, secret: projectC.keys.secret });
  await owner.getByText('Velox installed the tables itself. Connected. The member’s card is switched on.').waitFor({ timeout: 30000 });
  project = (await mockState()).projects.find((p) => p.ref === projectC.ref);
  assert.deepEqual(project.migrations.map((m) => m.name), MIGRATIONS, 'every setup file applied through the Management API');
  tenantC = await tenantBySlug(C.slug);
  assert.equal(tenantC.provisioning_state, 'active');
  assert.equal(tenantC.schema_version, LATEST);
  await pageC.waitForURL('**/dashboard', { timeout: 40000 });

  // A later update: the latest file is missing again, and Install updates applies it.
  await fetch(`${MOCK}/__mock/projects/${projectC.ref}/forget-migration`, { method: 'POST', body: JSON.stringify({ name: LATEST }) });
  await mockExec(`delete from public.velox_schema_versions where name = '${LATEST}'`, projectC.ref);
  await mockSql(`update public.tenants set schema_version = $1 where id = $2`, [PREVIOUS, tenantC.id]);
  await owner.goto(`${APP}/owner/t/${tenantC.id}`);
  await owner.getByRole('button', { name: 'Install updates' }).click();
  await owner.getByText(`Updates installed (${LATEST}).`).waitFor({ timeout: 20000 });
  project = (await mockState()).projects.find((p) => p.ref === projectC.ref);
  assert.equal(project.migrations.filter((m) => m.name === LATEST).length, 1);
  const [version] = await mockSql(`select count(*)::int as n from public.velox_schema_versions where name = $1`, [LATEST], projectC.ref);
  assert.equal(version.n, 1);
  await pageC.context().close();
});

async function holdRequests(pattern, ms) {
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern, ms }) });
  return async () => {
    for (let i = 0; i < 100; i += 1) {
      const [held] = await (await fetch(`${MOCK}/__mock/delays`)).json();
      if (held?.arrived > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('the held request never arrived');
  };
}

await step('a connect that overlaps another owner action saves nothing: no keys on a moved member, no undoing a suspension', async () => {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  // E waits for a database. The owner connects it while, in another tab, E is moved to the shared database.
  const pageE = await newPage('E');
  await signUpAndOnboard(pageE, E, { phone: '+91 93333 22222' });
  await pageE.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  const tenantE = await tenantBySlug(E.slug);
  const projectE = await makeProject('customer', 'esha-velox');
  await mockExec(setupSql, projectE.ref);
  await owner.goto(`${APP}/owner/t/${tenantE.id}`);
  const arrivedE = await holdRequests(`^/t/${projectE.ref}/auth/v1/settings$`, 5000);
  await connectForm(owner, { url: projectUrl(projectE.ref), publishable: projectE.keys.publishable, secret: projectE.keys.secret });
  await arrivedE();
  await owner2.goto(`${APP}/owner/t/${tenantE.id}`);
  await owner2.getByRole('button', { name: 'Use the shared Velox database instead' }).click();
  await owner2.getByRole('heading', { name: 'Member data' }).waitFor({ timeout: 20000 });
  await owner.getByText(/Nothing was saved: this member was changed in the meantime/).waitFor({ timeout: 20000 });
  const rowE = await tenantBySlug(E.slug);
  assert.equal(rowE.database_mode, 'shared');
  assert.equal(rowE.database_owner, 'velox');
  assert.equal(rowE.provisioning_state, 'active');
  assert.equal(rowE.project_ref, null, 'no project on a member who was moved');
  assert.equal(rowE.secret_key_ciphertext, null, 'no key on a member who was moved');
  assert.equal((await mockSql(`select count(*)::int as n from public.profiles`, [], projectE.ref))[0].n, 0, 'no card published in the project');
  await pageE.context().close();

  // C is live. The owner saves C's keys again while, in another tab, C's card is suspended.
  const before = await tenantBySlug(C.slug);
  assert.equal(before.provisioning_state, 'active');
  await owner.goto(`${APP}/owner/t/${before.id}`);
  await owner.getByRole('button', { name: 'Change keys' }).click();
  const arrivedC = await holdRequests(`^/t/${projectC.ref}/auth/v1/settings$`, 5000);
  await connectForm(owner, { url: projectUrl(projectC.ref), publishable: projectC.keys.publishable, secret: projectC.keys.secret, button: 'Save new keys' });
  await arrivedC();
  await owner2.goto(`${APP}/owner/t/${before.id}`);
  await owner2.getByRole('button', { name: 'Suspend card' }).click();
  await owner2.getByText('Card suspended. Their card page now says it is paused.').waitFor({ timeout: 20000 });
  await owner.getByText(/Nothing was saved: this member was changed in the meantime/).waitFor({ timeout: 20000 });
  const after = await tenantBySlug(C.slug);
  assert.equal(after.provisioning_state, 'suspended', 'the suspension stands');
  assert.equal(after.secret_key_ciphertext, before.secret_key_ciphertext, 'keys unchanged');
  await owner2.getByRole('button', { name: 'Reactivate card' }).click();
  await owner2.getByText('Card reactivated. The card page works again.').waitFor({ timeout: 20000 });
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
});

async function heldArrived(index) {
  for (let i = 0; i < 150; i += 1) {
    const held = (await (await fetch(`${MOCK}/__mock/delays`)).json())[index];
    if (held?.arrived > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`held request ${index} never arrived`);
}

await step('two key changes that overlap: the slower one saves nothing and the newer keys stay', async () => {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  const before = await tenantBySlug(C.slug);
  assert.equal(before.provisioning_state, 'active');
  // The member makes two new secret keys. The owner pastes the first in one tab; while it is being
  // checked, the second is saved from another tab.
  const first = await (await fetch(`${MOCK}/__mock/projects/${projectC.ref}/keys`, { method: 'POST', body: '{}' })).json();
  const second = await (await fetch(`${MOCK}/__mock/projects/${projectC.ref}/keys`, { method: 'POST', body: '{}' })).json();
  await owner.goto(`${APP}/owner/t/${before.id}`);
  await owner.getByRole('button', { name: 'Change keys' }).click();
  const arrived = await holdRequests(`^/t/${projectC.ref}/auth/v1/settings$`, 9000);
  await connectForm(owner, { url: projectUrl(projectC.ref), publishable: projectC.keys.publishable, secret: first.secret, button: 'Save new keys' });
  await arrived();
  await owner2.goto(`${APP}/owner/t/${before.id}`);
  await owner2.getByRole('button', { name: 'Change keys' }).click();
  await connectForm(owner2, { url: projectUrl(projectC.ref), publishable: projectC.keys.publishable, secret: second.secret, button: 'Save new keys' });
  await owner2.getByText('New keys saved.').waitFor({ timeout: 20000 });
  const saved = await tenantBySlug(C.slug);
  assert.notEqual(saved.secret_key_ciphertext, before.secret_key_ciphertext, 'the second tab saved its keys');
  await owner.getByText(/Nothing was saved: this member was changed in the meantime \(for example new keys were saved/).waitFor({ timeout: 20000 });
  const after = await tenantBySlug(C.slug);
  assert.equal(after.secret_key_ciphertext, saved.secret_key_ciphertext, 'the newer keys stay');
  assert.equal(after.provisioning_state, 'active');
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
});

await step('one connection change at a time: a second waits its turn, a lapsed lock cannot switch on the wrong project, and a slow clean-up never reaches a reconnected project', async () => {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  const pageF = await newPage('F');
  await signUpAndOnboard(pageF, F, { phone: '+91 94444 11111' });
  await pageF.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  await pageF.context().close(); // the member's page would finish setup in the background
  const tenantF = await tenantBySlug(F.slug);
  const firstProject = await makeProject('customer', 'farah-first');
  const secondProject = await makeProject('customer', 'farah-second');
  await mockExec(setupSql, firstProject.ref);
  await mockExec(setupSql, secondProject.ref);
  const profiles = async (ref) => (await mockSql(`select count(*)::int as n from public.profiles`, [], ref))[0].n;
  const BUSY = 'This member is busy with another setup step. Try again in a minute.';
  const openChangeKeys = async (page) => {
    await page.goto(`${APP}/owner/t/${tenantF.id}`);
    await page.getByRole('button', { name: 'Change keys' }).click();
  };
  const connectTo = (page, project) =>
    connectForm(page, { url: projectUrl(project.ref), publishable: project.keys.publishable, secret: project.keys.secret });
  // Fills the form now and presses the button later, so the second tab acts while the first is held.
  const fillIn = async (page, project) => {
    await page.getByLabel('Project URL').fill(projectUrl(project.ref));
    await page.getByLabel('Publishable key').fill(project.keys.publishable);
    await page.getByLabel('Secret key').fill(project.keys.secret);
  };
  const press = (page) => page.getByRole('button', { name: 'Connect and switch on' }).click();

  // Publishing the card in the first project is slow (under the 10-second limit for a member's
  // database); publishing it in the second one fails once.
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: `^/t/${firstProject.ref}/rest/v1/profiles$`, method: 'POST', ms: 9000 }) });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: `^/t/${secondProject.ref}/rest/v1/profiles$`, method: 'POST', ms: 0, status: 500 }) });
  await owner2.goto(`${APP}/owner/t/${tenantF.id}`);
  await fillIn(owner2, secondProject);
  await owner.goto(`${APP}/owner/t/${tenantF.id}`);
  await connectTo(owner, firstProject);
  await heldArrived(0);
  // Another tab cannot change the project while the first connection is being set up.
  await press(owner2);
  await owner2.getByText(BUSY).waitFor({ timeout: 8000 });
  let row = await tenantBySlug(F.slug);
  assert.equal(row.project_ref, firstProject.ref, 'the request that had to wait saved nothing');

  // If the first request's lock runs out, the second one can save its project, but the first still
  // cannot switch the card on: the member no longer uses the project it published in.
  await mockSql(`update public.tenants set provisioning_lock_until = null where id = $1`, [tenantF.id]);
  await press(owner2);
  await owner2.getByText('Something went wrong. Please try again.').waitFor({ timeout: 8000 });
  await owner.getByText('Another connection for this member was saved while this one was being set up, and that one is in use. Reload the page.').waitFor({ timeout: 25000 });
  row = await tenantBySlug(F.slug);
  assert.equal(row.provisioning_state, 'seeding', 'not switched on: the card is not in the project it uses');
  assert.equal(row.project_ref, secondProject.ref);
  assert.equal(await profiles(secondProject.ref), 0);
  assert.equal(await profiles(firstProject.ref), 0, 'the copy published in the replaced project is removed');

  // Switching back while the clean-up of the replaced project is slow: the switch back waits its
  // turn, so that clean-up never reaches a project that is live again. (Say an earlier attempt did
  // publish a copy in the second project, so there is something to clean up.)
  await mockSql(`insert into public.profiles (id, slug, full_name) values ($1, $2, $3)`, [tenantF.owner_user_id, F.slug, F.name], secondProject.ref);
  assert.equal(await profiles(secondProject.ref), 1);
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: `^/t/${secondProject.ref}/rest/v1/profiles$`, method: 'DELETE', ms: 8000 }) });
  await openChangeKeys(owner2);
  await fillIn(owner2, secondProject);
  await openChangeKeys(owner);
  await connectTo(owner, firstProject);
  await heldArrived(0);
  await press(owner2);
  await owner2.getByText(BUSY).waitFor({ timeout: 7000 });
  await owner.getByText('Connected. The member’s card is switched on.').waitFor({ timeout: 25000 });
  row = await tenantBySlug(F.slug);
  assert.equal(row.provisioning_state, 'active');
  assert.equal(row.project_ref, firstProject.ref);
  assert.equal(await profiles(firstProject.ref), 1);
  assert.equal(await profiles(secondProject.ref), 0);
  const card = await (await fetch(`${APP}/c/${F.slug}`)).text();
  assert.ok(card.includes(F.name), 'the card opens from the project it was published in');
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
});

await step('a request that outlives its lock leaves the next request’s lock alone, and a removal that runs late never touches the card once its project is back in use', async () => {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  const owner3 = await newPage('owner3', { storageState: await owner.context().storageState() });
  const pageG = await newPage('G');
  await signUpAndOnboard(pageG, G, { phone: '+91 95555 33333' });
  await pageG.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  await pageG.context().close(); // the member's page would finish setup in the background
  const tenantG = await tenantBySlug(G.slug);
  const firstProject = await makeProject('customer', 'gauri-first');
  const secondProject = await makeProject('customer', 'gauri-second');
  await mockExec(setupSql, firstProject.ref);
  await mockExec(setupSql, secondProject.ref);
  const profiles = async (ref) => (await mockSql(`select count(*)::int as n from public.profiles`, [], ref))[0].n;
  // Stands in for a request that stalls past its 60-second lock.
  const lockRunsOut = () =>
    mockSql(`update public.tenants set provisioning_lock_until = now() - interval '1 second' where id = $1`, [tenantG.id]);
  const BUSY = 'This member is busy with another setup step. Try again in a minute.';
  const REPLACED = 'Another connection for this member was saved while this one was being set up, and that one is in use. Reload the page.';
  const fillIn = async (page, project) => {
    await page.getByLabel('Project URL').fill(projectUrl(project.ref));
    await page.getByLabel('Publishable key').fill(project.keys.publishable);
    await page.getByLabel('Secret key').fill(project.keys.secret);
  };
  const press = (page) => page.getByRole('button', { name: 'Connect and switch on' }).click();
  const openChangeKeys = async (page) => {
    await page.goto(`${APP}/owner/t/${tenantG.id}`);
    await page.getByRole('button', { name: 'Change keys' }).click();
  };

  const memberId = tenantG.owner_user_id;
  // A copy an earlier attempt published in the first project.
  await mockSql(`insert into public.profiles (id, slug, full_name) values ($1, $2, $3)`, [memberId, G.slug, G.name], firstProject.ref);

  // Request 1 publishes the card in the first project slowly. Request 2's removal of that copy gets no
  // answer within the 10-second limit for a member's database (the project runs it 30 seconds later),
  // and publishing the card in the second project fails once.
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: `^/t/${firstProject.ref}/rest/v1/profiles$`, method: 'POST', ms: 4000 }) });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: `^/t/${firstProject.ref}/rest/v1/profiles$`, method: 'DELETE', ms: 30000 }) });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: `^/t/${secondProject.ref}/rest/v1/profiles$`, method: 'POST', ms: 0, status: 500 }) });
  await owner2.goto(`${APP}/owner/t/${tenantG.id}`);
  await fillIn(owner2, secondProject);
  await owner3.goto(`${APP}/owner/t/${tenantG.id}`);
  await fillIn(owner3, firstProject);
  await owner.goto(`${APP}/owner/t/${tenantG.id}`);
  await fillIn(owner, firstProject);
  await press(owner);
  await heldArrived(0);
  // Request 1 outlives its lock. Request 2 takes over: it saves the second project and starts
  // removing the copy published in the first.
  await lockRunsOut();
  await press(owner2);
  await heldArrived(1);
  // Request 1 finishes late. It must not free request 2's lock, so a third request still waits.
  await owner.getByText(REPLACED).waitFor({ timeout: 15000 });
  let row = await tenantBySlug(G.slug);
  assert.ok(row.provisioning_lock_until && new Date(row.provisioning_lock_until) > new Date(), 'request 2 still holds its lock');
  await press(owner3);
  await owner3.getByText(BUSY).waitFor({ timeout: 8000 });
  row = await tenantBySlug(G.slug);
  assert.equal(row.project_ref, secondProject.ref, 'the request that had to wait saved nothing');

  // Request 2 stops waiting for its removal, then fails to publish, and frees its lock.
  await owner2.getByText('Something went wrong. Please try again.').waitFor({ timeout: 20000 });
  const removal = async () => (await (await fetch(`${MOCK}/__mock/delays`)).json())[1];
  assert.equal((await removal()).done, 0, 'the removal had not run when request 2 stopped waiting');
  row = await tenantBySlug(G.slug);
  assert.equal(row.provisioning_lock_until, null, 'request 2 freed its lock');

  // The first project is connected again while that removal is still on its way, and the card gets
  // used: a product, a visitor's lead and a saved contact (rows that go when the profile goes).
  await openChangeKeys(owner3);
  await fillIn(owner3, firstProject);
  await press(owner3);
  await owner3.getByText('Connected. The member’s card is switched on.').waitFor({ timeout: 15000 });
  await mockSql(`insert into public.products (vendor_id, name, price) values ($1, 'Gauri tea sampler', 250)`, [memberId], firstProject.ref);
  await mockSql(`insert into public.connections (vendor_id, customer_name, customer_phone) values ($1, 'Late visitor', '+91 90000 12345')`, [memberId], firstProject.ref);
  await mockSql(`insert into public.saved_contacts (owner_id, full_name) values ($1, 'Kept contact')`, [memberId], firstProject.ref);
  assert.equal((await removal()).done, 0, 'the removal is still on its way');

  // The removal finally runs in the first project. It names the copy it read, and connecting the
  // project again touched that profile, so it removes nothing.
  for (let i = 0; i < 400 && (await removal()).done === 0; i += 1) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal((await removal()).done, 1, 'the late removal ran');
  const kept = await mockSql(
    `select p.full_name,
            (select count(*)::int from public.products where vendor_id = p.id) as products,
            (select count(*)::int from public.connections where vendor_id = p.id) as leads,
            (select count(*)::int from public.saved_contacts where owner_id = p.id) as contacts
       from public.profiles p where p.id = $1`,
    [memberId],
    firstProject.ref
  );
  assert.deepEqual(kept, [{ full_name: G.name, products: 1, leads: 1, contacts: 1 }], 'the card and everything under it stay');
  row = await tenantBySlug(G.slug);
  assert.equal(row.provisioning_state, 'active');
  assert.equal(row.project_ref, firstProject.ref);
  assert.equal(row.provisioning_lock_until, null, 'no lock left behind');
  assert.equal(await profiles(secondProject.ref), 0, 'nothing is published in the project that failed');
  const card = await (await fetch(`${APP}/c/${G.slug}`)).text();
  assert.ok(card.includes(G.name), 'the card opens');
  assert.ok(card.includes('Gauri tea sampler'), 'with its product');
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
  await owner3.context().close();
});

await step('a sign-up that stops right after the member is saved still waits for the owner', async () => {
  // The first change to a member's record after sign-up fails, as if the request had stopped there.
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: '^/cp/rest/v1/tenants$', method: 'PATCH', ms: 0, status: 500 }) });
  const pageH = await newPage('H');
  await signUpAndOnboard(pageH, H, { phone: '+91 96666 44444' });
  await pageH.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  await pageH.context().close();
  const [fault] = await (await fetch(`${MOCK}/__mock/delays`)).json();
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  assert.equal(fault.arrived, 0, 'nothing had to change after the member was saved');
  const row = await tenantBySlug(H.slug);
  assert.equal(row.provisioning_state, 'waiting_for_owner');
  assert.equal(row.database_owner, 'customer');
  await owner.goto(`${APP}/owner/t/${row.id}`);
  await owner.getByRole('button', { name: 'Connect and switch on' }).waitFor({ timeout: 15000 });
});

await step('after the member restores an old backup, Check now offers every setup file again', async () => {
  // Their project goes back to before the usage report existed.
  await mockExec('drop function if exists public.velox_usage()', projectA.ref);
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  assert.equal(await owner.getByRole('link', { name: 'Download update SQL' }).count(), 0, 'up to date before the check');
  await owner.getByRole('button', { name: 'Check now' }).click();
  await owner.getByText('The usage report is missing. Run the update SQL in the member’s SQL Editor, then check again.').first().waitFor({ timeout: 15000 });
  let row = await tenantBySlug(A.slug);
  assert.equal(row.schema_version, null, 'the recorded version is forgotten');
  await owner.getByText(`This database is missing ${MIGRATIONS.length} updates`).waitFor({ timeout: 15000 });
  const download = await owner.request.get(`${APP}/owner/customer-db/update-sql?member=${tenantA.id}`);
  assert.equal(download.status(), 200);
  const sql = await download.text();
  for (const name of MIGRATIONS) assert.ok(sql.includes(`===== ${name} =====`), `the SQL includes ${name}`);
  await mockExec(sql, projectA.ref);
  await owner.getByRole('button', { name: 'Check now' }).click();
  await owner.getByText('Checked. Storage use and version are up to date.').waitFor({ timeout: 15000 });
  row = await tenantBySlug(A.slug);
  assert.equal(row.schema_version, LATEST);
  assert.equal(row.database_check_error, null);
  await owner.reload();
  assert.equal(await owner.getByRole('link', { name: 'Download update SQL' }).count(), 0);
  const malformed = await owner.request.get(`${APP}/owner/customer-db/update-sql?member=${'-'.repeat(36)}`);
  assert.equal(malformed.status(), 404, 'a malformed member id is not found');
  const card = await (await fetch(`${APP}/c/${A.slug}`)).text();
  assert.ok(card.includes(A.name), 'running the setup files again keeps the card working');
});

await step('an older storage check never overwrites a newer one', async () => {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  // The member's project loses its usage report again. A first check reads that, but saving its result
  // is slow; meanwhile the update SQL is run and a second check saves the good result.
  await mockExec('drop function if exists public.velox_usage()', projectA.ref);
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner2.goto(`${APP}/owner/t/${tenantA.id}`);
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: '^/cp/rest/v1/tenants$', method: 'PATCH', ms: 6000 }) });
  await owner.getByRole('button', { name: 'Check now' }).click();
  await heldArrived(0);
  await mockExec(setupSql, projectA.ref);
  await owner2.getByRole('button', { name: 'Check now' }).click();
  await owner2.getByText('Checked. Storage use and version are up to date.').waitFor({ timeout: 15000 });
  // The first check finishes last. Its result is older, so it is not saved, and its page shows the newer one.
  await owner.getByText('Checked. Storage use and version are up to date.').waitFor({ timeout: 15000 });
  const row = await tenantBySlug(A.slug);
  assert.equal(row.schema_version, LATEST, 'the newer check’s version stays');
  assert.equal(row.database_check_error, null, 'no outdated error');
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
});

await step('every owner action on these members is in the support access log', async () => {
  const log = await mockSql(`select action, tenant_id from public.support_access_log order by id`);
  const actions = log.map((row) => row.action);
  for (const action of ['database_connect', 'usage_check', 'card_details', 'schema_update', 'database_shared', 'tenant_search']) {
    assert.ok(actions.includes(action), `logged: ${action}`);
  }
  assert.equal(log.filter((row) => row.action === 'database_connect' && row.tenant_id === tenantA.id).length, 8, 'every connect attempt is logged before it runs');
  assert.ok(log.some((row) => row.action === 'database_shared' && row.tenant_id === tenantB.id), `logged: moving ${B.name} to the shared database`);
  // The console lists the ten latest entries.
  await owner.goto(`${APP}/owner`);
  const logSection = owner.locator('section', { has: owner.getByRole('heading', { name: 'Support access log' }) });
  await logSection.getByText(`Checked ${A.name}’s storage use`).first().waitFor();
  await logSection.getByText(`Connection to ${F.name}’s own database (new or changed keys)`).first().waitFor();
});

await step('the owner’s member page and list fit a phone screen', async () => {
  const phone = await newPage('owner-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await owner.context().storageState() });
  for (const path of [`/owner/t/${tenantA.id}`, '/owner']) {
    await phone.goto(`${APP}${path}`);
    await phone.waitForLoadState('networkidle');
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 1, `${path} scrolls sideways by ${overflow}px on a phone`);
  }
  await phone.goto(`${APP}/owner/t/${tenantA.id}`);
  await shot(phone, 'c06-owner-member-mobile');
  await phone.context().close();
});

const I = { name: 'Ishaan Verma', email: 'ishaan@verma.example', password: 'Ishaan-pass-2026', slug: 'ishaan', business: 'Verma Ceramics' };
const J = { name: 'Jaya Pillai', email: 'jaya@pillai.example', password: 'Jaya-pass-2026', slug: 'jaya', business: 'Pillai Pottery' };

// A member whose setup stopped in a first project, with a copy of the card left there. The owner switches
// the member to a second project, and that request's clean-up of the first one is held up (`hold`).
// Meanwhile its lock runs out, the owner connects the first project again and the card gets used.
async function cleanUpHeldUp(person, phone, product, hold) {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  const owner3 = await newPage('owner3', { storageState: await owner.context().storageState() });
  const page = await newPage(person.slug);
  await signUpAndOnboard(page, person, { phone });
  await page.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  await page.context().close(); // the member's page would finish setup in the background
  const tenant = await tenantBySlug(person.slug);
  const memberId = tenant.owner_user_id;
  const firstProject = await makeProject('customer', `${person.slug}-first`);
  const secondProject = await makeProject('customer', `${person.slug}-second`);
  await mockExec(setupSql, firstProject.ref);
  await mockExec(setupSql, secondProject.ref);
  const profiles = async (ref) => (await mockSql(`select count(*)::int as n from public.profiles`, [], ref))[0].n;
  const REPLACED = 'Another connection for this member was saved while this one was being set up, and that one is in use. Reload the page.';
  const openForm = async (p, project, { changeKeys }) => {
    await p.goto(`${APP}/owner/t/${tenant.id}`);
    if (changeKeys) await p.getByRole('button', { name: 'Change keys' }).click();
    await p.getByLabel('Project URL').fill(projectUrl(project.ref));
    await p.getByLabel('Publishable key').fill(project.keys.publishable);
    await p.getByLabel('Secret key').fill(project.keys.secret);
  };
  const press = (p) => p.getByRole('button', { name: 'Connect and switch on' }).click();

  // Setup stops in the first project: publishing the card there fails, and a copy was left behind.
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: `^/t/${firstProject.ref}/rest/v1/profiles$`, method: 'POST', ms: 0, status: 500 }) });
  await openForm(owner, firstProject, { changeKeys: false });
  await press(owner);
  await owner.getByText('Something went wrong. Please try again.').waitFor({ timeout: 20000 });
  let row = await tenantBySlug(person.slug);
  assert.equal(row.provisioning_state, 'seeding');
  assert.equal(row.project_ref, firstProject.ref);
  await mockSql(`insert into public.profiles (id, slug, full_name) values ($1, $2, $3)`, [memberId, person.slug, person.name], firstProject.ref);

  // The owner switches the member to the second project; that request's clean-up of the first is held up.
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify(hold(firstProject)) });
  await openForm(owner2, secondProject, { changeKeys: true });
  await openForm(owner3, firstProject, { changeKeys: true });
  await press(owner2);
  await heldArrived(0);
  // Its lock runs out, the owner connects the first project again, and the card gets used: a product,
  // a visitor's lead and a saved contact (rows that go when the profile goes).
  await mockSql(`update public.tenants set provisioning_lock_until = now() - interval '1 second' where id = $1`, [tenant.id]);
  await press(owner3);
  await owner3.getByText('Connected. The member’s card is switched on.').waitFor({ timeout: 15000 });
  await mockSql(`insert into public.products (vendor_id, name, price) values ($1, $2, 300)`, [memberId, product], firstProject.ref);
  await mockSql(`insert into public.connections (vendor_id, customer_name, customer_phone) values ($1, 'Late visitor', '+91 90000 54321')`, [memberId], firstProject.ref);
  await mockSql(`insert into public.saved_contacts (owner_id, full_name) values ($1, 'Kept contact')`, [memberId], firstProject.ref);
  const [held] = await (await fetch(`${MOCK}/__mock/delays`)).json();
  assert.equal(held.after ? held.released : held.done, 0, 'the held-up step of the clean-up has not finished yet');

  // The clean-up goes on. The first project is in use again, so it removes nothing there.
  await owner2.getByText(REPLACED).waitFor({ timeout: 30000 });
  const kept = await mockSql(
    `select p.full_name,
            (select count(*)::int from public.products where vendor_id = p.id) as products,
            (select count(*)::int from public.connections where vendor_id = p.id) as leads,
            (select count(*)::int from public.saved_contacts where owner_id = p.id) as contacts
       from public.profiles p where p.id = $1`,
    [memberId],
    firstProject.ref
  );
  assert.deepEqual(kept, [{ full_name: person.name, products: 1, leads: 1, contacts: 1 }], 'the card and everything under it stay');
  row = await tenantBySlug(person.slug);
  assert.equal(row.provisioning_state, 'active');
  assert.equal(row.project_ref, firstProject.ref);
  assert.equal(row.provisioning_lock_until, null, 'no lock left behind');
  assert.equal(await profiles(secondProject.ref), 0, 'nothing is left in the project that lost');
  const card = await (await fetch(`${APP}/c/${person.slug}`)).text();
  assert.ok(card.includes(person.name), 'the card opens');
  assert.ok(card.includes(product), 'with its product');
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
  await owner3.context().close();
}

await step('a clean-up whose read of the old copy runs late, after that project is connected again, removes nothing', async () => {
  // The read is held 9 seconds, under the 10-second limit for a member's database.
  await cleanUpHeldUp(I, '+91 97777 55555', 'Verma clay mug', (project) => ({ pattern: `^/t/${project.ref}/rest/v1/profiles$`, method: 'GET', ms: 9000 }));
});

await step('a clean-up whose lock renewal is answered late, after that project is connected again, removes nothing', async () => {
  // The renewal is saved at once; only its answer is slow.
  await cleanUpHeldUp(J, '+91 98888 66666', 'Pillai terracotta lamp', () => ({
    pattern: '^/cp/rest/v1/tenants$',
    method: 'PATCH',
    query: 'provisioning_lock_until=eq\\.',
    ms: 15000,
    after: true,
  }));
});

await step('a newer storage check that is saved second still shows and keeps its result', async () => {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  await mockExec('drop function if exists public.velox_usage()', projectA.ref);
  await owner.goto(`${APP}/owner/t/${tenantA.id}`);
  await owner2.goto(`${APP}/owner/t/${tenantA.id}`);
  // The first check finds no usage report; saving its result is slow.
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: '^/cp/rest/v1/tenants$', method: 'PATCH', ms: 6000 }) });
  await owner.getByRole('button', { name: 'Check now' }).click();
  await heldArrived(0);
  // The member runs the update SQL. A second check finds everything in place; saving its result is slower still.
  await mockExec(setupSql, projectA.ref);
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: '^/cp/rest/v1/tenants$', method: 'PATCH', ms: 12000 }) });
  await owner2.getByRole('button', { name: 'Check now' }).click();
  await heldArrived(1);
  // The first check is saved first and shows what it found.
  await owner.getByText('The usage report is missing. Run the update SQL in the member’s SQL Editor, then check again.').first().waitFor({ timeout: 15000 });
  // The second check cannot be saved over it unseen: it measures again from what is saved now.
  await owner2.getByText('Checked. Storage use and version are up to date.').waitFor({ timeout: 25000 });
  const row = await tenantBySlug(A.slug);
  assert.equal(row.schema_version, LATEST, 'the newer check’s version is kept');
  assert.equal(row.database_check_error, null, 'no outdated error');
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
});

await step('a storage check that overlaps Install updates never puts back the older version', async () => {
  const owner2 = await newPage('owner2', { storageState: await owner.context().storageState() });
  // Another later update: the latest file is missing again in the member's project.
  await fetch(`${MOCK}/__mock/projects/${projectC.ref}/forget-migration`, { method: 'POST', body: JSON.stringify({ name: LATEST }) });
  await mockExec(`delete from public.velox_schema_versions where name = '${LATEST}'`, projectC.ref);
  await mockSql(`update public.tenants set schema_version = $1 where id = $2`, [PREVIOUS, tenantC.id]);
  await owner.goto(`${APP}/owner/t/${tenantC.id}`);
  await owner2.goto(`${APP}/owner/t/${tenantC.id}`);
  // Check now reads the older version, and saving its result is slow; Install updates finishes first.
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ pattern: '^/cp/rest/v1/tenants$', method: 'PATCH', ms: 8000 }) });
  await owner.getByRole('button', { name: 'Check now' }).click();
  await heldArrived(0);
  await owner2.getByRole('button', { name: 'Install updates' }).click();
  await owner2.getByText(`Updates installed (${LATEST}).`).waitFor({ timeout: 20000 });
  assert.equal((await tenantBySlug(C.slug)).schema_version, LATEST);
  const [held] = await (await fetch(`${MOCK}/__mock/delays`)).json();
  assert.equal(held.done, 0, 'the check’s result was not saved yet');
  // The check sees that a newer version was saved meanwhile, and measures again.
  await owner.getByText('Checked. Storage use and version are up to date.').waitFor({ timeout: 20000 });
  const row = await tenantBySlug(C.slug);
  assert.equal(row.schema_version, LATEST, 'the installed version stays');
  assert.equal(row.database_check_error, null);
  const project = (await mockState()).projects.find((p) => p.ref === projectC.ref);
  assert.equal(project.migrations.filter((m) => m.name === LATEST).length, 1);
  await fetch(`${MOCK}/__mock/delays`, { method: 'DELETE' });
  await owner2.context().close();
});

const K = { name: 'Kavya Reddy', email: 'kavya@reddy.example', password: 'Kavya-pass-2026', slug: 'kavya', business: 'Reddy Studio' };

await step('the owner’s own card skips the member database and goes live at once; a member who signs up next still waits', async () => {
  const projectsBefore = (await mockState()).projects.length;
  await owner.goto(`${APP}/onboarding`);
  const fullName = owner.getByLabel('Your full name');
  if (!(await fullName.inputValue())) await fullName.fill(O.name);
  await owner.getByLabel('Business name').fill('Velox Connect');
  await owner.getByLabel('Role').fill('Founder');
  await owner.getByLabel('Phone / WhatsApp').fill('+91 90000 12345');
  await owner.getByLabel('Card address').fill('velox-owner');
  await owner.waitForTimeout(900);
  await owner.getByRole('button', { name: 'Create my private workspace' }).click();
  await owner.waitForURL('**/dashboard', { timeout: 30000 });
  const mine = await tenantBySlug('velox-owner');
  assert.equal(mine.provisioning_state, 'active');
  assert.equal(mine.database_mode, 'shared');
  assert.equal(mine.database_owner, 'velox');
  assert.equal(mine.project_ref, null);
  assert.equal(mine.secret_key_ciphertext, null);
  assert.equal((await mockState()).projects.length, projectsBefore, 'no project is made for the owner');
  const card = await fetch(`${APP}/c/velox-owner`);
  assert.equal(card.status, 200);
  const html = await card.text();
  assert.ok(html.includes(O.name) && html.includes('Velox Connect'), 'the owner’s card page shows their name and business');
  assert.ok(!html.includes('This card is almost ready'));
  // The owner still reaches the console, and their card is not counted as waiting.
  await owner.goto(`${APP}/owner`);
  await owner.getByRole('heading', { name: 'Members & their workspaces' }).waitFor();
  await owner.locator('tr', { hasText: O.name }).waitFor();
  assert.equal(await owner.locator('tr', { hasText: O.name }).getByText('Needs their database').count(), 0);
  // A member who signs up after this still waits for their own database.
  const pageK = await newPage('K');
  await signUpAndOnboard(pageK, K, { phone: '+91 98111 22334' });
  await pageK.getByText('The Velox team sets up your own private database').waitFor({ timeout: 20000 });
  const k = await tenantBySlug(K.slug);
  assert.equal(k.provisioning_state, 'waiting_for_owner');
  assert.equal(k.database_owner, 'customer');
  assert.equal((await mockState()).projects.length, projectsBefore, 'no project is made for the member either');
  await pageK.context().close();
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) console.log(problems.map((p) => ` - ${p}`).join('\n'));
if (browserErrors.length) {
  console.log('\nBrowser errors (these fail the run):');
  for (const error of [...new Set(browserErrors)].slice(0, 30)) console.log(` - ${error}`);
}
process.exitCode = failed || browserErrors.length ? 1 : 0;
