(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var EN = document.documentElement.lang === 'en';
  // Arayüz metinleri: sayfanın diline göre seçilir
  var T = EN ? {
    menu: 'Menu', close: 'Close', first: 'First', behind: ' m behind',
    wind: function (w) { return 'wind at Beaufort ' + w; }, over: 'waves above 1 metre', wave: function (h) { return 'waves of ' + h + ' metres'; },
    bolt: 'lightning nearby', sight: 'the buoys are not visible', life: 'a jellyfish invasion or heavy pollution',
    verdict: { yesil: 'Green', sari: 'Amber', kirmizi: 'Red' },
    advice: {
      yesil: 'None of the limits you entered are exceeded. Go ahead with care and keep checking during the session.',
      sari: 'Take extra precautions, postpone or cancel. If you go out, add boat handlers and safety boats.',
      kirmizi: 'Do not go out. Switch to land training.'
    },
    why: 'Reason: ',
    lap: ['Too little overlap. The drive will be short. Lengthen the inboard or reduce the span.',
      'A common range for modern big-blade set-ups (14–18 cm).',
      'The range recommended in the FISA handbook (18–22 cm).',
      'Too much overlap. The hands will collide. Shorten the inboard or increase the span.'],
    newsAt: ' Last checked: ', noNews: 'The headlines could not be loaded. Try again later.',
    rate: '/min', sec: ' s',
    stroke: function (d, a, b) { return d + ' m per stroke. At the same speed, 500 m takes ' + a + ' and 1000 m takes ' + b + '.'; }
  } : {
    menu: 'Menü', close: 'Kapat', first: 'Birinci', behind: ' m geride',
    wind: function (w) { return 'rüzgar ' + w + ' Beaufort'; }, over: 'dalga 1 metrenin üstünde', wave: function (h) { return 'dalga ' + h + ' metre'; },
    bolt: 'yakında şimşek var', sight: 'şamandıralar görülmüyor', life: 'denizanası istilası ya da yüksek kirlilik var',
    verdict: { yesil: 'Yeşil', sari: 'Sarı', kirmizi: 'Kırmızı' },
    advice: {
      yesil: 'Seçtiğiniz koşullarda sınır aşılmıyor. Dikkatle devam edin ve seans boyunca yeniden kontrol edin.',
      sari: 'Ek önlem alın, erteleyin ya da iptal edin. Çıkacaksanız tekne tutucu ve güvenlik botu sayısını artırın.',
      kirmizi: 'Denize çıkmayın. Kara antrenmanına geçin.'
    },
    why: 'Nedeni: ',
    lap: ['Az bindirme. Çekiş kısa kalır. İç kolu uzatın ya da span’i daraltın.',
      'Modern büyük palalı ayarlarda yaygın aralık (14–18 cm).',
      'FISA el kitabının önerdiği aralık (18–22 cm).',
      'Fazla bindirme. Eller çarpışır. İç kolu kısaltın ya da span’i büyütün.'],
    newsAt: ' Son kontrol: ', noNews: 'Başlıklar yüklenemedi. Daha sonra yeniden deneyin.',
    rate: '/dk', sec: ' sn',
    stroke: function (d, a, b) { return 'Çekiş başına ' + d + ' m. Aynı hızla 500 m ' + a + ', 1000 m ' + b + ' sürer.'; }
  };
  var tr = function (n, d) { return n.toLocaleString(EN ? 'en-GB' : 'tr-TR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };
  // saniyeyi 1:45,3 biçimine çevirir
  function clock(s, d) {
    var k = Math.pow(10, d), t = Math.round(s * k), m = Math.floor(t / (60 * k)), r = (t - m * 60 * k) / k;
    return m + ':' + (r < 10 ? '0' : '') + tr(r, d);
  }
  function press(list, on) { list.forEach(function (b) { b.setAttribute('aria-pressed', String(b === on)); }); }

  /* Mobil menü */
  var menu = $('.menu'), nav = $('.nav');
  if (menu) {
    var setMenu = function (o) { nav.classList.toggle('open', o); menu.setAttribute('aria-expanded', String(o)); menu.textContent = o ? T.close : T.menu; };
    menu.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); }
    });
  }

  /* Dil değişince sayfadaki aynı bölümde kal */
  $$('.lang a:not([aria-current])').forEach(function (a) {
    a.addEventListener('click', function () { a.hash = location.hash; });
  });

  /* Haberler: assets/haberler.js içindeki başlıklar (otomasyon/haber_topla.py yeniler) */
  var haber = window.KULVAR_HABER;
  var gun = function (t) { return new Date(t).toLocaleDateString(EN ? 'en-GB' : 'tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); };
  $$('[data-haber]').forEach(function (ul) {
    var adet = {};
    var hepsi = (haber ? haber.haberler : []).filter(function (h) {
      return h.dil === ul.dataset.haber && (!ul.dataset.brans || h.brans === ul.dataset.brans);
    }).sort(function (a, b) { return a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : 0; });
    // Türkçe sayfanın dünya sütununda iki kaynağa eşit yer ver
    if (!EN && ul.dataset.haber === 'en') hepsi = hepsi.filter(function (h) { return (adet[h.kaynak] = (adet[h.kaynak] || 0) + 1) <= 3; });
    hepsi.slice(0, 6).forEach(function (h) {
      var li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('small');
      a.href = h.url; a.textContent = h.baslik; a.lang = h.dil;
      s.textContent = h.kaynak + ', ' + gun(h.tarih + 'T12:00:00Z');
      li.appendChild(a); li.appendChild(s); ul.appendChild(li);
    });
    if (!hepsi.length) ul.appendChild(document.createElement('li')).textContent = T.noNews;
  });
  if (haber && $('#haber-not')) $('#haber-not').appendChild(document.createTextNode(T.newsAt + gun(haber.guncelleme) + '.'));

  /* Ana sayfa yarışı: her tekne kendi ortalama hızıyla 500 m gider (değerler 500 m süresi, saniye) */
  var race = $('#race');
  if (race) {
    var DATA = {
      e: { k4: 77.73, sekiz: 317.75 / 4, k1: 95.04, tek: 390.74 / 4, plaj: 153.82 },
      k: { k4: 88.21, sekiz: 351.88 / 4, k1: 106.19, tek: 427.71 / 4, plaj: 162.70 }
    };
    var SPEED = 8, sex = 'e', raf = 0;
    var lanes = $$('.lane', race), clk = $('#clock'), say = $('#race-say');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)');
    var winTime = function () { return Math.min.apply(null, Object.keys(DATA[sex]).map(function (k) { return DATA[sex][k]; })); };
    var draw = function (t, done) {
      var win = winTime(), gaps = [];
      lanes.forEach(function (l) {
        var s = DATA[sex][l.dataset.boat], m = Math.min(500, 500 * t / s), w = $('.track', l).clientWidth;
        var b = $('.boat', l), x = w * m / 500;
        b.style.transform = 'translateX(' + (x - b.offsetWidth) + 'px)';
        $('.wake', l).style.transform = 'scaleX(' + Math.max(0, (x - b.offsetWidth) / w) + ')';
        l.classList.toggle('first', done && s === win);
        $('.res', l).textContent = done ? (s === win ? T.first : tr(500 - m, 500 - m < 10 ? 1 : 0) + T.behind) : tr(m) + ' m';
        if (done) gaps.push($('b', l).textContent + ': ' + $('.res', l).textContent);
      });
      clk.textContent = clock(t, 1);
      if (done) say.textContent = gaps.join(', ');
    };
    var run = function () {
      cancelAnimationFrame(raf);
      var end = winTime();
      if (still.matches) { draw(end, true); return; }
      var t0 = null;
      var step = function (now) {
        if (t0 === null) t0 = now;
        var t = (now - t0) / 1000 * SPEED;
        if (t >= end) { raf = 0; draw(end, true); return; }
        draw(t, false);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    $$('#sex button').forEach(function (b, i, all) {
      b.addEventListener('click', function () { sex = b.dataset.sex; press(all, b); run(); });
    });
    $('#again').addEventListener('click', run);
    window.addEventListener('resize', function () { if (!raf) draw(winTime(), true); });
    draw(winTime(), true);
    run();
  }

  /* LA28 geri sayımı */
  var cd = $('#days');
  if (cd) {
    var n = Math.ceil((Date.UTC(2028, 6, 14) - Date.now()) / 864e5);
    if (n > 0) cd.textContent = tr(n); else $('#days-wrap').hidden = true;
  }

  /* Adım adım anlatımlar: düğme, ilgili paneli ve çizimdeki parçayı açar */
  $$('[data-steps]').forEach(function (box) {
    var btns = $$('.steps button', box), panels = $$('[data-panel]', box), paths = $$('[data-path]', box);
    btns.forEach(function (b, i) {
      b.addEventListener('click', function () {
        press(btns, b);
        panels.forEach(function (p, j) { p.hidden = j !== i; });
        paths.forEach(function (p) { p.classList.toggle('on', +p.dataset.path === i); });
      });
    });
    panels.forEach(function (p, j) { p.hidden = j !== 0; });
  });

  /* Belirti seçici */
  $$('[data-pick]').forEach(function (box) {
    var sel = $('select', box), rows = $$('[data-row]', box);
    var upd = function () { rows.forEach(function (r, i) { r.hidden = i !== sel.selectedIndex; }); };
    sel.addEventListener('change', upd);
    upd();
  });

  /* Hesaplayıcılar */
  function live(id, fn) {
    var f = $(id);
    if (!f) return;
    f.addEventListener('submit', function (e) { e.preventDefault(); });
    f.addEventListener('input', fn);
    fn();
  }
  var val = function (id) { return +$(id).value; };

  live('form#hava', function () {
    var w = val('#ruzgar'), h = val('#dalga'), red = [], yel = [];
    $('#ruzgar-o').textContent = w + ' Bf';
    $('#dalga-o').textContent = tr(h, 1) + ' m';
    if (w >= 6) red.push(T.wind(w)); else if (w >= 4) yel.push(T.wind(w));
    if (h > 1) red.push(T.over); else if (h >= 0.5) yel.push(T.wave(tr(h, 1)));
    if ($('#simsek').checked) red.push(T.bolt);
    if ($('#gorus').checked) red.push(T.sight);
    if ($('#canli').checked) red.push(T.life);
    var v = red.length ? 'kirmizi' : yel.length ? 'sari' : 'yesil';
    $('#karar').dataset.v = v;
    $('#karar-b').textContent = T.verdict[v];
    $('#karar-p').textContent = T.advice[v];
    $('#karar-n').textContent = (red.length || yel.length) ? T.why + (red.length ? red : yel).join(', ') + '.' : '';
  });

  live('form#bolge', function () {
    var map = val('#map');
    $('#map-o').textContent = map + ' W';
    $$('#bolge-t tr').forEach(function (r) {
      var p = map * r.dataset.p / 100;
      r.cells[2].textContent = tr(p) + ' W';
      r.cells[3].textContent = clock(500 * Math.pow(2.8 / p, 1 / 3), 1);
    });
  });

  live('form#rig', function () {
    var sp = val('#span'), ic = val('#ickol'), o = 2 * ic - sp;
    $('#span-o').textContent = tr(sp, 1) + ' cm';
    $('#ickol-o').textContent = tr(ic, 1) + ' cm';
    $('#bind').textContent = tr(o, 1) + ' cm';
    $('#bind-p').textContent = T.lap[o < 14 ? 0 : o < 18 ? 1 : o <= 22 ? 2 : 3];
  });

  live('form#cekis', function () {
    var n = val('#sayi'), t = val('#tempo-r'), s = 60 * n / t;
    $('#sayi-o').textContent = n;
    $('#tempo-r-o').textContent = t + T.rate;
    $('#yuz').textContent = tr(s, 1) + T.sec;
    $('#yuz-p').textContent = T.stroke(tr(100 / n, 2), clock(5 * s, 1), clock(10 * s, 1));
  });
})();
