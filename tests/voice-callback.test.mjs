import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const asset = new URL('../voice-line.js', import.meta.url);
const source = readFileSync(asset, 'utf8');
const request = { name: 'Fictional Tester', phone: '202-555-0117', callback_consent: 'yes' };

// Run the real client tool without exposing a browser or any transport to it.
function callbackTool({ fail = false } = {}) {
  const listeners = new Map();
  const attempts = [];
  const timers = [];
  const document = {
    addEventListener(type, listener) { listeners.set(type, listener); },
    head: { appendChild() {} },
    body: { appendChild() {} },
    createElement(tag) {
      const children = [];
      const node = { style: {}, appendChild(child) { children.push(child); }, remove() {} };
      if (tag === 'form') node.submit = () => {
        attempts.push(Object.fromEntries(children.map(field => [field.name, field.value])));
        if (fail) throw new Error('Fictional synchronous submit failure');
        // Like native submit(), this returns undefined, not a delivery receipt.
      };
      return node;
    },
  };
  vm.runInNewContext(source, {
    document,
    location: { host: 'fixture.invalid', pathname: '/contact.html' },
    setTimeout(handler) { timers.push(handler); },
  }, { filename: asset.pathname });
  const config = { clientTools: {} };
  listeners.get('elevenlabs-convai:call')({ detail: { config } });
  return { save: config.clientTools.save_callback_request, attempts, timers };
}

test('an attempted callback without a receipt reports only the attempt and uncertainty', () => {
  const { save, attempts, timers } = callbackTool();
  const result = save(request);
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].phone, request.phone);
  assert.equal(attempts[0].callback_consent, 'yes - agreed in conversation');
  for (const timer of [...timers]) timer();
  assert.equal(attempts.length, 1, 'cleanup must not submit again');
  assert.equal(result, "I tried to send your callback request, but I can't confirm it was received.");
});

test('declining a callback reports not saved without attempting a submit', () => {
  const { save, attempts } = callbackTool();
  assert.match(save({ ...request, callback_consent: 'no' }), /^Not saved:/);
  assert.equal(attempts.length, 0);
});

test('a missing phone number reports not saved without attempting a submit', () => {
  const { save, attempts } = callbackTool();
  assert.match(save({ ...request, phone: '' }), /^Not saved:/);
  assert.equal(attempts.length, 0);
});

test('a synchronous submit failure reports not saved', () => {
  const { save, attempts } = callbackTool({ fail: true });
  assert.match(save(request), /^Not saved:/);
  assert.equal(attempts.length, 1);
});
