import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Exercise the exact serialized function with no studio globals or browser APIs.
const source = readFileSync(new URL('../studio/answers.js', import.meta.url), 'utf8');
const fn = runInNewContext(source + '\nassistantReply');
const reply = runInNewContext('(' + fn.toString() + ')');
const sample = {
  business: 'Sample Plumbing',
  services: 'We repair drains and water heaters.',
  areas: 'We serve Lowell and Chelmsford.',
  hours: 'Weekdays from 8 to 5.',
  phone: '(202) 555-0117',
  pricing: 'Service visits cost $80.',
  emergency: 'The office does not handle emergencies.',
  fallback: 'Please check with the office.',
  capture: true,
  faqs: [
    { question: 'Do you take cards?', answer: 'Visa only.', keywords: 'card, cards' },
    { question: 'How do I update payment?', answer: 'Ask the office.', keywords: 'new card\nupdate payment' },
    { question: 'What is your service policy?', answer: 'Ask for the policy at check-in.', keywords: 'policy' },
  ],
};

test('starter prompts and typed questions use the supplied answers', () => {
  const cases = {
    services: ['Our services', 'What services do you offer?', 'Do you repair drains?', 'What do you fix?'],
    areas: ['Service areas', 'Do you cover Lowell?', 'Where do you work?', 'Which towns do you serve?'],
    hours: ['Business hours', 'Are you open on Friday?', 'When do you close?'],
    pricing: ['Get an estimate', 'How much is a service call?', 'Do you charge for visits?'],
  };
  for (const [key, questions] of Object.entries(cases)) {
    for (const question of questions) {
      assert.equal(reply(sample, question).text, sample[key], question);
    }
  }
  assert.match(reply(sample, 'How can I contact you?').text, /555-0117/);
  assert.match(reply(sample, 'Hello!').text, /Sample Plumbing/);
});

test('identity and emergency handling take precedence over FAQ and callback intents', () => {
  const config = { ...sample, faqs: [{ question: 'Are you human?', keywords: 'urgent', answer: 'Bad answer.' }] };
  for (const text of ['Are you human?', 'Who are you?', 'Are you an AI?', 'Am I talking to a live agent?']) {
    assert.match(reply(config, text).text, /scripted AI assistant/);
  }
  const urgent = reply(config, 'Urgent, please call me about a burst pipe!');
  assert.equal(urgent.callback, undefined);
  assert.match(urgent.text, /can’t dispatch help/);
  assert.ok(urgent.text.endsWith(sample.emergency));
  const both = reply({}, 'Is this a real person? My kitchen is flooding!');
  assert.match(both.text, /scripted AI/);
  assert.match(both.text, /emergency services/);
});

test('FAQ matches respect exact questions, whole phrases, specificity and editor order', () => {
  assert.equal(reply(sample, 'What is YOUR service policy?!').text, sample.faqs[2].answer);
  assert.equal(reply(sample, 'Can I use a new CARD?').text, sample.faqs[1].answer);
  assert.equal(reply(sample, 'Where can I update-payment?').text, sample.faqs[1].answer);
  assert.equal(reply(sample, 'Can I pay by card?').text, sample.faqs[0].answer);
  assert.equal(reply(sample, 'Do you recycle cardboard?').text, sample.fallback);
  const config = { ...sample, faqs: [...sample.faqs, { question: 'New card?', keywords: 'card, .*', answer: 'Second.' }] };
  assert.equal(reply(config, 'Card').text, sample.faqs[0].answer);
  assert.equal(reply(config, 'New card').text, 'Second.');
  assert.equal(reply(config, 'Unrelated question').text, sample.fallback);
});

test('only affirmative callback requests open a form, with capture enabled', () => {
  for (const text of ['Request a callback', 'Could you call me back tonight?', 'I’d like a call-back', 'Call me, please.']) {
    assert.equal(reply(sample, text).callback, true, text);
    const disabled = reply({ ...sample, capture: false }, text);
    assert.equal(disabled.callback, undefined);
    assert.match(disabled.text, /555-0117/);
  }
  for (const text of ['Please do not call me', 'How does a callback work?', 'Cancel my callback', 'What is a callback fee?']) {
    assert.equal(reply(sample, text).callback, undefined);
  }
  assert.match(reply(sample, 'Can I book an appointment?').text, /can’t book/);
  assert.equal(reply({ ...sample, pricing: '' }, 'Get an estimate').callback, true);
  assert.equal(reply({ ...sample, pricing: '' }, 'Do you charge for estimates?').callback, undefined);
  assert.equal(reply({ ...sample, pricing: '' }, 'How much?').text, sample.fallback);
});

test('booking uses only the selected page for new appointments and preserves higher-priority replies', () => {
  const page = 'https://example.test/book';
  for (const text of ['Can I book a visit tomorrow?', 'Are you available?', 'Show me available times', 'Schedule an appointment']) {
    const answer = reply(sample, text, page);
    assert.equal(answer.links[0][1], page);
    assert.equal(answer.callback, undefined);
    assert.equal(reply(sample, text).links, undefined);
  }
  for (const text of ['Change my booking', 'Cancel my appointment', 'Reschedule', 'Check my appointment']) {
    const answer = reply(sample, text, page);
    assert.equal(answer.links, undefined);
    assert.match(answer.text, /555-0117/);
  }
  assert.match(reply(sample, 'Book an emergency visit', page).text, /can’t dispatch/);
  assert.match(reply(sample, 'Are you human? I want to book', page).text, /scripted AI/);
  assert.equal(reply(sample, 'Schedule a callback', page).callback, true);
  assert.equal(reply(sample, 'Call me to schedule', page).callback, true);
  assert.equal(reply({ ...sample, capture: false }, 'Book a callback', page).callback, undefined);
  for (const text of ['Do not call me to schedule', 'I don’t want to book', 'How does a callback work?']) {
    const answer = reply(sample, text, page);
    assert.equal(answer.links, undefined);
    assert.equal(answer.callback, undefined);
  }
});

test('unanswered questions and blank configuration never invent facts', () => {
  for (const text of ['', 'Who won the game?', 'Do you offer a lifetime warranty?', 'What is my order number?']) {
    assert.equal(reply(sample, text).text, sample.fallback);
  }
  for (const text of ['Business hours', 'Contact', 'Price', 'Service area', 'Our services']) {
    assert.equal(reply({ fallback: sample.fallback }, text).text, sample.fallback);
  }
  assert.match(reply({ faqs: [null, {}] }, 'My question').text, /approved answer/);
});
