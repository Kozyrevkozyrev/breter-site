import { campaign, goal } from './site.mjs';
import { categories, pairs } from './pairs.mjs';

const form = document.querySelector('form.rq');
const done = document.querySelector('.rq-done');
const fields = form.elements;
const nameField = fields.namedItem('name');
const phoneField = fields.namedItem('phone');
const consentField = fields.namedItem('agree');
const button = form.querySelector('button[type="submit"]');
const serverError = document.getElementById('rq-server-err');
const modelLabel = document.getElementById('rq-model');
const photo = document.getElementById('model-photo');
const discussion = document.getElementById('model-request');
const attempts = new Map();
let pair;
let attempt;
let photoKey;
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
  button.textContent = attempt.pending ? 'Отправляем…' : 'Отправить заявку';
  form.setAttribute('aria-busy',String(Boolean(attempt.pending)));
  serverError.hidden = !attempt.failed;
  if (attempt.failed) serverError.textContent = 'Отправку пока не удалось подтвердить. Повторите попытку или позвоните в ателье.';
}
function selectPair(key) {
  if (pair !== key || !attempt) {
    form.reset();
    form.querySelectorAll('.err').forEach(el => { el.hidden = true; });
    form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  }
  pair = key;
  if (!attempts.has(key)) attempts.set(key,{});
  attempt = attempts.get(key);
  modelLabel.textContent = key ? categories[key.split('-')[0]] + ' · ' + pairs[key] + ' · ' + key : '';
  modelLabel.hidden = !key;
  showState();
}
function openDiscussion(key, trigger, placement) {
  selectPair(key);
  returnTo = trigger;
  discussion.showModal();
  discussion.scrollTop = 0;
  if (attempt.accepted) done.focus({preventScroll:true});
  const context = {...modelContext(key, placement),purpose:key ? 'model' : 'tailoring',action:'open'};
  goal('b2_ui_click', {...context,control_id:'discuss'});
  if (key) goal('b2_model_discuss', context);
}
if (discussion) {
  const large = document.getElementById('photo-large');
  document.addEventListener('click', event => {
    const trigger = event.target.closest('a[data-photo],button[data-pair],button[data-discuss-general]');
    if (!trigger) return;
    if (trigger.hasAttribute('data-photo')) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const key = trigger.dataset.photo;
      if (!Object.hasOwn(pairs,key)) return;
      event.preventDefault();
      photoKey = key;
      large.src = trigger.href;
      large.alt = pairs[key];
      large.style.setProperty('--shoe-mask','url(/assets/model-shapes/' + key + '.svg)');
      document.getElementById('photo-title').textContent = pairs[key];
      photo.showModal();
      goal('b2_model_view', modelContext(key, 'model_card'));
    } else {
      openDiscussion(trigger.dataset.pair || null, trigger, 'model_card');
    }
  });
  document.getElementById('photo-discuss').addEventListener('click', () => {
    const trigger = document.getElementById(photoKey).querySelector('[data-photo]');
    photo.close();
    openDiscussion(photoKey,trigger,'model_viewer');
  });
  for (const dialog of [discussion,photo]) {
    dialog.querySelector('[data-dismiss]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }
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
  const record = attempt;
  const selected = pair;
  record.id ||= crypto.randomUUID();
  record.pending = true;
  record.failed = false;
  showState();
  const contact = fields.namedItem('contact').value;
  const format = fields.namedItem('format').value;
  const data = {requestId:record.id, name, phone, contact, format, note:fields.namedItem('note').value.trim(),
    pair:selected, consent:true, campaign:campaign()};
  try {
    const response = await fetch(form.action,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),signal:AbortSignal.timeout(30000)});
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
    const contactCode = {'Звонок':'phone','WhatsApp':'whatsapp','Telegram':'telegram','MAX':'max'}[contact];
    goal('b2_meeting_request_success', {...modelContext(selected, discussion ? 'model_card' : 'booking'), contact:contactCode,format});
  }
});
