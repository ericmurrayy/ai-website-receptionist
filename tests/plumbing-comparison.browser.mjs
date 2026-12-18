// node --test tests/plumbing-comparison.browser.mjs
// PLAYWRIGHT_MODULE and CHROMIUM_PATH can point to existing local installations.
// PLUMBING_SCREENSHOTS can point at a directory for optional comparison captures.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const prefix = 'https://fixture.test/ai-website-receptionist/';
const files = new Set(['for-plumbers.html', 'for-hvac.html', 'guides.html', 'contact.html', 'try.html',
  'style.css', 'site.js', 'voice-line.js', 'inter.woff2', 'favicon.svg']);
const rows = ['Evening visitor question', 'Initial response', 'Emergency boundary', 'Routine callback request'];
const head = ['Step', 'Typical contractor website today', 'With OneMode Website Assistant'];
const safety = 'In immediate danger, contact the appropriate local emergency services and follow local safety guidance. Do not use a form or chat, and do not wait for a callback. For urgent plumbing work without immediate danger, use only a contact the shop offers and monitors for urgent jobs.';
const callback = 'The setup plan specifies where routine callback requests would go. A request does not book a visit, dispatch a plumber, or guarantee a response.';
const spacing = '* {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p {margin-block-end:2em !important}';

async function fixture(t, width, file = 'for-plumbers.html') {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width <= 480,
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    const name = url.pathname.split('/').at(-1);
    if (request.method() !== 'GET' || `${url.origin}${url.pathname}` !== prefix + name || !files.has(name)) {
      return route.abort();
    }
    return route.fulfill({ path: fileURLToPath(new URL(`../${name}`, import.meta.url)) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const css = page.waitForResponse(response => response.url().startsWith(prefix + 'style.css'));
  const js = page.waitForResponse(response => response.url().startsWith(prefix + 'site.js'));
  assert.ok((await page.goto(prefix + file)).ok());
  assert.ok((await css).ok(), 'the real shared stylesheet loads');
  assert.ok((await js).ok(), 'the real shared script loads');
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  assert.equal(await page.evaluate(() => innerWidth), width);
  return page;
}

async function textFit(table) {
  return table.evaluate(table => {
    const viewport = document.documentElement.clientWidth;
    const shell = table.closest('.shell').getBoundingClientRect();
    const tableBox = table.getBoundingClientRect();
    const clipped = [];
    for (const cell of table.querySelectorAll('th, td')) {
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let text; (text = walker.nextNode());) {
        if (!text.textContent.trim() || text.parentElement.closest('[hidden]')?.getClientRects().length === 0) continue;
        // Clip-box headers on a reflowed table are available to assistive tech,
        // and their visible labels are checked in each body row instead.
        if (cell.closest('thead') && cell.closest('thead').getBoundingClientRect().width <= 1) continue;
        const range = document.createRange();
        range.selectNodeContents(text);
        for (const rect of range.getClientRects()) {
          if (!rect.width) continue;
          const bounds = cell.getBoundingClientRect();
          let left = Math.max(0, shell.left, bounds.left);
          let right = Math.min(viewport, shell.right, bounds.right);
          for (let parent = cell; parent; parent = parent.parentElement) {
            if (getComputedStyle(parent).overflowX === 'visible') continue;
            const box = parent.getBoundingClientRect();
            left = Math.max(left, box.left + parent.clientLeft);
            right = Math.min(right, box.left + parent.clientLeft + parent.clientWidth);
          }
          if (rect.left < left - 1 || rect.right > right + 1) {
            clipped.push({ text: text.textContent.trim(), left: Math.round(rect.left), right: Math.round(rect.right) });
          }
        }
      }
    }
    return { viewport, document: document.documentElement.scrollWidth, shellRight: shell.right,
      tableRight: tableBox.right, clipped };
  });
}

function assertFit(fit) {
  assert.equal(fit.clipped.length, 0, `comparison text is cut: ${JSON.stringify(fit.clipped.slice(0, 3))}`);
  assert.ok(fit.tableRight <= fit.shellRight + 1, 'comparison stays in its shell');
  assert.equal(fit.document, fit.viewport, 'the page has no sideways overflow');
}

async function capture(page, target, name) {
  if (process.env.PLUMBING_SCREENSHOTS) {
    await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.screenshot({ path: join(process.env.PLUMBING_SCREENSHOTS, `${name}.png`), animations: 'disabled' });
  }
}

for (const width of [320, 390, 480, 481, 1200]) {
  test(`the ${width}px plumbing comparison is readable with default and reader spacing`, async t => {
    const page = await fixture(t, width);
    const table = page.getByRole('table');
    const emergency = table.getByRole('row').filter({ hasText: rows[2] });
    const label = table.locator('.comparison-label');

    await table.locator('tbody tr').first().scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollTo({ left: 0, top: scrollY, behavior: 'instant' }));
    const normal = await textFit(table);
    assertFit(normal);
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => scrollX), 0);
    assert.deepEqual(await table.getByRole('columnheader').allTextContents(), head);
    assert.deepEqual(await table.getByRole('rowheader').allTextContents(), rows);
    assert.equal(await table.getByRole('row').count(), 5);
    assert.equal(await table.getByRole('cell').count(), 8);
    assert.equal(await emergency.getByRole('cell', { name: safety, exact: true }).count(), 1);
    assert.equal(await table.getByRole('row').filter({ hasText: rows[3] })
      .getByRole('cell', { name: callback, exact: true }).count(), 1);
    assert.equal(await table.evaluate(el => getComputedStyle(el).display), width <= 480 ? 'block' : 'table');
    assert.deepEqual(await label.evaluateAll(nodes => nodes.filter(el => el.getClientRects().length)
      .map(el => el.textContent)), width <= 480 ? rows.flatMap(() => head.slice(1)) : []);
    if (width === 320) {
      const session = await page.context().newCDPSession(page);
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      const names = role => nodes.filter(node => !node.ignored && node.role?.value === role).map(node => node.name.value);
      assert.deepEqual(names('columnheader').map(name => name.toLowerCase()), head.map(name => name.toLowerCase()),
        'Chromium exposes the visually hidden column headers');
      assert.deepEqual(names('rowheader'), rows, 'Chromium exposes the displayed row headers');
      assert.ok(names('cell').includes(safety) && names('cell').includes(callback));
      await session.detach();
      await capture(page, table.getByRole('row').filter({ hasText: rows[0] }), 'plumbing-320-first-row');
    }
    if ([320, 390, 1200].includes(width)) {
      await capture(page, width === 1200 ? table : emergency, `plumbing-${width}-default`);
    }

    const reader = await page.addStyleTag({ content: spacing });
    const computed = await emergency.getByRole('cell').last().evaluate(el => {
      const expected = (node, property, multiplier) => {
        const style = getComputedStyle(node);
        return Math.abs(parseFloat(style[property]) - parseFloat(style.fontSize) * multiplier) < .05;
      };
      return [expected(el, 'lineHeight', 1.5), expected(el, 'letterSpacing', .12),
        expected(el, 'wordSpacing', .16), expected(el.closest('.shell').querySelector('.section-head p.lede'), 'marginBlockEnd', 2)];
    });
    assert.deepEqual(computed, [true, true, true, true], 'all four reader spacing values are active');
    const spaced = await textFit(table);
    assertFit(spaced);
    if ([320, 390, 1200].includes(width)) {
      await capture(page, width === 1200 ? table : emergency, `plumbing-${width}-reader-spacing`);
    }
    if (width === 320) await capture(page, table.getByRole('row').filter({ hasText: rows[3] }), 'plumbing-320-routine-reader-spacing');

    await reader.evaluate(el => el.remove());
    if (width === 320 || width === 1200) {
      const toggleReflow = disabled => page.evaluate(disabled => {
        const style = [...document.querySelectorAll('head style')].find(el => el.textContent.includes('.plumbing-comparison'));
        style.sheet.disabled = disabled;
      }, disabled);
      await toggleReflow(true);
      const withoutReflow = await textFit(table);
      if (width === 320) {
        assert.ok(withoutReflow.tableRight > withoutReflow.shellRight, 'removing the fix restores shell overflow');
        assert.ok(withoutReflow.clipped.some(({ text }) => text === safety), 'removing the fix cuts emergency guidance');
      } else {
        assert.deepEqual(withoutReflow, normal, 'desktop keeps the native table geometry without the mobile CSS');
      }
      await toggleReflow(false);
      assertFit(await textFit(table));
    }
    console.log(`Requested ${width}px; document ${normal.document}px default, ${spaced.document}px spaced; comparison ${normal.tableRight <= normal.shellRight + 1 ? 'within shell' : 'overflows'}`);
  });
}

test('plumbing Contact and scripted preview still navigate by keyboard and touch', async t => {
  const page = await fixture(t, 320);
  const hero = page.locator('.trade-hero .cta-row');
  const closing = page.locator('.cta-band .cta-row');
  for (const ctas of [hero, closing]) {
    assert.deepEqual(await ctas.getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('href'))),
      ['contact.html', 'try.html']);
  }
  await page.locator('.crumbs a').last().focus();
  await page.keyboard.press('Tab');
  assert.equal(await hero.getByRole('link', { name: 'Ask about website chat' }).evaluate(el => el === document.activeElement), true);
  await Promise.all([page.waitForURL(prefix + 'contact.html'), page.keyboard.press('Enter')]);
  await page.goBack();
  const preview = closing.getByRole('link', { name: 'Try the scripted preview' });
  await Promise.all([page.waitForURL(prefix + 'try.html'), preview.tap()]);
});

for (const file of ['for-hvac.html', 'guides.html']) {
  test(`${file} remains an unchanged 320px control`, async t => {
    const page = await fixture(t, 320, file);
    assert.equal(await page.locator('.plumbing-comparison').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  });
}
