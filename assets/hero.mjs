const stage = document.querySelector('#top');
const backdrop = stage.querySelector('.hero-preview');
const mobile = matchMedia('(max-width: 1000px), (hover: none) and (pointer: coarse)');
const portrait = matchMedia('(orientation: portrait)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function addLayer(element, anchor = backdrop) {
  element.className = 'hero-film';
  element.setAttribute('aria-hidden', 'true');
  anchor.after(element);
}

function animatedImage(layout, anchor = backdrop) {
  const img = new Image();
  img.alt = '';
  img.src = layout === 'portrait'
    ? '/media/atelier-hero-mobile-loop.webp?v=2' : '/media/atelier-hero-loop.webp';
  addLayer(img, anchor);
  return {
    setPlaying(playing) { img.hidden = !playing; },
    destroy() { img.remove(); }
  };
}

// Safari may put system controls over any paused inline video in Low Power Mode.
// Draw the same 15-second film from still frames on phones, without a media player.
function mobileFilm(layout) {
  const canvas = document.createElement('canvas');
  canvas.width = layout === 'portrait' ? 384 : 560;
  canvas.height = layout === 'portrait' ? 480 : 316;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  canvas.hidden = true;
  addLayer(canvas);

  const sheetCount = 12;
  const framesPerSheet = 30;
  const columns = 6;
  const fps = 24;
  const sheets = new Map();
  let frame = 4 * framesPerSheet;
  let lastDraw = 0;
  let timeout = null;
  function sheetImage(index) {
    const cached = sheets.get(index);
    if (cached && (!cached.retryAt || Date.now() < cached.retryAt)) return cached.img;
    const img = new Image();
    const entry = { img, retryAt: 0 };
    sheets.set(index, entry);
    img.onerror = () => { entry.retryAt = Date.now() + 3000; };
    img.src = '/media/hero-frames/' + layout + '-' + index + '.webp';
    return img;
  }
  function draw() {
    const index = Math.floor(frame / framesPerSheet);
    const img = sheetImage(index);
    if (img.complete && img.naturalWidth) {
      const cell = frame % framesPerSheet;
      const w = canvas.width, h = canvas.height;
      ctx.drawImage(img, (cell % columns) * w, Math.floor(cell / columns) * h, w, h, 0, 0, w, h);
      lastDraw = performance.now();
      canvas.hidden = false;
      if (cell === 0) {
        sheets.delete((index + sheetCount - 1) % sheetCount);
        sheetImage((index + 1) % sheetCount);
      }
      frame = (frame + 1) % (sheetCount * framesPerSheet);
    } else if (performance.now() - lastDraw > 350) {
      canvas.hidden = true;
    }
    timeout = setTimeout(draw, 1000 / fps);
  }
  function setPlaying(playing) {
    if (playing && timeout === null) draw();
    if (!playing) {
      clearTimeout(timeout);
      timeout = null;
    }
  }
  return {
    setPlaying,
    destroy() { setPlaying(false); sheets.clear(); canvas.remove(); }
  };
}

function film(layout) {
  const onPhone = layout !== 'desktop';
  const video = document.createElement('video');
  video.muted = video.defaultMuted = video.loop = video.playsInline = true;
  video.disablePictureInPicture = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.tabIndex = -1;
  if (!onPhone) video.poster = '/img/atelier-hero-poster.jpg';
  video.src = layout === 'portrait' ? '/media/atelier-hero-mobile.mp4?v=2' : '/media/atelier-hero.mp4?v=2';
  addLayer(video);
  // Reveal the player only when frames advance. Safari can show controls on a paused video.
  let progressTimer = null;
  let fallback;
  function useFallback() {
    if (progressTimer === null || fallback) return;
    video.classList.remove('advancing');
    fallback = onPhone ? mobileFilm(layout) : animatedImage('wide', video);
    fallback?.setPlaying(true);
  }
  function clearFallback() {
    fallback?.destroy();
    fallback = null;
  }
  function updateFrame() {
    if (progressTimer === null || video.paused || video.currentTime <= 0) return;
    video.classList.add('advancing');
    if (fallback) clearFallback();
  }
  video.addEventListener('timeupdate', updateFrame);
  video.addEventListener('pause', useFallback);
  video.addEventListener('error', useFallback);
  function setPlaying(playing) {
    if (!playing) {
      video.classList.remove('advancing');
      clearInterval(progressTimer);
      progressTimer = null;
      video.pause();
      clearFallback();
    } else if (progressTimer === null) {
      let lastTime = video.currentTime;
      progressTimer = setInterval(() => {
        if (video.paused || video.currentTime === lastTime) useFallback();
        else updateFrame();
        lastTime = video.currentTime;
      }, 1800);
      video.play().catch(useFallback);
    }
  }
  return {
    setPlaying,
    destroy() {
      setPlaying(false);
      video.removeEventListener('timeupdate', updateFrame);
      video.removeEventListener('pause', useFallback);
      video.removeEventListener('error', useFallback);
      video.remove();
      video.removeAttribute('src');
      video.load();
    }
  };
}

let inView = true;
let currentMode;
let player;
function sync() {
  const mode = reducedMotion.matches ? 'poster' : mobile.matches
    ? (portrait.matches ? 'portrait' : 'wide') : 'desktop';
  const visible = inView && !document.hidden;
  stage.classList.toggle('film-paused', !visible);
  if (mode !== currentMode) {
    player?.destroy();
    player = null;
    currentMode = mode;
  }
  if (!player && visible && mode !== 'poster') {
    player = film(mode);
  }
  player?.setPlaying(visible);
}
for (const query of [mobile, portrait, reducedMotion]) query.addEventListener('change', sync);
document.addEventListener('visibilitychange', sync);
window.addEventListener('pageshow', sync);
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }).observe(stage);
}
sync();
