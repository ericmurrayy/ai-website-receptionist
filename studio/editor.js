'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storageKey = 'onemode.website-assistant.v1';
const panels = {
  appearance:['palette','Appearance','Customize the look and feel of your chat widget.'],
  messages:['messages','Messages','Set the greeting, input hint and fallback reply.'],
  prompts:['bolt','Quick replies','Give visitors shortcuts to common questions and requests.'],
  business:['building','Business info','Use the exact wording you want visitors to see.'],
  faqs:['book','Knowledge base','Teach your assistant how to answer specific questions.'],
  capture:['leads','Lead capture','Collect details for callback requests.'],
  onemode:['card','OneMode & billing','Connect your lead inbox and manage your OneMode plan.']
};
const editor = $('#editor'), dialog = $('dialog');
let section = 'appearance', selected = 0, profiles = [structuredClone(defaults)];
let historyBack = [], historyForward = [], lastKey = '', lastTime = 0, notifyTimer, damaged = false;
let lastSaved = null;
const current = () => profiles[selected];
function announce(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(()=>$('#toast').classList.remove('visible'),3200);
}
function load() {
  try {
    const saved = lastSaved = localStorage.getItem(storageKey);
    if (!saved) return;
    const data = JSON.parse(saved);
    if (!Array.isArray(data.profiles) || data.profiles.length<1 || !Number.isInteger(data.selected) || !data.profiles[data.selected]) throw Error();
    profiles = data.profiles.map(readConfig);
    selected = data.selected;
  } catch { damaged = true; }
}
load();
const preview = mountAssistant($('#mount'),current(),true);
function sync() {
  const c = current();
  $('#profiles').innerHTML = `<span class="profile-icon">${icon('building',19)}</span><span>${esc(c.business.trim() || 'Untitled assistant')}</span>${icon('switch',16)}`;
  $('#profiles').title = c.business.trim() || 'Your assistants';
  $('#undo').disabled = !historyBack.length;
  $('#redo').disabled = !historyForward.length;
  try {
    if (damaged) throw Error();
    if (lastSaved !== localStorage.getItem(storageKey)) {
      $('#status').textContent = 'Unsaved · Another tab changed';
      $('#status').title = 'Export your changes and reload to see the latest settings.';
      $('#status').className = 'error';
      preview.update(c);
      return;
    }
    const content = JSON.stringify({profiles,selected});
    if (content !== lastSaved) localStorage.setItem(storageKey,content);
    lastSaved = content;
    $('#status').innerHTML = icon('saved',16)+'Saved locally';
    $('#status').title = 'Saved in this browser. Export a backup to keep a copy.';
    $('#status').className = '';
  } catch {
    $('#status').textContent = 'Unsaved · Export a copy';
    $('#status').className = 'error';
    $('#status').title = 'Local storage is unavailable or full. Use Import & export to save a backup.';
  }
  preview.update(c);
}
function change(patch, rerender = true, key = '') {
  if (Object.entries(patch).every(([k,v]) => current()[k] === v)) return;
  const now = Date.now();
  if (!key || key !== lastKey || now-lastTime>1200) {
    historyBack.push(current());
    if (historyBack.length>70) historyBack.shift();
  }
  lastKey = key;
  lastTime = now;
  historyForward = [];
  profiles[selected] = {...current(),...patch};
  sync();
  if (rerender) render();
}
function travel(from,to) {
  if (!from.length) return;
  to.push(current());
  profiles[selected] = from.pop();
  lastKey = '';
  sync();
  render();
}
function selectProfile(index) {
  selected = index;
  historyBack = [];
  historyForward = [];
  lastKey = '';
  dialog.close();
  navigate('appearance');
  sync();
  preview.reset();
}
function field(key,label,opts={}) {
  const {rows,hint,limit=100,placeholder='',value=current()[key],type='text',required=false} = opts;
  const attrs = `name="${key}" maxlength="${limit}" placeholder="${esc(placeholder)}" ${required?'required':''}`;
  return `<label class="field"><span>${label}</span>${rows
    ? `<textarea ${attrs} rows="${rows}">${esc(value)}</textarea>`
    : `<input ${attrs} type="${type}" value="${esc(value)}">`}
    ${hint?`<small>${hint}</small>`:''}</label>`;
}
function choices(key,label,options) {
  return `<fieldset><legend>${label}</legend><div class="segments">${options.map(([v,text,ic=v]) =>
    `<button data-key="${key}" data-value="${v}" aria-pressed="${current()[key]===v}">${icon(ic,17)}${text}</button>`).join('')}</div></fieldset>`;
}
function toggle(key,title,help='') {
  return `<label class="toggle"><span>${title}${help?`<small>${help}</small>`:''}</span><input type="checkbox" role="switch" name="${key}" ${current()[key]?'checked':''}></label>`;
}
function btn(action,ic,text='',classes='',val='') {
  return `<button type="button" data-action="${action}" class="${classes}" data-id="${val}">${ic?icon(ic,17):''}${text}</button>`;
}
function mini(action, ic, text, id, disabled=false) {
  return `<button data-action="${action}" type="button" data-id="${id}" aria-label="${text}" title="${text}" ${disabled?'disabled':''}>${icon(ic,17)}</button>`;
}
function note(text) { return `<div class="note">${icon('info',17)}<span>${text}</span></div>`; }
function displayAvatar(c) {return c.photo ? `<img src="${esc(c.photo)}" alt="">` : avatarSvg(c.avatar);}
function appearance(c) {
  return `<div class="group">
    <div><div class="label">Assistant avatar</div>
      <div class="avatar-row">
        <button data-action="avatars" class="face" aria-label="Choose avatar">${displayAvatar(c)}</button>
        <div class="avatar-actions">${btn('avatars','','Change avatar','outline') + btn('upload','upload','Upload','plain')}</div>
      </div>
    </div>
    ${field('title','Display name',{limit:48,placeholder:c.business || 'Website Assistant'})}
  </div>
  <div class="group">
    <fieldset><legend>Brand color</legend>
      <div class="colors"><div class="swatches">${palette.map(color=>`<button data-key="color" data-value="${color}" style="--swatch:${color}" aria-pressed="${c.color===color}" title="${color}" aria-label="Color ${color}">${icon('check',17)}</button>`).join('')}</div>
        <div class="hex"><input type="color" name="color" aria-label="Pick a custom color" value="${c.color}"><input id="hex" name="hex" aria-label="Hex color" value="${c.color}" maxlength="7" spellcheck="false"></div>
      </div>
    </fieldset>
    ${choices('theme','Theme',[['light','Light','sun'],['dark','Dark','moon'],['auto','System','monitor']])}
  </div>
  <div class="group">
    ${choices('position','Widget position',[['left','Bottom left'],['right','Bottom right']])}
    <label class="field"><span>Corner radius <output id="radius">${c.radius} px</output></span>
    <input type="range" aria-label="Corner radius" min="0" max="30" value="${c.radius}" name="radius" style="--fill:${c.radius/30*100}%"></label>
    ${choices('launcher','Launcher icon',[['chat','Chat'],['messages','Message'],['spark','Spark']])}
    ${toggle('startOpen','Open on page load','Start with the chat window expanded.')}
    ${toggle('branding','Show OneMode branding')}
  </div>`;
}
function messages(c) {
  return `<div class="group">
    <div class="intro"><div class="label">Introduction</div><p>Hi! 👋 I’m the AI assistant for ${esc(c.business.trim()||'this business')}.</p><small>Always included so visitors know this is automated.</small></div>
    ${field('greeting','Welcome message',{rows:3,limit:320,hint:'Appears immediately after the introduction.'})}
    ${field('placeholder','Message placeholder',{limit:48})}
  </div>
  <div class="group">
    ${field('fallback','When no answer matches',{rows:4,limit:550,hint:'The assistant uses this reply when it has no matching business fact or FAQ.'})}
    ${btn('show-greeting','reset','Restart preview','outline')}
  </div>`;
}
function prompts(c) {
  const hidden = action => (action==='callback' && !c.capture) || (action==='book' && !bookingDestination(c.bookingUrl));
  return `<div class="group"><div class="items">${c.prompts.map((p,i)=>`<div class="item">
    <span class="symbol">${icon(p.icon,19)}</span>
    <button class="item-title" data-action="prompt" data-id="${i}">${esc(p.label)}<small>${actions[p.action]}${hidden(p.action)?' · Hidden':''}</small></button>
    <div class="item-tools">${mini('earlier','up','Move up',i,i===0)}${mini('later','down','Move down',i,i===c.prompts.length-1)}${mini('prompt','pencil','Edit reply',i)}</div>
    </div>`).join('')||'<p>No quick replies yet.</p>'}</div>
    ${c.prompts.length<6 ? btn('prompt','plus','Add quick reply','outline') : '<small>Up to six quick replies.</small>'}
  </div><div class="group">${note('Quick replies appear at the start of a chat. Use the arrows to change their order.')}
    ${btn('show-greeting','reset','Restart preview','outline')}</div>`;
}
function business() {
  return `<div class="group">
    ${field('business','Business name',{limit:60,hint:'Used in the welcome message and workspace menu.'})}
    ${field('phone','Public phone number',{type:'tel',limit:40})}
    ${field('bookingUrl','Booking page (optional)',{type:'url',limit:500,placeholder:'https://example.com/book',hint:'Use your public HTTPS booking page. Leave blank to hide booking links. <span id="booking-status" role="status"></span>'})}
    ${field('services','Services',{rows:3,limit:1000,placeholder:'What work do you do?'})}
    ${field('areas','Service area',{rows:3,limit:650,placeholder:'Which towns or neighborhoods do you serve?'})}
    ${field('hours','Business hours',{rows:3,limit:650,placeholder:'When is your team available?'})}
    ${field('pricing','Pricing and estimates',{rows:3,limit:650})}
    ${field('emergency','Emergency policy',{rows:3,limit:650,hint:'Shown after a reminder that chat cannot dispatch help.'})}
  </div>`;
}
function faqs(c) {
  return `<div class="group">
    ${c.faqs.length<100?btn('faq','plus','Add an answer','outline'):''}
    <div class="items">${c.faqs.map((f,i)=>`<div class="item faq"><button data-action="faq" data-id="${i}" class="item-title">${esc(f.question)}<small>${esc(f.answer)}</small></button>${mini('faq','pencil','Edit answer',i)}</div>`).join('')||'<p>No answers yet. Add your first question to try it in chat.</p>'}</div>
    ${note('The assistant checks exact questions and keyword phrases before general business facts. It uses the longest matching phrase.')}
  </div>`;
}
function capture(c) {
  return `<div class="group">
    ${toggle('capture','Accept callback requests','Show a form when visitors ask to be called.')}
    ${c.capture ? `${note('Preview requests stay in this tab. Only the installed widget can send a callback request.')}
    ${btn('test-form','phone','Preview callback form','outline')}`:note('Callback shortcuts are hidden. Visitors can still ask for your public phone number.')}
    </div>${c.capture?`<div class="group">
      <div><div class="label">Form fields</div><small>Name, phone, job description and urgency are required. Live forms also ask for permission to contact the visitor.</small></div>
      ${toggle('askTown','Ask for town')+toggle('askTime','Ask for preferred callback time')}
    </div>
    ${c.oneModeId ? `<div class="group">${destination(c)}${btn('goto','next','Manage OneMode connection','outline','onemode')}</div>` : `<div class="group">
      <div><div class="label">Send leads to OneMode</div><small>Connect your business inbox, or use a custom endpoint below.</small></div>
      ${btn('connect','leads','Connect OneMode','outline')}
    </div>
    <div class="group">
      ${field('endpoint','Delivery endpoint',{type:'url',limit:500,placeholder:'https://example.com/api/callbacks',hint:'Use a public HTTPS address that accepts JSON. Never enter secret keys or tokens.'})}
      <small id="url-status"></small>
      <details><summary>How to connect your endpoint</summary><p>Allow a POST request from the site where the widget runs, including the Content-Type header. Validate each request, limit spam and return a successful HTTP status with <code>{"ok":true}</code> only after saving the lead.</p><p>JSON fields include name, phone, job, urgency, consent and, if provided, town and time. No chat transcript is sent.</p></details>
    </div>`}`:''}`;
}
function destination(c) {
  return `<div><div class="label">${esc(c.oneModeName)}</div>
    <small>OneMode business ID · ${esc(c.oneModeId)}</small></div>
    ${note(c.capture?'After installation, visitors can submit callback requests directly to this business. Preview requests stay local.':'Lead capture is off. Turn it on to send callback requests.') }`;
}
function onemode(c) {
  return `<div class="group">
    <div class="label">Publish from OneMode</div>
    <p>Save drafts and update your installed assistant from your owner account. To move this design, download your settings, then import them in OneMode.</p>
    ${btn('save-file','download','Download settings','outline')}
    <a class="primary plan-link" href="https://onemode.app/website-assistant/" target="_blank" rel="noopener noreferrer">Open OneMode editor ${icon('next',16)}</a>
    <small>After sign-in, choose Settings → Connections → Website Assistant. For a separate business address, open Settings there.</small>
  </div>
  <div class="group">
    <div class="label">Lead inbox for standalone code</div>
    ${c.oneModeId ? destination(c)+btn('disconnect','close','Disconnect inbox','outline') :
      `<p>For businesses on onemode.app, confirm the business that should receive callback requests.</p>
      ${btn('connect','leads','Connect OneMode','outline')}`}
    ${btn('goto','next','Edit callback form','plain','capture')}
  </div>
  <div class="group">
    <div><div class="label">OneMode Pro</div><div class="plan-rate">$299 <span>USD / month</span></div>
    <p>Website Assistant is included in Pro. If you’re already on Pro, you don’t need a second subscription.</p></div>
    <a class="primary plan-link" href="https://yesonemode.com/start?plan=pro" target="_blank" rel="noopener noreferrer">Set up OneMode Pro ${icon('next',16)}</a>
    <small>Setup starts a request. No payment is taken here. Review and approve your plan before checkout.</small>
  </div>
  <div class="group">
    <div class="label">Already have OneMode?</div>
    <p>Sign in as the account owner and open Account → Billing. Choose Pro to start checkout or manage an existing subscription and payment method.</p>
    <a class="outline plan-link" href="https://onemode.app/?tab=account&amp;section=billing" target="_blank" rel="noopener noreferrer">Open OneMode billing ${icon('next',16)}</a>
    <small>Use your usual business sign-in if your organization has its own OneMode address. This editor never collects payment details.</small>
  </div>`;
}
function connectInbox() {
  modal('Connect OneMode',`<p>For onemode.app accounts only. Find the public business ID in the <code>data-tenant-id</code> attribute of your OneMode chat embed.</p>
    ${field('workspace','OneMode business ID',{limit:36,required:true,value:'',hint:'Only this ID is sent to OneMode for lookup. Do not enter an API key.'})}`,'Check business',async ({workspace})=>{
    const id = workspace.toLowerCase();
    const target = oneModeTarget(id);
    if (!target) return formError('Enter the 36-character business ID, including hyphens.');
    const submit = dialog.querySelector('[type=submit]');
    submit.disabled = true;
    submit.textContent = 'Checking…';
    try {
      const response = await fetch(target.config,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(10000)});
      const details = response.ok && await response.json();
      const name = details?.company_name;
      if (!dialog.open || !submit.isConnected) return;
      if (typeof name !== 'string' || !name.trim() || name === 'Chat with us') throw Error();
      modal('Confirm lead inbox',`<div><div class="label">${esc(name)}</div><small>${esc(id)}</small></div>
        <p>Connecting enables callbacks and replaces any custom delivery URL for this assistant. It does not change your subscription.</p>
        <label class="agree"><input type="checkbox" required>I confirm this is the intended business for these leads.</label>`,'Connect inbox',()=>{
        change({oneModeId:id,oneModeName:name.slice(0,140),endpoint:'',capture:true});
        dialog.close();
        preview.reset();
        announce('Inbox selected. Install the updated widget to apply it.');
      });
    } catch {
      if (!dialog.open || !submit.isConnected) return;
      submit.disabled=false;
      submit.textContent='Check business';
      formError('Could not verify this business. Check the ID and your connection, then retry.');
    }
  });
}
function bookingStatus() {
  const input = editor.querySelector('[name=bookingUrl]');
  if (!input) return;
  const active = bookingDestination(input.value);
  input.setAttribute('aria-invalid',String(!!input.value && !active));
  $('#booking-status').textContent = !input.value ? '' : active
    ? 'Visitors can ask to book. Review the link in Quick replies.'
    : 'Link hidden. Use a public domain without credentials, query strings or fragments.';
}
function endpointStatus() {
  if (!$('#url-status')) return;
  const val = current().endpoint;
  $('#url-status').textContent = !val?'No destination set. Preview only.':validEndpoint(val)?'Valid URL format. Delivery has not been tested.':'Enter an HTTPS URL without credentials, queries or fragments.';
}
function render() {
  const [,title,desc] = panels[section];
  const scroll = editor.scrollTop;
  editor.innerHTML = `<div class="editor-inner"><h1>${title}</h1><p class="desc">${desc}</p>
    ${({appearance,messages,prompts,business,faqs,capture,onemode})[section](current())}</div>`;
  endpointStatus();
  bookingStatus();
  editor.scrollTop = scroll;
  $$('nav button').forEach(button => button.setAttribute('aria-current',button.dataset.page===section?'page':'false'));
}
function navigate(key) {
  section = key;
  lastKey = '';
  editor.scrollTop = 0;
  render();
  menu(false);
  tab(false);
  editor.focus({preventScroll:true});
}
function renderNav() {
  $('nav').innerHTML = Object.entries(panels).map(([id,[ic,title]])=>
    (id==='appearance'?'<h2>Customize</h2>':id==='business'?'<h2>Setup</h2>':'') +
    `<button data-page="${id}" title="${title}">${icon(ic,19)}${title}</button>`).join('');
}


function modal(title,body,confirm='',onConfirm=null) {
  dialog.innerHTML = `<form autocomplete="off">
    <div class="dialog-head"><h2 id="dialog-title">${title}</h2>${mini('close','close','Close')}</div>
    <div class="dialog-body">${body}</div>
    <p id="form-error" class="error" role="alert" hidden></p>
    ${confirm?`<div class="dialog-bottom">${btn('close','','Cancel','plain')}<button type="submit" class="primary">${confirm}</button></div>`:''}
  </form>`;
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    if (!onConfirm) return;
    const fields = new FormData(event.target);
    for (const field of event.target.querySelectorAll('[required]:not([type=checkbox])')) {
      if (!field.value.trim()) { formError('Complete all required fields.'); field.focus(); return; }
    }
    onConfirm(Object.fromEntries([...fields].map(([k,v])=>[k,v.trim()])));
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector('[autofocus],input[type=text],input[type=search]')?.focus();
}
function formError(message) {
  $('#form-error').textContent = message;
  $('#form-error').hidden = false;
}
function profileList() {
  modal('Your assistants',`<div class="items">${profiles.map((c,i)=>`<div class="item">
    <button type="button" data-action="select" data-id="${i}" class="profile-select">
      <span class="face">${displayAvatar(c)}</span>${esc(c.business.trim()||'Untitled assistant')}${i===selected?icon('check',17):''}</button>
    ${mini('duplicate','copy','Duplicate assistant',i)}${mini('delete-profile','trash','Delete assistant',i,profiles.length===1)}
    </div>`).join('')}</div>${btn('new','plus','New assistant','outline')}<small>Assistants are saved in this browser. Export a backup to use one on another device.</small>`);
}
// Keep punctuation and case handling consistent with assistantReply.
function normalizedQuestion(value) {
  return value.trim().toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function editItem(isFAQ,index) {
  const key = isFAQ?'faqs':'prompts';
  const list = current()[key].slice();
  const add = index==='';
  const row = list[index] || {label:'',icon:'chat',action:'question',question:'',answer:'',keywords:''};
  function dropdown(label,name,options) {
    return `<label class="field">${label}<select name="${name}">${Object.entries(options).map(([k,v])=>`<option value="${k}" ${k===row[name]?'selected':''}>${v}</option>`).join('')}</select></label>`;
  }
  const body = isFAQ ?
    field('question','Question',{limit:150,value:row.question,required:true}) +
    field('answer','Answer',{limit:1200,rows:4,value:row.answer,required:true}) +
    field('keywords','Also match these phrases',{limit:350,value:row.keywords,placeholder:'rates, cost, hourly fee',hint:'Optional. Separate phrases with commas.'}) :
    field('label','Button text',{limit:65,value:row.label,required:true}) +
    dropdown('Reply with','action',actions) + dropdown('Icon','icon',symbols) +
    note('“Ask this question” uses your FAQ and business info. Booking links need a page in Business info. The callback form requires lead capture.');
  modal((add?'Add ':'Edit ')+(isFAQ?'answer':'quick reply'),body+(add?'':btn('delete-item','trash','Remove','danger')), 'Save', values=>{
    if (isFAQ && !normalizedQuestion(values.question)) {
      formError('Include a word or number in the question.');
      return;
    }
    if (isFAQ && list.some((v,i)=>String(i)!==index && normalizedQuestion(v.question)===normalizedQuestion(values.question))) {
      formError('An answer for this question already exists.');
      return;
    }
    list[add?list.length:index] = values;
    change({[key]:list});
    if (!isFAQ) preview.reset();
    dialog.close();
  });
  const remove = dialog.querySelector('[data-action=delete-item]');
  if (remove) remove.onclick = () => {
    list.splice(Number(index),1);
    change({[key]:list});
    if (!isFAQ) preview.reset();
    dialog.close();
  };
}
function backup() {
  modal('Import & export',`<p>Save a copy of the current assistant, including its avatar, replies and public booking and callback URLs.</p>
    ${btn('save-file','download','Download settings (.json)','outline')}
    ${btn('import','upload','Import settings','outline')}
    <small>Imports open as a new assistant. Add the booking page again in Business info. Conversations and callback entries are never included.</small>
    ${btn('restore','reset','Restore sample settings','plain')}`);
}
function download(name,text,type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text],{type}));
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function install() {
  const c = current();
  const missing = ['business','services','areas','hours'].filter(k=>!c[k].trim());
  if (missing.length || !c.fallback.trim()) {
    const destination = missing.length?'business':'messages';
    modal('Complete your assistant',`<p>${missing.length ? 'Add a business name, services, service area and hours before installing your assistant.' : 'Add a fallback reply for unanswered questions.'}</p>
      ${btn('goto','next','Open '+panels[destination][1],'primary',destination)}`);
    return;
  }
  const connected = !!oneModeTarget(c.oneModeId) && !!c.oneModeName;
  const include = c.capture && (connected || (!c.oneModeId && validEndpoint(c.endpoint)));
  const bookingPage = bookingDestination(c.bookingUrl);
  modal('Install widget',`<p>Copy one script into your website, just before <code>&lt;/body&gt;</code>. Replace it whenever you change settings here.</p>
    ${bookingPage ? note('Booking links open '+esc(bookingPage)+'. Check that this is your public booking page.') :
      c.bookingUrl ? note('Booking links are hidden. Check the booking page in Business info.') : ''}
    ${!c.capture ? note('Callback requests are turned off.') : include ?
      note('Callbacks will go to '+(connected?'OneMode · '+esc(c.oneModeName)+' ('+esc(c.oneModeId)+')':esc(c.endpoint))+'. Verify this destination before installing. It is visible in the widget code.') :
      note('To accept callbacks, add a valid HTTPS destination in Lead capture.')}
    ${c.capture ? btn('goto','leads','Review lead capture','plain','capture'):''}
    ${c.business === defaults.business || c.phone === defaults.phone
      ? '<p class="sample">Sample business details are still present. Replace them before using this widget on a real site.</p>' : ''}
    <label class="agree"><input type="checkbox" required> <span>I’ve reviewed the replies and have permission to install this widget on my site.</span></label>
    <small>All widget settings are public. Test on a staging page before adding it to your live site.</small>`,'Get widget code',()=>{
    const prepared = {...c,capture:include,endpoint:include&&!connected?c.endpoint:'',oneModeId:include&&connected?c.oneModeId:'',oneModeName:include&&connected?c.oneModeName:''};
    const script = widgetScript(prepared);
    const snippet = '<script>\n'+script+'\n</script>';
    modal('Your widget code',`<p>Paste the complete snippet before <code>&lt;/body&gt;</code> on each page where you want chat.</p>
      <textarea id="snippet" aria-label="Widget code" readonly rows="5"></textarea>
      ${btn('copy','copy','Copy embed code','primary')}
      <details><summary>Host a separate JavaScript file</summary><p>Upload the file to your website’s root directory, then add this tag to the page.</p>
        <code>&lt;script defer src="/website-assistant.js"&gt;&lt;/script&gt;</code>
        ${btn('download','download','Download JavaScript','outline')}</details>
      <small>Future edits stay local until you replace the installed code.</small>`);
    $('#snippet').value = snippet;
    dialog.querySelector('[data-action=download]').onclick = () => download('website-assistant.js',script,'text/javascript');
    dialog.querySelector('[data-action=copy]').onclick = async e => {
      const button = e.currentTarget;
      try { await navigator.clipboard.writeText(snippet); }
      catch {
        $('#snippet').select();
        if (!document.execCommand('copy')) { formError('The browser blocked clipboard access. Copy the selected text manually.'); return; }
      }
      button.innerHTML = icon('check',17)+'Copied';
    };
  });
}
function help() {
  modal('Help & shortcuts',`<p>The starter uses fictional Summit Plumbing details. Select the business menu to create a blank assistant or duplicate a design.</p>
    <details open><summary>How replies work</summary><p>Chat uses a local, scripted engine. It answers from your business details and FAQs. Type a test question or select a quick reply. Use Restart conversation to see the greeting again.</p></details>
    <details><summary>Saving and installing</summary><p>Settings stay in this browser. Export a JSON backup before clearing site data. Install widget gives you the code to add to your website. Preview requests never leave the page.</p></details>
    <details><summary>Keyboard shortcuts</summary><p>Ctrl or ⌘ + Z undoes an edit. Add Shift to redo. Press Escape to close a dialog or exit full preview.</p></details>
    ${btn('goto','building','Edit business info','outline','business')}`);
}
function handleAction(name,id) {
  const index = Number(id);
  switch(name) {
    case 'connect':connectInbox();break;
    case 'disconnect':
      change({oneModeId:'',oneModeName:''});
      announce('Disconnected locally. Replace the installed code to update your site.');
      break;
    case 'avatars':
      modal('Choose an avatar',`<div class="avatar-grid">${avatars.map(a=>`<button type="button" data-action="avatar" data-id="${a}" aria-label="${a}" aria-pressed="${a===current().avatar&&!current().photo}">${avatarSvg(a)}</button>`).join('')}</div>
        ${btn('upload','upload','Upload an image','outline')}<small>JPG, PNG or WebP, up to 5 MB. Images are cropped to a square.</small>`);
      break;
    case 'avatar':change({avatar:id,photo:''});dialog.close();break;
    case 'upload':$('#photo').click();break;
    case 'close':dialog.close();break;
    case 'new':
    case 'duplicate': {
      const original = name==='new'?null:profiles[index];
      modal(original?'Duplicate assistant':'New assistant',field('business','Business name',{limit:60,required:true,value:original ? (original.business.slice(0,53)+' copy') : ''}), 'Create',({business})=>{
        const copy = original?{...structuredClone(original),business,endpoint:'',oneModeId:'',oneModeName:'',bookingUrl:''}:newAssistant(business);
        if (original && original.title===original.business) copy.title = business;
        profiles.push(copy);
        selectProfile(profiles.length-1);
      });
      break;
    }
    case 'delete-profile':
      if(profiles.length>1) modal('Delete assistant?',`<p>Remove ${esc(profiles[index].business)} and all of its settings from this browser? This cannot be undone.</p>`,'Delete',()=>{
        profiles.splice(index,1);
        selectProfile(index<selected ? selected-1 : Math.min(selected,profiles.length-1));
      });
      break;
    case 'select':selectProfile(index);break;
    case 'faq':case 'prompt':editItem(name==='faq',id);break;
    case 'later':case 'earlier': {
      const rows = current().prompts.slice();
      const to = index + (name==='later'?1:-1);
      rows.splice(to,0,rows.splice(index,1)[0]);
      change({prompts:rows});
      preview.reset();
      break;
    }
    case 'show-greeting':preview.reset();tab(true);break;
    case 'test-form':preview.reset();tab(true);preview.callback();break;
    case 'backup':backup();break;
    case 'save-file':download('assistant-settings.json',JSON.stringify({version:1,assistant:exportConfig(current())},null,2),'application/json');break;
    case 'import':$('#backup').click();break;
    case 'restore':modal('Restore the sample?',`<p>Replace this assistant with the example settings. You can undo this change.</p>`,'Restore',()=>{change(structuredClone(defaults));preview.reset();dialog.close();});break;
    case 'help':help();break;
    case 'goto':dialog.close();navigate(id);break;
  }
}
function menu(open) {
  $('#shade').hidden = !open;
  $('#menu').setAttribute('aria-expanded',String(open));
  $('#sidebar').classList.toggle('open',open);
}
function tab(showPreview) {
  $('.layout').classList.toggle('show-preview',showPreview);
  $('#edit-tab').setAttribute('aria-pressed',String(!showPreview));
  $('#preview-tab').setAttribute('aria-pressed',String(showPreview));
}
function expand(open) {
  const title = open?'Exit full preview':'Expand preview';
  $('#expand').title = title;
  $('#expand').setAttribute('aria-label',title);
  $('#expand').setAttribute('aria-pressed',String(open));
  $('#expand').innerHTML = icon(open?'shrink':'expand',18);
  $('.layout').classList.toggle('full',open);
}
function setDevice(mode) {
  $('#desktop').setAttribute('aria-pressed',String(mode==='desktop'));
  $('#mobile').setAttribute('aria-pressed',String(mode==='mobile'));
  $('#size').classList.toggle('mobile',mode==='mobile');
}
$('#menu').onclick = () => menu($('#shade').hidden);
$('#shade').onclick = () => menu(false);
$('#edit-tab').onclick = () => tab(false);
$('#preview-tab').onclick = () => tab(true);
$('#expand').onclick = () => expand(!$('.layout').classList.contains('full'));
$('#desktop').onclick = () => setDevice('desktop');
$('#mobile').onclick = () => setDevice('mobile');
$('#restart').onclick = () => {preview.reset();announce('Conversation restarted');};
$('#undo').onclick = () => travel(historyBack,historyForward);
$('#redo').onclick = () => travel(historyForward,historyBack);
$('#install').onclick = install;
$('#profiles').onclick = () => {menu(false);profileList();};
dialog.addEventListener('click',e=>{
  if (e.target===dialog && e.clientX!==0) {
    const rect=dialog.getBoundingClientRect();
    if (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) dialog.close();
  }
});
document.addEventListener('click',e=>{
  const target = e.target.closest('button');
  if (!target) return;
  const {page,key,value,action,id=''} = target.dataset;
  if (page) navigate(page);
  else if (key) {
    change({[key]:value});
    editor.querySelector(`[data-key="${key}"][data-value="${value}"]`)?.focus({preventScroll:true});
    if(key==='launcher') preview.show(false,false);
  } else if (action) {
    if (target.closest('#sidebar')) menu(false);
    handleAction(action,id);
  }
});
document.addEventListener('keydown',e=>{
  if(dialog.open) return;
  if(e.key==='Escape') {menu(false);expand(false);}
  if (e.target.matches('input,textarea,select,#mount') || !(e.ctrlKey||e.metaKey)) return;
  if (['y','z'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    if(e.key.toLowerCase()==='y' || e.shiftKey) $('#redo').click(); else $('#undo').click();
  }
});
editor.addEventListener('input',e=>{
  const control=e.target;
  let {name,value,type} = control;
  if (!name || !Object.hasOwn(defaults,name) && name!=='hex') return;
  if (type==='checkbox') value=control.checked;
  if (type==='range') {
    value=Number(value);
    $('#radius').textContent=value+' px';
    control.style.setProperty('--fill',value/30*100+'%');
  }
  if (name==='hex' || name==='color') {
    value = '#'+value.replace(/^#/,'').toUpperCase();
    const ok = /^#[0-9A-F]{6}$/.test(value);
    $('#hex').setAttribute('aria-invalid',String(!ok));
    if (!ok) return;
    if(name==='color') $('#hex').value=value;
    else editor.querySelector('[type=color]').value=value;
    $$('.swatches button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===value)));
    name='color';
  }
  const patch = {[name]:value};
  if (name==='business' && current().title===current().business) patch.title=value.slice(0,48);
  change(patch,name==='capture',type==='checkbox'?'':name);
  if(name==='endpoint') endpointStatus();
  if(name==='bookingUrl') bookingStatus();
});
editor.addEventListener('focusout',e=>{
  if(e.target.id==='hex') {e.target.value=current().color;e.target.removeAttribute('aria-invalid');}
  lastKey='';
});
$('#backup').onchange=async function(){
  const file=this.files[0];this.value='';
  if(!file) return;
  try {
    if(file.size>1000000) throw Error();
    const data=JSON.parse(await file.text());
    if(data.version!==1) throw Error();
    const restored=readConfig(data.assistant);
    const reconnect=!!restored.oneModeId;
    profiles.push({...restored,oneModeId:'',oneModeName:'',bookingUrl:''});
    selectProfile(profiles.length-1);
    announce(reconnect?'Imported. Reconnect your OneMode inbox before installing.':
      restored.bookingUrl || restored.prompts.some(p=>p.action==='book') ? 'Imported. Add your booking page in Business info.' : 'Imported as a new assistant');
  } catch {formError('Choose a valid JSON backup exported by Website Assistant.');}
};
$('#photo').onchange=async function(){
  const file=this.files[0];this.value='';
  if (!file) return;
  try {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024) throw Error();
    const image=await createImageBitmap(file);
    const side=Math.min(image.width,image.height);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=160;
    canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,160,160);
    image.close();
    change({photo:canvas.toDataURL('image/webp',.9)});
    dialog.close();
  } catch {
    const error='Choose a JPG, PNG or WebP image under 5 MB.';
    if(dialog.open) formError(error);else announce(error);
  }
};
$$('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon,el.classList.contains('caption')?15:18)));
renderNav();
render();
sync();
window.addEventListener('storage',event=>{
  if (event.key === storageKey || event.key === null) sync();
});
