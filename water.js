// Simulasi air di canvas.
// Permukaan = deretan pegas yang saling menarik (gelombang merambat & memantul),
// ditambah tiga gelombang sinus pelan dengan kecepatan berbeda supaya tidak pernah terlihat berulang.
// Saat level berubah, permukaan diberi dorongan miring → air "nyiprat" lalu tenang sendiri.

const PALETTE = {
  ok: ['#00c6ff', '#0072ff'],
  warn: ['#F2994A', '#F2C94C'],
  bad: ['#EB3349', '#F45C43'],
  target: ['#11998e', '#38ef7d'],
};
const N = 32;            // jumlah titik pegas di permukaan
const TENSION = 0.022;
const DAMP = 0.028;
const SPREAD = 0.22;

// ---- hemat baterai ----
// Air cukup halus di 30fps. Kalau tidak disentuh beberapa detik, turun ke 15fps (gelombang pelan, mata tidak bisa bedain).
// Waktu scroll, air dibekukan sebentar: scroll jadi mulus dan blur navbar tidak perlu dihitung ulang tiap frame.
// Kalau HP kelihatan keberatan (frame telat terus), fps diturunkan lagi otomatis.
const FPS_ACTIVE = 30;
const FPS_IDLE = 15;
const IDLE_AFTER = 5000;   // ms tanpa sentuhan / perubahan level
const MAX_DPR = 1.5;       // air itu gradasi lembut; resolusi 2-3x cuma buang GPU
const SUBSTEP = 1.25;      // langkah fisika maksimum (satuan frame 60fps) supaya pegas tetap stabil di fps rendah

const tanks = new Map(); // key → state, bertahan antar-render supaya air tidak mulai dari nol lagi
let raf = 0, last = 0, alpha = 0.5, dark = false, frame = 0, still = false;
let lastPoke = 0, scrolling = false, scrollTimer = 0, slow = 0, throttle = 1;
// hanya kotak yang kelihatan di layar yang dihitung & digambar
const seen = new WeakSet();
const io = new IntersectionObserver((es) => {
  es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
  kick();
}, { rootMargin: '80px' });

let sheetEl = null;
function sheetOpen() { sheetEl ||= document.getElementById('sheet'); return !!sheetEl && !sheetEl.classList.contains('hidden'); }

function kick() { if (!raf && tanks.size) { last = performance.now() - 1000; raf = requestAnimationFrame(tick); } }
function poke() { lastPoke = performance.now(); kick(); }

addEventListener('scroll', () => {
  scrolling = true;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => { scrolling = false; }, 140);
}, { passive: true });

function makeState(level) {
  return {
    h: new Float32Array(N), v: new Float32Array(N), tmpL: new Float32Array(N), tmpR: new Float32Array(N),
    pos: level, vel: 0, target: level, seed: Math.random() * 1000, nextDrip: 0, canvas: null, ctx: null, kind: 'ok',
    w: 0, hgt: 0, grad: null, gradKind: '',
  };
}

export function mountWater(root, { motionOff }) {
  still = motionOff;
  const cvs = root.querySelectorAll('canvas.water-cv');
  cvs.forEach((cv) => {
    const key = cv.dataset.wkey;
    const lvl = Number(cv.dataset.lvl);
    let s = tanks.get(key);
    if (!s) { s = makeState(0); tanks.set(key, s); }
    const changed = Math.abs(s.target - lvl) > 0.1;
    s.target = lvl;
    s.kind = cv.dataset.kind;
    if (s.canvas && s.canvas !== cv) io.unobserve(s.canvas);
    s.canvas = cv;
    io.observe(cv);
    s.ctx = cv.getContext('2d');
    s.w = 0; // paksa ukur ulang
    s.drawnStill = false;
    if (changed && !still) s.vel += (lvl > s.pos ? 1 : -1) * 0.4; // sentakan awal
    if (still) s.pos = lvl;
    // sentuh kartu → air beriak di titik sentuhan
    cv.parentElement.addEventListener('pointerdown', (e) => {
      const r = cv.getBoundingClientRect();
      const i = Math.round(((e.clientX - r.left) / r.width) * (N - 1));
      for (let j = -2; j <= 2; j++) if (s.v[i + j] !== undefined) s.v[i + j] += (3 - Math.abs(j)) * -1.6;
      poke();
    }, { passive: true });
  });
  readTheme();
  poke();
}

function readTheme() {
  const cs = getComputedStyle(document.documentElement);
  alpha = parseFloat(cs.getPropertyValue('--water-alpha')) || 0.5;
  dark = document.documentElement.dataset.theme === 'dark';
}

function tick(now) {
  raf = requestAnimationFrame(tick);
  const idle = now - lastPoke > IDLE_AFTER;
  const interval = (1000 / (idle ? FPS_IDLE : FPS_ACTIVE)) * throttle;
  // form terbuka = air ketutup kaca blur; tidak usah digerakkan (blur di atas animasi itu yang paling bikin panas)
  if (scrolling || sheetOpen() || now - last < interval - 3) return;
  const dt = Math.min(6, (now - last) / 16.667); // 1 = satu frame 60fps
  last = now;
  frame++;
  if (frame % 30 === 0) readTheme();
  const t0 = performance.now();
  let alive = 0;
  for (const s of tanks.values()) {
    if (!s.canvas || !s.canvas.isConnected) { if (s.canvas) s.canvas = null; continue; }
    alive++;
    if (!seen.has(s.canvas)) continue;
    if (still) { if (s.drawnStill) continue; s.drawnStill = true; draw(s, now); continue; }
    // pecah jadi langkah kecil: fisika tetap sama walau fps diturunkan
    const n = Math.ceil(dt / SUBSTEP);
    for (let k = 0; k < n; k++) step(s, dt / n, now);
    draw(s, now);
  }
  // HP keberatan? kalau frame terus-terusan mahal, kurangi fps lagi (dan naikkan kembali kalau sudah ringan)
  const cost = performance.now() - t0;
  if (cost > 8) { if (++slow > 20) { throttle = Math.min(2, throttle + 0.5); slow = 0; } }
  else if (cost < 3 && throttle > 1) { if (--slow < -60) { throttle -= 0.5; slow = 0; } }
  // berhenti total kalau tidak ada air, atau mode gerak dimatikan (cukup digambar sekali)
  if (alive === 0 || still) { cancelAnimationFrame(raf); raf = 0; }
}

function step(s, dt, now) {
  // level air: pegas lunak yang sedikit melewati target lalu balik
  const acc = (s.target - s.pos) * 0.0065 - s.vel * 0.085;
  s.vel += acc * dt;
  s.pos += s.vel * dt;
  // gerak level menggoyang permukaan secara miring (sloshing)
  const push = s.vel * 0.55;
  for (let i = 0; i < N; i++) s.v[i] += push * Math.cos((i / (N - 1)) * Math.PI) * dt;

  // tetes acak kecil supaya permukaan selalu hidup
  if (now > s.nextDrip) {
    const i = (Math.random() * N) | 0;
    s.v[i] += (Math.random() - 0.5) * 2.2;
    s.nextDrip = now + 500 + Math.random() * 1400;
  }
  // pegas tiap titik
  for (let i = 0; i < N; i++) {
    const a = -TENSION * s.h[i] - DAMP * s.v[i];
    s.v[i] += a * dt;
    s.h[i] += s.v[i] * dt;
  }
  // rambatan ke tetangga
  for (let p = 0; p < 2; p++) {
    for (let i = 0; i < N; i++) {
      if (i > 0) { s.tmpL[i] = SPREAD * (s.h[i] - s.h[i - 1]); s.v[i - 1] += s.tmpL[i] * dt; }
      if (i < N - 1) { s.tmpR[i] = SPREAD * (s.h[i] - s.h[i + 1]); s.v[i + 1] += s.tmpR[i] * dt; }
    }
    for (let i = 0; i < N; i++) {
      if (i > 0) s.h[i - 1] += s.tmpL[i] * dt;
      if (i < N - 1) s.h[i + 1] += s.tmpR[i] * dt;
    }
  }
}

function surface(s, i, t, layer) {
  const x = i / (N - 1);
  const k = s.seed + layer * 37;
  return s.h[i] * (layer ? 0.7 : 1)
    + Math.sin(x * 6.1 + t * 1.15 + k) * 3.0
    + Math.sin(x * 11.3 - t * 1.9 + k * 1.7) * 1.5
    + Math.sin(x * 2.7 + t * 0.55 + k * 0.3) * 2.2;
}

function draw(s, now) {
  const cv = s.canvas, ctx = s.ctx;
  if (!s.w) {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
    s.grad = null;
    s.w = r.width; s.hgt = r.height;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const W = s.w, H = s.hgt;
  ctx.clearRect(0, 0, W, H);
  const lvl = Math.max(0, s.pos);
  if (lvl < 0.3 && s.target === 0) return;
  const baseY = H - (H * Math.min(lvl, 104)) / 100;
  const t = still ? 0 : now / 1000;
  const [c1, c2] = PALETTE[s.kind] || PALETTE.ok;

  for (const layer of [1, 0]) {
    const off = layer ? -4 : 0;
    // hitung tinggi permukaan sekali, dipakai untuk isi & garis kilap
    const ys = s.ys || (s.ys = new Float32Array(N));
    for (let i = 0; i < N; i++) ys[i] = baseY + off + surface(s, i, t, layer);
    ctx.beginPath();
    ctx.moveTo(-2, ys[0]);
    const py = curve(ctx, ys, W);
    ctx.lineTo(W + 2, py);
    ctx.lineTo(W + 2, H + 2);
    ctx.lineTo(-2, H + 2);
    ctx.closePath();
    if (!s.grad || s.gradKind !== s.kind) {
      s.grad = ctx.createLinearGradient(0, 0, W, H);
      s.grad.addColorStop(0, c1); s.grad.addColorStop(1, c2); s.gradKind = s.kind;
    }
    ctx.fillStyle = s.grad;
    ctx.globalAlpha = alpha * (layer ? 0.45 : 1);
    ctx.fill();

    if (!layer) { // garis kilap di permukaan
      ctx.beginPath();
      ctx.moveTo(0, ys[0]);
      curve(ctx, ys, W);
      ctx.globalAlpha = dark ? 0.35 : 0.6;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function curve(ctx, ys, W) {
  let px = 0, py = ys[0];
  for (let i = 1; i < N; i++) {
    const x = (i / (N - 1)) * W, y = ys[i];
    ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
    px = x; py = y;
  }
  return py;
}

addEventListener('resize', () => { for (const s of tanks.values()) { s.w = 0; s.drawnStill = false; } kick(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') poke();
});
