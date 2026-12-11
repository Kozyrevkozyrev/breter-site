"""Build the public site, branded editorial pages and the private meeting service."""
import argparse
import base64
import json
import re
import shutil
from html import escape
from pathlib import Path
from string import Template
from xml.etree import ElementTree as ET

ORIGIN = "https://bretershop.ru"
PDF_FILES = ("Breter-Classic-2026.pdf", "Breter-Boots-2026-2027.pdf")


def build(source, legacy, target, commit):
    if not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise ValueError("Expected a full Git revision")
    target.mkdir(parents=True, exist_ok=False)
    public = target / "public"
    public.mkdir()
    for folder in ("img", "media", "assets"):
        shutil.copytree(source / folder, public / folder)
    for name in ("analytics-v2.css", "analytics-v2.js", "robots.txt", "favicon.svg"):
        shutil.copyfile(source / name, public / name)

    # Previously shared PDF links stay valid. No legacy HTML goes into the web root.
    (public / "downloads").mkdir()
    for name in PDF_FILES:
        shutil.copyfile(legacy / "downloads" / name, public / "downloads" / name)

    # Render both landing pages as soon as their HTML arrives, including in Safari.
    landing_styles = {}
    for asset in ("/assets/editorial-v4.css", "/analytics-v2.css"):
        link = f'<link rel="stylesheet" href="{asset}">'
        css = (source / asset.lstrip("/")).read_text(encoding="utf-8")
        landing_styles[link] = f"<style>\n{css}\n</style>"

    def write_page(path, html):
        if path in ("/", "/catalog/"):
            for link, inline_style in landing_styles.items():
                html = html.replace(link, inline_style)
        if path == "/":
            hero_script = '<script type="module" async src="/assets/hero.mjs"></script>'
            if hero_script in html:
                hero = (source / "assets/hero.mjs").read_text(encoding="utf-8")
                html = html.replace(hero_script, f'<script>\n(() => {{\n"use strict";\n{hero}\n}})();\n</script>')
            # Keep the mobile film visible even when only the HTML request succeeds.
            preview_url = 'url("/media/hero-frames/preview.webp")'
            if preview_url in html:
                preview = base64.b64encode((source / "media/hero-frames/preview.webp").read_bytes()).decode("ascii")
                html = html.replace(preview_url, f'url("data:image/webp;base64,{preview}")')
        for asset in ("/assets/editorial-v4.css", "/analytics-v2.css", "/analytics-v2.js"):
            html = html.replace('"' + asset + '"', '"' + asset + '?v=' + commit[:12] + '"')
        file = public / path.lstrip("/")
        if path.endswith("/"):
            file = file / "index.html"
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(html, encoding="utf-8")

    catalog = (source / "catalog.html").read_text(encoding="utf-8")
    write_page("/", (source / "index.html").read_text(encoding="utf-8"))
    write_page("/catalog/", catalog)
    write_page("/portfolio/", (source / "portfolio.html").read_text(encoding="utf-8"))
    header = catalog[catalog.index('<a class="skip"'):catalog.index('<main id="main"')]
    footer_at = catalog.index('<footer id="contact-info"')
    footer = catalog[footer_at:catalog.index('<script>', footer_at)]
    template = Template((source / "content/template.html").read_text(encoding="utf-8"))
    pages = json.loads((source / "content/pages.json").read_text(encoding="utf-8"))
    published = ["/", "/portfolio/", "/catalog/", "/journal/"]

    def editorial(path, title, description, kind, content, parent, indexed=True):
        canonical = escape(ORIGIN + path, quote=True)
        write_page(path, template.substitute(
            title=escape(title), description=escape(description or title, quote=True),
            metadata=('<link rel="canonical" href="' + canonical + '"><meta property="og:url" content="' + canonical + '">'
                      if indexed else '<meta name="robots" content="noindex,follow">'),
            kind=kind, path=path, parent=parent, body=content, header=header, footer=footer))

    all_articles = sorted((item for item in pages if item.get("listed")), key=lambda item: item["order"])
    for item in pages:
        path = item["path"]
        if item["kind"] == "legal" and re.fullmatch(r"/legal/[a-z0-9-]+\.html", path):
            file = source / "content" / path.lstrip("/")
            parent = '<a href="/">Главная</a>'
        elif item["kind"] == "article" and re.fullmatch(r"/journal/[a-z0-9-]+/", path):
            file = source / "content/journal" / (path.split("/")[2] + ".html")
            parent = '<a href="/journal/">Журнал сервиса «Бретёр»</a>'
            if item["listed"]:
                published.append(path)
        else:
            raise ValueError("Unexpected content path: " + path)
        editorial(path, item["title"], item["description"], item["kind"],
                  file.read_text(encoding="utf-8"), parent, item.get("listed", True))
    links = "\n".join('<li><a href="' + escape(item["path"]) + '">' + escape(item["title"]) + "</a></li>"
                      for item in all_articles)
    editorial("/journal/", "Журнал сервиса", "Статьи Бретёр о посадке обуви, моделях и работе мастерской.",
              "journal", '<h1>Журнал сервиса «Бретёр»</h1><ul class="journal-index">' + links + "</ul>",
              '<a href="/">Главная</a>')
    editorial("/404.html", "Страница не найдена", "", "other",
              '<h1>Страница не найдена</h1><p><a href="/catalog/">Открыть каталог обуви</a></p>',
              '<a href="/">Главная</a>', False)
    ns = "http://www.sitemaps.org/schemas/sitemap/0.9"
    ET.register_namespace("", ns)
    urls = ET.Element("{" + ns + "}urlset")
    for path in published:
        entry = ET.SubElement(urls, "{" + ns + "}url")
        ET.SubElement(entry, "{" + ns + "}loc").text = ORIGIN + path
    ET.ElementTree(urls).write(public / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    (public / "deployment.json").write_text(json.dumps({
        "repository": "Kozyrevkozyrev/breter-site", "branch": "main", "commit": commit
    }) + "\n", encoding="utf-8")
    for name in ("server/meeting.mjs", "assets/pairs.mjs"):
        dest = target / "app" / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / name, dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--legacy", type=Path, required=True)
    parser.add_argument("--target", type=Path, required=True)
    parser.add_argument("--commit", required=True)
    args = parser.parse_args()
    build(Path(__file__).resolve().parents[1], args.legacy, args.target, args.commit)
