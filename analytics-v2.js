// One counter and one delegated event pipeline on every public page.
(() => {
  'use strict';
  if (window.__breterAnalyticsV2) return;
  window.__breterAnalyticsV2 = true;
  const COUNTER=113166068, KEY='breter_analytics_preference', LEGACY='breter_privacy_choice';
  const body=document.body, pageType=body.dataset.pageType || 'other';
  const categories=new Set(['boots','sneakers','classic','loafers','soft']);
  const placements=new Set(['hero','header','dock','menu','footer','alteration','catalog','prices','founder','booking','model_card','model_viewer','article','related','journal','workshop','reviews','page','legal','contact_dialog','phone_dialog','models','facts','meeting']);
  const token=value=>typeof value==='string' && /^[a-z0-9_-]{1,100}$/.test(value) ? value : undefined;
  let pref,legacy; try {pref=localStorage.getItem(KEY);legacy=JSON.parse(localStorage.getItem(LEGACY));} catch {}
  const privacySignal=navigator.globalPrivacyControl===true;
  const consentWithTazeros='on-with-tazeros';
  let enabled=!privacySignal&&(pref===consentWithTazeros||pref==='on'||pref!=='off'&&legacy?.analytics!==false), started=false;
  const pagePath=/^\/(?:[a-z0-9_-]+\/)*(?:[a-z0-9_-]+\.html)?$/.test(body.dataset.pagePath||'') ? body.dataset.pagePath : '/unknown';
  const catalogIds=new Set([...categories,'all']);
  const pdfCatalog = {
    '/catalog/classic/': { category: 'classic', file: '/downloads/Breter-Classic-2026.pdf' },
    '/catalog/boots/': { category: 'boots', file: '/downloads/Breter-Boots-2026-2027.pdf' },
  }[pagePath];
  const pdfDialog = pdfCatalog ? document.getElementById(pdfCatalog.category + '-pdf') : null;
  for (const name of ['pdf_dialog','other_catalogs','address_dialog']) placements.add(name);
  let sequence=0;
  const triggerClicks=new WeakMap(), dialogEnds=new WeakMap();
  // One key per activation, shared by existing goals describing that same action.
  const stamp=()=>pdfCatalog ? {action_id:crypto.randomUUID(),event_time_ms:Date.now(),event_seq:++sequence} : {};
  function details(source, action, purpose, destination, clicked=source, modal=null) {
    if(!pdfCatalog)return {};
    const result={page_path:pagePath,category:pdfCatalog.category,block_id:clicked.placement,
      button_id:clicked.button_id,action,purpose,destination_type:destination,
      origin_block:source.placement,origin_button_id:source.button_id};
    if(modal)result.modal_id=modal;
    return result;
  }
  let pdfOrigin = null;
  let contactContext=null, opening=null;
  function sendPdfGoal(action, trace) {
    if (!pdfOrigin) return;
    const category = pdfCatalog.category;
    const download=action==='download_click';
    const clicked=download ? {placement:'pdf_dialog',button_id:pdfOrigin.placement+'_'+category+'_pdf_download'} : pdfOrigin;
    const params={placement:clicked.placement,control_id:download?'catalog-pdf-download':'catalog-pdf',
      ...details(pdfOrigin,action,'catalog','pdf',clicked,pdfDialog.id),file_path:pdfCatalog.file,...trace};
    send('b2_cat_' + category + '_' + pdfOrigin.placement + '_pdf_' + action, params);
    send('b2_ui_click',params);
  }
  const isRoute=p=>categories.has(p.category) && pagePath==='/catalog/'+p.category+'/' &&
    p.purpose==='catalog' && ['hero','catalog'].includes(p.placement) && p.button_id===p.placement+'_catalog_request';
  function routeEvent(action, extra={}) {
    const {source, id}=opening;
    send('b2_cat_'+source.category+'_'+source.placement+'_'+action,{...source,opening_id:id,event_time_ms:Date.now(),...extra});
  }
  function finishOpening(trace) {
    if(opening){
      const source=opening.source, clicked={placement:'contact_dialog',button_id:'contact-choice_close'};
      send('b2_catalog_picker_close',{...source,opening_id:opening.id,had_choice:opening.chosen,event_time_ms:Date.now(),
        ...details(source,'close','catalog','internal',clicked,'contact-choice'),...(trace||stamp())});
    }
    opening=null;
  }
  const context=el=>{
    const d=el?.dataset||{}, p={placement:placements.has(d.analyticsPlacement)?d.analyticsPlacement:'page',purpose:['model','alteration','tailoring','question','catalog'].includes(d.analyticsPurpose)?d.analyticsPurpose:'contact'};
    const category=d.analyticsCategory || body.dataset.categoryId;
    if(categories.has(category))p.category=category;
    const model=d.analyticsModel || d.model;
    if(p.category && new RegExp('^'+p.category+'-[0-9]+$').test(model||''))p.model_id=model;
    p.page_path=pagePath;
    p.button_id=token(d.analyticsButton)||'unknown';
    if(catalogIds.has(d.analyticsCatalog))p.catalog_id=d.analyticsCatalog;
    return p;
  };
  const resetState=()=>{document.documentElement.dataset.analyticsState=enabled&&started?'on':'off';document.dispatchEvent(new CustomEvent('breter:analytics-state'));};
  function start() {
    if (!enabled) return;
    if (pref === consentWithTazeros && location.hostname === 'bretershop.ru' && !document.querySelector('script[data-breter-tazeros]')) {
      window.tazeros_stats_config = {site_id: 1794216559, permission: 'yes'};
      const script = document.createElement('script');
      script.async = true;
      script.dataset.breterTazeros = '';
      script.src = 'https://stats.tazeros.com/v5.js';
      document.head.append(script);
    }
    if (started) return;
    started=true;
    if (location.hostname === 'bretershop.ru' && !document.querySelector('script[data-breter-webvisor]')) {
      for (const element of document.querySelectorAll('form, .ym-hide-content, .mf-excluded, [contenteditable="true"]')) {
        element.classList.add('wv-block');
      }
      const tracker = document.createElement('script');
      tracker.async = true;
      tracker.dataset.breterWebvisor = '';
      tracker.dataset.site = 'bretershop.ru';
      tracker.src = '/wv.js';
      document.head.append(tracker);
    }
    if (location.hostname === 'bretershop.ru' && !document.querySelector('script[data-breter-gtm]')) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});
      const container = document.createElement('script');
      container.async = true;
      container.dataset.breterGtm = '';
      container.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-MF69RXPG';
      document.head.append(container);
    }
    if (location.hostname === 'bretershop.ru' && !document.querySelector('script[data-breter-mouseflow]')) {
      window._mfq = window._mfq || [];
      const recorder = document.createElement('script');
      recorder.defer = true;
      recorder.src = 'https://cdn.mouseflow.com/projects/5b4a98a2-befd-4dee-9d11-4d5f80a9c10e.js';
      recorder.dataset.breterMouseflow = '';
      document.head.append(recorder);
    }
    // Standard asynchronous queue precedes every handler and preserves early clicks.
    window.ym=window.ym||function(){(window.ym.a=window.ym.a||[]).push(arguments);};
    window.ym.l=Date.now();
    if(!document.querySelector('script[data-breter-metrica]')){
      const s=document.createElement('script');s.async=true;s.src='https://mc.yandex.ru/metrika/tag.js?id='+COUNTER;s.dataset.breterMetrica='';document.head.append(s);
    }
    window.ym(COUNTER,'init',{ssr:true,webvisor:true,clickmap:true,ecommerce:'dataLayer',referrer:document.referrer,url:location.href,accurateTrackBounce:true,trackLinks:true});
    resetState();
    if(pageType==='home'||pageType==='catalog'||categories.has(body.dataset.categoryId)){
      let from;
      try{from=new URL(document.referrer);}catch{}
      const entry=from?.origin===location.origin?(from.pathname==='/'?'from_home':'internal'):'landing';
      send('b2_catalog_page_view',{page_path:pagePath,entry,...(pageType==='category'?{category:body.dataset.categoryId}:{})});
    }
  }
  function send(name,params={},callback) {
    if(!enabled||!started)return false;
    try {window.ym(COUNTER,'reachGoal',name,{site_version:'bretershop_v2',page_type:pageType,...params},callback);return true;} catch {return false;}
  }
  function trackLink(event,el,name,params) {
    // Never trade the browser's original user gesture for an analytics callback.
    if (el.closest('#menu, #nav')) {send(name,params);return;}
    // A bounded delay only for ordinary same-tab page navigation. Hash jumps stay immediate.
    let url;try{url=new URL(el.href,location.href);}catch{}
    const wait=el.tagName==='A'&&url&&/^https?:$/.test(url.protocol)&&!el.hasAttribute('download')&&(!el.target||el.target==='_self')&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&event.button===0&&(url.origin!==location.origin||url.pathname!==location.pathname||url.search!==location.search)&&enabled&&started;
    if(!wait){send(name,params);return;}
    event.preventDefault();let done=false;
    const resume=()=>{if(done)return;done=true;location.assign(url.href);};
    const timer=setTimeout(resume,350);
    if(!send(name,params,()=>{clearTimeout(timer);resume();})){clearTimeout(timer);resume();}
  }
  document.addEventListener('breter:sewing-order', event => {
    if (pageType === 'home' && ['standard','bespoke'].includes(event.detail))
      send('b2_sewing_order_success',{placement:'prices',offer:event.detail,page_path:pagePath});
  });
  // Capture at window: the home page's document capture handler stops anchor bubbling.
  window.addEventListener('click',event=>{
    const el=event.target.closest?.('[data-analytics]');
    if(!el||el.disabled||el.getAttribute('aria-disabled')==='true'||el.closest('[inert]'))return;
    const d=el.dataset,kind=d.analytics,p=context(el);
    const trace=stamp(), modal=el.closest('dialog')?.id;
    if(pdfCatalog && d.modal)triggerClicks.set(el,trace);
    if(pdfCatalog && modal && el.hasAttribute('data-close'))dialogEnds.set(el.closest('dialog'),trace);
    if (pdfDialog?.open && pdfDialog.contains(el) && el.matches('a[download]') &&
        el.origin === location.origin && el.pathname === pdfCatalog.file) {
      sendPdfGoal('download_click',trace);return;
    }
    if(pdfDialog && (d.modal===pdfDialog.id || el.matches('.catalog-pdf-download')))return;
    if(kind==='model-view'||kind==='contact-open')return; // Sent only after successful opening.
    if(kind==='catalog-channel'){
      // The first tap on a closed category card only unfolds it: the page cancels that click after this handler.
      setTimeout(()=>{
        if(!event.defaultPrevented)send('b2_catalog_channel_click',{...p,...details(p,'open_channel','catalog','channel'),messenger:d.analyticsMessenger,...trace});
      },0);
      return;
    }
    if(kind==='catalog-all') {
      if(pageType==='home'&&el.matches('#home .hero-actions a.button'))trackLink(event,el,'b2_catalog_all_click',{placement:'hero',button_id:'hero_catalog_all',catalog_id:'all',page_path:pagePath});
      return;
    }
    if(kind==='pair-meeting' && p.category && token(d.pair)){
      const params={...p, model_id:d.pair, action:'open'};
      send('b2_ui_click',params);
      trackLink(event,el,'b2_model_discuss',params);
      return;
    }
    if(kind.startsWith('contact-')) {
      if(kind==='contact-phone' && !event.isTrusted) return;
      const channel=kind.slice(8);
      if(!['telegram','max','whatsapp','phone'].includes(channel))return;
      const payload=el.closest('#contact-choice') ? {...(contactContext||{placement:'contact_dialog',purpose:'contact'})} : p;
      payload.page_path=pagePath;
      payload.button_id ||= 'unknown';
      payload.messenger=channel;
      // Messenger handoff is always immediate, including same-tab links and unavailable Metrica.
      const picker=el.closest('#contact-choice');
      const isCatalogPicker = picker && payload.purpose==='catalog' &&
        ((channel==='telegram' && el.hostname==='t.me' && el.pathname.startsWith('/+')) ||
         (channel==='max' && el.hostname==='max.ru' && el.pathname.startsWith('/join/')));
      const destination=isCatalogPicker?'channel':channel==='phone'?'phone':'chat';
      const purpose=payload.purpose==='catalog'?'catalog':'contact';
      const extra={...details(payload,'open_'+destination,purpose,destination,p,modal),...trace};
      if(pdfCatalog && channel==='phone')delete payload.messenger;
      if(opening && picker?.open){
        opening.chosen=true;dialogEnds.set(picker,trace);
        routeEvent(channel,{...extra,...(channel==='phone'?{}:{messenger:channel})});
        if(pdfCatalog)payload.opening_id=opening.id;
      }
      Object.assign(payload,extra);
      if(pdfCatalog && !picker && p.placement==='founder')send('b2_alexey_banner_click',payload);
      send(isCatalogPicker ? 'b2_catalog_channel_click' : 'b2_contact_'+channel, payload);
      return;
    }
    const simple={category:'b2_catalog_category_open',article:'b2_article_open',journal:'b2_journal_open',portfolio:'b2_portfolio_click',route:'route_click','video-open':'b2_video_open','video-external':'b2_video_external',alteration:'b2_alteration_click'};
    if(simple[kind]){
      const params={placement:p.placement,page_path:pagePath};
      if(d.analyticsButton)params.button_id=p.button_id;
      if(p.catalog_id)params.catalog_id=p.catalog_id;
      if(categories.has(d.analyticsCategory))params.category=d.analyticsCategory;
      if(kind==='article'&&token(d.analyticsArticle))params.article_id=d.analyticsArticle;
      if(kind.startsWith('video-')&&/^-?\d+_\d+$/.test(d.analyticsVideo||''))params.video_id=d.analyticsVideo;
      if(kind==='alteration')params.action='section_jump';
      if(pdfCatalog){
        if(kind==='category')params.target_category=d.analyticsCategory;
        Object.assign(params,details(p,kind==='route'?'open_map':kind==='video-open'?'play':'navigate','navigation',
          kind==='route'?'map':kind==='video-external'?'video':'internal',p,modal),trace);
      }
      if(d.analyticsCatalogFlow==='direct'&&['telegram','max'].includes(d.analyticsMessenger)){
        params.messenger=d.analyticsMessenger;
        send(simple[kind],params); // Preserve the existing direct-portfolio goal, without a second goal.
      } else trackLink(event,el,simple[kind],params);
      return;
    }
    if(kind==='ui'&&d.analyticsAction!=='search'){
      const action=token(d.analyticsAction)||'click';
      if(pageType==='home' && p.catalog_id==='all' && d.analyticsControl==='catalog' && el.pathname==='/catalog/' && !el.hash)
        send('b2_catalog_all_click',{placement:p.placement,button_id:p.button_id,catalog_id:'all',page_path:pagePath});
      const source=modal===pdfDialog?.id && pdfOrigin ? pdfOrigin : modal==='contact-choice' && contactContext ? contactContext : p;
      trackLink(event,el,'b2_ui_click',{placement:p.placement,page_path:pagePath,control_id:token(d.analyticsControl)||'control',action,
        ...(p.catalog_id?{catalog_id:p.catalog_id,button_id:p.button_id}:{}),
        ...details(source,action,'navigation','internal',p,modal),...trace});
    }
  },true);
  document.addEventListener('breter:dialog-open',event=>{
    const {id,trigger}=event.detail||{};
    if(!document.getElementById(id)?.open||trigger?.disabled||trigger?.getAttribute('aria-disabled')==='true')return;
    const trace=triggerClicks.get(trigger)||stamp();
    if(trigger)triggerClicks.delete(trigger);
    dialogEnds.delete(document.getElementById(id));
    if (pdfDialog && id === pdfDialog.id) {
      const placement = trigger?.dataset.analyticsPlacement;
      pdfOrigin = trigger?.dataset.modal === id && placements.has(placement) ? {placement,button_id:placement+'_'+pdfCatalog.category+'_pdf_open'} : null;
      sendPdfGoal('open',trace);
      return;
    }
    if(id==='model-viewer'){const p=context(trigger);if(p.model_id)send('b2_model_view',{category:p.category,model_id:p.model_id});return;}
    if(id!=='contact-choice')return;
    finishOpening();
    contactContext=context(trigger);
    const openParams={...contactContext,...details(contactContext,'open',contactContext.purpose==='catalog'?'catalog':'contact','internal',contactContext,id),...trace};
    if(isRoute(contactContext)){
      opening={source:contactContext,id:crypto.randomUUID(),chosen:false};
      routeEvent('open',openParams);
      if(pdfCatalog)openParams.opening_id=opening.id;
    } // Fresh object: general questions cannot inherit a previous model.
    if(contactContext.model_id)send('b2_model_discuss',openParams);
    if(contactContext.purpose==='alteration')send('b2_alteration_click',{placement:contactContext.placement,action:'contact_open'});
    send('b2_contact_menu_open',openParams);
  });
  pdfDialog?.addEventListener('close', () => {
    if (!pdfDialog.open) pdfOrigin = null;
  });
  document.getElementById('contact-choice')?.addEventListener('close',event=>{if(!event.target.open){finishOpening(dialogEnds.get(event.target));dialogEnds.delete(event.target);contactContext=null;}});
  let searchTimer;
  // The query itself is never sent, only whether the journal had an answer.
  const journalSearch=document.querySelector('.journal-tools input');
  journalSearch?.addEventListener('input',()=>{
    clearTimeout(searchTimer);
    if(!journalSearch.value.trim())return;
    searchTimer=setTimeout(()=>send('b2_ui_click',{placement:'journal',control_id:'journal-search',action:'search',has_results:Boolean(document.querySelector('#journal-items [data-topic]:not([hidden])'))}),500);
  });
  // Keyboard arrows do not produce click events; preserve the same diagnostic vocabulary.
  document.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const viewer=event.target.closest?.('#model-viewer'),gallery=event.target.closest?.('.gallery-viewport');
    if(viewer?.open||gallery)send('b2_ui_click',{placement:viewer?'model_viewer':'workshop',control_id:viewer?'model-angle':'gallery-angle',action:'change_photo'});
  });
  // The previous implementation's engagement semantics: trusted activity, visible document,
  // 30-second idle cutoff, no scheduler gaps over 1.5s. See docs/analytics-acceptance.md.
  let lastActivity=-Infinity,lastTick=performance.now(),activeMs=0;
  const engagement=new Set(),views=[...document.querySelectorAll('[data-analytics-section]')].map(element=>({element,id:element.dataset.analyticsSection,since:null,done:false}));
  for(const element of document.querySelectorAll('[data-analytics-catalog-flow="picker"]')){
    const source=context(element);
    if(isRoute(source))views.push({element,source,since:null,done:false});
  }
  const founder=pdfCatalog && document.getElementById('classic-direct-contact');
  if(founder)views.push({element:founder,founder:true,since:null,done:false});
  let lastScroll=-Infinity;
  function visibleSection(element,wholeBanner=false) {
    if(document.hidden||document.querySelector('dialog[open]'))return false;
    const r=element.getBoundingClientRect(),header=document.querySelector('.site-header');
    const h=header?.getBoundingClientRect(),top=Math.max(0,h&&h.top<=0?Math.max(0,h.bottom):0);
    const bottom=innerHeight,available=bottom-top;
    if(r.width<=0||r.height<=0||available<=0)return false;
    const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right);
    if(right<=left)return false;
    const a=Math.max(top,r.top),b=Math.min(bottom,r.bottom);
    const required=wholeBanner ? r.height*.5*r.width/(right-left) : Math.min(r.height,available)*.5;
    if(b-a<required)return false;
    // Hit-test strips against the actual painted surface, including sticky cards and fixed overlays.
    // Count only strips whose three interior sample points belong to this section.
    let visible=0; const step=Math.min(8,required/10);
    for(let y=a;y<b;y+=step){
      const size=Math.min(step,b-y),yy=y+size/2;
      if([.2,.5,.8].every(f=>{const hit=document.elementFromPoint(left+(right-left)*f,yy);return hit&&element.contains(hit);}))visible+=size;
    }
    return visible>=required;
  }
  function tick() {
    const now=performance.now(),delta=now-lastTick;
    if(enabled&&started&&!document.hidden&&delta>=0&&delta<=1500){
      activeMs+=Math.max(0,Math.min(now,lastActivity+30000)-lastTick);
      for(const n of [30,60])if(!engagement.has(n)&&activeMs>=n*1000){engagement.add(n);send('engagement_active_'+n);}
    }
    lastTick=now;
    for(const record of views){
      if(record.done)continue;
      if(!enabled||!started||(!record.founder && now-lastScroll<150)||!visibleSection(record.element,record.founder)){record.since=null;continue;}
      if(record.since===null)record.since=now;
      if(now-record.since<(record.founder?1000:2000))continue;
      record.done=true;
      if(record.founder)send('b2_alexey_banner_view',{page_path:pagePath,category:pdfCatalog.category,placement:'founder',block_id:'founder',
        section_id:founder.id,action:'view',purpose:'contact',destination_type:'internal',...stamp()});
      else if(record.source)send('b2_catalog_button_view',{...record.source,...details(record.source,'view','catalog','internal')});
      else send('b2_section_view',{section_id:token(record.id),...(pdfCatalog?{page_path:pagePath,category:pdfCatalog.category,block_id:record.id,action:'view'}:{})});
    }
  }
  const activity=event=>{if(event.isTrusted&&enabled&&started&&!document.hidden){tick();lastActivity=performance.now();}};
  for(const type of ['pointerdown','keydown','touchstart','wheel'])document.addEventListener(type,activity,{passive:true,capture:true});
  window.addEventListener('scroll',event=>{activity(event);lastScroll=performance.now();views.forEach(v=>{if(!v.founder||!visibleSection(v.element,true))v.since=null;});},{passive:true});
  const reset=()=>{views.forEach(v=>{v.since=null;});lastTick=performance.now();if(document.hidden)lastActivity=-Infinity;};
  document.addEventListener('visibilitychange',reset);
  document.addEventListener('breter:analytics-state',()=>{activeMs=0;lastActivity=-Infinity;reset();});
  new MutationObserver(reset).observe(body,{attributes:true,attributeFilter:['open'],subtree:true});
  setInterval(tick,250);
  const notice = document.querySelector('.cookie-notice');
  const noticeKey = 'breter_cookie_notice';
  function syncNotice() {
    if (!notice) return;
    let dismissed = false;
    try { dismissed = localStorage.getItem(noticeKey) === 'seen'; } catch {}
    notice.hidden = dismissed;
  }
  syncNotice();
  notice?.querySelector('[data-cookie-ok]').addEventListener('click', () => {
    notice.hidden = true;
    try { localStorage.setItem(noticeKey, 'seen'); } catch {}
  });
  window.addEventListener('storage', event => { if (event.key === noticeKey) syncNotice(); });
  function clean() {
    for(const part of document.cookie.split(';')){
      const name=part.trim().split('=')[0];if(!/^(_ga(?:_|$)|_gid$|_ym|ym_|yandexuid|yuidss|ymex|tzr_(?:id|permission)$|mf_(?!block$))/.test(name))continue;
      for(const domain of ['',location.hostname,'.'+location.hostname])document.cookie=name+'=; Max-Age=0; Path=/;'+(domain?' Domain='+domain+';':'')+' SameSite=Lax';
    }
    try{for(const storage of [localStorage,sessionStorage])for(let i=storage.length-1;i>=0;i--){const key=storage.key(i);if(/^(wv_vid$|wv_sess$|_ym|ytm_|zz$|tzr_id$|mf_(?!block$))/.test(key))storage.removeItem(key);}}catch{}
  }
  const enable = document.querySelector('[data-analytics-enable]');
  if (enable) enable.disabled = privacySignal;
  enable?.addEventListener('click', () => {
    if (privacySignal) return;
    enabled = true;
    pref = consentWithTazeros;
    try { localStorage.removeItem('wv_optout'); } catch {}
    try { localStorage.setItem(KEY, pref); } catch {}
    start();
    updatePolicyStatus();
  });
  function updatePolicyStatus() {
    const status = document.querySelector('[data-analytics-status]');
    if (status) status.textContent = !enabled ? 'Аналитика отключена.' :
      pref === consentWithTazeros ? 'Метрика, Google Analytics, Mouseflow, Вебвизор Бретёра и Tazeros включены.' : 'Метрика, Google Analytics, Mouseflow и Вебвизор Бретёра включены.';
  }
  updatePolicyStatus();
  document.querySelector('[data-analytics-disable]')?.addEventListener('click', () => {
    const running = started;
    enabled = false;
    try { localStorage.setItem(KEY, 'off'); } catch {}
    try { window.wv?.optOut(); } catch {}
    try { window.mouseflow?.stopSession?.(); } catch {}
    try { if (started) window.ym(COUNTER, 'destruct'); } catch {}
    started = false;
    resetState();
    clean();
    updatePolicyStatus();
    if (running) location.reload();
  });
  window.addEventListener('storage',event=>{if([KEY,LEGACY,null].includes(event.key))location.reload();});
  if(enabled)start();else{resetState();clean();}
})();
