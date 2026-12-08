"""Assemble this site's two pages alongside the existing catalogues, journal and services."""
import argparse
import json
import re
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

def build(source, legacy, target, commit):
    if not re.fullmatch(r'[a-f0-9]{40}', commit):
        raise ValueError('Expected a full Git revision')
    if target.exists():
        raise ValueError('Release directory already exists')
    manifest = json.loads((legacy/'deployment.json').read_text())
    required = ('index.html','journal/index.html','catalog/classic/collection/index.html',
        'catalog/boots/index.html','catalog/loafers/index.html','catalog/sneakers/index.html',
        'site-docs/privacy.html','site-docs/consent-booking.html','assets/catalog-heroes/classic-catalog.webp',
        'assets/catalog-heroes/boots-catalog.webp','downloads/Breter-Classic-2026.pdf',
        'downloads/Breter-Boots-2026-2027.pdf','favicon.svg','robots.txt','sitemap.xml')
    for name in required:
        if not (legacy/name).is_file():
            raise ValueError('Missing public dependency: '+name)
    target.mkdir(parents=True)
    public = target/'public'
    shutil.copytree(legacy,public)
    old = (legacy/'index.html').read_text(encoding='utf8')
    if '<link rel="canonical" href="https://bretershop.ru/">' not in old:
        raise ValueError('Unexpected legacy homepage')
    archive = public/'atelier'
    archive.mkdir(exist_ok=True)
    old = old.replace('<link rel="canonical" href="https://bretershop.ru/">',
        '<link rel="canonical" href="https://bretershop.ru/atelier/">')
    old = re.sub(r'<meta\s+name="robots"\s+content="[^"]*"\s*/?>','',old,flags=re.I)
    old = old.replace('</head>','<meta name="robots" content="noindex,follow"></head>')
    old = old.replace('data-page-path="/"','data-page-path="/atelier/"')
    (archive/'index.html').write_text(old,encoding='utf8')

    for folder in ('img','media','assets'):
        shutil.copytree(source/folder, public/folder, dirs_exist_ok=True)
    for name in ('analytics-v2.css','analytics-v2.js'):
        shutil.copyfile(source/name,public/name)
    for name,out in [('index.html',public/'index.html'),('catalog.html',public/'catalog'/'index.html')]:
        page = (source/name).read_text(encoding='utf8')
        for asset in ('/assets/editorial-v4.css','/analytics-v2.css','/analytics-v2.js'):
            page = page.replace('"'+asset+'"','"'+asset+'?v='+commit[:12]+'"')
        out.write_text(page,encoding='utf8')

    # Keep non-public service code out of the web root.
    (target/'app'/'server').mkdir(parents=True)
    (target/'app'/'assets').mkdir()
    shutil.copyfile(source/'server'/'meeting.mjs',target/'app'/'server'/'meeting.mjs')
    shutil.copyfile(source/'assets'/'pairs.mjs',target/'app'/'assets'/'pairs.mjs')

    ns='http://www.sitemaps.org/schemas/sitemap/0.9'
    ET.register_namespace('',ns)
    sitemap=ET.parse(legacy/'sitemap.xml')
    urls={node.text for node in sitemap.findall('.//{'+ns+'}loc')}
    if 'https://bretershop.ru/' not in urls: raise ValueError('Wrong sitemap origin')
    if 'https://bretershop.ru/catalog/' not in urls:
        url=ET.SubElement(sitemap.getroot(),'{'+ns+'}url')
        ET.SubElement(url,'{'+ns+'}loc').text='https://bretershop.ru/catalog/'
    sitemap.write(public/'sitemap.xml',encoding='utf-8',xml_declaration=True)
    (public/'deployment.json').write_text(json.dumps({'repository':'Kozyrevkozyrev/breter-site',
        'branch':'main','commit':commit,'legacy_commit':manifest.get('commit')})+'\n',encoding='utf8')

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--legacy',type=Path,required=True)
    ap.add_argument('--target',type=Path,required=True)
    ap.add_argument('--commit',required=True)
    args=ap.parse_args()
    build(Path(__file__).resolve().parents[1],args.legacy.resolve(),args.target.resolve(),args.commit)
