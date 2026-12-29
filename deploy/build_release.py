"""Build the public site, branded editorial pages and the private meeting service."""
import argparse
import json
import re
import shutil
from datetime import date
from html import escape, unescape
from pathlib import Path
from string import Template
from xml.etree import ElementTree as ET

ORIGIN = "https://bretershop.ru"
PDF_FILES = ("Breter-Classic-2026.pdf", "Breter-Boots-2026-2027.pdf")


REGIONS = ["Москва", "Московская область"]
VISIT = "/vyezd-mastera/"


CATALOG = "/catalog/"


def category_path(group):
    return CATALOG + group["slug"] + "/"


def load_catalog(source, groups):
    """Read the sections and the pairs, and refuse anything that would give a broken page."""
    sections = json.loads((source / "content/sections.json").read_text(encoding="utf-8"))
    models = json.loads((source / "content/models.json").read_text(encoding="utf-8"))
    texts = {g["slug"]: g for g in groups}
    for section in sections:
        if not re.fullmatch(r"[a-z]+", section["slug"]):
            raise ValueError("Invalid section address")
        for key, value in texts.get(section.pop("group", None), {}).items():
            if key not in ("slug", "key", "cover"):
                section.setdefault(key, value)
        for name in (".webp", "-m.webp", "-og.jpg"):
            if not (source / "img/catalog/covers" / (section["slug"] + name)).is_file():
                raise ValueError("Missing section cover: " + section["slug"])
        # "tile" is an optional separate photograph for the catalogue page: file, size, focus and description
        section.setdefault("tile", {"file": section["slug"] + "-m.webp", "size": [1080, 1000], "focus": "50% 50%", "alt": section["cover"]})
        if not (source / "img/catalog/covers" / section["tile"]["file"]).is_file():
            raise ValueError("Missing section tile: " + section["slug"])
        section["own"], section["pairs"] = [], []
    by_slug = {s["slug"]: s for s in sections}
    if len(by_slug) != len(sections) or set(texts) - set(by_slug):
        raise ValueError("Unexpected sections")
    seen = set()
    for model in models:
        match = re.fullmatch(r"([a-z]+)-(\d+(?:-\d)?)", model["id"])
        if not match or match[1] not in by_slug or model["id"] in seen:
            raise ValueError("Invalid pair: " + model["id"])
        seen.add(model["id"])
        section, number = match.groups()
        model.update(section=section, number=number, path=f"{CATALOG}{section}/{number}/",
                     folder=f"/img/catalog/{section}/{number}/", title=f'{model["name"]} № {number}')
        # "side" is the photograph taken exactly from the side: it goes first and stands on the catalogue card.
        # "3m" is a mirrored copy of photograph 3, for pairs photographed only with the toe to the left.
        side = str(model.get("side", 1))
        model["shots"] = [side] + [str(n) for n in range(1, model["photos"] + 1) if str(n) != side.rstrip("m")]
        model["cover"] = f'{model["folder"]}s{side}.webp'
        model["second"] = f'{model["folder"]}s{"2" if side == "1" else "1"}.webp' if model["photos"] > 1 else ""
        for shot in [f"{n}.webp" for n in model["shots"]] + [model[k].rsplit("/", 1)[1] for k in ("cover", "second") if model[k]]:
            if not (source / model["folder"][1:] / shot).is_file():
                raise ValueError("Missing photo: " + model["folder"] + shot)
        if not model.get("hidden"):
            by_slug[section]["own"].append(model)
    for section in sections:
        family = [by_slug[slug]["own"] for slug in section.get("includes", [])]
        extra = [m for m in models if section["slug"] in m.get("also", []) and not m.get("hidden")]
        section["pairs"] = sum(family, section["own"] + [m for m in extra if m["section"] not in section.get("includes", [])])
        if not section["pairs"]:
            raise ValueError("Empty section: " + section["slug"])
    return sections, models


def typeset(text):
    """Escaped text with short words tied to the next one, as everywhere on the site."""
    return re.sub(r"(?<![\w-])([А-Яа-яЁё]{1,2}) (?=\S)", "\\1\u00a0", escape(text)).replace(" —", "\u00a0—")


# The same prices and term as on the home page: shown on the catalogue pages, in their markup and in the guide for AI assistants.
PRICES = (("По размеру и полноте", 80000), ("По индивидуальным колодкам", 160000))
TERM = ("Срок пошива", "2–2,5 месяца")
UPPER = "В обоих вариантах материал верха оплачивается отдельно. Доплата зависит от выбранной кожи."
# Every photograph of a pair is the atelier's own studio shot: said under the gallery and in the markup.
RIGHTS = "© Бретёр, 2026"
SHOTS = "Живые фотографии этой пары, снятые в фотостудии. Без сгенерированных изображений."
COLOR = r"[а-яё-]*(?:чёрн|бел|сер|син|голуб|красн|бордов|рыж|коричнев|бежев|зелён|оливков|фиолетов|песочн|оранжев|кирпичн)(?:ые|ие)"


def rub(value):
    return f"от {value:,} ₽".replace(",", " ")


def terms():
    lines = [(name, rub(value).replace(" ", "&nbsp;")) for name, value in PRICES] + [TERM]
    return ('<dl class="pp__p">' + "".join(f"<div><dt>{name}</dt><dd>{value}</dd></div>" for name, value in lines)
            + f'</dl><p class="t16">{typeset(UPPER)}</p>')


def offer(url, org):
    """Made to order, two ways of sewing: search engines read lowPrice as «from»."""
    return {"@type": "AggregateOffer", "url": url, "priceCurrency": "RUB", "lowPrice": PRICES[0][1], "offerCount": len(PRICES),
            "availability": "https://schema.org/MadeToOrder", "description": UPPER, "seller": org, "areaServed": REGIONS,
            "offers": [{"@type": "Offer", "name": name, "priceSpecification": {
                "@type": "PriceSpecification", "priceCurrency": "RUB", "minPrice": value}} for name, value in PRICES]}


def called(model):
    """A pair's name for the page: short words and English terms, such as «Norwegian Welt», do not break across lines."""
    return re.sub(r"(Norwegian|Shell) (?=\w)", "\\1\u00a0", typeset(model["name"]))


def whole(text):
    """Keep short compound words, such as «пенни-лоферы», on one line of a heading."""
    return re.sub(r"[А-Яа-яЁё]+-[А-Яа-яЁё]+", lambda m: f'<span class="nw">{m[0]}</span>' if len(m[0]) < 16 else m[0], text)


def article_dates(entry):
    """Dates come only from content/pages.json. An article without them gets no dates at all."""
    dates = {}
    for key, name in (("published", "datePublished"), ("updated", "dateModified")):
        if key in entry:
            if date.fromisoformat(entry[key]).isoformat() != entry[key]:
                raise ValueError("Invalid article date")
            dates[name] = entry[key]
    if len(dates) == 2 and dates["dateModified"] < dates["datePublished"]:
        raise ValueError("Article updated before it was published")
    return dates


def look(section):
    """Button text for a section. Only plural names can follow the verb unchanged."""
    fixed = {"classic": "Классические туфли", "soft": "Мягкая обувь", "summer": "Летняя обувь"}
    return fixed.get(section["slug"], "Смотреть " + section["name"].lower())


def article_links(entry, groups, sections=()):
    slug = entry["path"].split("/")[2]
    own = [s for s in sections if slug in s["articles"] and s["slug"] not in {g["slug"] for g in groups}]
    choices = own or [g for g in groups if slug in g["articles"]]
    if slug == "mokasiny-i-lofery":
        choices = [g for g in groups if g["slug"] in ("loafers", "soft")]
    links = [(category_path(g), look(g)) for g in choices] or [(CATALOG, "Выбрать модель")]
    if groups and (entry["topic"] == "Посадка" or slug in ("pervaya-vstrecha", "primerochnaya-para", "premium-poshiv-obuvi")):
        links.append((VISIT, "Выезд мастера"))
    links.append(("/#price", "Стоимость пошива"))
    return ''.join(f'<a class="pill" href="{url}">{escape(text)}</a>' for url, text in links)


def render_collection(source, write, revision, catalog, header, footer, articles, groups, sections=()):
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

    # catalog.html is not published. It keeps the shared header, footer, model names and booking dialog.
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
         "Именной подарочный сертификат «Бретёр» в кожаном конверте. Срок действия — 6 месяцев. Оставьте заявку, и мастер поможет выбрать номинал.",
         (source / "content/gift.html").read_text(encoding="utf-8"), "/img/gift/envelope-1536.webp",
         {"@type": "Service", "provider": org, "areaServed": "Москва",
          "offers": {"@type": "Offer", "url": ORIGIN + "/gift/"}}, modal)

    # Resolve captions against the model names, destinations against the catalogue sections.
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
            cards.append(f'<a href="{dest}"><img src="/img/models/thumb/{model}.webp" '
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
            f'<div class="editorial-next">{article_links(p, groups, sections)}</div>'
            f'<div class="further"><h2>Читайте также</h2><div class="story-grid">{related}</div></div>')
        page('article', path, title, p["description"], article, cover, {
            "@type": "Article", "mainEntityOfPage": ORIGIN+path, "headline":title, "inLanguage":"ru",
            "author":org, "publisher":org, "articleSection":p["topic"], **article_dates(p)})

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


def render_catalog(source, write, header, footer, home, articles, sections, models):
    """The catalogue, its sections and one page per pair. Returns the published paths."""
    template = Template((source / "content/catalog-page.html").read_text(encoding="utf-8"))
    org = {"@type": "Organization", "@id": ORIGIN + "/#breter", "name": "Бретёр", "url": ORIGIN + "/"}
    names = {s["slug"]: s for s in sections}
    guides = {a["path"].split("/")[2]: a for a in articles}
    published = []
    arrow = '<svg viewBox="0 0 16 10"><use href="#arr"/></svg>'

    def page(kind, path, title, description, body, image, schema, trail, preload="", category=""):
        url = ORIGIN + path
        images = [ORIGIN + src for src in ([image] if isinstance(image, str) else image)]
        crumbs = [("Главная", "/"), *trail]
        graph = json.dumps({"@context": "https://schema.org", "@graph": [
            {**schema, "url": url, "description": description, "image": images[0] if isinstance(image, str) else [
                {"@type": "ImageObject", "contentUrl": src, "creator": {"@id": org["@id"]}, "creditText": "Бретёр", "copyrightNotice": RIGHTS} for src in images]},
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": i, "item": ORIGIN + href, "name": name}
                for i, (name, href) in enumerate(crumbs, 1)]}]}, ensure_ascii=False, separators=(",", ":"))
        write(path, template.substitute(
            kind=kind, path=path, title=escape(title), description=escape(description), canonical=url,
            image=images[0], og_type="website", schema=graph.replace("<", "\\u003c"), preload=preload,
            category=f' data-category-id="{category}"' if category else "", header=header, body=body, footer=footer))
        published.append(path)

    def crumbs(*items):
        return ('<nav class="ct-crumbs" aria-label="Навигация по сайту">' +
                '<i aria-hidden="true">/</i>'.join(f'<a href="{href}">{escape(name)}</a>' for name, href in items) + "</nav>")

    def about(model):
        """What the photograph shows: the colour too when the name does not give it."""
        return ", ".join(filter(None, (model.get("color"), model["note"][0].lower() + model["note"][1:])))

    def cards(pairs, tag="h2"):
        items = []
        for m in pairs:
            alt = escape(f'{m["title"]}: {about(m)}')
            second = f' data-second="{m["second"]}"' if m["second"] else ""
            items.append(
                f'<li class="cg__i" data-r><a href="{m["path"]}"><figure class="cg__p"{second}>'
                f'<img src="{m["cover"]}" width="640" height="480" alt="{alt}" loading="lazy" decoding="async"></figure>'
                f'<div class="cg__c"><{tag} class="ti">{called(m)}</{tag}><span class="cg__n">№ {m["number"]}</span>'
                f'<p class="t16">{typeset(m["note"])}</p></div>'
                f'<span class="cg__m" aria-hidden="true">Подробнее{arrow}</span></a></li>')
        return f'<ul class="cg">{"".join(items)}</ul>'

    def item_list(pairs):
        return {"@type": "ItemList", "numberOfItems": len(pairs), "itemListElement": [
            {"@type": "ListItem", "position": i, "name": m["title"], "url": ORIGIN + m["path"]}
            for i, m in enumerate(pairs, 1)]}

    def tabs(current):
        links = "".join(f'<a href="{category_path(s)}"{" aria-current=" + chr(34) + "page" + chr(34) if s is current else ""}>{escape(s["name"])}</a>'
                        for s in sections)
        return f'<nav class="ct-nav" aria-label="Разделы каталога"><div class="ct-nav__in">{links}</div></nav>'

    # The booking block is the one from the home page, so both always look and work the same.
    start = home.index('<section class="sec meet" id="meet"')
    meet = home[start:home.index("</section>", start) + len("</section>")]
    form = meet[meet.index('<form class="a form'):meet.index("</section>")]

    row = ('<a class="cat__i" href="{path}"><figure class="pic" data-img><img src="/img/catalog/covers/{file}" width="{w}" height="{h}" alt="{alt}" style="object-position:{focus}"{lazy}>'
           '<span class="cat__go">Смотреть модели</span></figure><span class="cat__l" data-r><b>{name}</b>' + arrow + "</span></a>")
    rows = "".join('<div class="cats">' + "".join(
        row.format(path=category_path(names[slug]), file=names[slug]["tile"]["file"], w=names[slug]["tile"]["size"][0], h=names[slug]["tile"]["size"][1],
                   focus=names[slug]["tile"]["focus"], alt=escape(names[slug]["tile"]["alt"]), name=escape(names[slug]["name"]),
                   lazy="" if n == 0 else ' loading="lazy"') for slug in group) + "</div>"
        for n, group in enumerate((("classic", "boots", "loafers"), ("sneakers", "snikery", "soft"), ("oxfords", "derby", "monks", "summer"))))
    page("catalog", CATALOG, "Каталог мужской обуви на заказ в Москве",
         "Мужская обувь на заказ в Москве: оксфорды, дерби, монки, ботинки, лоферы, кроссовки и мягкая обувь. Есть фотография любимой пары? Покажите её мастеру.",
         '<section class="ct-all dark" data-theme="dark"><p class="eb cu" data-r>Ваш будущий гардероб</p>'
         f'<h1 class="h" data-r>Каталог обуви</h1>{rows}</section>\n{meet}', "/img/catalog/covers/classic-og.jpg",
         {"@type": "CollectionPage", "name": "Каталог обуви", "inLanguage": "ru", "publisher": org,
          "mainEntity": {"@type": "ItemList", "numberOfItems": len(sections), "itemListElement": [
              {"@type": "ListItem", "position": i, "name": s["name"], "url": ORIGIN + category_path(s)}
              for i, s in enumerate(sections, 1)]}}, [("Каталог", CATALOG)])

    for s in sections:
        path, slug = category_path(s), s["slug"]
        cover = f"/img/catalog/covers/{slug}"
        if s.get("includes"):
            listing = "".join(
                f'<div class="ct-h" data-r><h2 class="tt">{names[k]["name"]}</h2><a class="ul" href="{category_path(names[k])}">{look(names[k])}</a></div>'
                + cards(names[k]["pairs"], "h3") for k in s["includes"])
            pairs = list({m["id"]: m for k in s["includes"] for m in names[k]["pairs"]}.values())
        else:
            pairs = s["pairs"]
            listing = cards(pairs)
        reads = "".join(f'<a href="{guides[g]["path"]}"><span class="ti">{typeset(guides[g]["title"])}</span>{arrow}</a>' for g in s["guides"])
        body = (
            f'<section class="ct-top" data-theme="light"><figure class="ct-cover"><div class="ct-cover__p"><picture>'
            f'<source media="(max-width: 599px)" srcset="{cover}-m.webp"><img src="{cover}.webp" width="2000" height="1125" alt="{escape(s["cover"])}" style="object-position:50% {s.get("focus", 50)}%" fetchpriority="high"></picture></div></figure>'
            f'<div data-intro>{crumbs(("Главная", "/"), ("Каталог", CATALOG))}</div>'
            f'<h1 class="h" data-intro>{escape(s["heading"])}</h1><p class="t19" data-intro>{typeset(s["intro"])}</p></section>\n'
            f'<div class="ct-body" data-theme="light">{tabs(s)}<section class="ct-w ct-list" id="models">{listing}</section></div>\n'
            f'<section class="ct-w ct-ask" data-theme="light"><h2 class="h" data-r>{typeset(s["question"])}</h2>'
            f'<div><p class="t19" data-r>{typeset(s["detail"])}</p><div class="ct-guides" data-r>{reads}</div></div></section>\n'
            f'<section class="ct-w ct-ask" data-theme="light"><h2 class="h" data-r>Стоимость пошива</h2><div data-r>{terms()}</div></section>\n{meet}')
        page("category", path, s["title"], s["description"], body, cover + "-og.jpg",
             {"@type": "CollectionPage", "name": s["heading"], "inLanguage": "ru", "publisher": org, "mainEntity": item_list(pairs),
              "about": {"@type": "Service", "name": s["heading"] + " на заказ", "serviceType": "Пошив мужской обуви на заказ",
                        "provider": org, "areaServed": REGIONS, "offers": offer(ORIGIN + path, org)}},
             [("Каталог", CATALOG), (s["name"], path)],
             f'<link rel="preload" as="image" type="image/webp" href="{cover}-m.webp" media="(max-width: 599px)">'
             f'<link rel="preload" as="image" type="image/webp" href="{cover}.webp" media="(min-width: 600px)">', slug)

    for m in models:
        s = names[m["section"]]
        if m.get("hidden"):
            # Taken out of the catalogue: the data and photographs stay, the old address opens the section.
            section = category_path(s)
            write(m["path"], '<!doctype html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n'
                  f'<meta http-equiv="refresh" content="0; url={section}">\n<title>{escape(s["heading"])}</title>\n'
                  f'<link rel="canonical" href="{ORIGIN}{section}">\n</head>\n<body>\n<p><a href="{section}">{look(s)}</a></p>\n</body>\n</html>\n')
            continue
        name, note, folder = called(m), typeset(m["note"]), m["folder"]
        shots = m["shots"]

        def small(n):
            """The 640 px copy where there is one."""
            return f"{folder}s{n}.webp" if (source / f"{folder}s{n}.webp"[1:]).is_file() else f"{folder}{n}.webp"

        def zoom(n):
            """The larger copy is loaded only when the visitor looks closer."""
            sharp = f"{folder}z{n}.webp"
            return f' data-zoom="{sharp}"' if (source / sharp[1:]).is_file() else ""

        slides = "".join(
            f'<figure><img src="{folder}{n}.webp" width="1200" height="900" alt="{escape(m["title"] + (": " + about(m) if i == 1 else ", фото " + str(i)))}"'
            f'{" fetchpriority=" + chr(34) + "high" + chr(34) if i == 1 else " loading=" + chr(34) + "lazy" + chr(34)} {zoom(n)} draggable="false"></figure>' for i, n in enumerate(shots, 1))
        thumbs = "".join(
            f'<button type="button" aria-label="Фото {i}"{" aria-current=" + chr(34) + "true" + chr(34) if i == 1 else ""}><img src="{small(n)}" width="640" height="480" alt="" loading="lazy"></button>'
            for i, n in enumerate(shots, 1))
        go = ('<button class="pg__go{cls}" type="button" data-go="{step}" aria-label="{label}"><span class="btn__fill"></span>' + arrow + "</button>").format
        bar = (f'<div class="pg__bar"><div class="pg__thumbs">{thumbs}</div><p class="pg__n" aria-live="polite">1 / {m["photos"]}</p>'
               + go(cls=" pg__go--back", step="-1", label="Предыдущее фото") + go(cls="", step="1", label="Следующее фото") + "</div>") if m["photos"] > 1 else ""
        around = s["pairs"]
        at = around.index(m)
        similar = (around[at + 1:] + around[:at])[:12]
        body = (
            f'<section class="ct-w pp" data-theme="light">{crumbs(("Главная", "/"), ("Каталог", CATALOG), (s["name"], category_path(s)))}'
            f'<div class="pp__in"><div class="pg" data-gallery><div class="pg__track" tabindex="0" role="group" aria-label="Фотографии пары">{slides}</div><p class="pg__hint">Нажмите на фото, чтобы увеличить</p>{bar}<p class="pg__c">{RIGHTS.replace(" ", "&nbsp;")}{"" if m.get("render") else ". " + typeset(SHOTS)}</p></div>'
            f'<div class="pp__t"><p class="eb br">№ {m["number"]}</p><h1 class="h">{whole(name)}</h1><p class="t19">{note}</p>'
            f'{terms()}<div class="pp__go"><a class="btn btn--dark" href="#meet"><span class="btn__fill"></span>Оставить заявку</a></div></div></div></section>\n'
            f'<section class="ct-w ct-more" data-theme="light"><h2 class="h" data-r>Из нашего каталога</h2><div class="cgs" data-strip>{cards(similar, "h3")}'
            + go(cls=" pg__go--back cgs__go", step="-1", label="Предыдущие модели") + go(cls=" cgs__go", step="1", label="Следующие модели") +
            f'</div><div class="btns" data-r><a class="btn btn--dark" href="{category_path(s)}"><span class="btn__fill"></span>{look(s)}</a></div></section>\n'
            '<section class="sec meet gp-meet pf" id="meet" data-theme="dark" style="--h:1440"><div class="meet__bg dark" id="meet-bg"></div>'
            '<div class="meet__head"><p class="a eb cu" style="--x:152;--y:150" data-r>Начнём со знакомства</p>'
            f'<h2 class="a h" style="--x:152;--y:222;--w:1160" data-r>Оставьте заявку <br class="d"><span class="cu">на {"пошив" if m.get("render") else "повторение"} этой пары</span></h2></div>'
            f'<div class="pf__c" data-r><div class="pf__p"><img src="{m["cover"]}" width="640" height="480" alt="" loading="lazy"></div>'
            f'<div><p class="ti">{name} №&nbsp;{m["number"]}</p><p class="t18">{note}</p></div></div>'
            '<p class="pf__q t20 cu" data-r>Встреча бесплатна. Решение о заказе вы примете после знакомства.</p>'
            + form.replace('id="form"', f'id="form" data-pair="{m["id"]}"', 1).replace("--y:499", "--y:449") + '</section>')
        page("pair", m["path"], m["title"] + " на заказ в Москве",
             f'{m["title"]}: {about(m)}. Пошив мужской обуви {rub(PRICES[0][1])} без учёта материала верха. Бесплатный выезд мастера по Москве и области.',
             body, [f"{folder}{n}.webp" for n in shots],
             {"@type": "Product", "name": m["title"], "sku": m["id"], "category": s["name"], "material": m["note"].split(",")[0],
              **({"color": shade[0][:-1] + "й"} if (shade := re.search(COLOR, (m["name"] + " " + m.get("color", "")).lower())) else {}),
              "brand": {"@type": "Brand", "name": "Бретёр"}, "audience": {"@type": "PeopleAudience", "suggestedGender": "male"},
              "offers": offer(ORIGIN + m["path"], org)},
             [("Каталог", CATALOG), (s["name"], category_path(s)), (m["title"], m["path"])],
             f'<link rel="preload" as="image" type="image/webp" href="{folder}{shots[0]}.webp">', m["section"])
    return published


def llms_text(public, articles, sections=()):
    """A plain guide to the site for AI assistants, assembled from titles and descriptions already on its pages."""
    def meta(path):
        html = (public / path.lstrip("/") / "index.html").read_text(encoding="utf-8")
        title = re.search(r"<title>(.*?)</title>", html, re.S)[1]
        desc = re.search(r'<meta name="description" content="([^"]+)"', html)[1]
        return unescape(title), unescape(desc), html

    title, desc, home = meta("/")
    graph = [node for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', home, re.S)
             for node in json.loads(block).get("@graph", [])]
    shop = next(node for node in graph if node["@type"] == "LocalBusiness")
    address = shop["address"]
    lines = ["# " + shop["name"], "", "> " + desc, "",
             "- Адрес: " + address["addressLocality"] + ", " + address["streetAddress"],
             "- Телефон: " + shop["telephone"], "- Telegram: " + shop["sameAs"][0], "",
             "## Стоимость и срок", "", *(f"- {name}: {rub(value)}" for name, value in PRICES), "- " + ": ".join(TERM), "- " + UPPER, "",
             "## Страницы", "",
             f"- [{title}]({ORIGIN}/): {desc}"]
    for path in (VISIT, "/gift/", "/journal/"):
        name, about, _ = meta(path)
        lines.append(f"- [{name}]({ORIGIN}{path}): {about}")
    lines += ["", "## Каталог", ""]
    for path in (CATALOG, *(category_path(s) for s in sections)):
        name, about, _ = meta(path)
        lines.append(f"- [{name}]({ORIGIN}{path}): {about}")
    for topic in dict.fromkeys(entry["topic"] for entry in articles):
        lines += ["", "## Журнал: " + topic, ""]
        lines += [f'- [{a["title"]}]({ORIGIN}{a["path"]}): {a["description"]}' for a in articles if a["topic"] == topic]
    for section in sections:
        if section["own"]:
            lines += ["", "## Модели: " + section["name"], ""]
            lines += [f'- [{m["title"]}]({ORIGIN}{m["path"]}): {", ".join(filter(None, (m.get("color"), m["note"])))}' for m in section["own"]]
    return "\n".join(lines) + "\n"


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

    # Render the landing page as soon as its HTML arrives, including in Safari.
    landing_styles = {}
    for asset in ("/assets/editorial-v4.css", "/analytics-v2.css"):
        link = f'<link rel="stylesheet" href="{asset}">'
        css = (source / asset.lstrip("/")).read_text(encoding="utf-8")
        landing_styles[link] = f"<style>\n{css}\n</style>"

    def write_page(path, html):
        if path == "/":
            for link, inline_style in landing_styles.items():
                html = html.replace(link, inline_style)
        if path == "/":
            # Keep each script next to its markup. Neither needs another network round trip.
            for name in ("hero", "motion"):
                tag = f'<script type="module" async src="/assets/{name}.mjs"></script>'
                script = (source / f"assets/{name}.mjs").read_text(encoding="utf-8")
                html = html.replace(tag, f'<script>\n(() => {{\n"use strict";\n{script}\n}})();\n</script>')
        for asset in ("/assets/editorial-v4.css", "/assets/collection.css", "/assets/breter/catalog.css", "/assets/site.mjs", "/assets/meeting.mjs", "/analytics-v2.css", "/analytics-v2.js"):
            html = html.replace('"' + asset + '"', '"' + asset + '?v=' + commit[:12] + '"')
        file = public / path.lstrip("/")
        if path.endswith("/"):
            file = file / "index.html"
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(html, encoding="utf-8")

    catalog = (source / "catalog.html").read_text(encoding="utf-8")
    home = (source / "index.html").read_text(encoding="utf-8")
    write_page("/", home)
    header = catalog[catalog.index('<a class="skip"'):catalog.index('<main id="main"')]
    footer_at = catalog.index('<footer id="contact-info"')
    footer = catalog[footer_at:catalog.index('<script>', footer_at)]
    template = Template((source / "content/template.html").read_text(encoding="utf-8"))
    pages = json.loads((source / "content/pages.json").read_text(encoding="utf-8"))
    published = ["/", "/journal/"]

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
            published.append(VISIT)
        sections, models = load_catalog(source, groups) if groups else ((), ())
        render_collection(source, write_page, commit, catalog, header, footer, all_articles, groups, sections)
        published.append("/gift/")
        if sections:
            published += render_catalog(source, write_page, header, footer, home, all_articles, sections, models)
    else:
        links = "\n".join('<li><a href="' + escape(item["path"]) + '">' + escape(item["title"]) + "</a></li>"
                          for item in all_articles)
        editorial("/journal/", "Журнал сервиса", "Статьи Бретёр о посадке обуви, моделях и работе мастерской.",
                  "journal", '<h1>Журнал сервиса «Бретёр»</h1><ul class="journal-index">' + links + "</ul>",
                  '<a href="/">Главная</a>')
    missing = source / "content/not-found.html"
    if missing.is_file():
        write_page("/404.html", template.substitute(
            title="404 — Страница не найдена", description="Перейдите на главную страницу Бретёр.",
            metadata='<meta name="robots" content="noindex,follow">', kind="not-found", path="/404.html",
            layout="missing", parent="", body=missing.read_text(encoding="utf-8"), header=header, footer=footer))
    else:
        editorial("/404.html", "Страница не найдена", "", "other",
                  '<h1>Страница не найдена</h1><p><a href="/catalog/">Посмотреть модели</a></p>',
                  '<a href="/">Главная</a>', False)
    ns = "http://www.sitemaps.org/schemas/sitemap/0.9"
    photo = "http://www.google.com/schemas/sitemap-image/1.1"
    ET.register_namespace("", ns)
    ET.register_namespace("image", photo)
    urls = ET.Element("{" + ns + "}urlset")
    shots = {m["path"]: [f'{m["folder"]}{n}.webp' for n in m["shots"]] for m in (models if modern else ())}
    changed = {a["path"]: a["updated"] for a in all_articles if "updated" in a}
    for path in published:
        entry = ET.SubElement(urls, "{" + ns + "}url")
        ET.SubElement(entry, "{" + ns + "}loc").text = ORIGIN + path
        if path in changed:
            ET.SubElement(entry, "{" + ns + "}lastmod").text = changed[path]
        for src in shots.get(path, ()):
            ET.SubElement(ET.SubElement(entry, "{" + photo + "}image"), "{" + photo + "}loc").text = ORIGIN + src
    ET.ElementTree(urls).write(public / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    if modern and groups:
        (public / "llms.txt").write_text(llms_text(public, all_articles, sections), encoding="utf-8")
    (public / "deployment.json").write_text(json.dumps({
        "repository": "Kozyrevkozyrev/breter-site", "branch": "main", "commit": commit
    }) + "\n", encoding="utf-8")
    for name in ("server/meeting.mjs", "assets/pairs.mjs", "assets/models.mjs"):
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
