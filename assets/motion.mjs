// Engagement layer: the task list that opens the visitor's own task,
// the moving collage of pairs, and the portfolio reveal. All of it stays still
// for visitors who ask for reduced motion.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

function whenVisible(element, callback, threshold = 0.35) {
  if (!('IntersectionObserver' in window)) { callback(true); return; }
  new IntersectionObserver(([entry]) => callback(entry.isIntersecting), {threshold}).observe(element);
}

// 1. "Узнаёте свою задачу?" — the chosen task grows, its answer opens and the photo changes.
const list = document.querySelector('[data-tasks]');
if (list) {
  const items = [...list.children];
  const photos = [...document.querySelectorAll('.tasks-sec [data-task]')];
  const period = 5500;
  let current = 0;
  let timer = null;
  let visible = false;
  let touched = false;

  function show(index, run) {
    current = index;
    items.forEach((item, i) => {
      const on = i === index;
      item.classList.toggle('on', on);
      item.classList.remove('run');
      item.querySelector('button').setAttribute('aria-expanded', String(on));
    });
    photos.forEach((photo, i) => photo.classList.toggle('on', i === index));
    if (run) {
      void items[index].offsetWidth; // restart the progress line
      items[index].classList.add('run');
    }
  }
  function stop() { clearTimeout(timer); timer = null; items.forEach(item => item.classList.remove('run')); }
  function cycle() {
    stop();
    if (still || touched || !visible || document.hidden) return;
    items[current].classList.add('run');
    timer = setTimeout(() => { show((current + 1) % items.length, true); cycle(); }, period);
  }
  function choose(index) {
    touched = true;
    stop();
    show(index, false);
  }
  items.forEach((item, i) => {
    const button = item.querySelector('button');
    button.addEventListener('click', () => choose(i));
    if (fine) button.addEventListener('mouseenter', () => choose(i));
  });
  list.style.setProperty('--t', period + 'ms');
  whenVisible(list, on => { visible = on; cycle(); });
  document.addEventListener('visibilitychange', cycle);
  show(0, false);
}

// 2. The collage only moves while it is on screen.
const reel = document.querySelector('[data-reel]');
if (reel) {
  // Lazy loading misses tiles that slide in sideways, so load the whole collage once it is near.
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    reel.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
    near.disconnect();
  }, {rootMargin: '600px 0px'});
  near.observe(reel);
  if (!still) whenVisible(reel, on => reel.classList.toggle('live', on), 0);
}

// 2b. Models accordion: the chosen kind of shoe opens wide.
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

// 3. Portfolio: pairs rise into place as the visitor scrolls.
const reveal = document.querySelectorAll('[data-reveal]');
if (reveal.length) {
  if (still || !('IntersectionObserver' in window)) reveal.forEach(el => el.classList.add('in'));
  else {
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    }, {rootMargin: '0px 0px -8% 0px', threshold: 0.12});
    reveal.forEach(el => io.observe(el));
  }
}
