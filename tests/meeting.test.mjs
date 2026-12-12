import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {mkdtemp,symlink,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {leadFields,meetingServer} from '../server/meeting.mjs';
import {pairs} from '../assets/pairs.mjs';

function sample(overrides={}) {
  return {requestId:randomUUID(),name:'Тест',phone:'+7 (000) 000-00-00',contact:'MAX',format:'atelier',
    note:'Тестовая заявка',pair:'boots-02',consent:true,...overrides};
}
test('the service starts through the active release directory symlink',async t=>{
  const scratch=await mkdtemp(path.join(tmpdir(),'breter-meeting-test-'));
  const current=path.join(scratch,'current');
  await symlink(fileURLToPath(new URL('..',import.meta.url)),current,'junction');
  t.after(()=>rm(scratch,{recursive:true,force:true}));
  const socket=createServer();
  await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
  const port=socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  const child=spawn(process.execPath,[path.join(current,'server','meeting.mjs')],{
    env:{...process.env,PORT:String(port),BITRIX24_WEBHOOK_URL:'https://breter.bitrix24.ru/rest/1/test-placeholder/'},stdio:'ignore'});
  t.after(()=>child.kill());
  for(let attempt=0;attempt<30;attempt++){
    if(child.exitCode!==null) assert.fail('Service stopped before listening');
    try{
      const r=await fetch('http://127.0.0.1:'+port+'/api/meeting-request');
      assert.equal(r.status,405);
      return;
    }catch(e){if(!(e instanceof TypeError))throw e;}
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.fail('Timed out waiting for the service');
});
test('every card sends its own model, category and contact choice',async()=>{
  const html=await readFile(new URL('../catalog.html',import.meta.url),'utf8');
  const keys=Array.from(html.matchAll(/<button[^>]+data-pair="([a-z]+-\d+)"[^>]*>/g),m=>m[1]);
  assert.deepEqual(keys.sort(),Object.keys(pairs).sort());
  const photos=Array.from(html.matchAll(/href="\/img\/models\/([a-z]+-\d+)\.webp(?:\?[^"]*)?" data-photo="\1"/g),m=>m[1]);
  assert.deepEqual(photos.sort(),keys);
  const thumbnails=Array.from(html.matchAll(/src="\/img\/models\/thumb\/([a-z]+-\d+)\.webp"/g),m=>m[1]);
  assert.deepEqual(thumbnails.sort(),keys);
  assert.match(html,/id="model-request"[\s\S]+?action="\/api\/meeting-request"/);
  assert.equal((html.match(/class="catalog-channel" href="https:\/\/t\.me\/\+DP8rJ5GLBr44MzIy"/g)||[]).length,5);
  for(const key of keys) {
    const fields=leadFields(sample({pair:key,campaign:{utm_campaign:'test'}}));
    assert.ok(fields.TITLE.includes(pairs[key]));
    const section = key.split('-')[0].replace('slipon','loafers');
    assert.ok(fields.COMMENTS.includes('https://bretershop.ru/catalog/'+section+'/#'+key));
    assert.ok(fields.COMMENTS.includes('Код модели: '+key));
    assert.ok(fields.COMMENTS.includes('Формат встречи: В сервисе'));
    assert.ok(fields.COMMENTS.includes('Не звонить: да'));
    assert.equal(fields.UTM_CAMPAIGN,'test');
    assert.equal(fields.SOURCE_ID,'UC_A3D87T');
  }
  assert.match(leadFields(sample({pair:null,contact:'Звонок',format:'home'})).TITLE,/Встреча с мастером/);
  for (const bad of [{pair:'not-in-catalog'},{consent:false},{contact:'other'},{format:'other'},{phone:'bad'},{requestId:'bad'}]) {
    assert.equal(leadFields(sample(bad)),null);
  }
});
test('only confirmed CRM records succeed and retries reuse the same record',async t=>{
  const saved=new Map();
  let adds=0, fail=true;
  const server=meetingServer(async (method,params)=>{
    if(method==='crm.lead.list'){
      const id=params.filter['=ORIGIN_ID'];
      return saved.has(id)?[{ID:'42',ORIGINATOR_ID:'BRETER_SITE_MEETING',ORIGIN_ID:id}]:[];
    }
    adds++;
    if(fail) throw Error('CRM unavailable');
    saved.set(params.fields.ORIGIN_ID,params.fields);
    return 42;
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url='http://127.0.0.1:'+server.address().port+'/api/meeting-request';
  const post=(data,origin='https://bretershop.ru')=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
  const body=sample();
  assert.equal((await post({...body,consent:false})).status,422);
  assert.equal((await post(body,'https://example.org')).status,403);
  const refused=await post(body);
  assert.equal(refused.status,502);
  assert.deepEqual(await refused.json(),{ok:false});
  fail=false;
  const accepted=await Promise.all([post(body),post(body)]);
  assert.ok(accepted.every(r=>r.status===201));
  assert.deepEqual(await (await post(body)).json(),{ok:true});
  assert.equal(saved.size,1);
  assert.equal(adds,2);
});

test('gift requests carry the selected amount without mixing a catalog model or a fitting',()=>{
  const gift=giftAmount=>sample({pair:null,format:'later',giftAmount});
  for (const n of [30000,80000,161000,500000]) {
    const fields=leadFields(gift(n));
    assert.match(fields.TITLE,/Подарочный сертификат/);
    assert.ok(fields.TITLE.replace(/\s/g,'').includes(String(n)+'₽'));
    assert.match(fields.COMMENTS,/bretershop\.ru\/gift\//);
    assert.doesNotMatch(fields.COMMENTS,/Формат встречи/);
  }
  for(const n of [null,-1,29000,'80000',81001,30000.5,501000]) assert.equal(leadFields(gift(n)),null);
  assert.equal(leadFields(sample({giftAmount:80000})),null);
  assert.equal(leadFields({...gift(80000),pair:'boots-01'}),null);
  assert.equal(leadFields({...gift(80000),consent:false}),null);
});

test('visiting a customer is distinct from a standard booking, model or certificate',()=>{
  const visit=sample({pair:null,format:'home',visit:true});
  const fields=leadFields(visit);
  assert.match(fields.TITLE,/Выезд мастера/);
  assert.ok(fields.COMMENTS.includes('https://bretershop.ru/vyezd-mastera/'));
  assert.ok(fields.COMMENTS.includes('Формат встречи: У заказчика'));
  for(const invalid of [{pair:'slipon-03'},{giftAmount:90000},{format:'later'},{visit:'yes'}]){
    assert.equal(leadFields({...visit,...invalid}),null);
  }
});
