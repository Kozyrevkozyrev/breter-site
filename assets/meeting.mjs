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
const params = new URLSearchParams(location.search);
let pair = params.get('pair');
if (!Object.hasOwn(pairs, pair)) {
  const matches = Object.keys(pairs).filter(key => pairs[key] === params.get('model'));
  pair = matches.length === 1 ? matches[0] : null;
}
if (pair) {
  const model = document.getElementById('rq-model');
  model.textContent = categories[pair.split('-')[0]] + ' · ' + pairs[pair] + ' · ' + pair;
  model.hidden = false;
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

let requestId;
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  const name = nameField.value.trim();
  const phone = phoneField.value.trim();
  const invalid = [];
  if (!validation(nameField, 'rq-name-err', name.length > 0 && name.length <= 100)) invalid.push(nameField);
  if (!validation(phoneField, 'rq-phone-err', /^[+\d ()-]+$/.test(phone) && /^\d{10,11}$/.test(phone.replace(/\D/g,'')))) invalid.push(phoneField);
  if (!validation(consentField, 'rq-agree-err', consentField.checked)) invalid.push(consentField);
  if (invalid.length) { invalid[0].focus(); return; }

  serverError.hidden = true;
  button.disabled = true;
  button.textContent = 'Отправляем…';
  form.setAttribute('aria-busy','true');
  requestId ||= crypto.randomUUID();
  const contact = fields.namedItem('contact').value;
  const format = fields.namedItem('format').value;
  const data = {requestId, name, phone, contact, format, note:fields.namedItem('note').value.trim(),
    pair, consent:true, campaign:campaign()};
  try {
    const response = await fetch(form.action, {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data), signal:AbortSignal.timeout(30000)});
    if (!response.ok || (await response.json()).ok !== true) throw Error('request failed');
  } catch {
    serverError.textContent = 'Отправку пока не удалось подтвердить. Повторите попытку или позвоните в ателье.';
    serverError.hidden = false;
    button.disabled = false;
    button.textContent = 'Отправить заявку';
    form.removeAttribute('aria-busy');
    return;
  }
  form.removeAttribute('aria-busy');
  form.hidden = true;
  done.hidden = false;
  done.focus({preventScroll:true});
  const contactCode = {'Звонок':'phone','WhatsApp':'whatsapp','Telegram':'telegram','MAX':'max'}[contact];
  goal('b2_meeting_request_success', {page_path:'/', placement:'booking', contact:contactCode, format,
    ...(pair ? {category:pair.split('-')[0],model_id:pair} : {})});
});
