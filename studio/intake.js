// Enforce the same public destination format at export and at submission.
function validEndpoint(value) {
  const endpoint = String(value || '').trim();
  if (!/^https:\/\/[^/]/i.test(endpoint) || /[\s\\?#]/.test(endpoint)) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

// The editor embeds this function in the widget. No storage or page dependencies.
function callbackForm(config, preview, finish) {
  function element(tag, text = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  const form = element('form');
  form.className = 'intake';
  form.autocomplete = 'off';
  const business = config.business?.trim() || 'the business';
  form.append(element('strong', 'Request a callback'), element('p', preview
    ? 'Use sample details. Nothing will be sent.'
    : 'Share your details for a return call. This form cannot book appointments or dispatch help.'));

  function field(name, title, control, required = true) {
    const label = element('label', title);
    control.name = name;
    control.required = required;
    label.append(control);
    form.append(label);
    return control;
  }
  function input(name, title, limit, required) {
    const control = field(name, title, element('input'), required);
    control.maxLength = limit;
    control.addEventListener('input', () => control.setCustomValidity(''));
    return control;
  }
  const name = input('name', 'Name', 80);
  const phone = input('phone', 'Phone number', 30);
  phone.type = 'tel';
  if (preview) phone.placeholder = '(202) 555-0117';
  const job = input('job', 'What do you need help with?', 240);
  const urgency = field('urgency', 'When do you need help?', element('select'));
  urgency.append(new Option('Choose a timeframe', ''));
  for (const label of ['Today', 'This week', 'Flexible']) urgency.append(new Option(label, label));
  if (config.askTown) input('town', 'Town (optional)', 80, false);
  if (config.askTime) input('time', 'Preferred callback time (optional)', 80, false);

  if (!preview) {
    const consent = element('label');
    consent.className = 'consent';
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.required = true;
    checkbox.name = 'consent';
    consent.append(checkbox, `I agree to share these details with ${business} for a callback.`);
    form.append(consent);
  }
  const error = element('p');
  error.className = 'error';
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const actions = element('div');
  actions.className = 'actions';
  const cancel = element('button', 'Cancel');
  cancel.type = 'button';
  const submit = element('button', preview ? 'Preview request' : 'Send request');
  submit.type = 'submit';
  actions.append(cancel, submit);
  form.append(error, actions);

  let busy = false;
  cancel.addEventListener('click', () => {
    if (busy) return;
    busy = true;
    finish('Callback request canceled. No new request was sent.');
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    for (const control of [name, job]) {
      if (!control.value.trim()) control.setCustomValidity('Please enter a value.');
    }
    const number = phone.value.trim();
    if (!/^\+?[\d ().-]+$/.test(number) || !/^\d{7,15}$/.test(number.replace(/\D/g, ''))) {
      phone.setCustomValidity('Enter a phone number with 7 to 15 digits.');
    }
    if (!form.reportValidity()) return;
    const data = {};
    for (const [key, value] of new FormData(form)) {
      if (value.trim()) data[key] = key === 'consent' ? true : value.trim();
    }
    if (preview) {
      busy = true;
      finish(`Sample request · ${Object.values(data).join(' · ')}\nNothing was sent.`);
      return;
    }

    function problem(message) {
      error.textContent = message;
      error.hidden = false;
    }
    if (!validEndpoint(config.endpoint)) {
      problem('Callback requests are unavailable. Please contact the business directly.');
      return;
    }
    busy = true;
    error.hidden = true;
    for (const control of form.elements) control.disabled = true;
    submit.textContent = 'Sending…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(config.endpoint.trim(), {
        method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data), signal: controller.signal
      });
      if (!response.ok || (await response.json())?.ok !== true) throw new Error('Unconfirmed');
    } catch {
      busy = false;
      for (const control of form.elements) control.disabled = false;
      submit.textContent = 'Send request';
      problem('We couldn’t confirm receipt. Please contact the business directly before trying again.');
      return;
    } finally {
      clearTimeout(timeout);
    }
    finish('Your callback request was received. No appointment has been booked.');
  });
  return form;
}
