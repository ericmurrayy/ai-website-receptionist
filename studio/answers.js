// The studio serializes this same function into the standalone widget.
// The widget supplies a validated booking page independently of chat and FAQ text.
function assistantReply(config, text, bookingPage = '') {
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const normalize = value => clean(value).toLowerCase()
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const question = normalize(text);
  const fallback = clean(config.fallback) || 'I don’t have an approved answer for that question.';
  const reply = answer => ({ text: clean(answer) || fallback });
  const phone = clean(config.phone);
  const contact = phone ? `You can reach the team at ${phone}.` : fallback;
  const callback = () => config.capture === true
    ? { text: 'You can request a callback using this form.', callback: true }
    : reply(`Callback requests are unavailable here. ${contact}`);
  if (!question) return reply(fallback);

  // A matching FAQ or a request for a call must never replace these disclosures.
  const urgent = /\b(emergenc(y|ies)|urgent|asap|burst|flood(ing|ed)?|no heat|gas leak|smell (of )?gas|carbon monoxide|on fire|sparks?|smoke)\b/.test(question);
  const identity = /\b(human|real person|live agent|robot|bot|chatbot|who are you|(?:are you|is this|am i talking to) (?:an? )?(person|ai|automated|real))\b/.test(question);
  if (urgent || identity) {
    const parts = [];
    if (identity) parts.push('I’m a scripted AI assistant. I use answers provided by the business. I’m not a person.');
    if (urgent) {
      parts.push('I can’t dispatch help. For immediate danger, contact local emergency services.');
      if (clean(config.emergency)) parts.push(clean(config.emergency));
    }
    return reply(parts.join(' '));
  }

  // Only affirmative requests open the form. Asking about a callback is distinct.
  const wantsCall = /^(?:(?:can|could|will|would) (?:you|someone|somebody) )?(?:please )?call me(?: back)?\b/.test(question)
    || /^(?:(?:can|could|may|would) (?:i|you|we) )?(?:please )?(request|book|schedule) (?:a )?call ?back\b/.test(question)
    || /^(?:(?:can|could|may) i (?:get|request) |i (?:want|need|would like) |id like |(?:please )?(?:request|get|schedule) )?(?:a )?call ?back(?: (?:later|today|tonight|tomorrow|please))*$/.test(question);
  if (wantsCall) return callback();

  // A new booking cannot change an existing appointment or arrange a callback.
  const appointment = /\b(book|bookings?|appointments?|schedule|scheduling|reschedule|availability|openings?|time slots?|available times?|available slots?|are you available|when can (?:you come|i come in)|can you come|request a visit)\b/.test(question);
  if (appointment && /\b(cancel|cancelling|canceling|cancellation|change|move|reschedule|already booked|existing|check my|confirm my|when is my|what time is my)\b/.test(question)) {
    return reply('For help with an existing appointment, ' + (phone ? 'call ' + phone + '.' : 'contact the team directly.'));
  }
  if (bookingPage && appointment && !/\b(call ?back|call me|work schedule|opening hours?|are you open|(?:dont|do not|not ready to)(?: want to)? (?:book|schedule))\b/.test(question)) {
    return {text:'Visit our booking page to choose a time and review the details.',
      links:[['See available times',bookingPage]]};
  }

  // Exact questions outrank keywords. Match literal whole phrases, using the
  // most specific one and keeping editor order for ties. Never interpret regex.
  const candidates = Array.isArray(config.faqs) ? config.faqs : [];
  let best = '';
  let length = 0;
  for (const faq of candidates) {
    if (!clean(faq?.answer) || !clean(faq.question)) continue;
    if (normalize(faq.question) === question) return reply(faq.answer);
    for (const phrase of clean(faq.keywords).split(/[,\n]/)) {
      const word = normalize(phrase);
      if (word.length > length && ` ${question} `.includes(` ${word} `)) {
        best = faq.answer;
        length = word.length;
      }
    }
  }
  if (best) return reply(best);

  if (/\b(prices?|pricing|costs?|rates?|fees?|estimates?|quotes?|charge|how much)\b/.test(question)) {
    const request = /^(?:(?:can|could|may) i )?(?:please )?(get|request) (?:an? )?(estimate|quote)(?: please)?$/;
    if (!clean(config.pricing) && config.capture === true && request.test(question)) return callback();
    return reply(config.pricing);
  }
  if (/\b(hours?|open|closed?|weekends?|weekdays?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)\b/.test(question)) {
    return reply(config.hours);
  }
  if (/\b(areas?|towns?|cities|zip codes?|locations?|coverage|cover|serve|work in|come to|where do you (work|provide service)|where are you (based|located))\b/.test(question)) {
    return reply(config.areas);
  }
  if (/\b(phone|your number|contact|reach you|call you)\b/.test(question)) return reply(contact);
  if (/\b(book|booking|appointments?|schedule)\b/.test(question)) {
    return reply((bookingPage ? '' : 'I can’t book appointments. ') + (config.capture === true ? 'Type “Request a callback” to open the form.' : contact));
  }
  if (/\b(services?|fix|repair|replace|install|what do you (do|offer)|what can you (do|help with))\b/.test(question)) {
    return reply(config.services);
  }
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)$/.test(question)) {
    return reply('Hello! What would you like to know about ' + (clean(config.business) || 'the business') + '?');
  }
  if (/^(thanks|thank you|thanks a lot)$/.test(question)) return reply('You’re welcome!');
  return reply(fallback);
}
