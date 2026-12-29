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
import {leadFields,meetingServer,boardLead,boardClient} from '../server/meeting.mjs';
import {pairs} from '../assets/pairs.mjs';
import {models,sections} from '../assets/models.mjs';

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
test('the request service knows every model and the retired models page shows no cards',async()=>{
  const html=await readFile(new URL('../catalog.html',import.meta.url),'utf8');
  // The page only lists the names the builder needs and opens the models block on the home page.
  const keys=Array.from(html.matchAll(/<i data-pair="([a-z]+-\d+)">/g),m=>m[1]);
  assert.deepEqual(keys.sort(),Object.keys(pairs).sort());
  assert.doesNotMatch(html,/<button[^>]+data-pair=|src="\/img\/models\//);
  assert.match(html,/location\.replace\('\/' \+ location\.search/);
  assert.match(html,/id="model-request"[\s\S]+?action="\/api\/meeting-request"/);
  // Codes that now belong to a catalogue pair are checked below.
  for(const key of keys.filter(key=>!models[key])) {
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
test('a request from a pair page names the pair, its material and its page',()=>{
  assert.ok(Object.keys(models).length>=270);
  for(const [id,[name,note,folder]] of Object.entries(models)) {
    const section=id.split('-')[0], number=id.slice(section.length+1);
    const {TITLE,COMMENTS}=leadFields(sample({pair:id}));
    assert.equal(TITLE,'Бретёр — '+sections[section]+' — '+name+' № '+number);
    assert.ok(COMMENTS.includes('Модель: '+name+' № '+number+'\nМатериал: '+note+'\n'),id);
    assert.ok(COMMENTS.includes('https://bretershop.ru/catalog/'+section+'/'+number+'/'),id);
    if(folder) assert.ok(COMMENTS.includes('Папка на Диске: '+folder),id);
  }
  for(const pair of ['oxfords-9999','constructor','__proto__','']) assert.equal(leadFields(sample({pair})),null);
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
  // The page asks for no amount.
  const plain=sample({pair:null,format:'later',gift:true});
  assert.match(leadFields(plain).TITLE,/Подарочный сертификат$/);
  assert.match(leadFields(plain).COMMENTS,/обсудить с заказчиком[\s\S]*bretershop\.ru\/gift\//);
  assert.doesNotMatch(leadFields(plain).COMMENTS,/Формат встречи/);
  for(const invalid of [{gift:false},{gift:'yes'},{pair:'boots-01'},{format:'atelier'},{format:'home',visit:true}]) assert.equal(leadFields({...plain,...invalid}),null);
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

test('a call back needs only a phone number and consent',()=>{
  const call={requestId:randomUUID(),callback:true,phone:'+7 000 000-00-00',contact:'Звонок',format:'later',page:'/catalog/boots/407/',consent:true,campaign:{utm_source:'test'}};
  const fields=leadFields(call);
  assert.equal(fields.TITLE,'Бретёр — Обратный звонок');
  assert.ok(!Object.hasOwn(fields,'NAME'));
  assert.equal(fields.PHONE[0].VALUE,'+7 000 000-00-00');
  assert.ok(fields.COMMENTS.includes('Не звонить: нет'));
  assert.ok(fields.COMMENTS.includes('Страница: https://bretershop.ru/catalog/boots/407/'));
  assert.ok(fields.COMMENTS.includes('legal/consent-booking.html'));
  assert.equal(fields.UTM_SOURCE,'test');
  assert.ok(leadFields({...call,page:'/'}) && leadFields({...call,page:undefined}));
  for(const invalid of [{callback:false},{callback:'yes'},{consent:false},{phone:''},{phone:'123'},{contact:'MAX'},{format:'home'},{name:'Тест'},{note:'текст'},
    {pair:'boots-02'},{gift:true},{visit:true},{page:'https://example.org/'},{page:'//example.org/'},{page:'/a/?b=1'},{page:7}]) assert.equal(leadFields({...call,...invalid}),null,JSON.stringify(invalid));
  // The ordinary form still asks for a name.
  assert.equal(leadFields(sample({name:''})),null);
  assert.equal(leadFields(sample({page:'/'})),null);
});

test('the board gets the same request in its own words',()=>{
  const id=Object.keys(models)[0], group=id.split('-')[0], number=id.slice(group.length+1), session='a'.repeat(24);
  const lead=boardLead(sample({pair:id,session,campaign:{utm_source:'yandex'}}));
  assert.deepEqual([lead.kind,lead.pair,lead.format,lead.visit,lead.campaign.utm_source],
    ['pair',{name:models[id][0],material:models[id][1],path:'/catalog/'+group+'/'+number+'/'},'В сервисе',session,'yandex']);
  assert.ok(leadFields(sample({pair:id,session})),'the visit number does not disturb the ordinary request');
  assert.equal(boardLead(sample({pair:null})).kind,'meet');
  assert.deepEqual([boardLead(sample({pair:null,format:'home',visit:true})).kind,boardLead(sample({pair:null,format:'later',gift:true})).kind],['visit','gift']);
  const call=boardLead({requestId:randomUUID(),callback:true,phone:'+7 000 000-00-00',contact:'Звонок',format:'later',page:'/gift/',consent:true,session:'<script>'});
  assert.deepEqual([call.kind,call.name,call.page,call.format,call.visit],['call','','/gift/',undefined,undefined]);
});
test('Webvisor is reached only inside the server and only with a proper key',()=>{
  const key='k'.repeat(40), log=console.error;
  console.error=()=>{};
  try{
    assert.equal(boardClient(undefined,undefined),null);
    for(const [url,k] of [['http://127.0.0.1:3000/api/intake',undefined],['http://127.0.0.1:3000/api/intake','short'],['https://example.org/api/intake',key],['http://127.0.0.1.example.org:80/api/intake',key],[undefined,key]]) assert.equal(boardClient(url,k),null);
  }finally{console.error=log;}
  assert.equal(typeof boardClient('http://127.0.0.1:3000/api/intake',key),'function');
});
test('one confirmed copy is enough, and the board learns what Bitrix24 answered',async t=>{
  let crmUp=true, boardUp=true, seen=[];
  const crm=async method=>{if(!crmUp)throw Error('down');return method==='crm.lead.list'?[]:42;};
  const board=async(path,body)=>{if(!boardUp)throw Error('down');seen.push([path,body]);};
  const server=meetingServer(crm,board,[60,60]);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const post=async()=>(await fetch('http://127.0.0.1:'+server.address().port+'/api/meeting-request',{method:'POST',
    headers:{Origin:'https://bretershop.ru','Content-Type':'application/json'},body:JSON.stringify(sample())})).status;
  const take=async n=>{for(let i=0;i<100&&seen.length<n;i++)await new Promise(resolve=>setTimeout(resolve,10));return seen.splice(0).map(([path,b])=>path+(path==='/bitrix'?' '+b.ok:''));};
  assert.equal(await post(),201);
  assert.deepEqual(await take(2),['/lead','/bitrix true']);
  crmUp=false;
  assert.equal(await post(),201);
  assert.deepEqual(await take(2),['/lead','/bitrix false']);
  crmUp=true;boardUp=false;
  assert.equal(await post(),201);
  assert.deepEqual(seen,[]);
  boardUp=true;
  assert.deepEqual(await take(2),['/lead','/bitrix true'],'the board catches up after a restart');
  crmUp=boardUp=false;
  assert.equal(await post(),502);
});
