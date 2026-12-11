const figureDialog = document.querySelector('.figure-dialog');
document.querySelectorAll('[data-figure]').forEach(button => {
  button.addEventListener('click', () => {
    const preview = figureDialog.querySelector('.dialog-image');
    preview.src = button.dataset.figure;
    preview.alt = button.dataset.alt || button.querySelector('img').alt;
    figureDialog.querySelector('.dialog-caption').textContent = button.dataset.caption;
    figureDialog.showModal();
  });
});
figureDialog.addEventListener('click', event => {
  if (event.target !== figureDialog) return;
  const bounds = figureDialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) figureDialog.close();
});
const wechatDialog = document.querySelector('.wechat-dialog');
document.querySelector('.wechat-link').addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  wechatDialog.showModal();
});
document.querySelector('[data-copy-email]').addEventListener('click', async event => {
  const status = document.querySelector('.copy-status');
  try {
    if (!navigator.clipboard) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(event.currentTarget.dataset.copyEmail);
    status.textContent = 'Copied!';
  } catch {
    status.textContent = 'Please select and copy the address above.';
  }
});
document.querySelectorAll('.paper-actions').forEach(actions => {
  const controls = Array.from(actions.querySelectorAll('button[aria-controls]'));
  controls.forEach(control => {
    control.hidden = false;
    control.addEventListener('click', () => {
      const opening = control.getAttribute('aria-expanded') === 'false';
      controls.forEach(button => {
        const expanded = button === control && opening;
        button.setAttribute('aria-expanded', String(expanded));
        document.getElementById(button.getAttribute('aria-controls')).hidden = !expanded;
      });
    });
  });
});

const canvas = document.querySelector('.embers');
const context = canvas.getContext('2d');
const motionButton = document.querySelector('.motion-button');
const portraitFrame = document.querySelector('.portrait-frame');
const portraitSwitch = portraitFrame.querySelector('.portrait-switch');
const portraitCat = portraitFrame.querySelector('.portrait-cat');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const page = document.documentElement;
const themeColor = document.querySelector('meta[name="theme-color"]');
const cabinCandles = document.querySelector('.cabin-candles');
const cabinWish = document.getElementById('cabin-wish');
const seasonPulls = document.querySelector('.season-pulls');
const seasonButtons = [...seasonPulls.querySelectorAll('[data-pull]')];
const landscapes = new Map([...document.querySelectorAll('[data-landscape]')]
  .map(landscape => [landscape.dataset.landscape, landscape]));
let seasonRequest = 0;
const catActions = ['paw', 'roll', 'stretch'];
let lastCatAction;
let catGaze = 'rest';
let petTimer;
let changingView = false;

const birthdayCalendar = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  timeZone: 'Asia/Shanghai',
});

function birthdayEndTime(date = new Date()) {
  const parts = birthdayCalendar.formatToParts(date);
  const day = Number(parts.find(part => part.type === 'day').value);
  const month = Number(parts.find(part => part.type === 'month').value);
  if (month !== 2 || day !== 2) return null;

  const year = Number(parts.find(part => part.type === 'year').value);
  // February 3 at midnight in China is February 2 at 16:00 UTC.
  return Date.UTC(year, 1, 2, 16);
}

cabinCandles.toggleAttribute('data-lit', birthdayEndTime() !== null);
cabinCandles.hidden = false;
cabinCandles.addEventListener('click', () => {
  cabinCandles.setAttribute('data-lit', '');
  const endTime = birthdayEndTime();
  if (endTime === null || !cabinWish.hidden) return;

  cabinWish.hidden = false;
  cabinCandles.setAttribute('aria-expanded', 'true');
  setTimeout(() => {
    cabinWish.hidden = true;
    cabinCandles.setAttribute('aria-expanded', 'false');
  }, endTime - Date.now());
});

function syncThemeColor() {
  themeColor.content = page.dataset.view === 'academic'
    ? '#f8f9fa'
    : getComputedStyle(page).getPropertyValue('--season-base').trim();
}

function showSeason(season) {
  page.dataset.season = season;
  seasonButtons.forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.pull === season));
  });
  syncThemeColor();
}

async function pullSeason(season) {
  const request = ++seasonRequest;
  const landscape = landscapes.get(season);
  if (page.dataset.season === season) return;
  if (!landscape.hasAttribute('data-ready')) {
    const image = new Image();
    image.src = 'assets/' + season + '-village.webp';
    try {
      await image.decode();
    } catch {
      return;
    }
    landscape.setAttribute('data-ready', '');
  }
  if (request === seasonRequest) showSeason(season);
}

function setAcademicView(active) {
  if (active) page.dataset.view = 'academic';
  else delete page.dataset.view;
  portraitSwitch.setAttribute('aria-pressed', String(active));
  portraitSwitch.title = active ? 'Switch to landscape view' : 'Switch to academic view';
  syncThemeColor();
  if (context && !active) sizeSparks();
  syncMotion();
}

function academicViewFromUrl() {
  return new URLSearchParams(location.search).get('view') === 'academic';
}

async function flipPortrait(update) {
  if (typeof document.startViewTransition === 'function') {
    page.setAttribute('data-changing-view', '');
    try {
      const transition = document.startViewTransition(update);
      await transition.finished;
    } finally {
      page.removeAttribute('data-changing-view');
    }
  } else if (typeof portraitSwitch.animate === 'function') {
    const sheet = document.querySelector('.page-sheet');
    const fold = 'perspective(640px) rotateY(90deg)';
    await Promise.all([
      portraitSwitch.animate([{ transform: 'none' }, { transform: fold }], {
        duration: 270,
        easing: 'cubic-bezier(.45, 0, .8, .55)',
      }).finished,
      sheet.animate([{ opacity: 1 }, { opacity: .52 }], { duration: 270, easing: 'ease-in' }).finished,
    ]);
    update();
    await Promise.all([
      portraitSwitch.animate([{ transform: fold }, { transform: 'none' }], {
        duration: 360,
        easing: 'cubic-bezier(.18, .62, .2, 1)',
      }).finished,
      sheet.animate([{ opacity: .52 }, { opacity: 1 }], { duration: 360, easing: 'ease-out' }).finished,
    ]);
  } else {
    update();
  }
}

function setCatGaze(pose) {
  catGaze = pose;
  if (!portraitCat.hasAttribute('data-performing')) portraitCat.dataset.pose = pose;
}

document.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || page.dataset.view === 'academic') return;
  const { left, top, width, height } = portraitCat.getBoundingClientRect();
  const dx = event.clientX - (left + width * .44);
  const dy = event.clientY - (top + height * .47);
  const near = Math.hypot(dx, dy) < Math.max(125, width * 1.6);
  let pose = 'rest';
  if (near && Math.abs(dx) > 12) pose = dx < 0 ? 'left' : 'right';
  if (pose !== catGaze) setCatGaze(pose);
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => setCatGaze('rest'));

portraitCat.addEventListener('click', () => {
  const choices = catActions.filter(action => action !== lastCatAction);
  lastCatAction = choices[Math.floor(Math.random() * choices.length)];
  portraitCat.setAttribute('data-performing', '');
  portraitCat.dataset.pose = lastCatAction;
  clearTimeout(petTimer);
  petTimer = setTimeout(() => {
    portraitCat.removeAttribute('data-performing');
    portraitCat.dataset.pose = catGaze;
  }, 1050);
});
let pausedByUser = false;
let animationFrame = 0;
let elapsed = 0;
let previousTime = 0;
let width = 0;
let height = 0;
const sparks = [];
const sparkPalettes = [
  { core: '#ffebba', glow: '#ff9753', rim: '#d84c27' },
  { core: '#fff3cc', glow: '#ffb36e', rim: '#ef6d39' },
  { core: '#ffd5a3', glow: '#fa7153', rim: '#bc3b2b' }
];

function makeSpark() {
  const foreground = Math.random() < 0.16;
  return {
    x: Math.random(),
    phase: Math.random(),
    duration: foreground ? 5 + Math.random() * 7 : 10 + Math.random() * 22,
    drift: (Math.random() - 0.4) * (foreground ? 0.43 : 0.26),
    sway: 0.006 + Math.random() * 0.025,
    radius: foreground ? 1.35 + Math.random() * 1.5 : 0.55 + Math.random() ** 2 * 1.3,
    strength: 0.52 + Math.random() * 0.48,
    palette: sparkPalettes[Math.floor(Math.random() * sparkPalettes.length)],
    tail: foreground ? 5 + Math.random() * 8 : Math.random() * 3,
    flameRate: 2.5 + Math.random() * 5,
    foreground
  };
}

function horizontalPosition(spark, phase) {
  return spark.x + phase * spark.drift
    + Math.sin(phase * 6 + spark.phase * 8) * spark.sway
    + Math.sin(phase * 14 + spark.phase * 4) * spark.sway * 0.25;
}

function paintSparks() {
  context.clearRect(0, 0, width, height);
  sparks.forEach(spark => {
    const phase = (spark.phase + elapsed / spark.duration) % 1;
    const rawX = horizontalPosition(spark, phase);
    const x = ((rawX + 1) % 1) * width;
    const y = height * (1.04 - phase * 1.1);
    const life = Math.sin(Math.PI * phase) ** 0.65;
    const glow = 0.72 + 0.28 * Math.sin(elapsed * spark.flameRate + spark.phase * 24);
    const heat = 0.8 + 0.2 * Math.sin(elapsed * 1.5 + spark.phase * 7);
    const alpha = life * glow * heat * spark.strength;
    const { core, glow: warm, rim } = spark.palette;
    const haloSize = spark.radius * (spark.foreground ? 6.2 : 4.4);
    const halo = context.createRadialGradient(x, y, 0, x, y, haloSize);
    halo.addColorStop(0, warm);
    halo.addColorStop(0.24, rim + 'a0');
    halo.addColorStop(1, rim + '00');
    context.globalAlpha = alpha * 0.58;
    context.fillStyle = halo;
    context.fillRect(x - haloSize, y - haloSize, haloSize * 2, haloSize * 2);

    const dx = (rawX - horizontalPosition(spark, phase - 0.006)) * width;
    const dy = height * 0.0066;
    const length = Math.hypot(dx, dy);
    const tailX = x - spark.tail * dx / length;
    const tailY = y + spark.tail * dy / length;
    if (spark.tail > 2) {
      const trail = context.createLinearGradient(tailX, tailY, x, y);
      trail.addColorStop(0, rim + '00');
      trail.addColorStop(0.65, rim);
      trail.addColorStop(1, warm);
      context.globalAlpha = alpha * 0.83;
      context.strokeStyle = trail;
      context.lineWidth = Math.max(0.9, spark.radius * 0.86);
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(tailX, tailY);
      context.lineTo(x, y);
      context.stroke();
    }

    context.globalAlpha = alpha;
    context.fillStyle = rim;
    context.beginPath();
    context.ellipse(x, y, spark.radius * 0.83, spark.radius * 1.07, Math.atan2(dx, dy), 0, Math.PI * 2);
    context.fill();
    context.fillStyle = core;
    context.beginPath();
    context.ellipse(x, y, spark.radius * 0.48, spark.radius * 0.72, Math.atan2(dx, dy), 0, Math.PI * 2);
    context.fill();
  });
  context.globalAlpha = 1;
}

function sizeSparks() {
  if (page.dataset.view === 'academic') return;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 1.75);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  const count = Math.min(230, Math.max(86, Math.round(width * height / 5400)));
  while (sparks.length < count) sparks.push(makeSpark());
  sparks.length = count;
  paintSparks();
}

function animateSparks(time) {
  if (previousTime) elapsed += Math.min((time - previousTime) / 1000, 0.06);
  previousTime = time;
  paintSparks();
  animationFrame = requestAnimationFrame(animateSparks);
}

function syncMotion() {
  const quietView = page.dataset.view === 'academic' || reducedMotion.matches;
  motionButton.hidden = quietView || !context;
  motionButton.textContent = pausedByUser ? 'Resume motion' : 'Pause motion';
  portraitFrame.toggleAttribute('data-idle-paused', pausedByUser || quietView || document.hidden);
  page.toggleAttribute('data-scene-paused', pausedByUser || quietView || document.hidden);
  if (!context || pausedByUser || quietView || document.hidden) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    previousTime = 0;
  } else if (!animationFrame) {
    animationFrame = requestAnimationFrame(animateSparks);
  }
}

if (context) {
  window.addEventListener('resize', sizeSparks);
  reducedMotion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  motionButton.addEventListener('click', () => {
    pausedByUser = !pausedByUser;
    syncMotion();
  });
}

const initialSeason = page.dataset.season || 'winter';
landscapes.get(initialSeason).setAttribute('data-ready', '');
showSeason(initialSeason);
seasonPulls.hidden = false;
seasonButtons.forEach(button => {
  button.addEventListener('click', () => pullSeason(button.dataset.pull));
});
setAcademicView(academicViewFromUrl());
portraitSwitch.hidden = false;
window.addEventListener('popstate', () => setAcademicView(academicViewFromUrl()));
portraitSwitch.addEventListener('click', async () => {
  if (changingView) return;
  const next = page.dataset.view !== 'academic';
  function updateView() {
    const url = new URL(location.href);
    if (next) url.searchParams.set('view', 'academic');
    else url.searchParams.delete('view');
    setAcademicView(next);
    if (url.href !== location.href && url.protocol !== 'file:') {
      history.pushState(null, '', url);
    }
  }

  changingView = true;
  try {
    if (reducedMotion.matches) updateView();
    else await flipPortrait(updateView);
  } catch {
    if ((page.dataset.view === 'academic') !== next) updateView();
  } finally {
    changingView = false;
  }
});
