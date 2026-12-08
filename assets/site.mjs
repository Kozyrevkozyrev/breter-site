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

export function goal(name, params) {
  if (document.documentElement.dataset.analyticsState !== 'on' || typeof window.ym !== 'function') return;
  window.ym(counter, 'reachGoal', name, params);
}

const category = key => key === 'slipon' ? 'loafers' : key;
const dock = document.querySelector('.live-channels');
const requestForm = document.getElementById('zayavka');
if (dock && requestForm && 'IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {dock.hidden = entry.isIntersecting;}).observe(requestForm);
}
for (const a of document.querySelectorAll('a[href]')) {
  if (a.dataset.analytics || a.dataset.pdf) continue;
  const url = new URL(a.href);
  if (url.origin !== location.origin) continue;
  const id = url.hash.slice(1);
  const place = a.closest('.stage') ? 'hero' : a.closest('footer') ? 'footer'
    : a.closest('.menu') ? 'menu' : a.closest('header') ? 'header' : 'catalog';
  if (url.pathname === '/catalog/' && ['classic', 'boots', 'slipon', 'sneakers', 'soft'].includes(id)) {
    Object.assign(a.dataset, {analytics:'category', analyticsCategory:category(id),
      analyticsCatalog:category(id), analyticsPlacement:place, analyticsButton:place + '_' + category(id)});
  } else if (url.pathname === '/catalog/' && !id || ['meet','zayavka'].includes(id) && !a.dataset.pair) {
    Object.assign(a.dataset,{analytics:'ui', analyticsControl:id || 'catalog', analyticsAction:'navigate',
      analyticsPlacement:place, analyticsButton:place+'_'+(id || 'catalog')});
    if (!id) a.dataset.analyticsCatalog = 'all';
  }
}

document.addEventListener('click', event => {
  const card = event.target.closest('a[data-pair]');
  if (!card) return;
  const key = card.dataset.pair;
  goal('b2_ui_click', {page_path:'/catalog/', placement:'model_card', action:'open',
    button_id:'model_meeting', model_id:key, category:category(key.split('-')[0]), purpose:'model'});
});

const pdfDialog = document.getElementById('catalog-pdf');
if (pdfDialog) {
  const download = pdfDialog.querySelector('a[download]');
  const cover = pdfDialog.querySelector('img');
  let currentCategory, opener;
  function pdfGoal(action) {
    const file = new URL(download.href).pathname;
    const payload = {page_path:'/catalog/',category:currentCategory,placement:action === 'open' ? 'catalog' : 'pdf_dialog',
      button_id:'catalog_' + currentCategory + '_pdf_' + (action === 'open' ? 'open' : 'download'),
      origin_block:'catalog',purpose:'catalog',destination_type:'pdf',file_path:file,action};
    goal('b2_cat_' + currentCategory + '_catalog_pdf_' + action, payload);
    goal('b2_ui_click', payload);
  }
  for (const link of document.querySelectorAll('a[data-pdf]')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || typeof pdfDialog.showModal !== 'function') return;
      event.preventDefault();
      opener = link;
      currentCategory = link.dataset.pdf;
      cover.src = '/assets/catalog-heroes/' + currentCategory + '-catalog.webp';
      download.href = link.href;
      pdfDialog.showModal();
      pdfGoal('open');
    });
  }
  download.addEventListener('click', () => pdfGoal('download_click'));
  pdfDialog.querySelector('.pdf-close').addEventListener('click', () => pdfDialog.close());
  pdfDialog.addEventListener('click', event => { if (event.target === pdfDialog) {
    const r = pdfDialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) pdfDialog.close();
  }});
  pdfDialog.addEventListener('close', () => opener?.focus({preventScroll:true}));
}

if (location.pathname === '/' || location.pathname === '/index.html') {
  const anchors = {home:'top',catalog:'models',process:'method',booking:'zayavka',contacts:'contact-info',reviews:'story'};
  const previous = new Set(['prices','alteration','founder','workshop','production','faq','journal','bespoke']);
  function followBookmark() {
    const id = location.hash.slice(1);
    if (!id || document.getElementById(id)) return;
    if (anchors[id]) document.getElementById(anchors[id])?.scrollIntoView();
    else if (previous.has(id)) location.replace('/atelier/' + location.search + location.hash);
  }
  followBookmark();
  addEventListener('hashchange', followBookmark);
}
