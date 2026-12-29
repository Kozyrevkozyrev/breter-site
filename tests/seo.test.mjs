import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { models } from '../assets/models.mjs';

const origin = 'https://bretershop.ru';
const root = fileURLToPath(new URL('../', import.meta.url));

test('built pages have unique metadata, valid catalogue targets, and a non-indexable 404', t => {
  const temp = mkdtempSync(join(tmpdir(), 'breter-site-test-'));
  t.after(() => rmSync(temp, {recursive:true, force:true}));
  mkdirSync(join(temp, 'downloads'));
  for (const pdf of ['Breter-Classic-2026.pdf', 'Breter-Boots-2026-2027.pdf']) {
    writeFileSync(join(temp,'downloads',pdf), '');
  }
  execFileSync(process.platform === 'win32' ? 'python' : 'python3', [
    'deploy/build_release.py','--target',join(temp,'test'), '--legacy',temp,'--commit','a'.repeat(40)
  ], {cwd:root});
  const read = path => readFileSync(join(temp,'test','public',path),'utf8');
  const pages = new Map(), titles = new Set(), descriptions = new Set();
  for (const [,url] of read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)) {
    assert.equal(new URL(url).origin,origin);
    const path = new URL(url).pathname;
    assert.ok(!pages.has(path),path);
    const html = read(path+'index.html');
    pages.set(path,html);
    assert.ok(html.includes('<link rel="canonical" href="'+url+'">'),path);
    assert.equal((html.match(/<h1\b/g) || []).length,1,path);
    const title = html.match(/<title>(.+?)<\/title>/)?.[1];
    const desc = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title && desc && !titles.has(title) && !descriptions.has(desc),path);
    titles.add(title);
    descriptions.add(desc);
    assert.doesNotMatch(html,/<meta name="robots"[^>]+noindex/i,path);
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)];
    assert.ok(schemas.length,path);
    for (const [,text] of schemas) JSON.parse(text);
    // Builder code must never reach the page.
    assert.doesNotMatch(html.replace(/<(script|style)[\s\S]*?<\/\1>/g,''),/\{["']|\w\.get\(|\{\w+\}/,path);
  }
  // The catalogue: the home page opens sections, a section shows every one of its pairs, a pair page asks to repeat it.
  const slugs = ['classic','oxfords','derby','monks','boots','loafers','sneakers','snikery','soft','summer'];
  const index = pages.get('/catalog/');
  for (const slug of slugs) assert.ok(index.includes('class="cat__i" href="/catalog/'+slug+'/"'),slug);
  for (const slug of ['classic','boots','loafers','sneakers','soft']) {
    assert.ok(pages.get('/').includes('class="cat__i" href="/catalog/'+slug+'/"'),slug);
  }
  assert.ok(pages.get('/').includes('id="catalog"'));
  const pairPages = [...pages.keys()].filter(path=>/^\/catalog\/[a-z]+\/[0-9-]+\/$/.test(path));
  const data = JSON.parse(readFileSync(join(root,'content/models.json'),'utf8')), hidden = new Set(data.filter(m=>m.hidden).map(m=>m.id));
  assert.equal(pairPages.length,data.length-hidden.size);
  assert.deepEqual(models,Object.fromEntries(data.map(m=>[m.id,[m.name,m.note,m.disk ?? '']])));
  // A pair taken out of the catalogue keeps its address, which opens the section, and no page links to it.
  for (const id of hidden) {
    const [section,number] = id.split('-'), path = '/catalog/'+section+'/'+number+'/';
    assert.ok(read(path+'index.html').includes('<meta http-equiv="refresh" content="0; url=/catalog/'+section+'/">'),id);
    assert.ok(![...pages.values()].some(html=>html.includes(path)),id);
  }
  // The classics are oxfords and derbies in the order of their numbers. Monks have a section of their own.
  const classic = [...pages.get('/catalog/classic/').matchAll(/<li class="cg__i"[^>]*><a href="\/catalog\/([a-z]+)\/([0-9-]+)\/"/g)].map(m=>m[1]+'-'+m[2]);
  assert.deepEqual(classic,data.filter(m=>/^(oxfords|derby)-/.test(m.id) && !m.hidden).map(m=>m.id));
  const listed = new Set();
  for (const slug of slugs) {
    const html = pages.get('/catalog/'+slug+'/');
    assert.match(html,/<figure class="ct-cover">[\s\S]+?<h1 /,slug);
    assert.match(html,/id="form"/,slug);
    assert.match(html,/Стоимость пошива<\/h2>[\s\S]+?от&nbsp;80&nbsp;000&nbsp;₽/,slug);
    assert.equal(html.match(/<li class="cg__i"/g)?.length,html.match(/<span class="cg__m" aria-hidden="true">Подробнее<svg /g)?.length,'Подробнее');
    const own = [...html.matchAll(/<li class="cg__i"[^>]*><a href="([^"]+)"/g)].map(m=>m[1]);
    assert.ok(own.length>=3,slug);
    for (const path of own) listed.add(path);
  }
  assert.deepEqual([...listed].sort(),[...pairPages].sort());
  for (const [id,[name,note]] of Object.entries(models)) {
    if (hidden.has(id)) continue;
    const [section] = id.split('-'), path = '/catalog/'+section+'/'+id.slice(section.length+1)+'/', html = pages.get(path);
    assert.ok(html?.includes('data-pair="'+id+'"'),id);
    assert.ok(html.replaceAll('\u00a0',' ').replace(/<\/?span[^>]*>/g,'').includes('<h1 class="h">'+name+'</h1>') && name && note,id);
    const product = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph'].find(n=>n['@type']==='Product');
    assert.equal(product.url,origin+path);
    assert.equal(product.offers.lowPrice,80000);
    assert.equal(product.image.length,data.find(m=>m.id===id).photos,id);
    assert.ok(product.image.every(shot=>shot.contentUrl.startsWith(origin+'/img/catalog/') && shot.copyrightNotice==='© Бретёр, 2026'),id);
    if (!/^soft-0[12]$/.test(id)) assert.equal(html.match(/ data-zoom="/g)?.length,product.image.length,id);
    // Pairs shown by rendered pictures never claim to be photographed live.
    const {render,side} = data.find(m=>m.id===id);
    assert.match(html,render ? /<p class="pg__c">©&nbsp;Бретёр,&nbsp;2026<\/p>/ : /<p class="pg__c">©&nbsp;Бретёр,&nbsp;2026\. Живые фотографии этой пары/,id);
    if (render) assert.doesNotMatch(html,/Живые фотографии|повторение этой пары/,id);
    assert.ok(html.includes('<span class="cu">на '+(render ? 'пошив' : 'повторение')+' этой пары</span>'),id);
    // The side view opens the gallery and stands on the card.
    const base = '/img/catalog/'+section+'/'+id.slice(section.length+1)+'/', first = side ?? 1;
    assert.ok(html.match(/<div class="pg__track"[^>]*><figure><img src="([^"]+)"/)?.[1]===base+first+'.webp',id);
    assert.ok(pages.get('/catalog/'+section+'/').includes('<img src="'+base+'s'+first+'.webp"'),id);
    assert.ok(read('llms.txt').includes(']('+origin+path+')'),id);
  }
  // Browsers keep styles and scripts by their version: the version must follow the contents on every page.
  const stamps = new Map();
  for (const [path,html] of pages) for (const [,file,stamp] of html.matchAll(/\/assets\/breter\/([a-z0-9.-]+\.(?:css|js))\?v=([0-9a-f]{10})"/g)) {
    if (!stamps.has(file)) stamps.set(file,createHash('sha256').update(readFileSync(join(root,'assets/breter',file),'utf8').replaceAll('\r\n','\n')).digest('hex').slice(0,10));
    assert.equal(stamp,stamps.get(file),path+' '+file);
  }
  assert.ok(stamps.has('menu.css') && stamps.has('main.js'));
  // No page may lead to a missing page, photograph, script or place on a page.
  const files = new Map();
  for (const [path,html] of pages) {
    for (const [,link] of html.matchAll(/(?:href|src|srcset|data-second|data-zoom)="(\/[^"/][^"]*|\/)"/g)) {
      const {pathname,hash} = new URL(link,origin);
      if (!files.has(pathname)) files.set(pathname,existsSync(join(temp,'test','public',decodeURIComponent(pathname),pathname.endsWith('/')?'index.html':'')));
      assert.ok(files.get(pathname) || pathname.startsWith('/downloads/'),path+' -> '+link);
      if (hash && pathname.startsWith('/catalog/')) assert.ok(pages.get(pathname).includes('id="'+hash.slice(1)+'"'),path+' -> '+link);
    }
  }
  // Every address the earlier sites' pages are sent to exists, block on the home page included.
  const rules = readFileSync('deploy/nginx-locations.conf','utf8');
  const moved = [...rules.matchAll(/(?:return 301 "?|set \$breter_to )(\/[a-z./-]*)(?:\$is_args\$args)?(?:#([a-z]+))?"?;/g)];
  assert.ok(moved.length>30);
  for (const [,to,block] of moved) {
    assert.ok(existsSync(join(temp,'test','public',to,to.endsWith('/')?'index.html':'')),'redirect to '+to);
    if (block) assert.ok(read('index.html').includes('id="'+block+'"'),'redirect to #'+block);
  }
  assert.ok(existsSync(join(temp,'test','public','img/favicon.ico')));
  const articles = [...pages].filter(([path])=>/^\/journal\/[a-z0-9-]+\/$/.test(path));
  assert.equal(articles.length,59);
  const guide = read('llms.txt');
  for (const [path,html] of articles) {
    const node = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph'].find(n=>n['@type']==='Article');
    assert.match(node.dateModified,/^\d{4}-\d\d-\d\d$/,path);
    assert.equal(node.author.name,'Бретёр',path);
    assert.ok(read('sitemap.xml').includes('<loc>'+origin+path+'</loc><lastmod>'+node.dateModified+'</lastmod>'),path);
    assert.ok(guide.includes('('+origin+path+')'),path);
  }
  // Every article leads on to at least two others by meaning, and none is left without a link to it.
  const linked = new Set();
  for (const [path,html] of articles) {
    const text = html.match(/<div class="article-copy">([\s\S]+?)<div class="editorial-next">/)[1];
    const targets = new Set([...text.matchAll(/href="(\/journal\/[^"]*)"/g)].map(m=>m[1]));
    assert.ok(targets.size>=2,path+' links to '+targets.size);
    assert.ok(!targets.has(path),path+' links to itself');
    for (const target of targets) { assert.ok(pages.has(target),path+' -> '+target); linked.add(target); }
    const parts = [...html.matchAll(/<h2 id="part-(\d+)">/g)].map(m=>+m[1]);
    assert.deepEqual(parts,parts.map((_,i)=>i+1),path);
  }
  assert.deepEqual(articles.map(([path])=>path).filter(path=>!linked.has(path)),[]);
  // Articles show no pair photographs. The first button opens the catalogue or its section.
  for (const [path,html] of articles) assert.ok(!html.includes('/img/models/'),path);
  for (const [path,html] of articles) assert.match(html,/class="editorial-next"><a class="pill" href="\/catalog\/([a-z]+\/)?"/,path);
  // Analytics finds the journal search and its results by these hooks.
  const journal = pages.get('/journal/'), analytics = read('analytics-v2.js');
  assert.match(journal,/<div class="journal-tools"[^>]*>[\s\S]+?<input type="search"/);
  assert.match(journal,/<div id="journal-items"><a [^>]*data-topic=/);
  assert.ok(analytics.includes("'.journal-tools input'") && analytics.includes('#journal-items [data-topic]'));
  // The certificate is a plain request: no slider, no amounts in the search snippet or the structured data.
  for (const path of ['/','/gift/']) assert.doesNotMatch(pages.get(path),/type="range"|gift-sum/,path);
  assert.doesNotMatch(pages.get('/gift/').match(/<meta name="description" content="([^"]+)"/)[1],/₽/);
  assert.doesNotMatch(pages.get('/gift/'),/priceSpecification|500 000/);
  assert.match(pages.get('/'),/href="\/gift\/#gift-05"/);
  assert.match(pages.get('/gift/'),/<section [^>]*id="gift-05"[\s\S]+?<form [^>]*data-kind="gift"/);
  // Without a viewBox the logo is 150 pixels tall and covers the links below the header.
  for (const [path,html] of pages) assert.match(html,/class="hdr__brand"[^>]*><svg viewBox=/,path);
  // Browsers keep the page script for a week under its stamp: a changed script needs a new one.
  const stamp = createHash('sha256').update(readFileSync(join(root,'assets/breter/main.js'),'utf8').replaceAll('\r\n','\n')).digest('hex').slice(0,10);
  for (const [path,html] of pages) assert.ok(html.includes('/assets/breter/main.js?v='+stamp+'"'),path);
  const visit = pages.get('/vyezd-mastera/');
  assert.match(visit,/name="format" value="home"/);
  assert.match(visit,/"areaServed":\["Москва","Московская область"\]/);
  assert.ok(!pages.has('/404.html'));
  const missing = read('404.html');
  assert.match(missing,/name="robots" content="noindex/);
  assert.match(missing,/class="missing-links"/);
  assert.match(missing,/src="\/img\/winged-foot.jpg"/);
  assert.ok(read('img/winged-foot.jpg').length);
});
