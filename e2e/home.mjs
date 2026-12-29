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
// ONLY='buyer|clear of' runs just the steps whose names match, while working on them.
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
let passed = 0;
let failed = 0;
const problems = [];
async function step(name, fn) {
  if (only && !only.test(name)) return;
  const started = Date.now();
  try {
    await fn();
    passed += 1;
    console.log(`  ok   ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    failed += 1;
    problems.push(`${name}: ${error.message.split('\n')[0]}`);
    console.log(`  FAIL ${name}\n       ${error.message.split('\n').slice(0, 14).join('\n       ')}`);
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
// The first six have a drawn still picture for devices without 3D; the later ones show their icon there.
const CHAPTERS = ['contact', 'catalog', 'leads', 'pay', 'workspace', 'search'];
const LATER_CHAPTERS = ['location', 'network', 'notes', 'vault', 'security', 'standee'];
const page = await newPage('desktop');

await step('home: a new visitor is offered the card first, then how it works; the badge, the nav and no setup warning', async () => {
  await page.goto(APP);
  const hero = page.locator('[data-story-anchor="hero"]');
  assert.deepEqual(await hero.getByRole('link').evaluateAll((els) => els.map((el) => [el.textContent.trim(), el.getAttribute('href')])), [
    ['Buy card', '/shop'],
    ['Request card', '/request'],
    ['See how it works', '#how-it-works'],
  ]);
  await page.getByText('SHREE GROUPS • VELOX ECOSYSTEM').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Buy card', exact: true }).first().getAttribute('href'), '/shop');
  assert.equal(await page.getByText('Platform setup needed').count(), 0);
});

await step('home: twelve story steps in order, a closing band, and nothing written for developers or members only', async () => {
  const anchors = await page.locator('[data-story-anchor]').evaluateAll((els) => els.map((el) => el.dataset.storyAnchor));
  assert.deepEqual(anchors, ['hero', ...CHAPTERS, ...LATER_CHAPTERS]);
  assert.deepEqual(await page.locator('article[data-story-anchor] h2').allTextContents(), [
    'One tap, full introduction',
    'Catalogs & product photos',
    'Receive their details too',
    'Instant UPI & Velox Pay wallets',
    'Your own private workspace',
    'Search & A–Z Connections',
    'Live Location & Multi-Stop Routes',
    'Velox Network & Direct Messages',
    'Voice-Typed Meeting Notes',
    'Encrypted Government ID Vault',
    'NFC-Only Gate & Password Lock',
    'QR Standees, Passport & 3D Globe',
  ]);
  const closing = page.getByRole('region', { name: 'Ready for your first tap?' });
  assert.equal(await closing.getByRole('link', { name: 'Buy card' }).getAttribute('href'), '/shop');
  assert.equal(await closing.getByRole('link', { name: 'Request card' }).getAttribute('href'), '/request');
  assert.equal(await closing.getByRole('link', { name: 'Ask for a quote' }).getAttribute('href'), '/bulk-orders');
  const words = await page.locator('body').innerText();
  for (const inside of ['Velox Gravity', 'npm run', 'velox-gravity', 'system prompt', 'NTAG', 'Supabase', 'For members']) {
    assert.ok(!words.toLowerCase().includes(inside.toLowerCase()), `the home page still says "${inside}"`);
  }
  for (const tool of ['/pos', '/admin/encode']) assert.equal(await page.locator(`a[href="${tool}"]`).count(), 0, `${tool} is a member tool; it belongs in the dashboard`);
});

await step('home: before the closing band a buyer sees the card, three steps and quick answers; with the shop closed no price is made up', async () => {
  for (const [who, options] of [['buyer-computer', {}], ['buyer-tablet', { viewport: { width: 768, height: 1024 } }], ['buyer-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const buyer = await newPage(who, options);
    await buyer.goto(APP);
    const card = buyer.getByRole('region', { name: 'The card' });
    await card.getByText('The card shop opens soon').waitFor();
    assert.equal(await card.getByRole('link', { name: 'Ask for a quote' }).getAttribute('href'), '/bulk-orders');
    assert.ok(!(await card.innerText()).includes('₹'), 'a closed shop shows a price');
    // The lines on the drawn card need room between them, or it reads as one block.
    const [brand, owner] = [await card.getByText('CONNECT', { exact: true }).boundingBox(), await card.getByText('M. Shree', { exact: true }).boundingBox()];
    assert.ok(owner.y - (brand.y + brand.height) >= 16, `${who}: only ${Math.round(owner.y - (brand.y + brand.height))}px between the lines on the card`);
    const how = buyer.getByRole('region', { name: 'How it works' });
    assert.deepEqual(await how.locator('ol > li h3').allTextContents(), ['Submit your details', 'We approve & encode', 'Tap & share']);
    const answers = buyer.getByRole('region', { name: 'Quick answers' });
    assert.deepEqual(await answers.locator('dt').allTextContents(), [
      'Does it work with iPhone and Android?',
      'Does the person I share with need an app?',
      'What if I lose my card?',
    ]);
    const tops = await buyer.evaluate(() => ['[data-story]', '#how-it-works', '[data-closing]'].map((s) => document.querySelector(s).getBoundingClientRect().top));
    assert.ok(tops[0] < tops[1] && tops[1] < tops[2], `out of order: ${tops}`);
    await buyer.getByRole('link', { name: 'See how it works' }).click();
    await buyer.waitForFunction(() => { const { top } = document.querySelector('#how-it-works').getBoundingClientRect(); return top >= 0 && top < window.innerHeight / 2; }, null, { timeout: 10000 });
    assert.equal(await buyer.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    await how.scrollIntoViewIfNeeded();
    await shot(buyer, `home-${who}`, false);
    await buyer.context().close();
  }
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
    assert.ok(alphas.length === 12 && alphas.every((a) => a >= 0.7), `story panels are see-through: ${alphas}`);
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
    await trip.getByRole('link', { name: 'Buy card', exact: true }).first().click();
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

// ---- the 3D workflows under the chapters' texts
const centre = (page, id) => page.locator(`[data-story-anchor="${id}"]`).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

// A home page where every drawn frame is 33 ms of page time, however slowly this computer draws it, so the 3D never
// counts as too slow. `frames` waits until that many more are drawn.
async function steadyHome(who, options) {
  const page = await newPage(who, options);
  await page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    let at = -1;
    window.steadyFrames = 0;
    window.requestAnimationFrame = (callback) => real((time) => {
      if (time !== at) {
        at = time;
        window.steadyFrames += 1;
      }
      callback(window.steadyFrames * 33);
    });
  });
  await page.goto(APP);
  await page.locator('[data-story][data-workflows="3d"]').waitFor({ timeout: 30000 });
  const frames = async (count) => {
    const from = await page.evaluate(() => window.steadyFrames);
    await page.waitForFunction((last) => window.steadyFrames >= last, from + count, { timeout: 60000 });
  };
  return { page, frames };
}

// How many pixels of `clip` are lit, and how many changed since `before` (an earlier result).
async function pixels(page, clip, before) {
  const png = (await page.screenshot({ clip })).toString('base64');
  const data = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { data: rgba } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return Array.from({ length: rgba.length / 4 }, (_, i) => rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]);
  }, `data:image/png;base64,${png}`);
  return { data, lit: data.filter((v) => v > 180).length, changed: before ? data.filter((v, i) => Math.abs(v - before.data[i]) > 60).length : 0 };
}

await step('home: every text is clear of the phone beside it, the menu and its own workflow, on phones, tablets and computers', async () => {
  const sizes = [[320, 568], [375, 560], [390, 844], [667, 375], [700, 900], [768, 1024], [820, 1180], [844, 390], [960, 900], [1024, 700], [1366, 650], [1440, 900]];
  await Promise.all([0, 1, 2].map(async (lane) => {
    for (const [width, height] of sizes.filter((_, i) => i % 3 === lane)) {
      const view = await newPage(`slots-${width}`, { viewport: { width, height }, reducedMotion: 'reduce' });
      await view.goto(APP);
      const at = `at ${width}×${height}`;
      // From 768 px the text and the phone stand side by side. A screen lower than 480 px has no room for a workflow.
      const [wide, low] = [width >= 768, height < 480];
      assert.deepEqual(await view.locator('[data-workflow]').evaluateAll((els) => els.map((el) => el.dataset.workflow)), [...CHAPTERS, ...LATER_CHAPTERS]);
      for (const id of [...CHAPTERS, ...LATER_CHAPTERS]) {
        await centre(view, id);
        const seen = await view.evaluate((chapter) => {
          const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
          return {
            slot: box(document.querySelector(`[data-workflow="${chapter}"]`)),
            card: box(document.querySelector(`[data-story-anchor="${chapter}"] [data-story-card]`)),
            cards: Array.from(document.querySelectorAll('[data-story-card]'), box),
            stage: box(document.querySelector('[data-home-stage]')),
            menu: box(document.querySelector('nav')).bottom,
            story: box(document.querySelector('[data-story]')).bottom,
            page: document.documentElement.clientWidth,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            still: (() => { const img = document.querySelector(`[data-workflow="${chapter}"] img`); return img && Number(img.getAttribute('width')) / Number(img.getAttribute('height')); })(),
          };
        }, id);
        assert.ok(seen.overflow <= 0, `${id} makes the page scroll sideways ${at}`);
        if (wide) {
          assert.ok(seen.card.right <= seen.stage.left, `the text of ${id} covers ${Math.round(seen.card.right - seen.stage.left)}px of the phone's side ${at}`);
          assert.ok(seen.card.top >= seen.menu, `the text of ${id} is under the menu ${at}`);
        } else {
          assert.ok(Math.abs(seen.card.left - (seen.page - seen.card.right)) <= 1, `the text of ${id} is not centred over the phone ${at}`);
        }
        if (low) {
          assert.equal(seen.slot.height, 0, `${id} squeezes a workflow in ${at}`);
          continue;
        }
        assert.ok(seen.slot.height >= 100, `${id} has only ${seen.slot.height}px ${at}`);
        assert.ok(seen.slot.top >= seen.card.bottom, `${id} starts above the end of its text ${at}`);
        assert.ok(seen.cards.every((card) => card.bottom <= seen.slot.top || card.top >= seen.slot.bottom), `${id} runs into a text ${at}`);
        // It belongs to its text: right under it, and wide rather than tall, because height would only add empty room above it.
        assert.ok(seen.slot.top - seen.card.bottom <= 16, `${id} starts ${Math.round(seen.slot.top - seen.card.bottom)}px under its text ${at}`);
        if (wide) assert.ok(seen.slot.width / seen.slot.height >= 1.72, `${id} is ${Math.round(seen.slot.width)}×${Math.round(seen.slot.height)}: too tall ${at}`);
        if (width === 1440 && seen.still) assert.ok(Math.abs(seen.slot.width / seen.slot.height - seen.still) <= 0.03, `the still picture of ${id} has another shape than its 3D`);
        assert.ok(seen.slot.bottom <= seen.story + 0.5, `${id} runs ${Math.round(seen.slot.bottom - seen.story)}px into the next section ${at}`);
        // The products beside the big phone reach left to about 58.5% of the page.
        assert.ok(seen.slot.left >= -0.5 && seen.slot.right <= seen.page * (wide ? 0.58 : 1) + 0.5, `${id} reaches ${Math.round(seen.slot.right)}px ${at}`);
      }
      await view.context().close();
    }
  }));
});

await step('workflows: under every text its own 3D workflow plays, in its place, on a phone and on a computer', async () => {
  const screens = [
    ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
    ['computer', { viewport: { width: 1440, height: 900 } }],
  ];
  await Promise.all(screens.map(async ([name, options]) => {
    const { page: view, frames } = await steadyHome(`workflows-${name}`, options);
    for (const id of CHAPTERS) {
      await centre(view, id);
      await view.locator(`canvas[data-drawn="${id}"]`).waitFor({ state: 'attached', timeout: 30000 });
      await frames(30);
      const canvas = view.locator('canvas[data-workflow-canvas]');
      const [place, slot] = [await canvas.boundingBox(), await view.locator(`[data-workflow="${id}"]`).boundingBox()];
      for (const side of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(place[side] - slot[side]) <= 1.5, `${name} ${id}: ${side} is ${place[side]}, its space ${slot[side]}`);
      assert.equal(await canvas.evaluate((el) => getComputedStyle(el).opacity), '1');
      const first = await pixels(view, slot);
      assert.ok(first.lit > first.data.length * 0.03, `${name} ${id}: only ${first.lit} lit pixels`);
      await frames(20);
      const later = await pixels(view, slot, first);
      assert.ok(later.changed > 150, `${name} ${id}: nothing moves (${later.changed} pixels changed)`);
      await shot(view, `workflow-${name}-${id}`, false);
    }
    // Back at the top there is nothing to draw.
    await view.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await view.waitForFunction(() => Number(document.querySelector('canvas[data-workflow-canvas]').style.opacity) === 0, null, { timeout: 15000 });
    await view.context().close();
  }));
});

await step('workflows: with reduce motion each space shows a still picture, also when it is turned on while the page is open', async () => {
  const calm = await newPage('workflow-stills', { reducedMotion: 'reduce' });
  await calm.goto(APP);
  const { page: live } = await steadyHome('workflow-calmed');
  assert.equal(await live.locator('[data-workflow] img:visible').count(), 0, 'pictures show under the 3D');
  await live.emulateMedia({ reducedMotion: 'reduce' });
  for (const view of [calm, live]) {
    await view.locator('[data-story][data-workflows="still"]').waitFor();
    for (const id of CHAPTERS) {
      await centre(view, id);
      const picture = view.locator(`[data-workflow="${id}"] img`);
      await picture.waitFor();
      await view.waitForFunction((el) => el.complete && el.naturalWidth > 600, await picture.elementHandle());
      assert.equal(await picture.getAttribute('alt'), '');
    }
    assert.equal(await view.locator('canvas[data-workflow-canvas]:visible').count(), 0);
    await view.context().close();
  }
});

await step('workflows: a device too slow for both keeps the big 3D phone and gets still pictures; if that is still too slow, the phone goes still too', async () => {
  for (const staysSlow of [false, true]) {
    const slow = await newPage(`slow-${staysSlow}`, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    // Page time: 16 ms a frame until the workflows are on, because a device that is too slow before they load goes
    // still at once. Then 60 ms (16 frames a second) while they are on, and 16 ms again unless the device stays slow.
    await slow.addInitScript((always) => {
      const real = window.requestAnimationFrame.bind(window);
      let now = 0;
      let at = -1;
      let loaded = false;
      window.requestAnimationFrame = (callback) => real((time) => {
        if (time !== at) {
          at = time;
          loaded ||= Boolean(document.querySelector('[data-workflows="3d"]'));
          now += loaded && (always || !document.querySelector('[data-workflows="still"]')) ? 60 : 16;
        }
        callback(now);
      });
    }, staysSlow);
    await slow.goto(APP);
    await slow.locator('[data-story][data-workflows="3d"]').waitFor({ timeout: 30000 });
    await slow.locator('[data-story][data-workflows="still"]').waitFor({ timeout: 30000 });
    const stage = slow.locator('[data-home-stage]');
    assert.equal(await stage.getAttribute('data-state'), '3d', 'the big phone went before the workflows');
    if (staysSlow) await slow.locator('[data-home-stage][data-state="still"][data-fallback="slow"]').waitFor({ timeout: 30000 });
    else {
      await slow.waitForTimeout(6000);
      assert.equal(await stage.getAttribute('data-state'), '3d', 'the big phone went although it now runs smoothly');
    }
    await slow.context().close();
  }
});

/** Counts the taps heard on a page (each one plays three tones), and keeps its sound players to look at. */
const listen = (page) => page.evaluate(() => {
  window.players = [];
  window.AudioContext = class extends window.AudioContext {
    constructor(...options) {
      super(...options);
      window.players.push(this);
    }
  };
  window.tones = 0;
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...when) {
    window.tones += 1;
    return start.apply(this, when);
  };
});
const tones = (page) => page.evaluate(() => window.tones);

await step('tap sound: silent until the visitor clicks, then heard each time the card touches; the button turns it off, and it stays off', async () => {
  const { page: view, frames } = await steadyHome('tap-sound');
  await listen(view);
  const waiting = view.getByRole('button', { name: 'Turn on sound' });
  await waiting.waitFor();
  // A whole loop is 218 frames.
  await frames(225);
  assert.equal(await tones(view), 0, 'a sound before the visitor did anything');
  await view.getByRole('heading', { level: 1 }).click();
  const off = view.getByRole('button', { name: 'Turn off sound' });
  await off.waitFor();
  await view.waitForFunction(() => window.tones === 3, null, { timeout: 40000 });
  await view.waitForFunction(() => window.tones === 6, null, { timeout: 40000 });
  await shot(view, 'tap-sound-on', false);
  await off.click();
  await waiting.waitFor();
  const heard = await tones(view);
  await view.getByRole('heading', { level: 1 }).click();
  await frames(225);
  assert.equal(await tones(view), heard, 'a sound after it was turned off');
  // Moving around the site and coming back keeps it off, also after another click.
  await view.locator('[data-story-anchor="hero"]').getByRole('link', { name: 'Buy card' }).click();
  await view.waitForURL('**/shop');
  await view.goBack();
  await view.locator('[data-tap-sound="off"]').waitFor({ timeout: 30000 });
  await view.getByRole('heading', { level: 1 }).click();
  await view.waitForTimeout(700);
  assert.equal(await view.locator('[data-tap-sound]').getAttribute('data-tap-sound'), 'off');
  // The button itself brings it back, and is heard at once.
  const before = await tones(view);
  await waiting.click();
  await view.waitForFunction((n) => window.tones >= n + 3, before, { timeout: 5000 });
  await view.context().close();
});

await step('tap sound: it lets go of the speaker while the tab is hidden, comes back with it, and ends when the 3D does', async () => {
  const { page: view } = await steadyHome('tap-sound-hidden');
  await listen(view);
  await view.getByRole('button', { name: 'Turn on sound' }).click();
  await view.getByRole('button', { name: 'Turn off sound' }).waitFor();
  const player = (state) => view.waitForFunction((wanted) => window.players.length === 1 && window.players[0].state === wanted, state, { timeout: 10000 });
  await player('running');
  const hide = (hidden) => view.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await player('suspended');
  await hide(false);
  await player('running');
  const heard = await tones(view);
  await view.waitForFunction((n) => window.tones >= n + 3, heard, { timeout: 40000 });
  await view.emulateMedia({ reducedMotion: 'reduce' });
  await view.locator('[data-home-stage][data-state="still"]').waitFor();
  await player('closed');
  await view.context().close();
});

await step('tap sound: on a phone it is heard in the contact and payment workflows, not in the others; the button is easy to hit; without 3D there is none', async () => {
  const { page: view, frames } = await steadyHome('tap-sound-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await listen(view);
  for (const id of ['catalog', 'contact', 'pay']) {
    await centre(view, id);
    const button = view.locator('[data-tap-sound]');
    if (id === 'catalog') {
      const box = await button.boundingBox();
      assert.ok(box.height >= 44 && box.width >= 44 && box.x >= 0 && box.x + box.width <= 390 && box.y >= 0, `the button is ${JSON.stringify(box)}`);
      await shot(view, 'tap-sound-phone', false);
      // Touching the text is enough, also where the phone sends no click for it (as iPhones do).
      await view.evaluate(() => document.addEventListener('click', (event) => event.stopImmediatePropagation(), { capture: true, once: true }));
      await view.locator('[data-story-anchor="catalog"] h2').tap();
      await view.getByRole('button', { name: 'Turn off sound' }).waitFor();
    }
    await view.locator(`canvas[data-drawn="${id}"]`).waitFor({ state: 'attached', timeout: 30000 });
    // Let anything already on its way be heard first, then listen to a whole play (152 frames).
    await frames(40);
    const before = await tones(view);
    await frames(160);
    const heard = (await tones(view)) - before;
    if (id === 'catalog') assert.equal(heard, 0, 'a sound where no card touches anything');
    else assert.ok(heard >= 3 && heard <= 6, `${id}: ${heard} tones in one play`);
  }
  await view.context().close();
  const calm = await newPage('tap-sound-calm', { reducedMotion: 'reduce' });
  await calm.goto(APP);
  await calm.locator('[data-home-stage][data-state="still"]').waitFor();
  assert.equal(await calm.locator('[data-tap-sound]').count(), 0);
  await calm.context().close();
});

await step('cursor: on a computer the NFC cursor replaces the arrow and locks onto links', async () => {
  await page.goto(APP);
  await page.locator('[data-nfc-cursor][data-ready="1"]').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('nfc-cursor-on')));
  await page.mouse.move(640, 430);
  await page.locator('[data-nfc-cursor][data-visible="1"]').waitFor();
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).cursor), 'none');
  await page.getByRole('link', { name: 'Buy card', exact: true }).first().hover();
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
  await nav.getByRole('link', { name: 'Buy card', exact: true }).first().click();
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
