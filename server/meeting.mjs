import http from 'node:http';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { categories, pairs } from '../assets/pairs.mjs';
import { models, sections } from '../assets/models.mjs';

const formats = new Map([['home','У заказчика'],['atelier','В сервисе'],['later','Решит позже']]);
const channels = new Set(['Звонок','WhatsApp','Telegram','MAX']);
const source = 'UC_A3D87T';
const originator = 'BRETER_SITE_MEETING';
const campaignFields = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function cleanText(value, limit) {
  if (typeof value !== 'string' || value.length > limit) return null;
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim();
}
function htmlText(value) {
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('[','&#91;').replaceAll(']','&#93;');
}
export function leadFields(data) {
  if (!data || typeof data !== 'object' || !uuid.test(data.requestId) || data.consent !== true ||
      !channels.has(data.contact) || !formats.has(data.format)) return null;
  // A call back from the floating contact card: the visitor leaves nothing but a phone number.
  const callback = data.callback === true;
  if (data.callback !== undefined && (!callback || data.contact !== 'Звонок' || data.format !== 'later' ||
      ['name','note','pair','gift','giftAmount','visit'].some(key => data[key] != null))) return null;
  if (data.page !== undefined && (!callback || typeof data.page !== 'string' || !/^\/(?:[a-z0-9_-]+\/)*(?:[a-z0-9_-]+\.html)?$/.test(data.page) || data.page.length > 200)) return null;
  const name = callback ? '' : cleanText(data.name,100), phone = cleanText(data.phone,32), note = cleanText(data.note ?? '',1000);
  if (!name && !callback || !phone || !/^[+\d ()-]+$/.test(phone) || !/^\d{10,11}$/.test(phone.replace(/\D/g,'')) || note === null) return null;
  const pair = data.pair;
  if (pair != null && (typeof pair !== 'string' || !Object.hasOwn(models,pair) && !Object.hasOwn(pairs,pair))) return null;
  // Catalogue pairs come first. The earlier codes stay valid for pages that were opened long ago.
  const model = pair != null && Object.hasOwn(models,pair) ? models[pair] : null;
  const [group] = pair?.split('-') ?? [];
  const gift = data.giftAmount;
  // A certificate request needs no amount: the master helps to choose it.
  if (data.gift !== undefined && (data.gift !== true || pair != null || data.format !== 'later')) return null;
  if (data.visit !== undefined && (data.visit !== true || pair != null || gift !== undefined || data.gift !== undefined || data.format !== 'home')) return null;
  if (gift !== undefined && (!Number.isInteger(gift) || gift < 30000 || gift > 500000 ||
      gift % 1000 !== 0 || pair != null || data.format !== 'later')) return null;
  const certificate = data.gift === true || gift !== undefined;
  const amount = gift && new Intl.NumberFormat('ru-RU').format(gift) + ' ₽';
  const title = callback ? 'Обратный звонок' : data.visit ? 'Выезд мастера' : certificate ? 'Подарочный сертификат' + (amount ? ' — ' + amount : '') : model ? sections[group] + ' — ' + model[0] + ' № ' + pair.slice(group.length+1) : pair ? categories[group] + ' — ' + pairs[pair] + ' (' + pair + ')' : 'Встреча с мастером';
  const details = ['Сайт: bretershop.ru',callback ? 'Посетитель оставил только номер телефона' : certificate ? 'Номинал сертификата: '+(amount || 'обсудить с заказчиком') : 'Формат встречи: '+formats.get(data.format), 'Способ связи: '+data.contact,
    'Не звонить: '+(data.contact === 'Звонок' ? 'нет' : 'да')];
  if (callback && data.page) details.push('Страница: https://bretershop.ru'+data.page);
  if (certificate) details.push('Страница: https://bretershop.ru/gift/');
  if (data.visit) details.push('Страница: https://bretershop.ru/vyezd-mastera/');
  if (model) {
    details.push('Модель: '+model[0]+' № '+pair.slice(group.length+1), 'Материал: '+model[1]);
    if (model[2]) details.push('Папка на Диске: '+model[2]);
    details.push('Страница модели: https://bretershop.ru/catalog/'+group+'/'+pair.slice(group.length+1)+'/');
  } else if (pair) {
    const section = group === 'slipon' ? 'loafers' : group;
    details.push('Модель: '+pairs[pair], 'Код модели: '+pair, 'Страница модели: https://bretershop.ru/catalog/'+section+'/#'+pair);
  }
  if (note) details.push('Комментарий: '+htmlText(note));
  details.push('Получено согласие на обработку персональных данных: https://bretershop.ru/legal/consent-booking.html');
  const fields = {TITLE:'Бретёр — '+title, ...(callback ? {} : {NAME:name}), PHONE:[{VALUE:phone,VALUE_TYPE:'MOBILE'}],
    SOURCE_ID:source, ORIGINATOR_ID:originator, ORIGIN_ID:data.requestId, COMMENTS:details.join('\n')};
  for (const key of campaignFields) {
    const value = cleanText(data.campaign?.[key],200);
    if (value) fields[key.toUpperCase()] = value;
  }
  return fields;
}

function crmClient(raw) {
  if (typeof raw !== 'string' || !/^https:\/\/breter\.bitrix24\.ru\/rest\/\d+\/[A-Za-z0-9_-]+\/$/.test(raw)) {
    throw Error('Invalid Bitrix24 server configuration');
  }
  return async (method, params) => {
    const res = await fetch(new URL(method+'.json',raw), {method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(9000)});
    const body = await res.json();
    if (!res.ok || !Object.hasOwn(body,'result') || body.error) throw Error('CRM did not confirm the operation');
    return body.result;
  };
}

export function meetingServer(crm) {
  const pending = new Map();
  async function submit(fields) {
    const matches = await crm('crm.lead.list',{filter:{'=ORIGINATOR_ID':originator,'=ORIGIN_ID':fields.ORIGIN_ID},
      select:['ID','ORIGINATOR_ID','ORIGIN_ID']});
    if (!Array.isArray(matches)) throw Error('CRM lookup failed');
    if (matches.length) {
      if (matches.some(row=>row.ORIGINATOR_ID === originator && row.ORIGIN_ID === fields.ORIGIN_ID && /^[1-9]\d*$/.test(row.ID))) return;
      throw Error('Unconfirmed CRM match');
    }
    const id = await crm('crm.lead.add',{fields});
    if (!Number.isSafeInteger(id) || id < 1) throw Error('CRM did not return a lead number');
  }
  return http.createServer(async (req,res) => {
    function reply(status) {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      res.end(JSON.stringify({ok:status===201}));
    }
    if (req.url !== '/api/meeting-request') return reply(404);
    if (req.method !== 'POST') return reply(405);
    if (req.headers.origin !== 'https://bretershop.ru') return reply(403);
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415);
    const chunks = [];
    let size=0, data;
    try {
      for await (const chunk of req) {
        size+=chunk.length;
        if(size>16384) return reply(413);
        chunks.push(chunk);
      }
      data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {return reply(400);}
    const fields=leadFields(data);
    if(!fields) return reply(422);
    const key=fields.ORIGIN_ID;
    if (!pending.has(key)) pending.set(key,submit(fields).finally(()=>pending.delete(key)));
    try {await pending.get(key);reply(201);}
    catch {reply(502);}
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  meetingServer(crmClient(process.env.BITRIX24_WEBHOOK_URL)).listen(Number(process.env.PORT || 4175),'127.0.0.1');
}
