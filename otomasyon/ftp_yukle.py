"""Siteyi şifreli FTP (FTPS) ile hosting'e yükler. GitHub Actions çalıştırır.

Bilgiler ortam değişkenlerinden okunur, dosyaya yazılmaz:
  FTP_SUNUCU, FTP_KULLANICI, FTP_SIFRE   (GitHub'daki gizli alanlar)
  FTP_SERTIFIKA_ADI                      (sertifikanın kayıtlı olduğu sunucu adı; adres IP ya da alan adıysa gerekir)
  FTP_KLASOR                             (isteğe bağlı; boşsa site klasörü kendiliğinden bulunur)
Sunucudaki hiçbir dosya silinmez; yalnızca sitenin dosyaları yazılır.
"""
import ftplib, os, pathlib, ssl, sys, time

KOK = pathlib.Path(__file__).resolve().parent.parent
UZANTI = {".html", ".css", ".js"}
ADAYLAR = ["public_html", "httpdocs", "wwwroot", "www"]


class FTPS(ftplib.FTP_TLS):
    """Veri kanalında aynı TLS oturumunu kullanır; birçok sunucu bunu şart koşar."""
    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(conn, server_hostname=self.host, session=self.sock.session)
        return conn, size


def dosyalar():
    hepsi = [p for p in KOK.rglob("*") if p.suffix in UZANTI and p.relative_to(KOK).parts[0] in {"assets", "en"}]
    hepsi += KOK.glob("*.html")
    # önce stil ve betikler, sonra sayfalar
    return sorted(hepsi, key=lambda p: (p.suffix == ".html", p.as_posix()))


def klasor_sec(ftp):
    istenen = os.environ.get("FTP_KLASOR", "").strip()
    if istenen:
        ftp.cwd(istenen)
        return
    for ad in ADAYLAR:
        try:
            ftp.cwd(ad)
            return
        except ftplib.error_perm:
            pass
    adlar = [a.rsplit("/", 1)[-1] for a in ftp.nlst()]
    if {"index.html", "cgi-bin"} & set(adlar):
        return   # FTP hesabı doğrudan site klasöründe açılıyor
    icerik = ", ".join(adlar[:20]) or "(boş)"
    sys.exit(f"::error::Site klasörü bulunamadı. Girişte görünenler: {icerik}. FTP_KLASOR değişkenini tanımlayın.")


def main():
    sunucu, kullanici, sifre = (os.environ.get(k, "").strip() for k in ("FTP_SUNUCU", "FTP_KULLANICI", "FTP_SIFRE"))
    eksik = [k for k, v in (("FTP_SUNUCU", sunucu), ("FTP_KULLANICI", kullanici), ("FTP_SIFRE", sifre)) if not v]
    if not kullanici and not sifre:
        print("::notice::FTP bilgileri henüz girilmemiş, hosting'e yükleme atlandı.")
        return
    if eksik:
        sys.exit("::error::Eksik gizli alan: " + ", ".join(eksik))
    sunucu = sunucu.split("://")[-1].strip("/")
    sunucu, _, kapi = sunucu.partition(":")

    ayar = ssl.create_default_context()
    ayar.maximum_version = ssl.TLSVersion.TLSv1_2   # veri kanalında oturum paylaşımı için
    sertifika_adi = os.environ.get("FTP_SERTIFIKA_ADI", "").strip() or sunucu
    try:
        # sunucu ara sıra yanıt vermiyor: bağlantı zaman aşımında üç kez, artan aralıklarla denenir
        for deneme in range(3):
            ftp = FTPS(context=ayar, timeout=60, encoding="utf-8")
            try:
                ftp.connect(sunucu, int(kapi or 21))
                break
            except (TimeoutError, ConnectionError) as e:
                if deneme == 2:
                    raise
                print(f"Bağlantı denemesi {deneme + 1} olmadı ({type(e).__name__}), {30 * (deneme + 1)} sn sonra yeniden.")
                time.sleep(30 * (deneme + 1))
        ftp.host = sertifika_adi   # bundan sonra sertifika bu ada göre doğrulanır
        ftp.auth()   # şifre ancak bağlantı şifrelendikten sonra gider
        ftp.login(kullanici, sifre)
        ftp.prot_p()
    except ssl.SSLCertVerificationError as e:
        sys.exit(f"::error::Sunucunun güvenlik sertifikası bu adla eşleşmiyor: {e.verify_message}")
    except ftplib.error_perm as e:
        sys.exit(f"::error::Sunucu girişi reddetti: {e}")
    except OSError as e:
        sys.exit(f"::error::Sunucuya bağlanılamadı: {type(e).__name__}: {e}")

    klasor_sec(ftp)
    kok = ftp.pwd()
    for p in dosyalar():
        yol = p.relative_to(KOK)
        ftp.cwd(kok)
        for parca in yol.parts[:-1]:
            try:
                ftp.cwd(parca)
            except ftplib.error_perm:
                ftp.mkd(parca)
                ftp.cwd(parca)
        with p.open("rb") as f:
            ftp.storbinary("STOR " + yol.name, f)
        print("yüklendi:", yol.as_posix())
    ftp.quit()
    print(f"::notice::Site hosting'e yüklendi ({kok}).")


if __name__ == "__main__":
    main()
