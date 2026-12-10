// Node 22+, Playwright and Chromium: node --test tests/calculator-track.browser.mjs
// Optional: PLAYWRIGHT_MODULE, CHROMIUM_PATH, CALCULATOR_TRACK_SCREENSHOTS (existing directory).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL('https://trade-reception.test/ai-website-receptionist/');
const pages = ['index.html', 'calculator.html'];
const guide = 'guide-check-website-contact-form.html';
const assets = new Set([...pages, guide, 'style.css', 'site.js', 'inter.woff2', 'favicon.svg']);
const labels = ['Website visitors per month', 'Visitors with a question who leave without asking',
  'Callbacks you turn into jobs', 'Average job value'];
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'] });
});
after(async () => browser?.close());

async function open(t, file, width, palette, script = 200) {
  const context = await browser.newContext({ viewport: { width, height: 844 },
    forcedColors: palette === 'normal' ? 'none' : 'active', colorScheme: palette === 'dark' ? 'dark' : 'light',
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  t.after(() => context.close());
  await context.route('**/*', (route) => {
    const request = route.request(), url = new URL(request.url());
    const name = url.pathname.slice(base.pathname.length);
    if (request.method() !== 'GET' || url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || !assets.has(name)) {
      return route.abort();
    }
    if (name === 'site.js' && script !== 200) return route.fulfill({ status: script });
    return route.fulfill({ path: fileURLToPath(new URL(`../${name}`, import.meta.url)) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const responses = new Map();
  page.on('response', r => responses.set(new URL(r.url()).pathname, r.status()));
  assert.equal((await page.goto(new URL(`${file}#calculator`, base).href)).status(), 200);
  assert.equal(responses.get(base.pathname + 'style.css'), 200);
  assert.equal(responses.get(base.pathname + 'site.js'), script);
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await page.evaluate(() => [innerWidth, matchMedia('(forced-colors: active)').matches,
    matchMedia('(prefers-color-scheme: dark)').matches]), [width, palette !== 'normal', palette === 'dark']);
  return page;
}

function contrast(a, b) {
  const luminance = rgb => rgb.map(n => n / 255).map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
    .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
  const values = [luminance(a), luminance(b)];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
}

async function paint(page, slider, palette, state) {
  await slider.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const rect = await slider.boundingBox();
  assert.equal(rect.height, 8, 'original input height');
  const x = Math.ceil(rect.x), y = Math.floor(rect.y), width = Math.floor(rect.x + rect.width) - x;
  assert.ok(width > 250 && x >= 0 && x + width <= page.viewportSize().width);
  const fraction = await slider.evaluate(el => (el.valueAsNumber - Number(el.min)) / (Number(el.max) - Number(el.min)));
  const png = await page.screenshot({ clip: { x, y: y - 11, width, height: 30 }, animations: 'disabled' });
  // Decode actual screenshot pixels with Chromium, with no image-package dependency.
  const { track, surround, outline, gap } = await page.evaluate(async ({ png, width }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = 30;
    const surface = canvas.getContext('2d');
    surface.drawImage(image, 0, 0);
    const row = y => {
      const { data } = surface.getImageData(0, y, width, 1);
      return Array.from({ length: width }, (_, x) => Array.from(data.slice(x * 4, x * 4 + 3)));
    };
    return { track: row(14), surround: row(1), outline: row(7), gap: row(10) };
  }, { png: png.toString('base64'), width });
  const thumb = 12 + fraction * (width - 24);
  // Check the full interior row, excluding the rounded ends and the thumb/shadow.
  const tested = track.map((_, i) => i).filter(i => i >= 8 && i < width - 8 && Math.abs(i - thumb) > 27);
  const min = Math.min(...tested.map(i => contrast(track[i], surround[i])));
  assert.ok(min >= (palette === 'normal' ? 1.12 : 3), `${state}: rail vs card away from thumb: ${min.toFixed(2)}:1`);
  // Sample the outline and gap clear of the thumb; compare with a real unfocused control.
  const i = Math.abs(thumb - width / 4) > 40 ? Math.floor(width / 4) : Math.floor(width * 3 / 4);
  return { outline: contrast(outline[i], gap[i]), gap: contrast(gap[i], surround[i]) };
}

for (const file of pages) {
  for (const width of [390, 1200]) for (const palette of ['normal', 'light', 'dark']) {
    test(`${file} at ${width}px (${palette}): keyboard sliders have a painted track`, async (t) => {
      const page = await open(t, file, width, palette);
      const sliders = page.locator('#calc').getByRole('slider');
      assert.equal(await sliders.count(), 4);
      const [visits, leave, close, job] = labels.map(name => page.getByRole('slider', { name, exact: true }));
      assert.equal(await page.locator('#r-rev').textContent(), '$7,280');
      for (let i = 0; i < 100 && !await visits.evaluate(el => el === document.activeElement); i++) {
        await page.keyboard.press('Tab');
      }
      for (const slider of [visits, leave, close, job]) {
        assert.equal(await slider.evaluate(el => el === document.activeElement), true, 'native Tab order follows the labels');
        if (slider !== close) await paint(page, slider, palette, await slider.getAttribute('id'));
        if (slider !== job) await page.keyboard.press('Tab');
      }
      await page.keyboard.press('Shift+Tab');
      assert.equal(await close.evaluate(el => el === document.activeElement), true);
      await page.keyboard.press('Home');
      assert.equal(await close.inputValue(), '0');
      assert.equal(await page.locator('#o-close').textContent(), '0%');
      assert.equal(await page.locator('#r-rev').textContent(), '$0');
      assert.match(await page.locator('#r-be').textContent(), /no finite count at a 0% close rate/);
      await paint(page, close, palette, '0%');
      for (let i = 0; i < 5; i++) await page.keyboard.press('PageUp');
      assert.equal(await close.inputValue(), '40');
      assert.equal(await page.locator('#r-rev').textContent(), '$8,320');
      const focused = await paint(page, close, palette, '40%');
      const dir = process.env.CALCULATOR_TRACK_SCREENSHOTS;
      if (dir && width === 390) await page.screenshot({ path: join(dir, `${file}-${palette}-390.png`), animations: 'disabled' });
      await page.keyboard.press('Shift+Tab');
      assert.equal(await leave.evaluate(el => el === document.activeElement), true);
      const resting = await paint(page, close, palette, '40%, unfocused');
      assert.ok(focused.outline >= 3 && focused.gap <= 1.1 && resting.outline <= 1.1,
        `separate keyboard outline: focused ${focused.outline.toFixed(2)}:1, gap ${focused.gap.toFixed(2)}:1, resting ${resting.outline.toFixed(2)}:1`);
      await page.keyboard.press('Tab');
      await page.keyboard.press('End');
      assert.equal(await close.inputValue(), '80');
      assert.equal(await page.locator('#o-close').textContent(), '80%');
      assert.equal(await page.locator('#r-rev').textContent(), '$16,640');
      await paint(page, close, palette, '80%');
    });
  }
  test(`${file}: unavailable script keeps results and rails hidden and offers the guide`, async (t) => {
    const page = await open(t, file, 390, 'dark', 503);
    assert.equal(await page.locator('#calc').isVisible(), false);
    const link = page.locator('#calculator').getByRole('link', { name: /website contact form reaches your inbox/ });
    assert.equal(await link.isVisible(), true);
    await link.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(new URL(guide, base).href);
  });
}
