// Offline Studio integration on a simulated GitHub Pages origin. No live API or checkout.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = 'https://ericmurrayy.github.io/ai-website-receptionist/';
const tenant = 'a21d3b2d-33ee-4a8e-a25e-b3fcd8e691b8';
const company = 'Sample Plumbing & Heating';
const api = 'https://onemode.app/api/chat/widget/';
const visitor = {name:'Sample Visitor', phone:'202-555-0117', job:'Sink installation'};

let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    timeout:60000,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
  });
});
after(() => browser?.close());

async function studio(t) {
  const context = await browser.newContext({
    viewport:{width:1440,height:900}, reducedMotion:'reduce', serviceWorkers:'block',
  });
  t.after(() => context.close());
  context.setDefaultTimeout(15000);
  const lookups = [], leads = [], errors = [];
  const responses = [{ok:true}, {ok:true,lead_id:'lead1',existing:true}, {ok:true,lead_id:'lead2'}];
  context.on('page', page => page.on('pageerror',error=>errors.push(error.message)));
  await context.route('**/*', route => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(base) && req.method()==='GET') {
      const file = new URL(url).pathname.slice(new URL(base).pathname.length);
      if (/^(?:studio\/[\w.-]+\.(?:html|css|js)|favicon\.svg|inter\.woff2)$/.test(file)) {
        return route.fulfill({path:fileURLToPath(new URL('../'+file,import.meta.url))});
      }
    }
    if (url==='https://sample.test/' && req.method()==='GET') {
      return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
    }
    const headers = {'Access-Control-Allow-Origin':'*'};
    if (url===api+'config?tenant_id='+tenant && req.method()==='GET') {
      lookups.push(url);
      return route.fulfill({headers,json:{company_name:company}});
    }
    if (url===api+'lead' && req.method()==='POST') {
      leads.push(req.postDataJSON());
      return route.fulfill({headers,json:responses.shift() || {ok:false}});
    }
    errors.push(req.method()+' '+url);
    return route.abort();
  });
  t.after(()=>assert.deepEqual(errors,[], 'no unmocked requests or browser errors'));
  const page = await context.newPage();
  await page.goto(base+'studio/index.html',{waitUntil:'domcontentloaded'});
  await page.locator('[data-page=onemode]').click();
  return {page,lookups,leads};
}

async function checkBusiness(page) {
  const dialog = page.getByRole('dialog');
  await page.locator('[data-action=connect]').click();
  await dialog.locator('[name=workspace]').fill(tenant.toUpperCase());
  await dialog.locator('[type=submit]').click();
  await dialog.getByText(company,{exact:true}).waitFor();
  await dialog.getByText(tenant,{exact:true}).waitFor();
  return dialog;
}

test('OneMode links target setup and owner billing, and connecting requires a business ID and explicit confirmation',async t=>{
  const {page,lookups,leads} = await studio(t);
  for (const url of ['https://onemode.app/website-assistant/','https://yesonemode.com/start?plan=pro','https://onemode.app/?tab=account&section=billing']) {
    const link = page.locator('#editor a[href="'+url+'"]');
    assert.equal(await link.isVisible(),true,url);
    assert.match(await link.getAttribute('rel'),/noopener/);
  }
  await page.locator('[data-action=connect]').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[name=workspace]').fill('invalid-id');
  await dialog.locator('[type=submit]').click();
  await dialog.getByRole('alert').waitFor();
  assert.deepEqual(lookups,[]);
  await page.keyboard.press('Escape');
  await checkBusiness(page);
  await dialog.locator('[type=submit]').click();
  assert.equal(await dialog.getByRole('checkbox').evaluate(el=>el.validity.valueMissing),true);
  await page.keyboard.press('Escape');
  await page.locator('[data-action=connect]').waitFor();
  await page.locator('[data-page=capture]').click();
  await page.locator('[name=endpoint]').fill(api+'lead');
  assert.doesNotMatch(await page.locator('#url-status').innerText(),/Valid URL format/i);
  assert.equal(lookups.length,1);
  assert.deepEqual(leads,[]);
});

async function fillRequest(page) {
  const form = page.locator('.intake');
  for (const [key,value] of Object.entries(visitor)) await form.locator('[name='+key+']').fill(value);
  await form.locator('select').selectOption('This week');
  await form.locator('[name=town]').fill('Lowell');
  await form.locator('[name=time]').fill('Afternoon');
  return form;
}

test('confirmed OneMode destination survives export, preview stays local and only a new lead receipt confirms delivery',async t=>{
  const {page,lookups,leads} = await studio(t);
  const dialog = await checkBusiness(page);
  await dialog.getByRole('checkbox').check();
  await dialog.locator('[type=submit]').click();
  await page.reload();
  await page.locator('[data-page=capture]').click();
  await page.locator('#editor').getByText(company,{exact:true}).waitFor();
  await page.locator('[name=askTown]').check();
  await page.locator('[name=askTime]').check();
  await page.locator('[data-action=test-form]').click();
  const preview = await fillRequest(page);
  await preview.locator('[type=submit]').click();
  await page.getByRole('log').getByText(/Nothing was sent/).waitFor();
  assert.deepEqual(leads,[]);
  await page.locator('#install').click();
  assert.ok((await dialog.innerText()).includes(company));
  assert.ok((await dialog.innerText()).includes(tenant));
  await dialog.getByRole('checkbox').check();
  await dialog.locator('[type=submit]').click();
  const snippet = await dialog.locator('#snippet').inputValue();
  const site = await page.context().newPage();
  await site.goto('https://sample.test/');
  await site.setContent('<!doctype html><body>'+snippet+'</body>');
  await site.locator('.launcher').click();
  assert.equal(await site.getByRole('log').getByRole('link').count(),0,'an inbox alone must not create a booking link');
  await site.getByRole('button',{name:'Request a callback'}).click();
  const form = await fillRequest(site);
  const submit = form.locator('[type=submit]');
  await submit.click();
  assert.deepEqual(leads,[],'no delivery without consent');
  await form.getByRole('checkbox').check();
  await submit.click();
  await form.getByRole('alert').waitFor();
  assert.equal(leads.length,1,'ok without a lead_id is unconfirmed');
  assert.equal(await form.locator('[name=phone]').inputValue(),visitor.phone);
  await submit.click();
  const log = site.getByRole('log');
  await log.getByText(/already exists/).waitFor();
  assert.doesNotMatch(await log.innerText(),/request was received/i);
  await site.getByRole('button',{name:'Start over'}).click();
  await site.getByRole('button',{name:'Request a callback'}).click();
  await fillRequest(site);
  await form.getByRole('checkbox').check();
  await submit.click();
  await log.getByText(/request was received/i).waitFor();
  assert.equal(lookups.length,1);
  assert.deepEqual(leads,Array(3).fill({
    tenant_id:tenant, name:visitor.name, phone:visitor.phone, consent:true,
    service_needed:'Sink installation · This week · Town: Lowell · Call: Afternoon'
  }));
});
