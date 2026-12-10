// Run with Node 22+ and installed Playwright/Chromium: node --test tests/home-calculator.browser.mjs
// Override local installs with PLAYWRIGHT_MODULE and CHROMIUM_PATH as needed.
// HOME_CALCULATOR_SCREENSHOTS can point to an existing directory for optional phone views.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL('https://trade-reception.test/ai-website-receptionist/');
const guideFile = 'guide-check-website-contact-form.html';
const assets = new Set(['index.html', guideFile, 'style.css', 'site.js', 'inter.woff2', 'favicon.svg']);
const guideName = /website contact form reaches your inbox/;

async function home(t, { script = 200, width = 390 } = {}) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
  });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width, height: 844 },
    javaScriptEnabled: script !== 'disabled',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  await context.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const file = url.pathname.slice(base.pathname.length);
    if (request.method() !== 'GET' || url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || !assets.has(file)) {
      return route.abort();
    }
    if (file === 'site.js' && script === 503) return route.fulfill({ status: 503 });
    return route.fulfill({ path: fileURLToPath(new URL(`../${file}`, import.meta.url)) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const responses = new Map();
  page.on('response', (response) => responses.set(new URL(response.url()).pathname, response.status()));
  const response = await page.goto(new URL('index.html#calculator', base).href);
  assert.equal(response.status(), 200, 'real Home HTML served');
  assert.equal(responses.get(base.pathname + 'style.css'), 200, 'real stylesheet served');
  assert.equal(responses.get(base.pathname + 'site.js'), script === 'disabled' ? undefined : script);
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  assert.equal(await page.evaluate(() => innerWidth), width);
  return page;
}

async function capture(page, target, name) {
  const dir = process.env.HOME_CALCULATOR_SCREENSHOTS;
  if (!dir || page.viewportSize().width !== 390) return;
  await target.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(dir, `${name}-390.png`), animations: 'disabled' });
}

async function checkUnavailable(page, screenshot) {
  const section = page.locator('#calculator');
  assert.equal(await section.locator('.tool-out').isVisible(), false, 'unavailable calculator must not display a result');
  assert.equal(await section.getByText('The sliders start with example values', { exact: false }).isVisible(), false);
  for (const slider of await section.locator('input[type=range]').all()) {
    assert.equal(await slider.isVisible(), false, 'unavailable calculator must not display sliders');
  }
  const ax = await section.ariaSnapshot();
  assert.doesNotMatch(ax, /\bslider\b|Estimated gross job revenue|\$0\b/i);
  const guide = section.getByRole('link', { name: guideName });
  assert.equal(await guide.isVisible(), true, 'the guide is a visible and accessible link');
  assert.equal(await guide.getAttribute('href'), guideFile);
  await guide.focus();
  await capture(page, section, screenshot);
  await page.keyboard.press('Enter');
  await page.waitForURL(new URL(guideFile, base).href);
  assert.equal(await page.getByRole('heading', { level: 1, name: 'Is your website contact form reaching your business?' }).isVisible(), true);
}

for (const width of [390, 1200]) {
  test(`${width}px: Home offers the guide instead of an estimate when the shared script returns 503`, async (t) => {
    await checkUnavailable(await home(t, { script: 503, width }), 'unavailable-503');
  });

  test(`${width}px: Home offers the guide instead of an estimate with JavaScript disabled`, async (t) => {
    await checkUnavailable(await home(t, { script: 'disabled', width }), 'unavailable-no-js');
  });

  test(`${width}px: Home renders the example and keyboard changes, including a real zero`, async (t) => {
    const page = await home(t, { width });
    const section = page.locator('#calculator');
    const sliders = section.getByRole('slider');
    const visits = section.getByRole('slider', { name: 'Website visitors per month' });
    const result = section.locator('#r-rev');
    assert.equal(await sliders.count(), 4);
    assert.deepEqual(await sliders.evaluateAll((nodes) => nodes.map((slider) => slider.value)), ['800', '4', '35', '650']);
    assert.equal(await section.getByRole('link', { name: guideName }).count(), 0, 'fallback is not exposed on success');
    assert.equal(await section.getByText('The sliders start with example values', { exact: false }).isVisible(), true);
    assert.equal(await result.isVisible(), true);
    assert.equal(await result.textContent(), '$7,280');
    assert.match(await section.ariaSnapshot(), /\$7,280/);
    assert.equal(await section.getByText('Gross revenue is not profit, break-even, or a guarantee.', { exact: false }).isVisible(), true);
    assert.equal(await section.getByRole('link', { name: 'Ask about website chat' }).getAttribute('href'), 'contact.html');
    await capture(page, section.locator('.tool-out'), 'working-default');

    await visits.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await visits.inputValue(), '850');
    assert.equal(await visits.evaluate((slider) => slider === document.activeElement), true);
    assert.equal(await result.textContent(), '$7,735');

    await page.keyboard.press('Home');
    assert.equal(await visits.inputValue(), '0');
    assert.equal(await visits.evaluate((slider) => slider === document.activeElement), true);
    assert.equal(await result.isVisible(), true);
    assert.equal(await result.textContent(), '$0');
    assert.match(await section.ariaSnapshot(), /\$0\b/);
    assert.equal(await section.getByRole('link', { name: guideName }).count(), 0, 'valid zero is not an error');
  });
}
