"""Kürek ve kano haber başlıklarını toplar, assets/haberler.js dosyasına yazar.

Çalıştırma: python otomasyon/haber_topla.py   (ek kurulum gerekmez, Python 3.9+)
Yalnızca başlık, tarih ve kaynağın bağlantısı alınır; haber metni ve görsel kopyalanmaz.
Bir kaynak yanıt vermezse o kaynağın önceki haberleri korunur.
"""
import datetime as dt, html, json, pathlib, re, sys, urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlparse

DOSYA = pathlib.Path(__file__).resolve().parent.parent / "assets" / "haberler.js"
BAS = "window.KULVAR_HABER="
EN_COK = 15   # kaynak başına saklanan haber
SIMDI = dt.datetime.now(dt.timezone.utc)
AY_TR = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"]
AY_EN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]


def indir(url):
    istek = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; KulvarHaber/1.0)"})
    with urllib.request.urlopen(istek, timeout=40) as y:
        return y.read()


def temiz(s):
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def tarih_tr(s):
    m = re.search(r"(\d{1,2})\s+(\w+)\s+(\d{4})", s)
    return dt.date(int(m[3]), AY_TR.index(m[2].replace("İ", "i").lower()) + 1, int(m[1])).isoformat()


def tarih_en(s):
    """'17 hours ago', '3 days ago', 'Dec 4' ya da 'Dec 4, 2025'"""
    s = s.lower().strip()
    m = re.match(r"(\d+|an?)\s+(minute|hour|day|week)s?\s+ago", s)
    if m:
        n = int(m[1]) if m[1].isdigit() else 1
        return (SIMDI - dt.timedelta(**{m[2] + "s": n})).date().isoformat()
    if s in ("yesterday", "just now", "today"):
        return (SIMDI - dt.timedelta(days=s == "yesterday")).date().isoformat()
    m = re.match(r"([a-z]{3})[a-z]*\s+(\d{1,2})(?:,?\s+(\d{4}))?", s)
    g = dt.date(int(m[3] or SIMDI.year), AY_EN.index(m[1]) + 1, int(m[2]))
    if not m[3] and g > SIMDI.date() + dt.timedelta(days=1):
        g = g.replace(year=g.year - 1)
    return g.isoformat()


def rss(url):
    for i in ET.fromstring(indir(url)).iter("item"):
        yield i.findtext("title"), i.findtext("link"), parsedate_to_datetime(i.findtext("pubDate")).date().isoformat()


def desen(url, kalip, tarih):
    s = indir(url).decode("utf-8", "replace")
    for m in re.finditer(kalip, s, re.S):
        yield m["b"], urljoin(url, html.unescape(m["u"])), tarih(temiz(m["t"]))


def kano_tkf():
    """Kano Federasyonu: güncel haberler ana sayfadaki manşette, eski haber sayfası seyrek güncelleniyor.
    İki sayfa da okunur, biri bozulursa diğeri yeter."""
    sayfalar = [
        ("https://kano.org.tr/", r'<small class="d-none">(?P<t>[^<]+)</small>\s*<h2 class="h4"><a href="(?P<u>[^"]+)">(?P<b>.*?)</a></h2>'),
        ("https://kano.org.tr/guncel-haberler", r'<h2 class="h5"><a[^>]*href="(?P<u>[^"]+)">(?P<b>.*?)</a></h2>\s*<p[^>]*>(?P<t>.*?)</p>'),
    ]
    goruldu, hata = set(), None
    for url, kalip in sayfalar:
        try:
            for b, u, t in desen(url, kalip, tarih_tr):
                if u not in goruldu:
                    goruldu.add(u)
                    yield b, u, t
        except Exception as e:
            hata = e
    if not goruldu and hata:
        raise hata


TKF = "https://www.tkf.gov.tr/tr/"
KAYNAKLAR = [
    # ad, dil, branş, izin verilen alan adı, haberleri getiren işlev
    ("World Rowing", "en", "kurek", "worldrowing.com", lambda: rss("https://worldrowing.com/feed/")),
    ("Paddle Worldwide", "en", "kano", "paddleworldwide.com", lambda: desen("https://paddleworldwide.com/news",
        r'<a\b[^>]*href="(?P<u>/news/[^"]+)"(?:(?!</a>).)*?<h3\b[^>]*>(?P<b>(?:(?!</a>).)*?)</h3>\s*<p\b[^>]*>(?P<t>[^<]+)</p>', tarih_en)),
    ("Türkiye Kürek Federasyonu", "tr", "kurek", "tkf.gov.tr", lambda: [
        *desen(TKF + "haberler", r'<article class="news-item">\s*<a href="(?P<u>[^"]+)".*?class="news-date">(?P<t>.*?)</div>.*?<h3>(?P<b>.*?)</h3>', tarih_tr),
        *desen(TKF + "duyurular", r'class="announcement-date">(?P<t>.*?)</div>.*?<h3 class="announcement-title">\s*<a[^>]*href="(?P<u>[^"]+)"[^>]*>(?P<b>.*?)</a>', tarih_tr)]),
    ("Türkiye Kano Federasyonu", "tr", "kano", "kano.org.tr", lambda: kano_tkf()),
]


def main():
    eski = []
    if DOSYA.exists():
        eski = json.loads(DOSYA.read_text(encoding="utf-8").split(BAS, 1)[1].rstrip().rstrip(";"))["haberler"]
    sonuc, basarili = [], 0
    for ad, dil, brans, alan, getir in KAYNAKLAR:
        onceki = {h["url"]: h for h in eski if h["kaynak"] == ad}
        yeni = {}
        try:
            for baslik, url, tarih in getir():
                baslik, p = temiz(baslik or ""), urlparse(url or "")
                sunucu = p.hostname or ""
                if not baslik or p.scheme != "https" or not (sunucu == alan or sunucu.endswith("." + alan)):
                    continue
                # ilk görüldüğü tarih korunur: "3 days ago" gibi tarihler kaymasın
                yeni[url] = {"baslik": baslik[:220], "url": url, "tarih": onceki.get(url, {}).get("tarih", tarih),
                             "kaynak": ad, "dil": dil, "brans": brans}
            if not yeni:
                raise ValueError("sayfada haber bulunamadı, sayfa yapısı değişmiş olabilir")
            basarili += 1
            print(f"{ad}: {len(yeni)} haber, {len(yeni.keys() - onceki.keys())} yeni")
        except Exception as e:
            print(f"::warning::{ad} alınamadı: {type(e).__name__}: {e}")
        hepsi = {**onceki, **yeni}
        sonuc += sorted(hepsi.values(), key=lambda h: h["tarih"], reverse=True)[:EN_COK]
    if not basarili:
        sys.exit("Hiçbir kaynağa ulaşılamadı, dosya değiştirilmedi.")
    veri = {"guncelleme": SIMDI.strftime("%Y-%m-%dT%H:%M:%SZ"), "haberler": sonuc}
    metin = json.dumps(veri, ensure_ascii=False, indent=1).replace("<", "\\u003c")
    DOSYA.write_text("// Bu dosyayı otomasyon/haber_topla.py yazar, elle değiştirmeyin.\n" + BAS + metin + ";\n", encoding="utf-8", newline="\n")
    # tarayıcılar dosyayı bir hafta saklıyor: sayfadaki bağlantıya sürüm ekleyerek yenisini almalarını sağla
    surum = SIMDI.strftime("%Y%m%d%H%M")
    for sayfa in (DOSYA.parent.parent / "index.html", DOSYA.parent.parent / "en" / "index.html"):
        html = sayfa.read_bytes().decode("utf-8")
        yeni_html = re.sub(r'haberler\.js(\?v=\d+)?"', f'haberler.js?v={surum}"', html)
        if yeni_html != html:
            sayfa.write_bytes(yeni_html.encode("utf-8"))


if __name__ == "__main__":
    main()
