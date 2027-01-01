// What a visitor can do after tapping a card, and whether each thing reaches the owner's dashboard.
// Usage: bash e2e/run.sh card   (builds and starts the app on :3000 and the Supabase stand-in on :54321)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const APP = 'http://localhost:3000';
const MOCK = 'http://localhost:54321';
const SHOTS = new URL('./.run/shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
const OWNER = { name: 'Farida Khan', email: 'farida@velox.example', password: 'Farida-pass-2026' };
const A = { name: 'Ananya Sharma', email: 'ananya@shree.example', password: 'Velox-pass-2026', slug: 'ananya', business: 'Shree Silks' };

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
async function mockSql(query, params = []) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: 'POST', body: JSON.stringify({ query, params, project: 'cp' }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`mock sql failed: ${body.message}`);
  return body;
}
async function failNext(method, pattern, status = 400) {
  const res = await fetch(`${MOCK}/__mock/delays`, { method: 'POST', body: JSON.stringify({ method, pattern, ms: 5, status }) });
  assert.ok(res.ok);
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const pageErrors = [];
async function newPage(who, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'Asia/Kolkata', locale: 'en-IN', ...options });
  context.setDefaultTimeout(12000);
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(`${who} ${new URL(page.url()).pathname}: ${error.message}`));
  page.on('dialog', (dialog) => dialog.accept());
  page.on('response', (res) => {
    if (res.status() >= 500 && !page.expectErrors) pageErrors.push(`${who} HTTP ${res.status()} ${new URL(res.url()).pathname}`);
  });
  return page;
}
const shot = async (page, name, fullPage = false) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage });
};
async function signUp(page, person) {
  await page.goto(`${APP}/signup`);
  await page.getByLabel('Full name').fill(person.name);
  await page.getByLabel('Work email').fill(person.email);
  await page.getByLabel('Password').fill(person.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/onboarding', { timeout: 20000 });
}
/** The newest bell notification on A's dashboard, read the way the bell itself reads it. */
async function bell() {
  const json = await (await member.request.get(`${APP}/api/notifications`)).json();
  assert.ok(json.ok, 'the bell loads');
  return json.notifications;
}
/** The visitor's action rang the bell, the bell leads to the right page, and that page shows it. */
async function reachesDashboard({ rings, tab, shows }) {
  const note = (await bell()).find((item) => rings.test(item.title));
  assert.ok(note, `the bell rings: ${rings}`);
  assert.equal(note.is_read, false);
  assert.equal(note.href, `/dashboard?tab=${tab}`);
  await member.goto(`${APP}${note.href}`);
  await member.getByText(shows).first().waitFor();
}
/** A visitor who has already passed the welcome. */
async function visitCard(name = 'visitor') {
  const page = await newPage(name, PHONE);
  await page.goto(`${APP}/c/${A.slug}`);
  await page.getByRole('button', { name: `View ${A.name}’s card` }).click();
  await page.locator('[data-card-welcome]').waitFor({ state: 'detached' });
  return page;
}

/** The site owner makes a card of their own. */
async function signedInOwnerCard() {
  await owner.goto(`${APP}/onboarding`);
  const fullName = owner.getByLabel('Your full name');
  if (!(await fullName.inputValue())) await fullName.fill(OWNER.name);
  await owner.getByLabel('Business name').fill('Khan Cards');
  await owner.getByLabel('Role / title').fill('Founder');
  await owner.getByLabel('Phone', { exact: true }).fill('+91 98765 00000');
  await owner.getByLabel(/card address/i).fill('farida');
  await owner.waitForTimeout(900);
  await owner.getByRole('button', { name: /Create my founder card|Submit details for approval/ }).click();
  await owner.waitForURL('**/dashboard', { timeout: 20000 });
}

console.log('Velox Connect: a card tap, every button, and the dashboard');
const owner = await newPage('owner');
const member = await newPage('member');
let tenant;

await step('a new member sends their details, and the owner approves them in the console', async () => {
  await signUp(owner, OWNER);
  await mockSql(`insert into public.platform_admins (user_id, note) select id, 'Site owner' from auth.users where email = $1`, [OWNER.email]);
  await signUp(member, A);
  const fullName = member.getByLabel('Your full name');
  if (!(await fullName.inputValue())) await fullName.fill(A.name);
  await member.getByLabel('Business name').fill(A.business);
  await member.getByLabel('Role / title').fill('Founder');
  await member.getByLabel('Phone', { exact: true }).fill('+91 98765 43210');
  await member.getByLabel('Requested card address').fill(A.slug);
  await member.waitForTimeout(900);
  await member.getByRole('button', { name: 'Submit details for approval' }).click();
  await member.getByText('Status: Awaiting founder approval').waitFor({ timeout: 20000 });

  await owner.goto(`${APP}/owner/clients?view=pending`);
  await owner.getByText(A.name).first().waitFor();
  await owner.getByRole('button', { name: /Approve/ }).first().click();
  await owner.getByText(/Approved and live/).waitFor().catch(() => undefined);
  [tenant] = await mockSql(`select * from public.tenants where slug = $1`, [A.slug]);
  assert.equal(tenant.provisioning_state, 'active');
  await mockSql(
    `update public.profiles set avatar_url = $2, upi_id = 'ananya@okaxis', whatsapp_number = '+91 98765 43210', bio = 'Handwoven silk from Kanchipuram.' where tenant_id = $1`,
    [tenant.id, `${APP}/og.png`]
  );
});

await step('a tap opens the welcome: photo on top, a View button, no visit number, and only what the card can do', async () => {
  const page = await newPage('first tap', PHONE);
  await page.goto(`${APP}/c/${A.slug}`);
  const welcome = page.locator('[data-card-welcome]');
  await welcome.waitFor();
  const photo = welcome.getByRole('img', { name: A.name });
  const view = welcome.getByRole('button', { name: `View ${A.name}’s card` });
  assert.equal((await view.innerText()).trim(), 'View');
  await page.waitForTimeout(900);
  const [photoBox, titleBox, viewBox] = [await photo.boundingBox(), await welcome.getByRole('heading').boundingBox(), await view.boundingBox()];
  assert.ok(photoBox.y + photoBox.height <= titleBox.y + 1 && titleBox.y < viewBox.y, 'photo, then name, then View');
  assert.ok(photoBox.width >= 120, 'the photo is large');
  assert.ok(viewBox.y + viewBox.height <= 844, 'View shows without scrolling');
  const text = await welcome.innerText();
  assert.match(text, /Hi, I’m Ananya Sharma/);
  assert.doesNotMatch(text, /visit|Enter|experience/i);
  assert.deepEqual(await welcome.getByRole('listitem').allInnerTexts(), ['Save', 'WhatsApp', 'Call', 'Pay']);
  await shot(page, 'card-welcome');

  await view.click();
  await welcome.waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: A.name, level: 1 }).waitFor();
  await shot(page, 'card-opened', true);
  await page.reload();
  await page.getByRole('heading', { name: A.name, level: 1 }).waitFor();
  await page.waitForTimeout(700);
  assert.equal(await welcome.count(), 0, 'the welcome does not come back on every reload');
  assert.doesNotMatch(await page.locator('body').innerText(), /visit #/i);

  const again = await page.context().newPage();
  await again.goto(`${APP}/c/${A.slug}`);
  await again.locator('[data-card-welcome]').getByText('Good to see you again').waitFor();
  await again.keyboard.press('Escape');
  await again.locator('[data-card-welcome]').waitFor({ state: 'detached' });
  await page.context().close();
});

await step('the welcome’s Pay shortcut opens the card at the UPI code; small phones can reach everything', async () => {
  const page = await newPage('small phone', { ...PHONE, viewport: { width: 320, height: 568 } });
  await page.goto(`${APP}/c/${A.slug}?to=Rohan`);
  const welcome = page.locator('[data-card-welcome]');
  await welcome.getByText('Hi Rohan, I’m Ananya Sharma').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scrolling');
  await shot(page, 'card-welcome-small');
  await welcome.getByRole('link', { name: 'Pay' }).click();
  await welcome.waitFor({ state: 'detached' });
  await page.waitForTimeout(1200);
  const box = await page.locator('#upi-pay-heading').boundingBox();
  assert.ok(box.y > 0 && box.y < 568, 'the payment part is on screen');
  await page.context().close();
});

await step('Connect Back: the visitor’s details ring the bell and show under Leads', async () => {
  const page = await visitCard();
  await page.getByRole('button', { name: /Connect Back/ }).first().click();
  const drawer = page.locator('form').filter({ hasText: 'WhatsApp Number' });
  await drawer.getByLabel('Your Name').fill('Rohan Iyer');
  await drawer.getByLabel('WhatsApp Number').fill('+91 91234 56789');
  await drawer.getByRole('button', { name: /Submit Connection/ }).click();
  await page.getByText(/received your details/).waitFor();
  await page.context().close();
  await reachesDashboard({ rings: /Rohan Iyer/, tab: 'leads', shows: 'Rohan Iyer' });
});

await step('Share Requirements: rings the bell and shows under Leads', async () => {
  const page = await visitCard();
  await page.getByRole('button', { name: 'Share Requirements' }).click();
  await page.getByPlaceholder('Your name', { exact: true }).fill('Divya Menon');
  await page.getByPlaceholder('Phone / WhatsApp', { exact: true }).fill('+91 90000 11111');
  await page.getByPlaceholder('What do you need?').fill('Wedding saris');
  await page.getByPlaceholder(/Project scope/).fill('Twelve saris by March');
  await page.getByRole('button', { name: 'Submit requirement brief' }).click();
  await page.getByText(/received your structured requirement/).waitFor();
  await page.context().close();
  await reachesDashboard({ rings: /Divya Menon/, tab: 'leads', shows: 'Divya Menon' });
});

await step('Book a meeting: off until the member turns it on; then it rings the bell and shows under Bookings', async () => {
  const before = await visitCard();
  assert.equal(await before.locator('#book-meeting-heading').count(), 0);
  await before.context().close();
  await member.goto(`${APP}/dashboard?tab=bookings`);
  await member.getByRole('checkbox', { name: 'Booking paused' }).check();
  await member.getByRole('button', { name: /Save/ }).first().click();
  await member.waitForTimeout(1200);

  const page = await visitCard();
  const form = page.locator('section').filter({ has: page.locator('#book-meeting-heading') });
  await form.scrollIntoViewIfNeeded();
  await form.locator('button').filter({ hasText: /\d{1,2}:\d{2}/ }).first().click();
  await form.getByPlaceholder('Your name *').fill('Karthik Rao');
  await form.getByPlaceholder('Phone / WhatsApp *').fill('+91 90000 22222');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Confirm Meeting Request' }).click();
  await form.getByPlaceholder('Your name *').waitFor({ state: 'detached' });
  await page.context().close();
  await reachesDashboard({ rings: /Karthik Rao/, tab: 'bookings', shows: 'Karthik Rao' });
});

const quick = [
  { button: 'Handshake', name: 'Leela Das', note: null, tab: 'arcade', rings: /Digital handshake from Leela Das/ },
  { button: 'Callback', name: 'Mohan Lal', note: 'Price list', tab: 'ops', rings: /Callback requested by Mohan Lal/ },
  { button: 'Appreciate', name: 'Nisha Paul', note: 'Beautiful work, thank you!', tab: 'identity', rings: /appreciation note from Nisha Paul/ },
  { button: 'Waitlist', name: 'Omar Sheikh', note: 'Banarasi range', tab: 'ops', rings: /Waitlist signup: Banarasi range/ },
];
for (const item of quick) {
  await step(`${item.button}: rings the bell and shows on the dashboard`, async () => {
    const page = await visitCard();
    await page.getByRole('button', { name: item.button, exact: true }).click();
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: `Send to ${A.name}` }) });
    await form.getByPlaceholder('Your name', { exact: true }).fill(item.name);
    await form.getByPlaceholder('Phone / WhatsApp').fill('+91 90000 33333');
    if (item.note) await form.locator('textarea').fill(item.note);
    await form.getByRole('button', { name: `Send to ${A.name}` }).click();
    await form.locator('.bg-emerald-500\\/15').waitFor();
    await page.context().close();
    await reachesDashboard({ rings: item.rings, tab: item.tab, shows: item.name });
  });
}

await step('a message that could not be saved is never reported as sent', async () => {
  const page = await visitCard();
  page.expectErrors = true;
  for (const [button, table, note] of [['Appreciate', 'appreciation_notes', 'Lovely silk'], ['Waitlist', 'product_waitlist', 'Bridal range'], ['Callback', 'callback_requests', 'Call me']]) {
    const before = (await bell()).length;
    await failNext('POST', `/rest/v1/${table}$`);
    await page.getByRole('button', { name: button, exact: true }).click();
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: `Send to ${A.name}` }) });
    await form.getByPlaceholder('Your name', { exact: true }).fill('Lost Visitor');
    await form.getByPlaceholder('Phone / WhatsApp').fill('+91 90000 44444');
    await form.locator('textarea').fill(note);
    await form.getByRole('button', { name: `Send to ${A.name}` }).click();
    await form.locator('.bg-red-500\\/15').waitFor({ timeout: 6000 }).catch(() => assert.fail(`${button} said it was sent`));
    assert.equal((await bell()).length, before, `${button} does not ring the bell for something that was lost`);
    await page.getByRole('button', { name: button, exact: true }).click();
  }
  await page.context().close();
});

await step('an approved appreciation appears on the card', async () => {
  await member.goto(`${APP}/dashboard?tab=identity`);
  await member.getByRole('button', { name: /Approve/ }).first().click();
  await member.waitForTimeout(800);
  const page = await visitCard();
  await page.getByText('Beautiful work, thank you!').waitFor();
  await page.context().close();
});

await step('waiting room and support pages: a token and a ticket reach the dashboard', async () => {
  const page = await newPage('guest', PHONE);
  await page.goto(`${APP}/room/${A.slug}`);
  await page.getByPlaceholder('Your name').fill('Priya Nair');
  await page.getByRole('button', { name: 'Get Queue Token' }).click();
  await page.waitForTimeout(700);
  await reachesDashboard({ rings: /Queue #01: Priya Nair/, tab: 'ops', shows: 'Priya Nair' });

  await page.goto(`${APP}/support/${A.slug}`);
  await page.getByPlaceholder('Your name').fill('Qadir Ali');
  await page.getByPlaceholder('Phone or email').fill('+91 90000 55555');
  await page.getByPlaceholder('Subject').fill('Border thread came loose');
  await page.getByPlaceholder(/Describe your service/).fill('One sari needs a small repair.');
  await page.getByRole('button', { name: 'Submit Service Request' }).click();
  await page.getByText(/SRV-[0-9A-F]{6}/).first().waitFor();
  await page.context().close();
  await reachesDashboard({ rings: /Border thread came loose/, tab: 'ops', shows: 'Border thread came loose' });
});

await step('sharing a live location reaches the dashboard', async () => {
  const context = await browser.newContext({ ...PHONE, geolocation: { latitude: 13.0827, longitude: 80.2707 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  await page.goto(`${APP}/c/${A.slug}`);
  await page.getByRole('button', { name: `View ${A.name}’s card` }).click();
  await page.locator('[data-card-welcome]').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Share My Location' }).click();
  await page.locator('section').filter({ hasText: 'Live Location Sharing' }).getByPlaceholder('Your name').fill('Ravi Kumar');
  await page.getByRole('button', { name: 'Allow GPS & Share My Location' }).click();
  await page.waitForTimeout(1500);
  await context.close();
  await reachesDashboard({ rings: /Ravi Kumar/, tab: 'locations', shows: 'Ravi Kumar' });
});

await step('Save Contact gives a contact file, and card taps are counted for the owner', async () => {
  const res = await member.request.get(`${APP}/c/${A.slug}/vcard`);
  assert.equal(res.status(), 200);
  assert.match(await res.text(), /BEGIN:VCARD[\s\S]*Ananya Sharma/);
  const [{ views }] = await mockSql(`select coalesce(sum(views), 0)::int as views from public.card_view_stats where tenant_id = $1`, [tenant.id]);
  assert.ok(views > 5, `taps are counted (${views})`);
});

/** A picture as big as a phone takes, as a PNG. */
async function bigPicture(page) {
  return Buffer.from(await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 2400, height: 1800 });
    const context = canvas.getContext('2d');
    const shade = context.createLinearGradient(0, 0, 2400, 1800);
    shade.addColorStop(0, '#0f766e');
    shade.addColorStop(1, '#f59e0b');
    context.fillStyle = shade;
    context.fillRect(0, 0, 2400, 1800);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(1200, 900, 500, 0, 7);
    context.fill();
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
}
/** Creates an account from the request page and comes back to the form. */
async function signUpToRequest(page, person) {
  await page.goto(`${APP}/request`);
  await page.getByRole('link', { name: 'Create free account' }).click();
  await page.waitForURL('**/signup?next=/request');
  await page.getByLabel('Full name').fill(person.name);
  await page.getByLabel('Work email').fill(person.email);
  await page.getByLabel('Password').fill(person.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/request', { timeout: 20000 });
}
/** The request form, without the photo. */
async function fillRequest(page, person) {
  const fullName = page.getByLabel('Your full name');
  if (!(await fullName.inputValue())) await fullName.fill(person.name);
  await page.getByLabel('Business name').fill(person.business);
  await page.getByLabel('Role / title').fill('Owner');
  await page.getByLabel('Phone', { exact: true }).fill(person.phone);
  await page.getByLabel('Requested card address').fill(person.slug);
  await page.waitForTimeout(900);
}
const savedRequest = async (slug) => (await mockSql(
  `select p.avatar_url, p.catalog_pdf_url, p.links, t.provisioning_state, t.owner_email from public.tenants t join public.profiles p on p.tenant_id = t.id where t.slug = $1`,
  [slug]
))[0];
const SANA = { name: 'Sana Mirza', email: 'sana@mirza.example', password: 'Sana-pass-2026', slug: 'sana' };
const requester = await newPage('requester', PHONE);

await step('a card can only be requested from an account: signed out there is no form, and the old account-free door is closed', async () => {
  await requester.goto(`${APP}/request`);
  await requester.getByRole('heading', { name: 'First, create your free account' }).waitFor();
  assert.equal(await requester.locator('form, iframe').count(), 0, 'no form before signing in');
  assert.equal(await requester.getByRole('link', { name: 'I already have an account' }).getAttribute('href'), '/login?next=/request');
  await shot(requester, 'request-signed-out', true);
  for (const call of [
    requester.request.post(`${APP}/api/public/card-request`, { data: { full_name: 'No Account', owner_email: 'no@account.example', phone: '+91 90000 66666', requested_slug: 'noaccount' } }),
    requester.request.get(`${APP}/api/public/card-request/check-slug?slug=noaccount`),
  ]) {
    const res = await call;
    assert.equal(res.status(), 401);
    assert.match((await res.json()).error, /create a free Velox Connect account or sign in.*\/request$/);
  }
  assert.deepEqual(await mockSql('select id from public.card_requests'), []);
  assert.deepEqual(await mockSql(`select id from public.tenants where slug = 'noaccount'`), []);
});

await step('a signed-in customer requests a card with links; when the photo or the email fails they are told the truth, and nothing else is lost', async () => {
  await signUpToRequest(requester, SANA);
  const chooser = requester.getByLabel('Choose a profile photo');
  await chooser.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await requester.getByText('Choose a JPG, PNG or WEBP photo.').waitFor();
  await chooser.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await requester.getByText('That photo could not be opened.').waitFor();
  await chooser.setInputFiles({ name: 'IMG_2041.png', mimeType: 'image/png', buffer: await bigPicture(requester) });
  await requester.getByRole('img', { name: 'Your profile photo' }).waitFor();

  await fillRequest(requester, { ...SANA, business: 'Mirza Foods', phone: '+91 90000 66666' });
  await requester.getByText('Extra details for your card (optional)').click();
  await requester.getByLabel('Catalog or price list link').fill('drive.google.com/file/d/menu');
  await requester.getByRole('button', { name: 'Facebook' }).click();
  await requester.getByLabel('Link 1 address').fill('facebook.com/mirzafoods');
  const name = await requester.getByLabel('Link 1 name').boundingBox();
  assert.ok(name.width >= 130, `the link’s name can be read on a phone (${name.width}px)`);
  await requester.waitForTimeout(900);
  await shot(requester, 'request-form', true);
  await failNext('PUT', 'object/upload/sign');
  await failNext('GET', 'reauthenticate', 429);
  await requester.getByRole('button', { name: 'Submit details for approval' }).click();
  await requester.getByText('Status: Awaiting founder approval').waitFor({ timeout: 20000 });
  await requester.getByText('Your details arrived, but the photo did not.').waitFor();
  assert.equal(await requester.getByText('A confirmation email is on its way').count(), 0, 'no email is promised when none went out');
  const request = await savedRequest('sana');
  assert.equal(request.provisioning_state, 'waiting_for_owner');
  assert.equal(request.owner_email, SANA.email);
  assert.equal(request.avatar_url, null);
  assert.equal(request.catalog_pdf_url, 'https://drive.google.com/file/d/menu');
  assert.deepEqual(request.links, [{ label: 'Facebook', url: 'https://facebook.com/mirzafoods' }]);
});

await step('before the approval a customer can add, remove and change the photo; it is made small, and a removed one is deleted', async () => {
  const chooser = requester.getByLabel('Choose a profile photo');
  const update = requester.getByRole('button', { name: 'Update submitted details' });
  const picture = requester.getByRole('img', { name: 'Your profile photo' });
  await chooser.setInputFiles({ name: 'IMG_2041.png', mimeType: 'image/png', buffer: await bigPicture(requester) });
  await update.click();
  await requester.getByText('Updated and synced').waitFor();
  await requester.getByText('the photo did not').waitFor({ state: 'detached' });
  const first = await savedRequest('sana');
  assert.match(first.avatar_url, /\/avatar\/[0-9a-f-]{36}-photo\.jpg$/);
  assert.deepEqual(first.links, [{ label: 'Facebook', url: 'https://facebook.com/mirzafoods' }], 'the links stay');
  await requester.locator(`img[src="${first.avatar_url}"]`).waitFor();
  assert.deepEqual(await picture.evaluate(async (img) => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }), [1024, 768]);
  assert.equal((await fetch(first.avatar_url)).headers.get('content-type'), 'image/jpeg');
  await shot(requester, 'request-sent', true);

  await requester.getByRole('group', { name: 'Profile photo' }).getByRole('button', { name: 'Remove' }).click();
  await update.click();
  for (let tries = 0; tries < 40 && (await savedRequest('sana')).avatar_url; tries += 1) await requester.waitForTimeout(150);
  assert.equal((await savedRequest('sana')).avatar_url, null);
  assert.notEqual((await fetch(first.avatar_url)).status, 200, 'the removed photo is deleted from storage');
  await requester.getByRole('button', { name: 'Add photo' }).waitFor();

  await chooser.setInputFiles({ name: 'IMG_2042.png', mimeType: 'image/png', buffer: await bigPicture(requester) });
  await update.click();
  for (let tries = 0; tries < 40 && !(await savedRequest('sana')).avatar_url; tries += 1) await requester.waitForTimeout(150);
  assert.ok((await savedRequest('sana')).avatar_url, 'a photo chosen right before pressing the button is sent too');
  await requester.goto(`${APP}/request`);
  await requester.waitForURL('**/onboarding');
});

await step('the request reaches the owner’s admin console with the photo, and the approved card shows it', async () => {
  await owner.goto(`${APP}/owner`);
  await owner.getByRole('link', { name: 'Customer requests 1 new' }).click();
  await owner.waitForURL('**/owner/clients?view=pending');
  await owner.getByText('Sana Mirza').first().waitFor();
  await owner.getByRole('link', { name: 'Review details' }).click();
  const photo = owner.getByRole('img', { name: 'Photo of Sana Mirza' });
  await photo.waitFor();
  const { avatar_url: url } = await savedRequest('sana');
  assert.equal(await photo.getAttribute('src'), url);
  await shot(owner, 'request-review');
  await owner.getByRole('button', { name: 'Approve & activate' }).click();
  await owner.getByRole('heading', { name: 'Read / Write NFC card' }).waitFor();
  const visitor = await newPage('sana-visitor', PHONE);
  await visitor.goto(`${APP}/c/sana`);
  await visitor.locator(`img[src="${url}"]`).first().waitFor();
  await visitor.context().close();

  await requester.goto(`${APP}/request`);
  await requester.getByRole('heading', { name: 'You already have a Velox card' }).waitFor();
  await requester.context().close();
  await owner.goto(`${APP}/request`);
  await owner.getByText('You are signed in as the site owner').waitFor();
  assert.ok(await owner.getByRole('button', { name: 'Submit details for approval' }).isDisabled(), 'the owner only looks at the form');
});

await step('the owner’s admin console counts what happened on the card, without naming visitors; an owner reaches it from their dashboard', async () => {
  await owner.goto(`${APP}/owner`);
  const activity = owner.getByRole('region', { name: 'Activity on every card' });
  const row = activity.getByRole('listitem').filter({ hasText: A.name });
  const text = await row.innerText();
  for (const kind of ['1 shared details', '1 requirement', '1 meeting request', '1 handshake', '1 callback', '1 appreciation', '1 waitlist sign-up', '1 queue token', '1 support ticket', '1 location shared']) {
    assert.ok(text.includes(kind), `${kind} is counted: ${text}`);
  }
  assert.match(text, /\d+ views/);
  assert.doesNotMatch(await activity.innerText(), /Rohan|Divya|Karthik|Leela|Mohan|Nisha|Omar|Priya|Qadir|Ravi/);
  await shot(owner, 'owner-activity');
  assert.equal(await member.request.get(`${APP}/dashboard`).then(async (r) => (await r.text()).includes('href="/owner"')), false, 'a member sees no link to the console');
  await signedInOwnerCard();
  await owner.goto(`${APP}/dashboard`);
  await owner.getByRole('link', { name: /Owner console/ }).click();
  await owner.waitForURL('**/owner');
});

await step('a customer’s sign-in and card show in the admin console: not linked, then linked by the owner and opened with a tap; an unfinished sign-up is listed too', async () => {
  const today = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date());
  const newcomer = await newPage('newcomer');
  await signUp(newcomer, { name: 'Meera Nair', email: 'meera@velox.example', password: 'Meera-pass-2026' });
  await newcomer.context().close();
  const row = owner.getByRole('row').filter({ hasText: `/c/${A.slug}` });
  await owner.goto(`${APP}/owner`);
  await row.getByText('No card linked yet').waitFor();
  assert.ok((await row.getByRole('cell').nth(4).innerText()).includes(today), 'the member’s last sign-in is shown');
  const unfinished = owner.locator('div').filter({ has: owner.getByRole('heading', { name: 'Signed up, but no card details yet (1)' }) }).last();
  assert.match(await unfinished.innerText(), /Meera Nair · meera@velox\.example/);

  await owner.goto(`${APP}/owner/cards`);
  await owner.getByLabel('Batch name').fill('First cards');
  await owner.getByLabel('How many').fill('1');
  await owner.getByRole('button', { name: 'Create card codes' }).click();
  await owner.waitForURL('**/owner/cards?batch=*');
  const [{ code }] = await mockSql(`select code from public.card_codes where batch = 'First cards'`);
  await owner.goto(`${APP}/owner/clients/${tenant.id}`);
  await owner.getByLabel('Pre-written card code').fill(code);
  await owner.getByRole('button', { name: 'Assign code' }).click();
  await owner.getByText(/assigned\./).waitFor();
  await owner.goto(`${APP}/owner`);
  await row.getByText('Card linked', { exact: true }).waitFor();
  await shot(owner, 'admin-console', true);

  // From now on the member’s dashboard opens after a tap on that card, on the phone they are signed in on.
  await member.goto(`${APP}/dashboard`);
  await member.getByRole('heading', { name: 'Tap Your Velox Card to Unlock' }).waitFor();
  await shot(member, 'customer-dashboard-locked');
  await member.goto(`${APP}/t/${code}?dest=dashboard`);
  await member.waitForURL('**/dashboard*');
  await member.getByRole('link', { name: 'My Card' }).or(member.getByRole('button', { name: 'My Card' })).or(member.getByRole('tab', { name: 'My Card' })).first().waitFor();
  await shot(member, 'customer-dashboard');
  // The later steps open every page without a tap.
  await mockSql(`insert into public.nfc_security_policy (id, global_dashboard_nfc_lock) values (1, false) on conflict (id) do update set global_dashboard_nfc_lock = false`);
});

/** Every email the site has sent, newest last, with its subject and text readable. */
async function sentMail() {
  const decode = (raw) => raw
    .replace(/=\?utf-8\?Q\?([^?]*)\?=/gi, (_, text) => text.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (__, hex) => String.fromCharCode(parseInt(hex, 16))))
    .replace(/=\r\n/g, '').replace(/\r\n[ \t]+/g, ' ');
  return (await (await fetch(`${MOCK}/__mock/mail`)).json()).map((mail) => ({ ...mail, raw: decode(mail.raw), subject: decode(mail.raw).match(/^Subject: (.*)$/m)?.[1] ?? '' }));
}
async function mailArrives(subject) {
  for (let tries = 0; tries < 40; tries += 1) {
    const found = (await sentMail()).find((mail) => subject.test(mail.subject));
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`no email ${subject}; sent: ${(await sentMail()).map((mail) => mail.subject).join(' | ')}`);
}

await step('email alerts: a wrong password is explained and not kept; the right one sends a test email and is stored encrypted', async () => {
  await owner.goto(`${APP}/owner`);
  await owner.getByRole('link', { name: /Email alerts set up/ }).click();
  await owner.waitForURL('**/owner/alerts');
  assert.equal(await owner.getByLabel('Gmail address that sends the alerts').inputValue(), OWNER.email);
  await owner.getByLabel('Send the alerts to').fill('alerts@velox.example');
  const password = owner.getByLabel('Gmail app password');
  const turnOn = owner.getByRole('button', { name: 'Turn on and send a test email' });
  await password.fill('My-normal-password');
  await turnOn.click();
  await owner.getByText('That is not a Gmail app password').waitFor();
  await password.fill('zzzz zzzz zzzz zzzz');
  await turnOn.click();
  await owner.getByText('Gmail did not accept this address and app password').waitFor();
  assert.deepEqual(await mockSql('select id from public.platform_settings where alert_email_password_ciphertext is not null'), []);
  assert.equal((await sentMail()).length, 0);
  await shot(owner, 'email-alerts-setup', true);
  await password.fill('abcd efgh ijkl mnop');
  await turnOn.click();
  await owner.getByRole('heading', { name: 'Alerts are on' }).waitFor();
  const mail = await mailArrives(/^Velox: Email alerts are working$/);
  assert.deepEqual([mail.from, mail.to], [OWNER.email, ['alerts@velox.example']]);
  const [saved] = await mockSql('select alert_email_password_ciphertext as secret from public.platform_settings');
  assert.match(saved.secret, /^v1:/);
  assert.ok(!(await owner.content()).includes('abcdefghijklmnop'), 'the app password is never sent back to the browser');
  await shot(owner, 'email-alerts-on', true);
});

await step('emails: a contact message, a card request and a message on the owner’s own card alert the owner; the customer gets a confirmation; a customer’s visitor sends nothing', async () => {
  const visitor = await newPage('mail-visitor', PHONE);
  await visitor.goto(`${APP}/contact`);
  await visitor.getByLabel('Your name').fill('Tara Bose');
  await visitor.getByLabel('What is it about?').selectOption('other');
  await visitor.getByLabel('Email').fill('tara@bose.example');
  await visitor.getByLabel('Your message').fill('Do you deliver to Kolkata?');
  await visitor.getByRole('button', { name: 'Send message' }).click();
  assert.match((await mailArrives(/^Velox: New message from Tara Bose$/)).raw, /Do you deliver to Kolkata\?[\s\S]*\/owner\/support/);

  const customer = await newPage('mail-customer');
  const VIKRAM = { name: 'Vikram Sen', email: 'vikram@sen.example', password: 'Vikram-pass-2026', slug: 'vikram', business: 'Sen Prints', phone: '+91 90000 88888' };
  await signUpToRequest(customer, VIKRAM);
  await fillRequest(customer, VIKRAM);
  await customer.getByLabel('Choose a profile photo').setInputFiles({ name: 'IMG_7.png', mimeType: 'image/png', buffer: await bigPicture(customer) });
  await customer.getByRole('button', { name: 'Submit details for approval' }).click();
  await customer.getByText('A confirmation email is on its way').waitFor({ timeout: 20000 });
  await customer.getByText(VIKRAM.email).first().waitFor();
  assert.ok((await savedRequest('vikram')).avatar_url, 'the photo went with the request');
  const confirmations = (await (await fetch(`${MOCK}/__mock/outbox`)).json()).filter((mail) => mail.kind === 'reauthentication');
  assert.deepEqual(confirmations.map((mail) => mail.to).filter((to) => to !== A.email), [VIKRAM.email], 'one confirmation, to the customer’s own address');
  await shot(customer, 'request-emailed');
  assert.match((await mailArrives(/^Velox: New card request from Vikram Sen$/)).raw, /view=(3D)?pending/);
  await customer.context().close();

  for (const [slug, visitorName] of [[A.slug, 'Wasim Ali'], ['farida', 'Yash Jain']]) {
    const res = await visitor.request.post(`${APP}/api/callbacks`, { data: { slug, visitorName, phone: '+91 90000 99999' } });
    assert.ok(res.ok(), await res.text());
  }
  assert.match((await mailArrives(/^Velox: Callback requested by Yash Jain$/)).raw, /90000 99999/);
  assert.ok(!(await sentMail()).some((mail) => mail.raw.includes('Wasim')), 'a visitor of a customer’s card is that customer’s business');
  await visitor.context().close();
});

await step('email alerts: they can be paused; when Gmail stops accepting the password the visitor notices nothing and the console says so', async () => {
  const ask = async (visitorName) => {
    const res = await owner.request.post(`${APP}/api/callbacks`, { data: { slug: 'farida', visitorName, phone: '+91 90000 99999' } });
    assert.ok(res.ok(), await res.text());
  };
  await owner.goto(`${APP}/owner/alerts`);
  await owner.getByRole('button', { name: 'Pause alerts' }).click();
  await owner.getByRole('heading', { name: 'Alerts are paused' }).waitFor();
  await ask('Zara Paused');
  await owner.getByRole('button', { name: 'Turn alerts back on' }).click();
  await owner.getByRole('heading', { name: 'Alerts are on' }).waitFor();
  await ask('Zubin Back');
  await mailArrives(/Zubin Back/);
  assert.ok(!(await sentMail()).some((mail) => mail.subject.includes('Zara Paused')), 'nothing is sent while paused');

  await fetch(`${MOCK}/__mock/mail`, { method: 'DELETE' });
  await ask('Anil Lost');
  await owner.waitForTimeout(1500);
  await owner.goto(`${APP}/owner`);
  await owner.getByRole('link', { name: /Email alerts check/ }).click();
  await owner.getByText('The last alert was not sent.').waitFor();
  await owner.getByText('Gmail did not accept this address and app password').waitFor();
  await owner.getByRole('button', { name: 'Remove Gmail' }).click();
  await owner.getByRole('heading', { name: 'Set it up once' }).waitFor();
  assert.deepEqual(await mockSql('select id from public.platform_settings where alert_email_password_ciphertext is not null'), []);
});

const TABS = ['card', 'signature', 'background', 'catalog', 'leads', 'bookings', 'quotes', 'ops', 'identity', 'arcade', 'growth', 'network', 'events', 'trust', 'vault', 'privacy', 'contacts', 'notes', 'locations', 'wallets', 'search'];
await step(`all ${TABS.length} dashboard pages open without an error`, async () => {
  const broken = [];
  for (const tab of TABS) {
    const before = pageErrors.length;
    const res = await member.goto(`${APP}/dashboard?tab=${tab}`);
    const text = await member.locator('body').innerText();
    if (res.status() !== 200 || pageErrors.length > before || /Application error|(settings|cards|viewer) (is |are )?(temporarily )?unavailable|Something went wrong/i.test(text)) broken.push(`${tab} (${res.status()} ${pageErrors.slice(before).join('; ')})`);
  }
  assert.equal(broken.join(', '), '');
});

const OWNER_PAGES = ['/owner', '/owner/requests', '/owner/clients', '/owner/cards', '/owner/saas', '/owner/security', '/owner/hardware', '/owner/integrations', '/owner/experience', '/owner/shop', '/owner/support', '/owner/alerts', '/admin/encode'];
await step(`all ${OWNER_PAGES.length} owner pages open for the owner, and a member cannot open them`, async () => {
  const broken = [];
  for (const path of OWNER_PAGES) {
    const before = pageErrors.length;
    const res = await owner.goto(`${APP}${path}`);
    const text = await owner.locator('body').innerText();
    if (res.status() !== 200 || pageErrors.length > before || new URL(owner.url()).pathname !== path || /Application error|Something went wrong/i.test(text)) broken.push(`${path} (${res.status()} at ${owner.url()} ${pageErrors.slice(before).join('; ')})`);
    const denied = await member.request.get(`${APP}${path}`, { maxRedirects: 0 });
    if (denied.status() === 200 && !/not found|only|404/i.test(await denied.text())) broken.push(`${path} may be open to members`);
  }
  assert.equal(broken.join(', '), '');
});

const PUBLIC_PAGES = [`/passport/${A.slug}`, `/recap/${A.slug}`, `/room/${A.slug}`, `/support/${A.slug}`, `/thanks/${A.slug}?name=Rohan&action=callback`, '/opportunities', '/network', '/privacy/my-data', '/request', '/shop', '/directory', '/bulk-orders', '/contact', '/activate'];
await step('the public pages linked from a card open on a phone without an error or sideways scrolling', async () => {
  const page = await newPage('public', PHONE);
  const broken = [];
  for (const path of PUBLIC_PAGES) {
    const before = pageErrors.length;
    const res = await page.goto(`${APP}${path}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (res.status() !== 200 || pageErrors.length > before) broken.push(`${path} ${res.status()}`);
    if (wide > 1) broken.push(`${path} is ${wide}px too wide`);
  }
  await page.context().close();
  assert.equal(broken.join(', '), '');
});

await step('no page threw an error along the way', async () => assert.equal([...new Set(pageErrors)].join(' | '), ''));

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) console.log(problems.map((p) => `  - ${p}`).join('\n'));
process.exit(failed ? 1 : 0);
