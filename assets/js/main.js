/* ==========================================================================
   SRM Builders — motion
   Principles (Apple, "Designing Fluid Interfaces"):
   • Springs, not durations, for anything driven by input (scroll, drag).
     Every spring re-targets from its live value, so motion is interruptible.
   • Critically damped by default; bounce only after a flick carried momentum.
   • Drag is 1:1 with the grab offset, rubber-bands at edges, projects momentum,
     and hands release velocity to the spring.
   • Reduced motion: no springs, no parallax — final states, short fades.
   ========================================================================== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (v, a, b) => clamp((v - a) / (b - a));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
const WA = '917373834345';

/* Spring parameterised the way Apple ships it: response (s) + damping ratio. */
class Spring {
  constructor(value = 0, { response = 0.4, damping = 1 } = {}) {
    this.value = value; this.target = value; this.velocity = 0;
    this.configure(response, damping);
  }
  configure(response, damping) {
    this.k = Math.pow((2 * Math.PI) / response, 2);  // stiffness (mass = 1)
    this.c = (4 * Math.PI * damping) / response;      // damping coefficient
  }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -this.k * (this.value - this.target) - this.c * this.velocity;
      this.velocity += a * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.value - this.target) < 1e-4 && Math.abs(this.velocity) < 1e-3) {
      this.value = this.target; this.velocity = 0;
    }
    return this.value;
  }
  snap(v) { this.value = this.target = v; this.velocity = 0; }
}

/* One display-synced clock for the whole page. */
const ticks = new Set();
let last = performance.now();
requestAnimationFrame(function loop(now) {
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  ticks.forEach((fn) => fn(dt, now));
  requestAnimationFrame(loop);
});

function fitCanvas(c) {
  const r = c.getBoundingClientRect(), d = DPR();
  const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
  const changed = c.width !== w || c.height !== h;
  if (changed) { c.width = w; c.height = h; }
  return { w, h, d, changed };
}
const progressOf = (el) => {
  const r = el.getBoundingClientRect(), total = r.height - innerHeight;
  return total > 0 ? clamp(-r.top / total) : 0;
};
const inView = (el, m = 0) => { const r = el.getBoundingClientRect(); return r.bottom > -m && r.top < innerHeight + m; };

const hex = (h) => (Array.isArray(h) ? h : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const mixArr = (a, b, t) => { const A = hex(a), B = hex(b); return A.map((v, i) => lerp(v, B[i], t)); };
const mix = (a, b, t) => `rgb(${mixArr(a, b, t).map(Math.round).join(',')})`;

function splitWords(el) {
  const text = el.textContent.trim().replace(/\s+/g, ' ');
  el.setAttribute('aria-label', text);
  el.textContent = '';
  text.split(' ').forEach((word, i) => {
    const outer = document.createElement('span'); outer.className = 'w'; outer.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('span'); inner.textContent = word; inner.style.setProperty('--i', i);
    outer.append(inner); el.append(outer, ' ');
  });
}

/* ==========================================================================
   Hero — blueprint lines draw in perspective, then the photograph resolves
   ========================================================================== */
function createHeroLines(canvas) {
  const ctx = canvas.getContext('2d');
  const segs = [];
  const L = (a, b, w = 1) => segs.push([a, b, w]);
  const boxE = (x0, x1, y0, y1, z0, z1) => {
    const p = (x, y, z) => [x, y, z];
    [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(([x, y], i, a) => {
      const [nx, ny] = a[(i + 1) % 4];
      L(p(x, y, z0), p(nx, ny, z0)); L(p(x, y, z1), p(nx, ny, z1));
    });
    [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(([x, y]) => L(p(x, y, z0), p(x, y, z1)));
  };
  // Ground grid
  for (let x = -22; x <= 22; x += 2.75) L([x, 0, 7], [x, 0, 70], 0.6);
  [7, 9, 11.5, 14.5, 18, 22.5, 28, 35, 44, 56, 70].forEach((z) => L([-22, 0, z], [22, 0, z], 0.6));
  // House massing: ground floor, cantilevered first floor, roof plate
  boxE(-8, 2.5, 0, 3.3, 17, 25);
  boxE(-4.5, 7.5, 3.3, 6.6, 15, 23.5);
  boxE(-6, 8.6, 6.6, 7.0, 14.3, 24.2);
  boxE(6.8, 7.2, 0, 3.3, 15.2, 15.6);
  // Openings
  const rect = (x0, x1, y0, y1, z) => { L([x0, y0, z], [x1, y0, z]); L([x1, y0, z], [x1, y1, z]); L([x1, y1, z], [x0, y1, z]); L([x0, y1, z], [x0, y0, z]); };
  rect(-7, -3, 0.5, 2.8, 17); rect(-1.6, 1.8, 0, 2.8, 17);
  rect(-3.6, 6.6, 4.0, 6.0, 15);
  for (let x = -1.6; x < 6.6; x += 1.7) L([x, 4.0, 15], [x, 6.0, 15], 0.7);
  // Compound wall + dimension strings
  boxE(-14, -8.5, 0, 1.2, 12, 12.3); boxE(4, 14, 0, 1.2, 12, 12.3);
  L([-8, 8.4, 17], [2.5, 8.4, 17], 0.6); L([-8, 8.1, 17], [-8, 8.7, 17], 0.6); L([2.5, 8.1, 17], [2.5, 8.7, 17], 0.6);
  L([-4.5, 9.2, 15], [7.5, 9.2, 15], 0.6); L([-4.5, 8.9, 15], [-4.5, 9.5, 15], 0.6); L([7.5, 8.9, 15], [7.5, 9.5, 15], 0.6);
  L([-22, 1.7, 70], [22, 1.7, 70], 0.5); // horizon

  // Order: grid first, then building edges by distance from centre — reads as "drawing up".
  segs.forEach((s, i) => { s.order = i < 27 ? i / 27 * 0.35 : 0.3 + ((i - 27) / (segs.length - 27)) * 0.5; });

  let t = 0, t0 = 0, running = false, alpha = 1;
  function draw() {
    const { w, h, d } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (alpha <= 0) return;
    const f = Math.max(w * 0.62, h * 0.9), cx = w * 0.5, cy = h * 0.5, camY = 1.7, camZ = -2 + t * 0.6;
    const P = ([x, y, z]) => { const zz = z - camZ; return [cx + (f * x) / zz, cy - (f * (y - camY)) / zz]; };
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(244,241,236,0.62)';
    for (const s of segs) {
      const p = easeOut(range(t / 1.9, s.order, s.order + 0.32));
      if (p <= 0) continue;
      const a = P(s[0]), b = P(s[1]);
      ctx.globalAlpha = alpha * (s[2] < 1 ? 0.55 : 1);
      ctx.lineWidth = d * (s[2] < 1 ? 0.8 : 1);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(lerp(a[0], b[0], p), lerp(a[1], b[1], p)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const tick = (dt, now) => {
    t = (now - t0) / 1000;   // wall clock: a dropped frame can't stretch the sequence
    alpha = 1 - range(t, 1.5, 2.9);
    draw();
    if (alpha <= 0) { ticks.delete(tick); running = false; }
  };
  return {
    start() { if (running) return; running = true; t = 0; t0 = performance.now(); ticks.add(tick); },
  };
}

function initHero() {
  const hero = $('.hero');
  $$('[data-split]').forEach(splitWords);
  const lines = createHeroLines($('.hero__lines'));
  const media = $('.hero__media'), content = $('.hero__content');

  // Scroll: the photograph moves slower than the page; copy recedes.
  if (!RM) {
    ticks.add(() => {
      const y = scrollY;
      if (y > innerHeight * 1.2) return;
      media.style.transform = `translate3d(0, ${y * 0.32}px, 0)`;
      content.style.opacity = String(1 - range(y, innerHeight * 0.1, innerHeight * 0.65));
      content.style.transform = `translate3d(0, ${y * 0.12}px, 0)`;
    });
  }

  return function start() {
    if (RM) { hero.classList.add('is-photo', 'is-revealed'); return; }
    lines.start();
    setTimeout(() => hero.classList.add('is-photo'), 850);
    $('.hero__title').style.setProperty('--base', '0ms');
    setTimeout(() => hero.classList.add('is-revealed'), 1150);
  };
}

/* ==========================================================================
   Loader — hairline tracks real loading; curtain rises; wordmark FLIPs to nav
   ========================================================================== */
async function intro(startHero) {
  const root = document.documentElement, loader = $('#loader');
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const hash = location.hash;

  if (RM) {
    loader.remove(); root.classList.remove('is-loading'); startHero();
    if (hash && $(hash)) $(hash).scrollIntoView();
    return;
  }
  scrollTo(0, 0);
  root.classList.add('is-intro');

  const bar = $('.loader__bar span'), img = $('.hero__media img');
  let ready = 0; const done = () => { ready++; };
  if (img.complete && img.naturalWidth) done();
  else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true }); }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(done);

  const sp = new Spring(0, { response: 0.5, damping: 1 });
  const t0 = performance.now();
  await new Promise((resolve) => {
    const f = (dt, now) => {
      const t = (now - t0) / 1000;
      let target = Math.min(0.9, t / 1.6, 0.25 + (ready / 2) * 0.65);
      if ((ready >= 2 && t > 0.9) || t > 6) target = 1;
      sp.target = Math.max(sp.target, target);
      sp.step(dt);
      bar.style.transform = `scaleX(${sp.value})`;
      if (sp.target === 1 && sp.value > 0.995) { ticks.delete(f); resolve(); }
    };
    ticks.add(f);
  });

  const curtain = $('.loader__curtain'), mark = $('.loader__mark');
  $('.loader__bar').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
  const rise = curtain.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
    { duration: 950, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
  $('.loader__logo--ink').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: 300, fill: 'forwards' });
  $('.loader__logo--paper').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: 300, fill: 'forwards' });
  await rise.finished;

  // FLIP: same object, new home. Measured, not guessed.
  const a = mark.getBoundingClientRect(), b = $('.nav__brand').getBoundingClientRect();
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const s = b.width / a.width;
  loader.style.background = 'transparent';
  startHero();
  curtain.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
  await mark.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }],
    { duration: 1100, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).finished;

  root.classList.remove('is-loading');
  loader.remove();
  setTimeout(() => root.classList.remove('is-intro'), 250);
  if (hash && $(hash)) setTimeout(() => $(hash).scrollIntoView({ behavior: 'smooth' }), 400);
}

/* ==========================================================================
   Process — an axonometric house, built stage by stage on scroll
   ========================================================================== */
const COL = {
  plot: ['#E8E2D7', '#D8D0C2', '#C9C0B1'],
  conc: ['#D9D3C9', '#C6BFB4', '#B0A89D'],
  brick: ['#CFA78D', '#BB9078', '#A67E67'],
  plaster: ['#F5F2EC', '#E7E1D7', '#D4CCC0'],
  wood: ['#B8916A', '#A27D58', '#8D6B4A'],
  paving: ['#DCD5C9', '#CEC6B8', '#BFB6A7'],
};
const STROKE = 'rgba(35,31,39,0.72)';

function houseScene() {
  const S = [];
  const box = (b, stage, f, col, mode = 'up', extra = {}) => S.push({ t: 'box', b, stage, f, col, mode, ...extra });
  const xs = [3.2, 7.5, 11.8], ys = [2.2, 5.5, 8.8];
  const grid = []; xs.forEach((x) => ys.forEach((y) => grid.push([x, y]))); grid.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));

  box([0, 0, -0.6, 16, 12, 0.6], 0, 0, 'plot', 'none', { plot: true });
  // back compound wall + back tree (handover)
  box([0, 0, 0, 16, 0.2, 1.1], 6, 0.0, 'plaster');
  box([0, 0.2, 0, 0.2, 11.8, 1.1], 6, 0.05, 'plaster');
  S.push({ t: 'tree', at: [1.4, 1.6], r: 1.25, h: 4.2, stage: 6, f: 0.55 });
  S.push({ t: 'quad', pts: [[12.1, 5.7], [15.8, 5.7], [15.8, 8.7], [12.1, 8.7]], stage: 6, f: 0.2, col: 'paving' });

  // Survey & setting out (temporary)
  const dl = (a, b, f, dash = true) => S.push({ t: 'line', a, b, stage: 1, f, dash, temp: true });
  dl([3, 2, 0], [12, 2, 0], 0.0); dl([12, 2, 0], [12, 9, 0], 0.08); dl([12, 9, 0], [3, 9, 0], 0.16); dl([3, 9, 0], [3, 2, 0], 0.24);
  dl([7.5, 1, 0], [7.5, 10, 0], 0.32); dl([2, 5.5, 0], [13, 5.5, 0], 0.36);
  dl([3, 10.4, 0], [12, 10.4, 0], 0.5, false); dl([3, 10.1, 0], [3, 10.7, 0], 0.5, false); dl([12, 10.1, 0], [12, 10.7, 0], 0.5, false);
  dl([13.4, 2, 0], [13.4, 9, 0], 0.56, false); dl([13.1, 2, 0], [13.7, 2, 0], 0.56, false); dl([13.1, 9, 0], [13.7, 9, 0], 0.56, false);
  [[3, 2], [12, 2], [3, 9], [12, 9]].sort((a, b) => a[0] + a[1] - b[0] - b[1])
    .forEach(([x, y], i) => box([x - 0.09, y - 0.09, 0, 0.18, 0.18, 0.75], 1, 0.62 + i * 0.08, 'wood', 'up', { temp: true }));

  // Foundation
  grid.forEach(([x, y], i) => box([x - 0.6, y - 0.6, 0, 1.2, 1.2, 0.45], 2, (i / grid.length) * 0.45, 'conc'));
  box([2.9, 1.9, 0, 9.2, 7.2, 0.6], 2, 0.6, 'conc');

  // Ground floor: columns → walls → openings → sunshades → slab
  grid.forEach(([x, y], i) => box([x - 0.18, y - 0.18, 0.6, 0.36, 0.36, 3.0], 3, (i / grid.length) * 0.3, 'conc'));
  box([3, 2, 0.6, 9, 7, 3.0], 4, 0.0, 'wall');
  const win = (face, at, u0, u1, z0, z1, stage, f) => S.push({ t: 'win', face, at, u0, u1, z0, z1, stage, f });
  win('x', 12, 3, 4.8, 1.5, 3.0, 4, 0.32); win('x', 12, 6, 8.4, 0.6, 3.1, 4, 0.34);
  win('y', 9, 4, 6.2, 1.5, 3.1, 4, 0.36); win('y', 9, 7.6, 11, 0.6, 3.1, 4, 0.38);
  box([3.8, 9, 3.25, 2.6, 0.5, 0.08], 4, 0.42, 'conc', 'drop');
  box([7.4, 9, 3.25, 3.8, 0.5, 0.08], 4, 0.44, 'conc', 'drop');
  box([2.7, 1.7, 3.6, 9.6, 7.6, 0.28], 3, 0.34, 'conc', 'drop');

  // First floor
  grid.forEach(([x, y], i) => box([x - 0.18, y - 0.18, 3.88, 0.36, 0.36, 3.0], 3, 0.48 + (i / grid.length) * 0.25, 'conc'));
  box([3, 2, 3.88, 9, 7, 3.0], 4, 0.5, 'wall');
  win('x', 12, 3, 8, 4.7, 6.4, 4, 0.8); win('y', 9, 4, 6.9, 4.6, 6.5, 4, 0.82); win('y', 9, 8.4, 11, 4.6, 6.5, 4, 0.84);
  for (let i = 0; i < 8; i++) box([3.9 + i * 0.42, 9.02, 3.95, 0.1, 0.32, 2.85], 5, 0.4 + i * 0.04, 'wood');
  box([2.7, 1.7, 6.88, 9.6, 7.6, 0.28], 3, 0.82, 'conc', 'drop');

  // Roof: back parapets, stair headroom, front parapets
  box([2.7, 1.7, 7.16, 9.6, 0.15, 0.9], 4, 0.9, 'wall');
  box([2.7, 1.85, 7.16, 0.15, 7.45, 0.9], 4, 0.9, 'wall');
  box([8.8, 2.2, 7.16, 3, 2.6, 2.5], 4, 0.92, 'wall');
  box([12.15, 1.85, 7.16, 0.15, 7.45, 0.9], 4, 0.95, 'wall');
  box([2.85, 9.15, 7.16, 9.3, 0.15, 0.9], 4, 0.96, 'wall');

  // Portico (finishes)
  box([14.1, 5.85, 0, 0.24, 0.24, 3.1], 5, 0.15, 'plaster');
  box([14.1, 8.35, 0, 0.24, 0.24, 3.1], 5, 0.18, 'plaster');
  box([12, 5.6, 3.1, 2.6, 3.1, 0.2], 5, 0.25, 'plaster', 'drop');

  // Garden + front walls (handover)
  S.push({ t: 'tree', at: [14.4, 2.1], r: 1.15, h: 3.8, stage: 6, f: 0.6 });
  S.push({ t: 'tree', at: [1.9, 10.6], r: 1.45, h: 4.6, stage: 6, f: 0.65 });
  S.push({ t: 'tree', at: [13.6, 10.7], r: 0.95, h: 3.1, stage: 6, f: 0.7 });
  box([15.8, 0.2, 0, 0.2, 5.4, 1.1], 6, 0.3, 'plaster');
  box([15.7, 5.2, 0, 0.45, 0.45, 1.55], 6, 0.34, 'plaster');
  box([0, 11.8, 0, 15.8, 0.2, 1.1], 6, 0.38, 'plaster');
  box([15.7, 8.7, 0, 0.45, 0.45, 1.55], 6, 0.42, 'plaster');
  box([15.8, 9.15, 0, 0.2, 2.65, 1.1], 6, 0.44, 'plaster');
  return S;
}

function initBuild() {
  const sec = $('.build');
  if (!sec) return;
  const canvas = $('.build__canvas', sec), ctx = canvas.getContext('2d');
  const chapters = $$('.chapter', sec), prints = $$('.print', sec), segs = $$('.build__progress button', sec);
  const N = chapters.length;
  chapters.forEach((ch) => $$('.chapter__fig, .chapter__text > *', ch).forEach((el, i) => el.style.setProperty('--i', i)));
  const scene = houseScene();
  const sp = new Spring(0, { response: 0.6, damping: 1 });
  let active = -1, fit = null, lastB = -1, lastW = 0, lastH = 0;

  const stageP = (B, s, f) => (s === 0 ? 1 : easeOut(clamp(((B - s) / 0.72 - f * 0.55) / 0.45)));

  function computeFit(w, h) {
    const wide = w / DPR() > 960;
    const area = wide ? { x: w * 0.38, y: h * 0.13, w: w * 0.58, h: h * 0.72 } : { x: w * 0.05, y: h * 0.12, w: w * 0.9, h: h * 0.44 };
    const C = Math.cos(Math.PI / 6);
    const pts = [];
    [0, 16].forEach((x) => [0, 12].forEach((y) => [-0.6, 10].forEach((z) => pts.push([(x - y) * C, (x + y) * 0.5 - z]))));
    const minX = Math.min(...pts.map((p) => p[0])), maxX = Math.max(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1])), maxY = Math.max(...pts.map((p) => p[1]));
    const s = Math.min(area.w / (maxX - minX), area.h / (maxY - minY));
    fit = { s, C, ox: area.x + (area.w - (maxX - minX) * s) / 2 - minX * s, oy: area.y + (area.h - (maxY - minY) * s) / 2 - minY * s };
  }
  const iso = (x, y, z) => [fit.ox + (x - y) * fit.C * fit.s, fit.oy + ((x + y) * 0.5 - z) * fit.s];
  const poly = (pts, fill) => {
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.stroke();
  };

  function draw(B) {
    const { w, h, d } = fitCanvas(canvas);
    if (!fit || w !== lastW || h !== lastH) { computeFit(w, h); lastW = w; lastH = h; }
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'round'; ctx.lineWidth = d; ctx.strokeStyle = STROKE;
    const finish = stageP(B, 5, 0), land = stageP(B, 6, 0), glow = range(B, 6.7, 7.4);

    for (const e of scene) {
      const p = stageP(B, e.stage, e.f || 0);
      if (p <= 0) continue;
      let alpha = Math.min(1, p * 2.2);
      if (e.temp) alpha *= 1 - range(B, 2.05, 2.6);
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;

      if (e.t === 'box') {
        let [x, y, z, bw, bd, bh] = e.b;
        if (e.mode === 'up') bh *= p;
        if (e.mode === 'drop') z += (1 - p) * 1.4;
        if (bh <= 0.001) continue;
        let col = COL[e.col];
        if (e.col === 'wall') col = COL.brick.map((c, i) => mix(c, COL.plaster[i], finish));
        if (e.plot) col = COL.plot.map((c, i) => mix(c, ['#DCDCC8', '#CFCDB7', '#C0BEA8'][i], land * 0.85));
        poly([iso(x, y + bd, z), iso(x + bw, y + bd, z), iso(x + bw, y + bd, z + bh), iso(x, y + bd, z + bh)], col[1]);
        poly([iso(x + bw, y, z), iso(x + bw, y + bd, z), iso(x + bw, y + bd, z + bh), iso(x + bw, y, z + bh)], col[2]);
        poly([iso(x, y, z + bh), iso(x + bw, y, z + bh), iso(x + bw, y + bd, z + bh), iso(x, y + bd, z + bh)], col[0]);
      } else if (e.t === 'win') {
        const q = e.face === 'x'
          ? [[e.at, e.u0, e.z0], [e.at, e.u1, e.z0], [e.at, e.u1, e.z1], [e.at, e.u0, e.z1]]
          : [[e.u0, e.at, e.z0], [e.u1, e.at, e.z0], [e.u1, e.at, e.z1], [e.u0, e.at, e.z1]];
        const glass = mix(mixArr('#4A4350', '#6F7480', finish * 0.6), '#F0C987', glow);
        if (glow > 0) { ctx.shadowColor = `rgba(240,201,135,${0.55 * glow})`; ctx.shadowBlur = 18 * d * glow; }
        poly(q.map((v) => iso(...v)), glass);
        ctx.shadowBlur = 0;
        // mullion
        const m0 = q[0].map((v, i) => (v + q[1][i]) / 2), m1 = q[3].map((v, i) => (v + q[2][i]) / 2);
        const a = iso(...m0), b = iso(...m1);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      } else if (e.t === 'line') {
        const a = iso(...e.a), b = iso(...e.b);
        ctx.setLineDash(e.dash ? [5 * d, 4 * d] : []);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(lerp(a[0], b[0], p), lerp(a[1], b[1], p)); ctx.stroke();
        ctx.setLineDash([]);
      } else if (e.t === 'quad') {
        poly(e.pts.map(([x, y]) => iso(x, y, 0.01)), COL[e.col][0]);
      } else if (e.t === 'tree') {
        const [x, y] = e.at, base = iso(x, y, 0), top = iso(x, y, e.h * 0.62 * p);
        ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
        const c = iso(x, y, e.h * 0.78 * p), r = e.r * fit.s * p;
        ctx.beginPath(); ctx.ellipse(c[0], c[1], r, r * 0.92, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#AEB096'; ctx.fill(); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function setActive(i) {
    if (i === active) return;
    chapters.forEach((ch, j) => { ch.classList.toggle('is-active', j === i); ch.classList.toggle('is-past', j < i); });
    prints.forEach((pr) => { const k = +pr.dataset.for; pr.classList.toggle('is-active', k === i); pr.classList.toggle('is-past', k < i); });
    segs.forEach((s, j) => s.classList.toggle('is-active', j === i));
    active = i;
  }

  segs.forEach((b, i) => b.addEventListener('click', () => {
    const top = sec.offsetTop + ((i + 0.05) / N) * (sec.offsetHeight - innerHeight);
    scrollTo({ top, behavior: RM ? 'auto' : 'smooth' });
  }));

  setActive(0);
  ticks.add((dt) => {
    if (!inView(sec, 200)) return;
    const raw = progressOf(sec) * N;
    sp.target = Math.min(raw, N - 0.001);
    if (RM) sp.snap(Math.floor(sp.target) + 0.999); else sp.step(dt);
    setActive(Math.min(N - 1, Math.floor(sp.target)));
    segs.forEach((s, j) => s.style.setProperty('--p', clamp(sp.target - j).toFixed(3)));
    const c = canvas.getBoundingClientRect();
    if (Math.abs(sp.value - lastB) > 1e-4 || c.width * DPR() !== canvas.width) { draw(sp.value); lastB = sp.value; }
  });
}

/* ==========================================================================
   Statement — words come up to full ink as you read; photos open inline
   ========================================================================== */
function initStatement() {
  const el = $('[data-words]');
  if (!el) return;
  const nodes = [...el.childNodes];
  el.textContent = '';
  const parts = [];
  nodes.forEach((n) => {
    if (n.nodeType === 3) {
      n.textContent.split(/\s+/).filter(Boolean).forEach((w) => {
        const s = document.createElement('span'); s.className = 'word'; s.textContent = w;
        el.append(s, ' '); parts.push(s);
      });
    } else { el.append(n, ' '); parts.push(n); }
  });
  const cache = new Array(parts.length).fill(-1);
  if (RM) { parts.forEach((p) => p.style.setProperty('--on', 1)); return; }
  ticks.add(() => {
    if (!inView(el)) return;
    const r = el.getBoundingClientRect();
    const p = range(innerHeight * 0.88 - r.top, 0, r.height + innerHeight * 0.3);
    const n = parts.length;
    parts.forEach((node, i) => {
      const on = Math.round(clamp((p * (n + 3) - i) / 3) * 100) / 100;
      if (on !== cache[i]) { node.style.setProperty('--on', on); cache[i] = on; }
    });
  });
}

/* ==========================================================================
   Walk — a wireframe corridor; each room resolves into its photograph
   ========================================================================== */
function initWalk() {
  const sec = $('.walk');
  if (!sec) return;
  const canvas = $('.walk__canvas', sec), ctx = canvas.getContext('2d');
  const photos = $$('.walk__photos img', sec), spots = $$('.walk__spot', sec);
  const intro = $('.walk__intro', sec), idxEl = $('.walk__index', sec);
  const N = photos.length, L = 10, H = 3.4, W = 4;
  const segs = [];
  const S = (a, b, w = 1) => segs.push([a, b, w]);

  for (let k = 0; k <= N; k++) {
    const z0 = k * L, z1 = z0 + L;
    // partition with door opening
    S([-W, 0, z0], [-1.3, 0, z0]); S([1.3, 0, z0], [W, 0, z0]); S([-W, H, z0], [W, H, z0]);
    S([-W, 0, z0], [-W, H, z0]); S([W, 0, z0], [W, H, z0]);
    S([-1.3, 0, z0], [-1.3, 2.5, z0]); S([1.3, 0, z0], [1.3, 2.5, z0]); S([-1.3, 2.5, z0], [1.3, 2.5, z0]);
    if (k === N) { S([-1.3, 0, z0], [1.3, 0, z0]); break; }
    // long edges
    [[-W, 0], [W, 0], [-W, H], [W, H]].forEach(([x, y]) => S([x, y, z0], [x, y, z1]));
    // floor grid + ceiling beams
    for (let x = -W + 2; x < W; x += 2) S([x, 0, z0], [x, 0, z1], 0.5);
    for (let z = z0 + 2.5; z < z1; z += 2.5) S([-W, 0, z], [W, 0, z], 0.5);
    S([-W, H, z0 + 5], [W, H, z0 + 5]); S([-W, H - 0.35, z0 + 5], [W, H - 0.35, z0 + 5], 0.7);
    // windows
    const rectX = (x, za, zb, ya, yb) => { S([x, ya, za], [x, ya, zb]); S([x, yb, za], [x, yb, zb]); S([x, ya, za], [x, yb, za]); S([x, ya, zb], [x, yb, zb]); };
    rectX(-W, z0 + 3, z0 + 7, 0.9, 2.6); S([-W, 0.9, z0 + 5], [-W, 2.6, z0 + 5], 0.6);
    rectX(W, z0 + 2, z0 + 8, 0.3, 2.8); for (let z = z0 + 3.5; z < z0 + 8; z += 1.5) S([W, 0.3, z], [W, 2.8, z], 0.6);
    // a piece of furniture per room
    const bx = (x0, x1, y0, y1, za, zb) => {
      [[x0, za], [x1, za], [x1, zb], [x0, zb]].forEach(([x, z], i, a) => { const [nx, nz] = a[(i + 1) % 4]; S([x, y0, z], [nx, y0, nz], 0.7); S([x, y1, z], [nx, y1, nz], 0.7); S([x, y0, z], [x, y1, z], 0.7); });
    };
    if (k % 2 === 0) bx(-1.6, 1.6, 0, 0.92, z0 + 5.5, z0 + 6.6); else bx(-2.8, -0.6, 0, 0.45, z0 + 4, z0 + 7);
  }

  const sp = new Spring(0, { response: 0.55, damping: 1 });
  let lastU = -1, activeSpot = -1;

  function draw(U, wireAlpha) {
    const { w, h, d } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (wireAlpha <= 0.01) return;
    const camZ = -6 + U * L, camX = Math.sin(U * Math.PI * 0.5) * 0.5, camY = 1.6;
    const yaw = Math.sin(U * Math.PI) * 0.1;
    const cs = Math.cos(yaw), sn = Math.sin(yaw), f = Math.max(w * 0.5, h * 0.75), cx = w / 2, cy = h * 0.5;
    const toCam = ([x, y, z]) => { const X = x - camX, Z = z - camZ; return [X * cs - Z * sn, y - camY, X * sn + Z * cs]; };
    ctx.strokeStyle = '#F4F1EC'; ctx.lineCap = 'round';
    for (const [a0, b0, wt] of segs) {
      let a = toCam(a0), b = toCam(b0);
      const near = 0.25;
      if (a[2] < near && b[2] < near) continue;
      if (a[2] < near || b[2] < near) {
        const t = (near - a[2]) / (b[2] - a[2]);
        const c = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), near];
        if (a[2] < near) a = c; else b = c;
      }
      const za = (a[2] + b[2]) / 2;
      const fade = clamp(1 - za / 38);
      if (fade <= 0) continue;
      ctx.globalAlpha = wireAlpha * fade * (wt < 1 ? 0.45 : 0.85);
      ctx.lineWidth = d * (wt < 1 ? 0.75 : 1);
      ctx.beginPath();
      ctx.moveTo(cx + (f * a[0]) / a[2], cy - (f * a[1]) / a[2]);
      ctx.lineTo(cx + (f * b[0]) / b[2], cy - (f * b[1]) / b[2]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  ticks.add((dt) => {
    if (!inView(sec, 100)) return;
    const target = progressOf(sec) * (N + 0.6);
    sp.target = target;
    if (RM) sp.snap(target); else sp.step(dt);
    const U = sp.value;
    let maxO = 0, best = -1;
    photos.forEach((img, k) => {
      const inO = range(U, k + 0.5, k + 0.85);
      const outO = k === N - 1 ? 0 : range(U, k + 1.35, k + 1.6);
      const o = inO * (1 - outO);
      if (o > maxO) { maxO = o; best = k; }
      img.style.opacity = o.toFixed(3);
      if (!RM) img.style.transform = `scale(${(1.08 - 0.08 * easeOut(range(U, k + 0.5, k + 1)) + 0.035 * range(U, k + 1, k + 1.6)).toFixed(4)})`;
    });
    intro.style.opacity = String(1 - range(U, 0.12, 0.42));
    intro.style.transform = `translate3d(0, ${-24 * range(U, 0.12, 0.42)}px, 0)`;
    spots.forEach((s, k) => {
      const o = k === best ? range(maxO, 0.6, 0.95) : 0;
      s.style.opacity = o.toFixed(3);
      s.style.setProperty('--lead', o.toFixed(3));
      s.classList.toggle('is-active', o > 0.02);
      s.inert = o < 0.5;
    });
    const shown = best >= 0 && maxO > 0.4 ? best : Math.max(0, Math.min(N - 1, Math.round(U - 1)));
    if (shown !== activeSpot) { idxEl.textContent = String(shown + 1).padStart(2, '0'); activeSpot = shown; }
    if (Math.abs(U - lastU) > 1e-4 || canvas.width !== Math.round(canvas.getBoundingClientRect().width * DPR())) {
      draw(U, 1 - maxO * 0.92); lastU = U;
    }
  });
}

/* ==========================================================================
   Areas — the name at the centre of the viewport (or under the pointer) leads
   ========================================================================== */
function initAreas() {
  const btns = $$('.areas__list button'), imgs = $$('.areas__frame img'), cap = $('.areas__caption-name');
  if (!btns.length) return;
  let cur = -1, hovering = false;
  const set = (i) => {
    if (i === cur) return;
    imgs.forEach((im, j) => { im.classList.toggle('was-active', j === cur); im.classList.toggle('is-active', j === i); });
    btns.forEach((b, j) => b.classList.toggle('is-active', j === i));
    cap.textContent = btns[i].textContent;
    cur = i;
  };
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  btns.forEach((b, i) => {
    b.addEventListener('click', () => set(i));
    if (fine) b.addEventListener('pointerenter', () => set(i));
  });
  const list = $('.areas__list');
  list.addEventListener('pointerenter', () => { hovering = fine; });
  list.addEventListener('pointerleave', () => { hovering = false; });
  set(0);
  ticks.add(() => {
    if (hovering || !inView(list)) return;
    const mid = innerHeight * 0.5;
    let best = 0, bd = Infinity;
    btns.forEach((b, i) => { const r = b.getBoundingClientRect(); const dd = Math.abs(r.top + r.height / 2 - mid); if (dd < bd) { bd = dd; best = i; } });
    set(best);
  });
}

/* ==========================================================================
   Recent work — direct manipulation rail
   1:1 drag with grab offset · rubber-band edges · momentum projection
   · velocity handoff · interruptible at any instant
   ========================================================================== */
function initRail() {
  const rail = $('.rail'), track = $('.rail__track');
  if (!rail) return;
  const cards = $$('.card', track), bar = $('.recent__bar span'), idxEl = $('.recent__index');
  const sx = new Spring(0, { response: 0.42, damping: 1 });
  let snaps = [], min = 0, max = 0, railW = 1;

  function measure() {
    const cs = getComputedStyle(rail);
    railW = rail.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    min = Math.min(0, -(track.scrollWidth - railW)); max = 0;
    snaps = [...new Set(cards.map((c) => Math.max(min, -c.offsetLeft)))];
    sx.snap(clamp(sx.value, min, max));
  }
  const rb = (o, dim, c = 0.55) => (o * dim * c) / (dim + c * o);
  const rubber = (x) => (x > max ? max + rb(x - max, railW) : x < min ? min - rb(min - x, railW) : x);
  const project = (v, d = 0.998) => ((v / 1000) * d) / (1 - d);
  const nearest = (x) => snaps.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a), snaps[0]);
  const currentIndex = () => snaps.indexOf(nearest(sx.target));
  const go = (i) => { sx.configure(0.45, 1); sx.target = snaps[clamp(i, 0, snaps.length - 1)]; };

  let down = false, dragging = false, moved = false, sX = 0, sY = 0, startPos = 0, hist = [], pid = null;
  rail.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = true; dragging = false; moved = false; pid = e.pointerId;
    sX = e.clientX; sY = e.clientY;
    // Interrupt: grab from the presentation value, kill the spring.
    sx.target = sx.value; sx.velocity = 0;
    hist = [{ t: e.timeStamp, x: e.clientX }];
  });
  rail.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - sX, dy = e.clientY - sY;
    if (!dragging) {
      if (Math.hypot(dx, dy) < 8) return;                 // hysteresis
      if (Math.abs(dy) > Math.abs(dx)) { down = false; return; } // vertical intent: let the page scroll
      dragging = moved = true; rail.setPointerCapture(pid); rail.classList.add('is-dragging');
      sX = e.clientX; startPos = sx.value;                // no jump on commit
    }
    const x = rubber(startPos + (e.clientX - sX));
    sx.value = sx.target = x; sx.velocity = 0;
    hist.push({ t: e.timeStamp, x: e.clientX });
    while (hist.length > 2 && e.timeStamp - hist[0].t > 100) hist.shift();
  });
  const release = (e) => {
    if (!down) return;
    down = false;
    if (!dragging) return;
    dragging = false; rail.classList.remove('is-dragging');
    const a = hist[0], b = hist[hist.length - 1];
    let v = b && a && b.t > a.t ? ((b.x - a.x) / (b.t - a.t)) * 1000 : 0;
    if (e && e.timeStamp - b.t > 80) v = 0;               // finger stopped before lifting
    const target = nearest(clamp(sx.value + project(v), min, max));
    sx.configure(0.45, Math.abs(v) > 500 ? 0.82 : 1);     // bounce only when thrown
    sx.velocity = v; sx.target = target;
  };
  rail.addEventListener('pointerup', release);
  rail.addEventListener('pointercancel', release);
  rail.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);

  let wheelT;
  rail.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    sx.configure(0.25, 1);
    sx.target = clamp(sx.target - e.deltaX, min - 80, max + 80);
    clearTimeout(wheelT);
    wheelT = setTimeout(() => { sx.configure(0.45, 1); sx.target = nearest(clamp(sx.target, min, max)); }, 140);
  }, { passive: false });

  rail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(currentIndex() + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(currentIndex() - 1); }
  });
  $('[data-rail="prev"]').addEventListener('click', () => go(currentIndex() - 1));
  $('[data-rail="next"]').addEventListener('click', () => go(currentIndex() + 1));

  measure();
  new ResizeObserver(measure).observe(rail);
  let lastI = -1;
  ticks.add((dt) => {
    if (!dragging) { if (RM) sx.snap(sx.target); else sx.step(dt); }
    track.style.transform = `translate3d(${sx.value.toFixed(2)}px,0,0)`;
    const p = min < 0 ? clamp(sx.value / min) : 0;
    bar.style.transform = `scaleX(${lerp(0.1, 1, p).toFixed(4)})`;
    const i = Math.round(p * (cards.length - 1));
    if (i !== lastI) { idxEl.textContent = String(i + 1).padStart(2, '0'); lastI = i; }
  });
}

/* ==========================================================================
   Chrome — nav theme follows content, menu sheet, reveals, clock, forms
   ========================================================================== */
function initNav() {
  const nav = $('#nav'), secs = $$('[data-nav]'), meta = $('meta[name="theme-color"]');
  let theme = '';
  ticks.add(() => {
    const y = nav.offsetHeight / 2;
    const s = secs.find((el) => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    const t = s ? s.dataset.nav : 'dark';
    if (t !== theme) { nav.dataset.theme = t; meta.content = t === 'dark' ? '#1E1B22' : '#F4F1EC'; theme = t; }
    nav.classList.toggle('is-scrolled', scrollY > innerHeight * 0.75);
  });

  const btn = $('.nav__menu'), sheet = $('#sheet');
  const open = () => {
    sheet.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.firstElementChild.textContent = 'Close';
    if (!RM) sheet.animate([{ opacity: 0, transform: 'scale(.94)', filter: 'blur(10px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 360, easing: 'cubic-bezier(.22,1,.36,1)' });
    $('a', sheet).focus();
  };
  const close = async (focus = true) => {
    if (sheet.hidden) return;
    btn.setAttribute('aria-expanded', 'false'); btn.firstElementChild.textContent = 'Menu';
    if (!RM) await sheet.animate([{ opacity: 1, transform: 'none', filter: 'blur(0)' }, { opacity: 0, transform: 'scale(.94)', filter: 'blur(10px)' }], { duration: 240, easing: 'cubic-bezier(.64,0,.78,0)' }).finished;
    sheet.hidden = true;
    if (focus) btn.focus();
  };
  btn.addEventListener('click', () => (sheet.hidden ? open() : close()));
  $$('a', sheet).forEach((a) => a.addEventListener('click', () => close(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.addEventListener('pointerdown', (e) => { if (!sheet.hidden && !sheet.contains(e.target) && !btn.contains(e.target)) close(false); });
}

function initReveals() {
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -12% 0px' });
  $$('[data-reveal], .contact__title').forEach((el) => io.observe(el));

  const foot = $('.footer__word');
  if (!foot) return;
  // Size the wordmark so it spans the footer's content width exactly.
  let lastW = 0;
  const fit = (force) => {
    const w = foot.parentElement.clientWidth;
    if (w === lastW && force !== true) return;
    lastW = w;
    foot.style.setProperty('--fs', '100px');
    const tw = foot.getBoundingClientRect().width;
    if (tw) foot.style.setProperty('--fs', `${(100 * w) / tw}px`);
  };
  fit(true);
  document.fonts?.ready.then(() => fit(true));
  new ResizeObserver(fit).observe(foot.parentElement);
  ticks.add(() => {
    const r = foot.parentElement.getBoundingClientRect();
    if (r.top > innerHeight) return;
    const p = RM ? 1 : easeOut(range(innerHeight - r.top, 0, r.height * 0.9));
    foot.style.setProperty('--rise', `${(1 - p) * 40}%`);
    foot.style.setProperty('--fade', p.toFixed(3));
  });
}

function initClock() {
  const el = $('.clock');
  const fmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
  const up = () => { el.textContent = fmt.format(new Date()); };
  up(); setInterval(up, 15000);
}

function openWhatsApp(text) {
  window.open(`https://wa.me/${WA}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

function initForms() {
  const ask = $('#ask'), input = $('#ask-input');
  $$('.ask__chips button').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.fill; input.focus(); }));
  ask.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) { input.focus(); input.placeholder = 'A house, a villa, a shop…'; return; }
    openWhatsApp(`Hi SRM Builders, I'd like to build: ${q}`);
  });

  const form = $('#enquiry');
  const rules = {
    name: (v) => (v.trim().length >= 2 ? '' : 'Please add your name.'),
    phone: (v) => (/^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, '')) ? '' : 'Enter a 10-digit mobile number.'),
  };
  const check = (input) => {
    const rule = rules[input.name]; if (!rule) return true;
    const msg = rule(input.value), field = input.closest('.field');
    field.classList.toggle('is-invalid', !!msg);
    field.querySelector('.field__msg').textContent = msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return !msg;
  };
  $$('input', form).forEach((i) => {
    i.addEventListener('blur', () => { if (i.value) check(i); });
    i.addEventListener('input', () => { if (i.closest('.field').classList.contains('is-invalid')) check(i); });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const inputs = $$('input', form);
    const ok = inputs.map(check).every(Boolean);
    if (!ok) { inputs.find((i) => i.getAttribute('aria-invalid') === 'true').focus(); return; }
    const d = Object.fromEntries(new FormData(form));
    openWhatsApp([
      'Hi SRM Builders,',
      `Name: ${d.name}`, `Phone: ${d.phone}`,
      d.where && `Plot: ${d.where}`, d.what && `Looking to build: ${d.what}`,
    ].filter(Boolean).join('\n'));
  });
}

/* ========================================================================== */
const startHero = initHero();
initNav();
initBuild();
initStatement();
initWalk();
initAreas();
initRail();
initReveals();
initClock();
initForms();
intro(startHero);
