// Makes the still pictures of the home page workflows (public/home/workflow-*.webp) from the real 3D, on a clear
// background. Run it again after changing a scene, with the site running: node e2e/workflow-stills.mjs [address] [chapter ...]
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [APP = 'http://localhost:3000', ...only] = process.argv.slice(2);
const OUT = new URL('../public/home/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 })).newPage();
// Every drawn frame is 33 ms of page time, however slowly this computer draws it, so the 3D never counts as too slow.
await page.addInitScript(() => {
  const real = window.requestAnimationFrame.bind(window);
  let at = -1;
  window.pageTime = 0;
  window.requestAnimationFrame = (callback) => real((time) => {
    if (time !== at) {
      at = time;
      window.pageTime += 33;
    }
    callback(window.pageTime);
  });
});
await page.goto(APP);
await page.locator('[data-story][data-workflows="3d"]').waitFor({ timeout: 60000 });
// Only the workflow canvas is left to see, on nothing.
await page.addStyleTag({ content: '* { background: transparent !important; } body * { visibility: hidden; } canvas[data-workflow-canvas] { visibility: visible !important; }' });
for (const id of await page.locator('[data-workflow]').evaluateAll((els) => els.map((el) => el.dataset.workflow))) {
  if (only.length && !only.includes(id)) continue;
  await page.locator(`[data-story-anchor="${id}"]`).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.locator(`canvas[data-drawn="${id}"]`).waitFor({ state: 'attached' });
  // From 3.4 to 4.7 s of its 5 s play every workflow shows its result.
  const from = await page.evaluate(() => window.pageTime);
  await page.waitForFunction((time) => window.pageTime > time, from + 3500, { timeout: 60000 });
  const png = await page.locator('canvas[data-workflow-canvas]').screenshot({ omitBackground: true });
  const webp = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.86).split(',')[1];
  }, `data:image/png;base64,${png.toString('base64')}`);
  fs.writeFileSync(`${OUT}workflow-${id}.webp`, Buffer.from(webp, 'base64'));
  console.log(`workflow-${id}.webp ${Math.round(webp.length * 0.75 / 1024)} KB`);
}
await browser.close();
