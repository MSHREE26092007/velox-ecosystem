// End-to-end checks for the home page (its story, the 3D stage and the still phone) and the NFC cursor,
// against the local Supabase stand-in.
// Usage: bash e2e/run.sh home   (builds and starts the app on :3000 and the stand-in on :54321)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
// Playwright comes from e2e/node_modules or a copy already installed on the computer (see e2e/README.md).
const { chromium } = require('playwright');

const APP = 'http://localhost:3000';
const MOCK = 'http://localhost:54321';
const SHOTS = new URL('./.run/shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });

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

// Counts pixels with alpha above 0 inside `box` on the canvas that matches `selector`. By default `box` is in CSS
// pixels of the viewport (scaled to the canvas's own pixels, which suits the full-screen effects canvas); with
// `canvasPixels: true` it is in the canvas's own pixels (which suits the 600 × 1300 still screen).
async function litPixels(page, selector, box, { canvasPixels = false } = {}) {
  return page.locator(selector).first().evaluate(
    (canvas, { box, canvasPixels }) => {
      let { x, y, width, height } = box;
      if (!canvasPixels) {
        const rect = canvas.getBoundingClientRect();
        const sx = canvas.width / rect.width;
        const sy = canvas.height / rect.height;
        x = (x - rect.left) * sx;
        y = (y - rect.top) * sy;
        width *= sx;
        height *= sy;
      }
      const left = Math.max(0, Math.floor(x));
      const top = Math.max(0, Math.floor(y));
      const w = Math.min(canvas.width, Math.ceil(x + width)) - left;
      const h = Math.min(canvas.height, Math.ceil(y + height)) - top;
      if (w <= 0 || h <= 0) return 0;
      const scratch = document.createElement('canvas');
      scratch.width = w;
      scratch.height = h;
      const ctx = scratch.getContext('2d');
      ctx.drawImage(canvas, left, top, w, h, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      let lit = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) lit += 1;
      return lit;
    },
    { box, canvasPixels },
  );
}

// ---------------------------------------------------------------- run
console.log('Velox Connect home page and NFC cursor');
const page = await newPage('desktop');

await step('home: one Get your Velox card link, the badge, the nav and no setup warning', async () => {
  await page.goto(APP);
  const cta = page.getByRole('link', { name: 'Get your Velox card' });
  assert.equal(await cta.count(), 1);
  assert.equal(await cta.getAttribute('href'), '/signup');
  await page.getByText('SHREE GROUPS • VELOX ECOSYSTEM').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Shop', exact: true }).first().getAttribute('href'), '/shop');
  assert.equal(await page.getByText('Platform setup needed').count(), 0);
});

await step('home: six story steps in order, a closing band, the member links and the unchanged Velox Gravity box', async () => {
  const anchors = await page.locator('[data-story-anchor]').evaluateAll((els) => els.map((el) => el.dataset.storyAnchor));
  assert.deepEqual(anchors, ['hero', 'contact', 'catalog', 'leads', 'pay', 'workspace', 'search']);
  assert.deepEqual(await page.locator('article[data-story-anchor] h2').allTextContents(), [
    'One tap, full introduction',
    'Catalogs & product photos',
    'Receive their details too',
    'Velox Pay wallets',
    'Your own private workspace',
    'Search everything',
  ]);
  assert.equal(await page.getByRole('link', { name: 'Visit the card shop' }).getAttribute('href'), '/shop');
  assert.equal(await page.getByRole('link', { name: 'Velox Pay POS' }).getAttribute('href'), '/pos');
  await page.getByText('Velox Gravity CLI & Session Proxy').waitFor();
  assert.equal(await page.locator('pre', { hasText: 'npm run proxy   # terminal 1 (port 8080)' }).count(), 1);
});

await step('home: reduce motion shows the still phone, and its screen follows the story', async () => {
  const calm = await newPage('reduced', { reducedMotion: 'reduce' });
  await calm.goto(APP);
  await calm.locator('[data-home-stage][data-state="still"][data-fallback="reduced-motion"]').waitFor();
  assert.equal(await calm.locator('[data-still-screen]').getAttribute('data-screen'), 'profile');
  assert.ok((await litPixels(calm, '[data-still-screen]', { x: 0, y: 0, width: 600, height: 1300 }, { canvasPixels: true })) > 10000);
  for (const id of ['contact', 'catalog', 'leads', 'pay', 'workspace', 'search']) {
    await calm.locator(`[data-story-anchor="${id}"]`).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await calm.locator(`[data-home-stage][data-step="${id}"]`).waitFor();
    await calm.locator(`[data-still-screen][data-screen="${id}"]`).waitFor();
  }
  await calm.context().close();
});

await step('home: on narrow phones the story text sits on solid panels and nothing scrolls sideways', async () => {
  for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
    const phone = await newPage(`phone-${viewport.width}`, { viewport, isMobile: true, hasTouch: true });
    await phone.goto(APP);
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 1, `scrolls sideways by ${overflow}px at ${viewport.width}px`);
    const alphas = await phone.locator('[data-story-card]').evaluateAll((els) =>
      els.map((el) => {
        const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g).map(Number);
        return m.length === 4 ? m[3] : 1;
      }),
    );
    assert.ok(alphas.length === 6 && alphas.every((a) => a >= 0.7), `story panels are see-through: ${alphas}`);
    await shot(phone, `home-phone-${viewport.width}`);
    await phone.context().close();
  }
});

await step('home: the 3D scene draws its first frame (or falls back as too slow) and loads nothing from other sites', async () => {
  const outside = [];
  // The app and the local Supabase stand-in (MOCK) are this site's own; anything else is another website.
  page.on('request', (r) => {
    if (![APP, MOCK, 'data:', 'blob:'].some((own) => r.url().startsWith(own))) outside.push(r.url());
  });
  await page.goto(APP);
  await page.locator('[data-home-stage][data-first-frame="1"]').waitFor({ timeout: 30000 });
  const stage = page.locator('[data-home-stage]');
  const state = await stage.getAttribute('data-state');
  assert.ok(state === '3d' || (state === 'still' && (await stage.getAttribute('data-fallback')) === 'slow'), `stage is ${state}`);
  assert.deepEqual(outside, []);
  await shot(page, 'home-3d-desktop', false);
});

await step('home: without WebGL the still phone shows the profile', async () => {
  const flat = await newPage('no-webgl');
  await flat.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/.test(type) ? null : get.call(this, type, ...rest);
    };
  });
  await flat.goto(APP);
  await flat.locator('[data-home-stage][data-state="still"][data-fallback="no-webgl"]').waitFor();
  assert.equal(await flat.locator('[data-still-screen]').getAttribute('data-screen'), 'profile');
  await flat.context().close();
});

await step('home: going to the shop and back 17 times starts the 3D each time, with no lost-context warnings', async () => {
  const trip = await newPage('round-trip');
  const warnings = [];
  trip.on('console', (m) => {
    if (/too many active webgl contexts|context lost/i.test(m.text())) warnings.push(m.text());
  });
  await trip.goto(APP);
  for (let i = 0; i < 17; i += 1) {
    await trip.locator('[data-home-stage][data-first-frame="1"]').waitFor({ timeout: 30000 });
    await trip.getByRole('link', { name: 'Shop', exact: true }).first().click();
    await trip.waitForURL('**/shop');
    await trip.goBack();
    await trip.waitForURL(`${APP}/`);
  }
  await trip.locator('[data-home-stage][data-first-frame="1"]').waitFor({ timeout: 30000 });
  assert.deepEqual(warnings, []);
  await trip.context().close();
});

await step('home: scrolling walks the 3D phone through the six screens', async () => {
  await page.goto(APP);
  await page.locator('[data-home-stage][data-first-frame="1"]').waitFor({ timeout: 30000 });
  for (const id of ['contact', 'catalog', 'leads', 'pay', 'workspace', 'search']) {
    await page.locator(`[data-story-anchor="${id}"]`).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.locator(`[data-home-stage][data-step="${id}"]`).waitFor();
    await page.waitForTimeout(900);
    await shot(page, `home-step-${id}`, false);
  }
  // A crash in the story must not pass as a still phone: the only allowed way out of 3D is being too slow.
  const stage = page.locator('[data-home-stage]');
  const state = await stage.getAttribute('data-state');
  const fallback = await stage.getAttribute('data-fallback');
  console.log(`       stage after the story: ${state}${fallback ? ` (${fallback})` : ''}`);
  assert.ok(state === '3d' || (state === 'still' && fallback === 'slow'), `stage is ${state} (${fallback})`);
});

await step('home: on a phone the opening tap keeps playing until the first feature card is on screen', async () => {
  const small = await newPage('phone-story', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  await small.goto(APP);
  const stage = small.locator('[data-home-stage]');
  await stage.waitFor();
  const settle = () => small.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 120)))));
  // Scroll until the first feature card is just below the screen: the whole phone is in view.
  const card = small.locator('[data-story-anchor="contact"] [data-story-card]');
  await card.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - window.innerHeight - 20));
  await settle();
  const box = await stage.boundingBox();
  assert.ok(box.y >= -1 && box.y + box.height <= 741, `the stage is not fully in view (top ${box.y}, height ${box.height})`);
  assert.equal(await stage.getAttribute('data-step'), 'hero', 'the story started before its first card was on screen');
  // With the card at the focus line, the story has moved on.
  await card.evaluate((el) => { const b = el.getBoundingClientRect(); window.scrollBy(0, b.top + b.height / 2 - window.innerHeight * 0.72); });
  await small.locator('[data-home-stage][data-step="contact"]').waitFor();
  await small.context().close();
});

await step('cursor: on a computer the NFC cursor replaces the arrow and locks onto links', async () => {
  await page.goto(APP);
  await page.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('nfc-cursor-on')));
  await page.mouse.move(640, 430);
  await page.locator('[data-nfc-cursor][data-visible="1"]').waitFor();
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).cursor), 'none');
  await page.getByRole('link', { name: 'Shop', exact: true }).first().hover();
  await page.locator('[data-nfc-cursor][data-mode="interactive"][data-visible="1"]').waitFor();
  await page.locator('h1').hover();
  await page.locator('[data-nfc-cursor][data-mode="default"]').waitFor();
});
await step('cursor: typing fields and dropdowns keep the normal cursor and still work', async () => {
  const forms = await newPage('cursor-forms');
  await forms.goto(`${APP}/contact`);
  const message = forms.getByLabel('Your message');
  await message.hover();
  await forms.locator('[data-nfc-cursor][data-mode="native"]').waitFor();
  assert.equal(await message.evaluate((el) => getComputedStyle(el).cursor), 'auto');
  assert.equal(await forms.getByLabel('What is it about?').evaluate((el) => getComputedStyle(el).cursor), 'auto');
  await forms.getByLabel('What is it about?').selectOption('card');
  await message.fill('Hello from the cursor test');
  assert.equal(await message.inputValue(), 'Hello from the cursor test');
  await forms.goto(`${APP}/login`);
  await forms.getByLabel('Email').hover();
  await forms.locator('[data-nfc-cursor][data-mode="native"]').waitFor();
  await forms.context().close();
});
await step('cursor: it hides when the mouse leaves the window and comes back with it', async () => {
  await page.mouse.move(400, 300);
  await page.locator('[data-nfc-cursor][data-visible="1"]').waitFor();
  await page.evaluate(() => document.body.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: null })));
  await page.locator('[data-nfc-cursor][data-visible="0"]').waitFor();
  await page.mouse.move(420, 320);
  await page.locator('[data-nfc-cursor][data-visible="1"]').waitFor();
});
await step('cursor: a click sends out a ripple of data bits, and the link still opens', async () => {
  const link = page.getByRole('link', { name: 'Card shop' }).first();
  await link.scrollIntoViewIfNeeded();
  const box = await link.boundingBox();
  await page.mouse.move(box.x + 4, box.y + 4);
  await page.mouse.down();
  await page.waitForTimeout(60);
  assert.ok((await litPixels(page, '[data-nfc-fx]', { x: box.x - 40, y: box.y - 40, width: 80, height: 80 })) > 0, 'the click drew nothing');
  await page.mouse.up();
  await page.waitForURL('**/shop');
});
await step('cursor: phones keep their own touch, and a touch sends out a ripple', async () => {
  const phone = await newPage('cursor-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.goto(APP);
  await phone.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  assert.equal(await phone.evaluate(() => document.documentElement.classList.contains('nfc-cursor-on')), false);
  const h1 = await phone.locator('h1').boundingBox();
  await phone.touchscreen.tap(h1.x + 12, h1.y + 12);
  await phone.waitForTimeout(60);
  assert.ok((await litPixels(phone, '[data-nfc-fx]', { x: h1.x - 30, y: h1.y - 30, width: 84, height: 84 })) > 0, 'the touch drew nothing');
  await phone.context().close();
});
await step('cursor: with reduce motion the NFC cursor stays still, with no trail or burst', async () => {
  const calm = await newPage('cursor-calm', { reducedMotion: 'reduce' });
  await calm.goto(APP);
  await calm.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  assert.ok(await calm.evaluate(() => document.documentElement.classList.contains('nfc-cursor-on')));
  await calm.locator('h1').hover();
  await calm.mouse.move(700, 420, { steps: 8 });
  await calm.mouse.down(); await calm.waitForTimeout(60);
  assert.equal(await litPixels(calm, '[data-nfc-fx]', { x: 0, y: 0, width: 1280, height: 860 }), 0);
  await calm.mouse.up();
  await calm.context().close();
});
await step('back buttons: public pages have a clear back button at the top, to the page you came from or else its parent', async () => {
  const nav = await newPage('back-public', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const back = nav.locator('[data-back-button]').first();
  const check = async (where) => {
    await back.waitFor();
    const box = await back.boundingBox();
    assert.ok(box.height >= 40 && box.y < 160, `${where}: the back button is ${Math.round(box.height)}px tall at y=${Math.round(box.y)}`);
  };
  // Opened directly in a new tab (from a link elsewhere, a bookmark or the installed app), each page goes to its parent.
  for (const [path, parent] of [['/contact', '/'], ['/terms', '/'], ['/privacy', '/'], ['/refunds', '/'], ['/shipping', '/'], ['/bulk-orders', '/'], ['/directory', '/'], ['/shop', '/'], ['/login', '/'], ['/signup', '/'], ['/forgot-password', '/login']]) {
    const tab = await nav.context().newPage();
    await tab.goto(`${APP}${path}`);
    const tabBack = tab.locator('[data-back-button]').first();
    await tabBack.waitFor();
    const box = await tabBack.boundingBox();
    assert.ok(box.height >= 40 && box.y < 160, `${path}: the back button is ${Math.round(box.height)}px tall at y=${Math.round(box.y)}`);
    await tabBack.click();
    await tab.waitForURL((url) => url.pathname === parent, { timeout: 15000 });
    await tab.close();
  }
  // Reached from another page of the site, it goes back there: home, shop, terms, then back twice.
  await nav.goto(APP);
  await nav.getByRole('link', { name: 'Shop', exact: true }).first().click();
  await nav.waitForURL((url) => url.pathname === '/shop', { timeout: 15000 });
  await nav.getByRole('link', { name: 'Terms' }).first().click();
  await nav.waitForURL((url) => url.pathname === '/terms', { timeout: 15000 });
  await check('terms, from the shop');
  await back.click();
  await nav.waitForURL((url) => url.pathname === '/shop', { timeout: 15000 });
  await back.click();
  await nav.waitForURL((url) => url.pathname === '/', { timeout: 15000 });
  await nav.context().close();
});
const bodyCursor = (p) => p.evaluate(() => getComputedStyle(document.body).cursor);
await step('cursor: a resting mouse keeps its arrow until the NFC cursor is drawn, and gets it back when the mouse leaves', async () => {
  const rest = await newPage('cursor-rest');
  await rest.goto(APP);
  await rest.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  // The arrow may only be hidden while the NFC cursor is drawn in its place. (Chrome can report a mouse move at the
  // pointer's resting spot after the page lays out, and then the NFC cursor rightly appears there.)
  const resting = await rest.evaluate(() => ({ cursor: getComputedStyle(document.body).cursor, drawn: document.querySelector('[data-nfc-cursor]').dataset.visible === '1' }));
  assert.ok(resting.cursor !== 'none' || resting.drawn, `the arrow vanished with no NFC cursor drawn (${JSON.stringify(resting)})`);
  await rest.mouse.move(500, 400);
  await rest.locator('[data-nfc-cursor][data-visible="1"]').waitFor();
  assert.equal(await bodyCursor(rest), 'none');
  await rest.evaluate(() => document.body.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: null })));
  await rest.locator('[data-nfc-cursor][data-visible="0"]').waitFor();
  assert.notEqual(await bodyCursor(rest), 'none', 'the arrow stayed hidden after the mouse left');
  await rest.context().close();
});
await step('cursor: a pen keeps the system pointer', async () => {
  const pen = await newPage('cursor-pen');
  await pen.goto(APP);
  await pen.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  await pen.mouse.move(500, 400);
  await pen.locator('[data-nfc-cursor][data-visible="1"]').waitFor();
  await pen.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'pen', clientX: 520, clientY: 410 })));
  await pen.locator('[data-nfc-cursor][data-visible="0"]').waitFor();
  assert.notEqual(await bodyCursor(pen), 'none', 'a pen was left with no pointer');
  await pen.context().close();
});
await step('cursor: high-contrast and more-contrast settings keep the system pointer', async () => {
  for (const options of [{ forcedColors: 'active' }, { contrast: 'more' }]) {
    const p = await newPage('cursor-contrast', options);
    await p.goto(APP);
    await p.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
    await p.mouse.move(500, 400);
    await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => document.documentElement.classList.contains('nfc-cursor-on')), false, JSON.stringify(options));
    assert.notEqual(await bodyCursor(p), 'none', JSON.stringify(options));
    await p.context().close();
  }
});
await step('cursor: it costs nothing while it shows nothing', async () => {
  const idle = (p) => p.evaluate(() => {
    const fx = document.querySelector('[data-nfc-fx]');
    return { pulse: getComputedStyle(document.querySelector('.nfc-cursor-arc')).animationName, pixels: fx.width * fx.height, shown: getComputedStyle(fx).visibility };
  });
  // A phone: nothing pulses, and the effects layer holds no picture until a touch.
  const phone = await newPage('cursor-idle-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.goto(APP);
  await phone.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  let state = await idle(phone);
  assert.equal(state.pulse, 'none', 'the arcs pulse on a phone');
  assert.ok(state.pixels <= 1 && state.shown === 'hidden', `the effects layer is held on a phone (${JSON.stringify(state)})`);
  await phone.context().close();
  // A computer: the arcs pulse only while the cursor is drawn, and a click's picture is freed once it fades.
  const desk = await newPage('cursor-idle-desk');
  await desk.goto(APP);
  await desk.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  assert.equal((await idle(desk)).pulse, 'none', 'the arcs pulse before the cursor is drawn');
  await desk.mouse.move(500, 400);
  await desk.locator('[data-nfc-cursor][data-visible="1"]').waitFor();
  assert.equal((await idle(desk)).pulse, 'nfc-arc-pulse');
  await desk.mouse.down();
  state = await idle(desk);
  await desk.mouse.up();
  assert.ok(state.pixels > 1 && state.shown === 'visible', `the click had nowhere to draw (${JSON.stringify(state)})`);
  await desk.waitForFunction(() => { const fx = document.querySelector('[data-nfc-fx]'); return fx.width * fx.height <= 1; }, null, { timeout: 5000 });
  await desk.context().close();
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) console.log(problems.map((p) => ` - ${p}`).join('\n'));
if (browserErrors.length) {
  console.log('\nBrowser errors (these fail the run):');
  for (const error of [...new Set(browserErrors)].slice(0, 30)) console.log(` - ${error}`);
}
process.exitCode = failed || browserErrors.length ? 1 : 0;
