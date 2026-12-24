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
export function goal(name, params) {
  if (document.documentElement.dataset.analyticsState !== 'on' || typeof window.ym !== 'function') return;
  window.ym(counter, 'reachGoal', name, params);
}

const category = key => key === 'slipon' ? 'loafers' : key;
for (const a of document.querySelectorAll('a[href]')) {
  if (a.dataset.analytics) continue;
  const url = new URL(a.href);
  if (url.origin !== location.origin) continue;
  const id = url.hash.slice(1);
  const place = a.closest('.stage') ? 'hero' : a.closest('footer') ? 'footer'
    : a.closest('.menu') ? 'menu' : a.closest('header') ? 'header' : a.closest('#price') ? 'prices'
    : a.closest('.further') ? 'related' : a.closest('[data-page-type="article"]') ? 'article'
    : a.closest('[data-page-type="journal"]') ? 'journal' : a.closest('.cx') ? 'catalog' : 'page';
  const article = url.pathname.match(/^\/journal\/([a-z0-9-]+)\/$/)?.[1];
  // Links in the table of contents and in the sources stay on the same page.
  if (article || url.pathname === '/journal/') {
    if (url.pathname === location.pathname) continue;
    Object.assign(a.dataset, article ? {analytics:'article', analyticsArticle:article} : {analytics:'journal'},
      {analyticsPlacement:place, analyticsButton:place + (article ? '_article' : '_journal')});
    continue;
  }
  // The models live on the home page: from any other page a link to them opens a category.
  const model = location.pathname !== '/' && url.pathname === '/' && id.match(/^model-(classic|boots|loafers|sneakers|soft)$/)?.[1];
  if (model) {
    Object.assign(a.dataset, {analytics:'category', analyticsCategory:model, analyticsCatalog:model, analyticsPlacement:place,
      analyticsButton:place + '_' + model});
    continue;
  }
  const section = url.pathname.match(/^\/catalog\/(classic|boots|loafers|sneakers|soft)\/$/)?.[1];
  if (section || (url.pathname === '/catalog/' && ['classic', 'boots', 'slipon', 'sneakers', 'soft'].includes(id))) {
    Object.assign(a.dataset, {analytics:'category', analyticsCategory:category(section || id),
      analyticsCatalog:category(section || id), analyticsPlacement:place, analyticsButton:place + '_' + category(section || id)});
  } else if (url.pathname === '/vyezd-mastera/' || (url.pathname === '/' && ['price', 'prices'].includes(id))) {
    const control = id ? 'prices' : 'master_visit';
    Object.assign(a.dataset, {analytics:'ui', analyticsControl:control, analyticsAction:'navigate',
      analyticsPlacement:place, analyticsButton:place+'_'+control});
  } else if (url.pathname === '/catalog/' && !id || ['meet','meet-home','zayavka'].includes(id) ||
      (location.pathname !== '/' && url.pathname === '/' && id === 'catalog')) {
    Object.assign(a.dataset,{analytics:'ui', analyticsControl:id || 'catalog', analyticsAction:'navigate',
      analyticsPlacement:place, analyticsButton:place+'_'+(id || 'catalog')});
    if (!id || id === 'catalog') a.dataset.analyticsCatalog = 'all';
  }
}

// The landing page script sends its form without importing this module.
window.breter = {campaign, goal};
