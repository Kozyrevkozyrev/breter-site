import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  }
  const hub = pages.get('/catalog/');
  const models = html => Array.from(html.matchAll(/<article class="mc" id="([^"]+)"/g), m=>m[1]);
  const seen = [];
  for (const slug of ['classic','boots','loafers','sneakers','soft']) {
    const path = '/catalog/'+slug+'/';
    const html = pages.get(path);
    assert.ok(hub.includes('href="'+path+'"') && pages.get('/').includes('href="#model-'+slug+'"'));
    const cards = models(html);
    assert.ok(cards.length && html.includes('id="model-request"'));
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph'];
    const list = graph.find(n=>n['@type']==='CollectionPage').mainEntity;
    assert.equal(list.numberOfItems,cards.length);
    assert.deepEqual(list.itemListElement.map(item=>item.url), cards.map(id=>origin+path+'#'+id));
    seen.push(...cards);
  }
  assert.deepEqual(seen.sort(),models(hub).sort());
  assert.equal(new Set(seen).size,seen.length);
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
