// Node 22+ with Playwright and Chromium. Run offline with:
// unshare -Urn node --test tests/callback-service-question.browser.mjs
// Optional: PLAYWRIGHT_MODULE, CHROMIUM_PATH, CALLBACK_SCREENSHOTS (existing directory).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('https://trade-reception.test/ai-website-receptionist/');
const files = new Set(['index.html', 'try.html', 'site.js', 'style.css', 'inter.woff2', 'favicon.svg', 'voice-line.js']);
const outside = 'That service is outside the fictional example. The demo cannot pass your question to an owner.';
const identity = 'This is a scripted, browser-only demonstration for a fictional business, not a person. Nothing you enter is sent and no callback is requested.';
const resumeIdentity = (prompt) => `${identity}\n\nTo continue: ${prompt} Or choose Cancel callback.`;
const namePrompt = "What's your first name?";
const jobPrompt = 'What do you need help with?';
const name = 'Demo Sample';
const phone = '(202) 555-0117';

async function demo(t, file, width) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
  });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const submissions = [];
  await context.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const asset = url.pathname.slice(root.pathname.length);
    if (request.method() !== 'GET' || ['fetch', 'xhr'].includes(request.resourceType())) {
      submissions.push(request.method());
      return route.abort();
    }
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || !files.has(asset)) {
      return route.abort();
    }
    return route.fulfill({ path: fileURLToPath(new URL(`../${asset}`, import.meta.url)) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Resource failures for blocked, non-fixture assets are intentional.
    if (message.type() === 'error' && !message.text().includes('net::ERR_FAILED')) errors.push(message.text());
  });
  t.after(() => {
    assert.deepEqual(errors, [], 'no browser errors apart from blocked assets');
    assert.deepEqual(submissions, [], 'no attempted network submission or fetch/XHR');
  });
  const responses = new Map();
  page.on('response', (response) => responses.set(new URL(response.url()).pathname, response.status()));
  assert.equal((await page.goto(new URL(`${file}#try`, root).href)).status(), 200);
  for (const asset of ['site.js', 'style.css']) assert.equal(responses.get(root.pathname + asset), 200, `${asset} loaded`);
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  assert.equal(await page.evaluate(() => innerWidth), width);

  const log = page.locator('#demo-log');
  const entry = page.locator('#demo-text');
  const reply = log.locator('.msg.bot:not(.typing)').last();
  async function readReply() {
    await page.waitForFunction(() => document.querySelector('#demo-log').getAttribute('aria-busy') === 'false');
    return reply.innerText();
  }
  return {
    page, log,
    async send(text) {
      await entry.fill(text);
      await entry.press('Enter');
      return readReply();
    },
    async choose(label) {
      await page.locator('#demo-chips').getByRole('button', { name: label, exact: true }).click();
      return readReply();
    },
    async capture(stage, showCard = false) {
      if (!process.env.CALLBACK_SCREENSHOTS || width !== 390) return;
      await log.evaluate(async (el, showCard) => {
        await Promise.allSettled(el.getAnimations({ subtree: true }).map((animation) => animation.finished));
        el.closest('.demo').scrollIntoView({ block: 'center', behavior: 'instant' });
        const card = showCard && el.querySelector('.lead-mail');
        const top = card
          ? card.previousElementSibling.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 8
          : el.scrollHeight;
        el.scrollTo({ top, behavior: 'instant' });
      }, showCard);
      await page.screenshot({ path: join(process.env.CALLBACK_SCREENSHOTS, `${file.replace('.html', '')}-${stage}-${width}.png`), animations: 'disabled' });
    },
  };
}

async function reachJob({ send, choose }) {
  assert.match(await choose('Request a callback'), /what's your first name/i);
  assert.match(await send(name), /made-up phone number/i);
  assert.equal(await send(phone), jobPrompt);
}

for (const [file, width, question, job] of [
  ['index.html', 390, 'Do you service heat pumps?', 'A routine water-heater estimate'],
  ['try.html', 390, 'Do you service heat pumps?', 'I need an estimate to replace my heat pump'],
  ['try.html', 1200, 'Can you repair a heat-pump?', 'A routine water-heater estimate'],
]) {
  test(`${file} ${width}px: an out-of-example service question leaves the callback Job prompt in place`, async (t) => {
    const d = await demo(t, file, width);
    assert.equal(await d.send(question), outside, 'idle answer unchanged');
    await reachJob(d);
    const known = await d.send('Do you fix water heaters?');
    assert.match(known, /repairs and replaces tank and tankless water heaters/);
    assert.ok(known.includes(`To continue: ${jobPrompt}`));
    const aside = await d.send(question);
    await d.capture('job-question');
    // Complete either sequence so a failure reports what actually appears in the inbox preview.
    if (aside.includes(jobPrompt)) assert.equal(await d.send(job), 'How urgent is it?');
    assert.match(await d.choose('This week'), /which town/i);
    assert.match(await d.send('Lowell'), /This demo did not send your details or request a callback/);
    const fields = await d.log.locator('.lead-mail dd').allTextContents();
    assert.equal(await d.log.locator('.sys').last().innerText(), 'Example only — nothing was sent:');
    await d.capture('preview');
    console.log(`Job reply: ${JSON.stringify(aside)}; preview Job: ${JSON.stringify(fields[2])}`);
    assert.equal(aside, `${outside}\n\nTo continue: ${jobPrompt} Or choose Cancel callback.`);
    assert.deepEqual(fields, [name, phone, job, 'This week', 'Lowell']);
  });
}

test('Try 390px: urgent warning and callback Cancel/Start over remain in control', async (t) => {
  const d = await demo(t, 'try.html', 390);
  await reachJob(d);
  assert.match(await d.send('Do you service heat pumps? I smell gas.'), /cannot provide emergency help or dispatch anyone/);
  assert.equal(await d.log.locator('.lead-mail').count(), 0);
  assert.match(await d.choose('Start over'), /nothing will be sent/i);
  assert.equal(await d.log.locator('.msg.me').count(), 0);
  await reachJob(d);
  assert.equal(await d.choose('Cancel callback'), 'Callback preview canceled. Nothing was sent.');
  assert.equal(await d.log.locator('.lead-mail').count(), 0);
  assert.equal(await d.log.getByText(phone, { exact: true }).count(), 0);
  assert.match(await d.choose('Request a callback'), /what's your first name/i);
});

for (const [file, width, nameQuestion, jobQuestion] of [
  ['index.html', 390, 'Are you a real person?', 'Are you a real person?'],
  ['try.html', 390, 'Are you a real person?', 'Are you AI?'],
  ['try.html', 1200, 'Are you human?', 'Are you a robot?'],
]) {
  test(`${file} ${width}px: explicit identity questions leave callback fields untouched`, async (t) => {
    const d = await demo(t, file, width);
    const cancel = d.page.locator('#demo-chips').getByRole('button', { name: 'Cancel callback', exact: true });
    assert.equal(await d.send('Are you a real person?'), identity, 'idle answer unchanged');
    assert.equal(await d.choose('Request a callback'), `Sure. ${namePrompt}`);
    const atName = await d.send(nameQuestion);
    assert.equal(await cancel.isVisible(), true);
    await d.capture('identity-name');
    // Complete both the old and fixed paths so RED shows what actually gets stored.
    if (atName === resumeIdentity(namePrompt)) assert.match(await d.send(name), /made-up phone number/i);
    assert.equal(await d.send(phone), jobPrompt);
    const atJob = await d.send(jobQuestion);
    assert.equal(await cancel.isVisible(), true);
    await d.capture('identity-job');
    const job = 'Human Resources office needs a faucet repair';
    if (atJob === resumeIdentity(jobPrompt)) assert.equal(await d.send(job), 'How urgent is it?');
    assert.match(await d.send('This week'), /which town/i);
    assert.match(await d.send('Lowell'), /This demo did not send your details or request a callback/);
    const fields = await d.log.locator('.lead-mail dd').allTextContents();
    assert.equal(await d.log.locator('.sys').last().innerText(), 'Example only — nothing was sent:');
    await d.capture('identity-preview', true);
    assert.deepEqual({ atName, atJob, fields }, {
      atName: resumeIdentity(namePrompt), atJob: resumeIdentity(jobPrompt), fields: [name, phone, job, 'This week', 'Lowell'],
    });
  });
}

test('Try 390px: Cancel callback clears the draft after an identity question at Phone', async (t) => {
  const d = await demo(t, 'try.html', 390);
  assert.match(await d.choose('Request a callback'), /first name/i);
  const phonePrompt = await d.send(name);
  assert.match(phonePrompt, /made-up phone number/i);
  assert.equal(await d.send('Is this a bot?'), resumeIdentity(phonePrompt));
  assert.equal(await d.choose('Cancel callback'), 'Callback preview canceled. Nothing was sent.');
  assert.equal(await d.log.getByText(name, { exact: true }).count(), 0);
  assert.equal(await d.log.locator('.lead-mail').count(), 0);
  assert.equal(await d.choose('Request a callback'), `Sure. ${namePrompt}`);
});

test('Try 390px: an explicit hazard takes priority over an identity question', async (t) => {
  const d = await demo(t, 'try.html', 390);
  await reachJob(d);
  const warning = await d.send('Are you a real person? I smell gas.');
  assert.match(warning, /cannot provide emergency help or dispatch anyone/);
  assert.doesNotMatch(warning, /not a person|To continue:/);
  assert.equal(await d.log.locator('.lead-mail').count(), 0);
  assert.equal(await d.log.getByText(phone, { exact: true }).count(), 0);
  assert.match(await d.choose('Start over'), /nothing will be sent/i);
});
