// Node 22+ with Playwright and Chromium. Run offline with:
// unshare -Urn node --test tests/contact-plan.browser.mjs
// Optional: PLAYWRIGHT_MODULE, CHROMIUM_PATH, CONTACT_SCREENSHOTS (existing directory).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('https://website-assistant.test/ai-website-receptionist/');
const files = new Set(['contact.html', 'style.css', 'site.js', 'voice-line.js', 'inter.woff2', 'favicon.svg']);
const placeholder = { index: 0, label: 'Choose a plan', entries: [''] };
const monthly = { index: 1, label: 'Monthly', entries: ['monthly'] };
const question = { index: 2, label: 'Just a question', entries: ['question'] };

for (const width of [390, 1200]) {
  test(`${width}px Contact: retired plan links behave like no prefill`, async () => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
    });
    try {
      const context = await browser.newContext({
        viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block',
      });
      const writes = [];
      await context.route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const file = url.pathname.slice(root.pathname.length);
        if (request.method() !== 'GET') writes.push(request.method());
        if (request.method() !== 'GET' || url.origin !== root.origin ||
            !url.pathname.startsWith(root.pathname) || !files.has(file)) return route.abort();
        return route.fulfill({ path: fileURLToPath(new URL(`../${file}`, import.meta.url)) });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const form = page.locator('#intake');
      const plan = form.locator('#contact-plan');
      const readPlan = () => plan.evaluate((el) => ({
        index: el.selectedIndex,
        label: el.selectedOptions[0]?.textContent ?? null,
        entries: new FormData(el.form).getAll('plan'),
      }));
      const open = async (query = '') => {
        const responses = new Map();
        const record = (response) => responses.set(new URL(response.url()).pathname, response.status());
        page.on('response', record);
        try {
          assert.equal((await page.goto(new URL(`contact.html${query}`, root).href)).status(), 200);
          for (const asset of ['style.css', 'site.js', 'voice-line.js']) {
            assert.equal(responses.get(root.pathname + asset), 200, `${asset} loaded from the checkout`);
          }
        } finally {
          page.off('response', record);
        }
        await plan.waitFor({ state: 'visible' });
        assert.equal(await page.evaluate(() => innerWidth), width);
      };

      for (const [query, expected] of [
        ['?plan=monthly', monthly],
        ['?plan=unknown', placeholder],
        ['?plan=question', placeholder],
        ['?plan=monthly&plan=annual', placeholder],
        ['?plan=annual&plan=monthly', placeholder],
        ['?plan=monthly&plan=monthly', placeholder],
      ]) {
        await open(query);
        assert.deepEqual(await readPlan(), expected, query);
      }

      await open();
      const noPrefill = await readPlan();
      assert.deepEqual(noPrefill, placeholder, 'the default option contributes one empty plan entry');
      await plan.focus();
      await page.keyboard.press('ArrowDown');
      assert.deepEqual(await readPlan(), monthly, 'Monthly is still selectable with the keyboard');
      await page.keyboard.press('ArrowDown');
      assert.deepEqual(await readPlan(), question, 'Just a question is still selectable with the keyboard');
      await page.keyboard.press('Home');
      assert.deepEqual(await readPlan(), placeholder, 'the keyboard can clear an optional choice');

      const valid = () => form.evaluate((el) => el.checkValidity());
      const entries = () => form.evaluate((el) => Array.from(new FormData(el)));
      const fields = {
        name: 'Demo Sample', email: 'demo@example.invalid', message: 'What does the demo show?',
      };
      assert.equal(await valid(), false, 'required fields cannot be empty');
      await form.locator('[name="name"]').fill('   ');
      await form.locator('[name="email"]').fill(fields.email);
      await form.locator('[name="message"]').fill(fields.message);
      assert.equal(await valid(), false, 'whitespace-only name does not pass validation');
      await form.locator('[name="name"]').fill(fields.name);
      assert.equal(await valid(), true, 'plan and phone are both optional without callback consent');
      const noCallback = await entries();
      assert.deepEqual(noCallback.filter(([key]) => !key.startsWith('_')), [
        ['plan', ''], ['name', fields.name], ['email', fields.email], ['business', ''], ['phone', ''],
        ['best_time', ''], ['website', ''], ['trade', ''], ['message', fields.message],
      ]);
      const consent = form.locator('[name="callback_consent"]');
      await consent.press('Space');
      assert.equal(await valid(), false, 'opting in requires a phone number');
      await form.locator('[name="phone"]').fill('202-555-0117');
      assert.equal(await valid(), true, 'fictional valid number satisfies callback validation');
      const withCallback = await entries();
      assert.deepEqual(withCallback.filter(([key]) => key === 'callback_consent'),
        [['callback_consent', 'yes - visitor asked for a callback']]);
      assert.deepEqual(withCallback.filter(([key]) => key === 'phone'), [['phone', '202-555-0117']]);
      assert.equal(await form.getAttribute('method'), 'POST');
      assert.equal(new URL(await form.getAttribute('action')).origin, 'https://formsubmit.co');

      await open('?plan=annual');
      if (width === 390 && process.env.CONTACT_SCREENSHOTS) {
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        await plan.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.screenshot({ path: join(process.env.CONTACT_SCREENSHOTS, 'contact-annual-390.png'), animations: 'disabled' });
      }
      assert.deepEqual(errors, [], 'no uncaught browser errors');
      assert.deepEqual(writes, [], 'FormData inspection only; no submission attempted');
      assert.deepEqual(await readPlan(), noPrefill, 'an old annual bookmark must show Choose a plan and include one empty plan entry');
    } finally {
      await browser.close();
    }
  });
}
