import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  // There are no separate model pages: links and old addresses open the models block on the home page.
  assert.ok(![...pages.keys()].some(path=>path.startsWith('/catalog')) && !existsSync(join(temp,'test','public','catalog')));
  for (const slug of ['classic','boots','loafers','sneakers','soft']) {
    assert.ok(pages.get('/').includes('href="#model-'+slug+'"'),slug);
  }
  assert.ok(pages.get('/').includes('id="catalog"'));
  for (const [path,html] of pages) assert.doesNotMatch(html,/href="\/catalog\//,path);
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
  // Articles show no pair photographs. The one button to the models opens the same Telegram channel as the home page.
  for (const [path,html] of articles) assert.ok(!html.includes('/img/models/'),path);
  for (const [path,html] of articles) assert.match(html,/class="editorial-next"><a class="pill" href="\/#(model-|catalog)/,path);
  const channel = read('assets/breter/main.js').match(/go\.href = '(https:\/\/t\.me\/[^']+)'/)[1];
  assert.ok(pages.get('/').includes('class="cat__i" href="'+channel+'"'));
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
