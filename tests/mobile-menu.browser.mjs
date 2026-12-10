// Run with Node 22+ and Playwright/Chromium: node --test tests/mobile-menu.browser.mjs
// PLAYWRIGHT_MODULE and CHROMIUM_PATH can point at existing local installations.
// MENU_SCREENSHOTS can point at a directory for optional phone-width captures.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://trade-reception.test';
const prefix = '/ai-website-receptionist/';
const url = (file) => origin + prefix + file;
const menu = '.mnav';
const summary = `${menu} summary`;
const breadcrumb = '.crumbs a';
const links = ['How it works', 'Try it', 'Industries', 'Pricing', 'Guides', 'Contact us'];
const destinations = ['product.html', 'try.html', 'index.html#industries', 'pricing.html', 'guides.html', 'contact.html'];
const files = new Set(['pricing.html', 'index.html', 'product.html', 'style.css', 'site.js', 'inter.woff2', 'favicon.svg']);

async function fixture(t, { width = 390, hasTouch = false } = {}) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
  });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch, serviceWorkers: 'block' });
  await context.route('**/*', (route) => {
    const request = route.request();
    const { origin: requestedOrigin, pathname } = new URL(request.url());
    const file = pathname.slice(prefix.length);
    if (request.method() !== 'GET' || requestedOrigin !== origin || !pathname.startsWith(prefix) || !files.has(file)) {
      return route.abort();
    }
    return route.fulfill({ path: fileURLToPath(new URL(`../${file}`, import.meta.url)) });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'no uncaught errors in the page'));
  const stylesheet = page.waitForResponse((response) => new URL(response.url()).pathname === prefix + 'style.css');
  const script = page.waitForResponse((response) => new URL(response.url()).pathname === prefix + 'site.js');
  await page.goto(url('pricing.html'));
  assert.ok((await stylesheet).ok(), 'real stylesheet loaded');
  assert.ok((await script).ok(), 'real shared script loaded');
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  const viewport = await page.evaluate(() => [innerWidth, innerHeight, document.documentElement.clientWidth]);
  assert.deepEqual(viewport.slice(0, 2), [width, 844]);
  console.log(`Pricing ${width}×844 CSS px; document width ${viewport[2]} CSS px`);
  return page;
}

async function menuIsOpen(page) {
  return page.locator(menu).evaluate((el) => el.open);
}

async function focusState(page, selector) {
  return page.locator(selector).evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    const style = getComputedStyle(el);
    return {
      focused: document.activeElement === el,
      hit: el.contains(hit),
      hitText: hit?.textContent.trim(),
      visibleFocus: el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
    };
  });
}

async function capture(page, name) {
  if (process.env.MENU_SCREENSHOTS) {
    await page.screenshot({ path: join(process.env.MENU_SCREENSHOTS, `${name}.png`), animations: 'disabled' });
  }
}

async function reachSummary(page) {
  for (const selector of ['.skip', '.om-band a:nth-of-type(1)', '.om-band a:nth-of-type(2)', '.site-header .brand', summary]) {
    await page.keyboard.press('Tab');
    assert.ok((await focusState(page, selector)).focused, `Tab focuses ${selector}`);
  }
}

test('forward Tab out of the mobile menu uncovers the newly focused Home breadcrumb', async (t) => {
  const page = await fixture(t);
  await reachSummary(page);
  await page.keyboard.press('Tab');
  const closedControl = await focusState(page, breadcrumb);
  assert.ok(closedControl.focused && closedControl.hit, 'closed-menu control: Home is active and unobscured');
  await page.keyboard.press('Shift+Tab');
  assert.ok((await focusState(page, summary)).focused);
  await page.keyboard.press('Enter');
  assert.equal(await menuIsOpen(page), true, 'native Enter opens the disclosure');
  assert.deepEqual(await page.locator(`${menu} .panel a`).evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('href'))), destinations);
  assert.equal(await page.locator(`${menu} [aria-current="page"]`).getAttribute('href'), 'pricing.html');
  for (const label of links) {
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(`${menu} .panel a:focus`).textContent(), label);
    assert.equal(await menuIsOpen(page), true, 'focus moving within the menu keeps it open');
  }
  await page.keyboard.press('Tab');
  const afterExit = await focusState(page, breadcrumb);
  await capture(page, 'forward-exit');
  assert.ok(afterExit.focused, 'native Tab exit keeps focus on the Home breadcrumb');
  assert.ok(afterExit.hit, `Home breadcrumb center should be unobscured; it hits ${afterExit.hitText}`);
  assert.equal(await menuIsOpen(page), false, 'the disclosure closes on focus exit');
  assert.ok(afterExit.visibleFocus, 'Home retains a visible keyboard focus outline');
});

test('Escape from an open menu link returns visible focus to Menu', async (t) => {
  const page = await fixture(t);
  await reachSummary(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(`${menu} .panel a:focus`).textContent(), links[0]);
  await page.keyboard.press('Escape');
  await capture(page, 'escape-return');
  assert.equal(await menuIsOpen(page), false, 'Escape must close the disclosure');
  const returned = await focusState(page, summary);
  assert.ok(returned.focused && returned.hit && returned.visibleFocus, 'Menu has visible keyboard focus');
  await page.keyboard.press('Escape');
  assert.equal(await menuIsOpen(page), false, 'Escape on a closed menu leaves it closed');
  assert.ok((await focusState(page, summary)).focused);
});

test('reverse Tab leaves the disclosure without trapping focus and the menu can reopen for native navigation', async (t) => {
  const page = await fixture(t);
  await reachSummary(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  assert.ok((await focusState(page, summary)).focused);
  assert.equal(await menuIsOpen(page), true, 'reverse Tab to the summary is still inside');
  await page.keyboard.press('Shift+Tab');
  const brand = await focusState(page, '.site-header .brand');
  assert.ok(brand.focused && brand.hit && brand.visibleFocus, 'reverse exit keeps visible focus on the brand');
  assert.equal(await menuIsOpen(page), false);
  await page.keyboard.press('Tab');
  assert.ok((await focusState(page, summary)).focused);
  await page.keyboard.press('Enter');
  assert.equal(await menuIsOpen(page), true, 'Menu reopens');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(`${menu} .panel a:focus`).textContent(), links[0]);
  await capture(page, 'reopened');
  await Promise.all([page.waitForURL(url('product.html')), page.keyboard.press('Enter')]);
  assert.equal((await page.title()).includes('OneMode Website Assistant'), true);
  assert.equal(await menuIsOpen(page), false, 'destination starts with its menu closed');
});

test('touch still toggles the native disclosure and opens the Industries section', async (t) => {
  const page = await fixture(t, { hasTouch: true });
  await page.locator(summary).tap();
  assert.equal(await menuIsOpen(page), true);
  await page.locator(summary).tap();
  assert.equal(await menuIsOpen(page), false);
  await page.locator(summary).tap();
  const industries = page.locator(`${menu} .panel a`, { hasText: 'Industries' });
  await Promise.all([page.waitForURL(url('index.html#industries')), industries.tap()]);
  assert.equal(await page.locator('#industries:target').count(), 1);
  await page.goto(url('index.html'));
  await page.locator(summary).tap();
  await Promise.all([page.waitForURL(url('index.html#industries')), industries.tap()]);
  assert.equal(await page.locator('#industries:target').count(), 1);
  assert.equal(await menuIsOpen(page), false, 'same-document fragment activation closes the existing menu');
});

test('desktop Pricing tabs through primary nav without visiting the mobile menu', async (t) => {
  const page = await fixture(t, { width: 1200 });
  assert.equal(await page.locator(summary).isVisible(), false);
  for (const selector of ['.skip', '.om-band a:nth-of-type(1)', '.om-band a:nth-of-type(2)', '.site-header .brand', ...destinations.map((href) => `.nav a[href="${href}"]`), breadcrumb]) {
    await page.keyboard.press('Tab');
    assert.ok((await focusState(page, selector)).focused, `desktop Tab focuses ${selector}`);
  }
  assert.equal(await menuIsOpen(page), false);
  assert.ok((await focusState(page, breadcrumb)).hit);
});

test('every page serving the mobile disclosure uses one shared site.js cache version', () => {
  const root = new URL('../', import.meta.url);
  const pages = readdirSync(root).filter((file) => file.endsWith('.html'));
  const versions = new Set();
  for (const file of pages) {
    const html = readFileSync(new URL(file, root), 'utf8');
    if (!/<details\b[^>]*\bclass="mnav"/.test(html)) continue;
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="((?:\/ai-website-receptionist\/)?site\.js(?:\?[^"#]*)?)"/g)];
    assert.equal(scripts.length, 1, `${file} must load the shared script once`);
    const version = new URL(scripts[0][1], url(file)).searchParams.get('v');
    assert.ok(version, `${file} must version the shared script`);
    versions.add(version);
  }
  assert.equal(versions.size, 1, `Mobile menu pages disagree on their cache version: ${[...versions].join(', ')}`);
});
