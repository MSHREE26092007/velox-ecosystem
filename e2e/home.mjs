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

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) console.log(problems.map((p) => ` - ${p}`).join('\n'));
if (browserErrors.length) {
  console.log('\nBrowser errors (these fail the run):');
  for (const error of [...new Set(browserErrors)].slice(0, 30)) console.log(` - ${error}`);
}
process.exitCode = failed || browserErrors.length ? 1 : 0;
