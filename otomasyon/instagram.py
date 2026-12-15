"""Kulvar Instagram paylaşımları.

  python3 otomasyon/instagram.py hazirla   yeni haber ya da bilgi kartı için görsel üretir (ig/)
  python3 otomasyon/instagram.py paylas    bekleyen gönderileri Instagram'a gönderir
  python3 otomasyon/instagram.py ornek K   paylaşmadan K klasörüne örnek görseller çizer

Durum otomasyon/instagram_durum.json dosyasında tutulur. Paylaşım anahtarı
INSTAGRAM_TOKEN gizli bilgisinden gelir; 60 günlük süresi dolmasın diye haftada
bir yenilenir ve yenisi INSTAGRAM_KILIT ile şifrelenip bu dosyada saklanır.
"""
import base64, datetime as dt, hashlib, hmac, json, os, pathlib, re, sys, textwrap, time
import urllib.error, urllib.parse, urllib.request

KOK = pathlib.Path(__file__).resolve().parent.parent
DURUM = KOK / 'otomasyon' / 'instagram_durum.json'
IG = KOK / 'ig'
GORSEL_ADRES = 'https://glufsky-sys.github.io/kulvar/ig/'
API = 'https://graph.instagram.com'          # Instagram girişi anahtarları (IGAA...)
API_FB = 'https://graph.facebook.com/v27.0'  # Unified giriş (sistem kullanıcısı) anahtarları
GUNLUK_SINIR = 2
REELS = True                      # her gönderi bir de kısa video (Reels) olarak paylaşılır
BILGI_GUNLERI = (1, 3, 5)          # salı, perşembe, cumartesi
HABER_YASI = 4                     # bu kadar günden eski haber paylaşılmaz
AYLAR = 'Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split()
MONTHS = 'January February March April May June July August September October November December'.split()


def tarih_yaz(t, dil):
    return f"{t.day} {(MONTHS if dil == 'en' else AYLAR)[t.month - 1]} {t.year}"


def bugun():
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=3)).date()


def uyar(m):
    print(f'::warning::{m}')


def durum_oku():
    if DURUM.exists():
        return json.loads(DURUM.read_text(encoding='utf-8'))
    return {}


def durum_yaz(d):
    DURUM.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def haberler():
    s = (KOK / 'assets' / 'haberler.js').read_text(encoding='utf-8')
    return json.loads(s[s.index('{'):s.rindex('}') + 1])['haberler']


# ---------- görseller ----------
RENK = {'ink': '#08283b', 'ink2': '#3c5766', 'paper': '#ffffff', 'mist': '#e8f1f2',
        'water': '#0b647c', 'deep': '#084c5f', 'lake': '#1c5646', 'buoy': '#ff6f32', 'buoy2': '#ffd447'}
G, Y = 1080, 1350


def yazi(ad, boy, agirlik):
    from PIL import ImageFont
    f = ImageFont.truetype(str(KOK / 'otomasyon' / 'fontlar' / ad), boy)
    f.set_variation_by_axes([agirlik])
    return f


def sar(ciz, metin, font, genislik):
    satirlar = []
    for paragraf in metin.split('\n'):
        kelimeler, satir = paragraf.split(), ''
        for k in kelimeler:
            dene = (satir + ' ' + k).strip()
            if ciz.textlength(dene, font=font) <= genislik or not satir:
                satir = dene
            else:
                satirlar.append(satir)
                satir = k
        satirlar.append(satir)
    return satirlar


def sigdir(ciz, metin, ad, agirlik, genislik, yukseklik, buyuk, kucuk, aralik):
    for boy in range(buyuk, kucuk - 1, -4):
        f = yazi(ad, boy, agirlik)
        s = sar(ciz, metin, f, genislik)
        if len(s) * boy * aralik <= yukseklik and all(ciz.textlength(x, font=f) <= genislik for x in s):
            return f, s, boy
    f = yazi(ad, kucuk, agirlik)
    return f, sar(ciz, metin, f, genislik), kucuk


def marka(ciz, x, y, acik):
    """Sitedeki logo: kulvar ipi ve turuncu tekne."""
    ip = RENK['paper'] if acik else RENK['water']
    for yy in (y, y + 48):
        for xx in range(x, x + 120, 22):
            ciz.rectangle([xx, yy, xx + 8, yy + 7], fill=ip)
    ciz.polygon([(x + 10, y + 27), (x + 60, y + 12), (x + 110, y + 27), (x + 60, y + 42)], fill=RENK['buoy'])
    ciz.text((x + 140, y - 10), 'Kulvar', font=yazi('SofiaSansExtraCondensed.ttf', 76, 800),
             fill=RENK['paper'] if acik else RENK['ink'])


def kulvar_ipi(ciz, y, renk):
    for i, xx in enumerate(range(0, G, 36)):
        ciz.ellipse([xx + 4, y, xx + 28, y + 24], fill=RENK['buoy'] if i % 6 == 0 else renk)


def haber_gorseli(h, yol):
    from PIL import Image, ImageDraw
    zemin = RENK['water'] if h['brans'] == 'kurek' else RENK['lake']
    im = Image.new('RGB', (G, Y), zemin)
    c = ImageDraw.Draw(im)
    marka(c, 80, 96, True)
    if h['dil'] == 'en':
        etiket = 'World ' + ('rowing' if h['brans'] == 'kurek' else 'canoe') + ' news'
    else:
        etiket = 'Türkiye' + (' kürek' if h['brans'] == 'kurek' else ' kano') + ' haberi'
    fe = yazi('SofiaSans.ttf', 38, 700)
    w = c.textlength(etiket, font=fe)
    c.rounded_rectangle([80, 250, 80 + w + 56, 314], radius=32, fill=RENK['buoy'])
    c.text((108, 258), etiket, font=fe, fill=RENK['ink'])
    f, satirlar, boy = sigdir(c, h['baslik'], 'SofiaSansExtraCondensed.ttf', 800, G - 160, 640, 132, 72, 1.0)
    y = 380
    for s in satirlar:
        c.text((80, y), s, font=f, fill=RENK['paper'])
        y += int(boy * 1.0)
    t = dt.date.fromisoformat(h['tarih'])
    alt = f"{h['kaynak']}, {tarih_yaz(t, h['dil'])}"
    c.text((80, y + 34), alt, font=yazi('SofiaSans.ttf', 40, 600), fill=RENK['mist'])
    kulvar_ipi(c, Y - 210, RENK['paper'])
    c.text((80, Y - 140), 'News link: kulvar.org' if h['dil'] == 'en' else 'Haberin bağlantısı: kulvar.org', font=yazi('SofiaSans.ttf', 42, 700), fill=RENK['paper'])
    im.save(yol, 'JPEG', quality=90, optimize=True)


def bilgi_gorseli(k, yol, dil='tr'):
    kaynak_etiket = 'Source: ' if dil == 'en' else 'Kaynak: '
    k = k.get('en', k) if dil == 'en' else k
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (G, Y), RENK['paper'])
    c = ImageDraw.Draw(im)
    c.rectangle([0, 0, G, 300], fill=RENK['mist'])
    marka(c, 80, 96, False)
    fe = yazi('SofiaSans.ttf', 38, 700)
    w = c.textlength(k['ust'], font=fe)
    c.rounded_rectangle([80, 214, 80 + w + 56, 278], radius=32, fill=RENK['ink'])
    c.text((108, 222), k['ust'], font=fe, fill=RENK['paper'])
    f, satirlar, boy = sigdir(c, k['baslik'], 'SofiaSansExtraCondensed.ttf', 800, G - 160, 400, 124, 76, 0.98)
    y = 350
    for s in satirlar:
        c.text((80, y), s, font=f, fill=RENK['ink'])
        y += int(boy * 0.98)
    y += 36
    c.rectangle([80, y, 200, y + 10], fill=RENK['buoy'])
    y += 50
    fm, sm, bm = sigdir(c, k['metin'], 'SofiaSans.ttf', 450, G - 160, Y - 250 - y, 50, 34, 1.4)
    for s in sm:
        c.text((80, y), s, font=fm, fill=RENK['ink2'])
        y += int(bm * 1.4)
    kulvar_ipi(c, Y - 200, RENK['water'])
    c.text((80, Y - 130), kaynak_etiket + k['kaynak'], font=yazi('SofiaSans.ttf', 34, 600), fill=RENK['ink2'])
    c.text((G - 80, Y - 130), 'kulvar.org', font=yazi('SofiaSans.ttf', 34, 800), fill=RENK['water'], anchor='ra')
    im.save(yol, 'JPEG', quality=90, optimize=True)


def video_yap(gorsel, video, zemin):
    """Kartı 9:16 bir zemine yerleştirip 8 saniyelik, sessiz ses izli, hafif yakınlaşan bir video yapar."""
    import subprocess, imageio_ffmpeg
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    sure, fps = 8, 30
    kare = sure * fps
    filtre = (f"[0:v]scale=1080:1350:out_range=tv,pad=1080:1920:0:285:color={zemin},"
              f"scale=2160:3840,zoompan=z='1+0.06*on/{kare}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
              f":d=1:s=1080x1920:fps={fps},fade=t=in:st=0:d=0.4,fade=t=out:st={sure - 0.5}:d=0.5,format=yuv420p[v]")
    subprocess.run([ff, '-y', '-loglevel', 'error', '-loop', '1', '-framerate', str(fps), '-i', str(gorsel),
                    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-filter_complex', filtre,
                    '-map', '[v]', '-map', '1:a', '-t', str(sure), '-c:v', 'libx264', '-profile:v', 'high',
                    '-preset', 'medium', '-crf', '23', '-g', str(fps * 2), '-r', str(fps),
                    '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', str(video)], check=True)


def haber_metni(h):
    t = dt.date.fromisoformat(h['tarih'])
    if h['dil'] == 'en':
        etiket = '#rowing #worldrowing' if h['brans'] == 'kurek' else '#canoe #canoesprint #paddling'
        return (f"{h['baslik']}\n\n{h['kaynak']}, {tarih_yaz(t, 'en')}. "
                f"The link to the story is in the News section of kulvar.org (link in bio).\n\n{etiket}")
    dil = '' if h['dil'] == 'tr' else ' (İngilizce)'
    etiket = '#kürek #rowing' if h['brans'] == 'kurek' else '#kano #canoesprint'
    return (f"{h['baslik']}\n\n{h['kaynak']}{dil}, {t.day} {AYLAR[t.month - 1]} {t.year}. "
            f"Haberin bağlantısı kulvar.org'daki Haberler bölümünde, profildeki bağlantıdan ulaşabilirsiniz.\n\n{etiket}")


def bilgi_metni(k, dil='tr'):
    if dil == 'en':
        k = k.get('en', k)
        return f"{k['baslik']}\n\n{k['metin']}\n\nSource: {k['kaynak']}. More at kulvar.org.\n\n{k['etiket']}"
    return f"{k['baslik']}\n\n{k['metin']}\n\nKaynak: {k['kaynak']}. Daha fazlası kulvar.org'da.\n\n{k['etiket']}"


def kisalt(url):
    return hashlib.sha1(url.encode()).hexdigest()[:10]


def video_ekle(oge, zemin):
    if not REELS:
        return
    ad = oge['gorsel'][:-4] + '.mp4'
    try:
        video_yap(IG / oge['gorsel'], IG / ad, zemin)
        oge['video'] = ad
        print('Reels videosu hazır:', ad)
    except Exception as e:      # video olmazsa görsel yine paylaşılır
        uyar(f'Reels videosu yapılamadı: {type(e).__name__}: {e}')


def hazirla():
    d = durum_oku()
    liste = haberler()
    if 'goruldu' not in d:
        # ilk çalışma: eldeki haberler eski sayılır, yalnızca bundan sonrakiler paylaşılır
        d.update(goruldu=[kisalt(h['url']) for h in liste], bekleyen=[], paylasilan=[], bilgi_sira=0, gunluk={})
        durum_yaz(d)
        print('İlk çalışma: mevcut haberler işaretlendi.')
        return
    gun = bugun().isoformat()
    sayac = d['gunluk'].get(gun, 0) + len(d['bekleyen'])
    goruldu = set(d['goruldu'])
    yeni = [h for h in liste if kisalt(h['url']) not in goruldu]
    for h in yeni:
        d['goruldu'].append(kisalt(h['url']))
    taze = [h for h in yeni if (bugun() - dt.date.fromisoformat(h['tarih'])).days <= HABER_YASI]
    taze.sort(key=lambda h: h['tarih'], reverse=True)
    # gönderiler sırayla bir İngilizce, bir Türkçe; sıradaki dilde haber yoksa öteki dildeki paylaşılır
    istenen = d.get('sonraki_dil', 'en')
    taze.sort(key=lambda h: h['dil'] != istenen)
    IG.mkdir(exist_ok=True)
    if taze and sayac < GUNLUK_SINIR:
        h = taze[0]
        d['sonraki_dil'] = 'tr' if h['dil'] == 'en' else 'en'
        ad = f"{gun}-h-{kisalt(h['url'])}.jpg"
        haber_gorseli(h, IG / ad)
        oge = {'gorsel': ad, 'metin': haber_metni(h), 'tur': 'haber', 'tarih': gun}
        video_ekle(oge, RENK['water'] if h['brans'] == 'kurek' else RENK['lake'])
        d['bekleyen'].append(oge)
        print('Haber kartı hazır:', ad)
    elif (bugun().weekday() in BILGI_GUNLERI and sayac < GUNLUK_SINIR
          and d.get('son_bilgi') != gun):
        kartlar = json.loads((KOK / 'otomasyon' / 'bilgi_kartlari.json').read_text(encoding='utf-8'))
        k = kartlar[d['bilgi_sira'] % len(kartlar)]
        ad = f"{gun}-b-{d['bilgi_sira'] % len(kartlar):02d}-{istenen}.jpg"
        bilgi_gorseli(k, IG / ad, istenen)
        oge = {'gorsel': ad, 'metin': bilgi_metni(k, istenen), 'tur': 'bilgi', 'tarih': gun}
        video_ekle(oge, RENK['mist'])
        d['bekleyen'].append(oge)
        d['sonraki_dil'] = 'tr' if istenen == 'en' else 'en'
        d['bilgi_sira'] += 1
        d['son_bilgi'] = gun
        print('Bilgi kartı hazır:', ad)
    else:
        print('Paylaşılacak yeni bir şey yok.')
    d['goruldu'] = d['goruldu'][-400:]
    # paylaşılan görseller Instagram'a kopyalandığı için 30 gün sonra depodan silinir
    sinir = (bugun() - dt.timedelta(days=30)).isoformat()
    for p in [*IG.glob('*.jpg'), *IG.glob('*.mp4')]:
        if p.name[:10] < sinir and all(p.name not in (b['gorsel'], b.get('video')) for b in d['bekleyen']):
            p.unlink()
    durum_yaz(d)


# ---------- paylaşım ----------
def istek(yol, veri=None, yontem='GET', kok=None):
    url = (kok or API) + yol
    govde = None
    if yontem == 'GET':
        url += '?' + urllib.parse.urlencode(veri or {})
    else:
        govde = urllib.parse.urlencode(veri or {}).encode()
    r = urllib.request.Request(url, data=govde, method=yontem)
    try:
        with urllib.request.urlopen(r, timeout=60) as y:
            return json.load(y)
    except urllib.error.HTTPError as e:
        try:
            hata = json.load(e).get('error', {})
        except Exception:
            hata = {}
        raise RuntimeError(f"Instagram {e.code}: {hata.get('message', 'bilinmeyen hata')} (kod {hata.get('code')})") from None


def anahtar(kilit):
    from cryptography.fernet import Fernet
    k = hashlib.pbkdf2_hmac('sha256', kilit.encode(), b'kulvar-instagram', 300_000)
    return Fernet(base64.urlsafe_b64encode(k))


def token_al(d):
    gizli, kilit = os.environ.get('INSTAGRAM_TOKEN', '').strip(), os.environ.get('INSTAGRAM_KILIT', '').strip()
    if not gizli or len(kilit) < 16:
        raise RuntimeError('INSTAGRAM_TOKEN ya da INSTAGRAM_KILIT (en az 16 karakter) girilmemiş.')
    f = anahtar(kilit)
    iz = hmac.new(kilit.encode(), gizli.encode(), 'sha256').hexdigest()
    if d.get('token_iz') != iz:          # gizli bilgi yeni girilmiş
        tok, d['token_iz'], d['token_sifreli'], d['token_yenileme'] = gizli, iz, None, bugun().isoformat()
    elif d.get('token_sifreli'):
        tok = f.decrypt(d['token_sifreli'].encode()).decode()
    else:
        tok = gizli
    print(f'::add-mask::{tok}')
    son = dt.date.fromisoformat(d.get('token_yenileme') or '2000-01-01')
    if tok.startswith('IG') and (bugun() - son).days >= 7:
        try:
            y = istek('/refresh_access_token', {'grant_type': 'ig_refresh_token', 'access_token': tok})
            tok = y['access_token']
            print(f'::add-mask::{tok}')
            d['token_sifreli'] = f.encrypt(tok.encode()).decode()
            d['token_yenileme'] = bugun().isoformat()
            print('Paylaşım anahtarı yenilendi, 60 gün geçerli.')
        except RuntimeError as e:
            uyar(f'Anahtar yenilenemedi: {e}')
    return tok


def gorsel_hazir_mi(url, bekle=420):
    son = time.time() + bekle
    while True:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=30) as y:
                if y.status == 200:
                    return True
        except Exception:
            pass
        if time.time() > son:
            return False
        time.sleep(20)


def yayinla(ben, tok, kok, alanlar, deneme, ara):
    """Kapsayıcı oluşturur, işlenmesini bekler ve yayınlar; yayınlanan medya kimliğini döndürür."""
    kap = istek(f"/{ben['user_id']}/media", {**alanlar, 'access_token': tok}, 'POST', kok)['id']
    for _ in range(deneme):
        s = istek(f'/{kap}', {'fields': 'status_code', 'access_token': tok}, kok=kok).get('status_code')
        if s == 'FINISHED':
            break
        if s in ('ERROR', 'EXPIRED'):
            raise RuntimeError(f'Instagram dosyayı işleyemedi ({s}).')
        time.sleep(ara)
    else:
        raise RuntimeError('Instagram dosyayı zamanında işleyemedi.')
    return istek(f"/{ben['user_id']}/media_publish", {'creation_id': kap, 'access_token': tok}, 'POST', kok)['id']


def paylas():
    d = durum_oku()
    if not d.get('bekleyen'):
        print('Bekleyen gönderi yok.')
        return
    tok = token_al(d)
    durum_yaz(d)
    if tok.startswith('IG'):
        kok = API
        ben = istek('/me', {'fields': 'user_id,username', 'access_token': tok})
    else:
        # Unified girişin anahtarı Facebook sunucusunda çalışır, hesap ayrı sorgulanır
        kok = API_FB
        hesaplar = istek('/me/assigned_instagram_accounts', {'fields': 'id,username', 'access_token': tok}, kok=kok).get('data', [])
        if not hesaplar:
            raise RuntimeError('Anahtara bağlı Instagram hesabı bulunamadı.')
        ben = {'user_id': hesaplar[0]['id'], 'username': hesaplar[0].get('username')}
    print('Hesap:', ben.get('username'))
    kalan = []
    gun = bugun().isoformat()
    for b in d['bekleyen']:
        if (bugun() - dt.date.fromisoformat(b['tarih'])).days > 2:
            uyar(f"{b['gorsel']} iki günden eski, paylaşılmadan bırakıldı.")
            continue
        if 'medya' not in b:
            if d['gunluk'].get(gun, 0) >= GUNLUK_SINIR:
                kalan.append(b)
                continue
            url = GORSEL_ADRES + b['gorsel']
            if not gorsel_hazir_mi(url):
                uyar(f'{url} henüz yayında değil, sonraki çalışmada denenecek.')
                kalan.append(b)
                continue
            try:
                b['medya'] = yayinla(ben, tok, kok, {'image_url': url, 'caption': b['metin']}, 20, 6)
            except RuntimeError as e:
                uyar(f"{b['gorsel']} paylaşılamadı: {e}")
                kalan.append(b)
                continue
            d['gunluk'][gun] = d['gunluk'].get(gun, 0) + 1
            d['paylasilan'].append({'gorsel': b['gorsel'], 'tur': b['tur'], 'medya': b['medya'], 'gun': gun})
            print('Paylaşıldı:', b['gorsel'])
        if b.get('video') and 'reel' not in b:
            url = GORSEL_ADRES + b['video']
            try:
                if not gorsel_hazir_mi(url):
                    raise RuntimeError('video henüz yayında değil')
                # görsel gönderi zaten akışta olduğu için Reels yalnızca Reels sekmesinde görünür
                b['reel'] = yayinla(ben, tok, kok, {'media_type': 'REELS', 'video_url': url, 'caption': b['metin'],
                                                    'share_to_feed': 'false', 'thumb_offset': '2000'}, 60, 10)
            except RuntimeError as e:
                uyar(f"{b['video']} Reels olarak paylaşılamadı, sonraki çalışmada denenecek: {e}")
                kalan.append(b)
                continue
            d['paylasilan'].append({'gorsel': b['video'], 'tur': 'reels', 'medya': b['reel'], 'gun': gun})
            print('Reels paylaşıldı:', b['video'])
    d['bekleyen'] = kalan
    d['paylasilan'] = d['paylasilan'][-200:]
    d['gunluk'] = {k: v for k, v in d['gunluk'].items() if k >= (bugun() - dt.timedelta(days=7)).isoformat()}
    durum_yaz(d)


def ornek(klasor):
    k = pathlib.Path(klasor)
    k.mkdir(parents=True, exist_ok=True)
    liste = haberler()
    secim = [next(h for h in liste if h['dil'] == 'tr' and h['brans'] == 'kurek'),
             next(h for h in liste if h['dil'] == 'en' and h['brans'] == 'kano'),
             max(liste, key=lambda h: len(h['baslik']))]
    for i, h in enumerate(secim):
        haber_gorseli(h, k / f'haber-{i + 1}.jpg')
        (k / f'haber-{i + 1}.txt').write_text(haber_metni(h), encoding='utf-8')
    kartlar = json.loads((KOK / 'otomasyon' / 'bilgi_kartlari.json').read_text(encoding='utf-8'))
    for i, kart in enumerate(kartlar):
        for dil in ('tr', 'en'):
            bilgi_gorseli(kart, k / f'bilgi-{i + 1:02d}-{dil}.jpg', dil)
            (k / f'bilgi-{i + 1:02d}-{dil}.txt').write_text(bilgi_metni(kart, dil), encoding='utf-8')


if __name__ == '__main__':
    komut = sys.argv[1] if len(sys.argv) > 1 else ''
    acik = os.environ.get('INSTAGRAM_ACIK')
    if komut in ('hazirla', 'paylas') and acik is not None and \
            acik.strip().casefold() not in ('evet', 'yes', 'true', '1', 'açık', 'acik'):
        print(f'INSTAGRAM_ACIK "evet" değil ({len(acik)} karakter), paylaşım kapalı.')
        sys.exit(0)
    try:
        if komut == 'hazirla':
            hazirla()
        elif komut == 'paylas':
            paylas()
        elif komut == 'ornek':
            ornek(sys.argv[2])
        else:
            sys.exit(__doc__)
    except RuntimeError as e:
        print(f'::error::{e}')
        sys.exit(1)
