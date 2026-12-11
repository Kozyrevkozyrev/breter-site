// Engagement layer: the task list that opens the visitor's own task,
// the models accordion and the block numbers. Motion stays still
// for visitors who ask for reduced motion.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Shared by chapters 01 and 05. Only the first has a photo per item.
for (const list of document.querySelectorAll('[data-tasks]')) {
  const panel = list.closest('.tasks-sec');
  const track = panel.parentElement;
  const items = [...list.children];
  const photos = [...panel.querySelectorAll('[data-task]')];
  let current = 0, slot = -1, pin = 0, step = 0, frame = 0;
  let width = 0, height = 0;

  function show(index) {
    current = index;
    items.forEach((item, i) => {
      const on = i === index;
      item.classList.toggle('on', on);
      item.querySelector('button').setAttribute('aria-expanded', String(on));
      item.querySelector('.ans').setAttribute('aria-hidden', String(!on));
      photos[i]?.classList.toggle('on', on);
    });
  }

  function progress() {
    return pin - track.getBoundingClientRect().top - track.clientTop - parseFloat(getComputedStyle(track).paddingTop);
  }
  function followScroll() {
    frame = 0;
    if (!step) return;
    const next = Math.max(0, Math.min(items.length - 1, Math.round(progress() / step)));
    if (slot !== next) {
      slot = next;
      if (current !== next) show(next);
    }
  }
  function layout() {
    width = innerWidth;
    height = innerHeight;
    const enabled = !reducedMotion.matches && height >= 500;
    track.classList.toggle('task-track', enabled);
    step = 0;
    slot = -1;
    if (!enabled) return;
    // Reserve the tallest answer once. Opening another item must not move
    // either the sticky boundary or the section below it.
    list.classList.add('measuring');
    list.style.removeProperty('--list-height');
    const active = current;
    let tallest = 0;
    items.forEach((_, i) => {
      show(i);
      tallest = Math.max(tallest, list.offsetHeight);
    });
    show(active);
    list.style.setProperty('--list-height', tallest + 'px');
    list.classList.remove('measuring');
    const room = height - panel.offsetHeight;
    const clearance = document.getElementById('nav').offsetHeight + 10;
    pin = Math.floor(Math.min(room - 14, Math.max(clearance, room / 2)));
    step = Math.round(Math.min(410, Math.max(210, height * .38)));
    track.style.setProperty('--pin', pin + 'px');
    track.style.setProperty('--travel', step * (items.length - 1) + 'px');
    followScroll();
  }

  items.forEach((item, i) => {
    item.querySelector('button').addEventListener('click', () => {
      show(i);
      if (!step) return;
      const delta = progress();
      // A manual selection inside the pinned interval also moves its scroll
      // position, without jumping when a visitor is entering/leaving the panel.
      if (delta >= -1 && delta <= step * (items.length - 1) + 1) {
        slot = i;
        window.scrollBy({top:i * step - delta, behavior:'instant'});
      }
    });
  });
  addEventListener('scroll', () => {
    if (step && !frame) frame = requestAnimationFrame(followScroll);
  }, {passive:true});
  addEventListener('resize', () => {
    // Don't reset the list while the iOS browser toolbar slides in or out.
    if (width !== innerWidth || Math.abs(height - innerHeight) > 125) layout();
  });
  addEventListener('pageshow', followScroll);
  reducedMotion.addEventListener('change', layout);
  list.classList.add('interactive');
  show(0);
  layout();
  document.fonts.ready.then(layout);
}

// 2. Models accordion: the chosen kind of shoe opens wide.
const acc = document.querySelector('[data-acc]');
if (acc) {
  const panels = [...acc.querySelectorAll('[data-acc-p]')];
  const open = p => panels.forEach(q => {
    const on = q === p;
    q.classList.toggle('on', on);
    q.querySelector('.acc-h').setAttribute('aria-expanded', String(on));
    q.querySelector('.acc-b').inert = !on;
  });
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  panels.forEach(p => {
    p.addEventListener('click', () => open(p));
    p.addEventListener('mouseenter', () => { if (hover.matches) open(p); });
  });
}

// Keep native <details> semantics. Only close after the content has slid out.
for (const item of document.querySelectorAll('details.more')) {
  const summary = item.querySelector('summary');
  let slide;
  summary.addEventListener('click', event => {
    if (reducedMotion.matches || !item.animate) return;
    event.preventDefault();
    if (slide) {
      item.classList.toggle('collapsing');
      slide.reverse();
      return;
    }
    const closing = item.open;
    item.classList.toggle('collapsing', closing);
    item.open = true;
    const heights = [summary.offsetHeight, item.offsetHeight];
    slide = item.animate(heights.map(px => ({height: px + 'px'})), {
      duration: 380, easing: 'cubic-bezier(.42,0,.22,1)', fill: 'both',
      direction: closing ? 'reverse' : 'normal'
    });
    slide.onfinish = () => {
      item.open = !item.classList.contains('collapsing');
      item.classList.remove('collapsing');
      slide.cancel();
      slide = null;
    };
  });
}

// 3a. Reading order. Each block appears the way it is read: label, heading,
// subheading, then its list one item at a time; photos settle in as they
// arrive. Only opacity and transform move, so nothing shifts the layout.
{
  const tag = (el, kind, delay) => {
    if (el.hasAttribute('data-reveal') || el.closest('.acc, .stage, [inert]')) return;
    el.setAttribute('data-reveal', kind);
    el.style.setProperty('--d', `${Math.min(delay, 0.6).toFixed(2)}s`);
  };
  const heads = '.tx, .head, .acc-head, .request-head, .pricing, .after-steps, .cx-top';
  document.querySelectorAll(heads).forEach(box => {
    let i = 0;
    box.querySelectorAll(':scope > .chapter-pill, :scope > h2, :scope > h3, :scope > .support, :scope > .quote, :scope > .small, :scope > details, :scope > .acts, :scope > .price-note')
      .forEach(el => tag(el, 'text', 0.08 + 0.09 * i++));
  });
  const lists = '.three, .glist, .m4, .after-steps ol, .facts, .terms, .price-options, .tasklist';
  document.querySelectorAll(lists).forEach(list => {
    [...list.children].forEach((item, i) => tag(item, 'text', 0.07 * i));
  });
  document.querySelectorAll('.pair .ph, .small-ph, .g-ph, .cols2 .col, .geo .target, .interlude-photo')
    .forEach((el, i) => tag(el, 'photo', el.closest('.geo') ? 0.12 * [...el.parentElement.children].indexOf(el) : 0));

  // The service figures count up once, when they come into view.
  const counters = [...document.querySelectorAll('.facts b')].map(b => {
    const m = b.textContent.match(/^(\d(?:[\d\s ]*\d)?)(.*)$/s);
    if (!m) return null;
    const to = Number(m[1].replace(/\D/g, ''));
    return {b, to, tail: m[2], spaced: /\s/.test(m[1].trim())};
  }).filter(Boolean);
  const fmt = (n, spaced) => spaced ? n.toLocaleString('ru-RU').replace(/ | /g, ' ') : String(n);
  if (counters.length && !reducedMotion.matches && 'IntersectionObserver' in window) {
    const run = c => {
      const t0 = performance.now(), dur = 1400;
      const step = now => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        c.b.textContent = fmt(Math.round(c.to * e), c.spaced) + c.tail;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    let left = counters.slice();
    const check = () => {
      left = left.filter(c => {
        if (c.b.getBoundingClientRect().top > innerHeight * 0.85) return true;
        run(c);
        return false;
      });
      if (!left.length) removeEventListener('scroll', onScroll);
    };
    let queued = false;
    const onScroll = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; check(); }); };
    counters.forEach(c => { c.b.textContent = fmt(0, c.spaced) + c.tail; });
    addEventListener('scroll', onScroll, {passive: true});
    check();
  }
}

// 3. Block numbers rise into place as the visitor scrolls.
const reveal = document.querySelectorAll('[data-reveal]');
if (reveal.length) {
  if (!('IntersectionObserver' in window)) reveal.forEach(el => el.classList.add('in'));
  else {
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    }, {rootMargin: '0px 0px -8% 0px', threshold: 0.12});
    // Keep content readable if this module is delayed or unavailable.
    reveal.forEach(el => {
      if (el.getBoundingClientRect().top < innerHeight) el.classList.add('in');
      else io.observe(el);
    });
    document.documentElement.classList.add('reveal-ready');
    // A fast scroll can skip past an item; anything already passed is shown.
    let queued = false;
    addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        for (const el of document.querySelectorAll('[data-reveal]:not(.in)')) {
          if (el.getBoundingClientRect().top < innerHeight * 0.92) { el.classList.add('in'); io.unobserve(el); }
        }
      }, 120);
    }, {passive: true});
  }
}
