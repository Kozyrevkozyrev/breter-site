const counter = 113166068;
const campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const campaignKey = 'breter_visit_campaign';

export function campaign() {
  let current = {};
  const params = new URLSearchParams(location.search);
  for (const key of campaignKeys) {
    const value = params.get(key)?.trim().slice(0, 200);
    if (value) current[key] = value;
  }
  try {
    if (Object.keys(current).length) sessionStorage.setItem(campaignKey, JSON.stringify(current));
    else current = JSON.parse(sessionStorage.getItem(campaignKey) || '{}') || {};
  } catch { /* Campaign data is optional. */ }
  return current;
}
campaign();

const menu = document.getElementById('menu');
if (menu) {
  const opener = document.getElementById('menu-open');
  opener.addEventListener('click', () => {
    menu.showModal();
    opener.setAttribute('aria-expanded','true');
  });
  document.getElementById('menu-close').addEventListener('click', () => menu.close());
  menu.addEventListener('click', event => { if (event.target.closest('a[href]')) menu.close(); });
  menu.addEventListener('close', () => opener.setAttribute('aria-expanded','false'));
}

export function goal(name, params) {
  if (document.documentElement.dataset.analyticsState !== 'on' || typeof window.ym !== 'function') return;
  window.ym(counter, 'reachGoal', name, params);
}

const heroFilm = document.getElementById('hero-film');
if (heroFilm) {
  const toggle = document.getElementById('hero-film-toggle');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let requested = !motion.matches;
  let inView = true;
  let framePending = false;
  let mediaFailed = Boolean(heroFilm.error) || (heroFilm.networkState === 3 && Boolean(heroFilm.currentSrc));
  const showFrame = () => {
    if (!heroFilm.paused && !heroFilm.error && heroFilm.readyState >= 2) heroFilm.classList.add('has-frame');
  };
  const awaitFrame = () => {
    if (framePending || heroFilm.classList.contains('has-frame')) return;
    if (heroFilm.requestVideoFrameCallback) {
      framePending = true;
      heroFilm.requestVideoFrameCallback(() => { framePending = false; showFrame(); });
    } else if (heroFilm.currentTime > 0) {
      showFrame();
    }
  };
  for (const name of ['playing','timeupdate']) heroFilm.addEventListener(name, awaitFrame);
  for (const name of ['emptied','waiting']) {
    heroFilm.addEventListener(name, () => heroFilm.classList.remove('has-frame'));
  }
  function showCoverOnError() {
    mediaFailed = true;
    requested = false;
    heroFilm.classList.remove('has-frame');
    heroFilm.pause();
    syncButton();
  }
  heroFilm.addEventListener('error', showCoverOnError);
  heroFilm.querySelector('source:last-child').addEventListener('error', showCoverOnError);
  const update = () => {
    if (requested && !mediaFailed && inView && !document.hidden) heroFilm.play().then(awaitFrame,syncButton);
    else heroFilm.pause();
    syncButton();
  };
  function syncButton() {
    const showPlay = heroFilm.paused || mediaFailed;
    toggle.setAttribute('aria-label', showPlay ? 'Воспроизвести фоновое видео' : 'Приостановить фоновое видео');
    toggle.firstElementChild.textContent = showPlay ? '▷' : 'Ⅱ';
  }
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const retry = mediaFailed || Boolean(heroFilm.error) || heroFilm.networkState === 3;
    requested = heroFilm.paused || retry;
    if (retry) {
      mediaFailed = false;
      framePending = false;
      heroFilm.load();
    }
    update();
  });
  heroFilm.addEventListener('play', syncButton);
  heroFilm.addEventListener('pause', syncButton);
  motion.addEventListener('change', () => { requested = !motion.matches; update(); });
  document.addEventListener('visibilitychange', update);
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    update();
  }).observe(heroFilm);
  update();
}

const fittingFilm = document.getElementById('fitting-film');
if (fittingFilm && 'IntersectionObserver' in window) {
  let inView = false;
  let pausedByVisitor = false;
  const isVisible = () => inView && !document.hidden;
  function updatePlayback() {
    if (!isVisible()) fittingFilm.pause();
    else if (!pausedByVisitor) fittingFilm.play().catch(() => {});
  }
  fittingFilm.addEventListener('pause', () => { if (isVisible()) pausedByVisitor = true; });
  fittingFilm.addEventListener('play', () => {
    pausedByVisitor = false;
    if (!isVisible()) fittingFilm.pause();
  });
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio >= .15;
    updatePlayback();
  }, {threshold:[0,.15]}).observe(fittingFilm);
  document.addEventListener('visibilitychange', updatePlayback);
}
const reviewFilm = document.querySelector('.review-film');
reviewFilm?.addEventListener('play', () => { reviewFilm.classList.add('started'); }, {once:true});

const category = key => key === 'slipon' ? 'loafers' : key;
for (const a of document.querySelectorAll('a[href]')) {
  if (a.dataset.analytics) continue;
  const url = new URL(a.href);
  if (url.origin !== location.origin) continue;
  const id = url.hash.slice(1);
  const place = a.closest('.stage') ? 'hero' : a.closest('footer') ? 'footer'
    : a.closest('.menu') ? 'menu' : a.closest('header') ? 'header' : 'catalog';
  if (url.pathname === '/catalog/' && ['classic', 'boots', 'slipon', 'sneakers', 'soft'].includes(id)) {
    Object.assign(a.dataset, {analytics:'category', analyticsCategory:category(id),
      analyticsCatalog:category(id), analyticsPlacement:place, analyticsButton:place + '_' + category(id)});
  } else if (url.pathname === '/catalog/' && !id || ['meet','zayavka'].includes(id)) {
    Object.assign(a.dataset,{analytics:'ui', analyticsControl:id || 'catalog', analyticsAction:'navigate',
      analyticsPlacement:place, analyticsButton:place+'_'+(id || 'catalog')});
    if (!id) a.dataset.analyticsCatalog = 'all';
  }
}

if (location.pathname === '/' || location.pathname === '/index.html') {
  const anchors = {home:'top', catalog:'models', process:'method', booking:'zayavka', contacts:'contact-info',
    reviews:'story', alteration:'zayavka', founder:'contact-info', workshop:'method', production:'method',
    faq:'meet', bespoke:'prices'};
  function followBookmark() {
    const id = location.hash.slice(1);
    if (id === 'journal') { location.replace('/journal/' + location.search); return; }
    if (!Object.hasOwn(anchors,id)) return;
    const section = document.getElementById(anchors[id]);
    if (section) {
      history.replaceState(history.state,'',location.pathname + location.search + '#' + section.id);
      section.scrollIntoView();
    }
  }
  followBookmark();
  addEventListener('hashchange', followBookmark);
}
