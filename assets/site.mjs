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

// Keep ordinary navigation free of call URLs. Only activate a phone link
// during a genuine tap on the number, or keyboard activation of that link.
window.addEventListener('click', event => {
  const link = event.target.closest?.('a[data-dial], a[href^="tel:" i]');
  if (!link) return;
  const dialog = document.querySelector('dialog[open]');
  const rect = link.getBoundingClientRect();
  const outside = event.detail > 0 && (event.clientX < rect.left - 1 || event.clientX > rect.right + 1 ||
    event.clientY < rect.top - 1 || event.clientY > rect.bottom + 1);
  if (!event.isTrusted || event.button !== 0 || outside || (dialog && !dialog.contains(link))) {
    event.preventDefault();
    return;
  }
  if (link.dataset.dial) {
    link.href = 'tel:' + link.dataset.dial;
    // Leave the default action to the browser. No synthetic click or redirect.
    setTimeout(() => link.setAttribute('href', '#contact-info'), 0);
  }
}, true);
const menu = document.getElementById('menu');
const header = document.getElementById('nav');
if (header) {
  const root = document.documentElement;
  let anchor = Math.max(0, window.scrollY);

  function showHeader() {
    root.classList.remove('nav-hidden');
    anchor = Math.max(0, window.scrollY);
  }

  window.addEventListener('scroll', () => {
    // Clamp Safari's elastic overscroll at both ends of the page.
    const y = Math.max(0, Math.min(window.scrollY, root.scrollHeight - root.clientHeight));
    if (y < header.offsetHeight || menu?.open || header.querySelector(':focus-visible')) {
      showHeader();
      anchor = y;
      return;
    }
    const hidden = root.classList.contains('nav-hidden');
    anchor = hidden ? Math.max(anchor, y) : Math.min(anchor, y);
    if (hidden ? anchor - y >= 6 : y - anchor >= 14) {
      root.classList.toggle('nav-hidden', !hidden);
      anchor = y;
    }
  }, {passive:true});
  header.addEventListener('focusin', showHeader);
  window.addEventListener('pageshow', showHeader);
}

if (menu) {
  const opener = document.getElementById('menu-open');
  opener.addEventListener('click', event => {
    event.preventDefault();
    menu.showModal();
    opener.setAttribute('aria-expanded','true');
  });
  document.getElementById('menu-close').addEventListener('click', event => {
    event.preventDefault();
    menu.close();
  });
  // Keep the link attached to an open dialog throughout native activation.
  // Local anchors need the rest of the page to be active for scrolling.
  menu.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.origin === location.origin && link.pathname === location.pathname &&
        link.search === location.search && link.hash) {
      menu.close();
    }
  });
  // Back/forward cache may restore the page with a modal still open.
  window.addEventListener('pageshow', event => {
    if (event.persisted && menu.open) menu.close();
  });
  menu.addEventListener('close', () => opener.setAttribute('aria-expanded','false'));
}

export function goal(name, params) {
  if (document.documentElement.dataset.analyticsState !== 'on' || typeof window.ym !== 'function') return;
  window.ym(counter, 'reachGoal', name, params);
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
    : a.closest('.menu') ? 'menu' : a.closest('header') ? 'header' : a.closest('#prices') ? 'prices'
    : a.closest('[data-page-type="article"]') ? 'article' : a.closest('.cx') ? 'catalog' : 'page';
  const section = url.pathname.match(/^\/catalog\/(classic|boots|loafers|sneakers|soft)\/$/)?.[1];
  if (section || (url.pathname === '/catalog/' && ['classic', 'boots', 'slipon', 'sneakers', 'soft'].includes(id))) {
    Object.assign(a.dataset, {analytics:'category', analyticsCategory:category(section || id),
      analyticsCatalog:category(section || id), analyticsPlacement:place, analyticsButton:place + '_' + category(section || id)});
  } else if (url.pathname === '/vyezd-mastera/' || (url.pathname === '/' && id === 'prices')) {
    const control = id || 'master_visit';
    Object.assign(a.dataset, {analytics:'ui', analyticsControl:control, analyticsAction:'navigate',
      analyticsPlacement:place, analyticsButton:place+'_'+control});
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
