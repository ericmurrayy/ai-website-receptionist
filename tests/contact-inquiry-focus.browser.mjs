// Run with Node 22+ and Playwright/Chromium: node --test tests/contact-inquiry-focus.browser.mjs
// PLAYWRIGHT_MODULE, CHROMIUM_PATH and optional CONTACT_FOCUS_SCREENSHOTS are local paths.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = 'https://fixture.test/ai-website-receptionist/';
const files = new Set(['contact.html', 'style.css', 'site.js', 'voice-line.js', 'inter.woff2', 'favicon.svg']);
const fields = ['contact-plan', 'contact-name', 'contact-email', 'contact-business', 'contact-phone',
  'contact-besttime', 'callback_consent', 'contact-site', 'contact-trade', 'contact-message'];

async function fixture(t, browser, { width, forcedColors, colorScheme = 'light' }) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, forcedColors, colorScheme,
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  t.after(() => context.close());
  const writes = [];
  await context.route('**/*', (route) => {
    const request = route.request();
    if (request.method() !== 'GET') {
      writes.push(request.method());
      return route.abort();
    }
    const file = new URL(request.url()).pathname.slice(new URL(root).pathname.length);
    return request.url().startsWith(root) && files.has(file)
      ? route.fulfill({ path: fileURLToPath(new URL(`../${file}`, import.meta.url)) }) : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => {
    assert.deepEqual(writes, [], 'the fixture must not attempt a form POST');
    assert.deepEqual(errors, [], 'no uncaught page errors');
  });
  const css = page.waitForResponse((response) => response.url().startsWith(root + 'style.css?'));
  assert.equal((await page.goto(root + 'contact.html')).status(), 200);
  assert.ok((await css).ok(), 'the actual shared stylesheet loaded');
  const viewport = await page.evaluate(async () => {
    await document.fonts.ready;
    return [innerWidth, document.documentElement.clientWidth, matchMedia('(forced-colors: active)').matches];
  });
  assert.equal(viewport[0], width);
  assert.equal(viewport[2], forcedColors === 'active');
  t.diagnostic(`${width}×844 viewport; ${viewport[1]}px document width`);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').textContent(), 'Skip to content');
  await page.keyboard.press('Enter');
  await settleScroll(page);
  return page;
}

async function settleScroll(page) {
  await page.evaluate(async () => {
    let previous = scrollY;
    let steady = 0;
    while (steady < 6) {
      await new Promise(requestAnimationFrame);
      steady = scrollY === previous ? steady + 1 : 0;
      previous = scrollY;
    }
  });
}

async function focusState(page) {
  await settleScroll(page);
  return page.evaluate(async () => {
    const el = document.activeElement;
    await Promise.all(el.getAnimations().map((animation) => animation.finished));

    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const width = parseFloat(style.outlineWidth);
    const offset = parseFloat(style.outlineOffset);
    const clearance = Math.max(0, width + offset);
    const x = (rect.left + rect.right) / 2;
    const y = (rect.top + rect.bottom) / 2;
    const hits = [[x, y], [x, rect.top - clearance + .5], [x, rect.bottom + clearance - .5],
      [rect.left - clearance + .5, y], [rect.right + clearance - .5, y]].map(([px, py]) => document.elementFromPoint(px, py));
    return { keyboard: el.matches(':focus-visible'), width, offset, outline: style.outlineStyle,
      color: style.outlineColor, shadow: style.boxShadow, borderColor: style.borderTopColor,
      inView: rect.left >= clearance && rect.top >= clearance &&
        rect.right + clearance <= document.documentElement.clientWidth && rect.bottom + clearance <= innerHeight,
      unobscured: hits.every((hit) => hit && !hit.closest('.site-header,.sticky-cta')) && hits[0] === el,
      top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
  });
}

async function capture(page, name) {
  if (process.env.CONTACT_FOCUS_SCREENSHOTS) {
    await page.screenshot({ path: join(process.env.CONTACT_FOCUS_SCREENSHOTS, name + '.png'), animations: 'disabled' });
  }
}

test('native inquiry keyboard focus', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'] });
  try {
    for (const width of [390, 1200]) {
      for (const [forcedColors, colorScheme] of [['none', 'light'], ['active', 'light'], ['active', 'dark']]) {
        await t.test(`${forcedColors} ${colorScheme} at ${width}px`, async (t) => {
          const page = await fixture(t, browser, { width, forcedColors, colorScheme });
          const idle = await page.locator('#intake').evaluate((form, fields) => Object.fromEntries(fields.map((key) => {
            const style = getComputedStyle(document.getElementById(key) || form.elements.namedItem(key));
            return [key, { borderColor: style.borderTopColor, outline: style.outlineStyle }];
          })), fields);
          const states = [];
          async function walk(key, order) {
            const seen = [];
            for (let i = 0; i < 24 && seen.length < fields.length; i++) {
              await page.keyboard.press(key);
              const field = await page.evaluate(() => document.activeElement.id || document.activeElement.name);
              if (!fields.includes(field)) {
                await settleScroll(page);
                continue;
              }
              seen.push(field);
              const state = await focusState(page);
              states.push({ key, field, ...state });
              if (width === 390 && key === 'Tab' && ['contact-name', 'callback_consent'].includes(field)) {
                await capture(page, `${forcedColors}-${colorScheme}-${field}-${width}`);
                if (forcedColors === 'active' && field === 'contact-name' && process.env.CONTACT_FOCUS_SCREENSHOTS) {
                  // Same focus and scroll position; remove only the outline from the paint control.
                  const control = await page.addStyleTag({ content: '#contact-name { outline-style: none !important; }' });
                  await capture(page, `${forcedColors}-${colorScheme}-${field}-${width}-outline-off`);
                  await control.evaluate((style) => style.remove());
                  assert.deepEqual(await focusState(page), state);
                }
              }
            }
            assert.deepEqual(seen, order);
          }
          await walk('Tab', fields);
          await page.keyboard.press('Tab'); // Leave the textarea before taking the reverse path.
          await settleScroll(page);
          await walk('Shift+Tab', [...fields].reverse());
          assert.ok(states.every((s) => s.keyboard), 'native Tab/Shift+Tab use keyboard focus modality');
          assert.ok(Object.values(idle).every((s) => s.outline === 'none'), 'idle controls must not look keyboard-focused');
          const obscured = states.filter((s) => !s.inView || !s.unobscured)
            .map(({ key, field, top, bottom }) => ({ key, field, top, bottom }));
          if (forcedColors === 'active') {
            assert.deepEqual(states.filter((s) => s.outline !== 'solid' || s.width < 2 || s.offset < 1)
              .map(({ key, field }) => `${key}:${field}`), [], 'forced colors need a solid focus ring separated from the field border');
            assert.deepEqual(obscured, [], 'native focus ring must not be clipped or covered');
          } else {
            // A native checkbox doesn't paint the text-input border.
            assert.deepEqual(states.filter((s) => s.shadow === 'none' ||
              (s.field !== 'callback_consent' && s.borderColor === idle[s.field].borderColor))
              .map(({ key, field }) => `${key}:${field}`), [], 'normal colors retain the existing focus cue');
          }
        });
      }
    }

    await t.test('an invalid field keeps its error when keyboard focus moves on', async (t) => {
      const page = await fixture(t, browser, { width: 390, forcedColors: 'active' });
      const name = page.locator('#contact-name');
      const message = page.locator('#contact-message');
      const email = page.locator('#contact-email');
      const submit = page.getByRole('button', { name: 'Send my inquiry' });
      assert.equal(await name.evaluate((field) => field.validity.valueMissing), true);
      assert.equal(await page.locator('#contact-name-error').isHidden(), true);

      await name.fill('   ');
      await email.fill('not-an-email');
      await message.fill('   ');
      // Move from the message through the two policy links to the real submit button.
      for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
      assert.equal(await submit.evaluate((button) => document.activeElement === button), true);
      await page.keyboard.press('Enter');
      assert.equal(await name.evaluate((field) => document.activeElement === field && field.validity.customError), true);
      assert.equal(await email.evaluate((field) => field.validity.typeMismatch), true);
      for (const [field, error, correction] of [[name, '#contact-name-error', 'Enter your name, not just spaces.'],
        [message, '#contact-message-error', 'Enter a question or message before sending.']]) {
        assert.equal(await field.getAttribute('aria-invalid'), 'true');
        assert.equal(await page.locator(error).isVisible(), true);
        assert.equal(await page.locator(error).textContent(), correction);
      }
      assert.equal((await focusState(page)).outline, 'solid');
      await page.keyboard.press('Tab');
      assert.equal(await email.evaluate((field) => document.activeElement === field && field.validity.typeMismatch), true);
      assert.equal(await name.evaluate((field) => getComputedStyle(field).outlineStyle), 'none');
      assert.equal(await name.getAttribute('aria-invalid'), 'true');
      assert.equal(await page.locator('#contact-name-error').isVisible(), true);
    });
  } finally {
    await browser.close();
  }
});
