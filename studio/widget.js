// Use only the public page entered by the owner. An inbox ID does not identify a booking site.
function bookingDestination(value) {
  if (typeof value !== 'string' || value.length > 500 || !validEndpoint(value)) return '';
  const address = value.trim();
  if (/[\x00-\x1f\x7f]|^https:\/\/[^/]*@|%(?:0[ad]|00)/i.test(address)) return '';
  const url = new URL(address);
  const domain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if (url.port || !domain.test(url.hostname) || /\.(?:localhost|local|internal|lan|home|arpa)$/.test(url.hostname)) return '';
  return url.href.length <= 500 ? url.href : '';
}
// Both the preview and downloaded widget mount this same isolated view.
function mountAssistant(host, initial, preview = false, inlineReply = null) {
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host{all:initial;display:block;width:100%;height:100%;color-scheme:light}
      *{box-sizing:border-box}
      [hidden]{display:none!important}
      .widget{--paper:#fff;--text:#1e2939;--muted:#687382;--line:#dce2e7;--soft:#f1f4f7;
        width:100%;height:100%;container:chat / size;display:flex;flex-direction:column;align-items:flex-end;justify-content:end;
        gap:16px;font:400 14px/1.52 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
        color:var(--text);pointer-events:none;-webkit-font-smoothing:antialiased}
      .widget.live{position:fixed;z-index:2147483500;bottom:18px;right:18px;
        width:min(382px,100vw - 36px);height:min(600px,100dvh - 36px)}
      .widget.left{align-items:flex-start}
      .widget.left.live{left:18px;right:auto}
      .widget.dark{--paper:#182330;--text:#f6f8fb;--muted:#b1bfcc;--line:#3e4a59;--soft:#283646;color-scheme:dark}
      button,input,select{font:inherit;color:inherit}
      button{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:none;
        border:none;cursor:pointer;padding:0;transition:background-color .16s,transform .16s}
      button:disabled{opacity:.6;cursor:wait}
      button:active{transform:scale(.97)}
      :focus-visible{outline:3px solid #509dff;outline-offset:2px}
      svg,img{display:block;flex-shrink:0}
      .window,.launcher{pointer-events:auto}
      .window{min-height:0;display:flex;flex-direction:column;width:100%;flex:1;border-radius:var(--radius);
        background:var(--paper);box-shadow:0 18px 42px -10px #16375125,0 3px 10px #1637510d,0 0 0 1px #293f5110;
        overflow:hidden;animation:open .22s ease-out}
      header{position:relative;isolation:isolate;display:flex;align-items:center;padding:19px 18px 19px 21px;gap:12px;
        background:var(--brand);color:var(--on);overflow:hidden;flex:none}
      header:before{content:"";position:absolute;z-index:-1;inset:0;opacity:.105;
        background:repeating-radial-gradient(ellipse 145px 162px at 109% -48%,transparent 0 11px,currentColor 11.4px 12px,transparent 12.4px 16px);
        mask-image:linear-gradient(110deg,transparent 37%,#000)}
      h2{font-size:16px;letter-spacing:-.38px;font-weight:670;margin:0;line-height:1.35;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
      .title{flex:1;min-width:0}.identity{font-size:12px;margin-top:2px;font-weight:450;display:flex;align-items:center;gap:6px}
      .identity:before{content:"";background:#8df3b5;width:7px;height:7px;border-radius:50%;box-shadow:0 0 0 1px #0001}
      .avatar{flex:none;width:46px;height:46px;border-radius:50%;overflow:hidden;background:var(--paper)}
      .avatar img{width:100%;height:100%;object-fit:cover}
      header button{height:32px;width:32px;border-radius:8px}
      header button:hover{background:#ffffff23}
      .log{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;padding:24px 20px 14px;
        scrollbar-width:thin;display:flex;flex-direction:column;align-items:stretch;gap:12px}
      .log>*{flex:none}
      .row{display:flex;gap:9px;align-items:flex-start}
      .row .avatar{height:30px;width:30px;margin-top:2px}
      .bubble{padding:12px 15px;border-radius:min(16px,var(--radius));background:var(--soft);font-size:14px;
        overflow-wrap:anywhere;white-space:pre-line;max-width:87%;animation:open .18s ease-out}
      .row .bubble{border-top-left-radius:4px}
      .user{align-self:flex-end;background:var(--brand);color:var(--on);border-bottom-right-radius:4px}
      .replies{display:flex;flex-wrap:wrap;align-items:flex-start;gap:9px;margin:4px 0 0 39px}
      .replies button{border-radius:22px;border:1px solid color-mix(in srgb,var(--action) 36%,var(--paper));
        color:var(--action);background:color-mix(in srgb,var(--action) 3%,var(--paper));font-weight:550;line-height:1.4;
        padding:9px 14px;min-height:38px;font-size:13px;max-width:100%;text-align:left;overflow-wrap:anywhere}
      .replies button:hover{background:color-mix(in srgb,var(--action) 11%,var(--paper))}
      a.book,.bubble a.book{display:inline-flex;align-items:center;justify-content:center;gap:8px;
        min-height:44px;max-width:100%;padding:10px 15px;border-radius:22px;font-size:14px;font-weight:650;
        line-height:1.4;overflow-wrap:anywhere;text-decoration:none;background:var(--brand);color:var(--on)}
      a.book:hover{text-decoration:underline}
      a.book:focus-visible{outline:2px solid var(--action);outline-offset:3px}
      .composer{display:flex;flex:none;margin:12px 18px 0;align-items:center;gap:7px;padding:7px 8px 7px 14px;border:1px solid var(--line);
        border-radius:clamp(7px,var(--radius),14px);box-shadow:0 2px 5px #162b4106}
      .composer:focus-within{border-color:var(--action)}
      .composer input{flex:1;min-width:0;padding:0;border:none;outline:none;background:none;font-size:14px}
      input::placeholder{color:var(--muted);opacity:1}
      .send{flex:none;width:34px;height:34px;border-radius:50%;background:var(--brand);color:var(--on)}
      footer{display:flex;align-items:center;justify-content:center;gap:4px;color:var(--muted);font-size:11px;padding:12px 0 14px}
      footer b{font-weight:640;letter-spacing:-.15px;display:flex;gap:3px;align-items:center}
      footer a{color:inherit;text-decoration:none}footer a:hover{text-decoration:underline}
      .bubble a{display:block;color:var(--action);font-weight:620;margin-top:8px}
      .inline .launcher,.inline .minimize{display:none}
      .launcher{background:var(--brand);color:var(--on);box-shadow:0 5px 14px #123b472b;flex:none;
        width:56px;height:56px;border-radius:50%}
      .launcher:hover{transform:translateY(-2px)}
      .intake{display:grid;gap:10px;background:var(--soft);border-radius:12px;font-size:13px;padding:15px}
      .intake p{margin:0;line-height:1.4}.intake label{display:grid;gap:4px;min-width:0;font-size:12px;font-weight:550}
      .intake input,.intake select{border:1px solid var(--line);border-radius:6px;padding:8px;
        width:100%;min-width:0;font-size:14px;font-weight:400;background:var(--paper)}
      .intake .consent{display:flex;gap:7px;align-items:flex-start}.intake [type=checkbox]{width:auto;accent-color:var(--brand)}
      .intake [type=checkbox]{flex:0 0 18px;height:18px;margin:0}
      .intake .actions{display:flex;justify-content:space-between;gap:6px}
      .intake button{padding:8px 10px;border-radius:7px;font-weight:600}
      .intake button[type=submit]{background:var(--brand);color:var(--on)}
      .intake [role=alert]{color:var(--text);font-weight:650}
      @media(max-width:480px){
        .widget.live{bottom:10px;right:10px;width:calc(100vw - 20px);height:min(660px,100dvh - 20px);gap:10px}
        .widget.left.live{left:10px}
        .composer input,.intake input,.intake select{font-size:16px}
      }
      @container chat (max-width:335px){
        header{padding:15px 12px;gap:9px}
        .log{padding:17px 12px 10px}
        .row{gap:7px}.bubble{font-size:13px;padding:11px 12px}
        .replies{margin-left:0;gap:7px}
        .replies button{min-height:36px;padding:7px 11px}
        .composer{margin:8px 11px 0}
      }
      @container chat (max-height:510px){
        .window:not([hidden])+.launcher{display:none}
        header{padding-block:11px}
        .log{padding-top:13px}
        footer{padding:7px}
      }
      @keyframes open{from{opacity:0;transform:translateY(5px)}}
      @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
    </style>
    <div class="widget${inlineReply ? ' inline' : preview ? '' : ' live'}">
      <section class="window" id="conversation" role="region" aria-label="Website assistant" hidden>
        <header>
          <div class="avatar"></div>
          <div class="title"><h2></h2><div class="identity">AI Assistant</div></div>
          <button class="again" aria-label="Start over" title="Start over" hidden>${icon('reset',17)}</button>
          <button class="minimize" aria-label="Minimize chat" title="Minimize chat">${icon('minus',21)}</button>
        </header>
        <div role="log" class="log" aria-live="polite" aria-relevant="additions">
          <div class="row"><div class="avatar"></div><div class="bubble welcome"></div></div>
          <div class="replies"></div>
        </div>
        <form class="composer" autocomplete="off">
          <input maxlength="500" aria-label="Message" required>
          <button class="send" aria-label="Send message">${icon('send',18)}</button>
        </form>
        <footer>Powered by <a href="https://yesonemode.com/" target="_blank" rel="noopener noreferrer"><b>${icon('chat',14)}OneMode</b></a></footer>
      </section>
      <button class="launcher" aria-controls="conversation"></button>
    </div>`;
  const $ = selector => root.querySelector(selector);
  const shell = $('.widget'), panel = $('.window'), log = $('.log'), replies = $('.replies');
  const launcher = $('.launcher'), input = $('.composer input'), dark = matchMedia('(prefers-color-scheme: dark)');
  let config = initial, bookingPage = '';
  function show(open, focus = true) {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    launcher.setAttribute('aria-label', open ? 'Close chat' : 'Open chat');
    launcher.innerHTML = icon(open ? 'down' : config.launcher, 28);
    if (focus) (open ? (log.querySelector('.intake input') || input) : launcher).focus({preventScroll:true});
  }
  launcher.onclick = () => show(panel.hidden);
  $('.minimize').onclick = () => show(false);
  $('.again').onclick = () => { reset(); input.focus({preventScroll:true}); };
  shell.onkeydown = e => { if (!inlineReply && e.key === 'Escape') show(false); };

  function avatar(node) {
    if (!config.photo) node.innerHTML = avatarSvg(config.avatar);
    else {
      const img = new Image();
      img.alt = '';
      img.src = config.photo;
      node.replaceChildren(img);
    }
  }
  function bookingLink() {
    const link = document.createElement('a');
    link.href = bookingPage;
    link.className = 'book';
    link.rel = 'noopener noreferrer';
    if (preview) link.target = '_blank';
    return link;
  }
  function bubble(text, user = false, links = []) {
    const wrap = document.createElement('div');
    wrap.className = user ? 'bubble user' : 'row';
    if (user) wrap.textContent = text;
    else {
      const face = document.createElement('div'), message = document.createElement('div');
      face.className = 'avatar';
      avatar(face);
      message.className = 'bubble';
      message.textContent = text;
      for (const [label,url] of links) {
        const link = bookingPage && url === bookingPage ? bookingLink() : document.createElement('a');
        link.href = url;
        link.textContent = label;
        message.append(link);
      }
      wrap.append(face,message);
    }
    log.append(wrap);
    log.scrollTop = log.scrollHeight;
  }
  function send(text, action) {
    if (!text.trim() || $('.intake')) return;
    replies.hidden = true;
    $('.again').hidden = false;
    bubble(text, true);
    const reply = inlineReply ? inlineReply(config,text,action)
      : action === 'callback' ? assistantReply(config,'Request a callback')
      : action && ['services','areas','hours','pricing'].includes(action)
        ? { text: config[action].trim() || config.fallback } : assistantReply(config,text,bookingPage);
    input.value = '';
    if (reply.callback) {
      $('.composer').hidden = true;
      $('.again').hidden = true;
      const form = callbackForm(config, preview, message => {
        if (!log.contains(form)) return;
        form.remove();
        bubble(message);
        $('.composer').hidden = false;
        $('.again').hidden = false;
        input.focus({preventScroll:true});
        log.scrollTop = log.scrollHeight;
      });
      log.append(form);
      log.scrollTop = form.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 10;
      form.querySelector('input').focus({preventScroll:true});
    } else {
      bubble(reply.text,false,reply.links);
      input.focus({preventScroll:true});
    }
  }
  $('.composer').onsubmit = e => { e.preventDefault(); send(input.value.trim()); };

  function update(next) {
    const restartForm = !next.capture || next.askTown !== config.askTown || next.askTime !== config.askTime;
    const nextPage = bookingDestination(next.bookingUrl);
    if (nextPage !== bookingPage && $('.bubble .book')) reset();
    bookingPage = nextPage;
    config = next;
    const night = config.theme === 'dark' || (config.theme === 'auto' && dark.matches);
    shell.classList.toggle('dark',night);
    shell.classList.toggle('left', config.position === 'left');
    const rgb = config.color.slice(1).match(/../g).map(x => parseInt(x,16)/255)
      .map(n => n <= .04045 ? n / 12.92 : ((n+.055)/1.055)**2.4);
    const y = .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
    const vars = {brand:config.color,on:y>.18?'#09131c':'#fff',radius:config.radius+'px',
      action:night ? (y<.32?'color-mix(in srgb,var(--brand) 38%,white)':config.color)
        : (y>.18?'color-mix(in srgb,var(--brand) 40%,#0a1726)':config.color)};
    for (const [key,value] of Object.entries(vars)) shell.style.setProperty('--'+key, value);
    const title = $('h2');
    title.title = title.textContent = config.title.trim() || config.business.trim() || 'Website Assistant';
    root.querySelectorAll('.avatar').forEach(avatar);
    $('.welcome').textContent = 'Hi! 👋 I’m the AI assistant for ' + (config.business.trim() || 'this business') + '. ' + config.greeting.trim();
    input.placeholder = config.placeholder || 'Type a message…';
    $('footer').hidden = !config.branding;
    if (restartForm && $('.intake')) reset();
    replies.replaceChildren();
    for (const item of config.prompts) {
      if (!item.label.trim() || (item.action === 'callback' && !config.capture)) continue;
      const book = item.action === 'book';
      if (book && !bookingPage) continue;
      const button = book ? bookingLink() : document.createElement('button');
      button.innerHTML = icon(item.icon,16);
      button.append(document.createTextNode(item.label));
      if (!book) button.onclick = () => send(item.label, item.action);
      replies.append(button);
    }
    if (panel.hidden) show(false,false);
  }
  function reset() {
    while (replies.nextSibling) replies.nextSibling.remove();
    $('.again').hidden = true;
    replies.hidden = false;
    $('.composer').hidden = false;
    input.value = '';
    show(true,false);
    log.scrollTop = 0;
  }
  dark.addEventListener('change', () => update(config));
  update(config);
  show(preview || config.startOpen,false);
  return {update,reset,show,callback:()=>send('Request a callback','callback')};
}
