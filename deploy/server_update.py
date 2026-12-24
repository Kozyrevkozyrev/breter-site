#!/usr/bin/python3
"""Update the installed site builder and redirects on the server. Run as root.

python3 server_update.py            look only, nothing is changed
python3 server_update.py apply      back up, install, check; any failure restores the previous state
python3 server_update.py rollback   restore the newest backup
"""
import hashlib
import json
import os
import re
import shutil
import ssl
import subprocess
import sys
import time
from http.client import HTTPSConnection
from pathlib import Path

HERE = Path(__file__).resolve().parent
BACKUPS = Path("/root/breter-backups")
HOST = "bretershop.ru"
OLD_BUILDER = "b5e95f8a18f21c1757176351e364e4e4ed283d8a5aea0060cc40b3eda371e1c1"
# This exact fragment is replaced. Everything else in the installed file, such as the webvisor, stays as it is.
OLD_BLOCK = """location = /catalog.html { return 301 /catalog/$is_args$args; }
location ~ ^/atelier(?:/index\\.html|/)?$ { return 301 /$is_args$args; }
# Keep legacy entry points and query parameters, with one canonical URL per page.
location ~ ^/(?:catalog/classic/collection|classic-collection)(?:/index\\.html|/)?$ { return 301 /catalog/classic/$is_args$args; }
location ~ ^/catalog/slipon(?:/index\\.html|/)?$ { return 301 /catalog/loafers/$is_args$args; }
location ~ ^/(catalog/(?:classic|boots|loafers|sneakers|soft)|vyezd-mastera)(?:/index\\.html)?$ {
    return 301 /$1/$is_args$args;
}
location ~ ^/(?:catalog/(?:classic|boots|loafers|sneakers|soft)|vyezd-mastera)/$ {
    add_header Cache-Control "no-cache";
    try_files ${uri}index.html =404;
}
"""
MARK = "breter_classic_order burst"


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
    lines, old = clean(text).split("\n"), rows(OLD_BLOCK)
    found = [(i, line.strip()) for i, line in enumerate(lines) if line.strip()]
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


def find_nginx():
    dump = run("nginx", "-T")
    if dump.returncode:
        return []
    parts = re.split(r"^# configuration file (.+?):$", dump.stdout, flags=re.M)
    return sorted({Path(parts[i]).resolve() for i in range(1, len(parts), 2) if MARK in parts[i + 1]})


def inspect():
    """Return what would be changed, or the reason why nothing can be changed."""
    builders, configs, stop = find_builder(), find_nginx(), []
    if len(builders) != 1:
        stop.append("сборщик: ожидался один файл, найдено " + str(len(builders)))
    if len(configs) != 1:
        stop.append("настройки nginx: ожидался один файл, найдено " + str(len(configs)))
    if stop:
        return None, stop
    builder, config = builders[0], configs[0]
    fresh = clean((HERE / "build_release.py").read_text(encoding="utf-8"))
    current = digest(builder.read_text(encoding="utf-8"))
    todo = {}
    if current == digest(fresh):
        print("Сборщик уже новый:", builder)
    elif current == OLD_BUILDER:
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


def ask(path):
    """Ask nginx on this machine, so the answer does not depend on the network."""
    context = ssl.create_default_context()
    context.check_hostname = False
    context.verify_mode = ssl.CERT_NONE
    link = HTTPSConnection("127.0.0.1", 443, timeout=8, context=context)
    try:
        link.request("GET", path, headers={"Host": HOST})
        answer = link.getresponse()
        answer.read()
        return answer.status, (answer.getheader("Location") or "").replace("https://" + HOST, "")
    except OSError as problem:
        return 0, type(problem).__name__
    finally:
        link.close()


KEEP = ["/", "/gift/", "/journal/", "/journal/derbi/", "/vyezd-mastera/", "/legal/privacy.html", "/robots.txt",
        "/wv.js", "/webvisor/", "/net-takoy-stranicy"]
MOVED = {"/catalog/": "/#catalog", "/catalog": "/#catalog", "/catalog.html": "/#catalog",
         "/catalog/boots/": "/#model-boots", "/catalog/slipon/": "/#model-loafers",
         "/catalog/classic/collection/": "/#model-classic", "/catalog/soft/?utm_source=x": "/?utm_source=x#model-soft",
         "/podarochnyj_sertifikat": "/gift/", "/sneakers-kross": "/#model-sneakers",
         "/single-post/2018/02/08/test": "/journal/", "/vyezd-mastera": "/vyezd-mastera/"}


def reload_nginx():
    test = run("nginx", "-t")
    if test.returncode:
        return "nginx не принял настройки: " + test.stderr.strip()[-400:]
    done = run("systemctl", "reload", "nginx")
    return "" if not done.returncode else "nginx не перечитал настройки: " + done.stderr.strip()[-400:]


def restore(folder):
    for item in json.loads((folder / "files.json").read_text(encoding="utf-8")):
        put(Path(item["path"]), (folder / item["copy"]).read_bytes().decode("utf-8"))
        print("Возвращён прежний файл:", item["path"])
    problem = reload_nginx()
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
        problem = reload_nginx()
        if problem:
            raise RuntimeError(problem)
        time.sleep(1.5)
        wrong = [f"{path}: было {before[path]}, стало {now}" for path in KEEP if (now := ask(path)) != before[path]]
        wrong += [f"{path}: ожидалось {(301, to)}, получено {now}" for path, to in MOVED.items()
                  if (now := ask(path)) != (301, to)]
        if wrong:
            raise RuntimeError("проверка не прошла:\n  " + "\n  ".join(wrong))
    except Exception as problem:
        print("Установка отменена:", problem)
        restore(folder)
        return 1
    print("Готово: страницы и веб-визор отвечают как раньше, старые адреса переадресуются.")
    print("Новый сборщик сработает при следующей публикации сайта.")
    return 0


def network():
    """Counters only: they show whether this server itself loses visitors on port 443."""
    print("\nСоединения на порту 443:")
    counters = run("nstat", "-azs", "TcpExtListenOverflows", "TcpExtListenDrops", "TcpExtTCPReqQFullDrop", "TcpAttemptFails")
    for line in counters.stdout.splitlines()[1:]:
        print("  " + " ".join(line.split()[:2]))
    for line in run("ss", "-ltnp").stdout.splitlines():
        if re.search(r":(443|80)\s", line):
            print("  " + " ".join(line.split()[:4]), re.sub(r".*users:\(\(\"([^\"]+)\".*", r"\1", line))
    rules = run("nft", "list", "ruleset").stdout or run("iptables-save").stdout
    print("  правил сетевого экрана с портом 443 или ограничением числа соединений:",
          len(re.findall(r"^.*(?:\b443\b|https|connlimit|hashlimit|limit rate|ct count).*$", rules, flags=re.M)))
    print("  fail2ban:", run("systemctl", "is-active", "fail2ban").stdout.strip() or "нет",
          "| crowdsec:", run("systemctl", "is-active", "crowdsec").stdout.strip() or "нет")
    log = Path("/var/log/nginx/error.log")
    if log.is_file():
        text = log.read_text(encoding="utf-8", errors="replace")[-2_000_000:]
        for name in ("worker_connections are not enough", "Too many open files", "limiting connections", "limiting requests"):
            print(f"  в журнале nginx «{name}»:", text.count(name))
    print("  " + run("nginx", "-v").stderr.strip(), "| HTTP/2:",
          "включён" if re.search(r"^\s*(?:http2\s+on|listen[^;]+http2)", run("nginx", "-T").stdout, flags=re.M) else "выключен")


def main(mode):
    if mode == "look":
        todo, stop = inspect()
        print("Мешает установке:\n  - " + "\n  - ".join(stop) if stop else "Установка возможна." if todo else "Всё уже установлено.")
        try:
            network()
        except (OSError, subprocess.SubprocessError) as problem:
            print("  не удалось прочитать:", problem)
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
