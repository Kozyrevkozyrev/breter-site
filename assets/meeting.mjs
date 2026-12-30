import { campaign, goal } from './site.mjs';
import { categories, pairs } from './pairs.mjs';

// Phones before iOS 16 have neither crypto.randomUUID nor AbortSignal.timeout, and requests from them were lost.
const newId = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,
  c => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
function giveUpAfter(ms) {
  if (AbortSignal.timeout) return AbortSignal.timeout(ms);
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return stop.signal;
}
const form = document.querySelector('form.rq');
const done = document.querySelector('.rq-done');
const fields = form.elements;
const nameField = fields.namedItem('name');
const phoneField = fields.namedItem('phone');
const consentField = fields.namedItem('agree');
const button = form.querySelector('button[type="submit"]');
const submitLabel = button.textContent.trim();
const serverError = document.getElementById('rq-server-err');
const modelLabel = document.getElementById('rq-model');
const discussion = document.getElementById('model-request');
const gift = document.getElementById('gift-amount');
const visit = document.body.dataset.pageType === 'visit';
const rubles = new Intl.NumberFormat('ru-RU');
const amountText = amount => rubles.format(amount) + ' ₽';
const attempts = new Map();
let pair;
let attempt;
let returnTo;

function modelContext(key, placement) {
  const prefix = key?.split('-')[0];
  return {page_path:document.body.dataset.pagePath, placement,
    ...(key ? {category:prefix === 'slipon' ? 'loafers' : prefix, model_id:key} : {})};
}
function showState() {
  form.hidden = Boolean(attempt.accepted);
  done.hidden = !attempt.accepted;
  button.disabled = Boolean(attempt.pending);
  button.textContent = attempt.pending ? 'Отправляем…' : submitLabel;
  form.setAttribute('aria-busy',String(Boolean(attempt.pending)));
  serverError.hidden = !attempt.failed;
  if (attempt.failed) serverError.textContent = 'Отправку пока не удалось подтвердить. Повторите попытку или позвоните в сервис.';
}
function selectPair(key) {
  const id = gift ? (gift.dataset.mode || gift.value) : key;
  if (pair !== key || !attempt || (gift && !attempts.has(id))) {
    form.reset();
    form.querySelectorAll('.err').forEach(el => { el.hidden = true; });
    form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  }
  pair = key;
  if (!attempts.has(id)) attempts.set(id,{});
  attempt = attempts.get(id);
  modelLabel.textContent = key ? categories[key.split('-')[0]] + ' · ' + pairs[key] + ' · ' + key : '';
  modelLabel.hidden = !key;
  showState();
}
function openDiscussion(key, trigger, placement) {
  if (gift) {
    const amount = gift.valueAsNumber;
    selectPair(null);
    modelLabel.hidden = false;
    modelLabel.textContent = gift.dataset.mode === 'full' ? 'Обсудить полную оплату пошива' :
      gift.dataset.mode === 'help' ? 'Помогите подобрать номинал' : 'Номинал сертификата · ' + amountText(amount);
  } else selectPair(key);
  returnTo = trigger;
  discussion.showModal();
  discussion.scrollTop = 0;
  if (attempt.accepted) done.focus({preventScroll:true});
  if (gift) {
    goal('b2_ui_click', {...modelContext(null, 'page'), control_id:'gift_request', action:'open'});
    return;
  }
  if (visit) {
    goal('b2_ui_click', {...modelContext(null, 'booking'), control_id:'master_visit_request', action:'open'});
    return;
  }
  const context = {...modelContext(key, placement),purpose:key ? 'model' : 'tailoring',action:'open'};
  goal('b2_ui_click', {...context,control_id:'discuss'});
  if (key) goal('b2_model_discuss', context);
}
// Wide screens with a mouse: expand the row and inspect the pair on hover.
const swap = change => document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches
  ? document.startViewTransition(change) : change();
function zoomAt(card, event) {
  const box = card.querySelector('.ph').getBoundingClientRect();
  card.querySelector('.ph img').style.transformOrigin =
    `${((event.clientX - box.left) / box.width) * 100}% ${((event.clientY - box.top) / box.height) * 100}%`;
}
function closeCard(card) {
  const done = swap(() => {
    card.classList.remove('open', 'zoomed');
    card.querySelector('[data-photo]').setAttribute('aria-expanded', 'false');
  });
  const settle = () => card.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  done?.finished ? done.finished.then(settle) : settle();
}
function openCard(card, trigger) {
  const img = card.querySelector('.ph img');
  if (!img.dataset.full) { img.dataset.full = '1'; img.srcset = ''; img.src = trigger.href; }
  const done = swap(() => {
    document.querySelectorAll('.mc.open').forEach(other => {
      other.classList.remove('open', 'zoomed');
      other.querySelector('[data-photo]').setAttribute('aria-expanded', 'false');
    });
    card.classList.add('open');
    trigger.setAttribute('aria-expanded', 'true');
  });
  const settle = () => card.scrollIntoView({behavior: 'smooth', block: 'start'});
  done?.finished ? done.finished.then(settle) : settle();
}
document.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  const card = event.target.closest?.('.mc.open');
  document.querySelectorAll('.mc.zoomed').forEach(other => { if (other !== card) other.classList.remove('zoomed'); });
  if (!card || !event.target.closest('.ph') || event.target.closest('.zoom')) { card?.classList.remove('zoomed'); return; }
  zoomAt(card, event);
  card.classList.add('zoomed');
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') document.querySelectorAll('.mc.open').forEach(closeCard);
});

// Mobile: keep the original image, caption and scroll position in place.
function setupInspection() {
  const small = matchMedia('(max-width:760px), (pointer:coarse)');
  let gesture, enlarged, previewTimer;
  const bound = value => Math.max(0, Math.min(1, value));

  function reset() {
    clearTimeout(previewTimer);
    clearTimeout(gesture?.timer);
    gesture = null;
    if (!enlarged) return;
    enlarged.classList.remove('inspecting');
    enlarged.setAttribute('aria-expanded', 'false');
    enlarged = null;
  }

  function focusPoint(event) {
    const {rect, image, plus, x, y} = gesture;
    // Start the plus on the shoe, then track the finger, slightly above its pad.
    const blend = plus ? bound(Math.hypot(event.clientX - x, event.clientY - y) / (rect.height * .32)) : 1;
    const px = bound((event.clientX - rect.left) / rect.width);
    const py = bound((event.clientY - rect.top + 32) / rect.height);
    image.style.transformOrigin = (50 + (100 * px - 50) * blend) + '% ' + (50 + (100 * py - 50) * blend) + '%';
  }

  function show(link, event) {
    const image = link.querySelector('img');
    // Keep the loaded thumbnail visible as the browser fetches the 1280px image.
    image.sizes = '1280px';
    if (event) focusPoint(event);
    else image.style.transformOrigin = '50% 50%';
    enlarged = link;
    link.classList.add('inspecting');
    link.setAttribute('aria-expanded', 'true');
    goal('b2_model_view', modelContext(link.dataset.photo, 'model_card'));
  }

  function press(event) {
    if (!event.isPrimary || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (event.pointerType === 'mouse' && !small.matches) return;
    const link = event.currentTarget;
    reset();
    const plus = !!event.target.closest('.zoom');
    gesture = {link, plus, id:event.pointerId, rect:link.getBoundingClientRect(), image:link.querySelector('img'),
      x:event.clientX, y:event.clientY, start:event.timeStamp};
    link.setPointerCapture(event.pointerId);
    if (plus) show(link, event);
    else gesture.timer = setTimeout(() => show(link, event), 180);
  }

  function move(event) {
    if (event.pointerId !== gesture?.id) return;
    if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) {
      if (!enlarged) { reset(); return; } // A normal swipe over a photo scrolls the page.
      gesture.moved = true;
    }
    if (enlarged) focusPoint(event);
  }

  function release(event) {
    if (event.pointerId !== gesture?.id) return;
    if (event.type !== 'pointerup' || gesture.moved || event.timeStamp - gesture.start >= 180) {
      reset();
      return;
    }
    // A quick tap gives a brief look without leaving a zoom mode switched on.
    clearTimeout(gesture.timer);
    if (!enlarged) show(gesture.link, event);
    gesture = null;
    previewTimer = setTimeout(reset, 350);
  }

  for (const link of document.querySelectorAll('a[data-photo]')) {
    link.addEventListener('pointerdown', press);
    link.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) link.addEventListener(type, release);
    link.addEventListener('touchmove', event => {
      if (event.touches.length > 1) { reset(); return; }
      if (gesture && enlarged === link && event.cancelable) event.preventDefault();
    }, {passive:false});
    link.addEventListener('contextmenu', event => { if (gesture || small.matches) event.preventDefault(); });
    link.addEventListener('dragstart', event => { if (gesture) event.preventDefault(); });
    link.addEventListener('blur', () => { if (enlarged === link) reset(); });
  }
  window.addEventListener('blur', reset);
  window.addEventListener('pagehide', reset);
  window.addEventListener('resize', reset);
  window.addEventListener('scroll', reset, {passive:true});
  document.addEventListener('visibilitychange', reset);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') reset(); });
  small.addEventListener('change', () => {
    reset();
    for (const card of document.querySelectorAll('.mc.open')) {
      card.classList.remove('open', 'zoomed');
      card.querySelector('[data-photo]').setAttribute('aria-expanded','false');
    }
  });
  return (link, event) => {
    if (!small.matches && event.pointerType !== 'touch' && event.pointerType !== 'pen') return false;
    // Keyboard and assistive activation have no held pointer. Toggle until blur or Escape.
    if (event.detail === 0) {
      const wasOpen = enlarged === link;
      reset();
      if (!wasOpen) show(link);
    }
    return true;
  };
}

if (discussion) {
  if (gift) {
    const order = document.querySelector('.amount-select button');
    gift.dataset.discussionModes = '1';
    order.textContent = 'Заказать сертификат';
    order.disabled = false;
    order.hidden = false;
    document.querySelector('.gift-call').hidden = true;
  }
  const inspect = gift || visit ? null : setupInspection();
  document.addEventListener('click', event => {
    const trigger = event.target.closest('a[data-photo],button[data-pair],button[data-discuss-general]');
    if (!trigger) return;
    if (trigger.hasAttribute('data-photo')) {
      if (!inspect) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const key = trigger.dataset.photo;
      if (!Object.hasOwn(pairs,key)) return;
      event.preventDefault();
      if (inspect(trigger, event)) return;
      const card = trigger.closest('.mc');
      if (card.classList.contains('open')) closeCard(card);
      else {
        openCard(card, trigger);
        goal('b2_model_view', modelContext(key, 'model_card'));
      }
    } else {
      openDiscussion(trigger.dataset.pair || null, trigger, 'model_card');
    }
  });
  discussion.querySelector('[data-dismiss]').addEventListener('click', () => discussion.close());
  discussion.addEventListener('click', event => {
    if (event.target !== discussion) return;
    const rect = discussion.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) discussion.close();
  });

  discussion.addEventListener('close', () => {
    if (!discussion.open) returnTo?.focus({preventScroll:true});
  });
} else {
  const params = new URLSearchParams(location.search);
  const matches = Object.keys(pairs).filter(key => pairs[key] === params.get('model'));
  selectPair(Object.hasOwn(pairs,params.get('pair')) ? params.get('pair') : matches.length === 1 ? matches[0] : null);
}

for (const link of document.querySelectorAll('[data-format]')) {
  link.addEventListener('click', () => {
    const option = Array.from(fields.namedItem('format')).find(input => input.value === link.dataset.format);
    if (option) option.checked = true;
    requestAnimationFrame(() => nameField.focus({preventScroll:true}));
  });
}
// The form may finish before analytics-v2.js or its asynchronous /wv.js.
function trackAcceptedLead() {
  const state = () => document.documentElement.dataset.analyticsState;
  function send() {
    if (state() !== 'on' || navigator.globalPrivacyControl === true) return;
    try {
      if (localStorage.getItem('wv_optout') === '1' || localStorage.getItem('breter_analytics_preference') === 'off') return;
      window.wv?.goal?.('lead');
    } catch { /* Analytics must not interfere with a confirmed booking. */ }
  }
  function whenReady() {
    if (state() !== 'on') return;
    if (typeof window.wv?.goal === 'function') send();
    else document.querySelector('script[data-breter-webvisor]')?.addEventListener('load', send, {once:true});
  }
  if (state()) whenReady();
  else document.addEventListener('breter:analytics-state', whenReady, {once:true});
}
function validation(input, message, valid) {
  document.getElementById(message).hidden = valid;
  input.setAttribute('aria-invalid', String(!valid));
  input.setAttribute('aria-describedby', message);
  return valid;
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!attempt || attempt.pending || attempt.accepted) return;
  const name = nameField.value.trim();
  const phone = phoneField.value.trim();
  const invalid = [];
  if (!validation(nameField, 'rq-name-err', name.length > 0 && name.length <= 100)) invalid.push(nameField);
  if (!validation(phoneField, 'rq-phone-err', /^[+\d ()-]+$/.test(phone) && /^\d{10,11}$/.test(phone.replace(/\D/g,'')))) invalid.push(phoneField);
  if (!validation(consentField, 'rq-agree-err', consentField.checked)) invalid.push(consentField);
  if (invalid.length) { invalid[0].focus(); return; }
  let note = fields.namedItem('note').value.trim();
  if (gift) {
    // The existing API allows either a valid giftAmount or an ordinary enquiry.
    // Never use an inactive slider value to label a discussion with the master.
    const mode = gift.dataset.mode;
    const date = fields.namedItem('giftDate')?.value;
    const lines = [];
    if (mode) {
      lines.push(mode === 'full'
        ? 'Подарочный сертификат — обсудить полную оплату пошива.'
        : 'Подарочный сертификат — помочь подобрать номинал.');
      lines.push('https://bretershop.ru/gift/');
    }
    if (date) lines.push('Желаемая дата подарка — ' + date);
    if (note) lines.push(note);
    note = lines.join('\n');
    // Match the server's UTF-16 limit without losing any of the donor's text.
    if (note.length > 1000) {
      const input = fields.namedItem('note');
      const optional = input.closest('details');
      if (optional) optional.open = true;
      serverError.textContent = 'Сократите пожелания на ' + (note.length - 1000) + ' симв.';
      serverError.hidden = false;
      input.focus();
      return;
    }
  }
  const record = attempt;
  const selected = pair;
  record.id ||= newId();
  record.pending = true;
  record.failed = false;
  showState();
  const contact = fields.namedItem('contact').value;
  const format = fields.namedItem('format').value;
  const data = {requestId:record.id, name, phone, contact, format, note,
    pair:selected, consent:true, campaign:campaign(), ...(visit ? {visit:true} : {}), ...(gift && !gift.dataset.mode ? {giftAmount:gift.valueAsNumber} : {})};
  try {
    const response = await fetch(form.action,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),signal:giveUpAfter(30000)});
    if (!response.ok || (await response.json()).ok !== true) throw Error('request failed');
    record.accepted = true;
  } catch {
    record.failed = true;
  } finally {
    record.pending = false;
    if (attempt === record) {
      showState();
      if (record.accepted && (!discussion || discussion.open)) done.focus({preventScroll:true});
    }
  }
  if (record.accepted) {
    trackAcceptedLead();
    const contactCode = {'Звонок':'phone','WhatsApp':'whatsapp','Telegram':'telegram','MAX':'max'}[contact];
    if (gift) return goal('b2_gift_request_success', {...modelContext(null, 'page'), contact:contactCode});
    goal('b2_meeting_request_success', {...modelContext(selected, discussion && !visit ? 'model_card' : 'booking'), contact:contactCode,format});
  }
});
