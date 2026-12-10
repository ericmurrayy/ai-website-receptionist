/* Trade Teardown service sites: motion + interactive demos. No tracking, no dependencies. */
(function () {
  document.documentElement.classList.add('js');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Scroll reveal */
  var auto = document.querySelectorAll('.section-head, .card, .steps li, .price-card, .side-card, .faq details, .cta-band, .ind, .qlist li, .tool, .split > *, .try-grid > *, .report, .compare');
  auto.forEach(function (el, i) {
    if (!el.hasAttribute('data-reveal')) { el.setAttribute('data-reveal', ''); }
    var sib = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
    el.style.setProperty('--d', Math.min(sib, 6) * 0.07 + 's');
  });
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    document.querySelectorAll('[data-reveal]').forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('in'); });
  }

  /* Sticky mobile CTA appears after the hero */
  var sticky = document.querySelector('.sticky-cta'), hero = document.querySelector('.hero, .page-hero') || document.querySelector('main > section.try#try');
  if (sticky && hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { sticky.classList.toggle('show', !e.isIntersecting); });
    }).observe(hero);
  }

  /* Keep the mobile disclosure out of the way of keyboard focus. */
  document.querySelectorAll('details.mnav').forEach(function (menu) {
    var summary = menu.querySelector('summary');
    menu.addEventListener('focusout', function (event) {
      if (menu.open && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
    menu.addEventListener('keydown', function (event) {
      if (!menu.open || event.key !== 'Escape') return;
      event.preventDefault();
      // Transfer keyboard focus before hiding the currently focused link.
      summary.focus({ focusVisible: true });
      menu.open = false;
    });
  });

  /* Close mobile menu after tapping a link */
  document.querySelectorAll('.mnav .panel a').forEach(function (a) {
    a.addEventListener('click', function () { var d = a.closest('details'); if (d) d.open = false; });
  });

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

  /* Range slider fill */
  function fill(r) { var p = (r.value - r.min) / (r.max - r.min) * 100; r.style.setProperty('--p', p + '%'); }
  document.querySelectorAll('input[type=range]').forEach(function (r) { fill(r); r.addEventListener('input', function () { fill(r); }); });

  /* ===== Live chat demo (AI receptionist) ===== */
  var log = $('demo-log');
  if (log) {
    var input = $('demo-text'), form = $('demo-form'), chips = $('demo-chips');
    var state = { mode: null, lead: {} };
    var pending = false, replyTimer = null, conversation = 0;
    var resetFocus = false;
    document.addEventListener('focusin', function (e) {
      if (e.target !== document.body) resetFocus = false;
    }, true);
    var sendButton = form.querySelector('button[type="submit"]'), placeholder = input.placeholder;
    function setPending(value) {
      pending = value; input.disabled = value; sendButton.disabled = value;
      input.placeholder = value ? 'Demo is replying… Please wait.' : placeholder;
      log.setAttribute('aria-busy', value ? 'true' : 'false');
    }
    var emergency = { k: ['emergency', 'burst', 'flood', 'flooding', 'no heat', 'urgent', 'asap'], a: "This is a fictional demo and cannot provide emergency help or dispatch anyone. For an actual emergency, contact your local emergency services or a qualified professional." };
    var outsideExample = { a: "That service is outside the fictional example. The demo cannot pass your question to an owner.", chips: ['Request a callback', 'What do you fix?'] };
    var identity = {
      k: ['human', 'real person', 'robot', 'are you ai', 'bot', 'are you a person'],
      a: "This is a scripted, browser-only demonstration for a fictional business, not a person. Nothing you enter is sent and no callback is requested."
    };
    // Only these whole questions interrupt a preview or bypass idle callback keywords.
    var callbackExplanation = {
      pattern: /^(?:is this (?:a real call[ -]?back|(?:just )?a call[ -]?back (?:demo|preview))|how does the call[ -]?back (?:demo|preview) work|what happens in the call[ -]?back (?:demo|preview))[.!?]*$/,
      a: 'This is a fictional, browser-only preview. Use made-up details if you want to see a sample callback request. Nothing will be sent, and no one will call you.'
    };
    var productName = '(?:trade reception|(?:(?:your|the) )?ai (?:website )?receptionist)';
    var productPricing = {
      // Require a price question about the named product, not just a price keyword.
      pattern: new RegExp('^(?:(?:how much|what) does ' + productName + ' cost|(?:how much is|what(?: is|[\'’]s) the (?:price|cost) of) ' + productName + '|' + productName + ' pricing)[.!?]*$'),
      a: 'The plumbing example is fictional.',
      chips: ['Start over'],
      onReply: function (reply) {
        var link = document.createElement('a');
        link.href = 'pricing.html';
        link.textContent = 'See Trade Reception pricing';
        reply.appendChild(document.createElement('br'));
        reply.appendChild(link);
        log.scrollTop = log.scrollHeight;
      }
    };
    var coverage = {
      k: ['area', 'town', 'serve', 'cover', 'near', 'come to', 'lowell', 'chelmsford', 'zip', 'location', 'where'],
      a: "The fictional example covers Lowell, Chelmsford, Billerica, Tewksbury, Dracut, Westford and Tyngsborough. This demo does not contact an owner.",
      chips: ['Request a callback', 'What are your hours?']
    };
    // During callbacks, require question wording, not an idle FAQ keyword or a town name.
    function isCoverageQuestion(t) {
      return /^(?:(?:what|which) (?:towns?|cities|areas?|locations?|zip codes?) do you (?:cover|serve|work in)|where do you (?:work|serve|provide service)|what(?: is|['’]s) your service area)[.!?]*$/.test(t) ||
        /^(?:(?:do|can|will|would) you (?:cover|serve|work in|come to) .+|is .+ in your service area)[.!?]*$/.test(t);
    }
    var officeHours = {
      k: ['hour', 'open', 'close', 'weekend', 'saturday', 'sunday', 'today', 'tonight'],
      a: "The fictional business lists office hours Monday to Friday 7 AM to 6 PM and Saturday 8 AM to noon. This demo cannot provide emergency service.",
      chips: ['Request a callback', 'Do you charge for estimates?']
    };
    // In callback fields, match whole hours questions, not scattered keywords.
    function isOfficeHoursQuestion(t) {
      return /^(?:(?:what (?:are|is)|what['’]s) your (?:(?:office|business|opening) )?hours|(?:office|business|opening) hours)[.!?]*$/.test(t) ||
        /^(?:(?:when|what time) (?:do you (?:open|close)|are you (?:open|closed))|(?:are you (?:open|closed)|do you (?:open|close)))(?: (?:today|tomorrow|tonight|(?:on )?(?:weekdays?|weekends?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?)))?[.!?]*$/.test(t);
    }
    var estimateFees = {
      k: ['price', 'cost', 'charge', 'how much', 'estimate', 'quote', 'fee', 'expensive'],
      a: "The fictional plumbing business charges an $89 diagnostic fee, waived if you go ahead with the repair. In the example, water heater and boiler replacement estimates are free. Exact repair prices depend on the job, so the owner quotes those in person.",
      chips: ['Request a callback', 'Do you fix water heaters?']
    };
    // Only whole fee questions interrupt a callback; an estimate request can be the job itself.
    function isEstimateFeeQuestion(t) {
      return /^(?:(?:(?:what|how much) )?do you charge for (?:an? |the )?(?:estimates?|diagnostics?|(?:service |diagnostic )?(?:visits?|calls?))|(?:are|is) (?:an? |the )?(?:estimates?|diagnostics?) free)[.!?]*$/.test(t) ||
        /^(?:how much is|what is|what['’]s|is there|do you have|do you charge) (?:a |the |your )?(?:estimate|diagnostic|service call|visit) fee[.!?]*$/.test(t) ||
        /^how much (?:does (?:an? |the )?(?:estimate|diagnostic|service call|visit) cost|are (?:estimates|diagnostics)|do (?:estimates|diagnostics) cost)[.!?]*$/.test(t) ||
        /^(?:do you offer (?:a free estimate|free estimates)|do you charge a fee for (?:an estimate|estimates)|how much is (?:a|the) visit)[.!?]*$/.test(t);
    }
    var waterHeaterService = {
      k: ['water heater', 'hot water', 'tank', 'tankless'],
      a: "The fictional example repairs and replaces tank and tankless water heaters. You can preview a callback request; nothing will be sent.",
      chips: ['Request a callback', 'Do you charge for estimates?']
    };
    // Match a whole service question, not an idle FAQ keyword.
    function isWaterHeaterServiceQuestion(t) {
      return /^(?:do|can) you (?:fix|repair|replace) (?:a |the )?water heaters?[.!?]*$/.test(t);
    }
    function callbackAside(text) {
      // Match whole identity questions here; the idle keywords can be part of real callback details.
      if (/^(?:are you|is this) (?:a (?:real person|person|real human|human|robot|bot|chatbot)|human|(?:an )?ai)[.!?]*$/.test(text)) return identity;
      if (callbackExplanation.pattern.test(text)) return callbackExplanation;
      if (productPricing.pattern.test(text)) return productPricing;
      if (isWaterHeaterServiceQuestion(text)) return waterHeaterService;
      // Keep whole heat-pump service questions separate from descriptions of the job.
      if (/^(?:do|can|could|will|would) you (?:service|fix|repair|replace|install|work on) (?:a |the )?heat(?:\s+|-)pumps?[.!?]*$/.test(text)) return outsideExample;
      if (isCoverageQuestion(text)) return coverage;
      if (isOfficeHoursQuestion(text)) return officeHours;
      if (isEstimateFeeQuestion(text)) return estimateFees;
      return null;
    }
    var KB = [
      identity,
      emergency,
      callbackExplanation,
      productPricing,
      // Heat pumps are out of scope, even when a routine question mentions heating or price.
      { pattern: /\bheat(?:\s+|-)pumps?\b/, a: outsideExample.a, chips: outsideExample.chips },
      coverage,
      // Match whole affirmative requests before the hours entry sees "today" or "tonight".
      { pattern: /^(?:(?:(?:can|could|would|will) (?:you|someone|somebody) )?(?:please,? )?call me(?: back)?|(?:(?:can|could|may) i (?:get|request)|i(?:['’]d| would) like(?: to request)?|(?:please )?request) a call ?back) (?:(?:later )?today|tonight)(?:,? please)?[.!?]*$/, lead: true },
      officeHours,
      estimateFees,
      waterHeaterService,
      { k: ['drain', 'clog', 'toilet', 'sewer', 'backup', 'sink'], a: "The fictional example clears clogged drains and sewer lines and provides camera inspections. You can preview a callback request; nothing will be sent.", chips: ['Request a callback', 'Is this an emergency?'] },
      { k: ['furnace', 'boiler', 'heat', 'heating', 'radiator'], a: "The fictional example services and replaces gas boilers and furnaces. You can preview a callback request; nothing will be sent.", chips: ['Request a callback', 'What are your hours?'] },
      { k: ['leak', 'drip', 'pipe', 'faucet'], a: "This fictional business example covers leaks, burst pipes, faucets and fixtures. This demo cannot dispatch help or request a callback.", chips: ['Request a callback', 'What areas do you cover?'] },
      { k: ['ac', 'air condition', 'cooling', 'mini split', 'roof', 'electric', 'solar'], a: outsideExample.a, chips: outsideExample.chips },
      { k: ['service', 'what do you', 'what do you fix', 'offer', 'do you do'], a: "We handle plumbing repairs, leaks, drains and sewer lines, water heaters, and gas boilers and furnaces. What do you need help with?", chips: ['Water heater', 'Clogged drain', 'Request a callback'] },
      { k: ['book', 'appointment', 'schedule', 'call me', 'callback', 'call back', 'contact', 'request'], lead: true },
      { k: ['hi', 'hello', 'hey', 'good morning', 'good evening'], a: "This is a browser-only demo. Ask about the fictional services or preview a callback request; nothing will be sent." },
      { k: ['thank', 'thanks', 'great', 'perfect'], a: "You're welcome! Anything else I can help with?" }
    ];
    var STEPS = [
      ['name', "What's your first name?"],
      ['phone', 'Thanks {name}. For this preview, use a made-up phone number like (202) 555-0117.'],
      ['job', 'What do you need help with?'],
      ['urgency', 'How urgent is it?', ['Emergency', 'Within a day or two', 'This week', 'Just getting a quote']],
      ['town', 'Last one: which town are you in?']
    ];
    var cancelCallback = 'Cancel callback';
    var suggestions = ['Do you cover Lowell?', 'Is this an emergency?', 'How much is a visit?', 'Request a callback'];
    function bubble(html, who) {
      var d = document.createElement('div'); d.className = 'msg ' + (who || 'bot'); d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
    }
    function setChips(list, urgencyChoices) {
      chips.innerHTML = '';
      (list || []).forEach(function (c) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = c;
        b.addEventListener('click', function () { send(c, urgencyChoices && c === 'Emergency'); }); chips.appendChild(b);
      });
    }
    function botSay(text, list, cb, urgencyChoices, returnInView, callbackDetails) {
      var turn = conversation, restoreFocus = form.contains(document.activeElement) || chips.contains(document.activeElement);
      setPending(true);
      var t = bubble('Demo is replying…', 'bot typing');
      setChips(['Start over']);
      replyTimer = setTimeout(function () {
        if (turn !== conversation) return;
        replyTimer = null; t.remove();
        var reply = bubble(esc(text).replace(/\n/g, '<br>'));
        if (callbackDetails) callbackDetails.push(reply);
        setChips(list, urgencyChoices); if (cb) cb(reply);
        setPending(false);
        if (returnInView) {
          var returnToComposer = resetFocus;
          resetFocus = false;
          if (returnToComposer && document.activeElement === document.body && document.hasFocus()) input.focus();
        } else if (restoreFocus && document.activeElement === document.body) input.focus({ preventScroll: true });
      }, reduce ? 50 : 650 + Math.min(900, text.length * 8));
    }
    function askStep(i, aside) {
      state.step = i; var s = STEPS[i];
      var prompt = s[1].replace('{name}', state.lead.name || '');
      if (aside) prompt = aside.a + '\n\nTo continue: ' + prompt + ' Or choose Cancel callback.';
      else if (s[0] === 'name') prompt = 'Sure. ' + prompt;
      // Only the phone prompt echoes a field (the name) before completion.
      botSay(prompt, (s[2] || []).concat(cancelCallback), aside && aside.onReply,
        s[0] === 'urgency', false, s[0] === 'phone' ? state.callbackDetails : null);
    }
    function finishLead() {
      var L = state.lead; state.mode = null; state.callbackDetails = null;
      botSay("Thanks, " + L.name + ". This demo did not send your details or request a callback. The preview below shows an example of a callback request.", ['Start over'], function () {
        var now = new Date();
        var card = document.createElement('div'); card.className = 'lead-mail';
        card.innerHTML = '<div class="mh"><span>Example owner inbox preview</span><span>' + now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '</span></div>' +
          '<b>New callback request</b><dl>' +
          '<dt>Name</dt><dd>' + esc(L.name) + '</dd><dt>Phone</dt><dd>' + esc(L.phone) + '</dd><dt>Job</dt><dd class="lead-job">' + esc(L.job) + '</dd><dt>Urgency</dt><dd>' + esc(L.urgency) + '</dd><dt>Town</dt><dd>' + esc(L.town) + '</dd></dl>';
        log.appendChild(document.createElement('div')).className = 'sys';
        log.lastChild.textContent = 'Example only — nothing was sent:';
        log.appendChild(card); log.scrollTop = log.scrollHeight;
      });
    }
    // Sample warnings only. A service word like "gas" is not a hazard report.
    function explicitHazard(t) {
      return /\b(?:(?:smell(?:s|ing)?|odou?r|scent)(?:\s+(?:of|like))?\s+(?:natural\s+)?gas|gas\s+(?:leak(?:s|ing)?|odou?r|smell)|leaking\s+(?:natural\s+)?gas)\b/.test(t) ||
        /\b(?:burst\s+(?:water\s+)?pipes?|pipes?\s+(?:(?:has|have)\s+)?burst|(?:is|are|was|got)\s+flood(?:ed|ing)|no\s+heat(?![\s-]+pump\b))\b/.test(t) ||
        /(?:^|[.!?]\s*)(?:emergency|flooding)(?:[.!?]|$)|\b(?:(?:an|actual|real)\s+emergency|emergency\s+help|urgent\s+help)\b/.test(t);
    }
    // Fictional preview format only, not a check that a number exists or can be reached.
    function looksLikeDemoPhone(value) {
      if (value.length > 80) return false; // Keep accepted formatting within the stored field limit.
      var digits = value.replace(/[^0-9]/g, '').length;
      return digits >= 7 && digits <= 15 &&
        /^\+?(?:[0-9]|\([0-9]+\))(?:(?: *[.-] *| +)?(?:[0-9]|\([0-9]+\)))*$/.test(value);
    }
    function warn() {
      if (state.mode === 'lead') state.callbackDetails.forEach(function (node) { node.remove(); });
      state = { mode: null, lead: {} };
      botSay(emergency.a, ['Start over']);
    }
    function isResetCommand(text) {
      return /^start over[.!?]?$/i.test(text);
    }
    // Match whole refusals, not a phrase that happens to appear inside a job or town.
    function isCallbackRefusal(text) {
      return /^(?:please,?\s+)?(?:no (?:callback|call back)|i (?:don['’]t|do not) want (?:a )?(?:callback|call back)|(?:don['’]t|do not) call me(?: back)?)(?:,?\s+(?:please|thanks|thank you))?[.!?]*$/.test(text);
    }
    function answer(q, emergencyChoice) {
      var t = q.toLowerCase();
      var startingOver = isResetCommand(q);
      var key = state.mode === 'lead' ? STEPS[state.step][0] : null;
      // Only the scripted urgency button can record "Emergency" as a sample choice.
      var isUrgencyChoice = emergencyChoice && t === 'emergency' && key === 'urgency';
      var needsWarning = !startingOver && !isUrgencyChoice && explicitHazard(t);
      var command = t.replace(/[.!?]$/, '');
      var refusing = isCallbackRefusal(t);
      var canceling = key && (refusing || command === 'cancel callback' || command === 'cancel' || command === 'stop');
      var aside = key && callbackAside(t);
      // Commands and warnings keep their precedence. Never put rejected phone text in the log.
      if (key === 'phone' && !startingOver && !needsWarning && !canceling && !aside && !looksLikeDemoPhone(q)) {
        botSay('Use a made-up phone number in a format like (202) 555-0117.', [cancelCallback]); return;
      }
      var userBubble = bubble(esc(q), 'me');
      if (startingOver) {
        // Capture intent before removing the focused chip or disabling the composer again.
        resetFocus = form.contains(document.activeElement) || chips.contains(document.activeElement);
        conversation++; clearTimeout(replyTimer); replyTimer = null;
        setPending(false); log.innerHTML = ''; setChips([]);
        state = { mode: null, lead: {} }; greet(); return;
      }
      if (needsWarning) { warn(); return; }
      if (state.mode === 'lead') {
        if (canceling) {
          // The options can wrap and move the composer; use Start over's guarded focus return.
          resetFocus = form.contains(document.activeElement) || chips.contains(document.activeElement);
          state.callbackDetails.forEach(function (node) { node.remove(); });
          state = { mode: null, lead: {} };
          botSay('Callback preview canceled. Nothing was sent.', suggestions, null, false, true);
          return;
        }
        if (aside) { askStep(state.step, aside); return; }
        var value = key === 'job' ? q.trim() : q.trim().slice(0, 80);
        if (key === 'urgency') {
          value = STEPS[state.step][2].find(function (label) {
            return label.toLowerCase() === t && (t !== 'emergency' || isUrgencyChoice);
          });
          if (!value) {
            askStep(state.step, { a: 'Choose an urgency option below. You can also type a non-emergency option.' });
            return;
          }
        }
        state.callbackDetails.push(userBubble);
        state.lead[key] = value;
        if (state.step + 1 < STEPS.length) askStep(state.step + 1); else finishLead();
        return;
      }
      // A refusal or cancellation must not reach the generic callback keyword match.
      if (refusing) {
        botSay('Understood. No callback was requested.', suggestions);
        return;
      }
      if (command === 'cancel callback') {
        botSay('No callback preview is in progress.', suggestions);
        return;
      }
      for (var i = 0; i < KB.length; i++) {
        var entry = KB[i];
        var hit = entry.pattern ? entry.pattern.test(t) : entry.k.some(function (kw) {
          return kw.length <= 3 ? new RegExp('\\b' + kw + '\\b').test(t) : t.indexOf(kw) > -1;
        });
        if (!hit) continue;
        if (entry === emergency) { warn(); return; }
        if (entry.lead) { state = { mode: 'lead', lead: {}, callbackDetails: [] }; askStep(0); return; }
        botSay(entry.a, entry.chips || ['Request a callback'], entry.onReply); return;
      }
      botSay("I don't have an approved answer for that, so I won't guess. You can preview a callback request; this demo does not send it.", ['Request a callback', 'What do you fix?']);
    }
    function send(text, emergencyChoice) {
      text = (text || '').trim(); if (!text) return;
      if (pending && !isResetCommand(text)) return;
      if (!started) { started = true; }
      input.value = ''; answer(text, emergencyChoice);
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    function greet(immediate) {
      var s = document.createElement('div'); s.className = 'sys'; s.textContent = 'Scripted preview · fictional business'; log.appendChild(s);
      var text = "Hi! This is a scripted browser-only demo for a fictional plumbing business. Ask about its example services or preview a callback request; nothing will be sent.";
      if (immediate) { bubble(esc(text)); setChips(suggestions); }
      else botSay(text, suggestions, null, false, true);
    }
    var started = false;
    function start() { if (!started) { started = true; greet(true); } }
    input.addEventListener('focus', start);
    setTimeout(function () { var r = log.getBoundingClientRect(); if (r.top < innerHeight) start(); }, 1200);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { start(); o.disconnect(); } }, { threshold: 0.3 }).observe(log);
    } else start();

    /* Show the demo only after its handlers are wired. */
    var interactive = $('demo-interactive'), unavailable = $('demo-unavailable');
    if (interactive && unavailable) {
      interactive.removeAttribute('inert');
      interactive.hidden = false;
      unavailable.hidden = true;
    }
  }

  /* ===== Missed-lead calculator ===== */
  var calc = $('calc');
  if (calc) {
    var ids = ['c-visits', 'c-leave', 'c-close', 'c-job'];
    function halfUp(numerator, denominator) {
      return Math.floor((numerator + denominator / 2) / denominator);
    }
    function tenths(n) { return Math.floor(n / 10) + '.' + (n % 10); }
    function run() {
      var v = +$('c-visits').value, leave = +$('c-leave').value, close = $('c-close').valueAsNumber, job = +$('c-job').value;
      if (!Number.isFinite(close)) return;
      $('o-visits').textContent = v.toLocaleString('en-US');
      $('o-leave').textContent = leave + '%';
      $('o-close').textContent = close + '%';
      $('o-job').textContent = money(job);
      // Leave advances in half-points; carry exact numerators over 200 and 20,000.
      var leadsNumerator = v * (leave * 2), jobsNumerator = leadsNumerator * close;
      $('r-rev').textContent = money(halfUp(jobsNumerator * job, 20000));
      $('r-leads').textContent = tenths(halfUp(leadsNumerator, 20));
      $('r-jobs').textContent = tenths(halfUp(jobsNumerator, 2000));
      var assumption = $('r-be-assumption');
      if (assumption) assumption.hidden = close === 0;
      if (close === 0) {
        $('r-be').textContent = 'no finite count at a 0% close rate';
      } else {
        var requests = Math.ceil(299 / (job * close / 100));
        $('r-be').textContent = requests + ' extra callback request' + (requests === 1 ? '' : 's');
      }
    }
    ids.forEach(function (id) { $(id).addEventListener('input', run); }); run();
  }

})();
