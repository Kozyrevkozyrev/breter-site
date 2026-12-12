"""Build the public site, branded editorial pages and the private meeting service."""
import argparse
import json
import re
import shutil
from html import escape
from pathlib import Path
from string import Template
from xml.etree import ElementTree as ET

ORIGIN = "https://bretershop.ru"
PDF_FILES = ("Breter-Classic-2026.pdf", "Breter-Boots-2026-2027.pdf")


REGIONS = ["Москва", "Московская область"]
VISIT = "/vyezd-mastera/"


def category_path(group):
    return "/catalog/" + group["slug"] + "/"


def category_pages(catalog, groups, articles, write):
    """Reuse the actual cards, actions, navigation and booking dialog of the full catalogue."""
    start = catalog.index('<div class="cx-top page">')
    cards_start = catalog.index('<section class="cgroup page"')
    tail = catalog.index('<section class="cx-end page"')
    bar = catalog[catalog.index('<nav class="catbar"'):cards_start]
    cards = {key: block for block, key in re.findall(
        r'(<section class="cgroup page" id="([a-z]+)".*?</section>)', catalog, re.S)}
    if set(cards) != {g["key"] for g in groups}:
        raise ValueError("Category data must match catalogue sections")
    guide_names = {a["path"].split("/")[2]: a["title"] for a in articles}

    for g in groups:
        key, slug = g["key"], g["slug"]
        path = category_path(g)
        url = ORIGIN + path
        block = cards[key]
        models = re.findall(r'<article class="mc" id="([a-z]+-\d+)">.*?<h3>([^<]+)</h3>', block, re.S)
        if not models or len(models) != block.count('data-pair=') or g["cover"] not in dict(models):
            raise ValueError("Incomplete model data for " + key)
        covers = {m: f"/img/models/{m}.webp" for m, _ in models}
        cover = covers[g["cover"]]
        count = len(models)
        number = f'{count} ' + ('модель' if count == 1 else 'модели' if 2 <= count <= 4 else 'моделей')
        title = escape(g["title"]) + " — Бретёр"
        desc = escape(g["description"])
        crumbs = [("Главная", "/"), ("Каталог", "/catalog/"), (g["name"], path)]
        graph = {"@context": "https://schema.org", "@graph": [
            {"@type": "CollectionPage", "name": g["title"], "url": url, "description": g["description"],
             "inLanguage": "ru", "image": ORIGIN + cover, "mainEntity": {
                 "@type": "ItemList", "numberOfItems": count, "itemListElement": [
                     {"@type": "ListItem", "position": i, "name": name, "url": url + "#" + m,
                      "image": ORIGIN + covers[m]} for i, (m, name) in enumerate(models, 1)]}},
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": i, "name": name, "item": ORIGIN+href}
                for i, (name, href) in enumerate(crumbs, 1)]}]}
        ld = json.dumps(graph, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        head = catalog[:start]
        head = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', head)
        head = re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]+"',
                      lambda m: m[1]+desc+'"', head)
        head = re.sub(r'<meta property="og:title" [^>]+>', f'<meta property="og:title" content="{title}">', head)
        head = re.sub(r'<meta property="og:image" [^>]+>', f'<meta property="og:image" content="{ORIGIN+cover}">', head)
        head = head.replace(f'"{ORIGIN}/catalog/"', f'"{url}"')
        head = re.sub(r'<script type="application/ld\+json">.*?</script>',
                      lambda _: '<script type="application/ld+json">'+ld+'</script>', head, flags=re.S)
        head = head.replace('data-page-type="catalog" data-page-path="/catalog/"',
                            f'data-page-type="category" data-page-path="{path}" data-category-id="{slug}"')
        intro = (
            '<div class="cx-top page category-top"><div>'
            '<nav class="service-trail" aria-label="Навигация по сайту"><a href="/">Главная</a> / '
            f'<a href="/catalog/">Каталог</a> / {escape(g["name"])}</nav>'
            f'<h1 class="cx-h">{escape(g["heading"])} <span class="mute">на заказ</span></h1></div>'
            f'<div class="cx-sub"><p>{escape(g["intro"])}</p>'
            '<a href="#order">Стоимость и сроки</a></div></div>')
        tabs = bar.replace(f'href="{path}"', f'href="{path}" aria-current="true"')
        block = re.sub(r'<h2 id="h-[a-z]+">.*?</h2><p>.*?</p>',
                       f'<h2 id="h-{key}">{number}</h2><p>{" · ".join(map(escape, g["features"]))}</p>', block)
        block = block.replace('loading="lazy"', 'loading="eager"', 2)
        guides = ''.join(f'<li><a href="/journal/{s}/">{escape(guide_names[s])}</a></li>' for s in g["guides"])
        advice = (
            '<section class="category-notes page" id="order" aria-labelledby="category-price">'
            f'<div><h2>{escape(g["question"])}</h2><p>{escape(g["detail"])}</p>'
            f'<ul class="category-guides">{guides}</ul></div>'
            '<div><h2 id="category-price">Стоимость и сроки</h2>'
            '<p>По размеру и полноте — от 80 000 ₽. По индивидуальным колодкам — от 160 000 ₽. '
            'В обоих случаях материал верха оплачивается отдельно.</p>'
            '<p>От замера до готовой пары обычно проходит 2–2,5 месяца. '
            'Мастер бесплатно приезжает домой или в офис по Москве и Московской области.</p>'
            '<div class="category-acts"><a class="pill" href="/vyezd-mastera/">Выезд мастера</a>'
            '<a href="/#prices">Сравнить варианты пошива</a></div></div></section>')
        write(path, head + intro + tabs + block + advice + catalog[tail:])


def article_links(entry, groups):
    slug = entry["path"].split("/")[2]
    choices = [(g, "Смотреть " + g["name"].lower()) for g in groups if slug in g["articles"]]
    if slug == "mokasiny-i-lofery":
        choices = [(g, "Смотреть лоферы" if g["slug"] == "loafers" else "Мягкая обувь")
                   for g in groups if g["slug"] in ("loafers", "soft")]
    links = [(category_path(g), "Классические туфли" if g["slug"] == "classic" else label)
             for g, label in choices] or [("/catalog/", "Выбрать модель")]
    if groups and (entry["topic"] == "Посадка" or slug in ("pervaya-vstrecha", "primerochnaya-para", "premium-poshiv-obuvi")):
        links.append((VISIT, "Выезд мастера"))
    links.append(("/#prices", "Стоимость пошива"))
    return ''.join(f'<a class="pill" href="{url}">{escape(text)}</a>' for url, text in links)


def render_collection(source, write, revision, catalog, header, footer, articles, groups):
    """Render search-ready HTML. The journal and links work even without JavaScript."""
    template = Template((source / 'content/collection.html').read_text(encoding="utf-8"))
    org = {"@type": "Organization", "@id": ORIGIN + "/#breter", "name": "Бретёр", "url": ORIGIN + "/"}
    journal = "/journal/"
    topics = ("Пошив", "Модели", "Посадка", "Материалы", "Стиль", "Уход")

    def page(kind, path, title, description, body, cover, schema, modal=""):
        url = ORIGIN + path
        crumbs = [("Главная", "/")]
        if kind == "article":
            crumbs.append(("Журнал", journal))
        crumbs.append((title, path))
        trail = {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i, "item": ORIGIN + href, "name": name}
            for i, (name, href) in enumerate(crumbs, 1)]}
        schema.update(name=title, description=description, url=url, image=ORIGIN + cover)
        graph = json.dumps({"@context": "https://schema.org", "@graph": [schema, trail]},
                           ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        script = {"gift": "meeting", "visit": "meeting", "journal": "journal"}.get(kind)
        tag = f'<script type="module" src="/assets/{script}.mjs?v={revision[:12]}"></script>' if script else ""
        write(path, template.substitute(
            kind=kind, path=path, title=escape(title), description=escape(description), canonical=url,
            image=ORIGIN+cover, og_type="article" if kind == "article" else "website",
            schema=graph, scripts=tag, header=header, footer=footer, body=body, modal=modal))

    # Use the same booking fields, privacy links and validation as the catalogue.
    start = catalog.index('<dialog class="catalog-modal request-modal" id="model-request"')
    modal = catalog[start:catalog.index('</dialog>', start)+9]
    if groups:
        visit_form = (modal.replace('Обсудить с мастером</h2>', 'Пригласить мастера</h2>')
                      .replace('name="format" value="later"', 'name="format" value="home"')
                      .replace('Ваш вопрос <small>', 'Город или район <small>')
                      .replace('обсудит эту пару.', 'согласует место и время встречи.'))
        page("visit", VISIT, "Пошив мужской обуви с выездом мастера по Москве и Московской области",
             "Мастер бесплатно приедет домой или в офис в Москве и Подмосковье. Привезёт образцы кожи, снимет мерки и согласует примерки. Встреча занимает 30–40 минут.",
             (source / "content/visit.html").read_text(encoding="utf-8"), "/img/step1.webp",
             {"@type": "Service", "provider": org, "areaServed": REGIONS,
              "serviceType": "Выезд мастера для замера и примерки мужской обуви"}, visit_form)
    modal = modal.replace('Обсудить с мастером</h2>', 'Заявка на сертификат</h2>')
    modal = modal.replace('обсудит эту пару.', 'обсудит оформление сертификата.')
    page("gift", "/gift/", "Подарочный сертификат на пошив мужской обуви в Москве",
         "Именной сертификат «Бретёр» от 30 000 до 500 000 ₽ в кожаном конверте. Срок действия — 6 месяцев. Выберите номинал и оставьте заявку на оформление.",
         (source / "content/gift.html").read_text(encoding="utf-8"), "/img/gift/envelope-1536.webp",
         {"@type": "Service", "provider": org, "areaServed": "Москва", "offers": {
             "@type": "Offer", "url": ORIGIN + "/gift/", "priceSpecification": {
                 "@type": "PriceSpecification", "priceCurrency": "RUB", "minPrice": 30000, "maxPrice": 500000}}}, modal)

    # Resolve captions and destinations against the same catalogue as the category pages.
    examples_path = source / "content/model-examples.json"
    examples = json.loads(examples_path.read_text(encoding="utf-8")) if examples_path.is_file() else {}
    names = dict(re.findall(r'<article class="mc" id="([a-z]+-\d+)">.*?<h3>([^<]+)</h3>', catalog, re.S))
    destinations = {g["key"]: category_path(g) for g in groups}
    if set(examples) - {entry["path"].split("/")[2] for entry in articles}:
        raise ValueError("Unknown journal article in model examples")

    def article_examples(slug):
        if slug not in examples:
            return ""
        cards = []
        for model in examples[slug]:
            dest = destinations[model.split("-")[0]]
            label = names[model]
            if not (source / "img/models/thumb" / (model + ".webp")).is_file():
                raise ValueError("Missing model thumbnail: " + model)
            cards.append(f'<a href="{dest}#{model}"><img src="/img/models/thumb/{model}.webp" '
                         f'width="720" height="540" alt="" loading="lazy"><span>{label}</span></a>')
        heading = "Сравните гладкую и зернистую кожу" if slug == "gladkaya-kozha" else "Из нашего каталога"
        return (f'<section class="pair-examples"><h2>{heading}</h2>'
                f'<div>{"".join(cards)}</div></section>')

    def cover_for(p):
        key = p.get("cover", p["path"].split("/")[2])
        if not re.fullmatch(r"[a-z0-9-]+", key):
            raise ValueError("Invalid cover name")
        src = f"/img/journal/{key}-1536.webp"
        if not (source / src[1:]).is_file():
            raise ValueError("Missing cover " + src)
        return src

    def card(p, feature=False):
        title = escape(p["title"])
        src, path, topic = cover_for(p), p["path"], escape(p["topic"])
        extra = (f'<p>{escape(p["description"])}</p><span class="read-on">Читать статью</span>' if feature else '')
        loading = 'fetchpriority="high"' if feature else 'loading="lazy" decoding="async"'
        return (f'<a class="{"featured" if feature else "story-link"}" href="{path}" data-topic="{topic}">'
                f'<div class="story-shot"><img src="{src}" alt="" width="1536" height="1024" {loading}></div>'
                f'<div class="story-label"><span>{topic}</span><h2>{title}</h2>{extra}</div></a>')

    for p in articles:
        path, title = p["path"], p["title"]
        source_file = source / "content/journal" / (path.split("/")[2] + ".html")
        body = source_file.read_text(encoding="utf-8")
        # Lift the opening paragraphs and photograph into the editorial spread.
        opening, rest = body.split("<section>", 1)
        photo = re.search(r'<img\b[^>]+>', opening)
        alt = ""
        if photo:
            match = re.search(r'alt="([^"]*)"', photo[0])
            alt = match[1] if match else ""
            opening = opening.replace(photo[0], "")
        cover = cover_for(p)
        toc = ''.join(f'<a href="#{key}">{text}</a>' for key, text in
                      re.findall(r'<h2 id="(part-\d+)">([^<>]+)</h2>', rest))
        same = [entry for entry in articles if entry["topic"] == p["topic"]]
        i = same.index(p)
        others = same[i+1:]+same[:i]
        related = ''.join(card(item) for item in others[:3])
        meta = f'<a href="/journal/">Журнал</a><span aria-hidden="true"> / </span>{escape(p["topic"])}'
        article = (
            f'<article><div class="article-top"><div><nav aria-label="Раздел журнала">{meta}</nav>{opening}</div>'
            f'<img src="{cover}" alt="{alt}" width="1536" height="1024" fetchpriority="high"></div>'
            f'<div class="article-grid"><nav aria-label="В статье">{toc}</nav>'
            f'<div class="article-copy"><section>{rest}{article_examples(path.split("/")[2])}</div></div></article>'
            f'<div class="editorial-next">{article_links(p, groups)}</div>'
            f'<div class="further"><h2>Читайте также</h2><div class="story-grid">{related}</div></div>')
        page('article', path, title, p["description"], article, cover, {
            "@type": "Article", "mainEntityOfPage": ORIGIN+path, "headline":title, "inLanguage":"ru",
            "publisher":org, "articleSection":p["topic"]})

    lead = next(p for p in articles if p["path"] == '/journal/premium-poshiv-obuvi/')
    news = [p for p in articles if p != lead]
    filters = ''.join(f'<button type="button" aria-pressed="false">{label}</button>' for label in topics)
    library = (
        '<div class="journal-head"><h1>Журнал</h1><p>О выборе мужской обуви, индивидуальном пошиве и уходе за любимой парой.</p></div>'
        '<div class="journal-tools" hidden><div class="journal-tabs" role="group" aria-label="Темы журнала">'
        f'<button type="button" aria-pressed="true">Все</button>{filters}</div>'
        '<input type="search" aria-label="Поиск по заголовкам статей" placeholder="Найти статью" maxlength="100" autocomplete="off"></div>'
        f'<div id="journal-items">{card(lead, True)}<div class="story-grid">{"".join(card(p) for p in news)}</div></div>'
        '<div class="journal-empty" role="status" hidden>По вашему запросу статей нет. <button type="button">Сбросить фильтры</button></div>'
        '<button class="pill more-stories" type="button" aria-controls="journal-items" hidden>Показать ещё</button>')
    page("journal", journal, "Журнал о мужской обуви, пошиве и уходе",
         "Как выбрать мужскую обувь по меркам, оценить посадку и ухаживать за кожей. Материалы «Бретёра» о пошиве на заказ, моделях и стиле.",
         library, cover_for(lead), {"@type":"CollectionPage", "inLanguage":"ru", "publisher":org,
            "mainEntity":{"@type":"ItemList", "numberOfItems":len(articles),
                          "itemListElement":[{"@type":"ListItem", "position":i, "name":a["title"], "url":ORIGIN+a["path"]}
                                             for i,a in enumerate([lead]+news,1)]}})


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

    # The entry point and the form must share a single instance of the menu module.
    meeting = public / "assets/meeting.mjs"
    if meeting.exists():
        script = meeting.read_text(encoding="utf-8").replace("'./site.mjs'", f"'./site.mjs?v={commit[:12]}'")
        meeting.write_text(script, encoding="utf-8")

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
        if path == "/" or path.startswith("/catalog/"):
            for link, inline_style in landing_styles.items():
                html = html.replace(link, inline_style)
        if path == "/":
            # Keep each script next to its markup. Neither needs another network round trip.
            for name in ("hero", "motion"):
                tag = f'<script type="module" async src="/assets/{name}.mjs"></script>'
                script = (source / f"assets/{name}.mjs").read_text(encoding="utf-8")
                html = html.replace(tag, f'<script>\n(() => {{\n"use strict";\n{script}\n}})();\n</script>')
        for asset in ("/assets/editorial-v4.css", "/assets/collection.css", "/assets/site.mjs", "/assets/meeting.mjs", "/analytics-v2.css", "/analytics-v2.js"):
            html = html.replace('"' + asset + '"', '"' + asset + '?v=' + commit[:12] + '"')
        file = public / path.lstrip("/")
        if path.endswith("/"):
            file = file / "index.html"
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(html, encoding="utf-8")

    catalog = (source / "catalog.html").read_text(encoding="utf-8")
    write_page("/", (source / "index.html").read_text(encoding="utf-8"))
    write_page("/catalog/", catalog)
    header = catalog[catalog.index('<a class="skip"'):catalog.index('<main id="main"')]
    footer_at = catalog.index('<footer id="contact-info"')
    footer = catalog[footer_at:catalog.index('<script>', footer_at)]
    template = Template((source / "content/template.html").read_text(encoding="utf-8"))
    pages = json.loads((source / "content/pages.json").read_text(encoding="utf-8"))
    published = ["/", "/catalog/", "/journal/"]

    def editorial(path, title, description, kind, content, parent, indexed=True):
        canonical = escape(ORIGIN + path, quote=True)
        write_page(path, template.substitute(
            title=escape(title), description=escape(description or title, quote=True),
            metadata=('<link rel="canonical" href="' + canonical + '"><meta property="og:url" content="' + canonical + '">'
                      if indexed else '<meta name="robots" content="noindex,follow">'),
            kind=kind, path=path, layout="reading", body=content, header=header, footer=footer,
            parent=(f'<nav aria-label="Навигация по сайту">{parent}</nav>'
                    if "$layout" in template.template else parent)))

    all_articles = sorted((item for item in pages if item.get("listed")), key=lambda item: item["order"])
    modern = (source / "content/collection.html").is_file()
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
                if modern:
                    continue
        else:
            raise ValueError("Unexpected content path: " + path)
        editorial(path, item["title"], item["description"], item["kind"],
                  file.read_text(encoding="utf-8"), parent, item.get("listed", True))
    if modern:
        config = source / "content/categories.json"
        groups = json.loads(config.read_text(encoding="utf-8")) if config.is_file() else []
        if groups:
            if sorted(g["slug"] for g in groups) != ["boots", "classic", "loafers", "sneakers", "soft"]:
                raise ValueError("Unexpected category paths")
            category_pages(catalog, groups, all_articles, write_page)
            published.extend(category_path(g) for g in groups)
            published.append(VISIT)
        render_collection(source, write_page, commit, catalog, header, footer, all_articles, groups)
        published.append("/gift/")
    else:
        links = "\n".join('<li><a href="' + escape(item["path"]) + '">' + escape(item["title"]) + "</a></li>"
                          for item in all_articles)
        editorial("/journal/", "Журнал сервиса", "Статьи Бретёр о посадке обуви, моделях и работе мастерской.",
                  "journal", '<h1>Журнал сервиса «Бретёр»</h1><ul class="journal-index">' + links + "</ul>",
                  '<a href="/">Главная</a>')
    missing = source / "content/not-found.html"
    if missing.is_file():
        write_page("/404.html", template.substitute(
            title="404 — Страница не найдена", description="Перейдите на главную страницу или в каталог обуви Бретёр.",
            metadata='<meta name="robots" content="noindex,follow">', kind="not-found", path="/404.html",
            layout="missing", parent="", body=missing.read_text(encoding="utf-8"), header=header, footer=footer))
    else:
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
