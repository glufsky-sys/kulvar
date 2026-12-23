/* Kulvar: hareket efektleri. Kaydırma çubuğu, üst menü gölgesi ve kaydırınca beliren bölümler.
   "Hareketi azalt" ayarı açık olan ziyaretçilerde yalnız kaydırma çubuğu çalışır; içerik hiçbir zaman gizli kalmaz. */
(function () {
  'use strict';
  var root = document.documentElement;
  var top = document.querySelector('.top');

  // sayfanın ne kadarının okunduğunu gösteren ince çubuk
  var bar = document.createElement('div');
  bar.className = 'progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  var busy = false;
  function paint() {
    busy = false;
    var h = root.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0) + ')';
    if (top) top.classList.toggle('scrolled', scrollY > 8);
  }
  addEventListener('scroll', function () { if (!busy) { busy = true; requestAnimationFrame(paint); } }, { passive: true });
  addEventListener('resize', paint);
  paint();

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

  // kaydırınca beliren öğeler; analiz aracı ve ana sayfa yarışı kendi hareketine sahip, onlara dokunulmaz
  var SEL = 'main .head, main .band h2, .find, .guide, .news li, .law, .sources li, .split > *, .tool, .legal-text > *, .toc li, footer .split > *';
  var all = Array.prototype.slice.call(document.querySelectorAll(SEL)).filter(function (el) {
    return !el.closest('.ha-band, #race, .ky, .hero .intro');
  });
  var set = all.filter(function (el) {        // iç içe olanlardan yalnız dıştakini al
    for (var p = el.parentElement; p; p = p.parentElement) if (all.indexOf(p) > -1) return false;
    return true;
  });
  var fold = innerHeight * 0.92;
  set = set.filter(function (el) { return el.getBoundingClientRect().top > fold; });   // ekranda olanlar zaten görünür kalır
  if (!set.length) return;
  root.classList.add('fx');

  var io = new IntersectionObserver(function (list) {
    list.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  var order = new Map();
  set.forEach(function (el) {
    var n = order.get(el.parentElement) || 0;   // aynı kaptaki kardeşler sırayla gelir
    order.set(el.parentElement, n + 1);
    el.style.setProperty('--d', Math.min(n, 5) * 0.08 + 's');
    el.classList.add('rv');
    io.observe(el);
  });

  // yazdırırken ya da bağlantıyla bir bölüme atlanınca her şey görünür olsun
  addEventListener('beforeprint', function () { set.forEach(function (el) { el.classList.add('in'); }); });
})();
