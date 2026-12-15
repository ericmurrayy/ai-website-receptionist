// Run with Node 22 and Playwright. Simulate both sites without sending a request.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL('https://assistant.test/ai-website-receptionist/');
const setup = 'https://yesonemode.com/start?plan=pro';
const pages = ['index.html', 'try.html', 'calculator.html', 'contact.html'];
const files = new Set([...pages, 'site.js', 'voice-line.js', 'style.css', 'inter.woff2', 'favicon.svg']);
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
  });
});
after(() => browser?.close());

for (const [width, enabled] of [[320, true], [390, true], [1366, true], [390, false]]) {
  test('Website Assistant to Pro with a private, separate inquiry at ' + width + 'px, JS ' + enabled, async t => {
    const context = await browser.newContext({
      viewport: { width, height: 810 }, javaScriptEnabled: enabled,
      serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    t.after(() => context.close());
    const transitions = [], unexpected = [];
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      const file = url.pathname.slice(base.pathname.length);
      if (request.method() === 'GET' && url.origin === base.origin &&
          url.pathname.startsWith(base.pathname) && files.has(file)) {
        return route.fulfill({ path: fileURLToPath(new URL('../' + file, import.meta.url)) });
      }
      if (request.isNavigationRequest() && url.href === setup) {
        transitions.push([request.method(), request.headers().referer, request.postData()]);
        return route.fulfill({ contentType: 'text/html', body: '<h1>Plan review fixture</h1>' });
      }
      if (request.resourceType() !== 'image' && request.resourceType() !== 'media') {
        unexpected.push(request.method() + ' ' + url.origin);
      }
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => unexpected.push(error.message));

    for (const file of pages) {
      await page.goto(new URL(file + '?private=fixture#sample', base).href);
      const link = page.getByRole('link', { name: 'Set up OneMode Pro', exact: true });
      assert.equal(await link.count(), 1, file);
      assert.equal(await link.getAttribute('href'), setup);
      assert.equal(await link.getAttribute('referrerpolicy'), 'no-referrer');
      assert.equal(await link.locator('xpath=ancestor::form').count(), 0);
      assert.match(await page.locator('main').innerText(), /\$299/);
      if (file === 'contact.html') {
        await page.locator('#contact-name').fill('Sample Person');
        await page.locator('#contact-message').fill('Fixture only');
        assert.equal(await page.locator('[name=callback_consent]').isChecked(), false);
        assert.ok(await page.getByRole('button', {name:'Send my inquiry'}).isVisible());
      } else {
        assert.ok(await page.locator('main a[href="contact.html"]').count() > 0, file);
      }
      if (enabled && file === 'try.html') await page.locator('#demo-text').fill('Sample question');
      if (enabled && file === 'calculator.html') await page.locator('#c-job').press('ArrowRight');
      await link.evaluate(a => a.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const box = await link.boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1 && box.height >= 44, file);
      assert.ok(await link.evaluate(a => {
        const r = a.getBoundingClientRect();
        return a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }), 'a sticky control must not cover ' + file);
      if (process.env.PRO_ENTRY_SCREENSHOTS && enabled) {
        await page.screenshot({path: join(process.env.PRO_ENTRY_SCREENSHOTS, file + '-' + width + '.png')});
      }
      await Promise.all([page.waitForURL(setup), link.click()]);
      assert.equal(page.url(), setup);
    }
    assert.deepEqual(transitions, pages.map(() => ['GET', undefined, null]));
    assert.deepEqual(unexpected, []);
  });
}
