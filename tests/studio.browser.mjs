// Run offline with node --test tests/studio.browser.mjs. Set PLAYWRIGHT_MODULE / CHROMIUM_PATH if needed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const editorURL = new URL('../studio/index.html', import.meta.url).href;

async function openStudio(t) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
  });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const errors = [];
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  await context.route(/^https?:/, route => {
    errors.push(route.request().url());
    return route.abort();
  });
  t.after(() => assert.deepEqual(errors, [], 'editor and embed run locally without network requests or errors'));
  context.setDefaultTimeout(5000);
  context.setDefaultNavigationTimeout(20000);
  const page = await context.newPage();
  await page.goto(editorURL);
  return page;
}

test('appearance edits update the preview, support undo and redo, and survive reload', async t => {
  const page = await openStudio(t);
  const title = page.locator('#editor [name=title]');
  const preview = page.locator('#mount');
  const original = await title.inputValue();
  const custom = 'Westside Plumbing';
  await title.fill(custom);
  assert.equal(await preview.getByRole('heading').innerText(), custom);
  await page.locator('#undo').click();
  assert.equal(await title.inputValue(), original);
  await page.locator('#redo').click();
  assert.equal(await title.inputValue(), custom);
  await page.locator('#hex').fill('#74239D');
  await page.reload();
  assert.equal(await title.inputValue(), custom);
  assert.equal(await page.locator('#hex').inputValue(), '#74239D');
  assert.equal(await preview.locator('header').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(116, 35, 157)');
});

test('edited replies and FAQ text work in both the preview and a standalone chat-only embed', async t => {
  const page = await openStudio(t);
  const question = 'Do you offer a warranty?';
  const answer = 'Ask about warranty terms. </script><script>window.studioMarker = 1</script>';
  const dialog = page.getByRole('dialog');
  await page.locator('[data-page=faqs]').click();
  await page.locator('button[data-action=faq][data-id="0"]').first().click();
  await dialog.locator('[name=question]').fill(question);
  await dialog.locator('[name=answer]').fill(answer);
  await dialog.locator('[name=keywords]').fill('warranty');
  await dialog.locator('button[type=submit]').click();
  await page.locator('[data-page=prompts]').click();
  await page.locator('button[data-action=prompt][data-id="0"]').first().click();
  await dialog.locator('[name=label]').fill(question);
  await dialog.locator('[name=action]').selectOption('question');
  await dialog.locator('button[type=submit]').click();
  await page.reload();

  async function ask(target) {
    const log = target.getByRole('log');
    await log.getByRole('button', { name: question, exact: true }).click();
    await log.getByText(answer, { exact: true }).waitFor();
    assert.equal(await target.evaluate(() => window.studioMarker), undefined);
  }
  const callback = /request a callback/i;
  await page.getByRole('log').getByRole('button', { name: callback }).waitFor();
  await ask(page);
  await page.locator('#install').click();
  await dialog.getByRole('checkbox').check();
  await dialog.locator('button[type=submit]').click();
  const snippet = await dialog.locator('#snippet').inputValue();
  const site = await page.context().newPage();
  await site.setContent('<!doctype html><body>' + snippet + '</body>');
  await site.locator('button[aria-controls]').click();
  assert.equal(await site.getByRole('log').getByRole('button', { name: callback }).count(), 0);
  await ask(site);
  const input = site.getByRole('textbox');
  await input.fill('Request a callback');
  await input.press('Enter');
  await site.getByRole('log').getByText(/callback requests are unavailable/i).waitFor();
  assert.equal(await site.locator('input[type=tel]').count(), 0);
});

test('settings backup, blank assistant, and restored settings are independent', async t => {
  const page = await openStudio(t);
  const dialog = page.getByRole('dialog');
  await page.locator('[data-action=avatars]').first().click();
  await dialog.locator('[data-id=trade]').click();
  await page.locator('[name=title]').fill('Backup test');
  await page.locator('[data-action=backup]').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.locator('[data-action=save-file]').click()
  ]);
  await page.keyboard.press('Escape');
  await page.locator('#profiles').click();
  await dialog.locator('[data-action=new]').click();
  await dialog.locator('[name=business]').fill('New test');
  await dialog.locator('[type=submit]').click();
  assert.equal(await page.locator('[name=title]').inputValue(),'New test');
  await page.locator('#install').click();
  await dialog.getByText('Complete your assistant').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[data-action=backup]').click();
  await page.locator('#backup').setInputFiles(await download.path());
  await dialog.waitFor({state:'hidden'});
  assert.equal(await page.locator('[name=title]').inputValue(),'Backup test');
  await page.locator('#profiles').click();
  assert.equal(await dialog.locator('.profile-select').count(),3);
  await dialog.locator('.profile-select').nth(1).click();
  assert.equal(await page.locator('[name=title]').inputValue(),'New test');
});

test('booking is optional, stays local and links to the exact public page on mobile export', async t => {
  const page = await openStudio(t);
  const dialog = page.getByRole('dialog');
  const booking = 'https://schedule.example.test/visits';
  const field = page.locator('[name=bookingUrl]');
  const link = page.getByRole('link', { name:'Book an appointment' });
  await page.locator('[data-page=business]').click();
  assert.equal(await link.count(), 0);
  for (const invalid of ['javascript:alert(1)', '/book', 'http://example.test/book', 'https://me@example.test/',
    'https://127.0.0.1/', 'https://[::1]/', 'https://office.local/', 'https://localhost/', 'https://example.test:8080/',
    'https://example.test/#private', 'https://example.test/?token=private']) {
    await field.fill(invalid);
    assert.equal(await field.getAttribute('aria-invalid'), 'true', invalid);
    assert.equal(await link.count(), 0, invalid);
  }
  async function exportSnippet() {
    await page.locator('#install').click();
    await dialog.getByRole('checkbox').check();
    await dialog.locator('button[type=submit]').click();
    const snippet = await dialog.locator('#snippet').inputValue();
    await page.keyboard.press('Escape');
    return snippet;
  }
  assert.doesNotMatch(await exportSnippet(), /token=private/);
  await field.fill(booking);
  assert.equal(await link.getAttribute('href'), booking);
  assert.equal(await link.getAttribute('target'), '_blank');
  const input = page.getByRole('textbox',{name:'Message',exact:true});
  await input.fill('Can I book?');
  await input.press('Enter');
  const times = page.getByRole('link',{name:'See available times'});
  assert.equal(await times.getAttribute('href'), booking);
  await field.clear();
  assert.equal(await times.count(), 0);
  assert.equal(await link.count(), 0);
  await field.fill(booking);
  await page.reload();
  assert.equal(await link.getAttribute('href'), booking);

  const site = await page.context().newPage();
  await site.setViewportSize({width:320,height:640});
  await site.setContent('<!doctype html><body>' + await exportSnippet() + '</body>');
  await site.locator('.launcher').click();
  const quick = site.getByRole('link', {name:'Book an appointment'});
  assert.equal(await quick.getAttribute('href'), booking);
  const box = await quick.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 320);
  const message = site.getByRole('textbox');
  await message.fill('Can I book a visit for Sample Visitor 202-555-0117? https://other.test/');
  await message.press('Enter');
  const visit = site.getByRole('link',{name:'See available times'});
  assert.equal(await visit.getAttribute('href'), booking);
  assert.equal(await visit.getAttribute('rel'), 'noopener noreferrer');
  await site.route(booking, route => route.fulfill({contentType:'text/html',body:'Booking fixture'}));
  await visit.click();
  assert.equal(site.url(), booking);
});

test('Studio accepts hosted booking prompts and requires a fresh destination after import or duplication', async t => {
  const page = await openStudio(t);
  const dialog = page.getByRole('dialog');
  const hosted = await page.evaluate(() => {
    const { endpoint, oneModeId, oneModeName, bookingUrl, ...assistant } = defaults;
    assistant.prompts = [{label:'Choose a time',icon:'clock',action:'book'}];
    return {version:1,assistant};
  });
  const link = page.getByRole('link', {name:'Choose a time'});
  const booking = 'https://example.test/book';
  async function restore(settings) {
    await page.locator('[data-action=backup]').click();
    await page.locator('#backup').setInputFiles({name:'settings.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(settings))});
    await dialog.waitFor({state:'hidden'});
    await page.locator('[data-page=prompts]').click();
    assert.match(await page.locator('.item-title').innerText(), /Booking page · Hidden/);
    assert.equal(await link.count(), 0);
  }
  await restore(hosted);
  await page.locator('[data-page=business]').click();
  await page.locator('[name=bookingUrl]').fill(booking);
  assert.equal(await link.getAttribute('href'), booking);
  await page.locator('#profiles').click();
  await dialog.locator('[data-action=duplicate][data-id="1"]').click();
  await dialog.locator('[type=submit]').click();
  await page.locator('[data-page=business]').click();
  assert.equal(await page.locator('[name=bookingUrl]').inputValue(), '');
  assert.equal(await link.count(), 0);
  hosted.assistant.bookingUrl = booking;
  await restore(hosted);
});

test('lead capture uses the same endpoint checks before and after export and preview stays local', async t => {
  const page = await openStudio(t);
  await page.locator('[data-page=capture]').click();
  const input = page.locator('input[name=endpoint]');
  for (const invalid of ['http://example.test/lead','https:example.test','https://example.test/a b','https://user@example.test','https://example.test?token=test']) {
    await input.fill(invalid);
    assert.match(await page.locator('#url-status').innerText(),/Enter an HTTPS URL/);
  }
  await input.fill('https://example.test/requests');
  await page.locator('[name=askTown]').check();
  await page.locator('[data-action=test-form]').click();
  await page.locator('.intake input[name=town]').waitFor();
  await page.locator('.intake button[type=button]').click();
  await page.getByRole('button',{name:'Start over'}).click();
  await page.locator('#install').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox').check();
  await dialog.locator('button[type=submit]').click();
  const site = await page.context().newPage();
  await site.setContent('<!doctype html><body>' + await dialog.locator('#snippet').inputValue() + '</body>');
  await site.locator('.launcher').click();
  await site.getByRole('button',{name:'Request a callback'}).click();
  await site.locator('.intake input[name=town]').waitFor();
  assert.equal(await site.getByRole('checkbox').isChecked(),false);
});

test('a stale tab warns instead of overwriting another tab’s changes',async t=>{
  const page = await openStudio(t);
  const other = await page.context().newPage();
  await other.goto(editorURL);
  await page.locator('[name=title]').fill('Latest edit');
  await other.locator('[name=title]').fill('Stale edit');
  assert.match(await other.locator('#status').innerText(),/Unsaved/);
  await page.reload();
  assert.equal(await page.locator('[name=title]').inputValue(),'Latest edit');
});

test('phone navigation, editing and preview remain usable at 320px',async t=>{
  const page = await openStudio(t);
  await page.setViewportSize({width:320,height:660});
  await page.locator('#menu').click();
  await page.locator('[data-page=messages]').click();
  await page.locator('[name=greeting]').fill('Mobile greeting');
  await page.locator('#preview-tab').click();
  assert.match(await page.getByRole('log').innerText(),/Mobile greeting/);
  for (const selector of ['.topbar','.stage','.window','.mobile-switch']) {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box.x >= 0 && box.x+box.width <= 320, selector+' fits horizontally');
  }
});
