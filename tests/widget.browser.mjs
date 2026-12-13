// Run with node --test tests/widget.browser.mjs (optional PLAYWRIGHT_MODULE and CHROMIUM_PATH).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'https://widget.test/';
const config = {
  title: 'Sample', business: 'Sample Plumbing', greeting: 'How can we help?',
  color: '#7041AB', radius: 12, avatar: 'builder', launcher: 'chat',
  hours: 'Weekdays from 9 to 4.', capture: true, endpoint: origin + 'requests',
  prompts: [{ label: 'Office schedule', action: 'hours', icon: 'chat' }],
  faqs: [{ question: 'Do you accept checks?', answer: 'We accept personal checks.' }],
};
const details = { name: 'Sample', phone: '202-555-0117', job: 'Sink installation', urgency: 'Flexible' };

async function mount(t, preview) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 }, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(4000);
  const requests = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const request = route.request();
    if (request.url() === origin && request.method() === 'GET') {
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="host" style="height:600px"></div>' });
    }
    if (request.url() === config.endpoint && request.method() === 'POST') {
      requests.push(request.postDataJSON());
      // A 200 alone is insufficient. Only the second attempt is confirmed.
      return route.fulfill({ json: { ok: requests.length === 2 } });
    }
    errors.push(request.url());
    return route.abort();
  });
  await page.goto(origin);
  for (const file of ['icons', 'avatars', 'answers', 'intake', 'widget']) {
    await page.addScriptTag({ path: fileURLToPath(new URL(`../studio/${file}.js`, import.meta.url)) });
  }
  await page.evaluate(({ config, preview }) => {
    mountAssistant(document.getElementById('host'), config, preview);
  }, { config, preview });
  return { page, requests };
}

async function startRequest(page) {
  const message = page.getByRole('textbox');
  await message.fill('Request a callback');
  await message.press('Enter');
  for (const field of ['name', 'phone', 'job']) {
    await page.locator(`input[name="${field}"]`).fill(details[field]);
  }
  await page.getByRole('combobox').selectOption(details.urgency);
  return page.locator('button[type=submit]');
}

test('preview answers quick replies and custom FAQs without sending callback details', async t => {
  const { page, requests } = await mount(t, true);
  const log = page.getByRole('log');
  await log.getByRole('button', { name: config.prompts[0].label }).click();
  await log.getByText(config.hours, { exact: true }).waitFor();
  const message = page.getByRole('textbox');
  await message.fill(config.faqs[0].question);
  await message.press('Enter');
  await log.getByText(config.faqs[0].answer, { exact: true }).waitFor();
  const submit = await startRequest(page);
  await submit.click();
  await message.waitFor();
  assert.match(await log.innerText(), /nothing was sent/i);
  assert.deepEqual(requests, []);
});

test('mobile widget requires consent, keeps an unconfirmed request editable and accepts a confirmed retry', async t => {
  const { page, requests } = await mount(t, false);
  const launcher = page.locator('button[aria-controls]');
  const panel = page.getByRole('region');
  assert.equal(await panel.isVisible(), false);
  await launcher.click();
  const box = await panel.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 640);
  assert.equal(await panel.locator('header').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(112, 65, 171)');
  await page.keyboard.press('Escape');
  assert.equal(await panel.isVisible(), false);
  await launcher.click();
  const submit = await startRequest(page);
  await submit.click();
  const consent = page.getByRole('checkbox');
  assert.equal(await consent.evaluate(el => el.validity.valueMissing), true);
  assert.deepEqual(requests, []);
  await consent.check();
  await submit.click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.locator('input[name=phone]').inputValue(), details.phone);
  assert.deepEqual(requests, [{ ...details, consent: true }]);
  await submit.click();
  await consent.waitFor({ state: 'detached' });
  await page.getByRole('textbox').waitFor();
  assert.match(await page.getByRole('log').innerText(), /request was received/i);
  assert.deepEqual(requests, Array(2).fill({ ...details, consent: true }));
});
