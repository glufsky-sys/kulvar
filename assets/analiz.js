/* Kulvar: hareket analizi (deadlift, önden görünüm).
   Görüntü cihazdan çıkmaz; iskelet MediaPipe Pose ile tarayıcıda bulunur. */
(() => {
'use strict';
const EN = document.documentElement.lang === 'en';
const T = EN ? {
  view: 'front view', rep: (i, n) => `rep ${i} of ${n}`, noRep: 'waiting for the first rep',
  of: (a, b) => `${a} of ${b} s`, last: a => `last ${a} s`,
  up: 'bar rising', down: 'bar lowering', still: 'bar still', none: 'no lifter in view',
  nums: i => i ? `Rep ${i} numbers` : 'Rep numbers',
  numL: ['Still on the floor', 'Pull time', 'Peak speed', 'Avg speed up', 'Lowering time', 'Lift height'],
  live: ['Bar tilt', 'Hips off the centre line', 'Shoulder tilt vs standing', 'Knees vs feet width', 'Bar above the floor'],
  checks: i => i ? `Rep ${i} checks` : 'Rep checks',
  checkL: ['Bar level in the pull', 'Shoulders level vs standing', 'Hips over the centre line', 'Knees not caving in'],
  noChecks: 'Checks appear when a rep is finished.',
  centre: 'centre of the feet', s: 's', repBtn: i => `Rep ${i}`,
  st: {
    demo: 'Sample lift drawn in the browser. Choose Camera or Upload video to analyse your own lift.',
    loading: 'Loading the pose model (about 10 MB, first time only)…',
    camera: 'Camera on. Face the camera, feet and head in the frame.',
    file: 'Analysing the video. It never leaves your device.',
    ended: 'Video finished. Tap a rep to see its numbers.',
    camErr: 'Could not open the camera: permission was refused or there is no camera.',
    modelErr: 'Could not load the pose model. Check your internet connection and try again.',
    noPerson: 'No lifter in view. Head and feet must both be in the frame.'
  },
  play: 'Play', pause: 'Pause',
  front: 'Front camera', back: 'Back camera', cam: i => `Camera ${i}`
} : {
  view: 'önden görünüm', rep: (i, n) => `tekrar ${i} / ${n}`, noRep: 'ilk tekrar bekleniyor',
  of: (a, b) => `${a} / ${b} sn`, last: a => `son ${a} sn`,
  up: 'bar kalkıyor', down: 'bar iniyor', still: 'bar sabit', none: 'sporcu görünmüyor',
  nums: i => i ? `Tekrar ${i} değerleri` : 'Tekrar değerleri',
  numL: ['Yerde bekleme', 'Çekiş süresi', 'En yüksek hız', 'Ort. kalkış hızı', 'İniş süresi', 'Kaldırma boyu'],
  live: ['Bar eğimi', 'Kalçanın merkezden kayması', 'Omuz eğimi (ayakta duruşa göre)', 'Diz ile ayak genişliği farkı', 'Barın yerden yüksekliği'],
  checks: i => i ? `Tekrar ${i} kontrolleri` : 'Tekrar kontrolleri',
  checkL: ['Çekişte bar dengesi', 'Omuzlar ayakta duruştaki gibi düz', 'Kalça merkez çizgisinde', 'Dizler içe kaçmıyor'],
  noChecks: 'Kontroller tekrar bitince çıkar.',
  centre: 'ayakların ortası', s: 'sn', repBtn: i => `Tekrar ${i}`,
  st: {
    demo: 'Tarayıcıda çizilen örnek kaldırış. Kendi kaldırışınız için Kamera ya da Video yükle seçin.',
    loading: 'Hareket modeli yükleniyor (yaklaşık 10 MB, yalnız ilk seferde)…',
    camera: 'Kamera açık. Kameraya dönük durun; baş ve ayaklar kadrajda olsun.',
    file: 'Video analiz ediliyor. Görüntü cihazınızdan çıkmaz.',
    ended: 'Video bitti. Ayrıntı için bir tekrara dokunun.',
    camErr: 'Kamera açılamadı: izin verilmedi ya da kamera yok.',
    modelErr: 'Hareket modeli yüklenemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.',
    noPerson: 'Sporcu görünmüyor. Baş ve ayaklar kadrajda olmalı.'
  },
  play: 'Oynat', pause: 'Durdur',
  front: 'Ön kamera', back: 'Arka kamera', cam: i => `Kamera ${i}`
};
const LOC = EN ? 'en-GB' : 'tr-TR';
const nf = {};
const fmt = (v, d = 1) => (nf[d] ||= new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d })).format(Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v);

const $ = s => document.querySelector(s);
const root = $('#ha');
if (!root) return;
const cv = $('#ha-stage'), cx = cv.getContext('2d');
const chart = $('#ha-chart'), gx = chart.getContext('2d');
const video = $('#ha-video');
const statusEl = $('#ha-status');
const C = { lime: '#c8f03c', cyan: '#3fd3f0', pink: '#ff4f8b', amber: '#ffb238', red: '#ff5a4f', ink: '#0a1c27' };

/* ---------- durum ---------- */
let S;
function reset() {
  S = { reps: [], cur: null, state: 'setup', hMin: Infinity, sm: null, hs: null, v: 0, lastT: null,
        ref: null, base: null, m: null, samples: [], sel: null, floorStart: null, seenAt: -1 };
  tileKey = checkKey = null;
}
let tileKey = null, checkKey = null;
reset();

let source = 'demo', heightCm = 175, mirror = false, stream = null, landmarker = null, loading = null;
let demoT0 = performance.now(), camT0 = 0, lastVT = -1;

function setStatus(k) { statusEl.textContent = T.st[k] || ''; statusEl.dataset.k = k; }

/* ---------- ölçüm ---------- */
function analyse(lm, t, W, H) {
  if (S.lastT != null && t <= S.lastT) return;
  const dt = S.lastT == null ? 0 : t - S.lastT;
  S.lastT = t; S.seenAt = t;
  const fx = p => (mirror ? 1 - p.x : p.x) * W;
  if (!S.sm || dt > 0.6) S.sm = lm.map(p => ({ x: fx(p), y: p.y * H }));
  else lm.forEach((p, i) => { const q = S.sm[i]; q.x += (fx(p) - q.x) * 0.6; q.y += (p.y * H - q.y) * 0.6; });
  const L = S.sm;
  const floorY = Math.max(L[29].y, L[30].y, L[31].y, L[32].y);
  // ölçek: ayakta duruşta burun–yer mesafesi boyun ~%91,5'i. Ayakta duruş, uyluğun dik
  // görünmesinden anlaşılır; o güne kadar omuz genişliği (~boyun %23'ü) kullanılır.
  const my = (i, j) => (L[i].y + L[j].y) / 2;
  const upright = my(25, 26) - my(23, 24) > 0.85 * (my(27, 28) - my(25, 26));
  const bodyPx = floorY - L[0].y;
  if (upright) S.ref = S.ref == null ? bodyPx : Math.max(bodyPx, S.ref + (bodyPx - S.ref) * 0.01);
  const k = S.ref ? heightCm * 0.915 / S.ref : heightCm * 0.23 / Math.max(1, Math.abs(L[11].x - L[12].x));

  const ang = (i, j) => { const [a, b] = L[i].x < L[j].x ? [L[i], L[j]] : [L[j], L[i]]; return Math.atan2(a.y - b.y, b.x - a.x) * 180 / Math.PI; };
  const tilt = ang(15, 16);
  const shRaw = ang(11, 12);
  const feetX = (L[27].x + L[28].x) / 2;
  const hip = ((L[23].x + L[24].x) / 2 - feetX) * k;
  const knee = (Math.abs(L[25].x - L[26].x) - Math.abs(L[27].x - L[28].x)) * k;
  const h = (floorY - (L[15].y + L[16].y) / 2) * k;

  const prev = S.hs;
  S.hs = prev == null || dt > 0.6 ? h : prev + (h - prev) * 0.45;
  if (prev != null && dt > 0 && dt <= 0.6) S.v += ((S.hs - prev) / 100 / dt - S.v) * 0.4; else S.v = 0;
  const hs = S.hs, v = S.v;
  if (hs < S.hMin) { if (S.state === 'floor' && S.hMin - hs > 3) S.floorStart = t; S.hMin = hs; }
  const sh = S.base == null ? shRaw : shRaw - S.base;
  S.m = { tilt, sh, hip, knee, h: hs, v, k, feetX, floorY };

  const low = S.hMin + 6;
  switch (S.state) {
    case 'setup':
      if (hs < low && Math.abs(v) < 0.05) { S.state = 'floor'; S.floorStart = t; }
      break;
    case 'floor':
      if (v > 0.08 && hs > S.hMin + 3) startRep(t);
      break;
    case 'pull':
      track();
      if (hs > S.hMin + 25 && v < 0.05) { S.state = 'lockout'; S.cur.lockAt = t; }
      else if (v < -0.1 && hs < S.hMin + 20) { S.cur = null; S.state = 'floor'; S.floorStart = t; }
      break;
    case 'lockout':
      track();
      if (v < -0.08) { S.state = 'lower'; S.cur.lowerAt = t; }
      break;
    case 'lower':
      if (hs < low) { endRep(t); S.state = 'floor'; S.floorStart = t; }
      else if (v > 0.1 && hs < S.hMin + 15) { endRep(t); S.floorStart = t; startRep(t); }
      break;
  }
  // omuz eğimi için referans: ayakta (kilit) duruş
  if (S.state === 'lockout' || (S.state === 'setup' && hs > S.hMin + 30)) S.base = S.base == null ? shRaw : S.base + (shRaw - S.base) * 0.1;

  S.samples.push({ t, h: hs, v });
  if (source === 'camera') while (S.samples.length && S.samples[0].t < t - 40) S.samples.shift();
}
function startRep(t) {
  S.cur = { n: S.reps.length + 1, floorStart: S.floorStart ?? t, start: t, lockAt: null, lowerAt: null, end: null,
            peakV: 0, h0: S.hs, h1: S.hs, tilt: 0, sh: 0, hip: 0, knee: 0 };
  S.state = 'pull';
}
function track() {
  const c = S.cur, m = S.m;
  c.peakV = Math.max(c.peakV, m.v); c.h1 = Math.max(c.h1, m.h);
  c.tilt = Math.max(c.tilt, Math.abs(m.tilt)); c.sh = Math.max(c.sh, Math.abs(m.sh));
  c.hip = Math.max(c.hip, Math.abs(m.hip)); c.knee = Math.min(c.knee, m.knee);
}
const lin = (x, good, bad) => x <= good ? 1 : x >= bad ? 0 : 1 - (x - good) / (bad - good);
function endRep(t) {
  const c = S.cur; if (!c) return;
  c.end = t;
  c.scores = [lin(c.tilt, 1.5, 6), lin(c.sh, 2, 7), lin(c.hip, 2, 7), lin(-c.knee, 3, 9)];
  c.score = Math.round(c.scores.reduce((a, b) => a + b, 0) / 4 * 100);
  S.reps.push(c); S.cur = null;
}
function repNums(c, now) {
  const pullEnd = c.lockAt ?? (c.end ? null : now);
  return {
    floor: c.start - c.floorStart,
    pull: c.lockAt ? c.lockAt - c.start : null,
    peak: c.peakV,
    avg: c.lockAt ? (c.h1 - c.h0) / 100 / (c.lockAt - c.start) : null,
    lower: c.lowerAt ? (c.end ?? now) - c.lowerAt : null,
    height: c.h1 - c.h0,
    _live: pullEnd
  };
}

/* ---------- örnek kaldırış ---------- */
const DEMO = { dur: 33, start: 1.2, cycle: 6.5, reps: 4, W: 960, H: 720, s: 2.85, floor: 690 };
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
function demoP(t) {
  const l = t - DEMO.start, r = Math.floor(l / DEMO.cycle);
  if (l < 0 || r >= DEMO.reps) return [0, -1];
  const u = l - r * DEMO.cycle;
  if (u < 1.5) return [0, r];
  if (u < 2.3) return [ease((u - 1.5) / 0.8), r];
  if (u < 3.4) return [1, r];
  if (u < 5.0) return [1 - ease((u - 3.4) / 1.6), r];
  return [0, r];
}
function demoPose(t) {
  const [p, r] = demoP(t);
  const kp = ease(Math.min(1, p * 1.6)), f = Math.sin(Math.PI * Math.min(1, p * 1.25));
  const L = (a, b, q) => a + (b - a) * q;
  const n = (i, a = 0.35) => Math.sin(t * 11.3 + i * 1.7) * a + Math.sin(t * 5.1 + i * 3.1) * a * 0.6;
  const tilt = r === 1 ? 4.5 * f : 0.3 * f;           // 2. tekrarda bar bir yana yatar
  const cave = r === 2 ? 7 * f : 0;                   // 3. tekrarda dizler içe kaçar
  const shift = r === 3 ? 4.5 * f : 0;                // 4. tekrarda kalça yana kayar
  const shT = r === 3 ? 3.2 * f : 0;
  const hy = L(62, 92, p), sy = L(86, 142, p), ny = L(100, 160, p), wy = L(22.5, 80, p), ey = L(54, 111, p);
  const pts = {};
  const set = (i, x, y) => { pts[i] = [x + n(i), y + n(i + 40)]; };
  const side = (iL, iR, dx, y, dyL = 0, cx0 = 0) => { set(iL, cx0 + dx, y + dyL); set(iR, cx0 - dx, y - dyL); };
  set(0, shift * 0.6, ny);
  side(2, 5, 3.2, ny + 3.5); side(1, 4, 2.2, ny + 3.6); side(3, 6, 4.4, ny + 3.4);
  side(7, 8, 7.5, ny + 1.5); side(9, 10, 2.5, ny - 4);
  const bw = 24, dTilt = Math.tan(tilt * Math.PI / 180) * bw;
  side(11, 12, 20, sy, Math.tan(shT * Math.PI / 180) * 20, shift * 0.5);
  side(13, 14, 24, ey, dTilt * 0.6, shift * 0.2);
  side(15, 16, bw, wy, dTilt);
  side(17, 18, bw + 1, wy - 3, dTilt); side(19, 20, bw + 0.5, wy - 4, dTilt); side(21, 22, bw - 1.5, wy - 2.5, dTilt);
  side(23, 24, 10, hy, 0, shift);
  side(25, 26, 16 + 2 * (1 - kp) - cave, L(47, 50, kp), 0, shift * 0.25);
  side(27, 28, 14, 8); side(29, 30, 14, 2); side(31, 32, 17.5, 1);
  return Array.from({ length: 33 }, (_, i) => ({
    x: (DEMO.W / 2 + pts[i][0] * DEMO.s) / DEMO.W, y: (DEMO.floor - pts[i][1] * DEMO.s) / DEMO.H, visibility: 1 }));
}
function drawDemo(lm) {
  const W = DEMO.W, H = DEMO.H, s = DEMO.s;
  const g = cx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#26343c'); g.addColorStop(0.62, '#3a4a52'); g.addColorStop(0.63, '#59636a'); g.addColorStop(1, '#2b3237');
  cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  // salon: duvar panoları ve kafes
  cx.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 30; x < W; x += 150) cx.fillRect(x, 70, 110, 200);
  cx.strokeStyle = 'rgba(15,22,27,.55)'; cx.lineWidth = 9;
  [[70, 120, 70, 600], [170, 120, 170, 600], [790, 120, 790, 600], [890, 120, 890, 600], [60, 140, 180, 140], [780, 140, 900, 140]]
    .forEach(([a, b, c, d]) => { cx.beginPath(); cx.moveTo(a, b); cx.lineTo(c, d); cx.stroke(); });
  cx.fillStyle = 'rgba(0,0,0,.28)'; cx.beginPath(); cx.ellipse(W / 2, DEMO.floor + 4, 150, 14, 0, 0, 7); cx.fill();
  const P = i => [lm[i].x * W, lm[i].y * H];
  const limb = (a, b, w, col) => { cx.strokeStyle = col; cx.lineWidth = w; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(...P(a)); cx.lineTo(...P(b)); cx.stroke(); };
  const body = '#15191c', body2 = '#22282c', skin = '#b88c72';
  // bacaklar ve ayakkabılar
  [[23, 25], [25, 27], [24, 26], [26, 28]].forEach(([a, b]) => limb(a, b, 15 * s * 0.42 * 2, body));
  [[29, 31], [30, 32]].forEach(([a, b]) => limb(a, b, 18, '#c0392b'));
  limb(27, 29, 16, '#c0392b'); limb(28, 30, 16, '#c0392b');
  // gövde
  cx.fillStyle = body2; cx.beginPath();
  const [s1, s2, h2, h1] = [P(11), P(12), P(24), P(23)];
  cx.moveTo(s1[0] + 8, s1[1] - 4); cx.lineTo(s2[0] - 8, s2[1] - 4); cx.lineTo(h2[0] - 14, h2[1] + 10); cx.lineTo(h1[0] + 14, h1[1] + 10); cx.closePath(); cx.fill();
  // kollar
  [[11, 13], [13, 15], [12, 14], [14, 16]].forEach(([a, b], i) => limb(a, b, i % 2 ? 22 : 28, i % 2 ? skin : body2));
  // baş
  const [nx, ny] = P(0); cx.fillStyle = skin; cx.beginPath(); cx.ellipse(nx, ny - 8, 30, 38, 0, 0, 7); cx.fill();
  cx.fillStyle = '#3b2a20'; cx.beginPath(); cx.ellipse(nx, ny - 30, 31, 20, 0, Math.PI, 0); cx.fill();
  // bar ve plakalar
  const [lx, ly] = P(15), [rx, ry] = P(16), mx = (lx + rx) / 2, my = (ly + ry) / 2;
  const a = Math.atan2(ly - ry, lx - rx);
  cx.save(); cx.translate(mx, my); cx.rotate(a);
  cx.fillStyle = '#9aa3a8'; cx.fillRect(-110 * s, -3, 220 * s, 6);
  for (const sg of [-1, 1]) {
    cx.fillStyle = '#111'; cx.fillRect(sg * 88 * s - (sg < 0 ? 9 * s : 0), -22.5 * s, 9 * s, 45 * s);
    cx.fillStyle = '#2a6ab0'; cx.fillRect(sg * 88 * s - (sg < 0 ? 9 * s : 0) + 2, -22.5 * s + 2, 3, 45 * s - 4);
    cx.fillStyle = '#c9ced1'; cx.fillRect(sg * 79 * s - (sg < 0 ? 3 * s : 0), -5, 3 * s, 10);
  }
  cx.restore();
  limb(15, 17, 14, skin); limb(16, 18, 14, skin);
}

/* ---------- üst katman ---------- */
const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawOverlay(W, H) {
  const L = S.sm, m = S.m; if (!L || !m) return;
  const u = W / 960;
  // ayakların ortası
  cx.save();
  cx.setLineDash([2 * u, 6 * u]); cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 2.2 * u; cx.lineCap = 'round';
  const top = Math.max(20 * u, L[0].y - 90 * u);
  cx.beginPath(); cx.moveTo(m.feetX, top); cx.lineTo(m.feetX, m.floorY); cx.stroke();
  cx.setLineDash([]);
  cx.font = `600 ${15 * u}px "Sofia Sans",system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.textBaseline = 'bottom';
  cx.shadowColor = 'rgba(0,0,0,.7)'; cx.shadowBlur = 4 * u;
  cx.fillText(T.centre, m.feetX + 6 * u, top + 16 * u);
  cx.restore();
  // bar çizgisi
  const [a, b] = L[15].x < L[16].x ? [L[15], L[16]] : [L[16], L[15]];
  const dx = b.x - a.x, dy = b.y - a.y, ext = Math.max(2.2, 260 * u / Math.max(dx, 1));
  cx.strokeStyle = C.lime; cx.lineWidth = 3 * u; cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(a.x - dx * ext, a.y - dy * ext); cx.lineTo(b.x + dx * ext, b.y + dy * ext); cx.stroke();
  // iskelet
  cx.lineWidth = 4 * u;
  cx.beginPath(); BONES.forEach(([i, j]) => { cx.moveTo(L[i].x, L[i].y); cx.lineTo(L[j].x, L[j].y); }); cx.stroke();
  [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach(i => {
    cx.beginPath(); cx.arc(L[i].x, L[i].y, 5.5 * u, 0, 7); cx.fillStyle = '#fff'; cx.fill(); cx.lineWidth = 2 * u; cx.strokeStyle = C.ink; cx.stroke();
  });
  // kalça ortası
  const hx = (L[23].x + L[24].x) / 2, hy = (L[23].y + L[24].y) / 2;
  cx.beginPath(); cx.arc(hx, hy, 12 * u, 0, 7); cx.strokeStyle = C.cyan; cx.lineWidth = 3 * u; cx.stroke();
  // numaralı işaretler
  const leftOf = (i, j) => L[i].x < L[j].x ? L[i] : L[j], rightOf = (i, j) => L[i].x < L[j].x ? L[j] : L[i];
  const shL = leftOf(11, 12), hipR = rightOf(23, 24), kneeR = rightOf(25, 26);
  badge(1, a.x - 28 * u, a.y, u);
  badge(2, hipR.x + 26 * u, hipR.y, u);
  badge(3, shL.x - 24 * u, shL.y, u);
  cx.strokeStyle = C.lime; cx.lineWidth = 3 * u; cx.beginPath(); cx.moveTo(kneeR.x, kneeR.y); cx.lineTo(kneeR.x + 58 * u, kneeR.y); cx.stroke();
  badge(4, kneeR.x + 70 * u, kneeR.y, u);
}
function badge(n, x, y, u) {
  cx.beginPath(); cx.arc(x, y, 13 * u, 0, 7); cx.fillStyle = C.lime; cx.fill();
  cx.lineWidth = 2 * u; cx.strokeStyle = C.ink; cx.stroke();
  cx.fillStyle = C.ink; cx.font = `800 ${17 * u}px "Sofia Sans",system-ui,sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText(n, x, y + 1 * u); cx.textAlign = 'start';
}

/* ---------- grafik ---------- */
function fitCanvas(c) {
  const r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return d;
}
function span() {
  if (source === 'demo') return [0, DEMO.dur];
  if (source === 'file') return [0, video.duration || Math.max(10, S.lastT || 0)];
  const t1 = Math.max(30, S.lastT || 0); return [t1 - 30, t1];
}
function drawChart() {
  const d = fitCanvas(chart), W = chart.width, H = chart.height;
  gx.clearRect(0, 0, W, H);
  const pl = 30 * d, pr = 4 * d, pt = 10 * d, hH = H * 0.66, vTop = hH + 8 * d, vH = H - vTop - 2 * d;
  const [t0, t1] = span();
  const X = t => pl + (t - t0) / (t1 - t0) * (W - pl - pr);
  const hMax = 100, base = isFinite(S.hMin) ? Math.min(0, S.hMin - 10) : 0;
  const Y = h => pt + (1 - (h - base) / (hMax - base)) * (hH - pt);
  const V = v => vTop + vH / 2 - Math.max(-1, Math.min(1, v / 1.4)) * vH / 2;
  gx.font = `600 ${11 * d}px "Sofia Sans",system-ui,sans-serif`; gx.fillStyle = 'rgba(255,255,255,.55)'; gx.textBaseline = 'middle';
  gx.fillText('90', 4 * d, Y(90)); gx.fillText('0', 4 * d, Y(0)); gx.fillText('m/s', 2 * d, vTop + vH / 2);
  gx.strokeStyle = 'rgba(255,255,255,.12)'; gx.lineWidth = 1 * d;
  gx.beginPath(); gx.moveTo(pl, Y(90)); gx.lineTo(W - pr, Y(90)); gx.moveTo(pl, Y(0)); gx.lineTo(W - pr, Y(0)); gx.moveTo(pl, vTop + vH / 2); gx.lineTo(W - pr, vTop + vH / 2); gx.stroke();
  // tekrar alanları
  const all = S.cur ? [...S.reps, S.cur] : S.reps;
  all.forEach((r, i) => {
    const a = X(Math.max(t0, r.start - 0.25)), b = X(r.end ?? S.lastT);
    if (b < pl) return;
    const on = S.sel === i || (S.sel == null && i === all.length - 1);
    gx.fillStyle = on ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.07)';
    gx.fillRect(a, pt - 4 * d, b - a, H - pt);
    gx.fillStyle = 'rgba(255,255,255,.85)'; gx.textBaseline = 'top';
    gx.fillText(r.n, a + 3 * d, pt - 2 * d);
  });
  const sm = S.samples.filter(p => p.t >= t0);
  if (sm.length > 1) {
    // hız
    for (const sgn of [1, -1]) {
      gx.fillStyle = sgn > 0 ? C.cyan : C.pink;
      gx.beginPath(); gx.moveTo(X(sm[0].t), V(0));
      sm.forEach(p => gx.lineTo(X(p.t), V(sgn > 0 ? Math.max(0, p.v) : Math.min(0, p.v))));
      gx.lineTo(X(sm[sm.length - 1].t), V(0)); gx.closePath(); gx.fill();
    }
    // yükseklik
    gx.strokeStyle = C.cyan; gx.lineWidth = 2 * d; gx.lineJoin = 'round';
    gx.beginPath(); sm.forEach((p, i) => i ? gx.lineTo(X(p.t), Y(p.h)) : gx.moveTo(X(p.t), Y(p.h))); gx.stroke();
    const last = sm[sm.length - 1];
    gx.strokeStyle = 'rgba(255,255,255,.4)'; gx.lineWidth = 1 * d;
    gx.beginPath(); gx.moveTo(X(last.t), pt); gx.lineTo(X(last.t), H); gx.stroke();
    gx.beginPath(); gx.arc(X(last.t), Y(last.h), 4.5 * d, 0, 7); gx.fillStyle = C.cyan; gx.fill(); gx.strokeStyle = '#fff'; gx.lineWidth = 1.5 * d; gx.stroke();
  }
  $('#ha-time').textContent = source === 'camera' ? T.last(30) : T.of(fmt(S.lastT || 0, 1), fmt(t1, 0));
}

/* ---------- panel ---------- */
const PH = { floor: 0, pull: 1, lockout: 2, lower: 3 };
const grade = (x, ok, warn) => x <= ok ? 'ok' : x <= warn ? 'warn' : 'bad';
const sgrade = s => s >= 0.85 ? 'ok' : s >= 0.5 ? 'warn' : 'bad';
function renderPanel() {
  const n = S.reps.length, now = S.lastT ?? 0;
  const lost = S.lastT == null || (source !== 'demo' && now - S.seenAt > 1);
  const score = n ? Math.round(S.reps.reduce((a, r) => a + r.score, 0) / n) : null;
  $('#ha-score').textContent = score ?? '–';
  $('#ha-score').dataset.g = score == null ? '' : sgrade(score / 100);
  const selIdx = S.sel != null ? S.sel : (S.cur ? n : n - 1);
  const shown = S.sel != null ? S.reps[S.sel] : (S.cur || S.reps[n - 1] || null);
  const total = n + (S.cur ? 1 : 0);
  $('#ha-sub').textContent = `${T.view}, ${total ? T.rep(selIdx + 1, total) : T.noRep}`;
  const ph = PH[S.state] ?? -1;
  document.querySelectorAll('#ha-phases li').forEach((li, i) => li.toggleAttribute('data-on', i === ph));

  // tekrar kutuları
  const key = S.reps.map(r => r.score).join(',') + '|' + (S.cur ? 'c' : '') + '|' + S.sel;
  if (key !== tileKey) {
    tileKey = key;
    const box = $('#ha-reps'); box.textContent = '';
    const cells = Math.max(4, total);
    for (let i = 0; i < cells; i++) {
      const r = S.reps[i], b = document.createElement('button');
      b.type = 'button'; b.className = 'ha-rep';
      const on = i === selIdx && total > 0;
      b.setAttribute('aria-pressed', on);
      b.innerHTML = `<span class="i">${i + 1}</span><b>${r ? r.score : '–'}</b><span class="bars">${
        [0, 1, 2, 3].map(j => `<i data-g="${r ? sgrade(r.scores[j]) : ''}"></i>`).join('')}</span>`;
      b.setAttribute('aria-label', T.repBtn(i + 1) + (r ? `: ${r.score}/100` : ''));
      if (r) b.onclick = () => { S.sel = S.sel === i ? null : i; tileKey = ''; renderPanel(); };
      else b.disabled = true;
      box.append(b);
    }
  }

  // anlık hız
  const m = S.m, v = lost || !m ? 0 : m.v;
  $('#ha-v').textContent = fmt(Math.abs(v), 2);
  const dir = lost ? 'none' : v > 0.06 ? 'up' : v < -0.06 ? 'down' : 'still';
  $('#ha-dir').textContent = T[dir]; $('#ha-speed').dataset.dir = dir;

  // tekrar değerleri
  $('#ha-nums-h').textContent = T.nums(shown ? shown.n : 0);
  const R = shown ? repNums(shown, now) : {};
  const sec = x => x == null ? '–' : fmt(x, 1) + ' ' + T.s, mps = x => x == null ? '–' : fmt(x, 2) + ' m/s';
  const vals = [sec(R.floor), sec(R.pull), shown ? mps(R.peak) : '–', mps(R.avg), sec(R.lower), shown ? fmt(R.height, 0) + ' cm' : '–'];
  document.querySelectorAll('#ha-nums dd').forEach((dd, i) => { dd.textContent = vals[i]; });

  // canlı
  const live = m && !lost ? [
    [fmt(m.tilt, 1) + '°', grade(Math.abs(m.tilt), 2, 5)],
    [fmt(m.hip, 1) + ' cm', grade(Math.abs(m.hip), 2.5, 5)],
    [fmt(m.sh, 1) + '°', grade(Math.abs(m.sh), 2, 5)],
    [fmt(m.knee, 0) + ' cm', grade(-m.knee, 3, 7)],
    [fmt(m.h, 0) + ' cm', 'h']
  ] : Array(5).fill(['–', '']);
  document.querySelectorAll('#ha-live li').forEach((li, i) => { const o = li.querySelector('output'); o.textContent = live[i][0]; o.dataset.g = live[i][1]; });
  $('#ha-now').textContent = lost ? T.none : (EN ? 'now' : 'şimdi');

  // kontroller
  const done = shown && shown.scores ? shown : (S.sel == null ? S.reps[n - 1] : null);
  const ck = done ? done.n + ':' + done.score : '';
  $('#ha-checks-h').textContent = T.checks(done ? done.n : 0);
  if (ck !== checkKey) {
    checkKey = ck;
    const ul = $('#ha-checks'); ul.textContent = '';
    if (!done) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = T.noChecks; ul.append(li); }
    else [[done.tilt, '°', 1], [done.sh, '°', 1], [done.hip, ' cm', 1], [done.knee, ' cm', 0]].forEach(([x, unit, dg], j) => {
      const li = document.createElement('li');
      li.innerHTML = `<i data-g="${sgrade(done.scores[j])}"></i><span></span><output></output>`;
      li.querySelector('span').textContent = T.checkL[j];
      li.querySelector('output').textContent = fmt(x, dg) + unit;
      ul.append(li);
    });
  }
}

/* ---------- döngü ---------- */
let lastPanel = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (source === 'demo') {
    if (cv.width !== DEMO.W) { cv.width = DEMO.W; cv.height = DEMO.H; }
    const t = ((now - demoT0) / 1000) % DEMO.dur;
    if (S.lastT != null && t < S.lastT) reset();
    const lm = demoPose(t);
    drawDemo(lm);
    analyse(lm, t, DEMO.W, DEMO.H);
    drawOverlay(DEMO.W, DEMO.H);
  } else if (video.readyState >= 2 && video.videoWidth) {
    const W = video.videoWidth, H = video.videoHeight;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    cx.save(); if (mirror) { cx.translate(W, 0); cx.scale(-1, 1); } cx.drawImage(video, 0, 0, W, H); cx.restore();
    const vt = video.currentTime;
    if (landmarker && vt !== lastVT) {
      if (source === 'file' && vt < lastVT) reset();
      lastVT = vt;
      let res = null;
      try { res = landmarker.detectForVideo(video, now); } catch (e) { /* kare atlanır */ }
      const t = source === 'file' ? vt : (now - camT0) / 1000;
      if (res && res.landmarks && res.landmarks[0]) analyse(res.landmarks[0], t, W, H);
      const lost = S.lastT == null || t - S.seenAt > 1;
      if (lost && statusEl.dataset.k !== 'loading') setStatus('noPerson');
      else if (!lost && statusEl.dataset.k === 'noPerson') setStatus(source === 'file' ? (video.ended ? 'ended' : 'file') : 'camera');
    }
    if (S.lastT != null && (source === 'file' ? Math.abs(vt - S.lastT) < 0.5 : true)) drawOverlay(W, H);
    if (source === 'file') $('#ha-prog').value = video.duration ? vt / video.duration : 0;
  }
  drawChart();
  if (now - lastPanel > 120) { lastPanel = now; renderPanel(); }
}

/* ---------- kaynaklar ---------- */
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
async function getLandmarker() {
  if (landmarker) return landmarker;
  if (!loading) loading = (async () => {
    const vis = await import(MP + '/vision_bundle.mjs');
    const fs = await vis.FilesetResolver.forVisionTasks(MP + '/wasm');
    const opt = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numPoses: 1,
                        minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { return await vis.PoseLandmarker.createFromOptions(fs, opt('GPU')); }
    catch (e) { return await vis.PoseLandmarker.createFromOptions(fs, opt('CPU')); }
  })();
  try { landmarker = await loading; } catch (e) { loading = null; throw e; }
  return landmarker;
}
function stopStream() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } video.srcObject = null; }
function pick(btn) { document.querySelectorAll('.ha-src [data-src]').forEach(b => b.setAttribute('aria-pressed', b === btn)); }
function setVctl(on) { $('#ha-vctl').hidden = !on; }

/* kamera seçimi: "user" / "environment" ya da belirli bir cihaz kimliği */
const camSel = $('#ha-camsel');
let camChoice = camSel.value;
async function listCameras() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId);
  camSel.querySelectorAll('option[data-dev]').forEach(o => o.remove());
  if (devs.length > 1) devs.forEach((d, i) => {
    const o = document.createElement('option'); o.value = 'dev:' + d.deviceId; o.dataset.dev = '';
    o.textContent = d.label || T.cam(i + 1); camSel.append(o);
  });
  camSel.value = camChoice;
  if (camSel.value !== camChoice) camSel.value = camChoice = 'user';
}
async function useCamera(btn) {
  pick(btn); stopStream(); video.pause(); video.removeAttribute('src');
  source = 'camera'; mirror = false; reset(); lastVT = -1; setVctl(false);
  setStatus('loading');
  try { await getLandmarker(); } catch (e) { setStatus('modelErr'); return; }
  const want = camChoice;
  const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
  // önce kesin istenir; telefon desteklemezse "tercih" olarak yeniden denenir
  const tries = want.startsWith('dev:')
    ? [{ deviceId: { exact: want.slice(4) }, ...size }, { deviceId: { exact: want.slice(4) } }]
    : [{ facingMode: { exact: want }, ...size }, { facingMode: { exact: want } }, { facingMode: want, ...size }];
  let st = null;
  for (const vc of tries) {
    try { st = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false }); break; } catch (e) { /* sonrakini dene */ }
  }
  if (!st) { setStatus('camErr'); return; }
  if (source !== 'camera' || want !== camChoice) { st.getTracks().forEach(t => t.stop()); return; }
  stopStream(); stream = st;
  const facing = (st.getVideoTracks()[0].getSettings() || {}).facingMode;
  mirror = facing ? facing === 'user' : want === 'user';
  video.srcObject = stream; video.muted = true; await video.play().catch(() => {});
  camT0 = performance.now(); reset(); setStatus('camera');
  listCameras().catch(() => {});
}
camSel.addEventListener('change', () => {
  camChoice = camSel.value;
  if (source === 'camera') useCamera($('#ha-cam'));
});
async function useFile(file, btn) {
  if (!file) return;
  pick(btn); stopStream();
  source = 'file'; mirror = false; reset(); lastVT = -1;
  if (video.dataset.url) URL.revokeObjectURL(video.dataset.url);
  video.dataset.url = URL.createObjectURL(file);
  video.src = video.dataset.url; video.muted = true; video.loop = false;
  setVctl(true); setStatus('loading');
  try { await getLandmarker(); } catch (e) { setStatus('modelErr'); return; }
  if (source !== 'file') return;
  video.playbackRate = $('#ha-slow').getAttribute('aria-pressed') === 'true' ? 0.5 : 1;
  video.currentTime = 0; reset();
  await video.play().catch(() => {});
  setStatus('file'); syncPlay();
}
function useDemo(btn) {
  pick(btn); stopStream(); video.pause(); video.removeAttribute('src'); video.load();
  source = 'demo'; mirror = false; demoT0 = performance.now(); reset(); setVctl(false); setStatus('demo');
}
function syncPlay() { $('#ha-play').textContent = video.paused ? T.play : T.pause; }

$('#ha-demo').addEventListener('click', e => useDemo(e.currentTarget));
$('#ha-cam').addEventListener('click', e => useCamera(e.currentTarget));
$('#ha-file').addEventListener('change', e => { useFile(e.target.files[0], $('#ha-file-btn')); e.target.value = ''; });
$('#ha-file-btn').addEventListener('click', () => $('#ha-file').click());
$('#ha-play').addEventListener('click', () => { if (video.paused) { if (video.ended) { video.currentTime = 0; reset(); } video.play(); } else video.pause(); });
$('#ha-again').addEventListener('click', () => { video.currentTime = 0; reset(); lastVT = -1; video.play(); setStatus('file'); });
$('#ha-slow').addEventListener('click', e => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on); video.playbackRate = on ? 0.5 : 1;
});
video.addEventListener('play', syncPlay); video.addEventListener('pause', syncPlay);
video.addEventListener('ended', () => { syncPlay(); if (S.state === 'lower') { endRep(S.lastT); S.state = 'floor'; } setStatus('ended'); });
$('#ha-next').addEventListener('click', () => {
  if (!S.reps.length) return;
  S.sel = S.sel == null ? 0 : (S.sel + 1) % S.reps.length; tileKey = ''; renderPanel();
});
const hIn = $('#ha-height');
hIn.addEventListener('input', () => { const v = +hIn.value; if (v >= 120 && v <= 230) heightCm = v; });

setStatus('demo');
requestAnimationFrame(frame);
})();
