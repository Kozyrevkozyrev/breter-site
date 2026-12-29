#!/usr/bin/python3
"""Update the installed site builder, redirects and HTTP/2 on the server. Run as root.

python3 server_update.py            look only, nothing is changed
python3 server_update.py apply      back up, install, check; any failure restores the previous state
python3 server_update.py rollback   restore the newest backup
"""
import hashlib
import json
import os
import re
import shutil
import socket
import ssl
import subprocess
import sys
import time
from http.client import HTTPSConnection
from pathlib import Path

HERE = Path(__file__).resolve().parent
BACKUPS = Path("/root/breter-backups")
HOST = "bretershop.ru"
# Builders that were ever published in this repository: 27 December, 24 December, 25 December and the earlier site.
OLD_BUILDERS = {"c0089a5c4a7cd04f7a3df53190b13b2fae352a769f35e328d9706dbc44ac5e35",
                "f27898a8646011f7aaad5ff84a012afc3baf92d98b16c9c5851fa84f9b5b7eff",
                "91d99e9c5a2d20a5ba2e4c0e071cb0672b7758d03ff116869b5207dc7dd6d211",
                "c072926c0a030c83447ec281bdd7513655a2fbae9829433defaa38a37c85e27e",
                "df431af98faf42136c3fb55e385ef4a4d0542f620a08e45bffea876ad5c15566",
                "971d028ab3752b4c74b7578e5cf4402dc235d84e0f839adb8740a9b761091bc5",
                "784af47548639307fc18e844cde44b2132a85846866b34708da0f96c630de2a5",
                "b5e95f8a18f21c1757176351e364e4e4ed283d8a5aea0060cc40b3eda371e1c1",
                "452358455fa9bf97bfa44574b280e2d0cdae53c663e7418dbad07cbf50433b2d"}
# This exact fragment is replaced: the redirects of the first catalogue. Everything else in the installed file, such as the webvisor, stays as it is.
OLD_BLOCKS = ("""location ~ ^/atelier(?:/index\\.html|/)?$ { return 301 /$is_args$args; }
# Catalogue: one canonical address per page. The earlier sites' addresses lead to the same sections.
location ~ ^/catalog(?:\\.html|/index\\.html)?$ { return 301 /catalog/$is_args$args; }
location ~ ^/(?:catalog/classic/collection|classic-collection)(?:/index\\.html|/)?$ { return 301 /catalog/classic/$is_args$args; }
location ~ ^/catalog/slipon(?:/|$) { return 301 /catalog/loafers/$is_args$args; }
location ~ ^/(catalog/[a-z]+(?:/[0-9]+(?:-[0-9])?)?)(?:/index\\.html)?$ { return 301 /$1/$is_args$args; }
location ~ ^/catalog/[a-z]+/[0-9]+(?:-[0-9])?/$ {
    add_header Cache-Control "no-cache";
    try_files ${uri}index.html =404;
}
# Until the release with the sections is published, their addresses open the catalogue block on the home page.
location ~ ^/catalog/(?:[a-z]+/)?$ {
    add_header Cache-Control "no-cache";
    try_files ${uri}index.html @catalog;
}
location @catalog { return 302 "/$is_args$args#catalog"; }
# Addresses of the earlier sites that people still open from search.
location ~ ^/(?:podarochn|sertifikat) { return 301 /gift/$is_args$args; }
location ~ ^/(?:sneakers|krossovki) { return 301 /catalog/sneakers/$is_args$args; }
location ~ ^/(?:single-post|post|blog)(?:/|$) { return 301 /journal/$is_args$args; }
location ~ ^/vyezd-mastera(?:/index\\.html)?$ { return 301 /vyezd-mastera/$is_args$args; }
location ~ ^/vyezd-mastera/$ {
    add_header Cache-Control "no-cache";
    try_files ${uri}index.html =404;
}
location = /llms.txt {
    charset utf-8;
    add_header Cache-Control "no-cache";
    try_files $uri =404;
}
""",)
SITE_ROWS = ["listen 443 ssl;", "listen [::]:443 ssl;", "server_name bretershop.ru;"]


def run(*args):
    return subprocess.run(args, capture_output=True, text=True, timeout=60)


def clean(text):
    return text.replace("\r\n", "\n")


def digest(text):
    return hashlib.sha256(clean(text).encode()).hexdigest()


def new_block():
    text = clean((HERE / "nginx-locations.conf").read_text(encoding="utf-8"))
    return text[text.index("location ~ ^/atelier("):text.index("location ^~ /legal/ {")]


def rows(text):
    return [line.strip() for line in clean(text).split("\n") if line.strip()]


def swap(text):
    """Replace the old redirects line by line, whatever the indentation. None means the fragment was not found."""
    lines = clean(text).split("\n")
    found = [(i, line.strip()) for i, line in enumerate(lines) if line.strip()]
    for old in map(rows, OLD_BLOCKS):
        for k in range(len(found) - len(old) + 1):
            if [value for _, value in found[k:k + len(old)]] == old:
                first, last = found[k][0], found[k + len(old) - 1][0]
                indent = lines[first][:len(lines[first]) - len(lines[first].lstrip())]
                fresh = [indent + line if line else line for line in new_block().rstrip("\n").split("\n")]
                return "\n".join(lines[:first] + fresh + lines[last + 1:])
    return None


def find_builder():
    found = []
    for top in ("/usr/local", "/opt", "/srv", "/home", "/root", "/var/lib", "/etc"):
        for folder, names, files in os.walk(top):
            names[:] = [n for n in names if n not in ("releases", "work", "node_modules", "docker", ".git")
                        and Path(folder, n) != HERE and Path(folder, n) != BACKUPS]
            if "build_release.py" in files and "publish.py" in files:
                found.append(Path(folder, "build_release.py"))
    return found


def add_http2(text):
    """One connection per visitor instead of six. Only the bretershop.ru block changes; None means it was not found."""
    lines = clean(text).split("\n")
    found = [k for k in range(len(lines) - 2) if [line.strip() for line in lines[k:k + 3]] == SITE_ROWS]
    if len(found) != 1:
        return None
    k = found[0] + 2
    if lines[k + 1].strip() == "http2 on;":
        return "\n".join(lines)
    indent = lines[k][:len(lines[k]) - len(lines[k].lstrip())]
    return "\n".join(lines[:k + 1] + [indent + "http2 on;"] + lines[k + 1:])


def find_nginx():
    """Return the files nginx really reads: the one with the redirects and the one with the site itself."""
    dump = run("nginx", "-T")
    if dump.returncode:
        return [], []
    parts = re.split(r"^# configuration file (.+?):$", dump.stdout, flags=re.M)
    files = sorted({Path(parts[i]).resolve() for i in range(1, len(parts), 2)})
    texts = {path: path.read_text(encoding="utf-8", errors="replace") for path in files if path.is_file()}
    fresh = rows(new_block())
    return ([p for p, text in texts.items() if swap(text) is not None or all(line in rows(text) for line in fresh)],
            [p for p, text in texts.items() if add_http2(text) is not None])


def inspect():
    """Return what would be changed, or the reason why nothing can be changed."""
    builders, (configs, sites), stop = find_builder(), find_nginx(), []
    if len(builders) != 1:
        stop.append("сборщик: ожидался один файл, найдено " + str(len(builders)))
    if len(configs) != 1:
        stop.append("переадресации: ожидался один файл, найдено " + str(len(configs)))
    if len(sites) != 1:
        stop.append("настройки сайта: ожидался один файл, найдено " + str(len(sites)))
    if stop:
        return None, stop
    builder, config = builders[0], configs[0]
    fresh = clean((HERE / "build_release.py").read_text(encoding="utf-8"))
    current = digest(builder.read_text(encoding="utf-8"))
    todo = {}
    if current == digest(fresh):
        print("Сборщик уже новый:", builder)
    elif current in OLD_BUILDERS:
        print("Сборщик будет заменён:", builder)
        todo[builder] = fresh
    else:
        stop.append(f"сборщик {builder} отличается от известной версии, заменять его вслепую нельзя")
    text = config.read_text(encoding="utf-8")
    if all(line in rows(text) for line in rows(new_block())):
        print("Переадресации уже новые:", config)
    else:
        changed = swap(text)
        if changed is None:
            stop.append(f"в {config} нет прежнего блока переадресаций в известном виде")
        else:
            print("Переадресации будут заменены:", config)
            todo[config] = changed
    site = sites[0]
    text = todo.get(site) or clean(site.read_text(encoding="utf-8"))
    changed = add_http2(text)
    if changed == text:
        print("HTTP/2 уже включён:", site)
    else:
        print("HTTP/2 будет включён для bretershop.ru:", site)
        todo[site] = changed
    return todo, stop


def put(path, text):
    """Write next to the file and swap in one step, keeping owner and permissions."""
    info = path.stat()
    temp = path.with_name("." + path.name + ".new")
    temp.write_bytes(text.encode("utf-8"))
    os.chmod(temp, info.st_mode & 0o7777)
    if hasattr(os, "chown"):
        os.chown(temp, info.st_uid, info.st_gid)
    os.replace(temp, path)


class Local(HTTPSConnection):
    """nginx on this machine under the real name, so the answer does not depend on the network."""

    def connect(self):
        self.sock = secure(self.host, ["http/1.1"])


def secure(host, protocols):
    context = ssl.create_default_context()
    context.set_alpn_protocols(protocols)
    return context.wrap_socket(socket.create_connection(("127.0.0.1", 443), timeout=8), server_hostname=host)


def ask(path, host=HOST):
    link = Local(host, timeout=8)
    try:
        link.request("GET", path)
        answer = link.getresponse()
        answer.read()
        return answer.status, (answer.getheader("Location") or "").replace("https://" + host, "")
    except OSError as problem:
        return 0, type(problem).__name__
    finally:
        link.close()


def protocol(host):
    try:
        with secure(host, ["h2", "http/1.1"]) as link:
            return link.selected_alpn_protocol()
    except OSError as problem:
        return type(problem).__name__


KEEP = ["/", "/gift/", "/journal/", "/journal/derbi/", "/vyezd-mastera/", "/legal/privacy.html", "/robots.txt",
        "/wv.js", "/webvisor/", "/net-takoy-stranicy"]
# Other sites on the same nginx must not notice anything.
OTHERS = ["www.bretershop.ru", "crm.breter-casual.ru", "crm-test.bretershop.ru"]
MOVED = {"/catalog": "/catalog/", "/catalog.html": "/catalog/", "/catalog/boots": "/catalog/boots/",
         "/catalog/slipon/": "/catalog/loafers/", "/catalog/oxfords/102": "/catalog/oxfords/102/",
         "/catalog/classic/collection/": "/catalog/classic/", "/catalog/soft?utm_source=x": "/catalog/soft/?utm_source=x",
         "/podarochnyj_sertifikat": "/gift/", "/sneakers-kross": "/catalog/sneakers/",
         "/single-post/2018/02/08/test": "/journal/", "/vyezd-mastera": "/vyezd-mastera/",
         "/modelshoes-1/oksfordy-celnye-iz-krokodila-117": "/catalog/oxfords/117/",
         "/modelshoes-1/kedy-legkie-letnie-iz-setki-776?utm_source=x": "/catalog/snikery/776/?utm_source=x",
         "/modelshoes-1/derbi-letnie-s-perforaciej-214": "/catalog/derby/",
         "/modelshoes-1/kedy-botinki-bez-shnurkov-770": "/catalog/snikery/", "/modelshoes-1": "/catalog/",
         "/derby": "/catalog/derby/", "/kopiya-oxford-leeds-1": "/catalog/oxfords/", "/boots": "/catalog/boots/",
         "/krokodilovaya-obuv-bez-shnurkov": "/catalog/loafers/", "/contact": "/#meet",
         "/politika-konfendicialnosti": "/legal/privacy.html"}
# Folders of photographs answer "not found", unknown pairs too.
MISSING = ["/media/hero-frames/", "/img/", "/catalog/oxfords/9999/"]
# Before the first release with the catalogue its addresses open the block on the home page, after it the pages themselves.
SECTIONS = ["/catalog/", "/catalog/classic/", "/catalog/oxfords/"]


def reload_nginx():
    test = run("nginx", "-t")
    if test.returncode:
        return "nginx не принял настройки: " + test.stderr.strip()[-400:]
    done = run("systemctl", "reload", "nginx")
    return "" if not done.returncode else "nginx не перечитал настройки: " + done.stderr.strip()[-400:]


def restore(folder):
    nginx = False
    for item in json.loads((folder / "files.json").read_text(encoding="utf-8")):
        put(Path(item["path"]), (folder / item["copy"]).read_bytes().decode("utf-8"))
        print("Возвращён прежний файл:", item["path"])
        nginx = nginx or not item["path"].endswith(".py")
    problem = reload_nginx() if nginx else ""
    print(problem or "Прежние настройки работают.")
    return not problem


def apply():
    todo, stop = inspect()
    if stop:
        print("Ничего не изменено. Причина:", *stop, sep="\n  - ")
        return 1
    if not todo:
        print("Всё уже установлено.")
        return 0
    before = {path: ask(path) for path in KEEP}
    others = {host: (ask("/", host), protocol(host)) for host in OTHERS}
    folder = BACKUPS / time.strftime("%Y%m%d-%H%M%S")
    folder.mkdir(parents=True, mode=0o700)
    saved = []
    for n, path in enumerate(todo):
        shutil.copy2(path, folder / f"{n}-{path.name}")
        saved.append({"path": str(path), "copy": f"{n}-{path.name}"})
    (folder / "files.json").write_text(json.dumps(saved, ensure_ascii=False), encoding="utf-8")
    print("Копия прежних файлов:", folder)
    try:
        for path, text in todo.items():
            put(path, text)
        for path in todo:
            if path.suffix == ".py":
                compile(path.read_text(encoding="utf-8"), str(path), "exec")
        # The builder alone does not concern nginx: it is reloaded only when its own files changed.
        problem = reload_nginx() if any(path.suffix != ".py" for path in todo) else ""
        if problem:
            raise RuntimeError(problem)
        time.sleep(1.5)
        wrong = [f"{path}: было {before[path]}, стало {now}" for path in KEEP if (now := ask(path)) != before[path]]
        wrong += [f"{path}: ожидалось {(301, to)}, получено {now}" for path, to in MOVED.items()
                  if (now := ask(path)) != (301, to)]
        wrong += [f"{path}: ожидалось 404, получено {now}" for path in MISSING if (now := ask(path)) != (404, "")]
        wrong += [f"{path}: ожидалась страница или временный переход на главную, получено {now}" for path in SECTIONS
                  if (now := ask(path)) not in ((200, ""), (302, "/#catalog"))]
        wrong += [f"{host}: было {others[host]}, стало {now}" for host in OTHERS
                  if (now := (ask("/", host), protocol(host))) != others[host]]
        if protocol(HOST) != "h2":
            wrong.append("HTTP/2 не включился: " + str(protocol(HOST)))
        if wrong:
            raise RuntimeError("проверка не прошла:\n  " + "\n  ".join(wrong))
    except Exception as problem:
        print("Установка отменена:", problem)
        restore(folder)
        return 1
    print("Готово: страницы, веб-визор и CRM отвечают как раньше, старые адреса переадресуются, HTTP/2 включён.")
    print("Новый сборщик сработает при следующей публикации сайта.")
    return 0


def main(mode):
    if mode == "look":
        todo, stop = inspect()
        print("Мешает установке:\n  - " + "\n  - ".join(stop) if stop else "Установка возможна." if todo else "Всё уже установлено.")
        print("\nНичего не изменено.")
        return 1 if stop else 0
    if mode == "apply":
        return apply()
    if mode == "rollback":
        copies = sorted(BACKUPS.glob("*/files.json"))
        if not copies:
            print("Сохранённых копий нет.")
            return 1
        return 0 if restore(copies[-1].parent) else 1
    print(__doc__)
    return 2


if __name__ == "__main__":
    if hasattr(os, "geteuid") and os.geteuid() != 0:
        sys.exit("Запустите от имени root")
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "look"))
