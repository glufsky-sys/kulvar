/* Kulvar: hareket analizi (deadlift, squat, bench press).
   Görüntü cihazdan çıkmaz; iskelet MediaPipe Pose ile tarayıcıda bulunur. */
(() => {
'use strict';
const EN = document.documentElement.lang === 'en';
const L2 = (tr, en) => EN ? en : tr;
const T = {
  rep: (i, n) => L2(`tekrar ${i} / ${n}`, `rep ${i} of ${n}`), noRep: L2('ilk tekrar bekleniyor', 'waiting for the first rep'),
  of: (a, b) => L2(`${a} / ${b} sn`, `${a} of ${b} s`), last: a => L2(`son ${a} sn`, `last ${a} s`),
  up: L2('bar kalkıyor', 'bar rising'), down: L2('bar iniyor', 'bar lowering'), still: L2('bar sabit', 'bar still'), none: L2('sporcu görünmüyor', 'no lifter in view'),
  nums: i => i ? L2(`Tekrar ${i} değerleri`, `Rep ${i} numbers`) : L2('Tekrar değerleri', 'Rep numbers'),
  checks: i => i ? L2(`Tekrar ${i} kontrolleri`, `Rep ${i} checks`) : L2('Tekrar kontrolleri', 'Rep checks'),
  noChecks: L2('Kontroller tekrar bitince çıkar.', 'Checks appear when a rep is finished.'),
  s: L2('sn', 's'), now: L2('şimdi', 'now'), repBtn: i => L2(`Tekrar ${i}`, `Rep ${i}`),
  st: {
    demo: L2('Tarayıcıda çizilen örnek kaldırış. Kendi kaldırışınız için Kamera ya da Video yükle seçin.', 'Sample lift drawn in the browser. Choose Camera or Upload video to analyse your own lift.'),
    loading: L2('Hareket modeli yükleniyor (yaklaşık 10 MB, yalnız ilk seferde)…', 'Loading the pose model (about 10 MB, first time only)…'),
    camera: L2('Kamera açık. Baş, ayaklar ve barın iki ucu kadrajda olsun.', 'Camera on. Keep head, feet and both ends of the bar in the frame.'),
    file: L2('Video analiz ediliyor. Görüntü cihazınızdan çıkmaz.', 'Analysing the video. It never leaves your device.'),
    ended: L2('Video bitti. Ayrıntı için bir tekrara dokunun.', 'Video finished. Tap a rep to see its numbers.'),
    camErr: L2('Kamera açılamadı: izin verilmedi ya da kamera yok.', 'Could not open the camera: permission was refused or there is no camera.'),
    modelErr: L2('Hareket modeli yüklenemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.', 'Could not load the pose model. Check your internet connection and try again.'),
    noPerson: L2('Sporcu görünmüyor. Bütün beden kadrajda olmalı.', 'No lifter in view. The whole body must be in the frame.')
  },
  play: L2('Oynat', 'Play'), pause: L2('Durdur', 'Pause'), cam: i => L2(`Kamera ${i}`, `Camera ${i}`)
};
const LOC = EN ? 'en-GB' : 'tr-TR';
const nf = {};
const fmt = (v, d = 1) => (nf[d] ||= new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d })).format(Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v);
const fmtS = (v, d) => (v > Math.pow(10, -d) / 2 ? '+' : '') + fmt(v, d);
const lin = (x, good, bad) => x <= good ? 1 : x >= bad ? 0 : 1 - (x - good) / (bad - good);
const band = (x, ok, warn) => x <= ok ? 'ok' : x <= warn ? 'warn' : 'bad';

/* ---------- hareketler ---------- */
// mode "up": yerden başlar (deadlift). mode "down": üstten başlar (squat, bench).
const EX = {
  deadlift: {
    name: 'DEADLIFT', view: L2('önden görünüm', 'front view'), mode: 'up', scale: 'upright', ref: 'floor', centre: 'feet',
    phases: L2(['Yerde', 'Çekiş', 'Kilit', 'İniş'], ['Floor', 'Pull', 'Lockout', 'Lower']),
    chart: L2('Barın yerden yüksekliği', 'Bar height above the floor'),
    live: [
      { l: L2('Bar eğimi', 'Bar tilt'), v: m => m.tilt, f: x => fmt(x, 1) + '°', g: x => band(Math.abs(x), 2, 5) },
      { l: L2('Kalçanın merkezden kayması', 'Hips off the centre line'), v: m => m.hip, f: x => fmt(x, 1) + ' cm', g: x => band(Math.abs(x), 2.5, 5) },
      { l: L2('Omuz eğimi (ayakta duruşa göre)', 'Shoulder tilt vs standing'), v: m => m.sh, f: x => fmt(x, 1) + '°', g: x => band(Math.abs(x), 2, 5) },
      { l: L2('Diz ile ayak genişliği farkı', 'Knees vs feet width'), v: m => m.knee, f: x => fmt(x, 0) + ' cm', g: x => band(-x, 3, 7) },
      { l: L2('Barın yerden yüksekliği', 'Bar above the floor'), v: m => m.h, f: x => fmt(x, 0) + ' cm', g: () => 'h' }
    ],
    checks: [
      { l: L2('Çekişte bar dengesi', 'Bar level in the pull'), v: m => m.tilt, agg: 'abs', f: x => fmt(x, 1) + '°', s: x => lin(x, 1.5, 6) },
      { l: L2('Omuzlar ayakta duruştaki gibi düz', 'Shoulders level vs standing'), v: m => m.sh, agg: 'abs', f: x => fmt(x, 1) + '°', s: x => lin(x, 2, 7) },
      { l: L2('Kalça merkez çizgisinde', 'Hips over the centre line'), v: m => m.hip, agg: 'abs', f: x => fmt(x, 1) + ' cm', s: x => lin(x, 2, 7) },
      { l: L2('Dizler içe kaçmıyor', 'Knees not caving in'), v: m => m.knee, agg: 'min', f: x => fmt(x, 0) + ' cm', s: x => lin(-x, 3, 9) }
    ],
    nums: [
      [L2('Yerde bekleme', 'Still on the floor'), 'floor', 's'], [L2('Çekiş süresi', 'Pull time'), 'pull', 's'],
      [L2('En yüksek hız', 'Peak speed'), 'peak', 'v'], [L2('Ort. kalkış hızı', 'Avg speed up'), 'avg', 'v'],
      [L2('İniş süresi', 'Lowering time'), 'lower', 's'], [L2('Kaldırma boyu', 'Lift height'), 'travel', 'cm']
    ],
    badges: (L, a) => [[1, a, 0, -28], [2, R(L, 23, 24), 0, 26], [3, Lf(L, 11, 12), 0, -24], [4, R(L, 25, 26), 0, 70]]
  },
  squat: {
    name: 'SQUAT', view: L2('önden görünüm', 'front view'), mode: 'down', scale: 'upright', ref: 'floor', centre: 'feet', travel: 22,
    phases: L2(['Ayakta', 'İniş', 'Dip', 'Kalkış'], ['Standing', 'Down', 'Bottom', 'Up']),
    chart: L2('Barın yerden yüksekliği', 'Bar height above the floor'),
    live: [
      { l: L2('Bar eğimi', 'Bar tilt'), v: m => m.tilt, f: x => fmt(x, 1) + '°', g: x => band(Math.abs(x), 2, 5) },
      { l: L2('Kalçanın merkezden kayması', 'Hips off the centre line'), v: m => m.hip, f: x => fmt(x, 1) + ' cm', g: x => band(Math.abs(x), 2.5, 5) },
      { l: L2('Diz ile ayak genişliği farkı', 'Knees vs feet width'), v: m => m.knee, f: x => fmt(x, 0) + ' cm', g: x => band(-x, 3, 7) },
      { l: L2('Kalçanın dizden yüksekliği', 'Hips above the knees'), v: m => m.depth, f: x => fmtS(x, 0) + ' cm', g: () => '' },
      { l: L2('Barın yerden yüksekliği', 'Bar above the floor'), v: m => m.h, f: x => fmt(x, 0) + ' cm', g: () => 'h' }
    ],
    checks: [
      { l: L2('Bar dengesi', 'Bar level'), v: m => m.tilt, agg: 'abs', f: x => fmt(x, 1) + '°', s: x => lin(x, 1.5, 6) },
      { l: L2('Kalça merkez çizgisinde', 'Hips over the centre line'), v: m => m.hip, agg: 'abs', f: x => fmt(x, 1) + ' cm', s: x => lin(x, 2, 7) },
      { l: L2('Dizler içe kaçmıyor (alt yarıda)', 'Knees not caving in (lower half)'), v: m => m.knee, agg: 'min', when: m => m.depth < 20, f: x => fmt(x, 0) + ' cm', s: x => lin(-x, 3, 9) },
      { l: L2('Paralele iniş (kalça diz hizasında)', 'Depth (hips down to the knees)'), v: m => m.depth, agg: 'min', f: x => fmtS(x, 0) + ' cm', s: x => lin(x, 0, 12) }
    ],
    nums: [
      [L2('İniş süresi', 'Lowering time'), 'down', 's'], [L2('Dipte kalış', 'Time at the bottom'), 'bottom', 's'],
      [L2('Kalkış süresi', 'Time up'), 'up', 's'], [L2('En yüksek kalkış hızı', 'Peak speed up'), 'peak', 'v'],
      [L2('Ort. kalkış hızı', 'Avg speed up'), 'avg', 'v'], [L2('Derinlik (kalça – diz)', 'Depth (hips – knees)'), 'depth', 'cm+']
    ],
    badges: (L, a) => [[1, a, 0, -28], [2, R(L, 23, 24), 0, 26], [3, R(L, 25, 26), 0, 70], [4, Lf(L, 25, 26), 0, -70]]
  },
  bench: {
    name: 'BENCH PRESS', view: L2('ayak ucundan görünüm', 'view from the feet'), mode: 'down', scale: 'shoulders', ref: 'torso', centre: 'torso', travel: 15,
    phases: L2(['Kilit', 'İniş', 'Göğüste', 'İtiş'], ['Lockout', 'Down', 'On chest', 'Press']),
    chart: L2('Barın en alt noktadan yüksekliği', 'Bar height above its lowest point'),
    live: [
      { l: L2('Bar eğimi', 'Bar tilt'), v: m => m.tilt, f: x => fmt(x, 1) + '°', g: x => band(Math.abs(x), 2, 5) },
      { l: L2('Barın gövde ortasından kayması', 'Bar off the body centre'), v: m => m.barOff, f: x => fmt(x, 1) + ' cm', g: x => band(Math.abs(x), 2.5, 5) },
      { l: L2('Ön kolun dikten sapması', 'Forearm off vertical'), v: m => m.fore, f: x => fmt(x, 0) + ' cm', g: x => band(x, 4, 8) },
      { l: L2('Tutuş genişliği (omuz genişliğine göre)', 'Grip width vs shoulder width'), v: m => m.grip, f: x => fmt(x, 1) + '×', g: () => '' },
      { l: L2('Barın en alt noktadan yüksekliği', 'Bar above its lowest point'), v: m => m.hRel, f: x => fmt(x, 0) + ' cm', g: () => 'h' }
    ],
    checks: [
      { l: L2('Bar dengesi', 'Bar level'), v: m => m.tilt, agg: 'abs', f: x => fmt(x, 1) + '°', s: x => lin(x, 1.5, 6) },
      { l: L2('Bar gövdenin ortasında', 'Bar centred on the body'), v: m => m.barOff, agg: 'abs', f: x => fmt(x, 1) + ' cm', s: x => lin(x, 2, 7) },
      { l: L2('Altta ön kollar dik', 'Forearms vertical at the bottom'), v: m => m.fore, agg: 'max', when: (m, st) => st === 'bottom', f: x => fmt(x, 0) + ' cm', s: x => lin(x, 4, 12) },
      { l: L2('Göğse kadar iniş', 'Bar down to the chest'), end: (c, S) => c.hBot - S.hMin, f: x => fmt(x, 0) + ' cm', s: x => lin(x, 2, 8) }
    ],
    nums: [
      [L2('İniş süresi', 'Lowering time'), 'down', 's'], [L2('Göğüste bekleme', 'Pause on the chest'), 'bottom', 's'],
      [L2('İtiş süresi', 'Press time'), 'up', 's'], [L2('En yüksek hız', 'Peak speed'), 'peak', 'v'],
      [L2('Ort. itiş hızı', 'Avg press speed'), 'avg', 'v'], [L2('Bar yolu', 'Bar travel'), 'travel', 'cm']
    ],
    badges: (L, a, b) => [[1, a, 0, -28], [2, { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) }, 0, 0, -30], [3, R(L, 13, 14), 0, 70], [4, Lf(L, 13, 14), 0, -70]]
  }
};

/* ---------- yandan görünüm ---------- */
// P: görünen taraftaki noktalar (S omuz, E dirsek, W bilek, H kalça, K diz, A ayak bileği, He topuk, T parmak ucu)
const deg = x => fmt(x, 0) + '°';
const cmS = d => x => fmtS(x, d) + ' cm';
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
EX['deadlift-side'] = { ...EX.deadlift, side: true, bar: 'W', view: L2('yandan görünüm', 'side view'), centre: 'midfoot',
  live: [
    { l: L2('Barın orta ayaktan uzaklığı (+ öne)', 'Bar from midfoot (+ forward)'), v: m => m.off, f: cmS(0), g: x => band(Math.abs(x), 3, 6) },
    { l: L2('Sırt açısı (yataya göre)', 'Back angle (from horizontal)'), v: m => m.torso, f: deg, g: () => '' },
    { l: L2('Kalça açısı', 'Hip angle'), v: m => m.hipAng, f: deg, g: () => '' },
    { l: L2('Diz açısı', 'Knee angle'), v: m => m.kneeAng, f: deg, g: () => '' },
    { l: L2('Barın yerden yüksekliği', 'Bar above the floor'), v: m => m.h, f: x => fmt(x, 0) + ' cm', g: () => 'h' }
  ],
  checks: [
    { l: L2('Bar orta ayağın üstünde', 'Bar over midfoot'), v: m => m.off, agg: 'abs', when: (m, st) => st === 'pull', f: x => fmt(x, 0) + ' cm', s: x => lin(x, 3, 10) },
    { l: L2('Bar yolu düz (öne–arkaya sapma)', 'Straight bar path (drift)'), v: m => m.off, agg: 'range', when: (m, st) => st === 'pull', f: x => fmt(x, 0) + ' cm', s: x => lin(x, 4, 12) },
    { l: L2('Kalça erken kalkmıyor', 'Hips not shooting up'), v: (m, c) => c.m0.torso - m.torso, agg: 'max', when: (m, st, c) => st === 'pull' && m.h < c.h0 + 20, f: deg, s: x => lin(x, 6, 16) },
    { l: L2('Tam kilit (kalça açısı)', 'Full lockout (hip angle)'), v: m => m.hipAng, agg: 'max', when: (m, st) => st === 'lockout', f: deg, s: x => lin(180 - x, 8, 20) }
  ],
  badges: P => [[1, P.W, 0, 34], [2, mid(P.S, P.H), 0, 0, -30], [3, P.H, 0, -32], [4, P.K, 0, 34]]
};
EX['squat-side'] = { ...EX.squat, side: true, bar: 'S', view: L2('yandan görünüm', 'side view'), centre: 'midfoot',
  live: [
    { l: L2('Barın orta ayaktan uzaklığı (+ öne)', 'Bar from midfoot (+ forward)'), v: m => m.off, f: cmS(0), g: x => band(Math.abs(x), 4, 8) },
    { l: L2('Gövdenin dikle açısı', 'Torso lean from vertical'), v: m => m.lean, f: deg, g: x => band(x, 50, 62) },
    { l: L2('Diz açısı', 'Knee angle'), v: m => m.kneeAng, f: deg, g: () => '' },
    { l: L2('Kalçanın dizden yüksekliği', 'Hips above the knees'), v: m => m.depth, f: cmS(0), g: () => '' },
    { l: L2('Barın yerden yüksekliği', 'Bar above the floor'), v: m => m.h, f: x => fmt(x, 0) + ' cm', g: () => 'h' }
  ],
  checks: [
    { l: L2('Bar orta ayağın üstünde', 'Bar over midfoot'), v: m => m.off, agg: 'abs', f: x => fmt(x, 0) + ' cm', s: x => lin(x, 4, 10) },
    { l: L2('Paralele iniş (kalça diz hizasında)', 'Depth (hips down to the knees)'), v: m => m.depth, agg: 'min', f: cmS(0), s: x => lin(x, 0, 10) },
    { l: L2('Dipte gövde çok öne eğilmiyor', 'Torso not folding at the bottom'), v: m => m.lean, agg: 'max', when: m => m.depth < 12, f: deg, s: x => lin(x, 50, 65) },
    { l: L2('Bar yolu düz (öne–arkaya sapma)', 'Straight bar path (drift)'), v: m => m.off, agg: 'range', f: x => fmt(x, 0) + ' cm', s: x => lin(x, 5, 12) }
  ],
  badges: P => [[1, P.S, 0, -34], [2, mid(P.S, P.H), 0, 32], [3, P.K, 0, 34], [4, P.H, 0, -34]]
};
EX['bench-side'] = { ...EX.bench, side: true, bar: 'W', view: L2('yandan görünüm', 'side view'), centre: 'shoulder', scale: 'torso',
  live: [
    { l: L2('Barın omuz hizasından uzaklığı (+ ayağa doğru)', 'Bar from the shoulder (+ towards the feet)'), v: m => m.off, f: cmS(0), g: () => '' },
    { l: L2('Dirsek açısı', 'Elbow angle'), v: m => m.elbowAng, f: deg, g: () => '' },
    { l: L2('Ön kolun dikle açısı', 'Forearm from vertical'), v: m => m.foreAng, f: deg, g: x => band(x, 10, 20) },
    { l: L2('Kol ile gövde arası açı', 'Upper arm to torso angle'), v: m => m.armTorso, f: deg, g: () => '' },
    { l: L2('Barın en alt noktadan yüksekliği', 'Bar above its lowest point'), v: m => m.hRel, f: x => fmt(x, 0) + ' cm', g: () => 'h' }
  ],
  checks: [
    { l: L2('Altta ön kol dik', 'Forearm vertical at the bottom'), v: m => m.foreAng, agg: 'max', when: (m, st) => st === 'bottom', f: deg, s: x => lin(x, 10, 22) },
    { l: L2('Kilitte bar omuzun üstünde', 'Bar over the shoulder at lockout'), v: m => m.off, agg: 'abs', when: (m, st, c) => m.h > c.h0 - 4, f: x => fmt(x, 0) + ' cm', s: x => lin(x, 4, 10) },
    { l: L2('Göğse kadar iniş', 'Bar down to the chest'), end: (c, S) => c.hBot - S.hMin, f: x => fmt(x, 0) + ' cm', s: x => lin(x, 2, 8) },
    { l: L2('Kilitte dirsekler açık', 'Elbows locked out at the top'), v: m => m.elbowAng, agg: 'max', when: (m, st, c) => m.h > c.h0 - 4, f: deg, s: x => lin(180 - x, 10, 25) }
  ],
  badges: P => [[1, P.W, 0, 0, -32], [2, P.E, 0, -34], [3, mid(P.E, P.W), 0, 34], [4, P.S, 0, -34]]
};
const baseOf = k => k.replace('-side', '');
const R = (L, i, j) => L[i].x < L[j].x ? L[j] : L[i];
const Lf = (L, i, j) => L[i].x < L[j].x ? L[i] : L[j];

const $ = s => document.querySelector(s);
const root = $('#ha');
if (!root) return;
const cv = $('#ha-stage'), cx = cv.getContext('2d');
const chart = $('#ha-chart'), gx = chart.getContext('2d');
const video = $('#ha-video');
const statusEl = $('#ha-status');
const C = { lime: '#c8f03c', cyan: '#3fd3f0', pink: '#ff4f8b', ink: '#0a1c27' };

let exKey = EX[location.hash.slice(1)] ? location.hash.slice(1) : 'deadlift';
let ex = EX[exKey];

/* ---------- durum ---------- */
let S, tileKey = null, checkKey = null;
function reset() {
  S = { reps: [], cur: null, state: 'setup', hMin: Infinity, hMax: -Infinity, sm: null, hs: null, v: 0, lastT: null,
        ref: null, base: null, m: null, samples: [], sel: null, floorStart: null, topStart: null, seenAt: -1 };
  tileKey = checkKey = null;
}
reset();

let source = 'demo', heightCm = 175, mirror = false, stream = null, landmarker = null, loading = null;
let demoT0 = null, camT0 = 0, lastVT = -1;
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
  const my = (i, j) => (L[i].y + L[j].y) / 2, mx = (i, j) => (L[i].x + L[j].x) / 2;
  const floorY = Math.max(L[29].y, L[30].y, L[31].y, L[32].y);
  const shPx = Math.max(1, Math.abs(L[11].x - L[12].x));
  // ölçek. Ayakta: burun–yer mesafesi boyun ~%91,5'i (uyluk dik görününce ölçülür).
  // Yatarak (bench) ya da ayakta duruş görülmeden önce: omuz genişliği boyun ~%23'ü.
  let k;
  if (ex.scale === 'upright') {
    const upright = my(25, 26) - my(23, 24) > 0.85 * (my(27, 28) - my(25, 26));
    const bodyPx = floorY - L[0].y;
    if (upright) S.ref = S.ref == null ? bodyPx : Math.max(bodyPx, S.ref + (bodyPx - S.ref) * 0.01);
    // yandan bakınca omuz genişliği görünmez: ayakta duruş görülene dek gövde boyu (omuz–kalça, boyun ~%27,5'i)
    const tPx = Math.max(1, Math.hypot(mx(11, 12) - mx(23, 24), my(11, 12) - my(23, 24)));
    k = S.ref ? heightCm * 0.915 / S.ref : ex.side ? heightCm * 0.275 / tPx : heightCm * 0.23 / shPx;
  } else if (ex.scale === 'torso') {
    const o = S.sideIdx ?? 0, tPx = Math.max(1, Math.hypot(L[11 + o].x - L[23 + o].x, L[11 + o].y - L[23 + o].y));
    S.ref = S.ref == null ? tPx : S.ref + (tPx - S.ref) * 0.05;
    k = heightCm * 0.275 / S.ref;
  } else {
    S.ref = S.ref == null ? shPx : S.ref + (shPx - S.ref) * 0.05;
    k = heightCm * 0.23 / S.ref;
  }
  const ang = (i, j) => { const [a, b] = L[i].x < L[j].x ? [L[i], L[j]] : [L[j], L[i]]; return Math.atan2(a.y - b.y, b.x - a.x) * 180 / Math.PI; };
  const barY = my(15, 16), feetX = mx(27, 28), shX = mx(11, 12);
  const shRaw = ang(11, 12);
  const m = {
    tilt: ang(15, 16), hip: (mx(23, 24) - feetX) * k,
    knee: (Math.abs(L[25].x - L[26].x) - Math.abs(L[27].x - L[28].x)) * k,
    depth: (my(25, 26) - my(23, 24)) * k,
    barOff: (mx(15, 16) - shX) * k,
    fore: Math.max(Math.abs(L[15].x - L[13].x), Math.abs(L[16].x - L[14].x)) * k,
    grip: Math.abs(L[15].x - L[16].x) / shPx,
    sh: S.base == null ? shRaw : shRaw - S.base, k, feetX, floorY, shX
  };
  let h = (ex.ref === 'torso' ? my(11, 12) - barY : floorY - barY) * k;
  if (ex.side) {
    // kameraya yakın taraf: görünürlüğü yüksek olan
    const vis = i => lm[i].visibility ?? 1;
    const sc = o => [11, 13, 15, 23, 25, 27].reduce((a, i) => a + vis(i + o), 0);
    const dv = sc(0) - sc(1);
    if (S.sideIdx == null || Math.abs(dv) > 0.4) S.sideIdx = dv >= 0 ? 0 : 1;
    const o = S.sideIdx;
    const P = { S: L[11 + o], E: L[13 + o], W: L[15 + o], H: L[23 + o], K: L[25 + o], A: L[27 + o], He: L[29 + o], T: L[31 + o] };
    const a3 = (a, b, c) => { const v1 = Math.atan2(a.y - b.y, a.x - b.x), v2 = Math.atan2(c.y - b.y, c.x - b.x); let d = Math.abs(v1 - v2) * 180 / Math.PI; return d > 180 ? 360 - d : d; };
    const dir = (ex.centre === 'shoulder' ? Math.sign(P.H.x - P.S.x) : Math.sign(P.T.x - P.He.x)) || 1;
    const bar = P[ex.bar], midX = (P.He.x + P.T.x) / 2;
    Object.assign(m, {
      P, dir, midX, barPt: bar,
      off: (bar.x - (ex.centre === 'shoulder' ? P.S.x : midX)) * dir * k,
      barX: bar.x * dir * k,
      torso: Math.atan2(P.H.y - P.S.y, Math.abs(P.S.x - P.H.x)) * 180 / Math.PI,
      hipAng: a3(P.S, P.H, P.K), kneeAng: a3(P.H, P.K, P.A), elbowAng: a3(P.S, P.E, P.W),
      foreAng: Math.atan2(Math.abs(P.W.x - P.E.x), Math.max(0.01, P.E.y - P.W.y)) * 180 / Math.PI,
      armTorso: a3(P.E, P.S, P.H), depth: (P.K.y - P.H.y) * k
    });
    m.lean = 90 - m.torso;
    h = (ex.ref === 'torso' ? P.S.y - bar.y : floorY - bar.y) * k;
  }
  const prev = S.hs;
  S.hs = prev == null || dt > 0.6 ? h : prev + (h - prev) * 0.45;
  if (prev != null && dt > 0 && dt <= 0.6) S.v += ((S.hs - prev) / 100 / dt - S.v) * 0.4; else S.v = 0;
  const hs = S.hs;
  if (hs < S.hMin) { if (S.state === 'floor' && S.hMin - hs > 3) S.floorStart = t; S.hMin = hs; }
  if (hs > S.hMax) { if (S.state === 'top' && hs - S.hMax > 3) S.topStart = t; S.hMax = hs; }
  m.h = hs; m.v = S.v; m.hRel = hs - S.hMin;
  S.m = m;
  if (ex.mode === 'up') stepUp(t); else stepDown(t);
  // omuz eğimi referansı: ayakta duruş
  const standing = ex.mode === 'up' ? (S.state === 'lockout' || (S.state === 'setup' && hs > S.hMin + 30)) : (S.state === 'top' || S.state === 'setup');
  if (standing) S.base = S.base == null ? shRaw : S.base + (shRaw - S.base) * 0.1;
  S.samples.push({ t, h: hs, v: S.v });
  if (source === 'camera') while (S.samples.length && S.samples[0].t < t - 40) S.samples.shift();
}
function stepUp(t) {
  const hs = S.hs, v = S.v, low = S.hMin + 6;
  switch (S.state) {
    case 'setup': if (hs < low && Math.abs(v) < 0.05) { S.state = 'floor'; S.floorStart = t; } break;
    case 'floor': if (v > 0.08 && hs > S.hMin + 3) startRep(t, 'pull'); break;
    case 'pull':
      track();
      if (hs > S.hMin + 25 && v < 0.05) { S.state = 'lockout'; S.cur.lockAt = t; }
      else if (v < -0.1 && hs < S.hMin + 20) { S.cur = null; S.state = 'floor'; S.floorStart = t; }
      break;
    case 'lockout': track(); if (v < -0.08) { S.state = 'lower'; S.cur.lowerAt = t; } break;
    case 'lower':
      if (hs < low) { endRep(t); S.state = 'floor'; S.floorStart = t; }
      else if (v > 0.1 && hs < S.hMin + 15) { endRep(t); S.floorStart = t; startRep(t, 'pull'); }
      break;
  }
}
function stepDown(t) {
  const hs = S.hs, v = S.v, top = S.hMax - 8, deep = S.hMax - ex.travel;
  switch (S.state) {
    case 'setup': if (hs > top && Math.abs(v) < 0.05) { S.state = 'top'; S.topStart = t; } break;
    case 'top': if (v < -0.08 && hs < S.hMax - 3) startRep(t, 'down'); break;
    case 'down':
      track();
      if (hs < deep && v > -0.03) { S.state = 'bottom'; S.cur.bottomAt = t; }
      else if (v > 0.1 && hs > deep) { S.cur = null; S.state = 'top'; S.topStart = t; }
      break;
    case 'bottom': track(); if (v > 0.08) { S.state = 'up'; S.cur.upAt = t; } break;
    case 'up':
      track();
      if (hs > top && v < 0.05) { endRep(t); S.state = 'top'; S.topStart = t; }
      else if (v < -0.1 && hs < deep) { S.state = 'bottom'; }
      break;
  }
}
function startRep(t, st) {
  S.cur = { n: S.reps.length + 1, rest: t - ((ex.mode === 'up' ? S.floorStart : S.topStart) ?? t), start: t,
            lockAt: null, lowerAt: null, bottomAt: null, upAt: null, end: null,
            peakV: 0, h0: S.hs, h1: S.hs, hBot: S.hs, acc: ex.checks.map(() => null), m0: { ...S.m }, path: [] };
  S.state = st;
}
function track() {
  const c = S.cur, m = S.m;
  if (S.state === 'pull' || S.state === 'up') c.peakV = Math.max(c.peakV, m.v);
  c.h1 = Math.max(c.h1, m.h); c.hBot = Math.min(c.hBot, m.h);
  ex.checks.forEach((ck, j) => {
    if (!ck.v || (ck.when && !ck.when(m, S.state, c))) return;
    const x = ck.v(m, c), a = c.acc[j];
    c.acc[j] = ck.agg === 'abs' ? Math.max(a ?? 0, Math.abs(x)) : ck.agg === 'min' ? Math.min(a ?? Infinity, x)
      : ck.agg === 'range' ? [Math.min(a ? a[0] : x, x), Math.max(a ? a[1] : x, x)] : Math.max(a ?? -Infinity, x);
  });
  if (m.barPt) c.path.push([m.barPt.x, m.barPt.y]);
}
function endRep(t) {
  const c = S.cur; if (!c) return;
  c.end = t; c.hEnd = S.hs;
  c.vals = ex.checks.map((ck, j) => ck.end ? ck.end(c, S) : ck.agg === 'range' ? (c.acc[j] ? c.acc[j][1] - c.acc[j][0] : 0) : (c.acc[j] ?? 0));
  c.scores = ex.checks.map((ck, j) => ck.s(c.vals[j]));
  c.score = Math.round(c.scores.reduce((a, b) => a + b, 0) / c.scores.length * 100);
  S.reps.push(c); S.cur = null;
}
function repNums(c, now) {
  if (ex.mode === 'up') return {
    floor: c.rest, pull: c.lockAt ? c.lockAt - c.start : null, peak: c.peakV,
    avg: c.lockAt ? (c.h1 - c.h0) / 100 / (c.lockAt - c.start) : null,
    lower: c.lowerAt ? (c.end ?? now) - c.lowerAt : null, travel: c.h1 - c.h0
  };
  return {
    down: (c.bottomAt ?? (c.end ? null : now)) - c.start,
    bottom: c.bottomAt ? (c.upAt ?? (c.end ?? now)) - c.bottomAt : null,
    up: c.upAt ? (c.end ?? now) - c.upAt : null,
    peak: c.upAt ? c.peakV : null,
    avg: c.end && c.upAt ? (c.hEnd - c.hBot) / 100 / (c.end - c.upAt) : null,
    travel: c.h0 - c.hBot,
    depth: exKey === 'squat' ? c.acc[3] : exKey === 'squat-side' ? c.acc[1] : null
  };
}

/* ---------- örnek kaldırışlar ---------- */
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const DEMO = {
  W: 960, H: 720, s: 2.85, floor: 690,
  deadlift: { dur: 33, lead: 1.2, reps: 4, segs: [[1.5, 0, 0], [0.8, 0, 1], [1.1, 1, 1], [1.6, 1, 0], [1.5, 0, 0]] },
  squat:    { dur: 24, lead: 1.5, reps: 4, segs: [[1.4, 0, 1], [0.3, 1, 1], [1.0, 1, 0], [1.8, 0, 0]] },
  bench:    { dur: 22, lead: 1.5, reps: 4, segs: [[1.3, 0, 1], [0.5, 1, 1], [0.9, 1, 0], [1.5, 0, 0]] }
};
['deadlift', 'squat', 'bench'].forEach(k => { DEMO[k + '-side'] = DEMO[k]; });
function demoP(t) {
  const d = DEMO[exKey], cyc = d.segs.reduce((a, s) => a + s[0], 0);
  const l = t - d.lead, r = Math.floor(l / cyc);
  if (l < 0 || r >= d.reps) return [0, -1];
  let u = l - r * cyc;
  for (const [len, a, b] of d.segs) { if (u < len) return [a + (b - a) * ease(u / len), r]; u -= len; }
  return [0, r];
}
function demoPose(t) {
  if (ex.side) return demoSide(t);
  const [p, r] = demoP(t);
  const n = (i, a = 0.35) => Math.sin(t * 11.3 + i * 1.7) * a + Math.sin(t * 5.1 + i * 3.1) * a * 0.6;
  const Lp = (a, b, q) => a + (b - a) * q;
  const pts = {};
  const set = (i, x, y) => { pts[i] = [x + n(i), y + n(i + 40)]; };
  const side = (iL, iR, dx, y, dyL = 0, x0 = 0) => { set(iL, x0 + dx, y + dyL); set(iR, x0 - dx, y - dyL); };
  const tiltY = (deg, half) => Math.tan(deg * Math.PI / 180) * half;
  const head = (ny, sh = 0, sc = 1) => {
    set(0, sh, ny);
    side(2, 5, 3.2 * sc, ny + 3.5 * sc, 0, sh); side(1, 4, 2.2 * sc, ny + 3.6 * sc, 0, sh); side(3, 6, 4.4 * sc, ny + 3.4 * sc, 0, sh);
    side(7, 8, 7.5 * sc, ny + 1.5 * sc, 0, sh); side(9, 10, 2.5 * sc, ny - 4 * sc, 0, sh);
  };
  const hands = (bw, wy, dT, x0 = 0) => { side(17, 18, bw + 1, wy - 3, dT, x0); side(19, 20, bw + 0.5, wy - 4, dT, x0); side(21, 22, bw - 1.5, wy - 2.5, dT, x0); };
  if (exKey === 'deadlift') {
    const kp = ease(Math.min(1, p * 1.6)), f = Math.sin(Math.PI * Math.min(1, p * 1.25));
    const tilt = r === 1 ? 4.5 * f : 0.3 * f, cave = r === 2 ? 7 * f : 0, shift = r === 3 ? 4.5 * f : 0, shT = r === 3 ? 3.2 * f : 0;
    const hy = Lp(62, 92, p), sy = Lp(86, 142, p), ny = Lp(100, 160, p), wy = Lp(22.5, 80, p), ey = Lp(54, 111, p);
    const bw = 24, dT = tiltY(tilt, bw);
    head(ny, shift * 0.6);
    side(11, 12, 20, sy, tiltY(shT, 20), shift * 0.5);
    side(13, 14, 24, ey, dT * 0.6, shift * 0.2);
    side(15, 16, bw, wy, dT); hands(bw, wy, dT);
    side(23, 24, 10, hy, 0, shift);
    side(25, 26, 16 + 2 * (1 - kp) - cave, Lp(47, 50, kp), 0, shift * 0.25);
    side(27, 28, 14, 8); side(29, 30, 14, 2); side(31, 32, 17.5, 1);
  } else if (exKey === 'squat') {
    const q = p;
    const tilt = r === 2 ? 4 * q : 0.3 * q, cave = r === 1 ? 7 * q : 0, shift = r === 2 ? 4.5 * q : 0;
    const hy = Lp(92, r === 3 ? 59 : 45, q), sy = Lp(142, r === 3 ? 108 : 100, q);
    const bw = 32, dT = tiltY(tilt, bw);
    head(sy + 18, shift * 0.4);
    side(11, 12, 20, sy, dT * 0.6, shift * 0.4);
    side(13, 14, 30, sy - 14, dT * 0.6, shift * 0.4);
    side(15, 16, bw, sy + 3, dT, shift * 0.4); hands(bw, sy + 3, dT, shift * 0.4);
    side(23, 24, 10 + 3 * q, hy, 0, shift);
    side(25, 26, 16 + 5 * q - cave, Lp(50, 46, q), 0, shift * 0.3);
    side(27, 28, 17, 8); side(29, 30, 17, 2); side(31, 32, 21, 1);
  } else {
    // bench: kamera sehpanın ayak ucunda; görüntüde "yukarı" tavana doğrudur
    const q = p, shY = 95;
    const tilt = r === 1 ? 4 * Math.sin(Math.PI * q) + 1.5 * q : 0.3 * q, shift = r === 2 ? 5 * q : 0;
    const flare = r === 3 ? 9 : 0, hb = Lp(52, r === 3 ? 14 : 8, q);
    const bw = 42, dT = tiltY(tilt, bw);
    head(shY + 9, 0, 0.8);
    side(11, 12, 20, shY);
    side(13, 14, Lp(31, 44 + flare, q), shY + Lp(26, -4, q), dT * 0.5, shift * 0.5);
    side(15, 16, bw, shY + hb, dT, shift); hands(bw, shY + hb, dT, shift);
    side(23, 24, 12, 42); side(25, 26, 27, 24); side(27, 28, 38, 6); side(29, 30, 37, 3); side(31, 32, 41, 0);
  }
  return Array.from({ length: 33 }, (_, i) => ({
    x: (DEMO.W / 2 + pts[i][0] * DEMO.s) / DEMO.W, y: (DEMO.floor - pts[i][1] * DEMO.s) / DEMO.H, visibility: 1 }));
}

// yandan örnek: noktalar cm cinsinden, x sporcunun önüne doğru, y yerden yukarı
function demoSide(t) {
  const [p, r] = demoP(t), b = baseOf(exKey);
  const nz = (i, a = 0.3) => Math.sin(t * 11.3 + i * 1.7) * a + Math.sin(t * 5.1 + i * 3.1) * a * 0.6;
  const lerpP = (A, B, q) => Object.fromEntries(Object.keys(A).map(k => [k, [A[k][0] + (B[k][0] - A[k][0]) * q, A[k][1] + (B[k][1] - A[k][1]) * q]]));
  let J, X0 = 0;
  if (b === 'deadlift') {
    const K0 = { K: [16, 48], H: [-28, 58], S: [10, 82], W: [6, 22.5] };
    const Km = r === 2 ? { K: [4, 49], H: [-30, 84], S: [20, 100], W: [6, 50] } : { K: [6, 49], H: [-24, 74], S: [12, 106], W: [6, 50] };
    const K1 = r === 3 ? { K: [4, 50], H: [-8, 90], S: [6, 138], W: [7, 78] } : { K: [2, 50], H: [-2, 93], S: [-3, 142], W: [5, 80] };
    J = p < 0.45 ? lerpP(K0, Km, p / 0.45) : lerpP(Km, K1, (p - 0.45) / 0.55);
    if (r === 1) { const f = Math.sin(Math.PI * p) * 8; J.W[0] += f; J.S[0] += f * 0.8; }   // 2. tekrar: bar öne kaçar
    J.E = [(J.S[0] + J.W[0]) / 2 - 1, (J.S[1] + J.W[1]) / 2];
    Object.assign(J, { A: [0, 8], He: [-6, 2], T: [18, 1] });
  } else if (b === 'squat') {
    const Q0 = { K: [4, 50], H: [3, 93], S: [5, 143] };
    const Q1 = r === 1 ? { K: [24, 46], H: [-26, 44], S: [16, 76] }      // 2. tekrar: gövde öne yığılır
      : r === 2 ? { K: [20, 47], H: [-22, 56], S: [6, 94] }              // 3. tekrar: sığ
      : { K: [24, 46], H: [-26, 44], S: [6, 82] };
    J = lerpP(Q0, Q1, p);
    if (r === 3) J.S[0] += Math.sin(Math.PI * p) * 7;                    // 4. tekrar: bar yolu kayar
    J.W = [J.S[0] - 3, J.S[1] - 2]; J.E = [J.S[0] - 12, J.S[1] - 18];
    Object.assign(J, { A: [0, 8], He: [-6, 2], T: [18, 1] });
  } else {
    X0 = -44;
    const B0 = r === 2 ? { W: [-9, 108], E: [-4, 80] } : { W: [0, 109], E: [0, 81] };   // 3. tekrar: kilitte bar yüzün üstünde
    const B1 = r === 1 ? { W: [14, 70], E: [22, 50] }                                     // 2. tekrar: ön kol eğik
      : r === 3 ? { W: [13, 77], E: [12, 55] } : { W: [14, 70], E: [13, 50] };             // 4. tekrar: göğse inmiyor
    J = lerpP(B0, B1, p);
    Object.assign(J, { S: [0, 52], H: [48, 50], K: [84, 56], A: [92, 8], He: [88, 2], T: [104, 1] });
  }
  const ux = J.S[0] - J.H[0], uy = J.S[1] - J.H[1], ul = Math.hypot(ux, uy) || 1, u = [ux / ul, uy / ul], f = [u[1], -u[0]];
  const at = (base, a, c) => [base[0] + u[0] * a + f[0] * c, base[1] + u[1] * a + f[1] * c];
  J.N = at(J.S, 16, 7);
  const near = { 0: J.N, 2: at(J.S, 19, 6), 1: at(J.S, 19, 6.5), 3: at(J.S, 19, 5), 7: at(J.S, 17, -2), 9: at(J.S, 13, 6.5),
    11: J.S, 13: J.E, 15: J.W, 17: J.W, 19: J.W, 21: J.W, 23: J.H, 25: J.K, 27: J.A, 29: J.He, 31: J.T };
  const out = Array.from({ length: 33 }, () => null);
  const put = (i, pt, dx, dy, vis) => { out[i] = { x: (DEMO.W / 2 + (pt[0] + X0 + dx + nz(i)) * DEMO.s) / DEMO.W, y: (DEMO.floor - (pt[1] + dy + nz(i + 40)) * DEMO.s) / DEMO.H, visibility: vis }; };
  Object.entries(near).forEach(([i, pt]) => {
    i = +i; put(i, pt, 0, 0, 0.99);
    const far = i === 0 ? null : i <= 3 ? i + 3 : i <= 9 ? i + 1 : i + 1;
    if (far != null && far < 33 && !out[far]) put(far, pt, -1.5, 0.8, 0.5);
  });
  for (let i = 0; i < 33; i++) if (!out[i]) put(i, J.N, 0, 0, 0.5);
  return out;
}
function drawDemoSide(lm) {
  const W = DEMO.W, H = DEMO.H, s = DEMO.s, b = baseOf(exKey);
  const g = cx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#26343c'); g.addColorStop(0.62, '#3a4a52'); g.addColorStop(0.63, '#59636a'); g.addColorStop(1, '#2b3237');
  cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  cx.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 30; x < W; x += 150) cx.fillRect(x, 70, 110, 200);
  const P = i => [lm[i].x * W, lm[i].y * H];
  const X = x => W / 2 + x * s, Y = y => DEMO.floor - y * s;
  const line = (a, c, w, col) => { cx.strokeStyle = col; cx.lineWidth = w; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(...a); cx.lineTo(...c); cx.stroke(); };
  if (b === 'bench') {
    line([X(-52), Y(0)], [X(-52), Y(135)], 12, '#14191d'); line([X(-52), Y(112)], [X(-44), Y(112)], 8, '#14191d');
    cx.fillStyle = '#7a2d2d'; cx.fillRect(X(-70), Y(45), 95 * s, 9 * s);
    line([X(-60), Y(36)], [X(-60), Y(0)], 10, '#121619'); line([X(16), Y(36)], [X(16), Y(0)], 10, '#121619');
  }
  cx.fillStyle = 'rgba(0,0,0,.28)'; cx.beginPath(); cx.ellipse(W / 2 + (b === 'bench' ? 0 : 6 * s), DEMO.floor + 4, b === 'bench' ? 220 : 120, 12, 0, 0, 7); cx.fill();
  const body = '#15191c', body2 = '#22282c', skin = '#b88c72', shoe = '#c0392b';
  const limbs = (o, dark) => {
    const c1 = dark ? '#0f1214' : body, c2 = dark ? '#191d20' : body2, sk = dark ? '#8f6c58' : skin;
    line(P(23 + o), P(25 + o), 34, c1); line(P(25 + o), P(27 + o), 28, c1);
    line(P(29 + o), P(31 + o), 16, shoe); line(P(27 + o), P(29 + o), 14, shoe);
    line(P(11 + o), P(13 + o), 26, c2); line(P(13 + o), P(15 + o), 20, sk);
  };
  limbs(1, true);
  line(P(11), P(23), 62, body2);
  const [nx, ny] = P(0), [sx, sy] = P(11);
  const hx = sx + (nx - sx) * 0.75, hy = sy + (ny - sy) * 0.75;
  cx.fillStyle = skin; cx.beginPath(); cx.arc(hx, hy, 30, 0, 7); cx.fill();
  limbs(0, false);
  // plaka: bar uçtan görünür
  const [bx, by] = P(b === 'squat' ? 11 : 15);
  cx.beginPath(); cx.arc(bx, by, 22.5 * s, 0, 7); cx.fillStyle = 'rgba(17,17,17,.94)'; cx.fill();
  cx.lineWidth = 4; cx.strokeStyle = '#2a6ab0'; cx.stroke();
  cx.beginPath(); cx.arc(bx, by, 3 * s, 0, 7); cx.fillStyle = '#c9ced1'; cx.fill();
}
function drawDemo(lm) {
  const W = DEMO.W, H = DEMO.H, s = DEMO.s, lying = exKey === 'bench';
  const g = cx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#26343c'); g.addColorStop(0.62, '#3a4a52'); g.addColorStop(0.63, '#59636a'); g.addColorStop(1, '#2b3237');
  cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  cx.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 30; x < W; x += 150) cx.fillRect(x, 70, 110, 200);
  const line = (a, b, c, d, w, col) => { cx.strokeStyle = col; cx.lineWidth = w; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(a, b); cx.lineTo(c, d); cx.stroke(); };
  const Y = y => DEMO.floor - y * s, X = x => W / 2 + x * s;
  if (lying) {
    // sehpa ve sehpanın baş ucundaki dikmeler
    [-62, 62].forEach(x => { line(X(x), Y(60), X(x), Y(175), 12, '#14191d'); line(X(x), Y(150), X(x) - Math.sign(x) * 14, Y(150), 8, '#14191d'); });
    cx.fillStyle = '#121619'; cx.beginPath();
    cx.moveTo(X(-26), Y(-4)); cx.lineTo(X(26), Y(-4)); cx.lineTo(X(17), Y(100)); cx.lineTo(X(-17), Y(100)); cx.closePath(); cx.fill();
    cx.fillStyle = '#7a2d2d'; cx.beginPath();
    cx.moveTo(X(-22), Y(10)); cx.lineTo(X(22), Y(10)); cx.lineTo(X(15), Y(102)); cx.lineTo(X(-15), Y(102)); cx.closePath(); cx.fill();
  } else {
    [[70, 120, 70, 600], [170, 120, 170, 600], [790, 120, 790, 600], [890, 120, 890, 600], [60, 140, 180, 140], [780, 140, 900, 140]]
      .forEach(([a, b, c, d]) => line(a, b, c, d, 9, 'rgba(15,22,27,.55)'));
    cx.fillStyle = 'rgba(0,0,0,.28)'; cx.beginPath(); cx.ellipse(W / 2, DEMO.floor + 4, 150, 14, 0, 0, 7); cx.fill();
  }
  const P = i => [lm[i].x * W, lm[i].y * H];
  const limb = (a, b, w, col) => { const [x1, y1] = P(a), [x2, y2] = P(b); line(x1, y1, x2, y2, w, col); };
  const body = '#15191c', body2 = '#22282c', skin = '#b88c72', shoe = '#c0392b';
  [[23, 25], [25, 27], [24, 26], [26, 28]].forEach(([a, b]) => limb(a, b, 36, body));
  limb(27, 29, 16, shoe); limb(28, 30, 16, shoe); limb(29, 31, 18, shoe); limb(30, 32, 18, shoe);
  cx.fillStyle = body2; cx.beginPath();
  const [s1, s2, h2, h1] = [P(11), P(12), P(24), P(23)];
  cx.moveTo(s1[0] + 8, s1[1] - 4); cx.lineTo(s2[0] - 8, s2[1] - 4); cx.lineTo(h2[0] - 14, h2[1] + 10); cx.lineTo(h1[0] + 14, h1[1] + 10); cx.closePath(); cx.fill();
  const [nx, ny] = P(0), hs = lying ? 0.8 : 1;
  cx.fillStyle = skin; cx.beginPath(); cx.ellipse(nx, ny - 8 * hs, 30 * hs, 38 * hs, 0, 0, 7); cx.fill();
  cx.fillStyle = '#3b2a20'; cx.beginPath(); cx.ellipse(nx, ny - 30 * hs, 31 * hs, 20 * hs, 0, Math.PI, 0); cx.fill();
  [[11, 13], [13, 15], [12, 14], [14, 16]].forEach(([a, b], i) => limb(a, b, i % 2 ? 22 : 28, i % 2 ? skin : body2));
  // bar ve plakalar
  const [lx, ly] = P(15), [rx, ry] = P(16), mx = (lx + rx) / 2, my = (ly + ry) / 2;
  cx.save(); cx.translate(mx, my); cx.rotate(Math.atan2(ly - ry, lx - rx));
  cx.fillStyle = '#9aa3a8'; cx.fillRect(-110 * s, -3, 220 * s, 6);
  for (const sg of [-1, 1]) {
    const x0 = sg * 88 * s - (sg < 0 ? 9 * s : 0);
    cx.fillStyle = '#111'; cx.fillRect(x0, -22.5 * s, 9 * s, 45 * s);
    cx.fillStyle = '#2a6ab0'; cx.fillRect(x0 + 2, -22.5 * s + 2, 3, 45 * s - 4);
    cx.fillStyle = '#c9ced1'; cx.fillRect(sg * 79 * s - (sg < 0 ? 3 * s : 0), -5, 3 * s, 10);
  }
  cx.restore();
  limb(15, 17, 14, skin); limb(16, 18, 14, skin);
}

/* ---------- üst katman ---------- */
const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawBadges(list, u) {
  list.forEach(([nn, p, , ox = 0, oy = 0]) => {
    const bx = p.x + ox * u, by = p.y + oy * u;
    if (Math.abs(ox) > 40 || Math.abs(oy) > 20) {
      cx.strokeStyle = C.lime; cx.lineWidth = 3 * u; cx.beginPath(); cx.moveTo(p.x, p.y);
      cx.lineTo(bx - Math.sign(ox) * 12 * u, by - Math.sign(oy) * 12 * u); cx.stroke();
    }
    badge(nn, bx, by, u);
  });
}
function dashed(lx, y0, y1, label, u) {
  cx.save();
  cx.setLineDash([2 * u, 6 * u]); cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 2.2 * u; cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(lx, y0); cx.lineTo(lx, y1); cx.stroke();
  cx.setLineDash([]);
  cx.font = `600 ${15 * u}px "Sofia Sans",system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.textBaseline = 'bottom';
  cx.shadowColor = 'rgba(0,0,0,.7)'; cx.shadowBlur = 4 * u;
  cx.fillText(label, lx + 6 * u, y0 + 16 * u);
  cx.restore();
}
function drawOverlaySide(W) {
  const m = S.m; if (!m || !m.P) return;
  const u = W / 960, P = m.P, sh = ex.centre === 'shoulder';
  if (sh) dashed(P.S.x, Math.min(P.W.y, P.S.y) - 70 * u, P.S.y + 50 * u, L2('omuz hizası', 'shoulder line'), u);
  else dashed(m.midX, Math.max(20 * u, S.sm[0].y - 90 * u), m.floorY, L2('orta ayak', 'midfoot'), u);
  // bar yolu: son biten tekrar soluk, süren tekrar parlak
  const path = (pts, col, w) => {
    if (!pts || pts.length < 2) return;
    cx.strokeStyle = col; cx.lineWidth = w * u; cx.lineJoin = 'round'; cx.lineCap = 'round';
    cx.beginPath(); pts.forEach(([x, y], i) => i ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.stroke();
  };
  const last = S.reps[S.reps.length - 1];
  path(last && last.path, 'rgba(63,211,240,.4)', 3);
  path(S.cur && S.cur.path, C.cyan, 4);
  cx.strokeStyle = C.lime; cx.lineWidth = 4 * u; cx.lineCap = 'round';
  cx.beginPath();
  [['S', 'E'], ['E', 'W'], ['S', 'H'], ['H', 'K'], ['K', 'A'], ['A', 'He'], ['He', 'T'], ['A', 'T']].forEach(([a, b]) => { cx.moveTo(P[a].x, P[a].y); cx.lineTo(P[b].x, P[b].y); });
  cx.stroke();
  ['S', 'E', 'W', 'H', 'K', 'A'].forEach(k => {
    cx.beginPath(); cx.arc(P[k].x, P[k].y, 5.5 * u, 0, 7); cx.fillStyle = '#fff'; cx.fill(); cx.lineWidth = 2 * u; cx.strokeStyle = C.ink; cx.stroke();
  });
  const bp = m.barPt;
  cx.beginPath(); cx.arc(bp.x, bp.y, 22.5 / m.k, 0, 7); cx.strokeStyle = 'rgba(200,240,60,.8)'; cx.lineWidth = 2.5 * u; cx.stroke();
  cx.beginPath(); cx.arc(bp.x, bp.y, 9 * u, 0, 7); cx.strokeStyle = C.cyan; cx.lineWidth = 3 * u; cx.stroke();
  drawBadges(ex.badges(P), u);
}
function drawOverlay(W) {
  if (ex.side) return drawOverlaySide(W);
  const L = S.sm, m = S.m; if (!L || !m) return;
  const u = W / 960;
  // merkez çizgisi
  let lx, y0, y1, label;
  if (ex.centre === 'feet') { lx = m.feetX; y0 = Math.max(20 * u, L[0].y - 90 * u); y1 = m.floorY; label = L2('ayakların ortası', 'centre of the feet'); }
  else { lx = m.shX; y0 = Math.max(20 * u, Math.min(L[15].y, L[16].y, L[0].y) - 60 * u); y1 = (L[23].y + L[24].y) / 2; label = L2('gövdenin ortası', 'centre of the body'); }
  cx.save();
  cx.setLineDash([2 * u, 6 * u]); cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 2.2 * u; cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(lx, y0); cx.lineTo(lx, y1); cx.stroke();
  cx.setLineDash([]);
  cx.font = `600 ${15 * u}px "Sofia Sans",system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.textBaseline = 'bottom';
  cx.shadowColor = 'rgba(0,0,0,.7)'; cx.shadowBlur = 4 * u;
  cx.fillText(label, lx + 6 * u, y0 + 16 * u);
  cx.restore();
  // bar çizgisi
  const [a, b] = L[15].x < L[16].x ? [L[15], L[16]] : [L[16], L[15]];
  const dx = b.x - a.x, dy = b.y - a.y, ext = Math.min(4, Math.max(1.2, 260 * u / Math.max(dx, 1)));
  cx.strokeStyle = C.lime; cx.lineWidth = 3 * u; cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(a.x - dx * ext, a.y - dy * ext); cx.lineTo(b.x + dx * ext, b.y + dy * ext); cx.stroke();
  // iskelet
  cx.lineWidth = 4 * u;
  cx.beginPath(); BONES.forEach(([i, j]) => { cx.moveTo(L[i].x, L[i].y); cx.lineTo(L[j].x, L[j].y); }); cx.stroke();
  [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach(i => {
    cx.beginPath(); cx.arc(L[i].x, L[i].y, 5.5 * u, 0, 7); cx.fillStyle = '#fff'; cx.fill(); cx.lineWidth = 2 * u; cx.strokeStyle = C.ink; cx.stroke();
  });
  const rx = ex.centre === 'feet' ? (L[23].x + L[24].x) / 2 : (a.x + b.x) / 2, ry = ex.centre === 'feet' ? (L[23].y + L[24].y) / 2 : (a.y + b.y) / 2;
  cx.beginPath(); cx.arc(rx, ry, 12 * u, 0, 7); cx.strokeStyle = C.cyan; cx.lineWidth = 3 * u; cx.stroke();
  // numaralı işaretler: [no, nokta, (yok), yatay kayma, dikey kayma]; |yatay| > 40 ise çizgiyle bağlanır
  ex.badges(L, a, b).forEach(([nn, p, , ox = 0, oy = 0]) => {
    const bx = p.x + ox * u, by = p.y + oy * u;
    if (Math.abs(ox) > 40 || Math.abs(oy) > 20) {
      cx.strokeStyle = C.lime; cx.lineWidth = 3 * u; cx.beginPath(); cx.moveTo(p.x, p.y);
      cx.lineTo(bx - Math.sign(ox) * 12 * u, by - Math.sign(oy) * 12 * u); cx.stroke();
    }
    badge(nn, bx, by, u);
  });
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
  if (source === 'demo') return [0, DEMO[exKey].dur];
  if (source === 'file') return [0, video.duration || Math.max(10, S.lastT || 0)];
  const t1 = Math.max(30, S.lastT || 0); return [t1 - 30, t1];
}
function drawChart() {
  const d = fitCanvas(chart), W = chart.width, H = chart.height;
  gx.clearRect(0, 0, W, H);
  const pl = 30 * d, pr = 4 * d, pt = 10 * d, hH = H * 0.66, vTop = hH + 8 * d, vH = H - vTop - 2 * d;
  const [t0, t1] = span();
  const off = ex.ref === 'torso' && isFinite(S.hMin) ? S.hMin : 0;
  const top = Math.max(60, Math.ceil(((isFinite(S.hMax) ? S.hMax - off : 0) + 8) / 10) * 10);
  const lo = Math.min(0, Math.floor((isFinite(S.hMin) ? S.hMin - off - 5 : 0) / 10) * 10);
  const X = t => pl + (t - t0) / (t1 - t0) * (W - pl - pr);
  const Y = h => pt + (1 - (h - off - lo) / (top - lo)) * (hH - pt);
  const V = v => vTop + vH / 2 - Math.max(-1, Math.min(1, v / 1.4)) * vH / 2;
  const gl = top - 10;
  gx.font = `600 ${11 * d}px "Sofia Sans",system-ui,sans-serif`; gx.fillStyle = 'rgba(255,255,255,.55)'; gx.textBaseline = 'middle';
  gx.fillText(String(gl), 4 * d, Y(gl + off)); gx.fillText('0', 4 * d, Y(off)); gx.fillText('m/s', 2 * d, vTop + vH / 2);
  gx.strokeStyle = 'rgba(255,255,255,.12)'; gx.lineWidth = 1 * d;
  gx.beginPath(); gx.moveTo(pl, Y(gl + off)); gx.lineTo(W - pr, Y(gl + off)); gx.moveTo(pl, Y(off)); gx.lineTo(W - pr, Y(off));
  gx.moveTo(pl, vTop + vH / 2); gx.lineTo(W - pr, vTop + vH / 2); gx.stroke();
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
    for (const sgn of [1, -1]) {
      gx.fillStyle = sgn > 0 ? C.cyan : C.pink;
      gx.beginPath(); gx.moveTo(X(sm[0].t), V(0));
      sm.forEach(p => gx.lineTo(X(p.t), V(sgn > 0 ? Math.max(0, p.v) : Math.min(0, p.v))));
      gx.lineTo(X(sm[sm.length - 1].t), V(0)); gx.closePath(); gx.fill();
    }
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
const PH = { floor: 0, pull: 1, lockout: 2, lower: 3, top: 0, down: 1, bottom: 2, up: 3 };
const sgrade = s => s >= 0.85 ? 'ok' : s >= 0.5 ? 'warn' : 'bad';
function setLabels() {
  $('#ha-name').textContent = ex.name;
  $('#ha-chart-t').textContent = ex.chart;
  document.querySelectorAll('#ha-phases li').forEach((li, i) => { li.textContent = ex.phases[i]; });
  document.querySelectorAll('#ha-nums dt').forEach((dt, i) => { dt.textContent = ex.nums[i][0]; });
  document.querySelectorAll('#ha-live li > span:nth-child(2)').forEach((sp, i) => { sp.textContent = ex.live[i].l; });
  document.querySelectorAll('.ha-ex [data-ex]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ex === baseOf(exKey)));
  document.querySelectorAll('.ha-view [data-view]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.view === 'side') === !!ex.side));
  $('#ha-front').textContent = baseOf(exKey) === 'bench' ? L2('Ayak ucundan', 'From the feet') : L2('Önden', 'Front');
  document.querySelectorAll('[data-for]').forEach(el => { el.hidden = !el.dataset.for.split(' ').includes(exKey); });
}
function renderPanel() {
  const n = S.reps.length, now = S.lastT ?? 0;
  const lost = S.lastT == null || (source !== 'demo' && now - S.seenAt > 1);
  const score = n ? Math.round(S.reps.reduce((a, r) => a + r.score, 0) / n) : null;
  $('#ha-score').textContent = score ?? '–';
  $('#ha-score').dataset.g = score == null ? '' : sgrade(score / 100);
  const selIdx = S.sel != null ? S.sel : (S.cur ? n : n - 1);
  const shown = S.sel != null ? S.reps[S.sel] : (S.cur || S.reps[n - 1] || null);
  const total = n + (S.cur ? 1 : 0);
  $('#ha-sub').textContent = `${ex.view}, ${total ? T.rep(selIdx + 1, total) : T.noRep}`;
  const ph = PH[S.state] ?? -1;
  document.querySelectorAll('#ha-phases li').forEach((li, i) => li.toggleAttribute('data-on', i === ph));

  const key = S.reps.map(r => r.score).join(',') + '|' + (S.cur ? 'c' : '') + '|' + S.sel;
  if (key !== tileKey) {
    tileKey = key;
    const box = $('#ha-reps'); box.textContent = '';
    for (let i = 0; i < Math.max(4, total); i++) {
      const r = S.reps[i], b = document.createElement('button');
      b.type = 'button'; b.className = 'ha-rep';
      b.setAttribute('aria-pressed', i === selIdx && total > 0);
      b.innerHTML = `<span class="i">${i + 1}</span><b>${r ? r.score : '–'}</b><span class="bars">${
        [0, 1, 2, 3].map(j => `<i data-g="${r ? sgrade(r.scores[j]) : ''}"></i>`).join('')}</span>`;
      b.setAttribute('aria-label', T.repBtn(i + 1) + (r ? `: ${r.score}/100` : ''));
      if (r) b.onclick = () => { S.sel = S.sel === i ? null : i; tileKey = null; renderPanel(); };
      else b.disabled = true;
      box.append(b);
    }
  }

  const m = S.m, v = lost || !m ? 0 : m.v;
  $('#ha-v').textContent = fmt(Math.abs(v), 2);
  const dir = lost ? 'none' : v > 0.06 ? 'up' : v < -0.06 ? 'down' : 'still';
  $('#ha-dir').textContent = T[dir]; $('#ha-speed').dataset.dir = dir;

  $('#ha-nums-h').textContent = T.nums(shown ? shown.n : 0);
  const Rn = shown ? repNums(shown, now) : {};
  const show = (x, kind) => x == null || !isFinite(x) ? '–' : kind === 's' ? fmt(x, 1) + ' ' + T.s : kind === 'v' ? fmt(x, 2) + ' m/s' : kind === 'cm+' ? fmtS(x, 0) + ' cm' : fmt(x, 0) + ' cm';
  document.querySelectorAll('#ha-nums dd').forEach((dd, i) => { const [, f, kind] = ex.nums[i]; dd.textContent = shown ? show(Rn[f], kind) : '–'; });

  document.querySelectorAll('#ha-live li').forEach((li, i) => {
    const o = li.querySelector('output'), it = ex.live[i];
    if (!m || lost) { o.textContent = '–'; o.dataset.g = ''; return; }
    const x = it.v(m); o.textContent = it.f(x); o.dataset.g = it.g(x);
  });
  $('#ha-now').textContent = lost ? T.none : T.now;

  const done = shown && shown.scores ? shown : (S.sel == null ? S.reps[n - 1] : null);
  const ck = done ? exKey + done.n + ':' + done.score : exKey;
  $('#ha-checks-h').textContent = T.checks(done ? done.n : 0);
  if (ck !== checkKey) {
    checkKey = ck;
    const ul = $('#ha-checks'); ul.textContent = '';
    if (!done) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = T.noChecks; ul.append(li); }
    else ex.checks.forEach((c, j) => {
      const li = document.createElement('li');
      li.innerHTML = `<i data-g="${sgrade(done.scores[j])}"></i><span></span><output></output>`;
      li.querySelector('span').textContent = c.l;
      li.querySelector('output').textContent = c.f(done.vals[j]);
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
    if (demoT0 == null) demoT0 = now;
    const t = ((now - demoT0) / 1000) % DEMO[exKey].dur;
    if (S.lastT != null && t < S.lastT) reset();
    const lm = demoPose(t);
    if (ex.side) drawDemoSide(lm); else drawDemo(lm);
    analyse(lm, t, DEMO.W, DEMO.H);
    drawOverlay(DEMO.W);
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
    if (S.lastT != null && (source === 'file' ? Math.abs(vt - S.lastT) < 0.5 : true)) drawOverlay(W);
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
  source = 'demo'; mirror = false; demoT0 = null; reset(); setVctl(false); setStatus('demo');
}
function setExercise(k) {
  if (!EX[k]) return;
  exKey = k; ex = EX[k];
  history.replaceState(null, '', '#' + k);
  setLabels();
  if (source === 'demo') demoT0 = null;
  if (source === 'file') { video.currentTime = 0; lastVT = -1; }
  reset(); renderPanel();
}
function syncPlay() { $('#ha-play').textContent = video.paused ? T.play : T.pause; }

document.querySelectorAll('.ha-ex [data-ex]').forEach(b => b.addEventListener('click', () => setExercise(b.dataset.ex + (ex.side ? '-side' : ''))));
document.querySelectorAll('.ha-view [data-view]').forEach(b => b.addEventListener('click', () => setExercise(baseOf(exKey) + (b.dataset.view === 'side' ? '-side' : ''))));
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
video.addEventListener('ended', () => {
  syncPlay();
  if (S.state === 'lower' || S.state === 'up') { endRep(S.lastT); S.state = ex.mode === 'up' ? 'floor' : 'top'; }
  setStatus('ended');
});
$('#ha-next').addEventListener('click', () => {
  if (!S.reps.length) return;
  S.sel = S.sel == null ? 0 : (S.sel + 1) % S.reps.length; tileKey = null; renderPanel();
});
const hIn = $('#ha-height');
hIn.addEventListener('input', () => { const v = +hIn.value; if (v >= 120 && v <= 230) heightCm = v; });
window.addEventListener('hashchange', () => { const k = location.hash.slice(1); if (EX[k] && k !== exKey) setExercise(k); });

setLabels();
setStatus('demo');
requestAnimationFrame(frame);
})();
