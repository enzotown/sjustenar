/* Sju stenar — lagori (satoliya / seven stones, Indien). Barn 4–7 år.
   Barnet drar bollen mot stentornet och släpper, tornet rasar, och sedan byggs
   de sju stenarna upp igen — störst underst — medan rösten räknar ett till sju.
   Ingen förlust: en bom ger ett vänligt "nästan", en fel sten sägs det om, och
   efter två försök lyser rätt sten. Byggt för pekskärm (iPad), svensk röst. */
'use strict';

const cv = document.getElementById('c');
// Skolappar's snippet (class mode): a round is one tower – the throw and the rebuild of seven
// stones; round_done sends the share of those eight steps that were right at the first try
const report = (name, value) => window.skolappar?.event(name, value);
let rondForsta = 0;
const ctx = cv.getContext('2d');
const DPR = Math.min(window.devicePixelRatio || 1, 2);
let W = 0, H = 0, LAY = {};

const COL = {
  ink: '#3f3126', dim: '#6f6455',
  cream: '#fff8ec', creamSoft: 'rgba(255,248,236,0.55)',
  dirt1: '#c39a68', dirt2: '#b0854f', dirt3: '#96683a',
  grass1: '#8ab56a', grass2: '#5f8a49', grass3: '#4b7338',
  stoneA: '#d3ccbe', stoneC: '#a49c8b',
  ball1: '#e2703f', ball2: '#a83f26',
  star: '#ffcf4a', starEdge: '#d99a1f',
  play: '#7fc47c'
};
const TON = { a: COL.stoneA, d: COL.stoneC, s: 'rgba(84,74,58,0.55)', f: 'rgba(120,110,92,0.45)' };

const ANTAL = 7;                 // sju stenar i tornet (traditionen: fem eller sju)
const ORD = ['Ett!', 'Två!', 'Tre!', 'Fyra!', 'Fem!', 'Sex!', 'Sju!'];
const RUNDOR = 3;                // tre torn, sedan fest
const K = 3.0;                   // friktion: stoppsträcka = fart / K
const SLUT_FART = 26;

const G = {
  mode: 'intro',                 // intro | spel | fest
  fas: 'kast',                   // kast | rull | ras | bygg | klar
  round: 0, stars: 0,
  stones: [],                    // {i, w, t, x, y, rot, ox, oy, iTorn}
  slots: [],
  ball: { x: 0, y: 0, vx: 0, vy: 0, r: 14, iLuft: false },
  drag: null,                    // {x, y} – fingret medan bollen siktas
  grav: null,                    // {index, dx, dy}
  misses: 0, felt: 0, hint: false, glod: -1,
  placed: 0, kast: 0, hemT: 0,
  sagt: false,
  msg: '', msgT: 0,
  rasT: 0, vanta: 0,
  pop: [], confetti: [], t: 0, queue: []
};

/* ---------- ljud ---------- */
let audioCtx = null;
function unlockAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(f, dur, vol, type, slide, delay) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + (delay || 0);
  try {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(50, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.14, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  } catch (e) {}
}
function say(text, nu) {
  if (window.__rost && window.__rost(text, !!nu)) return;
}
function pling() { tone(880, 0.14, 0.13, 'sine', 1240); tone(1320, 0.18, 0.09, 'sine', 1600, 0.07); }
function knuff() { tone(300, 0.14, 0.10, 'triangle', 190); }
function lyft() { tone(340, 0.08, 0.05, 'sine', 480); }
function klick() { tone(560, 0.07, 0.10, 'square', 320); }
function rullLjud() { tone(115, 0.30, 0.05, 'triangle', 88); }
function krasch() {
  tone(190, 0.20, 0.15, 'triangle', 90);
  tone(130, 0.26, 0.12, 'triangle', 66, 0.05);
  tone(240, 0.13, 0.10, 'square', 140, 0.11);
  for (let i = 0; i < 5; i++) tone(700 + i * 190, 0.05, 0.045, 'square', 420 + i * 90, 0.16 + i * 0.055);
}
function festLjud() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 0.10, 'sine', f * 1.01, i * 0.11)); }

/* ---------- geometri ---------- */
function slotGeo(cx, baseY, baseW) {
  const ut = [];
  let topp = baseY;                 // underkanten på stenen längst ner
  for (let i = 0; i < ANTAL; i++) {
    const w = baseW * Math.pow(0.86, i);
    const t = w * 0.26;             // tjockleken (sidan) – platta stenar
    const topY = topp - t;          // toppytans mitt
    ut.push({ i: i, x: cx, y: topp, topY: topY, w: w, t: t });
    topp = topY + t * 0.20;         // nästa sten vilar lite omlott
  }
  return ut;
}

function tornHem() {                // markplatserna: stenarna ligger utspridda på gräset runt gläntan
  return [
    { ox: -1.32, oy: 0.36 }, { ox: 1.32, oy: 0.36 },
    { ox: -0.92, oy: 0.84 }, { ox: 0.96, oy: 0.84 },
    { ox: -0.42, oy: 1.06 }, { ox: 0.46, oy: 1.06 },
    { ox: 1.18, oy: 0.98 }
  ];
}

function layout() {
  W = Math.max(300, window.innerWidth);
  H = Math.max(320, window.innerHeight);
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';

  const land = W > H;
  const topPad = land ? Math.max(62, H * 0.135) : Math.max(90, H * 0.125);
  const botPad = Math.max(18, H * 0.035);
  const availH = H - topPad - botPad;
  const R = Math.max(78, Math.min(W * 0.30, availH * 0.335));
  const cx = W * 0.5;
  const cy = topPad + availH * 0.40;
  const baseY = cy - R * 0.10;                 // tornet står i gläntans övre del
  const baseW = R * 0.62;
  const kWidth = Math.max(60, Math.min(W, H) * 0.150);
  const kx = Math.max(kWidth * 0.60, Math.min(W * 0.175, cx - R - kWidth * 0.30));
  const ky = H - botPad - 2;

  LAY = {
    land: land, topPad: topPad, botPad: botPad, availH: availH,
    R: R, cx: cx, cy: cy, baseY: baseY, baseW: baseW,
    kWidth: kWidth, kx: kx, ky: ky, ballR: Math.max(12, Math.min(W, H) * 0.030)
  };
  LAY.speaker = { r: Math.max(24, Math.min(W, H) * 0.043), y: topPad * 0.45 };
  LAY.speaker.x = 88 + LAY.speaker.r + 6;
  LAY.stars = { x: W - 16, y: topPad * 0.45, r: Math.max(8, Math.min(14, Math.min(W, H) * 0.019)) };
  LAY.hand = { x: kx + kWidth * 0.44, y: ky - kWidth * 0.46 };
  LAY.hem = tornHem();

  const r = Math.max(34, Math.min(W, H) * 0.072);
  const fsI = Math.max(20, Math.min(W, H) * 0.052);   // startskärmens textstorlek (som i drawIntro)
  /* "Börja"-lappen under knappen ska få plats på skärmen */
  LAY.btn = { x: cx, y: Math.min(H - botPad - r - 14, H - 8 - fsI * 1.05 - r * 1.02), r: r };
  LAY.iR = R * 0.60;
  LAY.icy = topPad + availH * 0.24;
  LAY.iBase = LAY.icy + LAY.iR * 0.30;
  LAY.iBaseW = LAY.iR * 0.62;
  LAY.iSlots = slotGeo(cx, LAY.iBase, LAY.iBaseW);
  LAY.iKx = Math.max(kWidth * 0.55, cx - LAY.iR * 1.02);
  LAY.iKy = LAY.iBase + 8;
  LAY.titleY = Math.min(H * 0.82, (LAY.iBase + LAY.iR + H) / 2 - LAY.iR * 0.12,
                        /* underrubriken slutar ovanför den pulserande knappen */
                        LAY.btn.y - r * 1.06 - 10 - fsI * 0.36 - fsI * 1.15);

  placeraOm();
  if (G.hemT <= 0 && !G.ball.iLuft) { G.ball.x = LAY.hand.x; G.ball.y = LAY.hand.y; }
}

function placeraOm() {              // tornet och markstenarna följer den nya layouten
  const slots = slotGeo(LAY.cx, LAY.baseY, LAY.baseW);
  G.slots = slots;
  LAY.slots = slots;
  G.ball.r = LAY.ballR;
  if (!G.stones.length) return;
  G.stones.forEach(s => {
    if (s.iTorn) { s.x = slots[s.i].x; s.y = slots[s.i].y - s.t; return; }
    s.x = LAY.cx + s.ox * LAY.R;
    s.y = LAY.baseY + s.oy * LAY.R;
  });
}

function towerBox() {
  const s0 = LAY.slots[0], sLast = LAY.slots[ANTAL - 1];
  return {
    x0: LAY.cx - s0.w * 0.5, x1: LAY.cx + s0.w * 0.5,
    y0: sLast.topY - sLast.w * 0.28, y1: LAY.baseY + s0.w * 0.30
  };
}

/* ---------- spel ---------- */
function schedule(fn, delay) { G.queue.push({ t: delay, fn: fn }); }
function meddela(text, tid) { G.msg = text; G.msgT = tid == null ? 3 : tid; }

function nyTorn() {
  G.slots = slotGeo(LAY.cx, LAY.baseY, LAY.baseW);
  const hem = LAY.hem;
  G.stones = G.slots.map(sl => ({
    i: sl.i, w: sl.w, t: sl.t,
    ox: hem[sl.i].ox, oy: hem[sl.i].oy,
    x: sl.x, y: sl.y - sl.t, rot: (sl.i % 2 ? 0.014 : -0.014), iTorn: true
  }));
  G.stones.sort((a, b) => b.w - a.w);            // ritordning: minst överst
}

function nyRunda(idx) {
  G.round = idx;
  G.fas = 'kast';
  G.misses = 0; G.placed = 0; G.felt = 0; G.hint = false; G.glod = -1;
  G.drag = null; G.grav = null; G.vanta = 0; G.sagt = false;
  G.hemT = 0; G.ball.iLuft = false; G.ball.vx = 0; G.ball.vy = 0;
  nyTorn();
  G.ball.x = LAY.hand.x; G.ball.y = LAY.hand.y;
  rondForsta = 0;
  report('round_start');
  meddela('Dra bollen mot tornet och släpp!', 4);
  say('Dra bollen mot tornet och släpp!');
}

function startGame() {
  G.mode = 'spel';
  G.stars = 0; G.confetti = []; G.queue = [];
  nyRunda(0);
}

function kasta(len, ux, uy) {
  if (G.fas !== 'kast' || G.hemT > 0 || len < 12) return;
  const maxLen = Math.hypot(W, H) * 0.62;
  const l = Math.min(len, maxLen);
  const v = l * K;
  G.ball.vx = ux * v;
  G.ball.vy = uy * v;
  G.ball.iLuft = true;
  G.kast++;
  G.fas = 'rull';
  G.drag = null;
  G.vanta = 0;
  rullLjud();
}

function siktSlapp(p) {
  if (G.fas !== 'kast' || G.hemT > 0) { G.drag = null; return; }
  const dx = p.x - G.ball.x, dy = p.y - G.ball.y;
  const len = Math.hypot(dx, dy);
  G.drag = null;
  if (len < 12) return;
  kasta(len, dx / len, dy / len);
}

function raset() {
  G.fas = 'ras';
  G.rasT = 1.0;
  if (G.mode === 'spel' && G.misses === 0) rondForsta++;
  G.misses = 0; G.hint = false;
  krasch();
  meddela('Aj! Tornet föll!', 2.2);
  say('Aj! Tornet föll!');
  G.ball.vx *= -0.30; G.ball.vy *= -0.30;
  G.stones.forEach(s => {
    const h = LAY.hem[s.i];
    s.iTorn = false;
    const dx = (LAY.cx + h.ox * LAY.R + (s.i % 2 ? 7 : -7)) - s.x;
    const dy = (LAY.baseY + h.oy * LAY.R + (s.i % 3) * 4) - s.y;
    s.vx = dx * K; s.vy = dy * K;
    s.rotV = (s.i % 2 ? 1 : -1) * (0.5 + 0.1 * s.i);
  });
}

function byggStart() {
  G.fas = 'bygg';
  G.placed = 0; G.felt = 0; G.glod = -1; G.vanta = 0; G.sagt = false;
  G.hemT = 1.6;
  meddela('Nu bygger vi upp tornet igen!', 3);
  say('Nu bygger vi upp det igen!');
}

function kvarStenar() { return G.stones.filter(s => !s.iTorn); }

function slappSten(p) {
  const g = G.grav;
  G.grav = null;
  G.drag = null;
  if (!g) return;
  const s = G.stones[g.index];
  if (!s || s.iTorn) return;
  const box = towerBox();
  const iTornet = p.x > box.x0 - 40 && p.x < box.x1 + 40 && p.y > box.y0 - 70 && p.y < box.y1 + 80;
  if (iTornet) {
    const behov = G.placed;                    // platsen nedifrån kräver sten nummer 'behov'
    if (s.i === behov) {
      const sl = G.slots[behov];
      s.iTorn = true;
      s.x = sl.x; s.y = sl.y - sl.t;
      s.rot = (sl.i % 2 ? 0.014 : -0.014);
      G.placed++;
      if (G.mode === 'spel' && G.felt === 0) rondForsta++;
      G.felt = 0; G.glod = -1;
      G.pop.push({ x: sl.x, y: sl.y, t: 0.42 });
      pling();
      say(ORD[G.placed - 1]);
      if (G.placed >= ANTAL) tornKlart();
      else if (G.placed === 1) meddela('Fint! Nu den näst största.', 2.4);
      else meddela(ORD[G.placed - 1], 1.4);
      return;
    }
    knuff();
    G.felt++;
    if (G.mode === 'spel') report('hint');
    s.x = LAY.cx + s.ox * LAY.R;
    s.y = LAY.baseY + s.oy * LAY.R;
    if (G.felt >= 2) {
      G.glod = behov;
      meddela('Här är den!', 2.6);
      say('Här är den!');
      schedule(() => { if (G.fas === 'bygg') say('Leta efter den största stenen!'); }, 2.0);
    } else {
      meddela('Den passar inte här. Prova en annan sten.', 2.6);
      say('Den passar inte här. Prova en annan sten.');
    }
    return;
  }
  // släppt på marken: stenen får ligga där
  s.ox = (p.x - LAY.cx) / LAY.R;
  s.oy = (p.y - LAY.baseY) / LAY.R;
  s.x = p.x; s.y = p.y;
  klick();
}

function tornKlart() {
  G.fas = 'klar';
  if (G.mode === 'spel') report('round_done', Math.round(100 * rondForsta / (ANTAL + 1)));
  G.stars = Math.min(RUNDOR, G.stars + 1);
  meddela('Sju stenar! Bra byggt!', 3);
  say('Sju stenar! Bra byggt!');
  festLjud();
  konfetti(14);
  schedule(() => {
    if (G.mode === 'fest') { nyFestTorn(); return; }
    if (G.round >= RUNDOR - 1) tillFest();
    else nyRunda(G.round + 1);
  }, 2.2);
}

function nyFestTorn() {
  G.fas = 'kast';
  G.placed = 0; G.felt = 0; G.glod = -1; G.vanta = 0; G.misses = 0; G.sagt = false;
  G.hemT = 0;
  nyTorn();
  G.ball.iLuft = false;
  G.ball.x = LAY.hand.x; G.ball.y = LAY.hand.y;
  meddela('Dra bollen mot tornet och släpp!', 3);
}

function konfetti(n) {
  for (let i = 0; i < n; i++) {
    G.confetti.push({
      x: W * (0.15 + Math.random() * 0.7), y: -20 - Math.random() * H * 0.3,
      vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 90,
      r: 4 + Math.random() * 6, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 6,
      col: ['#ffcf4a', '#e07a3c', '#7fc47c', '#5aa9dd', '#f2a0c0'][i % 5]
    });
  }
}

function tillFest() {
  G.mode = 'fest';
  G.fas = 'kast';
  G.queue = []; G.drag = null; G.grav = null;
  G.placed = 0; G.felt = 0; G.glod = -1; G.vanta = 0; G.misses = 0; G.hemT = 0;
  G.msg = 'Bra jobbat!'; G.msgT = 4;
  say('Nu får du välta tornet hur många gånger du vill!');
  festLjud();
  konfetti(26);
}

/* ---------- update ---------- */
function update(dt) {
  G.t += dt;
  if (G.msgT > 0) G.msgT = Math.max(0, G.msgT - dt);
  for (let i = G.queue.length - 1; i >= 0; i--) {
    G.queue[i].t -= dt;
    if (G.queue[i].t <= 0) { const f = G.queue[i].fn; G.queue.splice(i, 1); try { f(); } catch (e) {} }
  }
  G.pop.forEach(p => { p.t -= dt; });
  G.pop = G.pop.filter(p => p.t > 0);
  G.confetti.forEach(c => {
    c.vy += 60 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
    if (c.y > H + 20) { c.y = -20; c.x = W * (0.1 + Math.random() * 0.8); c.vy = 60 + Math.random() * 90; }
    /* Skolappars Kotten-knapp sitter i hörnet uppe till vänster: konfettin faller förbi det */
    if (c.y < 92 && c.x < 92) { c.x = 92; c.vx = Math.abs(c.vx); }
  });

  const b = G.ball;
  if (G.hemT > 0) {                       // bollen rullar hem till handen
    G.hemT -= dt;
    const k = Math.min(1, 8 * dt);
    b.x += (LAY.hand.x - b.x) * k;
    b.y += (LAY.hand.y - b.y) * k;
    if (G.hemT <= 0 || Math.hypot(LAY.hand.x - b.x, LAY.hand.y - b.y) < 5) {
      b.x = LAY.hand.x; b.y = LAY.hand.y; b.vx = 0; b.vy = 0; b.iLuft = false; G.hemT = 0;
    }
  } else if (G.fas === 'rull') {
    b.x += b.vx * dt; b.y += b.vy * dt;
    const d = Math.exp(-K * dt);
    b.vx *= d; b.vy *= d;
    if (b.x < b.r || b.x > W - b.r) { b.x = Math.max(b.r, Math.min(W - b.r, b.x)); b.vx *= -0.2; }
    if (b.y < b.r || b.y > H - b.r) { b.y = Math.max(b.r, Math.min(H - b.r, b.y)); b.vy *= -0.2; }
    const box = towerBox();
    const m = b.r * 0.6 + 6;
    if (b.x > box.x0 - m && b.x < box.x1 + m && b.y > box.y0 - m && b.y < box.y1 + m) { raset(); return; }
    if (Math.hypot(b.vx, b.vy) < SLUT_FART) domBom();
  } else if (G.fas === 'ras') {
    G.rasT -= dt;
    G.stones.forEach(s => {
      if (s.iTorn) return;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const d = Math.exp(-K * dt);
      s.vx *= d; s.vy *= d;
      s.rot += (s.rotV || 0) * dt;
      const hx = LAY.cx + s.ox * LAY.R, hy = LAY.baseY + s.oy * LAY.R;
      if (Math.hypot(hx - s.x, hy - s.y) < 4 || G.rasT < 0.28) {
        s.x = hx; s.y = hy; s.rot = (s.i % 2 ? 0.14 : -0.16); s.vx = 0; s.vy = 0;
      }
    });
    b.x += b.vx * dt; b.y += b.vy * dt;
    const d2 = Math.exp(-K * 1.4 * dt);
    b.vx *= d2; b.vy *= d2;
    if (G.rasT <= 0) byggStart();
  } else if (G.fas === 'bygg') {
    if (G.grav == null) {
      G.vanta += dt;
      if (G.vanta > 4 && !G.sagt) { G.sagt = true; say('Leta efter den största stenen!'); }
      if (G.vanta > 13 && G.glod < 0) { G.glod = G.placed; say('Här är den!'); if (G.mode === 'spel') report('hint'); }
    }
  }

  if (G.grav != null) {
    const s = G.stones[G.grav.index];
    if (s) { s.x = G.drag.x - G.grav.dx; s.y = G.drag.y - G.grav.dy; }
  }
}

function domBom() {
  const b = G.ball;
  const box = towerBox();
  const mal = { x: LAY.cx, y: (box.y0 + box.y1) / 2 };
  const avst = Math.hypot(mal.x - LAY.hand.x, mal.y - LAY.hand.y);
  const kvar = Math.hypot(b.x - LAY.hand.x, b.y - LAY.hand.y);
  G.misses++;
  if (G.mode === 'spel') report('hint');
  G.fas = 'kast';
  G.hemT = 0.6;
  if (kvar < avst * 0.45) {
    meddela('Nästan! Dra ända fram till tornet.', 2.6);
    say('Nästan! Dra ända fram till tornet.');
  } else {
    meddela('Nästan! Prova igen.', 2.4);
    say('Nästan! Prova igen.');
  }
  if (G.misses >= 2) G.hint = true;
}

/* ---------- ritning ---------- */
function rr(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function text(str, x, y, size, col, weight) {
  ctx.font = (weight || 800) + ' ' + Math.round(size) + 'px "Trebuchet MS", ui-rounded, system-ui, sans-serif';
  ctx.fillStyle = col || COL.cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function measure(str, size, weight) {
  ctx.font = (weight || 800) + ' ' + Math.round(size) + 'px "Trebuchet MS", ui-rounded, system-ui, sans-serif';
  return ctx.measureText(str).width;
}

function drawGround() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, COL.grass1); g.addColorStop(1, COL.grass3);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(60,100,48,0.45)';
  ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const gx = ((i * 271) % 983) / 983 * W;
    const gy = ((i * 419 + 53) % 977) / 977 * H;
    if (Math.hypot(gx - LAY.cx, gy - LAY.cy) < LAY.R * 1.25) continue;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + k * 5, gy - 8, gx + k * 9, gy - 15);
      ctx.stroke();
    }
  }
  drawRing(LAY.cx, LAY.cy, LAY.R);
  if (W > 620) {
    const sx = 88 + LAY.speaker.r * 2 + 30, sy = LAY.topPad * 0.5, sr = Math.min(W, H) * 0.030;
    ctx.save();
    ctx.fillStyle = 'rgba(255,209,102,0.85)';
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * (sr + 6), sy + Math.sin(a) * (sr + 6));
      ctx.lineTo(sx + Math.cos(a) * (sr + 13), sy + Math.sin(a) * (sr + 13));
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawRing(cx, cy, R) {
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy - R * 0.15, R * 0.15, cx, cy, R);
  g.addColorStop(0, COL.dirt1); g.addColorStop(0.7, COL.dirt2); g.addColorStop(1, COL.dirt3);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.82, 0, 0, 6.283); ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,236,0.70)';
  ctx.lineWidth = Math.max(3, R * 0.022);
  ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.86, R * 0.70, 0, 0, 6.283); ctx.stroke();
  ctx.fillStyle = 'rgba(120,86,52,0.50)';
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * 6.283;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.80, 1.6 + (i % 3), 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

function drawStone(x, y, w, t, rot, tone) {
  const ry = w * 0.26;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.fillStyle = 'rgba(60,40,22,0.20)';
  ctx.beginPath(); ctx.ellipse(0, ry * 0.5, w * 0.52, ry * 0.62, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = tone.d;
  ctx.beginPath(); ctx.ellipse(0, -t, w / 2, ry, 0, 0, 6.283); ctx.fill();
  ctx.fillRect(-w / 2, -t, w, t);
  ctx.fillStyle = tone.a;
  ctx.beginPath(); ctx.ellipse(0, -t, w / 2, ry, 0, 0, 6.283); ctx.fill();
  ctx.strokeStyle = tone.s; ctx.lineWidth = Math.max(1.2, w * 0.012);
  ctx.stroke();
  ctx.fillStyle = tone.f;
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + w * 0.03;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * w * 0.20, -t + Math.sin(a) * ry * 0.42, w * 0.055, ry * 0.24, a, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

function drawKotten(x, feetY, w, wave) {
  ctx.save();
  ctx.fillStyle = 'rgba(30,25,20,0.22)';
  ctx.beginPath(); ctx.ellipse(x, feetY + 1, w * 0.30, w * 0.09, 0, 0, 6.283); ctx.fill();
  ctx.restore();
  KOTTEN.drawAtFeet(ctx, x, feetY, w, { wave: wave ? 1 : 0 });
}

function drawBall(x, y, r) {
  ctx.save();
  ctx.fillStyle = 'rgba(30,25,20,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.85, r * 0.95, r * 0.34, 0, 0, 6.283); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.1);
  g.addColorStop(0, '#f0a071'); g.addColorStop(0.6, COL.ball1); g.addColorStop(1, COL.ball2);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  ctx.strokeStyle = 'rgba(90,30,14,0.55)'; ctx.lineWidth = Math.max(1.5, r * 0.10);
  ctx.beginPath(); ctx.arc(x, y, r * 0.62, -0.6, 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.62, 2.5, 4.6); ctx.stroke();
  ctx.restore();
}

function drawPrickLinje(x1, y1, x2, y2, col) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const steg = Math.max(1, Math.floor(d / 18));
  ctx.save();
  ctx.fillStyle = col;
  for (let i = 0; i <= steg; i++) {
    const t = i / steg;
    ctx.beginPath();
    ctx.arc(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3.4, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

function drawGhost(sl) {
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = 'rgba(255,248,236,0.65)';
  ctx.lineWidth = Math.max(2, sl.w * 0.018);
  ctx.beginPath(); ctx.ellipse(sl.x, sl.topY, sl.w / 2, sl.w * 0.26, 0, 0, 6.283); ctx.stroke();
  ctx.restore();
}

function drawRaknare() {            // sju prickar i HUD: fylld = stenen är på plats
  const st = LAY.stars;
  const r = Math.max(3.2, st.r * 0.40), gap = r * 3.0;
  const x0 = st.x - st.r - r - (ANTAL - 1) * gap;
  const y = st.y + st.r * 2.6;
  for (let i = 0; i < ANTAL; i++) {
    ctx.beginPath();
    ctx.arc(x0 + i * gap, y, r, 0, 6.283);
    if (i < G.placed) { ctx.fillStyle = COL.star; ctx.fill(); ctx.strokeStyle = COL.starEdge; }
    else { ctx.fillStyle = 'rgba(255,248,236,0.22)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,248,236,0.55)'; }
    ctx.lineWidth = Math.max(1.1, r * 0.30);
    ctx.stroke();
  }
}

function starPath(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr2 = i % 2 ? r * 0.46 : r;
    const px = x + Math.cos(a) * rr2, py = y + Math.sin(a) * rr2;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawHud() {
  const st = LAY.stars, r = st.r, gap = r * 2.4;
  for (let i = 0; i < RUNDOR; i++) {
    const x = st.x - r - (RUNDOR - 1 - i) * gap;
    starPath(x, st.y, r);
    if (i < G.stars) { ctx.fillStyle = COL.star; ctx.fill(); ctx.strokeStyle = COL.starEdge; }
    else { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill(); ctx.strokeStyle = 'rgba(253,248,236,0.6)'; }
    ctx.lineWidth = Math.max(1.3, r * 0.18);
    ctx.stroke();
  }
  const sp = LAY.speaker;
  ctx.save();
  ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, 6.283);
  ctx.fillStyle = 'rgba(255,248,236,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(63,49,38,0.18)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = COL.ink;
  const k = sp.r * 0.42;
  ctx.beginPath();
  ctx.moveTo(sp.x - k * 0.9, sp.y - k * 0.34);
  ctx.lineTo(sp.x - k * 0.42, sp.y - k * 0.34);
  ctx.lineTo(sp.x + k * 0.08, sp.y - k * 0.85);
  ctx.lineTo(sp.x + k * 0.08, sp.y + k * 0.85);
  ctx.lineTo(sp.x - k * 0.42, sp.y + k * 0.34);
  ctx.lineTo(sp.x - k * 0.9, sp.y + k * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = COL.ink; ctx.lineWidth = Math.max(2, sp.r * 0.09); ctx.lineCap = 'round';
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(sp.x + k * 0.18, sp.y, k * (0.34 + i * 0.30), -0.85, 0.85);
    ctx.stroke();
  }
  ctx.restore();

  drawRaknare();

  if (G.msg && G.msgT > 0) {
    const starsLeft = st.x - r - 5 * gap - r - 6;
    const left = sp.x + sp.r + 10, room = starsLeft - left;
    let size = Math.max(12, Math.min(LAY.R * 0.115, 25));
    while (size > 11 && measure(G.msg, size) + size * 1.3 > room) size -= 1;
    const w = measure(G.msg, size) + size * 1.3;
    if (room > 70) {
      const x = left + room / 2;
      ctx.fillStyle = 'rgba(255,248,236,0.93)';
      rr(x - w / 2, st.y - size * 0.95, w, size * 1.9, size);
      ctx.fill();
      text(G.msg, x, st.y, size, COL.ink, 700);
    }
  }
}

function aktuellFras() {
  if (G.fas === 'bygg' || G.fas === 'ras') return 'Leta efter den största stenen!';
  return 'Dra bollen mot tornet och släpp!';
}

function drawSpel() {
  drawGround();

  G.stones.filter(s => s.iTorn).sort((a, b) => a.i - b.i)
    .forEach(s => drawStone(s.x, s.y, s.w, s.t, 0, TON));
  if (G.fas === 'bygg' && G.placed < ANTAL) drawGhost(G.slots[G.placed]);

  G.stones.filter(s => !s.iTorn).forEach(s => {
    if (G.grav && G.stones[G.grav.index] === s) return;
    drawStone(s.x, s.y, s.w, s.t, s.rot, TON);
  });

  if (G.glod >= 0 && G.fas === 'bygg') {
    const s = G.stones.find(x => x.i === G.glod && !x.iTorn);
    if (s) {
      const pu = 0.5 + 0.5 * Math.sin(G.t * 5.6);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,207,74,' + (0.5 + 0.45 * pu) + ')';
      ctx.lineWidth = Math.max(3, s.w * 0.045);
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - s.t / 2, s.w * 0.70, s.w * 0.44, 0, 0, 6.283);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (G.grav) {
    const s = G.stones[G.grav.index];
    if (s) drawStone(s.x, s.y, s.w * 1.04, s.t * 1.04, s.rot, TON);
  }

  if (G.fas === 'kast' && G.drag) {
    const b = G.ball;
    const dx = G.drag.x - b.x, dy = G.drag.y - b.y;
    const len = Math.hypot(dx, dy);
    if (len > 12) {
      const l = Math.min(len, Math.hypot(W, H) * 0.62);
      const ux = dx / len, uy = dy / len;
      const ex = b.x + ux * l, ey = b.y + uy * l;
      drawPrickLinje(b.x + ux * (b.r + 8), b.y + uy * (b.r + 8), ex, ey, 'rgba(255,248,236,0.75)');
      ctx.save();
      ctx.strokeStyle = 'rgba(255,207,74,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(ex, ey, Math.max(9, b.r * 0.72), 0, 6.283); ctx.stroke();
      ctx.restore();
    }
  }
  if (G.fas === 'kast' && G.hint && G.hemT <= 0) {
    const box = towerBox();
    drawPrickLinje(G.ball.x, G.ball.y, LAY.cx, (box.y0 + box.y1) / 2, 'rgba(255,207,74,0.6)');
  }

  drawKotten(LAY.kx, LAY.ky, LAY.kWidth, G.mode === 'fest' || G.fas === 'klar');
  drawBall(G.ball.x, G.ball.y, G.ball.r);

  G.pop.forEach(p => {
    const t = 1 - p.t / 0.42;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,248,236,' + (0.6 * (1 - t)) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, 20 + t * 46, 14 + t * 30, 0, 0, 6.283); ctx.stroke();
    ctx.restore();
  });

  if (G.mode === 'fest') {
    G.confetti.forEach(c => {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillStyle = c.col;
      ctx.fillRect(-c.r, -c.r * 0.6, c.r * 2, c.r * 1.2);
      ctx.restore();
    });
    const size = Math.max(14, Math.min(W, H) * 0.040);
    const w = measure('Bra jobbat!', size) + size * 2.2;
    ctx.fillStyle = 'rgba(255,248,236,0.95)';
    rr(W / 2 - w / 2, LAY.topPad * 0.18, w, size * 2, size);
    ctx.fill();
    text('Bra jobbat!', W / 2, LAY.topPad * 0.18 + size, size, COL.ink, 800);
    drawIgenKnapp();
  }
  drawHud();
}

function drawIgenKnapp() {
  const r = Math.max(32, Math.min(W, H) * 0.058);
  let cx = Math.max(r + 18, W * 0.10);
  const cy = H - LAY.botPad - r - 14;
  /* bollen väntar i Kottens hand: lägg aldrig knappen över den (telefon) – då till höger */
  if (cx + r * 1.2 > LAY.hand.x - G.ball.r - 8) cx = W - Math.max(r + 18, W * 0.10);
  const pu = 1 + 0.035 * Math.sin(G.t * 6.2);
  ctx.save();
  ctx.shadowColor = 'rgba(20,30,20,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
  ctx.beginPath(); ctx.arc(cx, cy, r * pu, 0, 6.283);
  ctx.fillStyle = COL.play; ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.46, -0.6, 4.2);
  ctx.strokeStyle = COL.cream; ctx.lineWidth = r * 0.17; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath();
  const ax = cx + Math.cos(-0.6) * r * 0.46, ay = cy + Math.sin(-0.6) * r * 0.46;
  ctx.moveTo(ax - r * 0.16, ay - r * 0.20);
  ctx.lineTo(ax + r * 0.06, ay + r * 0.10);
  ctx.lineTo(ax - r * 0.28, ay + r * 0.14);
  ctx.closePath(); ctx.fillStyle = COL.cream; ctx.fill();
  G.igenBtn = { x: cx, y: cy, r: r * 1.2 };
}

function drawIntro() {
  drawGround();
  drawRing(LAY.cx, LAY.icy, LAY.iR);
  LAY.iSlots.forEach(sl => drawStone(sl.x, sl.y - sl.t, sl.w, sl.t, 0, TON));
  drawKotten(LAY.iKx, LAY.iKy, LAY.kWidth * 0.92, true);

  const fs = Math.max(20, Math.min(W, H) * 0.052);
  ctx.save();
  ctx.shadowColor = 'rgba(30,40,25,0.5)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
  text('Sju stenar', W / 2, LAY.titleY, fs * 1.5, COL.cream, 800);
  text('Vält tornet och bygg upp det igen', W / 2, LAY.titleY + fs * 1.15, fs * 0.70, 'rgba(255,248,236,0.95)', 600);
  ctx.restore();

  const b = LAY.btn, pu = 1 + 0.035 * Math.sin(G.t * 6.2);
  ctx.save();
  ctx.shadowColor = 'rgba(20,30,20,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r * pu, 0, 6.283);
  ctx.fillStyle = COL.play; ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(b.x - b.r * 0.24, b.y - b.r * 0.34);
  ctx.lineTo(b.x + b.r * 0.40, b.y);
  ctx.lineTo(b.x - b.r * 0.24, b.y + b.r * 0.34);
  ctx.closePath(); ctx.fillStyle = COL.cream; ctx.fill();
  const lw = measure('Börja', fs * 0.70) + fs * 1.2;
  ctx.fillStyle = 'rgba(255,248,236,0.92)';
  rr(W / 2 - lw / 2, b.y + b.r * 1.02, lw, fs * 1.05, fs * 0.52);
  ctx.fill();
  text('Börja', W / 2, b.y + b.r * 1.02 + fs * 0.52, fs * 0.66, COL.ink, 700);
  G.startBtn = { x: b.x, y: b.y, r: b.r * 1.15 };
}

function draw() {
  try {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (G.mode === 'intro') drawIntro();
    else drawSpel();
  } catch (e) {
    (window.__errs = window.__errs || []).push(String(e && e.message));
  }
}

/* ---------- inmatning ---------- */
function pos(e) {
  const r = cv.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function near(p, b) { return b && Math.hypot(p.x - b.x, p.y - b.y) < b.r; }

function stenVid(p) {
  const k = [];
  G.stones.forEach((s, idx) => {
    if (s.iTorn) return;
    const rx = s.w * 0.60 + 24, ry = s.w * 0.45 + 24;
    const d = Math.hypot((p.x - s.x) / rx, (p.y - (s.y - s.t / 2)) / ry);
    if (d < 1) k.push({ s: s, idx: idx, d: d });
  });
  if (!k.length) return null;
  k.sort((a, b) => (a.s.w - b.s.w) || (a.d - b.d));   // minst sten ligger överst
  return k[0];
}

function ned(p) {
  unlockAudio();
  if (G.mode === 'intro') {
    if (near(p, G.startBtn)) { G.startBtn = null; startGame(); }
    return;
  }
  if (G.mode === 'fest' && near(p, G.igenBtn)) { G.igenBtn = null; startGame(); return; }
  if (near(p, { x: LAY.speaker.x, y: LAY.speaker.y, r: LAY.speaker.r * 1.25 })) {
    meddela(aktuellFras(), 3);
    say(aktuellFras(), true);
    return;
  }
  if (G.fas === 'kast' && G.hemT <= 0) { G.drag = { x: p.x, y: p.y }; return; }
  if (G.fas === 'bygg') {
    const t = stenVid(p);
    if (t) {
      G.grav = { index: t.idx, dx: p.x - t.s.x, dy: p.y - (t.s.y - t.s.t / 2) };
      G.drag = { x: p.x, y: p.y };
      lyft();
    }
  }
}
function ror(p) {
  if (!G.drag) return;
  G.drag.x = p.x; G.drag.y = p.y;
}
function upp(p) {
  if (G.grav != null) { slappSten(p); return; }
  if (G.fas === 'kast' && G.drag) siktSlapp(p);
}

cv.addEventListener('pointerdown', (e) => { e.preventDefault(); ned(pos(e)); }, { passive: false });
cv.addEventListener('pointermove', (e) => { e.preventDefault(); ror(pos(e)); }, { passive: false });
cv.addEventListener('pointerup', (e) => { e.preventDefault(); upp(pos(e)); }, { passive: false });
cv.addEventListener('pointercancel', () => {
  if (G.grav != null) {
    const s = G.stones[G.grav.index];
    if (s) { s.x = LAY.cx + s.ox * LAY.R; s.y = LAY.baseY + s.oy * LAY.R; }
    G.grav = null;
  }
  G.drag = null;
});
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 250));

/* ---------- loop ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
layout();
requestAnimationFrame(frame);

/* ---------- testkrok ---------- */
window.__ss = {
  state: () => ({
    mode: G.mode, fas: G.fas, round: G.round, stars: G.stars, placed: G.placed,
    kvar: kvarStenar().length, misses: G.misses, felt: G.felt, hint: G.hint, glod: G.glod,
    msg: G.msg, kast: G.kast, hemT: Math.round(G.hemT * 100) / 100,
    ball: { x: Math.round(G.ball.x), y: Math.round(G.ball.y), luft: !!G.ball.iLuft, fart: Math.round(Math.hypot(G.ball.vx, G.ball.vy)) },
    hand: { x: Math.round(LAY.hand.x), y: Math.round(LAY.hand.y) },
    stones: G.stones.map(s => ({ i: s.i, w: Math.round(s.w), x: Math.round(s.x), y: Math.round(s.y), iTorn: !!s.iTorn })),
    slots: LAY.slots.map(s => ({ i: s.i, x: Math.round(s.x), y: Math.round(s.y - s.t), w: Math.round(s.w), t: Math.round(s.t) })),
    box: towerBox(),
    errs: (window.__errs || []).slice(-3)
  }),
  layout: () => layout(),
  start: () => startGame(),
  fest: () => tillFest(),
  ned: (x, y) => { ned({ x: x, y: y }); return G.fas; },
  ror: (x, y) => { ror({ x: x, y: y }); return G.fas; },
  upp: (x, y) => { upp({ x: x, y: y }); return G.fas; },
  kasta: (len, grad) => {                  // kasta mot tornet med given längd (test)
    if (!isFinite(G.ball.x) || !isFinite(G.ball.y)) { G.ball.x = LAY.hand.x; G.ball.y = LAY.hand.y; }
    G.ball.vx = 0; G.ball.vy = 0; G.ball.iLuft = false; G.fas = 'kast'; G.hemT = 0;
    const box = towerBox();
    const mx = LAY.cx, my = (box.y0 + box.y1) / 2;
    const dx = mx - G.ball.x, dy = my - G.ball.y, d = Math.hypot(dx, dy);
    const a = (grad || 0) * Math.PI / 180;
    const ux = (dx / d) * Math.cos(a) - (dy / d) * Math.sin(a);
    const uy = (dx / d) * Math.sin(a) + (dy / d) * Math.cos(a);
    window.__ss.ned(G.ball.x + 2, G.ball.y + 2);
    window.__ss.ror(G.ball.x + ux * len, G.ball.y + uy * len);
    window.__ss.upp(G.ball.x + ux * len, G.ball.y + uy * len);
    return G.fas;
  },
  valjSten: (i) => {                        // lyft sten nummer i (test)
    const s = G.stones.find(x => x.i === i && !x.iTorn);
    if (!s) return false;
    window.__ss.ned(s.x, s.y - s.t / 2);
    const g = G.grav && G.stones[G.grav.index];
    if (!g || g.i !== i) {                    // välj rätt post även om annan låg överst
      G.grav = { index: G.stones.indexOf(s), dx: 0, dy: 0 };
      G.drag = { x: s.x, y: s.y - s.t / 2 };
    }
    return true;
  },
  slapp: (x, y) => { if (G.grav == null) return G.fas; upp({ x: x, y: y }); return G.fas; },
  byggKlar: () => {                          // bygg hela tornet (test)
    let varv = 0;
    while (G.fas === 'bygg' && G.placed < ANTAL && varv++ < 20) {
      const behov = G.placed, sl = G.slots[behov];
      if (!window.__ss.valjSten(behov)) break;
      window.__ss.slapp(sl.x, sl.y - sl.t);
    }
    return { fas: G.fas, placed: G.placed };
  },
  tick: (n) => { for (let i = 0; i < (n || 30); i++) update(0.033); return G.fas; },
  rects: () => ({
    W: W, H: H, land: LAY.land, R: Math.round(LAY.R),
    cx: Math.round(LAY.cx), cy: Math.round(LAY.cy), baseY: Math.round(LAY.baseY),
    speaker: { x: Math.round(LAY.speaker.x), y: Math.round(LAY.speaker.y), r: Math.round(LAY.speaker.r) },
    stars: { x: Math.round(LAY.stars.x), y: Math.round(LAY.stars.y), r: Math.round(LAY.stars.r) },
    kotten: { x: Math.round(LAY.kx), y: Math.round(LAY.ky), w: Math.round(LAY.kWidth) },
    btn: { x: Math.round(LAY.btn.x), y: Math.round(LAY.btn.y), r: Math.round(LAY.btn.r) },
    hemInne: LAY.hem.map((s, i) => ({
      x: Math.round(LAY.cx + s.ox * LAY.R),
      y: Math.round(LAY.baseY + s.oy * LAY.R),
      w: Math.round(LAY.baseW * Math.pow(0.86, i))
    }))
  })
};
