/* Бретёр — взаимодействие и движение. Один файл для главной и внутренних страниц.
   Фокусные моменты: две перебивки, где фото с полного экрана «собирается» в кадр макета.
   Остальное: фото выезжают из маски, текст появляется по шагам, обратная связь на кнопках. */
(() => {
  const d = document.documentElement;
  const RM = d.classList.contains('rm');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const rem = () => parseFloat(getComputedStyle(d).fontSize) || 10;
  const mobile = window.matchMedia('(max-width: 900px)');
  // если страницу уже показали без движения (файл пришёл позже 4 секунд), ничего заново не прячем
  const hasGsap = !!(window.gsap && window.ScrollTrigger) && d.classList.contains('js');
  let lenis = null;
  const HOME = !!$('section#top');
  const PAGE = document.body.dataset.pageType || '';
  const SHOP = ['catalog', 'category', 'pair'].includes(PAGE); // каталог, раздел, страница пары
  let openTile = () => {};

  /* Прежние адреса разделов: закладки и ссылки из статей ведут в новые блоки */
  const ALIAS = {
    prices: 'price', bespoke: 'price', zayavka: 'meet', booking: 'meet', alteration: 'meet', faq: 'meet', 'meet-whatsapp': 'meet', 'meet-home': 'meet',
    models: 'catalog', method: 'fitting', process: 'fitting', production: 'fitting', workshop: 'visit', motion: 'stops', tasks: 'stops',
    materials: 'taste', service: 'master', repeat: 'wardrobe', guarantees: 'after', reviews: 'story', home: 'top', 'contact-info': 'contacts',
  };
  const spot = (href) => {
    const id = decodeURIComponent(href.slice(1));
    if (!id) return null;
    const tile = /^model-/.test(id) && $$('.cat__i')[['classic', 'boots', 'loafers', 'sneakers', 'soft'].indexOf(id.slice(6))];
    if (tile) { setTimeout(() => openTile(tile), RM ? 0 : 1100); return tile; }
    if (id === 'meet-whatsapp') {
      const r = $('#form input[value="whatsapp"]');
      if (r) r.checked = true;
    }
    if (id === 'meet-home') {
      const r = $('#form input[name="place"][value="home"]');
      if (r) r.checked = true;
    }
    return document.getElementById(id) || document.getElementById(ALIAS[id] || '');
  };
  // отступ сверху: карточка модели встаёт по центру, на внутренних страницах остаётся место под шапкой
  const under = (el) => {
    if (el.matches('.cat__i')) return (window.innerHeight - el.offsetHeight) / 2;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const bar = $('#hdr').offsetHeight;
    if (PAGE === 'gift' || SHOP) return el.matches('section') ? (top < bar * 2 ? top : 0) : bar + 26;
    return HOME ? 0 : Math.min(top, bar + 26);
  };

  let refreshTimer;
  const refreshSoon = () => {
    if (!hasGsap) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 750);
  };

  /* Кнопки: заливка целиком на CSS (поднимается снизу, уходит вверх), без вспышки при нажатии */

  /* ---------- Раскрытия: в группе открыт один пункт ---------- */
  function initAccordions() {
    $$('[data-acc]').forEach((g) => {
      const items = $$('.acc__item', g);
      items.forEach((it) => {
        $('.acc__head', it).addEventListener('click', () => {
          const willOpen = !it.classList.contains('is-open');
          items.forEach((x) => {
            const on = x === it && willOpen;
            x.classList.toggle('is-open', on);
            $('.acc__head', x).setAttribute('aria-expanded', on);
          });
          refreshSoon();
        });
      });
    });
  }

  // Переносим сами пункты, сохраняя ссылки, обработчики и исходный порядок на телефоне.
  function layoutMenu(menu) {
    const list = $('.menu__list', menu);
    const items = $$('.menu__item', list);
    const columns = document.createElement('div');
    columns.className = 'menu__cols';
    const wide = window.matchMedia('(min-width: 1160px)');
    const three = [['Обувь', [0, 1, 3]], ['Сервис', [4, 2, 5, 9]], ['Ателье', [6, 7, 8]]];
    const two = [['Обувь и сервис', [0, 1, 3, 4, 5]], ['Ателье', [6, 2, 7, 8, 9]]];
    const byId = new Map(items.map((item) => [Number(item.dataset.img), item]));
    let current = null;
    const arrange = () => {
      const groups = mobile.matches ? null : wide.matches ? three : two;
      if (current === groups) return;
      current = groups;
      const focused = document.activeElement;
      if (groups) {
        columns.replaceChildren();
        for (const [title, ids] of groups) {
          const group = document.createElement('div');
          const heading = document.createElement('p');
          const links = document.createElement('ul');
          group.className = 'menu__group';
          heading.className = 'menu__heading';
          heading.setAttribute('data-mf', '');
          heading.textContent = title;
          links.setAttribute('aria-label', title);
          ids.forEach((id) => links.append(byId.get(id)));
          group.append(heading, links);
          columns.append(group);
        }
        list.replaceWith(columns);
      } else {
        list.append(...items);
        columns.replaceWith(list);
      }
      if (menu.contains(focused)) focused.focus({ preventScroll: true });
    };
    arrange();
    wide.addEventListener('change', arrange);
    mobile.addEventListener('change', arrange);
  }

  /* ---------- Шапка и «Связаться» ---------- */
  function initHeader() {
    const hdr = $('#hdr');
    const dd = $('#dd');
    const ddBtn = $('.hdr__contact', dd);
    const hero = $('section#top');
    const themed = $$('[data-theme]').filter((el) => !$('[data-theme]', el));

    // карточка «Связаться» начинается с размера самой кнопки и вырастает вниз
    const sizeDd = () => {
      dd.style.setProperty('--bw', `${ddBtn.offsetWidth}px`);
      dd.style.setProperty('--bh', `${ddBtn.offsetHeight}px`);
    };
    sizeDd();
    window.addEventListener('resize', sizeDd);
    if (document.fonts) document.fonts.ready.then(sizeDd);

    const closeDd = () => { dd.classList.remove('is-open'); ddBtn.setAttribute('aria-expanded', 'false'); };
    ddBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = dd.classList.toggle('is-open');
      ddBtn.setAttribute('aria-expanded', open);
    });
    document.addEventListener('click', (e) => { if (!dd.contains(e.target)) closeDd(); });
    $$('#dd-panel a').forEach((a) => a.addEventListener('click', closeDd));

    const menu = initMenu(closeDd);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { menu.close(); closeDd(); }
    });

    // цвет полос браузера: первый снимок, подвал, тёмные и светлые блоки
    const meta = $('meta[name="theme-color"]');
    let edge = '';
    const setEdge = (s) => {
      const c = s === hero ? '#14212c' : s.classList.contains('foot') ? '#0b0a0a' : s.dataset.theme === 'dark' ? '#171616' : '#ffffff';
      if (c === edge) return;
      edge = c;
      document.body.style.backgroundColor = c; // не переменной на html: иначе браузер пересчитывает стили всей страницы
      if (meta) meta.content = c;
    };

    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const heroH = hero ? hero.offsetHeight : 140;
      hdr.classList.toggle('is-solid', !hero || y > heroH * 0.72);
      const goingDown = y > lastY + 2;
      const goingUp = y < lastY - 2;
      const busy = d.classList.contains('menu-anim') || d.classList.contains('menu-open');
      if (busy) hdr.classList.remove('is-hidden');
      else if (goingDown && y > heroH && !dd.classList.contains('is-open')) hdr.classList.add('is-hidden');
      else if (goingUp || y <= heroH) hdr.classList.remove('is-hidden');
      lastY = y;
      if (!hero) d.classList.toggle('nav-hidden', hdr.classList.contains('is-hidden'));
      const probe = 40;
      const mid = window.innerHeight / 2;
      let seen = false;
      for (const s of themed) {
        const r = s.getBoundingClientRect();
        if (!seen && r.top <= probe && r.bottom > probe) {
          seen = true;
          const dark = s.dataset.theme === 'dark';
          hdr.classList.toggle('t-dark', dark);
          hdr.classList.toggle('t-light', !dark);
        }
        if (r.top <= mid && r.bottom > mid) { setEdge(s); break; }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    hdr.addEventListener('focusin', () => { hdr.classList.remove('is-hidden'); d.classList.remove('nav-hidden'); });
    onScroll();
  }

  /* ---------- Меню ----------
     Открытие: видимая часть страницы уезжает вниз с наклоном и открывает меню под собой,
     фото опускается на место, пункты выходят из-под маски по очереди.
     Закрытие: страница возвращается снизу; по пункту меню — уже с нужным разделом. */
  function initMenu(closeDd) {
    const menu = $('#menu');
    const burger = $('#burger');
    const inner = $('.menu__in', menu);
    const fig = $('.menu__fig', menu);
    layoutMenu(menu);
    const anim = hasGsap && !RM;
    const DEG = 4;
    let open = false;
    let busy = false;

    // Снимки нужны только на компьютере. Пока следующий грузится, оставляем предыдущий.
    const photos = $$('img', fig);
    const photoFor = [0, 1, 2, 3, 4, 5, 5, 3, 1, 0];
    let selected = photos[0];
    const reveal = () => {
      if (selected.complete && selected.naturalWidth) {
        photos.forEach((im) => im.classList.toggle('is-on', im === selected));
      }
    };
    const loadPhoto = (im) => {
      if (!im.dataset.src) return;
      im.addEventListener('load', reveal, { once: true });
      im.src = im.dataset.src;
      im.removeAttribute('data-src');
    };
    const preparePhotos = () => {
      if (!mobile.matches) photos.forEach(loadPhoto);
    };
    const show = (it) => {
      if (mobile.matches) return;
      selected = photos[photoFor[it.dataset.img]];
      reveal();
    };
    ['pointerenter', 'pointerdown', 'focus'].forEach((n) => burger.addEventListener(n, preparePhotos));
    window.addEventListener('load', () => setTimeout(() => { if (!mobile.matches) loadPhoto(photos[0]); }, 4000));
    mobile.addEventListener('change', () => { if (open) preparePhotos(); });
    $$('.menu__item', menu).forEach((it) => {
      it.addEventListener('pointerenter', () => show(it));
      it.addEventListener('focusin', () => show(it));
    });

    // видимые на экране блоки страницы двигаются вместе, как один лист
    let band = [];
    const collect = () => {
      const H = window.innerHeight;
      const pinned = hasGsap && ScrollTrigger.getAll().some((t) => t.pin && t.isActive);
      band = pinned ? [] : $$(HOME ? 'main > *' : 'main').concat($$('.foot')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < H;
      });
      const cx = window.innerWidth / 2;
      band.forEach((el) => {
        const r = el.getBoundingClientRect();
        el.style.transformOrigin = `${cx - r.left}px ${-r.top}px`;
        el.style.willChange = 'transform';
        // светлые блоки берут белый фон у страницы — на время движения даём его им самим
        const bg = getComputedStyle(el).backgroundColor;
        if (bg === 'transparent' || /rgba\(0, 0, 0, 0\)/.test(bg)) { el.style.backgroundColor = '#fff'; el.dataset.bgTmp = '1'; }
      });
    };
    const clearBand = () => {
      band.forEach((el) => {
        el.style.transform = ''; el.style.transformOrigin = ''; el.style.willChange = '';
        if (el.dataset.bgTmp) { el.style.backgroundColor = ''; delete el.dataset.bgTmp; }
      });
      band = [];
    };
    const geo = { p: 0 };
    const render = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const p = geo.p;
      const tan = Math.tan((DEG * p * Math.PI) / 180);
      const T = p * (H + (W / 2) * Math.tan((DEG * Math.PI) / 180) + 40);
      menu.style.clipPath = `polygon(0px 0px, ${W}px 0px, ${W}px ${T + (W / 2) * tan}px, 0px ${T - (W / 2) * tan}px)`;
      const tf = `translate3d(0, ${T}px, 0) rotate(${DEG * p}deg)`;
      band.forEach((el) => { el.style.transform = tf; });
      inner.style.transform = `translate3d(0, ${(p - 1) * H * 0.14}px, 0)`;
    };
    const lock = (v) => {
      if (lenis) v ? lenis.stop() : lenis.start();
      else document.body.style.overflow = v ? 'hidden' : '';
    };
    const label = (v) => {
      burger.setAttribute('aria-expanded', v);
      burger.setAttribute('aria-label', v ? 'Закрыть меню' : 'Меню');
    };
    const jump = (t) => {
      const y = t.getBoundingClientRect().top + window.scrollY;
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
      if (hasGsap) ScrollTrigger.update();
    };

    let opening = null;
    let queued = null;
    const openMenu = () => {
      if (open || busy) return;
      open = true;
      closeDd();
      $('#hdr').classList.remove('is-hidden');
      lock(true);
      label(true);
      inner.scrollTop = 0;
      selected = photos[0];
      preparePhotos();
      reveal();
      menu.classList.add('is-vis');
      d.classList.add('menu-open');
      if (!anim) return;
      busy = true;
      collect();
      d.classList.add('menu-anim');
      geo.p = 0;
      render();
      const words = $$('.menu__item > a > span', menu);
      const fades = $$('[data-mf]', menu);
      gsap.set(words, { yPercent: 115 });
      gsap.set(fades, { opacity: 0, y: 14 });
      opening = gsap.timeline({
        onComplete: () => {
          opening = null;
          clearBand();
          menu.style.clipPath = 'none';
          d.classList.remove('menu-anim');
          busy = false;
          if (queued) { const [to] = queued; queued = null; closeMenu(to); }
        },
      })
        .to(geo, { p: 1, duration: 1.15, ease: 'power3.inOut', onUpdate: render }, 0)
        .fromTo(fig, { yPercent: 8 }, { yPercent: 0, duration: 1.5, ease: 'expo.out' }, 0.3)
        .to(words, { yPercent: 0, duration: 1.05, ease: 'expo.out', stagger: 0.045 }, 0.55)
        .to(fades, { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', stagger: 0.04 }, 0.85);
    };

    const closeMenu = (target) => {
      if (open && busy && opening) { queued = [target]; opening.timeScale(5); return; }
      if (!open || busy) return;
      open = false;
      label(false);
      const done = () => {
        menu.classList.remove('is-vis');
        menu.style.clipPath = '';
        inner.style.transform = '';
        d.classList.remove('menu-open', 'menu-anim');
        lock(false);
      };
      if (!anim) { done(); if (target) jump(target); return; }
      busy = true;
      if (target) jump(target);
      collect();
      d.classList.add('menu-anim');
      geo.p = 1;
      render();
      gsap.timeline({ onComplete: () => { clearBand(); done(); busy = false; } })
        .to(geo, { p: 0, duration: 1.05, ease: 'power3.inOut', onUpdate: render }, 0)
        .call(() => d.classList.remove('menu-open'), null, 0.6);
    };

    burger.addEventListener('click', () => (open ? closeMenu() : openMenu()));
    $$('a', menu).forEach((a) => a.addEventListener('click', (e) => {
      const href = a.getAttribute('href') || '';
      if (!href.startsWith('#')) return;
      e.preventDefault();
      e.stopPropagation();
      closeMenu(href.length > 1 ? spot(href) : null);
    }));
    // возврат кнопкой «Назад»: страница восстанавливается с закрытым меню
    window.addEventListener('pageshow', (e) => { if (e.persisted) closeMenu(); });
    return { open: openMenu, close: () => closeMenu() };
  }

  /* ---------- Каталог на главной: карточка ведёт на страницу раздела ---------- */
  function initCatalog() {
    if (!$('#cats')) return;
    const tiles = $$('.cat__i');
    openTile = (el) => open(el);
    const open = (el) => {
      tiles.forEach((x) => x.classList.toggle('is-open', x === el));
      $('#cats').classList.toggle('has-open', !!el);
    };
    tiles.forEach((el) => {
      // курсор сдвинулся на другую карточку: кнопка переходит к ней
      el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !el.classList.contains('is-open')) open(null); });
    });
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.cat__i')) open(null); });
  }

  /* ---------- Страницы каталога: разделы, второй ракурс под курсором, фотографии пары ---------- */
  function initShop() {
    if (!SHOP) return;
    // на телефоне строка разделов прокручена к текущему
    const nav = $('.ct-nav__in');
    const here = nav && $('[aria-current]', nav);
    const middle = () => { nav.scrollLeft = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2; };
    if (here) { middle(); document.fonts?.ready.then(middle); }

    // рекомендуемые модели ходят по кругу: пары, ушедшие далеко за один край, переставляются к другому
    $$('[data-strip]').forEach((box) => {
      const row = $('.cg', box);
      const cards = [...row.children];
      if (cards.length < 4) return;
      // в небольшом разделе круг повторяется, чтобы пар хватало на обе стороны
      while (row.children.length < 24) {
        cards.forEach((c) => {
          const twin = c.cloneNode(true);
          twin.setAttribute('aria-hidden', 'true');
          $('a', twin).tabIndex = -1;
          row.append(twin);
        });
      }
      const n = () => Number(getComputedStyle(box).getPropertyValue('--n'));
      const x = (c) => c.getBoundingClientRect().left - row.getBoundingClientRect().left;
      const step = () => x(row.children[1]) - x(row.children[0]);
      // отступ слева, при котором целые пары стоят ровно посередине
      const pad = () => (row.clientWidth - n() * step() + step() - cards[0].getBoundingClientRect().width) / 2;
      const spare = () => Math.floor((row.children.length - n()) / 2);
      const place = (c) => { row.scrollLeft += x(c) - pad(); };
      const lead = () => row.children[Math.min(row.children.length - 1, Math.max(0, Math.round((pad() - x(row.children[0])) / step())))];
      // по обе стороны от пары становится поровну, сама она с места не сдвигается
      const centre = (c) => {
        const was = x(c);
        const all = [...row.children];
        const extra = all.indexOf(c) - spare();
        if (extra > 0) row.append(...all.slice(0, extra));
        if (extra < 0) row.prepend(...all.slice(extra));
        row.scrollLeft += x(c) - was;
      };
      // соседние снимки загружены заранее: листается без пустых мест
      const load = () => [...row.children].forEach((c) => { if (Math.abs(x(c)) < row.clientWidth * 2.5) $('img', c).loading = 'eager'; });

      // если пар с одной из сторон осталось мало, круг переставляется, на экране ничего не сдвигается
      const even = (margin) => {
        const c = lead();
        const at = [...row.children].indexOf(c);
        if (Math.min(at, row.children.length - n() - at) < margin) centre(c);
      };

      let now = cards[0];
      let far = 0; // сколько точек ленте осталось проехать
      let speed = 0;
      let frame = 0;
      let touch = false;
      let timer;
      const rest = () => {
        if (touch || frame) return;
        now = lead();
        // с клавиатуры список проходится до конца и отпускает дальше по странице
        if (!$('a:focus-visible', row)) even(8);
        load();
      };
      const settle = () => { clearTimeout(timer); timer = setTimeout(rest, 120); };
      const stop = () => { cancelAnimationFrame(frame); frame = 0; far = 0; speed = 0; row.style.scrollSnapType = ''; };
      // стрелки: нажатия складываются, лента разгоняется и мягко садится на место
      const glide = (was, ticks) => (time) => {
        const dt = Math.min(0.05, Math.max(0, time - was) / 1000);
        const pull = (speed + 9 * far) * dt;
        const fade = Math.exp(-9 * dt);
        const left = (far + pull) * fade;
        speed = (speed - 9 * pull) * fade;
        const from = row.scrollLeft;
        // последние точки не доползает, а доезжает: не меньше одной за кадр
        row.scrollLeft = from + (Math.abs(far - left) < 1 ? Math.sign(far) : far - left);
        far -= row.scrollLeft - from;
        if (Math.abs(far) < 1.5 && Math.abs(speed) < 90) { place(lead()); stop(); rest(); return; }
        even(n() + 2);
        if (ticks % 8 === 0) load();
        frame = requestAnimationFrame(glide(time, ticks + 1));
      };
      $$('.cgs__go', box).forEach((b) => b.addEventListener('click', () => {
        row.style.scrollSnapType = 'none';
        if (!frame) far = x(lead()) - pad();
        far += Number(b.dataset.go) * n() * step();
        if (RM) { even(n() + 2); row.scrollLeft += far; stop(); rest(); return; }
        if (!frame) frame = requestAnimationFrame(glide(performance.now(), 0));
      }));
      row.addEventListener('scroll', settle, { passive: true });
      row.addEventListener('touchstart', () => { touch = true; stop(); }, { passive: true });
      ['touchend', 'touchcancel'].forEach((e) => row.addEventListener(e, () => { touch = false; settle(); }, { passive: true }));
      row.addEventListener('wheel', (e) => { if (frame && Math.abs(e.deltaX) > Math.abs(e.deltaY)) stop(); }, { passive: true });
      window.addEventListener('resize', () => { stop(); place(now); });

      box.classList.add('is-ring');
      centre(now);
      place(now);
      // плавно выезжают только пары, которые видны сразу
      [...row.children].forEach((c, i) => { if (i < spare() - 1 || i > spare() + n()) c.removeAttribute('data-r'); });
      const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' });
      near.observe(box);
    });

    // карточки идут на всю ширину экрана: там, где снимка в 640 точек мало, берём его же крупнее
    const wide = Math.max(0, ...$$('.cg').map((g) => g.firstElementChild?.offsetWidth || 0));
    const crisp = (im, src) => {
      if (wide * devicePixelRatio > 700) { im.sizes = wide + 'px'; im.srcset = `${src} 640w, ${src.replace(/\/s([^/]+)$/, '/$1')} 1200w`; }
      return im;
    };
    $$('.cg__p img').forEach((im) => crisp(im, im.getAttribute('src')));

    $$('[data-second]').forEach((fig) => {
      fig.closest('a').addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || fig.children.length > 1) return;
        const im = new Image(640, 480);
        im.alt = '';
        crisp(im, fig.dataset.second).src = fig.dataset.second;
        fig.append(im);
        im.decode().then(() => fig.classList.add('is-two')).catch(() => {});
      });
    });

    $$('[data-gallery]').forEach((g) => {
      const track = $('.pg__track', g);
      const num = $('.pg__n', g);
      const thumbs = $$('.pg__thumbs button', g);
      const row = $('.pg__thumbs', g);
      const n = track.children.length;
      let turn = () => {}; // просмотр на весь экран листает и галерею под собой
      initZoom(track, (k) => turn(k));
      if (n < 2) return;
      const load = (i) => { $('img', track.children[(i + n) % n]).loading = 'eager'; };
      let cur = 0;
      const mark = (i) => {
        if (i === cur) return;
        cur = i;
        num.textContent = `${i + 1} / ${n}`;
        thumbs.forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
        const b = thumbs[i];
        row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: RM ? 'auto' : 'smooth' });
        load(i + 1); // соседний снимок загружен заранее: листается без пустого кадра
      };
      const go = (i) => {
        const k = (i + n) % n;
        load(k);
        track.scrollTo({ left: track.clientWidth * k, behavior: RM || Math.abs(k - cur) > 1 ? 'auto' : 'smooth' });
        mark(k);
      };
      let timer;
      track.addEventListener('scroll', () => {
        clearTimeout(timer);
        timer = setTimeout(() => mark(Math.round(track.scrollLeft / track.clientWidth)), 90);
      }, { passive: true });
      thumbs.forEach((b, i) => b.addEventListener('click', () => go(i)));
      $$('[data-go]', g).forEach((b) => b.addEventListener('click', () => go(cur + Number(b.dataset.go))));
      turn = (k) => { load(k); track.scrollTo({ left: track.clientWidth * k, behavior: 'auto' }); mark(k); };
      track.addEventListener('keydown', (e) => {
        track.classList.remove('by-ptr');
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        go(cur + (e.key === 'ArrowRight' ? 1 : -1));
      });
      window.addEventListener('resize', () => { track.scrollLeft = track.clientWidth * cur; });
      window.addEventListener('load', () => load(1));
    });
  }

  /* Увеличение фотографии: мышь водит снимок под курсором, нажатие пальцем открывает его на весь экран. */
  function initZoom(track, turn) {
    const view = initViewer(track, turn);
    let img = null; // увеличенный снимок
    let mouse = false;
    const clamp = (v) => Math.min(1, Math.max(0, v));
    const move = (x, y) => {
      const box = img.parentElement.getBoundingClientRect();
      // края снимка достаются раньше края рамки
      const px = clamp(((x - box.left) / box.width - .1) / .8);
      const py = clamp(((y - box.top) / box.height - .1) / .8);
      img.style.transform = `translate(${-px * 120}%, ${-py * 120}%) scale(2.2)`;
    };
    const stop = () => {
      if (!img) return;
      img.style.transform = '';
      img = null;
      track.classList.remove('is-zoom');
    };
    const start = (fig, x, y) => {
      stop();
      img = $('img', fig);
      track.classList.add('is-zoom');
      move(x, y);
      sharpen(img, img);
    };
    track.addEventListener('pointerdown', (e) => { mouse = e.pointerType === 'mouse'; }, true);
    track.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const fig = e.target.closest('figure');
      if (!fig) return;
      if (img && img.parentElement === fig) move(e.clientX, e.clientY);
      else start(fig, e.clientX, e.clientY);
    });
    track.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') stop(); });
    track.addEventListener('click', (e) => {
      const fig = e.target.closest('figure');
      if (fig && !mouse && view) view([...track.children].indexOf(fig), e.clientX, e.clientY);
    });
  }

  /* Чёткий снимок загружается один раз и только тому, кто рассматривает пару. */
  function sharpen(own, shown) {
    const sharp = own.dataset.zoom;
    if (!sharp) return;
    const was = shown.src;
    const big = new Image();
    big.src = sharp;
    big.decode().then(() => { own.src = sharp; delete own.dataset.zoom; if (shown.src === was) shown.src = sharp; }).catch(() => {});
  }

  /* Снимок на весь экран: один палец двигает, два приближают, короткое нажатие увеличивает и возвращает целиком. */
  function initViewer(track, turn) {
    const box = document.createElement('dialog');
    if (!box.showModal) return null;
    const figs = [...track.children];
    const n = figs.length;
    const go = (step, name) => `<button class="pg__go${step < 0 ? ' pg__go--back' : ''}" type="button" data-step="${step}" aria-label="${name} фото"><svg viewBox="0 0 16 10"><use href="#arr"/></svg></button>`;
    box.className = 'zm';
    box.tabIndex = -1;
    box.setAttribute('aria-label', 'Увеличенное фото');
    box.innerHTML = `<div class="zm__s"><img alt="" draggable="false"></div><button class="zm__x" type="button" aria-label="Закрыть"></button>${n > 1 ? `<div class="zm__b">${go(-1, 'Предыдущее')}<p class="pg__n" aria-live="polite"></p>${go(1, 'Следующее')}</div>` : ''}`;
    document.body.append(box);
    const stage = $('.zm__s', box);
    const img = $('img', box);
    const num = $('.pg__n', box);
    const fingers = new Map();
    const MAX = 5;
    let cur = 0;
    let w = 0, h = 0; // снимок целиком
    let s = 1, x = 0, y = 0; // масштаб и сдвиг от середины экрана
    let tap = null, pinched = false, vx = 0, vy = 0, at = 0, timer;

    const paint = (soft) => {
      img.classList.toggle('is-soft', !!soft && !RM);
      img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    };
    const keep = () => {
      const mx = Math.max(0, (w * s - stage.clientWidth) / 2);
      const my = Math.max(0, (h * s - stage.clientHeight) / 2);
      x = Math.min(mx, Math.max(-mx, x));
      y = Math.min(my, Math.max(-my, y));
    };
    const fit = () => {
      w = Math.min(stage.clientWidth, stage.clientHeight * 4 / 3);
      h = w * 3 / 4;
      img.style.width = `${w}px`;
      img.style.height = `${h}px`;
    };
    // масштаб меняется вокруг точки под пальцами
    const scale = (to, px, py) => {
      const k = to / s;
      x = px - (px - x) * k;
      y = py - (py - y) * k;
      s = to;
    };
    const point = (e) => [e.clientX - stage.clientWidth / 2, e.clientY - stage.clientHeight / 2];
    const show = (i) => {
      cur = (i + n) % n;
      const own = $('img', figs[cur]);
      own.loading = 'eager';
      img.src = own.src;
      img.alt = own.alt;
      if (num) num.textContent = `${cur + 1} / ${n}`;
      sharpen(own, img);
    };
    const step = (d) => {
      show(cur + d);
      turn(cur);
      s = 1; x = 0; y = 0;
      paint();
      if (!RM) img.animate([{ opacity: 0, transform: `translate(${d * 60}px, 0)` }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    };
    // место снимка в галерее: отсюда он вырастает и сюда возвращается
    const home = () => {
      const r = figs[cur].getBoundingClientRect();
      s = r.width / w;
      x = r.left + r.width / 2 - stage.clientWidth / 2;
      y = r.top + r.height / 2 - stage.clientHeight / 2;
    };
    const shut = () => {
      if (!box.open || !box.classList.contains('is-in')) return;
      box.classList.remove('is-in');
      fingers.clear();
      home();
      paint(true);
      timer = setTimeout(() => {
        box.close();
        if (lenis) lenis.start(); else document.body.style.overflow = '';
      }, RM ? 0 : 380);
    };
    // кнопка «Назад» на телефоне закрывает снимок, а не страницу
    const leave = () => { if (history.state && history.state.photo) history.back(); else shut(); };
    window.addEventListener('popstate', shut);
    box.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
    $('.zm__x', box).addEventListener('click', leave);
    $$('[data-step]', box).forEach((b) => b.addEventListener('click', () => step(Number(b.dataset.step))));
    window.addEventListener('resize', () => { if (box.open) { fit(); keep(); paint(); } });

    stage.addEventListener('pointerdown', (e) => {
      if (!box.classList.contains('is-in')) return;
      stage.setPointerCapture(e.pointerId);
      const m = new DOMMatrix(getComputedStyle(img).transform); // снимок остановлен там, где его поймали
      s = m.a; x = m.e; y = m.f;
      paint();
      fingers.set(e.pointerId, point(e));
      if (fingers.size === 1) { tap = [e.clientX, e.clientY, e.timeStamp]; pinched = false; vx = 0; vy = 0; at = e.timeStamp; } else pinched = true;
    });
    stage.addEventListener('pointermove', (e) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const now = point(e);
      if (fingers.size === 1) {
        const dt = Math.max(1, e.timeStamp - at);
        vx = vx * .6 + ((now[0] - was[0]) / dt) * .4;
        vy = vy * .6 + ((now[1] - was[1]) / dt) * .4;
        at = e.timeStamp;
        x += now[0] - was[0];
        if (s > 1.02) y += now[1] - was[1];
      } else {
        const [other] = [...fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
        const far = (a, b) => Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1]));
        const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const [ax, ay] = mid(was, other);
        const [bx, by] = mid(now, other);
        scale(Math.min(MAX * 1.15, Math.max(.7, s * far(now, other) / far(was, other))), ax, ay);
        x += bx - ax;
        y += by - ay;
      }
      fingers.set(e.pointerId, now);
      paint();
    });
    const up = (e) => {
      if (!fingers.delete(e.pointerId) || fingers.size) return;
      const still = tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 9 && e.timeStamp - tap[2] < 350;
      if (e.type === 'pointerup' && !pinched && still) {
        const p = point(e);
        if (s > 1.02) { s = 1; x = 0; y = 0; } else scale(2.2, p[0], p[1]);
      } else if (!pinched && s <= 1.02 && n > 1 && e.type === 'pointerup' && Math.abs(x) > 46) {
        step(x < 0 ? 1 : -1);
        return;
      } else if (s > MAX) scale(MAX, 0, 0);
      else if (s < 1) s = 1;
      else if (!pinched && e.timeStamp - at < 60) { x += vx * 170; y += vy * 170; }
      keep();
      paint(true);
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    // страница под снимком не двигается, браузер не приближает её целиком
    box.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    box.addEventListener('gesturestart', (e) => e.preventDefault());

    return (i, px, py) => {
      if (box.open) return;
      clearTimeout(timer);
      track.classList.add('by-ptr');
      box.showModal();
      box.focus({ preventScroll: true }); // иначе браузер сам выбирает крестик и обводит его рамкой
      if (lenis) lenis.stop(); else document.body.style.overflow = 'hidden';
      history.pushState({ ...history.state, photo: 1 }, '');
      show(i);
      fit();
      home();
      paint();
      img.getBoundingClientRect();
      box.classList.add('is-in');
      const p = point({ clientX: px, clientY: py });
      const k = s; // нажатая точка остаётся под пальцем, снимок вырастает вокруг неё
      scale(2 * k, p[0], p[1]);
      keep();
      paint(true);
    };
  }

  /* ---------- Якоря: плавный переход ---------- */
  function initAnchors() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (id === '#') { e.preventDefault(); return; }
      const target = spot(id);
      if (!target) return;
      e.preventDefault();
      if (!HOME) history.replaceState(history.state, '', id === '#top' ? location.pathname + location.search : id);
      if (lenis) lenis.scrollTo(target.getBoundingClientRect().top + window.scrollY - under(target), { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
      else window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - under(target), behavior: RM ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Видео: без звука, по кругу, только когда видны ---------- */
  function initVideos() {
    const vids = $$('video[data-loop]');
    vids.forEach((v) => { v.muted = true; v.playsInline = true; });
    if (!('IntersectionObserver' in window)) { vids.forEach((v) => v.play().catch(() => {})); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const v = en.target;
        if (en.isIntersecting && !document.hidden) v.play().catch(() => {});
        else v.pause();
      });
    }, { rootMargin: '25% 0px' });
    vids.forEach((v) => io.observe(v));
  }

  /* ---------- Видео в подвале: своё для широкого и для высокого экрана, грузится только на подходе ---------- */
  function initFootVideo() {
    const foot = $('.foot');
    const v = $('.foot__bg video');
    if (!v) return;
    const tall = window.matchMedia('(max-aspect-ratio: 1/1)');
    let near = false;
    let seen = false;
    v.muted = true;
    const play = () => { if (seen && !RM && !document.hidden) v.play().catch(() => {}); };
    const set = () => {
      const name = tall.matches ? '/media/home/foot-m' : '/media/home/foot';
      v.poster = name + '.webp';
      if (RM) return;
      v.src = name + '.mp4';
      play();
    };
    tall.addEventListener('change', () => { if (near) set(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) v.pause(); else play(); });
    if (!('IntersectionObserver' in window)) { near = seen = true; set(); return; }
    const load = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      near = true;
      load.disconnect();
      set();
    }, { rootMargin: '150% 0px' });
    const show = new IntersectionObserver((es) => {
      seen = es[es.length - 1].isIntersecting;
      if (seen) play(); else v.pause();
    }, { rootMargin: '5% 0px' });
    load.observe(foot);
    show.observe(foot);
  }

  /* ---------- Просмотр видео: «Смотреть походку», «Смотреть примерку», «Видеоотзыв» ---------- */
  function initVideoBox() {
    const box = $('#vid');
    if (!box) return;
    const v = $('video', box);
    const bar = $('.vid__bar i', box);
    const close = $('.vid__x', box);
    let from = null;
    const hide = () => {
      if (!box.classList.contains('is-open')) return;
      box.classList.remove('is-open');
      box.inert = true;
      v.pause();
      if (lenis) lenis.start(); else document.body.style.overflow = '';
      if (from) from.focus({ preventScroll: true });
    };
    $$('[data-video]').forEach((b) => b.addEventListener('click', () => {
      from = b;
      const at = parseFloat(b.dataset.at) || 0;
      if (v.getAttribute('src') !== b.dataset.video) v.src = b.dataset.video;
      if (b.dataset.poster) v.poster = b.dataset.poster; else v.removeAttribute('poster');
      const seek = () => { v.currentTime = at; };
      if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
      box.inert = false;
      box.classList.add('is-open');
      box.classList.remove('is-paused');
      if (lenis) lenis.stop(); else document.body.style.overflow = 'hidden';
      v.play().catch(() => box.classList.add('is-paused'));
      close.focus({ preventScroll: true });
    }));
    v.addEventListener('timeupdate', () => { bar.style.transform = `scaleX(${v.duration ? v.currentTime / v.duration : 0})`; });
    v.addEventListener('ended', hide);
    $('.vid__box', box).addEventListener('click', (e) => {
      e.stopPropagation();
      if (v.paused) { v.play().catch(() => {}); box.classList.remove('is-paused'); } else { v.pause(); box.classList.add('is-paused'); }
    });
    close.addEventListener('click', hide);
    box.addEventListener('click', hide);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  }

  /* ---------- «Отправить руководителю», «Переслать помощнику» ---------- */
  function initShare() {
    $$('[data-share]').forEach((b) => b.addEventListener('click', async () => {
      const data = { title: document.title, url: location.href };
      if (navigator.share) {
        try { await navigator.share(data); } catch (_) { /* отменено */ }
      } else {
        location.href = `mailto:?subject=${encodeURIComponent(document.title)}&body=${encodeURIComponent(location.href)}`;
      }
    }));
  }

  // Телефоны до iOS 16 не знают crypto.randomUUID и AbortSignal.timeout: без замены заявка с них не уходила
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,
    (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const giveUpAfter = (ms) => {
    if (AbortSignal.timeout) return AbortSignal.timeout(ms);
    const stop = new AbortController();
    setTimeout(() => stop.abort(), ms);
    return stop.signal;
  };

  /* ---------- Телефон и заявка: общее для форм ---------- */
  function maskPhone(tel, changed) {
    tel.addEventListener('input', () => {
      let v = tel.value.replace(/\D/g, '');
      if (!v) { tel.value = ''; return; }
      if (v[0] === '8') v = `7${v.slice(1)}`;
      if (v[0] !== '7') v = `7${v}`;
      v = v.slice(0, 11);
      let out = '+7';
      if (v.length > 1) out += ` ${v.slice(1, 4)}`;
      if (v.length > 4) out += ` ${v.slice(4, 7)}`;
      if (v.length > 7) out += `-${v.slice(7, 9)}`;
      if (v.length > 9) out += `-${v.slice(9, 11)}`;
      tel.value = out;
      changed();
    });
  }
  // цель «заявка» в счётчике визитов, если посетитель не отключил статистику
  function leadGoal() {
    const send = () => {
      if (d.dataset.analyticsState !== 'on' || navigator.globalPrivacyControl === true) return;
      try {
        if (localStorage.getItem('wv_optout') === '1' || localStorage.getItem('breter_analytics_preference') === 'off') return;
        if (window.wv && window.wv.goal) window.wv.goal('lead');
      } catch (_) { /* статистика не мешает заявке */ }
    };
    const ready = () => {
      if (window.wv && window.wv.goal) send();
      else { const s = $('script[data-breter-webvisor]'); if (s) s.addEventListener('load', send, { once: true }); }
    };
    if (d.dataset.analyticsState) ready();
    else document.addEventListener('breter:analytics-state', ready, { once: true });
  }

  /* ---------- Форма ---------- */
  function initForm() {
    const form = $('#form');
    if (!form) return;
    const el = form.elements;
    const tel = el.phone;
    const fName = $('#f-name');
    const fPhone = $('#f-phone');
    const consent = $('#consent');
    const err = $('#form-err');
    const ok = $('#form-ok');
    const btn = $('button[type="submit"]', form);
    const label = btn.lastChild;
    const text = label.textContent;
    const CONTACT = { call: 'Звонок', whatsapp: 'WhatsApp', telegram: 'Telegram', max: 'MAX' };
    const CODE = { call: 'phone', whatsapp: 'whatsapp', telegram: 'telegram', max: 'max' };
    const gift = form.dataset.kind === 'gift';
    const pair = form.dataset.pair || null; // заявка со страницы пары
    let id = '';
    let busy = false;

    const say = (msg) => { err.textContent = msg; err.hidden = !msg; refreshSoon(); };
    maskPhone(tel, () => fPhone.classList.remove('is-error'));
    el.name.addEventListener('input', () => fName.classList.remove('is-error'));
    el.consent.addEventListener('change', () => consent.classList.remove('is-error'));

    // заявка принята: цель в Метрике и в счётчике визитов, если посетитель не отключил статистику
    const track = (channel) => {
      const site = window.breter;
      if (site && gift) site.goal('b2_gift_request_success', { page_path: '/gift/', placement: 'page', contact: CODE[channel] });
      else if (site) site.goal('b2_meeting_request_success', { page_path: location.pathname, placement: 'booking', contact: CODE[channel], ...(pair ? { model_id: pair } : {}) });
      leadGoal();
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const name = el.name.value.trim();
      const okName = name.length > 0 && name.length <= 100;
      const okPhone = tel.value.replace(/\D/g, '').length === 11;
      const okConsent = el.consent.checked;
      fName.classList.toggle('is-error', !okName);
      fPhone.classList.toggle('is-error', !okPhone);
      consent.classList.toggle('is-error', !okConsent);
      el.name.setAttribute('aria-invalid', !okName);
      tel.setAttribute('aria-invalid', !okPhone);
      if (!okName || !okPhone || !okConsent) {
        say(!okName ? 'Напишите, пожалуйста, имя' : !okPhone ? 'Проверьте номер телефона' : 'Подтвердите согласие, чтобы отправить заявку');
        (!okName ? el.name : !okPhone ? tel : el.consent).focus();
        return;
      }
      busy = true;
      say('');
      btn.disabled = true;
      label.textContent = 'Отправляем…';
      if (!id) id = newId(); // повторная отправка той же заявки не создаёт вторую
      const channel = el.channel.value;
      try {
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId: id, name, phone: tel.value, contact: CONTACT[channel], format: 'later', // место встречи обсудят, когда свяжутся
            pair, consent: true, ...(gift ? { gift: true } : {}), campaign: window.breter ? window.breter.campaign() : {},
          }),
          signal: giveUpAfter(30000),
        });
        if (!res.ok || (await res.json()).ok !== true) throw new Error('request failed');
        form.hidden = true;
        ok.hidden = false;
        ok.focus({ preventScroll: true });
        // кнопка была внизу длинной формы: ответ не должен остаться выше экрана
        const box = ok.getBoundingClientRect();
        if (box.top < 90 || box.bottom > window.innerHeight) {
          const y = box.top + window.scrollY - window.innerHeight * 0.3;
          if (lenis) { lenis.resize(); lenis.scrollTo(y, { force: true }); } else window.scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' });
        }
        refreshSoon();
        track(channel);
      } catch (_) {
        say('Отправку пока не удалось подтвердить. Повторите попытку или позвоните в сервис.');
      } finally {
        busy = false;
        btn.disabled = false;
        label.textContent = text;
      }
    });
  }

  /* Стекло кнопки и карточки для Safari и Firefox: фон фильтром там не гнётся, а у карточки Safari теряет и размытие.
     Кусок страницы под стеклом рисуем сами и преломляем шейдером по той же формуле, что и в Chrome.
     Если не вышло, остаётся обычная дымка из CSS */
  function liquidGlass(wake) {
    if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return null;
    /* что есть на странице: фоны, рамки, снимки, видео и строки. Обходим понемногу, пока браузер свободен */
    let items = [];
    let job = null;
    const seen = (c) => !/transparent|, 0\)|\/ 0\)/.test(c);
    function* walk(el, clips, fades) {
      if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|svg|IFRAME|DIALOG)$/.test(el.tagName) || el.hidden) return;
      yield;
      const cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      const media = el.tagName === 'IMG' || el.tagName === 'VIDEO';
      if (media || cs.opacity !== '1' || el.matches('[data-r], [data-intro], [data-sign]')) fades = fades.concat(cs);
      const add = (o) => {
        const r = el.getBoundingClientRect();
        items.push(Object.assign(o, { el, cs, clips, fades, top: r.top + window.scrollY, end: r.bottom + window.scrollY }));
      };
      const line = ['Top', 'Right', 'Bottom', 'Left'].map((k) => (cs[`border${k}Style`] === 'none' ? 0 : parseFloat(cs[`border${k}Width`])));
      if (seen(cs.backgroundColor) || (line.some(Boolean) && seen(cs.borderBottomColor))) add({ box: line });
      if (media) { add({ media: el.tagName }); return; }
      if (/hidden|clip/.test(cs.overflowX) || el.dataset.img !== undefined) clips = clips.concat([[el, el.dataset.img !== undefined && cs]]);
      for (const n of el.childNodes) {
        if (n.nodeType === 3 && n.data.trim()) add({ text: n });
        else if (n.nodeType === 1) yield* walk(n, clips, fades);
      }
    }
    const pump = () => {
      const t = performance.now();
      while (performance.now() - t < 4) if (job.next().done) { job = null; swept = 0; wake(); return; }
      setTimeout(pump, 24);
    };
    const survey = () => {
      const idle = !job;
      items = [];
      job = (function* all() { for (const el of $$('main, .foot')) yield* walk(el, [], []); })();
      if (idle) pump();
    };
    const begin = () => {
      if (document.readyState === 'complete') setTimeout(survey, 500);
      else window.addEventListener('load', () => setTimeout(survey, 900));
      let wide = window.innerWidth;
      window.addEventListener('resize', () => { if (window.innerWidth !== wide) { wide = window.innerWidth; if (items.length) survey(); } });
      // раскрытые ответы и карточки сдвигают страницу: места пересчитываем
      document.addEventListener('click', () => setTimeout(() => items.forEach((o) => { const r = o.el.getBoundingClientRect(); o.top = r.top + window.scrollY; o.end = r.bottom + window.scrollY; swept = 0; }), 900));
    };

    const lines = (o, r) => {
      const range = document.createRange();
      const up = o.cs.textTransform === 'uppercase';
      o.lines = [];
      for (const m of o.text.data.matchAll(/\S+/g)) {
        range.setStart(o.text, m.index);
        range.setEnd(o.text, m.index + m[0].length);
        const w = range.getBoundingClientRect();
        if (!w.width) continue;
        const last = o.lines[o.lines.length - 1];
        const word = up ? m[0].toUpperCase() : m[0];
        if (last && Math.abs(last.y - (w.top - r.top)) < 3) { last.t += ` ${word}`; last.w = w.right - r.left - last.x; } else o.lines.push({ t: word, x: w.left - r.left, y: w.top - r.top, w: w.width });
      }
      o.font = `${o.cs.fontStyle} ${o.cs.fontWeight} ${o.cs.fontSize} ${o.cs.fontFamily}`;
      const ink = o.cs.webkitTextFillColor || o.cs.color;
      o.ink = seen(ink) ? ink : '#caab80';
    };
    // уменьшенная копия снимка. Файл уже в памяти браузера, распаковка идёт в стороне от прокрутки, по одному снимку
    let queue = Promise.resolve();
    const copy = (o, src) => {
      if (o.src === src || !src || !window.createImageBitmap) return;
      o.src = src;
      queue = queue.then(() => fetch(src)).then((r) => r.blob())
        .then((b) => createImageBitmap(b, { resizeWidth: Math.max(40, Math.round(o.el.offsetWidth * 0.6)) }))
        .then((b) => { if (o.src === src) { o.pic = b; o.w = b.width; o.h = b.height; wake(); } })
        .catch(() => {});
    };
    const ready = (o) => {
      const el = o.el;
      if (o.media === 'IMG') { if (el.complete && el.naturalWidth) copy(o, el.currentSrc); return o.pic; }
      if (el.readyState >= 2 && (!el.paused || el.currentTime > 0)) { o.w = el.videoWidth; o.h = el.videoHeight; return el; }
      copy(o, el.poster);
      return o.pic;
    };

    let film = false;
    let swept = 0;
    let at = 0;
    const scene = (page, ctx, X, Y, W, H) => {
      const from = window.scrollY + Y - window.innerHeight * 1.3;
      const to = window.scrollY + Y + H + window.innerHeight * 1.3;
      // широкий обход раз в несколько кадров, между ними меряем только то, что рядом с кнопкой
      const all = performance.now() - swept > 300 || Math.abs(window.scrollY - at) > window.innerHeight * 0.3;
      if (all) { swept = performance.now(); at = window.scrollY; }
      const by = window.innerHeight * 0.6;
      film = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, page.width, page.height);
      ctx.setTransform(page.width / W, 0, 0, page.height / H, 0, 0);
      ctx.textBaseline = 'alphabetic';
      for (const o of items) {
        if (all) o.near = o.end >= from && o.top <= to;
        if (!o.near) continue;
        const pic = o.media && ready(o);
        const r = o.el.getBoundingClientRect();
        if (all) o.near = r.bottom > Y - by && r.top < Y + H + by;
        if (r.bottom <= Y || r.top >= Y + H || r.right <= X || r.left >= X + W || !r.width) continue;
        let a = 1;
        for (const f of o.fades) a *= +f.opacity;
        if (a < 0.02) continue;
        let x0 = X; let y0 = Y; let x1 = X + W; let y1 = Y + H;
        for (const [c, cut] of o.clips) {
          const b = c.getBoundingClientRect();
          const i = cut && /^inset\(([^)]+)\)/.exec(cut.clipPath);
          const p = i ? i[1].split(/\s+/).map((v) => parseFloat(v) / 100) : [0];
          const [t, e = t, m = t, l = e] = p;
          x0 = Math.max(x0, b.left + b.width * l); x1 = Math.min(x1, b.right - b.width * e);
          y0 = Math.max(y0, b.top + b.height * t); y1 = Math.min(y1, b.bottom - b.height * m);
        }
        if (o.media) { x0 = Math.max(x0, r.left); x1 = Math.min(x1, r.right); y0 = Math.max(y0, r.top); y1 = Math.min(y1, r.bottom); }
        if (x1 <= x0 || y1 <= y0) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0 - X, y0 - Y, x1 - x0, y1 - y0);
        ctx.clip();
        ctx.translate(r.left - X, r.top - Y);
        ctx.globalAlpha = a;
        if (o.box) {
          if (seen(o.cs.backgroundColor)) { ctx.fillStyle = o.cs.backgroundColor; ctx.fillRect(0, 0, r.width, r.height); }
          const [t, e, m, l] = o.box;
          ctx.fillStyle = o.cs.borderBottomColor;
          if (t) ctx.fillRect(0, 0, r.width, t);
          if (m) ctx.fillRect(0, r.height - m, r.width, m);
          if (l) ctx.fillRect(0, 0, l, r.height);
          if (e) ctx.fillRect(r.width - e, 0, e, r.height);
        } else if (o.text) {
          if (!o.lines) lines(o, r);
          ctx.font = o.font;
          ctx.fillStyle = o.ink;
          for (const s of o.lines) {
            if (r.top + s.y > Y + H || r.top + s.y + 120 < Y) continue;
            const g = ctx.measureText(s.t);
            ctx.save();
            ctx.translate(s.x, s.y + (g.fontBoundingBoxAscent || 0));
            if (g.width) ctx.scale(s.w / g.width, 1);
            ctx.fillText(s.t, 0, 0);
            ctx.restore();
          }
        } else if (pic) {
          if (pic === o.el && o.media === 'VIDEO') film = !o.el.paused;
          const fit = o.cs.objectFit;
          let dw = r.width; let dh = r.height;
          if (fit === 'cover' || fit === 'contain') { const k = Math[fit === 'cover' ? 'max' : 'min'](r.width / o.w, r.height / o.h); dw = o.w * k; dh = o.h * k; }
          const [px, py] = o.cs.objectPosition.split(' ').map((v) => (/%/.test(v) ? parseFloat(v) / 100 : 0.5));
          try { ctx.drawImage(pic, (r.width - dw) * px, (r.height - dh) * py, dw, dh); } catch (e) { o.pic = null; }
        }
        ctx.restore();
      }
    };

    /* одно стекло: bezel — ширина кромки, power — сила линзы, blur — дымка, haze — плотность светлой и тёмной подложки,
       cell — во сколько раз мельче рисуем страницу, tall — запас высоты, чтобы карточка росла без вспышек */
    let begun = false;
    return (el, { bezel, power, blur, taps, haze, cell, pad, sharp, tall }, lost) => {
      const view = document.createElement('canvas');
      const gl = view.getContext('webgl', { alpha: false, antialias: false });
      const page = document.createElement('canvas');
      const ctx = page.getContext('2d', { alpha: false });
      if (!gl || !ctx) return null;
      const f = (n) => n.toFixed(3);
      const vs = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
      const fs = `precision highp float;
        uniform sampler2D t; uniform vec2 s, b; uniform float power, tone;
        vec3 at(vec2 p){ return texture2D(t,(p+s*.5+${f(pad)})/(s+2.*${f(pad)})).rgb; }
        void main(){
          vec2 p=vec2(gl_FragCoord.x/b.x,1.-gl_FragCoord.y/b.y)*s-s*.5;
          vec2 a=abs(p)-(s*.5-${f(bezel + 3)}), n=vec2(0.); float d;
          if(a.x>0.&&a.y>0.){ float l=length(a); n=a/l; d=${f(bezel + 3)}-l; } else if(a.x>a.y){ n.x=1.; d=${f(bezel + 3)}-a.x; } else { n.y=1.; d=${f(bezel + 3)}-a.y; }
          float k=clamp(1.-d/${f(bezel)},0.,1.), m=1.-sqrt(max(0.,1.-k*k));
          vec2 o=clamp(sign(p)*n*m*.86+p/s*.26,-1.,1.)*-.5*power;
          vec3 c=vec3(0.); float sum=0.;
          for(int i=0;i<${taps};i++){
            float f=float(i)+.5, r=sqrt(f/${f(taps)}), w=exp(-2.*r*r);
            vec2 g=vec2(cos(f*2.39996),sin(f*2.39996))*r*${f(blur)};
            c+=w*vec3(at(p+o+g).r,at(p+o*.93+g).g,at(p+o*.86+g).b); sum+=w;
          }
          c/=sum;
          c=mix(vec3(dot(c,vec3(.213,.715,.072))),c,1.7)*mix(1.06,.78,tone);
          gl_FragColor=vec4(mix(clamp(c,0.,1.),mix(vec3(1.),vec3(.09,.086,.086),tone),mix(${f(haze[0])},${f(haze[1])},tone)),1.);
        }`;
      const prog = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        gl.attachShader(prog, sh);
      });
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const spot = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(spot);
      gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
        .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      const u = {};
      ['s', 'b', 'power', 'tone'].forEach((n) => { u[n] = gl.getUniformLocation(prog, n); });
      if (!begun) { begun = true; begin(); }

      let on = true;
      let shown = false;
      let w = 0;
      let h = 0;
      let tone = -1;
      let last = 0;
      let moved = 0;
      view.className = 'cw__lens';
      view.addEventListener('webglcontextlost', () => { on = false; view.remove(); el.classList.remove('has-lens'); lost(); });
      return {
        // место под стеклом меняется и без прокрутки: карточка открылась или поднялась над клавиатурой
        stir(fresh) { moved = performance.now(); if (fresh) tone = -1; },
        draw(now, speed, dark) {
          if (!on) return false;
          const to = dark ? 1 : 0;
          if (speed > 0) moved = now;
          const live = now - moved < 2600 || (tone >= 0 && Math.abs(to - tone) > 0.01);
          if (!live && film && now - last < 32) return true; // под стеклом идёт видео: половины кадров достаточно
          tone = tone < 0 ? to : tone + (to - tone) * Math.min(1, Math.min(64, now - last) / 130);
          last = now;
          const r = el.getBoundingClientRect();
          const W = el.offsetWidth;
          const H = el.offsetHeight;
          if (W !== w || H > h) {
            w = W; h = Math.max(H, Math.round(W * tall));
            const q = Math.min(sharp, window.devicePixelRatio || 1);
            view.width = Math.round(w * q); view.height = Math.round(h * q);
            page.width = Math.ceil((w + pad * 2) / cell); page.height = Math.ceil((h + pad * 2) / cell); // мельче страницы: размытие ровнее, а рисовать легче
            gl.viewport(0, 0, view.width, view.height);
            gl.uniform2f(u.b, view.width, view.height);
          }
          gl.uniform2f(u.s, W, H);
          scene(page, ctx, r.left - pad, r.top - pad, W + pad * 2, H + pad * 2);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page);
          gl.uniform1f(u.power, power * (1 + speed * 0.85));
          gl.uniform1f(u.tone, tone);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          if (!shown && items.length) { shown = true; el.prepend(view); el.classList.add('has-lens'); }
          return live || film;
        },
      };
    };
  }

  /* ---------- «Написать или позвонить»: стеклянная карточка у нижнего края ----------
     Стекло преломляет страницу под собой: карта линзы рисуется под точный размер карточки.
     Где браузер так не умеет (Safari, Firefox), стекло рисует liquidGlass. */
  function initContact() {
    const link = (part) => { const a = $(`#dd-panel a[href*="${part}"]`); return a ? a.getAttribute('href') : ''; };
    const ways = [
      ['telegram', 'Telegram', link('t.me/'), '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M20.7 3.4 2.9 10.3c-1.2.5-1.2 1.2-.2 1.5l4.6 1.4 1.8 5.4c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.2-2.1 4.6 3.4c.8.5 1.4.2 1.7-.8l3-14.3c.3-1.3-.5-1.9-1.7-1.8ZM8 12.9l9.6-6c.5-.3.9-.1.5.2l-7.8 7.1-.3 3.2L8 12.9Z"/></svg>'],
      ['whatsapp', 'WhatsApp', link('wa.me/'), '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>'],
      ['max', 'MAX', link('max.ru/'), '<svg aria-hidden="true" viewBox="120 110 760 790" fill="currentColor"><path d="M508.211 878.328c-75.007 0-109.864-10.95-170.453-54.75-38.325 49.275-159.686 87.783-164.979 21.9 0-49.456-10.95-91.248-23.36-136.873-14.782-56.21-31.572-118.807-31.572-209.508 0-216.626 177.754-379.597 388.357-379.597 210.785 0 375.947 171.001 375.947 381.604.707 207.347-166.595 376.118-373.94 377.224m3.103-571.585c-102.564-5.292-182.499 65.7-200.201 177.024-14.6 92.162 11.315 204.398 33.397 210.238 10.585 2.555 37.23-18.98 53.837-35.587a189.8 189.8 0 0 0 92.71 33.032c106.273 5.112 197.08-75.794 204.215-181.95 4.154-106.382-77.67-196.486-183.958-202.574z" fill-rule="evenodd"/></svg>'],
    ].filter((w) => w[2]);
    const tel = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 3.6h3.1c.5 0 .9.3 1 .8l.8 3.4c.1.4 0 .8-.3 1.1L8 10.6a13.2 13.2 0 0 0 5.4 5.4l1.7-1.8c.3-.3.7-.4 1.1-.3l3.4.8c.5.1.8.5.8 1v3.1c0 .9-.7 1.6-1.6 1.6C10.6 20.4 3.6 13.4 3.6 5.2c0-.9.7-1.6 1.6-1.6Z"/></svg>';
    const cross = '<svg aria-hidden="true" viewBox="0 0 14 14" fill="none" stroke="currentColor"><path d="M1 1l12 12M13 1 1 13"/></svg>';
    const root = document.createElement('aside');
    root.className = 'cw';
    root.setAttribute('aria-label', 'Написать или позвонить');
    root.innerHTML = `<button class="cw__pill cw__glass" type="button" aria-expanded="false" aria-controls="cw-panel"><i class="cw__rim"></i><span>Написать или позвонить</span></button>
      <div class="cw__panel cw__glass" id="cw-panel" inert><i class="cw__rim"></i>
        <div class="cw__view cw__view--ways">
          <div class="cw__bar"><p>Написать или позвонить</p><button class="cw__i" type="button" data-cw="close" aria-label="Закрыть">${cross}</button></div>
          <div class="cw__ways">${ways.map(([id, name, href, icon]) => `<a class="cw__w" href="${href}" target="_blank" rel="noopener" data-analytics="contact-${id}" data-analytics-placement="contact_widget">${icon}<span>${name}</span></a>`).join('')}</div>
          <button class="cw__b cw__call" type="button" data-cw="form"><i></i>${tel}<span>Позвонить</span></button>
        </div>
        <form class="cw__view cw__view--form" action="/api/meeting-request" method="post" novalidate inert>
          <div class="cw__bar"><button class="cw__i cw__i--back" type="button" data-cw="back" aria-label="Назад"><svg aria-hidden="true" viewBox="0 0 18 14" fill="none" stroke="currentColor"><path d="M7 1 1 7l6 6M1 7h17"/></svg></button><button class="cw__i" type="button" data-cw="close" aria-label="Закрыть">${cross}</button></div>
          <label class="cw__fld"><input class="ym-disable-keys mf-excluded" type="tel" name="phone" placeholder=" " autocomplete="tel" inputmode="tel" required><span>Телефон</span></label>
          <label class="cw__ok"><input class="ym-disable-keys mf-excluded" type="checkbox" name="consent"><i><svg aria-hidden="true" viewBox="0 0 12 10"><path d="M1 5l3.500 3.500L11 1" fill="none" stroke="currentColor"/></svg></i><span>Даю <a href="/legal/consent-booking.html" target="_blank" rel="noopener">согласие на обработку персональных данных</a> и принимаю <a href="/legal/privacy.html" target="_blank" rel="noopener">политику конфиденциальности</a></span></label>
          <p class="cw__err" role="alert"></p>
          <button class="cw__b cw__send" type="submit"><i></i><span>Отправить заявку</span></button>
        </form>
        <div class="cw__view cw__view--done" role="status" tabindex="-1" inert>
          <div class="cw__bar"><span></span><button class="cw__i" type="button" data-cw="close" aria-label="Закрыть">${cross}</button></div>
          <p class="cw__ty">Спасибо! Ваша заявка принята.</p><p class="cw__sub">Мы свяжемся с вами.</p>
        </div>
      </div>`;
    document.body.append(root);

    const pill = $('.cw__pill', root);
    const panel = $('.cw__panel', root);
    const views = $$('.cw__view', root);
    const form = $('form', root);
    const phone = form.elements.phone;
    const agree = form.elements.consent;
    const err = $('.cw__err', form);
    const send = $('.cw__send', form);
    const sendText = $('span', send);
    let view = 'ways';
    let open = false;
    let requestId = '';
    let busy = false;
    let opened = 0;
    let shown = false;

    /* стекло */
    const chromium = !!(navigator.userAgentData && navigator.userAgentData.brands.some((b) => b.brand === 'Chromium'));
    const lens = chromium;
    const maps = [];
    const NS = 'http://www.w3.org/2000/svg';
    const map = (w, h, bezel) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      const im = g.createImageData(w, h);
      const r = bezel + 3; // у углов линза чуть круглее самой карточки: без излома по диагонали
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const px = x + 0.5 - w / 2;
          const py = y + 0.5 - h / 2;
          const qx = Math.abs(px) - (w / 2 - r);
          const qy = Math.abs(py) - (h / 2 - r);
          let nx = 0;
          let ny = 0;
          let depth;
          if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); nx = qx / l; ny = qy / l; depth = r - l; } else if (qx > qy) { nx = 1; depth = r - qx; } else { ny = 1; depth = r - qy; }
          const t = Math.min(1, Math.max(0, 1 - depth / bezel));
          const m = 1 - Math.sqrt(1 - t * t); // профиль скруглённой кромки
          // к кромке добавлено лёгкое увеличение по всей плоскости
          const k = y * w * 4 + x * 4;
          im.data[k] = 128 - 127 * Math.max(-1, Math.min(1, Math.sign(px) * nx * m * 0.86 + (px / w) * 0.26));
          im.data[k + 1] = 128 - 127 * Math.max(-1, Math.min(1, Math.sign(py) * ny * m * 0.86 + (py / h) * 0.26));
          im.data[k + 2] = 128;
          im.data[k + 3] = 255;
        }
      }
      g.putImageData(im, 0, 0);
      return c.toDataURL();
    };
    const glass = (el, id, bezel, power) => {
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'cw__defs');
      svg.setAttribute('aria-hidden', 'true');
      // три прохода с чуть разной силой: на кромке появляется тонкая радуга, как у настоящего стекла
      const pass = (n, row) => `<feDisplacementMap in="SourceGraphic" in2="m" xChannelSelector="R" yChannelSelector="G" scale="0"/><feColorMatrix values="${row}" result="c${n}"/>`;
      svg.innerHTML = `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage result="m" x="0" y="0" preserveAspectRatio="none"/>${pass(0, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0')}${pass(1, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0')}${pass(2, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0')}<feBlend in="c0" in2="c1" mode="screen" result="c3"/><feBlend in="c3" in2="c2" mode="screen"/></filter>`;
      root.append(svg);
      const o = { el, power, image: $('feImage', svg), moves: $$('feDisplacementMap', svg), size: 0 };
      // карта рисуется один раз под ширину, а за высотой карточки тянется вместе с ней: без вспышки
      o.fit = () => {
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        if (!w || !h) return;
        o.image.setAttribute('width', w);
        o.image.setAttribute('height', h);
        if (o.size === w) return;
        o.size = w;
        o.image.setAttribute('href', map(w, h, bezel));
        el.style.setProperty('--lens', `url(#${id})`);
      };
      new ResizeObserver(o.fit).observe(el);
      o.bend = (k) => o.moves.forEach((m, i) => m.setAttribute('scale', (power * k * (1 - i * 0.07)).toFixed(1)));
      maps.push(o);
      o.bend(1);
    };
    if (lens) {
      glass(pill, 'cw-lens-1', 18, 64);
      glass(panel, 'cw-lens-2', 24, 88);
      maps.forEach((o) => o.fit());
    }

    const liquid = !lens && !RM ? liquidGlass(() => kick()) : null;
    const drawn = [null, null];
    let retries = 0;
    const cast = (i) => {
      drawn[i] = i ? liquid(panel, { bezel: 24, power: 88, blur: 22, taps: 40, haze: [0.68, 0.48], cell: 5, pad: 24, sharp: 1, tall: 0.9 }, () => recast(1))
        : liquid(pill, { bezel: 18, power: 64, blur: 9, taps: 26, haze: [0.56, 0.48], cell: 3, pad: 14, sharp: 2, tall: 0 }, () => recast(0));
    };
    // браузер забрал память у холста, например пока вкладка была в фоне: делаем стекло заново
    const recast = (i) => {
      drawn[i] = null;
      if (retries++ < 6) setTimeout(() => { cast(i); if (drawn[i]) { drawn[i].stir(); kick(); } }, 1200);
    };
    if (liquid) cast(0);
    // стекло карточки готовим заранее, но только когда страница стоит: первая прокрутка остаётся лёгкой
    let ready = !drawn[0];
    const prepare = () => {
      if (ready) return;
      ready = true;
      cast(1);
      if (drawn[1] && !open) drawn[1].draw(performance.now(), 0, dark);
    };
    root.classList.toggle('is-plain', !lens);

    /* светлая или тёмная карточка: смотрим, какой блок проходит под кнопкой */
    const themed = $$('[data-theme]').filter((el) => !$('[data-theme]', el));
    const cookie = $('aside.cookie-notice');
    let dark = false;
    let under = null;
    let line = -1;
    const watch = () => {
      const at = Math.round(window.innerHeight - parseFloat(getComputedStyle(root).bottom) - pill.offsetHeight / 2);
      if (at === line || !('IntersectionObserver' in window)) return;
      line = at;
      if (under) under.disconnect();
      under = new IntersectionObserver((es) => {
        const on = es.filter((e) => e.isIntersecting).pop();
        if (!on) return;
        dark = on.target.dataset.theme === 'dark';
        root.classList.toggle('is-dark', dark);
        kick();
      }, { rootMargin: `${-at}px 0px ${at + 1 - window.innerHeight}px 0px` });
      themed.forEach((el) => under.observe(el));
    };

    /* пока страница едет, стекло гнёт её сильнее, а блик бежит по кромке.
       Стили меняются только у самого блика и линзы: остальная страница не пересчитывается */
    const rims = [$('.cw__rim', pill), $('.cw__rim', panel)];
    let y = window.scrollY;
    let lastY = y;
    let speed = 0;
    let raf = 0;
    const frame = (now) => {
      raf = 0;
      const v = Math.min(1, Math.abs(y - lastY) / 42);
      lastY = y;
      speed += (v - speed) * (v > speed ? 0.3 : 0.09);
      if (speed < 0.004 && !v) speed = 0;
      let more = speed > 0;
      if (!RM && (shown || open)) {
        rims[open ? 1 : 0].style.setProperty('--turn', `${(y * 0.16) % 360}deg`);
        if (lens) maps[open ? 1 : 0].bend(1 + speed * 0.85);
        else {
          const g = drawn[open ? 1 : 0];
          if (g && g.draw(now, speed, dark)) more = true;
        }
      }
      if (more) kick();
      else if (shown && !ready) setTimeout(prepare, 60);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    window.addEventListener('scroll', () => { y = window.scrollY; kick(); }, { passive: true });
    window.addEventListener('resize', kick);

    /* над уведомлением о cookie и над клавиатурой телефона */
    let settle = 0;
    const lift = () => {
      let up = 0;
      if (cookie && !cookie.hidden) {
        const r = cookie.getBoundingClientRect();
        const half = panel.offsetWidth / 2 + 12;
        const mid = window.innerWidth / 2;
        if (r.left < mid + half && r.right > mid - half) up = cookie.offsetHeight + (mobile.matches ? 0 : 12);
      }
      const vv = window.visualViewport;
      if (open && vv && vv.scale < 1.05) up = Math.max(up, window.innerHeight - vv.height - vv.offsetTop);
      const to = `${Math.round(up)}px`;
      if (root.style.getPropertyValue('--lift') !== to) {
        root.style.setProperty('--lift', to);
        drawn.forEach((g) => g && g.stir());
        kick();
      }
      clearTimeout(settle);
      settle = setTimeout(watch, 700); // отступ меняется плавно: линию под кнопкой меряем, когда она встала
    };
    if (cookie) new MutationObserver(lift).observe(cookie, { attributes: true, attributeFilter: ['hidden'] });
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', lift); window.visualViewport.addEventListener('scroll', lift); }
    window.addEventListener('resize', lift);
    lift();
    watch();

    /* раскрытие */
    const show = (name) => {
      view = name;
      root.dataset.view = name;
      if (drawn[1]) { drawn[1].stir(); kick(); }
      views.forEach((el) => { el.inert = !el.classList.contains(`cw__view--${name}`); });
    };
    const toggle = (on, back) => {
      if (on === open) return;
      if (on) prepare();
      open = on;
      if (drawn[on ? 1 : 0]) { drawn[on ? 1 : 0].stir(true); kick(); }
      if (on) show('ways');
      // под курсором только что была другая кнопка: подсветка и нажатия начинаются после движения или паузы
      opened = on ? performance.now() : 0;
      root.classList.toggle('is-fresh', on);
      root.classList.toggle('is-open', on);
      panel.inert = !on;
      pill.inert = on || !shown;
      pill.setAttribute('aria-expanded', on);
      lift();
      if (back) (on ? $('.cw__ways a', panel) || panel : pill).focus({ preventScroll: true });
    };
    pill.addEventListener('click', (e) => toggle(true, e.detail === 0));
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cw]');
      if (!b || (e.detail > 0 && performance.now() - opened < 350)) return;
      if (b.dataset.cw === 'close') toggle(false, e.detail === 0);
      else {
        show(b.dataset.cw === 'form' ? 'form' : 'ways');
        if (view === 'form' && (e.detail === 0 || window.matchMedia('(pointer: fine)').matches)) phone.focus({ preventScroll: true });
      }
    });
    panel.addEventListener('pointermove', () => { if (performance.now() - opened > 350) root.classList.remove('is-fresh'); });
    document.addEventListener('pointerdown', (e) => { if (open && !busy && !root.contains(e.target)) toggle(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) toggle(false, true); });

    /* пока заполняют форму на странице, карточка не мешает */
    document.addEventListener('focusin', (e) => { if (!root.contains(e.target)) root.classList.toggle('is-away', mobile.matches && e.target.matches('input:not([type="radio"], [type="checkbox"]), textarea, select')); });
    document.addEventListener('focusout', () => root.classList.remove('is-away'));

    /* заявка: только номер телефона */
    maskPhone(phone, () => { form.classList.remove('is-bad-phone'); err.textContent = ''; });
    agree.addEventListener('change', () => { form.classList.remove('is-bad-ok'); err.textContent = ''; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const okPhone = phone.value.replace(/\D/g, '').length === 11;
      form.classList.toggle('is-bad-phone', !okPhone);
      form.classList.toggle('is-bad-ok', okPhone && !agree.checked);
      phone.setAttribute('aria-invalid', !okPhone);
      if (!okPhone || !agree.checked) {
        err.textContent = !okPhone ? 'Проверьте номер телефона' : 'Подтвердите согласие, чтобы отправить заявку';
        (!okPhone ? phone : agree).focus({ preventScroll: true });
        return;
      }
      busy = true;
      err.textContent = '';
      send.disabled = true;
      sendText.textContent = 'Отправляем…';
      if (!requestId) requestId = newId();
      try {
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requestId, callback: true, phone: phone.value, contact: 'Звонок', format: 'later', page: location.pathname, consent: true, campaign: window.breter ? window.breter.campaign() : {} }),
          signal: giveUpAfter(30000),
        });
        if (!res.ok || (await res.json()).ok !== true) throw new Error('request failed');
        show('done');
        $('.cw__view--done', root).focus({ preventScroll: true });
        form.reset();
        requestId = '';
        if (window.breter) window.breter.goal('b2_meeting_request_success', { page_path: location.pathname, placement: 'contact_widget', contact: 'phone' });
        leadGoal();
      } catch (_) {
        err.textContent = 'Отправку пока не удалось подтвердить. Повторите попытку.';
      } finally {
        busy = false;
        send.disabled = false;
        sendText.textContent = 'Отправить заявку';
      }
    });

    /* на первом экране главной кнопки нет: она появляется, когда страницу начали листать, и уходит при возврате наверх.
       В самом конце страницы тоже уходит: иначе закрывает документы в подвале.
       И пока на экране «Отправить заявку»: на телефоне плашка ложилась прямо на неё */
    const first = document.body.dataset.pageType === 'home' && $('section#top');
    let from = first ? first.offsetHeight * 0.35 : 0;
    let ended = false;
    let sending = false;
    const appear = () => {
      const on = !ended && !sending && (!first || window.scrollY > from);
      if (on === shown) return;
      shown = on;
      root.classList.toggle('is-in', on);
      kick();
      pill.inert = open || !on;
    };
    pill.inert = true;
    const last = $('.foot__bottom');
    const submit = $('#form .form__go');
    if ('IntersectionObserver' in window) {
      if (last) new IntersectionObserver((es) => { ended = es[es.length - 1].isIntersecting; appear(); }).observe(last);
      if (submit) new IntersectionObserver((es) => { sending = es[es.length - 1].isIntersecting; appear(); }).observe(submit);
    }
    window.addEventListener('scroll', appear, { passive: true });
    window.addEventListener('resize', () => { if (first) from = first.offsetHeight * 0.35; appear(); });
    requestAnimationFrame(() => requestAnimationFrame(appear));
  }

  /* ---------- Внутренние страницы: оглавление статьи и спокойное появление ---------- */
  function initInner() {
    if (HOME || !('IntersectionObserver' in window)) return;

    // в оглавлении отмечен раздел, который сейчас читают
    const toc = $$('.article-grid > nav a');
    if (toc.length) {
      const box = toc[0].parentElement;
      box.setAttribute('data-lenis-prevent', '');
      const heads = toc.map((a) => document.getElementById(a.hash.slice(1)));
      let cur = -1;
      const mark = () => {
        const line = window.innerHeight * 0.34;
        let k = 0;
        heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top < line) k = i; });
        if (k === cur) return;
        cur = k;
        toc.forEach((a, i) => { if (i === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
        const a = toc[k];
        if (box.scrollHeight > box.clientHeight) box.scrollTo({ top: a.offsetTop - box.clientHeight / 2, behavior: RM ? 'auto' : 'smooth' });
      };
      window.addEventListener('scroll', mark, { passive: true });
      mark();
    }

    if (RM || !hasGsap) return;
    const items = $$('.story-link, .article-copy > *, .editorial-next, .further > h2');
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const im = $('.story-shot img', e.target);
      const show = () => e.target.classList.add('is-in');
      if (!im || im.complete) { show(); return; }
      // снимок ещё грузится: ждём, но не дольше 1,2 секунды
      Promise.race([im.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 1200); })]).then(show);
    }), { rootMargin: '0px 0px -7% 0px' });
    items.forEach((el) => {
      const r = el.getBoundingClientRect();
      // то, что уже на экране или выше него, не прячем
      if (r.height && r.top < window.innerHeight * 0.93) return;
      el.classList.add('rv');
      io.observe(el);
    });
  }

  initAccordions();
  initHeader();
  initAnchors();
  initCatalog();
  initShop();
  initVideos();
  initFootVideo();
  initVideoBox();
  initShare();
  initForm();
  initContact();
  initInner();

  /* Переход по ссылке с разделом: высота страницы окончательно известна только после расчёта закреплений */
  let landed = null;
  /* Прежние ссылки /#model-… открывают страницу раздела. Браузер мог запомнить старую переадресацию оттуда на главную:
     запрос мимо кеша обновляет её, иначе посетитель ходил бы по кругу */
  const fresh = (path) => fetch(path, { cache: 'reload' }).then((r) => r.ok && !r.redirected, () => false);
  const old = HOME && location.hash.match(/^#(?:model-(classic|boots|loafers|sneakers|soft)|catalog)$/);
  if (old) fresh(old[1] ? `/catalog/${old[1]}/` : '/catalog/').then((ok) => { if (ok && old[1]) location.replace(`/catalog/${old[1]}/`); });
  const land = () => {
    if (!(HOME || PAGE === 'gift' || SHOP) || !location.hash) return;
    if (location.hash === '#journal') { location.replace('/journal/'); return; }
    const t = spot(location.hash);
    if (!t || (landed !== null && Math.abs(window.scrollY - landed) > 4)) return;
    const y = t.getBoundingClientRect().top + window.scrollY - under(t);
    if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else window.scrollTo(0, y);
    landed = Math.round(window.scrollY);
  };
  window.addEventListener('hashchange', () => { landed = null; land(); });

  if (!hasGsap || RM) {
    d.classList.remove('js');
    land();
    window.addEventListener('load', land);
    return;
  }

  /* ================= Движение (GSAP) ================= */
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  if (window.Lenis && (HOME || SHOP || ['gift', 'journal', 'article'].includes(PAGE))) {
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const fast = () => Math.abs((lenis && lenis.velocity) || 0) > 35;

  window.breterReady = true;
  const fontsReady = Promise.race([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    new Promise((r) => setTimeout(r, 1500)),
  ]);

  fontsReady.then(() => {
    heroIntro();
    coverIntro();
    interludes();         // закрепления создаём раньше остальных триггеров ниже по странице
    reveals();
    imageReveals();
    signature();
    lasts();
    parallax();
    stepHover();
    panels();
    ScrollTrigger.refresh();
    land();
    window.addEventListener('load', () => { ScrollTrigger.refresh(); land(); });
  }).catch((e) => { d.classList.remove('js'); throw e; });

  /* Первый экран: фото раскрывается по дуге макета, заголовок выходит построчно */
  function heroIntro() {
    if (!HOME) return;
    const media = $('.s1__media');
    const img = $('.s1__media img');
    const lines = $$('#hero-title .ln > span');
    const rest = $$('[data-intro]');
    const cs = getComputedStyle(d);
    const u = parseFloat(cs.getPropertyValue('--u0')) || 1;
    const gu = parseFloat(cs.getPropertyValue('--gu')) || 0;
    const [a, b] = mobile.matches
      ? ['ellipse(203% 14% at 50% 0%)', 'ellipse(203% 100% at 50% 0%)']
      : [`ellipse(${1436.5 * u}px ${110 * u}px at ${gu + 743.5 * u}px 0px)`,
        `ellipse(${1436.5 * u}px ${601 * u}px at ${gu + 743.5 * u}px ${289 * u}px)`];
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.fromTo(media, { clipPath: a }, { clipPath: b, duration: 2.1,
      // дальше форму держит CSS (и пересчитывает её при изменении окна)
      onComplete: () => { d.classList.add('intro-done'); media.style.clipPath = ''; } }, 0)
      .fromTo(img, { scale: 1.14 }, { scale: 1, duration: 2.6 }, 0)
      .fromTo(lines, { y: 0, yPercent: 120 }, { y: 0, yPercent: 0, duration: 1.4, stagger: 0.09 }, 0.35)
      .fromTo(rest, { opacity: 0, y: 2 * rem() }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.07, clearProps: 'transform' }, 0.75);

    gsap.to('.s1__par', {
      yPercent: mobile.matches ? 8 : 10, ease: 'none',
      scrollTrigger: { trigger: '#top', start: 'top top', end: 'bottom top', scrub: true },
    });
  }

  /* Обложка раздела раскрывается той же дугой, что и первый экран главной */
  function coverIntro() {
    const cover = $('.ct-cover');
    if (!cover) return;
    const u = parseFloat(getComputedStyle(d).getPropertyValue('--u0')) || 1;
    const [a, b] = mobile.matches
      ? ['ellipse(203% 20% at 50% 0%)', 'ellipse(203% 100% at 50% 0%)']
      : [`ellipse(${1436.5 * u}px ${90 * u}px at 50% 0px)`, `ellipse(${1436.5 * u}px ${601 * u}px at 50% ${-81 * u}px)`];
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .fromTo(cover, { clipPath: a }, { clipPath: b, duration: 2,
        onComplete: () => { d.classList.add('intro-done'); cover.style.clipPath = ''; } }, 0)
      .fromTo($('img', cover), { scale: 1.12 }, { scale: 1, duration: 2.4 }, 0)
      .fromTo($$('[data-intro]'), { opacity: 0, y: 2 * rem() }, { opacity: 1, y: 0, duration: 1.1, stagger: 0.08, clearProps: 'transform' }, 0.35);
    gsap.to('.ct-cover__p', {
      yPercent: 4, ease: 'none',
      scrollTrigger: { trigger: cover, start: 'top top', end: 'bottom top', scrub: true },
    });
  }

  /* Перебивки: снимок с полного экрана собирается в кадр макета, затем строки выходят из маски */
  function interludes() {
    $$('[data-ilu]').forEach((sec) => {
      const frame = $('.ilu__frame', sec);
      const img = $('img', frame);
      const lines = $$('.ln > span', sec);
      // у второй перебивки строки для телефона и компьютера свои: такт считается отдельно
      const sets = $('.m-only', sec)
        ? [lines.filter((l) => !l.closest('.m-only')), lines.filter((l) => !l.closest('.d-only'))]
        : [lines];
      gsap.set(lines, { y: 0, yPercent: 160 });
      const geo = () => {
        const S = sec.getBoundingClientRect();
        const F = frame.getBoundingClientRect();
        return {
          s: Math.max(S.width / F.width, S.height / F.height) * 1.02,
          x: S.left + S.width / 2 - (F.left + F.width / 2),
          y: S.top + S.height / 2 - (F.top + F.height / 2),
        };
      };
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sec, start: 'center center', end: () => (mobile.matches ? '+=70%' : '+=90%'),
          pin: true, scrub: 0.8, anticipatePin: 1, invalidateOnRefresh: true,
        },
      })
        .fromTo(img, { x: () => geo().x, y: () => geo().y, scale: () => geo().s },
          { x: 0, y: 0, scale: 1, ease: 'power2.inOut', duration: 1 }, 0);
      sets.forEach((ls) => tl.to(ls, { yPercent: 0, ease: 'power3.out', duration: 0.5, stagger: 0.14 }, 0.72));
    });
  }

  /* Колодка «ложится» на место, тень проявляется под ней */
  function lasts() {
    const im = $('.last__img');
    const sh = $('.last__shadow');
    if (!im) return;
    const tl = gsap.timeline({ scrollTrigger: { trigger: im, start: 'top 88%', once: true } });
    tl.fromTo(im, { opacity: 0, xPercent: 12 }, { opacity: 1, xPercent: 0, duration: 2, ease: 'expo.out' }, 0)
      .fromTo(sh, { opacity: 0, scaleX: 0.6 }, { opacity: 1, scaleX: 1, duration: 2.2, ease: 'expo.out' }, 0.15);
  }

  /* Текст по шагам: надзаголовок → заголовок → абзац → кнопка */
  function reveals() {
    const items = $$('[data-r]');
    items.forEach((el) => { if (el.getBoundingClientRect().bottom < 0) gsap.set(el, { opacity: 1 }); });
    ScrollTrigger.batch(items, {
      start: 'top 90%',
      once: true,
      interval: 0.1,
      onEnter: (els) => {
        const quick = fast();
        gsap.fromTo(els, { opacity: 0, y: (quick ? 1.2 : 3) * rem() }, {
          opacity: 1, y: 0,
          duration: quick ? 0.5 : 1.1,
          ease: 'expo.out',
          stagger: quick ? 0.03 : Math.min(0.12, 0.6 / els.length),
          overwrite: true,
          clearProps: 'transform',
        });
      },
    });
  }

  /* Фото выезжают из маски и «садятся» в кадр. Снимок заранее загружен и раскодирован, поэтому не дёргается */
  function imageReveals() {
    const ahead = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      ahead.unobserve(e.target);
      $$('img', e.target).forEach((im) => { im.loading = 'eager'; if (im.decode) im.decode().catch(() => {}); });
    }), { rootMargin: '150% 0px' });
    const soft = mobile.matches;
    $$('[data-img]').forEach((el) => {
      const dir = el.dataset.img;
      const from = dir === 'left' ? 'inset(0% 100% 0% 0%)'
        : dir === 'right' ? 'inset(0% 0% 0% 100%)'
          : 'inset(100% 0% 0% 0%)';
      const media = $('img, video', el);
      if (el.getBoundingClientRect().bottom < 0) {
        gsap.set(el, { clipPath: 'inset(0% 0% 0% 0%)' });
        return;
      }
      ahead.observe(el);
      const tl = gsap.timeline({ paused: true });
      // на телефоне маска открывается ровнее и дольше, без рывка в начале; правый снимок в паре чуть позже левого
      const wait = soft && el.getBoundingClientRect().left > window.innerWidth * 0.3 ? 0.16 : 0;
      tl.fromTo(el, { clipPath: from }, { clipPath: 'inset(0% 0% 0% 0%)', duration: soft ? 1.9 : 1.5, ease: soft ? 'power2.out' : 'expo.out' }, wait);
      if (media) {
        tl.fromTo(media, { scale: soft ? 1.26 : 1.22 }, { scale: 1, duration: soft ? 2.6 : 2.1, ease: soft ? 'power2.out' : 'expo.out', force3D: true, clearProps: 'transform' }, wait);
      }
      ScrollTrigger.create({
        trigger: el, start: soft ? 'top 94%' : 'top 92%', once: true,
        onEnter: () => {
          const im = media && media.tagName === 'IMG' && !media.complete ? media : null;
          if (!im) { tl.play(); return; }
          // снимок ещё грузится: ждём, но не дольше 1,2 секунды
          Promise.race([im.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 1200); })]).then(() => tl.play());
        },
      });
    });
  }

  /* Подпись основателя стоит на месте и спокойно проявляется вся сразу, чуть позже имени */
  function signature() {
    const el = $('[data-sign]');
    if (!el) return;
    const im = $('img', el);
    ScrollTrigger.create({
      trigger: el, start: 'top 86%', once: true,
      onEnter: () => {
        im.loading = 'eager';
        const show = () => gsap.to(el, { opacity: 1, duration: 2, delay: 0.35, ease: 'sine.inOut' });
        if (im.complete && im.naturalWidth) show(); else im.decode().catch(() => {}).then(show);
      },
    });
  }

  /* Снимки медленно съезжают внутри своих кадров, пока блок проходит по экрану */
  function parallax() {
    $$('.par').forEach((el) => {
      const p = parseFloat(el.dataset.par) || 7;
      const k = (p / (100 + 2 * p)) * 100; // сдвиг в процентах высоты самой обёртки
      gsap.fromTo(el, { yPercent: -k }, {
        yPercent: k, ease: 'none', force3D: true,
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: mobile.matches ? 0.5 : true },
      });
    });
  }

  /* Шаги примерки: под курсором снимок медленно приближается и чуть следует за рукой */
  function stepHover() {
    $$('.step').forEach((el) => {
      const z = $('.step__z', el);
      const o = { duration: 1.4, ease: 'power3.out' };
      const toX = gsap.quickTo(z, 'xPercent', o);
      const toY = gsap.quickTo(z, 'yPercent', o);
      el.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return;
        gsap.to(z, { scale: 1.08, duration: 1.6, ease: 'expo.out', overwrite: 'auto' });
      });
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = el.getBoundingClientRect();
        toX((0.5 - (e.clientX - r.left) / r.width) * 3);
        toY((0.5 - (e.clientY - r.top) / r.height) * 3);
      });
      el.addEventListener('pointerleave', () => {
        gsap.to(z, { scale: 1, ...o, overwrite: 'auto' });
        toX(0);
        toY(0);
      });
    });
  }

  /* Переходы между белым и чёрным: тёмная плоскость заявки раздвигается до краёв, подвал выезжает из-под страницы */
  function panels() {
    if ($('#meet-bg')) gsap.fromTo('#meet-bg', { clipPath: 'inset(0% 5% 0% 5%)' }, {
      clipPath: 'inset(0% 0% 0% 0%)', ease: 'none',
      scrollTrigger: { trigger: '#meet', start: 'top bottom', end: 'top 30%', scrub: true },
    });
    if (mobile.matches) return; // на телефоне подвал длинный: движение мешало бы читать
    gsap.fromTo('#foot-in', { yPercent: -28 }, {
      yPercent: 0, ease: 'none',
      scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: true },
    });
  }
})();
