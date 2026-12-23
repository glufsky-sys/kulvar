/* Kulvar: hareket analizinde çekiş raporu (kayak K1, kano C1, kürek).
   Çekiş değerlerini Pace'in sıralamasıyla (tekne, kürek/pala ile su, kuvvet aktarımı) ve koordinasyon kontrol listesiyle yorumlar.
   Analiz motoru (analiz.js) window.HA ile değerleri verir, ha:end / ha:reset / ha:ex olaylarını yayar. */
(() => {
'use strict';
const EN = document.documentElement.lang === 'en';
const L2 = (tr, en) => EN ? en : tr;
const $ = s => document.querySelector(s);
const box = $('#ky'); if (!box) return;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOC = EN ? 'en-GB' : 'tr-TR';
const f = (x, d = 0) => isFinite(x) ? x.toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }) : '–';
const pc = x => EN ? f(x) + '%' : '%' + f(x);
const low = s => s.toLocaleLowerCase(LOC);
const today = () => { const d = new Date(); return [d.getDate(), d.getMonth() + 1, d.getFullYear()].map(x => String(x).padStart(2, '0')).join('.'); };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const median = a => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const lin01 = (x, good, bad) => !isFinite(x) ? NaN : Math.max(0, Math.min(1, (bad - x) / (bad - good)));
const lvlOf = s => s >= 0.85 ? 'iyi' : s >= 0.6 ? 'gelistir' : 'oncelik';

/* ---------- bilgi tabanı: her görünümde dört kontrol, sırası motordaki kontrollerle aynı ---------- */
const ROT_K = { ad: L2('Gövde rotasyonu', 'Trunk rotation'), hedef: () => L2('25° ve üstü', '25° or more'),
  neden: L2('Kayakta itici güç bacaktan başlayıp gövde dönüşüyle palaya aktarılır. Rotasyon azsa çekiş kolla yapılır, yarıçap ve çekiş boyu kısalır.',
    'In kayak the drive starts in the legs and reaches the blade through trunk rotation. With little rotation the stroke is pulled with the arms and both the radius and the length of the stroke shrink.'),
  olasi: L2(['Rotasyonun omuzdan başlatılıp kalçanın sabit kalması', 'Ayak pedalına itişin zayıf ya da tek taraflı olması', 'Torasik (göğüs omurgası) mobilite eksikliği', 'Tempo yükselince çekişin kısalması'],
    ['Rotation started from the shoulders while the hips stay still', 'Weak or one-sided push on the footrest', 'Limited thoracic mobility', 'The stroke shortening as the rate rises']),
  dril: L2(['Kollar kilitli çekiş: dirsekler sabit, yalnız gövde dönüşüyle 6 × 20 çekiş', 'Ayak itişi eşleştirme: çekiş tarafındaki ayakla pedalı it, “ayak–kalça–omuz” sayımı', 'Kara: diz çökerek kablo rotasyonu ve torasik mobilite'],
    ['Locked-arm paddling: elbows fixed, rotation only, 6 × 20 strokes', 'Foot-drive matching: push the footrest with the stroke-side foot, count “foot–hip–shoulder”', 'On land: half-kneeling cable rotation and thoracic mobility']),
  ipucu: L2('Kalçadan dön, kollar sadece tutar.', 'Turn from the hips; the arms only hold.') };
const TOP_EYE = { ad: L2('Üst el yüksekliği', 'Top hand height'), hedef: () => L2('göz hizası (en fazla 8 cm altı)', 'eye level (at most 8 cm below)'),
  neden: L2('Alçak üst el palanın suya dik girmesini engeller; pala yandan süpürür, tekneyi yalpalatır ve yarıçap kısalır.',
    'A low top hand keeps the blade from entering upright: it sweeps out to the side, rocks the boat and shortens the radius.'),
  olasi: L2(['Üst kolun çekiş sırasında bükülüp düşmesi', 'Omuz yorgunluğu ya da omuz mobilitesi kısıtı', 'Sap boyunun sporcuya uygun olmaması (uzun sap üst eli düşürür)'],
    ['The top arm bending and dropping during the stroke', 'Shoulder fatigue or limited shoulder mobility', 'A paddle that is too long for the athlete (a long shaft drops the top hand)']),
  dril: L2(['Göz hizası işareti: sapın üst kısmına bant, bant göz hizasından aşağı inmesin (yarım güç 3 × 2 dk)', 'Ayna ya da kamera önünde yavaş tempo, üst el “pencereden bakış” konumunda', 'Pala boyu ve tutuş genişliğini kontrol et'],
    ['Eye-level marker: tape on the upper shaft that must not drop below the eyes (half pressure, 3 × 2 min)', 'Slow paddling in front of a mirror or camera with the top hand “looking through a window”', 'Check paddle length and grip width']),
  ipucu: L2('Üst el göz hizasında, ileri iter.', 'Top hand at eye level, pushing forward.') };
const SWAY = { ad: L2('Baş ve gövde dengesi', 'Head and trunk balance'), hedef: () => L2('en fazla 4 cm', 'at most 4 cm'),
  neden: L2('Baş ve gövdenin yana salınması teknenin yattığını gösterir. Her yalpalama sürtünmeyi artırır ve palanın temiz yakalamasını bozar.',
    'Head and trunk swaying sideways mean the boat is rolling. Every roll adds drag and spoils a clean catch.'),
  olasi: L2(['Kalçanın çekişle birlikte yana kayması', 'Çekişte ağırlığın pala tarafına yüklenmesi', 'Dar tabanlı teknede denge güveni eksikliği', 'Yorgunlukla core kontrolünün düşmesi'],
    ['Hips sliding sideways with the stroke', 'Body weight loaded onto the blade side', 'Low confidence in a narrow boat', 'Core control fading with fatigue']),
  dril: L2(['Sabit bakış: gözler ufukta bir noktada, baş sabit 4 × 2 dk', 'Denge setleri: palasız ya da yarım palayla tekne dengesi, tek taraflı yavaş çekiş', 'Kara: tek bacak ve denge tahtası üzerinde core çalışması'],
    ['Fixed gaze: eyes on one point on the horizon, head still, 4 × 2 min', 'Balance sets: boat balance without the paddle or with half strokes, slow one-sided paddling', 'On land: single-leg and balance-board core work']),
  ipucu: L2('Baş sabit, tekne düz.', 'Head still, boat flat.') };
const REACH = (kano) => ({ ad: L2('Yakalamada uzanma', 'Reach at the catch'), hedef: h => L2(`boyun %30'u (yaklaşık ${Math.round(h * 0.3)} cm) ve üstü`, `30% of height (about ${Math.round(h * 0.3)} cm) or more`),
  neden: L2('Çekiş boyu yakalamada kazanılır. Kısa uzanma her çekişte mesafe kaybettirir ve aynı hız için tempoyu yükseltir.',
    'Stroke length is won at the catch. A short reach loses distance on every stroke and forces a higher rate for the same speed.'),
  olasi: kano ? L2(['Kalçadan öne eğilmeden yalnız kolla uzanma', 'Diz çöken bacağın teknede yanlış konumda olması', 'Arka zincir ve kalça esnekliği eksikliği', 'Yorgunlukla çekişin kısalması'],
      ['Reaching with the arms without hinging at the hips', 'The kneeling leg placed wrongly in the boat', 'Limited hip and posterior-chain flexibility', 'The stroke shortening with fatigue'])
    : L2(['Rotasyon olmadan yalnız kolla uzanma', 'Palanın ayak hizasına gelmeden suya sokulması', 'Kalça ve hamstring esnekliği eksikliği', 'Yorgunlukla çekişin kısalması'],
      ['Reaching with the arms without rotation', 'Planting the blade before it reaches the feet', 'Limited hip and hamstring flexibility', 'The stroke shortening with fatigue']),
  dril: L2(['Yakalamada 1 sn duraklamalı çekiş: “uzan – dur – kilitle – çek” (6 × 10 çekiş)', kano ? '“Öne sarkıp suya asıl” ipucuyla 20 çekiş yarım güç, 20 çekiş tam güç' : 'Ayak hizasına giriş: pala ucu ayak bileği hizasında suya girsin', 'Kara: kalça menteşesi ve hamstring mobilitesi'],
    ['1 s pause at the catch: “reach – hold – lock – pull” (6 × 10 strokes)', kano ? '20 strokes half pressure and 20 full pressure with the cue “lean out and hang on the blade”' : 'Catch at the feet: the blade tip enters level with the ankles', 'On land: hip hinge and hamstring mobility']),
  ipucu: L2('Uzan, kilitle, sonra çek.', 'Reach, lock, then pull.') });
const EXIT = (kano) => ({ ad: L2('Çıkış zamanlaması', 'Exit timing'), hedef: () => kano ? L2('alt el kalçayı en fazla 5 cm geçsin', 'bottom hand no more than 5 cm past the hip') : L2('çeken el kalçayı en fazla 5 cm geçsin', 'pulling hand no more than 5 cm past the hip'),
  neden: L2('Kalçadan sonra pala suyu yukarı kaldırır; tekne ileri itilmez, aşağı bastırılır ve bir sonraki yakalama gecikir.',
    'Past the hip the blade lifts water: the boat is pressed down instead of driven forward and the next catch is late.'),
  olasi: L2(['Çekişi kolla bitirme alışkanlığı', kano ? 'Düzeltme (dümen) hareketinin geç yapılması' : 'Rotasyonun geç bitmesi', 'Tempo düşünce çekişin uzatılması'],
    ['A habit of finishing the stroke with the arms', kano ? 'Steering (the J correction) done too late' : 'Rotation finishing late', 'Lengthening the stroke at low rates']),
  dril: L2(['“Kalçada çık”: el kalçaya gelince palayı yana çıkar (yarım güç 3 × 1 dk)', 'Kısa çekiş setleri: yalnız ayak–kalça arası', kano ? 'Düzeltmeyi kalçada, kısa ve erken yap' : 'Her 10 çekişte bir video ile geri bildirim'],
    ['“Out at the hip”: lift the blade out sideways as the hand reaches the hip (half pressure, 3 × 1 min)', 'Short-stroke sets: feet to hip only', kano ? 'Make the correction at the hip, short and early' : 'Video feedback every 10 strokes']),
  ipucu: L2('Kalçaya gelince bırak.', 'Let go at the hip.') });

const RULES = {
  kayak: [ROT_K, TOP_EYE,
    { ad: L2('Sağ–sol denge', 'Left–right balance'), hedef: () => L2('çekiş süreleri farkı en fazla %6', 'stroke-time difference at most 6%'),
      neden: L2('İki taraf arasındaki fark burnun bir yana sapmasına yol açar; sporcu dümen ya da ek düzeltmeyle hız kaybeder.', 'A difference between sides turns the bow; the athlete loses speed steering or correcting.'),
      olasi: L2(['Zayıf ya da hâkim olmayan tarafta kısa çekiş', 'Bir tarafta geç çıkış veya acele giriş', 'Pedal ya da oturağın teknede eğri olması', 'Bir taraftaki omuz ya da kalça kısıtlılığı'],
        ['A short stroke on the weaker side', 'A late exit or rushed catch on one side', 'Footrest or seat fitted crooked in the boat', 'Restricted shoulder or hip on one side']),
      dril: L2(['Tek taraflı setler: zayıf tarafa 2:1 oranında çekiş', 'Metronomla sabit tempo, her iki tarafı sayarak (yarım güç)', 'Ekipman: oturak ve pedalın orta hatta olduğunu kontrol et'],
        ['One-sided sets: 2:1 strokes on the weaker side', 'Steady rate with a metronome, counting both sides (half pressure)', 'Equipment: check that the seat and footrest sit on the centre line']),
      ipucu: L2('İki taraf aynı uzunlukta, aynı ritimde.', 'Both sides the same length, the same rhythm.') },
    SWAY],
  'kayak-side': [REACH(false), EXIT(false), TOP_EYE,
    { ad: L2('Bacak çalışması', 'Leg drive'), hedef: () => L2('su fazında diz açısı en az 20° değişsin', 'knee angle changes by at least 20° in the water phase'),
      neden: L2('Kayakta gücün önemli bölümü bacak itişinden gelir. Dizler sabitse kuvvet yalnız kol ve gövdeden üretilir.', 'Much of the power in kayak comes from the legs. With still knees the force comes from the arms and trunk alone.'),
      olasi: L2(['Pedala itişin bilinçli yapılmaması', 'Pedal mesafesinin çok yakın ya da uzak olması', 'Rotasyonun kalçadan başlamaması'],
        ['No deliberate push on the footrest', 'Footrest set too close or too far', 'Rotation not starting from the hips']),
      dril: L2(['Bacak pompası: çekiş tarafı ayakla pedalı it, karşı diz yükselsin (4 × 1 dk)', 'Ergometrede kollar kilitli, yalnız bacak ve kalça ile çekiş', 'Pedal ayarını kontrol et: yakalamada diz hafif bükük olmalı'],
        ['Leg pump: push with the stroke-side foot so the other knee rises (4 × 1 min)', 'On the ergometer: arms locked, pull with legs and hips only', 'Check the footrest: the knee should be slightly bent at the catch']),
      ipucu: L2('Çekiş ayaktan başlar.', 'The stroke starts at the foot.') }],
  kano: [
    { ad: L2('Yakalamada dik sap', 'Vertical shaft at the catch'), hedef: () => L2('dikten sapma en fazla 10°', 'at most 10° off vertical'),
      neden: L2('C1’de sap dikse pala tekneye paralel, tam yüzeyle çeker. Eğik sap palayı tekneden uzaklaştırır, çekiş süpürmeye döner ve tekne döner.', 'In C1 a vertical shaft pulls the whole blade parallel to the boat. A tilted shaft moves the blade away from the boat, turns the pull into a sweep and turns the boat.'),
      olasi: L2(['Üst elin alt elin üstüne gelmemesi', 'Gövdenin pala tarafına sarılmaması', 'Üst omuz mobilitesi kısıtı'], ['The top hand not stacked over the bottom hand', 'The trunk not wrapping towards the blade side', 'Limited top-shoulder mobility']),
      dril: L2(['“Dik çubuk” drili: yakalamada sap dik, üst el alt elin üstünde 2 sn bekle (6 × 10 çekiş)', 'Tekne kenarına yakın giriş: pala teknenin kenarına paralel girsin', 'Yarım güçte ayna ya da kamera geri bildirimi'],
        ['“Vertical pole” drill: shaft upright at the catch, top hand over the bottom hand for 2 s (6 × 10 strokes)', 'Catch close to the hull: the blade enters parallel to the gunwale', 'Mirror or camera feedback at half pressure']),
      ipucu: L2('Üst el alt elin tam üstünde.', 'Top hand straight above the bottom hand.') },
    { ad: L2('Üst elin konumu', 'Top hand position'), hedef: () => L2('yakalamada pala tarafına en az 10 cm dışarıda', 'at least 10 cm out over the blade side at the catch'),
      neden: L2('Üst el suyun üstüne uzanmazsa sap dik olamaz; pala tekneden uzakta girer ve çekiş tekneyi döndürür.', 'If the top hand does not reach out over the water the shaft cannot be upright: the blade enters away from the boat and the pull turns it.'),
      olasi: L2(['Üst omzun pala tarafına itilmemesi (çapraz itiş yok)', 'Gövde rotasyonunun az olması', 'Denge güvensizliği nedeniyle üst elin içeride tutulması'], ['The top shoulder not pushed across to the blade side', 'Little trunk rotation', 'The top hand kept inboard out of balance worries']),
      dril: L2(['Çapraz itiş: üst eli suyun üstüne it, üst omuz pala tarafına gelsin (yarım güç 3 × 2 dk)', 'Yakalamada duraklama, üst el konumunu kontrol', 'Denge setleri ile güveni artır'],
        ['Cross push: push the top hand out over the water so the top shoulder comes across (half pressure, 3 × 2 min)', 'Pause at the catch and check the top hand', 'Build confidence with balance sets']),
      ipucu: L2('Üst el suyun üstüne.', 'Top hand out over the water.') },
    { ad: L2('Gövde rotasyonu', 'Trunk rotation'), hedef: () => L2('18° ve üstü', '18° or more'),
      neden: L2('C1’de gövde yakalamada pala tarafına sarılır ve çekişte açılır. Rotasyon yoksa çekiş kısa kalır ve kollar çabuk yorulur.', 'In C1 the trunk wraps towards the blade at the catch and unwinds in the pull. Without rotation the stroke stays short and the arms tire quickly.'),
      olasi: L2(['Kalçanın kilitli kalması, dönüşün yalnız omuzda olması', 'Diz çöken bacağın konumunun rotasyonu engellemesi', 'Torasik mobilite eksikliği'], ['Hips locked, turning only at the shoulders', 'The kneeling position blocking rotation', 'Limited thoracic mobility']),
      dril: L2(['Sarıl–aç drili: yakalamada omzu pala tarafına sar, çekişte aç (4 × 1 dk)', 'Kollar kilitli, yalnız gövdeyle çekiş', 'Kara: diz çökerek kablo rotasyonu'], ['Wrap–unwind drill: wrap the shoulder towards the blade at the catch, unwind in the pull (4 × 1 min)', 'Locked arms, trunk only', 'On land: kneeling cable rotation']),
      ipucu: L2('Sarıl, sonra aç.', 'Wrap, then unwind.') },
    SWAY],
  'kano-side': [REACH(true), EXIT(true),
    { ad: L2('Yakalamada alt kol', 'Bottom arm at the catch'), hedef: () => L2('dirsek açısı 150° ve üstü (düz kol)', 'elbow angle 150° or more (straight arm)'),
      neden: L2('Bükük alt kol yakalamada kaldıraç boyunu kısaltır. Kuvvet gövdeden değil kol fleksörlerinden gelir ve kol çabuk yorulur.', 'A bent bottom arm shortens the lever at the catch. The force comes from the arm flexors rather than the trunk and the arm tires quickly.'),
      olasi: L2(['Gövdeyle uzanmak yerine kolla uzanma', 'Palanın öne uzanmadan suya sokulması', 'Üst el itişinin zayıf olması'], ['Reaching with the arm instead of the trunk', 'Planting the blade before reaching forward', 'A weak top-hand push']),
      dril: L2(['Kollar kilitli çekiş: alt kol düz, yalnız gövde açılımıyla 6 × 20 çekiş', 'Yakalamada duraklama ve kol kontrolü', 'Kara: düz kolla lat pull-over'], ['Locked-arm paddling: bottom arm straight, trunk opening only, 6 × 20 strokes', 'Pause at the catch and check the arm', 'On land: straight-arm lat pull-over']),
      ipucu: L2('Alt kol halat gibi: düz ve gergin.', 'Bottom arm like a rope: straight and tight.') },
    { ad: L2('Gövde katılımı', 'Trunk drive'), hedef: () => L2('yakalamadan çıkışa en az 15° açılma', 'opening at least 15° from catch to exit'),
      neden: L2('C1’de ana güç gövdenin öne eğik konumdan dikleşmesinden gelir. Gövde sabitse çekiş yalnız kolla yapılır.', 'In C1 the main power comes from the trunk rising from its forward lean. A still trunk leaves the pull to the arms.'),
      olasi: L2(['Öne uzanmanın az olması (açılacak açı kalmıyor)', 'Kalçadan değil belden eğilme', 'Core kuvvet ve dayanıklılık eksiği'], ['Too little forward reach, leaving no angle to open', 'Bending at the lower back instead of the hips', 'Lack of core strength and endurance']),
      dril: L2(['Gövde açılımlı çekiş: kollar kilitli, yalnız gövde (4 × 1 dk)', 'Yakalamada öne eğil, çekişte dikleş: ritim sayımı', 'Kara: diz çökerek kablo ile gövde ekstansiyonu'], ['Trunk-opening strokes: arms locked, trunk only (4 × 1 min)', 'Lean forward at the catch, rise in the pull: count the rhythm', 'On land: kneeling cable trunk extension']),
      ipucu: L2('Öne sarkıp suya asıl, gövdeyle aç.', 'Lean out, hang on the blade, open with the trunk.') }],
  'kurek-side': [
    { ad: L2('Yakalamada sıkışma (kaval kemiği)', 'Compression at the catch (shins)'), hedef: () => L2('kaval kemiği dikten en fazla 8°', 'shins within 8° of vertical'),
      neden: L2('Kaval kemiği dikken bacaklar en güçlü itiş açısındadır ve kürek suya en uzun konumda girer. Az sıkışma çekişi kısaltır; aşırı sıkışma (diz ayak bileğini geçerse) ilk itişi zayıflatır ve beli yükler.',
        'With vertical shins the legs are at their strongest pushing angle and the blade goes in at full length. Too little compression shortens the stroke; over-compression (knees past the ankles) weakens the first push and loads the lower back.'),
      olasi: L2(['Ayaklık çok uzak ya da çok yakın ayarlı', 'Kalça ve ayak bileği mobilitesi kısıtı', 'Geri dönüşte oturakla öne acele edip yakalamaya “dalmak”', 'Tempo yükselince oturak yolunun kısalması'],
        ['Foot stretcher set too far or too close', 'Limited hip and ankle mobility', 'Rushing the slide on the recovery and diving into the catch', 'The slide shortening as the rate rises']),
      dril: L2(['Yakalamada duraklama: kaval kemikleri dik, kollar uzun, 2 sn bekle (6 × 10 çekiş)', 'Çeyrek oturak – yarım oturak – tam oturak sıralaması', 'Ayaklık ve ayak yüksekliği ayarını kontrol et', 'Kara: derin çömelme ve ayak bileği mobilitesi'],
        ['Pause at the catch: shins vertical, arms long, hold 2 s (6 × 10 strokes)', 'Quarter slide – half slide – full slide progression', 'Check the foot-stretcher position and heel height', 'On land: deep squat and ankle mobility']),
      ipucu: L2('Kaval kemikleri dik, göğüs dizlere yakın.', 'Shins vertical, chest close to the knees.') },
    { ad: L2('Yakalamada gövde açısı', 'Body angle at the catch'), hedef: () => L2('dikten 15–35° öne', '15–35° forward of vertical'),
      neden: L2('Gövde geri dönüşün ortasında öne gelir ve yakalamada bu açıyı korur. Gövde dik kalırsa çekiş kısalır ve gövde salınımı sürüşe katılamaz; aşırı eğilme ise sırtı yuvarlatır.',
        'The body swings forward mid-recovery and holds that angle into the catch. A body left upright shortens the stroke and gives the swing nothing to add to the drive; too much lean rounds the back.'),
      olasi: L2(['Geri dönüşte gövdenin oturaktan sonra öne gelmesi', 'Hamstring ve kalça esnekliği eksikliği', 'Belden değil kalçadan eğilmeme'], ['The body coming over after the slide instead of before it', 'Limited hamstring and hip flexibility', 'Bending at the lower back instead of pivoting at the hips']),
      dril: L2(['“Kollar ve gövde” drili: bacaklar düz, yalnız kollar ve gövdeyle çekiş (2 × 20 çekiş)', 'Geri dönüşte “eller – gövde – oturak” sayımı; gövde dizlerden önce öne gelsin', 'Kara: kalça menteşesi ve hamstring mobilitesi'],
        ['“Arms and body” drill: legs straight, row with arms and body only (2 × 20 strokes)', 'On the recovery count “hands – body – slide”; the body comes over before the knees rise', 'On land: hip hinge and hamstring mobility']),
      ipucu: L2('Gövde dizlerden önce öne gelir.', 'Body over before the knees come up.') },
    { ad: L2('Sürüş sırası: önce bacaklar', 'Drive sequence: legs first'), hedef: () => L2('bacaklar itilirken dirsek 160° ve üstü (kollar düz)', 'elbow 160° or more while the legs drive (straight arms)'),
      neden: L2('Sürüş bacakla başlar, gövde ve kollar sırayla katılır. Kollar erken bükülürse bacak gücü kürek koluna ulaşmaz; kolun kısa kası en güçlü kasın işini yapmaya çalışır ve çekişin başı zayıf kalır.',
        'The drive starts with the legs, then the body and arms join in order. If the arms bend early the leg power never reaches the handle: the small arm muscles try to do the work of the biggest ones and the front of the stroke stays weak.'),
      olasi: L2(['Bacak itişi yerine kolla “çekme” alışkanlığı', 'Yakalamada kürek tam batmadan kuvvet verilmesi', 'Omuz kuşağının ve sırtın kilitlenmemesi (gövde–kol bağlantısı zayıf)'],
        ['A habit of pulling with the arms instead of pushing with the legs', 'Applying force before the blade is fully buried', 'Shoulders and back not braced, so the trunk–arm link is weak']),
      dril: L2(['Yalnız bacak çekişi: kollar ve gövde kilitli, 3 × 20 çekiş', '“Bacak – gövde – kol” ayrık çekiş: her bölümde duraklama', 'Kollar askıda: kürek kolunu parmaklarla tut, kollar halat gibi'],
        ['Legs-only rowing: arms and body locked, 3 × 20 strokes', 'Separated “legs – body – arms” strokes with a pause at each stage', 'Hanging arms: hold the handle with the fingers, arms like ropes']),
      ipucu: L2('Bacak iter, kollar sadece asılır.', 'The legs push; the arms just hang.') },
    { ad: L2('Bitişte geriye yatma', 'Layback at the finish'), hedef: () => L2('dikten 8–28° geriye', '8–28° past vertical'),
      neden: L2('Bitişte gövde hafif geriye yatar ve kürek kolu alt kaburgalara gelir. Az geriye yatma çekişin sonunu kısaltır; aşırı yatma geri dönüşü geciktirir, tekneyi dengesizleştirir ve bitişte burnun erken düşmesine yol açar.',
        'At the finish the body leans slightly back and the handle comes to the lower ribs. Too little layback cuts the end of the stroke; too much delays the recovery, unsettles the boat and makes the bow drop early at the finish.'),
      olasi: L2(['Gövde salınımının geç başlaması', 'Core gücünün yetersizliği', 'Tempo yükselince bitişin kısaltılması', 'Kolları erken çekmenin gövdeyi geride bırakması'],
        ['The body swing starting late', 'Not enough core strength', 'The finish cut short at higher rates', 'Early arm pull leaving the body behind']),
      dril: L2(['Bitişte duraklama: “eller kaburgada, omuzlar kalçanın arkasında” 1 sn (6 × 10 çekiş)', 'Yalnız kollar ve gövde çekişi', 'Kara: core ve sırt ekstansör çalışması'],
        ['Pause at the finish: “hands at the ribs, shoulders behind the hips” for 1 s (6 × 10 strokes)', 'Arms-and-body-only rowing', 'On land: core and back-extensor work']),
      ipucu: L2('Saat 11’e kadar yat, sonra eller önden çıkar.', 'Lean back to eleven o’clock, then hands away first.') }]
};

/* ---------- teknik çerçeve: üç alan, kök neden ilişkileri, açıklamalar ---------- */
const ROW = k => k === 'kurek-side';
const PIL = k => ROW(k)
  ? { tekne: L2('Ritim ve tekne', 'Rhythm and boat'), pala: L2('Yakalama ve bitiş', 'Catch and finish'), kuvvet: L2('Kuvvet aktarımı', 'Power transfer') }
  : { tekne: L2('Tekne yönetimi', 'Managing the boat'), pala: L2('Pala ve su', 'Blade and water'), kuvvet: L2('Kuvvet aktarımı', 'Power transfer') };
const PIL_D = k => ROW(k)
  ? { tekne: L2('Ritim düzenli mi; geri dönüş sürüşten uzun mu, tekne sporcunun altından akıyor mu?', 'Is the rhythm steady; is the recovery longer than the drive so the boat can run?'),
      pala: L2('Yakalamada uzun ve sıkışmış konum, bitişte kontrollü geriye yatma.', 'A long, compressed catch position and a controlled finish.'),
      kuvvet: L2('Sürüş bacak, gövde ve kol sırasıyla mı ilerliyor?', 'Does the drive go legs, then body, then arms?') }
  : { tekne: L2('Tekne düz, dengeli ve öngörülebilir ilerliyor mu; sporcu teknenin ritmine uyuyor mu?', 'Is the boat flat, steady and predictable; does the athlete follow its rhythm?'),
      pala: L2('Pala suyu sağlam tutuyor mu: uzun ve temiz yakalama, zamanında çıkış, döngünün yaklaşık üçte ikisi suda.', 'Does the blade hold the water: a long clean catch, a timely exit, about two thirds of the cycle in the water?'),
      kuvvet: L2('Kuvvet bacaktan gövdeye ve palaya kesintisiz aktarılıyor mu?', 'Does the force flow from the legs through the trunk to the blade without breaks?') };
const PMAP = { kayak: ['kuvvet', 'pala', 'tekne', 'tekne'], 'kayak-side': ['pala', 'pala', 'pala', 'kuvvet'], kano: ['pala', 'pala', 'kuvvet', 'tekne'], 'kano-side': ['pala', 'pala', 'kuvvet', 'kuvvet'], 'kurek-side': ['pala', 'pala', 'kuvvet', 'pala'] };
const ROOTS = {
  kayak: [[1, 0, L2('Gövde yeterince dönmeyince üst el ileri itemez ve düşer.', 'Without enough rotation the top hand cannot push forward and drops.')], [2, 0, L2('Bir tarafta rotasyon eksikse o taraftaki çekiş kısalır.', 'Missing rotation on one side shortens that side’s stroke.')], [3, 2, L2('Sağ–sol fark tekneyi her çekişte farklı yatırır.', 'A left–right difference rolls the boat differently on each stroke.')]],
  'kayak-side': [[0, 3, L2('Bacak–kalça zinciri çalışmayınca uzanma koldan yapılır ve kısa kalır.', 'When the leg–hip chain is idle the reach comes from the arms and stays short.')], [1, 0, L2('Önde kısa yakalanan çekiş, arkada kalçayı geçerek uzatılır.', 'A stroke caught short at the front is made up for behind the hip.')], [2, 0, L2('Uzanma kısaysa üst el ileri itmek yerine aşağı düşer.', 'With a short reach the top hand drops instead of pushing forward.')]],
  kano: [[0, 1, L2('Üst el suyun üstüne gelmeyince sap dik olamaz.', 'The shaft cannot be upright unless the top hand is out over the water.')], [1, 2, L2('Gövde pala tarafına sarılmayınca üst el içeride kalır.', 'Without the trunk wrapping to the blade side the top hand stays inboard.')], [3, 0, L2('Eğik sapla çekiş tekneyi döndürür ve yatırır.', 'Pulling with a tilted shaft turns and rolls the boat.')]],
  'kano-side': [[2, 0, L2('Gövdeyle uzanılmayınca alt kol bükülerek uzanılır.', 'Without reaching with the trunk the bottom arm bends to reach.')], [0, 3, L2('Gövde öne eğilip açılmadıkça uzanma kısa kalır.', 'Unless the trunk leans out and opens, the reach stays short.')], [1, 0, L2('Önde kısa yakalanan çekiş, arkada kalçayı geçerek uzatılır.', 'A stroke caught short at the front is made up for behind the hip.')]],
  'kurek-side': [[3, 2, L2('Kollar erken bükülünce gövde salınımına yer kalmaz; bitiş kollarla ya da aşırı geriye yatmayla telafi edilir.', 'When the arms bend early there is no room left for the body swing, so the finish is made up with the arms or with extra layback.')], [0, 1, L2('Gövde dizlerden önce öne gelmezse sporcu yakalamaya oturakla dalar ve sıkışmayı bozar.', 'If the body is not over before the knees rise, the athlete dives into the catch with the slide and the compression suffers.')]]
};
const BILIM = {
  kayak: [L2('Pace: Yarıçap-2 (palanın teknenin orta eksenine uzaklığı) çekiş boyunca artmalıdır. Gövde dönüşü bu kolu büyütür; kol uzadıkça vücudun pala üzerindeki eşdeğer kütlesi azalır ve suyla denge kolaylaşır.', 'Pace: Radius 2 (the blade’s distance from the boat’s centre line) should grow through the stroke. Rotation lengthens this lever; the longer it is, the smaller the body’s equivalent mass on the blade and the easier the balance with the water.'),
    L2('Pace: Yarıçap-3, yani üst elin pala merkezinden yüksekliği, palanın dikliğini ve suyun tutulmasını belirler.', 'Pace: Radius 3, the height of the top hand above the blade centre, sets how upright the blade is and how well it holds the water.'),
    L2('Pace: Tekne sapması (yaw) hava fazında tekneyi diğer kayıpların hepsinden çok yavaşlatır. İki taraf eşit değilse burun her çekişte farklı yöne gider.', 'Pace: yaw slows the boat in the air phase more than any other loss. If the sides are unequal the bow heads somewhere different on every stroke.'),
    L2('Župančič Regent: Teknenin hareketi öngörülebilir olmalı; yana yatma ve sallantı her çekişte suyun temiz tutulmasını bozar.', 'Župančič Regent: the boat’s motion must be predictable; roll and wobble spoil a clean grip on the water every stroke.')],
  'kayak-side': [L2('Pace: Yakalamadaki uzanma Yarıçap-1 ve açısal sektörü (giriş + çıkış açısı, hedef 90–110°) belirler. Yarıçap-1 %10 artınca etkilenen su kütlesi yaklaşık %46 artar (yarıçapın 4. kuvveti).', 'Pace: the reach at the catch sets Radius 1 and the angular sector (entry + exit angle, target 90–110°). Increasing Radius 1 by 10% increases the water mass involved by about 46% (the fourth power of the radius).'),
    L2('Pace: Pala suda kaymamalı (ideal kayma 0). Kalçadan sonra pala itmez, suyu kaldırır; tekne ileri değil aşağı bastırılır ve gövde geri düşer (intra-push).', 'Pace: the blade should not slip (ideal slip is zero). Past the hip it lifts rather than pushes; the boat is pressed down and the body falls back (intra-push).'),
    L2('Pace: Üst el yüksekliği (Yarıçap-3) palanın dikliğini belirler; dik pala yana değil ileri iter.', 'Pace: top-hand height (Radius 3) sets the blade’s angle; an upright blade drives forward, not sideways.'),
    L2('Pace: Çekiş tarafındaki bacak pala suya girmeden yüklenir; üst düzey sporcularda diz, pala suya değmeden yaklaşık 0,05 sn önce iner. Ayağın pedala itişi teknenin sürekli ihtiyaç duyduğu kuvveti (yaklaşık 7 kgf) karşılar.', 'Pace: the stroke-side leg is loaded before the blade goes in; in top paddlers the knee drops about 0.05 s before the blade touches the water. The foot on the footrest supplies the steady force the boat needs (about 7 kgf).')],
  kano: [L2('Pace: Yarıçap-3, yani üst elin pala merkezinden yüksekliği, palanın dikliğini belirler. Dik pala suyu geniş bir yarıçapla döndürür ve daha büyük su kütlesine dayanır.', 'Pace: Radius 3, the top hand’s height above the blade centre, sets how upright the blade is. An upright blade turns the water through a wide radius and leans on a larger water mass.'),
    L2('Pace: Arkadan bakıldığında sapın eğimi suya girişten sonra değişmemelidir. Üst el çekiş ortasında yer değiştiriyorsa kollar kuvveti aktarmak yerine yörüngeyi değiştiriyor ve denge bozuluyor.', 'Pace: seen from behind, the shaft angle should not change after the entry. If the top hand moves mid-stroke the arms are changing the path instead of transmitting force, and the balance suffers.'),
    L2('Pace: Yarıçap-2 çekiş boyunca artmalı; gövdenin sarılıp açılması bu kolu oluşturur.', 'Pace: Radius 2 should grow through the stroke; the trunk wrapping and unwinding creates that lever.'),
    L2('Župančič Regent: Teknenin hareketi öngörülebilir olmalı; yana yatma suyun temiz tutulmasını bozar.', 'Župančič Regent: the boat’s motion must be predictable; roll spoils a clean grip on the water.')],
  'kano-side': [L2('Pace: Yakalamadaki uzanma Yarıçap-1 ve açısal sektörü belirler; yarıçap büyüdükçe pala daha büyük bir su kütlesine dayanır.', 'Pace: the reach at the catch sets Radius 1 and the angular sector; the larger the radius, the larger the water mass the blade leans on.'),
    L2('Pace: Pala suda kaymamalı. Kalçadan sonra pala suyu kaldırır, kıçı bastırır ve bir sonraki yakalamayı geciktirir.', 'Pace: the blade should not slip. Past the hip it lifts water, presses the stern down and delays the next catch.'),
    L2('Pace: Giriş anında suyla etkileşen kütle küçüktür; kuvvet önce kollar ve kürek kemikleriyle, hızlı ama kademeli verilmelidir. Sonra gövde devreye girer; bükük alt kol bu aktarımı kısa keser.', 'Pace: at the entry the water mass in play is small, so force goes on first through the arms and shoulder blades, quickly but gradually. Then the trunk takes over; a bent bottom arm cuts that transfer short.'),
    L2('Župančič Regent: Dirsek, omuz, omurga ve kalça kilitli bir çerçeve gibi çalışmalı; ana güç gövdenin öne eğik konumdan açılmasından gelir.', 'Župančič Regent: elbow, shoulder, spine and hip must work as one locked frame; the main power comes from the trunk opening from its forward lean.')],
  'kurek-side': [L2('Pace: Kürekte kuvvet, kürek neredeyse tamamen batmadan verilmez. Ayakların itişi doğru anda tersine dönerse gövde kürek suyu tutmadan tekneden uzaklaşmaz.', 'Pace: in rowing no force goes on until the blade is almost fully buried. If the feet reverse their push at the right moment, the body does not move away from the boat before the blade has hold of the water.'),
    L2('Pace: Bu evrede sırt açısı uzun bir bölüm boyunca sabit kalır; bu, bacağın ön ve arka kaslarının dengelenmesiyle sağlanır.', 'Pace: in this phase the back angle stays constant over a long part of the stroke, held by balancing the front and back muscles of the legs.'),
    L2('Pace: Sırt erken durup kollar devralırsa beden tekneye “çarpar”: tekne bir an hızlanır, sonra yavaşlar ve kürek suda kayar. Amaç tekne hızını beden hızına eşitlemektir, tersi değil.', 'Pace: if the back stops early and the arms take over, the body “collides” with the boat: it surges, then slows, and the blade slips. The aim is to bring the boat’s speed up to the body’s, not the other way round.'),
    L2('Pace: Bitişte sporcu oturaktan kısmen yük alır (kısmi askı); böylece kürekler sudan çıkmadan burun düşmez. Gövdenin dönme enerjisi ayak parmaklarıyla bütün bedene aktarılır.', 'Pace: at the finish the athlete takes some weight off the seat (partial suspension), so the bow does not drop before the blades are out. The body’s rotational energy is passed to the whole body through the toes.')]
};

/* tempo bölgeleri (vuruş ya da çekiş/dk): kayak erkek, kayak kadın, kano, kürek */
const ZONES = [
  [L2('Toparlanma', 'Recovery'), { KE: [0, 65], KK: [0, 60], C: [0, 32], R: [0, 18] }],
  [L2('Temel aerobik', 'Aerobic base'), { KE: [65, 75], KK: [60, 70], C: [35, 40], R: [18, 22] }],
  [L2('Eşik', 'Threshold'), { KE: [75, 85], KK: [70, 80], C: [40, 45], R: [22, 26] }],
  [L2('Alt yarış temposu', 'Sub-race pace'), { KE: [95, 105], KK: [85, 95], C: [45, 50], R: [26, 30] }],
  [L2('Yarış temposu', 'Race pace'), { KE: [105, 130], KK: [95, 120], C: [55, 70], R: [30, 38] }],
  [L2('Hız dayanıklılığı / start', 'Speed endurance / start'), { KE: [130, 250], KK: [125, 250], C: [75, 200], R: [38, 60] }]
];
function zoneOf(spm, kind) {
  let best = null, bd = Infinity;
  for (const [n, r] of ZONES) { const [a, b] = r[kind]; const d = spm < a ? a - spm : spm > b ? spm - b : 0; if (d < bd) { bd = d; best = n; } }
  return { name: best, exact: bd === 0 };
}
const twScore = w => !isFinite(w) ? NaN : w < 60 ? lin01(-w, -60, -50) : w > 67 ? lin01(w, 67, 77) : 1;
const cvScore = c => lin01(c, 5, 15);
// kürek: geri dönüş / sürüş oranı. Düşük tempoda en az 1,8; yarış temposunda en az 1,2 beklenir.
const ratioGood = spm => spm <= 22 ? 1.8 : spm >= 32 ? 1.2 : 1.8 - (spm - 22) * 0.06;
const ratioScore = (r, spm) => { if (!isFinite(r)) return NaN; const g = ratioGood(isFinite(spm) ? spm : 24); return lin01(-r, -g, -(g - 0.6)); };

/* ---------- ek veriler (isteğe bağlı) ---------- */
const num = id => { const el = $(id); if (!el) return NaN; const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) && v > 0 ? v : NaN; };
function step1(A) {
  const t100 = num('#ky-t100'), vIn = num('#ky-v'), aIn = num('#ky-ain'), aOut = num('#ky-aout');
  const v = isFinite(vIn) ? vIn : isFinite(t100) ? 100 / t100 : NaN;
  const SR = A.tempo, tw = A.water / 100, o = { v, given: isFinite(v) || isFinite(aIn) || isFinite(aOut) };
  if (isFinite(v) && v > 0.5 && v < 8) {
    o.T100 = 100 / v;
    if (isFinite(SR)) { o.n100 = SR * o.T100 / 60; o.adv = 100 / o.n100; }
    if (!A.row) {
      o.P = 5.393 * Math.pow(v, 2.6); o.Favg = o.P / v;
      if (isFinite(SR)) o.E = o.P * 60 / SR;
      if (isFinite(tw) && tw > 0.2 && tw < 0.95) { o.Fw = o.Favg / tw; o.acc = (1 - tw) * 100; }
      if (isFinite(A.pullT)) o.disp = A.pullT * v;
    }
  }
  if (!A.row && isFinite(aIn) && isFinite(aOut)) {
    o.TotA = aIn + aOut;
    if (isFinite(o.disp)) o.R1 = o.disp * 180 / (o.TotA * Math.PI);
    if (isFinite(tw) && tw < 1 && o.TotA < 180) o.airWat = 100 * ((180 - o.TotA) / o.TotA) * (tw / (1 - tw));
  }
  return o;
}

/* ---------- gözle değerlendirilen maddeler ---------- */
const OBS = {};
const OBS_V = { '': '–', e: L2('Evet', 'Yes'), k: L2('Kısmen', 'Partly'), h: L2('Hayır', 'No') };

/* ---------- rapor ---------- */
let LAST = null;
function build() {
  const K = window.HA; if (!K) return null;
  const key = K.key(), ex = K.ex(), H = K.h(), rules = RULES[key];
  if (!rules) return { err: L2('Bu görünüm için rapor yok.', 'There is no report for this view.') };
  let reps = K.st().reps.slice();
  if (reps.length >= 5) reps = reps.slice(1);          // ilk çekiş çoğu zaman yarımdır
  const n = reps.length;
  if (n < 3) return { err: L2(`Rapor için en az 3 tamamlanmış çekiş gerekir (şu an ${K.st().reps.length}). Videoyu oynatmaya devam edin.`, `The report needs at least 3 finished strokes (${K.st().reps.length} so far). Keep the video playing.`) };
  const nums = reps.map(r => K.nums(r, r.end));
  const row = ROW(key), kayak = key.startsWith('kayak');
  const sexF = ($('#ky-sex') || {}).value === 'K';
  const kind = row ? 'R' : kayak ? (sexF ? 'KK' : 'KE') : 'C';
  const third = Math.max(1, Math.floor(n / 3));
  const pil = PIL(key);

  const checks = rules.map((R, j) => {
    const vals = reps.map(r => r.vals[j]), sc = reps.map(r => r.scores[j]);
    const ms = mean(sc), ok = sc.filter(s => s >= 0.8).length, bad = sc.filter(s => s < 0.5).length;
    const early = mean(sc.slice(0, third)), late = mean(sc.slice(-third));
    let wi = 0; sc.forEach((v, i) => { if (v < sc[wi]) wi = i; });
    const fail = reps.filter((r, i) => sc[i] < 0.8).map(r => r.n);
    return { R, j, pil: PMAP[key][j], bilim: BILIM[key][j], fmt: ex.checks[j].f, med: median(vals), ms, ok, bad, early, late,
      lvl: lvlOf(ms), worst: vals[wi], worstN: reps[wi].n, fail, systematic: ok < n * 0.6 };
  });

  const scoreAvg = mean(reps.map(r => r.score));
  const durs = nums.map(x => x.dur).filter(isFinite);
  const tempo = median(nums.map(x => x.tempo).filter(isFinite)), dur = median(durs), cv = durs.length > 2 ? sd(durs) / mean(durs) * 100 : NaN;
  const water = median(nums.map(x => x.water).filter(isFinite));
  const airT = median(nums.map(x => x.air).filter(isFinite)), pullT = median(reps.filter(r => r.exitT != null).map(r => r.exitT - r.start));
  const ratio = median(nums.map(x => x.ratio).filter(isFinite)), swing = median(nums.map(x => x.swing).filter(isFinite));
  const sEarly = mean(reps.slice(0, third).map(r => r.score)), sLate = mean(reps.slice(-third).map(r => r.score));
  const zone = isFinite(tempo) ? zoneOf(tempo, kind) : null;

  // alan puanları
  const comp = { tekne: [], pala: [], kuvvet: [] };
  checks.forEach(c => comp[c.pil].push(c.ms));
  const cvS = cvScore(cv), twS = !row && ex.side ? twScore(water) : NaN, raS = row ? ratioScore(ratio, tempo) : NaN;
  if (isFinite(cvS)) comp.tekne.push(cvS);
  if (isFinite(raS)) comp.tekne.push(raS);
  if (isFinite(twS)) comp.pala.push(twS);
  const pillars = ['tekne', 'pala', 'kuvvet'].map(k => ({ k, ad: pil[k], d: PIL_D(key)[k], s: comp[k].length ? mean(comp[k]) * 100 : NaN, n: comp[k].length })).filter(p => p.n);
  const index = mean(pillars.map(p => p.s));

  // kök neden: zayıf belirtinin kökü de zayıfsa önce kök düzeltilir
  const weak = c => c.lvl !== 'iyi';
  const links = [];
  (ROOTS[key] || []).forEach(([s, r, why]) => { const cs = checks[s], cr = checks[r]; if (weak(cs) && weak(cr) && cr.ms <= cs.ms + 0.25) links.push({ sym: cs, root: cr, why }); });
  if (!row && ex.side && isFinite(water) && water < 58 && weak(checks[0])) links.push({ sym: { R: { ad: L2('Kısa su fazı', 'Short water phase') } }, root: checks[0], why: L2('Kısa yakalama palanın suda kalma süresini de kısaltır.', 'A short catch also shortens the time the blade spends in the water.') });
  if (row && isFinite(raS) && raS < 0.6 && weak(checks[1])) links.push({ sym: { R: { ad: L2('Acele geri dönüş', 'Rushed recovery') } }, root: checks[1], why: L2('Gövde zamanında öne gelmeyince sporcu yakalamaya oturakla acele eder.', 'When the body is late coming over, the athlete hurries into the catch on the slide.') });
  const symptoms = new Set(links.filter(l => l.sym.j != null).map(l => l.sym.j));
  const good = checks.filter(c => c.lvl === 'iyi');
  const issues = checks.filter(weak).sort((a, b) => a.ms - b.ms);
  const roots = issues.filter(c => !symptoms.has(c.j));
  const focus = (roots.length ? roots : issues).slice(0, 2);
  const intermittent = good.filter(c => c.bad >= Math.max(2, n * 0.2));

  const weakP = pillars.filter(p => p.s < 85).sort((a, b) => a.s - b.s);
  let verdict;
  if (index >= 85) verdict = row ? L2('Teknik temel sağlam: yakalama, sürüş sırası, bitiş ve ritim hedef aralıkta. Çalışma bu kaliteyi yarış temposunda ve yorgunken korumak üzerine olmalı.', 'A sound technical base: catch, drive sequence, finish and rhythm are on target. Work on keeping this quality at race pace and when tired.')
    : L2('Teknik temel sağlam: tekne yönetimi, palanın suyu tutması ve kuvvet aktarımı hedef aralıkta. Çalışma ince ayar ve bu kaliteyi yarış temposunda, yorgunken korumak üzerine olmalı.', 'A sound technical base: boat handling, the blade’s grip on the water and power transfer are on target. Work on fine-tuning and keeping this quality at race pace and when tired.');
  else if (index >= 70) verdict = L2(`İyi bir temel var. Puanı en çok ${weakP.length ? low(weakP[0].ad) : 'bir iki kontrol'} aşağı çekiyor; aşağıdaki kök nedene odaklanmak en hızlı kazancı verir.`, `A good base. ${weakP.length ? weakP[0].ad : 'One or two checks'} pull${weakP.length ? 's' : ''} the score down most; working on the root cause below gives the quickest gain.`);
  else if (index >= 50) verdict = L2(`Birden fazla alanda teknik açık var (${weakP.map(p => low(p.ad)).join(', ')}). Önce düşük tempoda doğru hareket kalıbı kurulmalı, sonra tempo artırılmalı. Bir seferde tek bir öğe değiştirin.`, `There are gaps in more than one area (${weakP.map(p => low(p.ad)).join(', ')}). Build the right movement pattern at a low rate first, then raise the rate. Change one element at a time.`);
  else verdict = L2('Çekişlerin çoğu hedefin uzağında. Kamera açısı ve algılama doğruysa, tekniği düşük tempoda ve drillerle yeniden kurmak gerekir.', 'Most strokes are far from the targets. If the camera angle and detection are right, rebuild the technique at a low rate with drills.');

  let fatigue = null, fatigueS = NaN;
  if (n >= 6) {
    const drop = sEarly - sLate; fatigueS = lin01(drop, 3, 15);
    const worst = checks.map(c => ({ c, d: c.early - c.late })).sort((a, b) => b.d - a.d)[0];
    if (drop >= 10) fatigue = L2(`İlk çekişlerde ortalama ${f(sEarly)} puan, son çekişlerde ${f(sLate)} puan: teknik ilerledikçe ${f(drop)} puan düşüyor.`, `First strokes average ${f(sEarly)}, last strokes ${f(sLate)}: technique drops ${f(drop)} points as the piece goes on.`)
      + (worst && worst.d > 0.15 ? L2(` En çok bozulan: ${low(worst.c.R.ad)}. Set sonlarında “${worst.c.R.ipucu}” ipucuyla hatırlatın.`, ` The first thing to go: ${low(worst.c.R.ad)}. Remind with “${worst.c.R.ipucu}” towards the end of sets.`) : '');
    else if (drop <= -10) fatigue = L2(`Son çekişler ilk çekişlerden ${f(-drop)} puan daha iyi: sporcu sete geç ısınıyor. Isınmayı uzatmak ya da ilk çekişlere odak vermek yararlı olur.`, `The last strokes score ${f(-drop)} points better than the first: the athlete warms into the piece. A longer warm-up or a focus on the first strokes helps.`);
    else fatigue = L2(`İlk ve son çekişler arasında belirgin bir fark yok (${f(sEarly)} → ${f(sLate)}); teknik bu süre boyunca korunuyor.`, `No clear difference between first and last strokes (${f(sEarly)} → ${f(sLate)}); technique holds for the whole piece.`);
  }

  const kindTxt = { KE: L2('erkek kayak', 'men’s kayak'), KK: L2('kadın kayak', 'women’s kayak'), C: L2('kano', 'canoe'), R: L2('kürek', 'rowing') }[kind];
  const rh = [];
  if (isFinite(tempo)) rh.push(L2(`Ortalama tempo yaklaşık ${f(tempo)} ${row ? 'çekiş' : 'vuruş'}/dk; tipik ${kindTxt} tempolarına göre ${zone.exact ? '' : 'en yakın '}${low(zone.name)} bölgesi.`, `Average rate about ${f(tempo)} ${row ? 'strokes' : 'strokes'}/min: the ${zone.exact ? '' : 'nearest '}${low(zone.name)} band for typical ${kindTxt} rates.`));
  if (isFinite(cv)) rh.push(cv < 5 ? L2(`Çekiş süreleri çok düzenli (değişkenlik ${pc(cv)}).`, `Stroke times are very even (variation ${pc(cv)}).`) : cv < 10 ? L2(`Ritim kabul edilebilir (değişkenlik ${pc(cv)}).`, `Rhythm is acceptable (variation ${pc(cv)}).`) : L2(`Ritim düzensiz (çekiş süresi değişkenliği ${pc(cv)}); metronomla sabit tempo çalışması önerilir.`, `The rhythm is uneven (stroke-time variation ${pc(cv)}); practise a steady rate with a metronome.`));
  if (isFinite(airT) && isFinite(pullT)) rh.push(row ? L2(`Sürüş yaklaşık ${f(pullT, 2)} sn, geri dönüş ${f(airT, 2)} sn.`, `Drive about ${f(pullT, 2)} s, recovery ${f(airT, 2)} s.`) : L2(`Çekiş başına su fazı yaklaşık ${f(pullT, 2)} sn, hava fazı ${f(airT, 2)} sn.`, `Per stroke: about ${f(pullT, 2)} s in the water and ${f(airT, 2)} s in the air.`));
  else rh.push(L2('Hava fazı ölçülemedi: çıkış anı bulunamadı (eller kadrajda net görünmüyor olabilir).', 'The recovery could not be measured: the exit was not found (the hands may not be clear in the frame).'));
  if (row && isFinite(ratio)) {
    const g = ratioGood(tempo);
    rh.push(L2(`Sürüş : geri dönüş oranı 1 : ${f(ratio, 1)}.`, `Drive : recovery ratio 1 : ${f(ratio, 1)}.`) + (ratio < g - 0.2 ? L2(` Bu tempoda en az 1 : ${f(g, 1)} beklenir: geri dönüş acele. Tekne sporcunun altından akamıyor; sporcu teknenin hızını oturakla frenliyor.`, ` At this rate at least 1 : ${f(g, 1)} is expected: the recovery is rushed. The boat cannot run under the athlete, who checks it with the slide.`) : L2(' Bu tempo için uygun: geri dönüş tekneye akma zamanı bırakıyor.', ' Suitable for this rate: the recovery leaves the boat time to run.')));
    if (isFinite(swing)) rh.push(L2(`Gövde salınımı (yakalamadan bitişe) yaklaşık ${f(swing)}°; tipik aralık 30–55°.`, `Body swing (catch to finish) about ${f(swing)}°; the usual range is 30–55°.`));
  }
  if (!row && isFinite(water)) rh.push(L2(`Palanın suda kalma oranı (%tWater) el hareketinden yaklaşık ${pc(water)}.`, `Time in water (%tWater) from the hand motion: about ${pc(water)}.`) + (!ex.side ? L2(' Önden ölçüm kesin değildir; yandan çekimle doğrulayın.', ' A front-view value is rough; confirm it from the side.') : water < 60 ? L2(' Pace’in ölçtüğü üst düzey K1 sporcularında bu oran %60–66’dır. Oran düştükçe hava fazını telafi etmek için suda uygulanması gereken kuvvet artar: %65’te bu ek kuvvet toplamın yaklaşık üçte biri, %50’de yarısıdır.', ' Top K1 paddlers measured by Pace sit at 60–66%. The lower the share, the more force the water phase must carry to make up for the air phase: at 65% that extra is about a third of the total, at 50% half.') : water > 70 ? L2(' Bu oran yüksek: çıkış geç olabilir ya da hava fazı çok kısa ve gergin.', ' This is high: the exit may be late or the recovery too short and tense.') : L2(' Üst düzey aralıkta: “suda yavaş, havada hızlı”.', ' In the elite range: “slow in the water, quick in the air”.')));

  // koordinasyon kontrol listesi
  const ck = i => checks[i], sw = key === 'kayak' || key === 'kano' ? 3 : -1;
  const auto = (lbl, s, txt) => ({ lbl, auto: true, s, txt });
  const eye = (id, lbl, hint) => ({ lbl, id, hint });
  const ofPil = p => checks.filter(c => c.pil === p).map(c => auto(c.R.ad, c.ms, L2('ortanca ', 'median ') + c.fmt(c.med)));
  const fat = auto(L2('Hız artınca ve yorulunca duruş korunuyor', 'Posture holds as speed and fatigue rise'), fatigueS, isFinite(fatigueS) ? L2(`ilk ${f(sEarly)} → son ${f(sLate)} puan`, `first ${f(sEarly)} → last ${f(sLate)} points`) : L2('en az 6 çekiş gerekir', 'needs at least 6 strokes'));
  const cvI = auto(L2('Ritim düzenli', 'Steady rhythm'), cvS, isFinite(cv) ? L2('çekiş süresi değişkenliği ', 'stroke-time variation ') + pc(cv) : L2('ölçülemedi', 'not measured'));
  const LIST = row ? [
    { h: L2('Ritim ve tekne', 'Rhythm and boat'), items: [cvI,
      auto(L2('Geri dönüş sürüşten uzun; tekne sporcunun altından akıyor', 'Recovery longer than the drive; the boat runs under the athlete'), raS, isFinite(ratio) ? '1 : ' + f(ratio, 1) : L2('ölçülemedi', 'not measured')),
      eye('frenyok', L2('Yakalamaya yavaşlayarak geliniyor; oturak yolunun sonunda fren ya da sarsıntı yok', 'The slide slows into the catch; no check or jolt at the front stop'), L2('Teknede kıçın sarsılıp sarsılmadığına bakın.', 'In the boat, watch for the stern jerking.')),
      eye('burun', L2('Bitişte kürekler sudan çıkmadan burun düşmüyor', 'The bow does not drop before the blades are out at the finish'), L2('Pace: bitişte kısmi oturak askısı bunu sağlar.', 'Pace: partial suspension at the finish takes care of this.'))] },
    { h: L2('Kürek ve su', 'Blade and water'), items: [...ofPil('pala'),
      eye('giris', L2('Kürek tam batmadan kuvvet verilmiyor; giriş ile sürüşün başı aynı an', 'No force before the blade is buried; the entry and the start of the drive are one moment'), L2('Yakalamada suyun sıçramasına ve kaçan ilk santimetrelere bakın.', 'Watch for splash and missed water at the catch.')),
      eye('kayma', L2('Kürek suda kaymıyor; köpük ve girdap yok', 'The blade does not slip; no froth or swirl'), L2('Pace: iyi ekiplerde kayma sıfır ya da eksidir.', 'Pace: in good crews slip is zero or even negative.')),
      eye('bitis', L2('Bitişte kürek temiz çıkıyor ve hemen yatırılıyor (tüyleme)', 'The blade comes out clean at the finish and is feathered at once'), L2('Ergometrede: zincir düz bir çizgide, yükseklik sabit.', 'On the ergometer: the chain runs in a straight, level line.'))] },
    { h: L2('Kuvvet aktarımı', 'Power transfer'), items: [...ofPil('kuvvet'),
      eye('surgu', L2('Oturak kaçmıyor: kalça omuzlardan önce geri gitmiyor', 'No shooting the slide: the seat does not run ahead of the shoulders'), L2('Kalça ve omzun sürüşün ilk yarısında birlikte gittiğini kontrol edin.', 'Check that hips and shoulders move together in the first half of the drive.')),
      eye('donus', L2('Geri dönüşte sıra kol – gövde – oturak; dizler eller dizleri geçince bükülüyor', 'Recovery order arms – body – slide; the knees bend once the hands are past them'), L2('Eller dizlerin üstüne gelmeden dizler kalkmamalı.', 'The knees should not rise before the hands pass them.')),
      fat] }
  ] : [
    { h: L2('Tekneyi yönetmek', 'Managing the boat'), items: [
      sw >= 0 ? auto(L2('Tekne düz ve dengeli; baş ve gövde yana salınmıyor', 'The boat is flat and steady; head and trunk do not sway'), ck(sw).ms, L2('baş salınımı ortanca ', 'head sway median ') + ck(sw).fmt(ck(sw).med)) : eye('denge', L2('Tekne düz ve dengeli; baş ve gövde yana salınmıyor', 'The boat is flat and steady; head and trunk do not sway'), L2('Önden ya da arkadan çekimde kontrol edin.', 'Check from the front or from behind.')),
      eye('pitch', L2('Burun inip kalkmıyor; tekne yunus gibi düzenli dalgalanıyor, ileri–geri sarsıntı (surge) yok', 'The bow does not bob; the boat moves smoothly like a dolphin, no surging'), L2('Yandan çekimde burun ve kıçın dikey hareketine bakın.', 'From the side, watch the vertical motion of bow and stern.')),
      cvI,
      eye('tepki', L2('Yakalamadan hemen sonra tekne hızlanıyor (geç tepki yok)', 'The boat picks up right after the catch (no late response)'), L2('Kıçın suya oturmadan ileri fırladığını gözleyin.', 'Look for the boat jumping forward without the stern sitting down.'))] },
    { h: L2('Palayı yönetmek', 'Managing the paddle'), items: [
      auto(L2('Suda yavaş, havada hızlı: döngünün yaklaşık üçte ikisi suda', 'Slow in the water, quick in the air: about two thirds of the cycle in the water'), twS, isFinite(water) ? '%tWater ' + pc(water) + (ex.side ? '' : L2('; önden kesin değil', '; rough from the front')) : L2('ölçülemedi', 'not measured')),
      eye('kayma', L2('Pala suda kaymıyor: pala suya girdiği noktadan çıkıyor', 'The blade does not slip: it comes out where it went in'), L2('Sabit kamerada pala girişini kıyıdaki ya da şamandıradaki bir işarete göre izleyin (ideal kayma 0).', 'With a fixed camera, track the entry against a mark on the bank or a buoy (ideal slip is zero).')),
      eye('pivot', L2('Pala çapa gibi: sporcu tekneyi palanın yanından geçiriyor, suyu geriye kürümüyor (pivot)', 'The blade is an anchor: the athlete moves the boat past it rather than shovelling water back (pivot)'), L2('Pala suda sabit kalmalı, tekne ve gövde palayı geçmeli.', 'The blade stays put; boat and body move past it.')),
      eye('giris', L2('Temiz, sıçratmasız ve sessiz giriş; pala tam batmadan kuvvet verilmiyor', 'A clean, quiet entry without splash; no force before the blade is buried'), L2('Motor kapalıyken pala sesini dinleyin.', 'Listen to the blade with the engine off.')),
      ...ofPil('pala')] },
    { h: L2('Güç aktarımını yönetmek', 'Managing power transfer'), items: [...ofPil('kuvvet'),
      eye('cerceve', L2('Dirsek–omuz–omurga–kalça çerçevesi kilitli; kuvvet kolla değil gövdeyle aktarılıyor', 'Elbow–shoulder–spine–hip frame locked; force goes through the trunk, not the arms'), L2('Çekişin ortasında omuz kuşağı çökmemeli.', 'The shoulder girdle must not collapse mid-stroke.')),
      eye('intra', L2('Çekiş tarafı omuz geriye gidiyor; gövde çekiş sonunda geri düşmüyor (intra-push yok)', 'The pulling shoulder goes back; the body does not fall back at the end (no intra-push)'), L2('Pace: çekiş sonunda gövde tekneye göre geri kayıyorsa enerji sistem içinde kaybolur.', 'Pace: if the body slides back relative to the boat at the end, energy is lost inside the system.')),
      kayak && key !== 'kayak-side' ? eye('bacak', L2('Bacak itişi pala suya girmeden hazır (ön yükleme)', 'Leg drive set before the blade goes in (preload)'), L2('Yandan çekimde dizin giriş anındaki hareketine bakın.', 'From the side, watch the knee at the moment of entry.')) : null,
      fat].filter(Boolean) }
  ];

  const conf = [];
  if (n < 6) conf.push(L2(`Yalnız ${n} çekiş değerlendirildi; en az 10–15 çekişlik bir bölüm daha güvenilir sonuç verir.`, `Only ${n} strokes were assessed; a piece of 10–15 strokes or more gives a sounder result.`));
  if (isFinite(cv) && cv > 25) conf.push(L2('Çekiş süreleri çok dalgalı; algılama kopmuş olabilir. Işık, kadraj ve kamera sabitliğini kontrol edin.', 'Stroke times vary a lot; detection may have dropped out. Check the light, framing and that the camera is steady.'));
  conf.push(ex.side ? L2('Yandan ölçümler kamera sporcuya tam dik baktığında geçerlidir; açılı çekim açıları ve uzaklıkları değiştirir.', 'Side-view values hold only when the camera looks straight at the athlete from the side; an angled shot changes angles and distances.') : L2('Önden ölçümler kamera tam karşıda ve omuz yüksekliğinde olduğunda geçerlidir.', 'Front-view values hold only when the camera is square on at shoulder height.'));
  conf.push(row ? L2('Kürek ve su görüntüde izlenmez; değerler ellerin, gövdenin ve bacakların hareketinden tahmin edilir. Teknede çekiyorsanız tekne hızını ek ölçümlere girin; 100 m’deki çekiş sayısı ve çekiş başı ilerleme hesaplanır.', 'The oar and the water are not tracked; values come from the motion of the hands, body and legs. In the boat, enter the boat speed under extra measurements to get strokes per 100 m and distance per stroke.')
    : L2('Pala ve su görüntüde izlenmez; değerler ellerin ve gövdenin hareketinden tahmin edilir. Kuvvet, güç ve kayma video iskeletinden ölçülemez: tekne hızı için GPS ya da 100 m süresini ek ölçümlere girin.', 'The paddle and the water are not tracked; values come from the motion of the hands and trunk. Force, power and slip cannot be measured from the skeleton: enter the boat speed (GPS or 100 m time) under extra measurements.'));

  return { key, row, kayak, view: ex.name + ' · ' + ex.view, side: !!ex.side, H, n, total: K.st().reps.length, scoreAvg, index, pillars, pil, tempo, dur, zone, cv, water, airT, pullT, ratio, swing,
    checks, good, issues, links, focus, intermittent, verdict, fatigue, rhythm: rh.join(' '), LIST, conf, src: K.src() };
}

/* ---------- görünüm ---------- */
const failTxt = a => (a.length > 6 ? a.slice(0, 6).join(', ') + ' …' : a.join(', '));
const LV = { iyi: [L2('Hedefte', 'On target'), 'ok'], gelistir: [L2('Geliştirilmeli', 'Improve'), 'mid'], oncelik: [L2('Öncelikli', 'Priority'), 'bad'] };
const pill = s => { const l = isFinite(s) ? lvlOf(s > 1 ? s / 100 : s) : null; return l ? `<span class="ky-pill ${LV[l][1]}">${LV[l][0]}</span>` : `<span class="ky-pill na">${L2('Ölçülmedi', 'Not measured')}</span>`; };
const cls = s => isFinite(s) ? LV[lvlOf(s > 1 ? s / 100 : s)][1] : 'na';
const unit = A => A.row ? L2('çekiş/dk', 'strokes/min') : L2('vuruş/dk', 'strokes/min');

function step1Html(A, o) {
  const row = (l, v, note = '') => `<tr><td>${l}</td><td><b>${v}</b></td><td>${note}</td></tr>`;
  const s = L2(' sn', ' s');
  const rows = [
    row(L2('Tempo', 'Stroke rate'), isFinite(A.tempo) ? f(A.tempo) + ' ' + unit(A) : '–', A.kayak ? L2('her taraf bir vuruş', 'each side counts as one stroke') : ''),
    row(L2('Çekiş süresi', 'Stroke time'), isFinite(A.dur) ? f(A.dur, 2) + s : '–', ''),
    row(A.row ? L2('Sürüş', 'Drive') : L2('Su fazı', 'Water phase'), isFinite(A.pullT) ? f(A.pullT, 2) + s : '–', L2('el hareketinden', 'from the hand motion')),
    row(A.row ? L2('Geri dönüş', 'Recovery') : L2('Hava fazı', 'Air phase'), isFinite(A.airT) ? f(A.airT, 2) + s : '–', '')];
  if (A.row) rows.push(row(L2('Sürüş : geri dönüş', 'Drive : recovery'), isFinite(A.ratio) ? '1 : ' + f(A.ratio, 1) : '–', L2(`bu tempoda en az 1 : ${f(ratioGood(A.tempo), 1)}`, `at this rate at least 1 : ${f(ratioGood(A.tempo), 1)}`)),
    row(L2('Gövde salınımı', 'Body swing'), isFinite(A.swing) ? f(A.swing) + '°' : '–', L2('tipik 30–55°', 'usually 30–55°')));
  else rows.push(row(L2('%tWater (suda kalma oranı)', '%tWater (time in water)'), isFinite(A.water) ? pc(A.water) : '–', A.kayak ? L2('üst düzey K1: %60–66', 'elite K1: 60–66%') : L2('K1 referansı %60–66; C1 için yaklaşık', 'K1 reference 60–66%; approximate for C1')));
  rows.push(row(L2('Ritim değişkenliği', 'Rhythm variation'), isFinite(A.cv) ? pc(A.cv) : '–', L2('5 altı çok düzenli', 'below 5 is very even')));
  if (isFinite(o.v)) {
    rows.push(row(L2('Tekne hızı', 'Boat speed'), f(o.v, 2) + ' m/s', L2(`100 m ${f(o.T100, 1)} sn`, `100 m in ${f(o.T100, 1)} s`)));
    if (isFinite(o.n100)) rows.push(row(L2('100 m’de çekiş', 'Strokes per 100 m'), f(o.n100, 1), L2(`çekiş başı ilerleme ${f(o.adv, 2)} m`, `distance per stroke ${f(o.adv, 2)} m`) + (A.kayak ? L2('; Pace’in dünya kupası K1 finalistlerinde 37–47', '; 37–47 for Pace’s World Cup K1 finalists') : '')));
    if (isFinite(o.P)) rows.push(row(L2('Güç (tahmini)', 'Power (estimate)'), f(o.P) + ' W', L2('Pace: 5,393 · v<sup>2,6</sup>, 80 kg’a göre', 'Pace: 5.393 · v<sup>2.6</sup>, for 80 kg')));
    if (isFinite(o.E)) rows.push(row(L2('Çekiş başı enerji', 'Energy per stroke'), f(o.E) + ' J', ''));
    if (isFinite(o.Favg)) rows.push(row(L2('Ortalama çekme kuvveti', 'Average towing force'), f(o.Favg) + ' N', L2(`≈ ${f(o.Favg / 9.81, 1)} kgf, teknenin sürekli ihtiyacı`, `≈ ${f(o.Favg / 9.81, 1)} kgf, what the boat needs all the time`)));
    if (isFinite(o.Fw)) rows.push(row(L2('Suda ortalama kuvvet', 'Average force in the water'), f(o.Fw) + ' N', L2(`ivmelenme payı ${pc(o.acc)} (hava fazını telafi eden kısım)`, `acceleration share ${pc(o.acc)} (the part that makes up for the air phase)`)));
  }
  if (isFinite(o.TotA)) {
    rows.push(row(L2('Açısal sektör', 'Angular sector'), f(o.TotA) + '°', L2('Pace: 90–110°', 'Pace: 90–110°') + (o.TotA < 90 ? L2(' — dar', ' — narrow') : o.TotA > 115 ? L2(' — çok geniş', ' — very wide') : L2(' — hedefte', ' — on target'))));
    if (isFinite(o.R1)) rows.push(row(L2('Yarıçap-1', 'Radius 1'), f(o.R1, 2) + ' m', L2('Pace örnekleri 0,87–0,88 m', 'Pace’s examples 0.87–0.88 m')));
    if (isFinite(o.airWat)) rows.push(row(L2('Hava hızı / su hızı', 'Air speed / water speed'), pc(o.airWat), L2('Pace örnekleri %111–125', 'Pace’s examples 111–125%')));
  }
  return `<div class="ky-scroll"><table class="ky-t"><thead><tr><th>${L2('Parametre', 'Parameter')}</th><th>${L2('Değer', 'Value')}</th><th>${L2('Not', 'Note')}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
    ${o.given ? '' : `<p class="ky-hint">${A.row ? L2('100 m’deki çekiş sayısı ve çekiş başı ilerleme için <b>Ek ölçümler</b> alanına tekne hızını ya da 100 m süresini girin.', 'For strokes per 100 m and distance per stroke, enter the boat speed or the 100 m time under <b>Extra measurements</b>.') : L2('Güç, çekiş başı ilerleme ve kuvvet için <b>Ek ölçümler</b> alanına tekne hızını ya da 100 m süresini girin; açısal sektör için giriş ve çıkış açılarını girin.', 'For power, distance per stroke and force, enter the boat speed or the 100 m time under <b>Extra measurements</b>; for the angular sector enter the entry and exit angles.')}</p>`}`;
}

function render() {
  const A = build(), out = $('#ky-out');
  LAST = A && !A.err ? A : null;
  $('#ky-copy').disabled = $('#ky-print').disabled = !LAST;
  if (!A) { out.innerHTML = `<p class="ky-empty">${L2('Analiz motoru yüklenmedi.', 'The analysis engine is not loaded.')}</p>`; return; }
  if (A.err) { out.innerHTML = `<p class="ky-empty">${esc(A.err)}</p>`; return; }
  const o = A.s1 = step1(A);
  const ck = c => `<tr class="${LV[c.lvl][1]}"><td>${esc(c.R.ad)}</td><td>${esc(A.pil[c.pil])}</td><td>${esc(c.fmt(c.med))}</td><td>${esc(c.R.hedef(A.H))}</td><td>${c.ok}/${A.n}</td><td>${pill(c.ms)}</td></tr>`;
  const rootOf = c => A.links.find(l => l.sym === c), symOf = c => A.links.filter(l => l.root === c);
  const issue = (c, i) => { const rl = rootOf(c), sl = symOf(c);
    return `<article class="ky-issue ${LV[c.lvl][1]}"><h4>${esc(c.R.ad)} ${pill(c.ms)} <small>${esc(A.pil[c.pil])}</small></h4>
    ${rl ? `<p class="ky-lamp">${L2(`<b>Uyarı lambası:</b> bu madde büyük olasılıkla <b>${esc(low(rl.root.R.ad))}</b> sorununun telafisi.`, `<b>Warning light:</b> this is most likely a compensation for <b>${esc(low(rl.root.R.ad))}</b>.`)} ${esc(rl.why)} ${L2('Önce kökü düzeltin; bu madde çoğu zaman kendiliğinden düzelir.', 'Fix the root first; this item often sorts itself out.')}</p>` : ''}
    ${sl.length ? `<p class="ky-lamp root">${L2(`<b>Kök neden:</b> ${sl.map(l => esc(low(l.sym.R.ad))).join(' ve ')} bu maddeden etkileniyor. Bunu düzeltmek zincirin tamamını iyileştirir.`, `<b>Root cause:</b> ${sl.map(l => esc(low(l.sym.R.ad))).join(' and ')} depend${sl.length > 1 ? '' : 's'} on this. Fixing it improves the whole chain.`)}</p>` : ''}
    <p>${L2(`<b>Ne görüldü:</b> hedef ${esc(c.R.hedef(A.H))}. Ortanca ${esc(c.fmt(c.med))}, en zayıf çekiş ${esc(c.fmt(c.worst))} (çekiş ${c.worstN}). ${A.n} çekişin ${c.ok} tanesi hedefte${c.fail.length ? `; hedef dışı: ${failTxt(c.fail)}` : ''}.`, `<b>What was seen:</b> target ${esc(c.R.hedef(A.H))}. Median ${esc(c.fmt(c.med))}, weakest ${esc(c.fmt(c.worst))} (stroke ${c.worstN}). ${c.ok} of ${A.n} strokes on target${c.fail.length ? `; off target: ${failTxt(c.fail)}` : ''}.`)} ${c.systematic ? L2('Hata çekişlerin çoğunda var: hareket kalıbının kendisi düzeltilmeli.', 'The fault is in most strokes: the movement pattern itself needs fixing.') : L2('Hata her çekişte değil, ara sıra çıkıyor: hareket biliniyor ama tutarlı değil.', 'The fault comes and goes: the movement is known but not consistent.')}</p>
    <p><b>${L2('Neden önemli:', 'Why it matters:')}</b> ${esc(c.R.neden)}</p>
    <p class="ky-sci">${esc(c.bilim)}</p>
    <p><b>${L2('Olası nedenler:', 'Likely causes:')}</b></p><ul>${c.R.olasi.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p><b>${L2('Düzeltme ve drill:', 'Fixes and drills:')}</b></p><ul>${c.R.dril.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p class="ky-cue">${L2('İpucu', 'Cue')}: “${esc(c.R.ipucu)}”</p></article>`; };
  const item = it => it.auto
    ? `<li class="${cls(it.s)}"><span>${esc(it.lbl)}</span><em>${L2('ölçüldü', 'measured')}: ${esc(it.txt)}</em>${pill(it.s)}</li>`
    : `<li class="eye"><span>${esc(it.lbl)}<small>${esc(it.hint)}</small></span><em>${L2('gözle', 'by eye')}</em><select data-obs="${it.id}" aria-label="${esc(it.lbl)}">${Object.entries(OBS_V).map(([k, v]) => `<option value="${k}"${(OBS[it.id] || '') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></li>`;
  let sec = 0; const h = t => `<h4>${++sec}. ${t}</h4>`;
  out.innerHTML = `
  <div class="ky-head"><div><h3>${esc(A.view)}</h3><p>${L2(`${A.n} çekiş değerlendirildi${A.total > A.n ? ' (ilk, yarım kalan çekiş hariç)' : ''}`, `${A.n} strokes assessed${A.total > A.n ? ' (first, partial stroke left out)' : ''}`)} · ${A.src === 'demo' ? L2('örnek çizim', 'sample drawing') : A.src === 'camera' ? L2('canlı kamera', 'live camera') : L2('yüklenen video', 'uploaded video')} · ${L2('boy', 'height')} ${A.H} cm · ${today()}</p></div>
   <p class="ky-big"><b>${f(A.index)}</b><small>${L2('/100 teknik indeks', '/100 technique index')}</small></p></div>
  <div class="ky-pils">${A.pillars.map(p => `<div class="ky-pil ${cls(p.s)}"><b>${esc(p.ad)}</b><strong>${f(p.s)}</strong><span class="ky-bar2"><i style="width:${Math.round(Math.max(0, Math.min(100, p.s)))}%"></i></span><small>${esc(p.d)}</small></div>`).join('')}</div>
  ${h(L2('Özet', 'Summary'))}<p>${esc(A.verdict)}</p>
  ${A.focus.length ? `<div class="ky-focus"><b>${L2('Bu haftanın odağı:', 'Focus for this week:')}</b> ${A.focus.map(c => `${esc(low(c.R.ad))} (“${esc(c.R.ipucu)}”)`).join(L2(' ve ', ' and '))}.${A.links.length ? L2(' Seçim kök nedene göre yapıldı.', ' Chosen by root cause.') : ''}</div>` : `<div class="ky-focus ok"><b>${L2('Odak:', 'Focus:')}</b> ${L2('ölçülen kontrollerin hepsi hedefte. Aynı kaliteyi daha yüksek tempoda ve yorgunken koruyun.', 'every measured check is on target. Keep the same quality at higher rates and when tired.')}</div>`}
  ${h(L2('Zaman ve ritim', 'Timing and rhythm'))}${step1Html(A, o)}<p>${esc(A.rhythm)}</p>
  ${h(L2('Teknik kontroller', 'Technique checks'))}
  <div class="ky-scroll"><table class="ky-t"><thead><tr><th>${L2('Kontrol', 'Check')}</th><th>${L2('Alan', 'Area')}</th><th>${L2('Ortanca', 'Median')}</th><th>${L2('Hedef', 'Target')}</th><th>${L2('Hedefte', 'On target')}</th><th>${L2('Durum', 'Status')}</th></tr></thead><tbody>${A.checks.map(ck).join('')}</tbody></table></div>
  ${A.good.length ? `<p><b>${L2('Güçlü yönler:', 'Strengths:')}</b></p><ul>${A.good.map(c => `<li><b>${esc(c.R.ad)}:</b> ${L2(`ortanca ${esc(c.fmt(c.med))}, ${c.ok}/${A.n} çekiş hedefte.`, `median ${esc(c.fmt(c.med))}, ${c.ok}/${A.n} strokes on target.`)}${A.intermittent.includes(c) ? L2(' Birkaç çekişte bozuluyor; tutarlılık üzerinde durun.', ' It slips on a few strokes; work on consistency.') : ''}</li>`).join('')}</ul>` : ''}
  ${A.issues.length ? `${h(L2('Kök neden analizi ve düzeltme', 'Root cause and fixes'))}<p class="ky-hint">${L2('Görünen hata çoğu zaman başka bir hatanın telafisidir (Pace: “uyarı lambasını değil, arızayı giderin”). Kök nedenler önce gelir.', 'A visible fault is often a compensation for another one (Pace: “fix the fault, not the warning light”). Root causes come first.')}</p>${[...A.issues].sort((a, b) => (rootOf(a) ? 1 : 0) - (rootOf(b) ? 1 : 0) || a.ms - b.ms).map(issue).join('')}` : ''}
  ${h(L2('Koordinasyon kontrol listesi', 'Coordination checklist'))}
  <p class="ky-hint">${L2('Ölçülen maddeler otomatik değerlendirildi. <b>Gözle</b> işaretli maddeleri videoyu izleyerek siz doldurun; seçimleriniz kopyalanan metne eklenir.', 'Measured items are scored automatically. Fill in the <b>by eye</b> items while watching the video; your choices go into the copied text.')}</p>
  ${A.LIST.map(g => `<div class="ky-grp"><h5>${esc(g.h)}</h5><ul class="ky-list">${g.items.map(item).join('')}</ul></div>`).join('')}
  ${A.fatigue ? `${h(L2('Set içinde değişim', 'Change through the piece'))}<p>${esc(A.fatigue)}</p>` : ''}
  <h4>${L2('Antrenman yöntemi', 'How to train it')}</h4><ul>
   <li>${L2('Bir seferde tek bir öğe değiştirin; değişikliği kısa ve bilinçli tekrarlarla yaptırın, sonra yeniden ölçün.', 'Change one element at a time, in short deliberate repetitions, then measure again.')}</li>
   <li>${L2('Sporcunun kendisinin hissedemediği şeyler için olumlu geri bildirim verin. Tempo ya da 100 m’deki çekiş sayısı gibi ölçülebilir hedefler motive eder.', 'Give positive feedback on what the athlete cannot feel. Measurable targets such as rate or strokes per 100 m motivate.')}</li>
   <li>${L2('Teknik antrenmanda telafi hareketlerini kaldırın; tekne yavaşlasa da hatanın kendisi görünür olur.', 'In technique sessions remove the compensations: the boat slows, but the real fault shows.')}</li>
   ${A.row ? `<li>${L2('Tempoyu değiştirirken sürüşün hızını değil geri dönüşün süresini değiştirin; sürüş her tempoda aynı güçte kalsın.', 'When changing the rate, change the length of the recovery, not the speed of the drive; keep the drive equally strong at every rate.')}</li>` : isFinite(A.water) && A.side && A.water < 60 ? `<li>${L2('%tWater düşükken kuvvet çalışmasını düşük tempoyla yapmayın: hava fazı uzar ve ivmelenme kuvveti artar. Pace burna takılan hidrodinamik frenle çalışmayı önerir; fren 100 m süresini 4 sn artırınca %tWater yaklaşık 8 puan düşürülebilir.', 'With a low %tWater, do not train strength at low rates: the air phase grows and so does the acceleration force. Pace recommends a hydrodynamic brake on the bow; a brake adding 4 s per 100 m allows about 8 points less %tWater.')}</li>` : ''}
   <li>${L2('Aynı teknikle farklı tempolarda çalışın; yalnız tempo değişsin, çekişin şekli değişmesin.', 'Practise the same technique at different rates: only the rate changes, not the shape of the stroke.')}</li></ul>
  <h4>${L2('Ölçüm güveni', 'Measurement confidence')}</h4><ul class="ky-conf">${A.conf.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  <h4>${L2('Kaynaklar', 'Sources')}</h4><ul class="ky-src">
   <li>A. Pace, <i>Complements to the Base Technique in Sprint Kayak: Methods of Evaluation</i>${L2(' ve 2. İtalyanca baskısı', ' and its 2nd Italian edition')}: ${L2('meta-teknik, Step 1 ve Step 2 ölçümleri, üç yarıçap, %tWater, intra-push ve extra-pull; kürek örnekleri.', 'meta-technique, Step 1 and Step 2 measures, the three radii, %tWater, intra-push and extra-pull; rowing examples.')}</li>
   ${A.row ? '' : `<li>J. Župančič Regent, <i>Coordination in Sprint Kayaking</i> (2018): ${L2('tekneyi, palayı ve güç aktarımını yönetmek.', 'managing the boat, the paddle and power transfer.')}</li>`}
   <li>A. Nikonorov, <i>Sprint kayak technique</i> ${L2('video serisi', 'video series')}: 01 Setup, 03 Make a “Pivot”, 04–06 Manage rotation.</li></ul>`;
}

function plain(A, note) {
  const L = [], o = A.s1 || step1(A);
  L.push(L2('KULVAR TEKNİK ANALİZ RAPORU', 'KULVAR TECHNIQUE REPORT') + ' — ' + today());
  L.push(`${A.view} · ${A.n} ${L2('çekiş', 'strokes')} · ${L2('teknik indeks', 'technique index')} ${f(A.index)}/100`);
  L.push(A.pillars.map(p => `${p.ad} ${f(p.s)}`).join(' · '), '');
  L.push(L2('ÖZET: ', 'SUMMARY: ') + A.verdict);
  if (A.focus.length) L.push(L2('ODAK: ', 'FOCUS: ') + A.focus.map(c => `${c.R.ad} — “${c.R.ipucu}”`).join('; '));
  L.push('', L2('ZAMAN VE RİTİM:', 'TIMING AND RHYTHM:'), '- ' + A.rhythm);
  if (isFinite(o.v)) L.push(`- ${f(o.v, 2)} m/s` + (isFinite(o.n100) ? `, n100 ${f(o.n100, 1)}, ${f(o.adv, 2)} m` : '') + (isFinite(o.P) ? `, ${f(o.P)} W, ${f(o.Favg)} N` : ''));
  if (isFinite(o.TotA)) L.push(`- ${L2('Açısal sektör', 'Angular sector')} ${f(o.TotA)}°` + (isFinite(o.R1) ? `, R1 ${f(o.R1, 2)} m` : ''));
  L.push('', L2('KONTROLLER:', 'CHECKS:'));
  A.checks.forEach(c => L.push(`- [${A.pil[c.pil]}] ${c.R.ad}: ${L2('ortanca', 'median')} ${c.fmt(c.med)} (${L2('hedef', 'target')} ${c.R.hedef(A.H)}), ${c.ok}/${A.n} → ${LV[c.lvl][0]}`));
  if (A.links.length) { L.push('', L2('KÖK NEDEN:', 'ROOT CAUSE:')); A.links.forEach(l => L.push(`- ${l.sym.R.ad} ← ${l.root.R.ad}: ${l.why}`)); }
  A.issues.forEach((c, i) => L.push('', `${i + 1}. ${c.R.ad.toLocaleUpperCase(LOC)}`, L2('Neden önemli: ', 'Why it matters: ') + c.R.neden, c.bilim, L2('Drill: ', 'Drills: ') + c.R.dril.join('; ')));
  L.push('', L2('KOORDİNASYON KONTROL LİSTESİ:', 'COORDINATION CHECKLIST:'));
  A.LIST.forEach(g => { L.push(g.h + ':'); g.items.forEach(it => L.push(it.auto ? `- ${it.lbl}: ${isFinite(it.s) ? LV[lvlOf(it.s)][0] : L2('ölçülmedi', 'not measured')} (${it.txt})` : `- ${it.lbl}: ${OBS_V[OBS[it.id] || '']} (${L2('gözle', 'by eye')})`)); });
  if (A.fatigue) L.push('', L2('SET İÇİ DEĞİŞİM: ', 'CHANGE THROUGH THE PIECE: ') + A.fatigue);
  if (note) L.push('', L2('ANTRENÖR NOTU: ', 'COACH’S NOTE: ') + note);
  return L.join('\n');
}

const say = m => { const s = $('#ky-msg'); s.textContent = m; clearTimeout(say.h); say.h = setTimeout(() => s.textContent = '', 4000); };
const empty = () => { LAST = null; for (const k in OBS) delete OBS[k]; $('#ky-out').innerHTML = `<p class="ky-empty">${L2('Video, kamera ya da örnekle en az birkaç çekiş analiz edildikten sonra <b>Sonucu yorumla</b> düğmesine basın. Yüklenen video bittiğinde rapor kendiliğinden yazılır.', 'After a few strokes have been analysed from a video, the camera or the sample, press <b>Interpret the result</b>. When an uploaded video ends the report is written automatically.')}</p>`; $('#ky-copy').disabled = $('#ky-print').disabled = true; };
const showFor = () => { const K = window.HA; box.hidden = !(K && RULES[K.key()]); };
$('#ky-run').addEventListener('click', render);
document.addEventListener('change', e => { const s = e.target.closest('[data-obs]'); if (s) OBS[s.dataset.obs] = s.value; });
['#ky-t100', '#ky-v', '#ky-ain', '#ky-aout', '#ky-sex'].forEach(id => { const el = $(id); if (el) el.addEventListener('change', () => { if (LAST) render(); }); });
$('#ky-copy').addEventListener('click', async () => { if (!LAST) return; try { await navigator.clipboard.writeText(plain(LAST, $('#ky-note').value.trim())); say(L2('Rapor panoya kopyalandı', 'Report copied to the clipboard')); } catch (e) { say(L2('Kopyalanamadı', 'Could not copy')); } });
$('#ky-print').addEventListener('click', () => window.print());
addEventListener('ha:end', () => { if (box.hidden) return; render(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
addEventListener('ha:reset', empty);
addEventListener('ha:ex', () => { showFor(); const row = window.HA && ROW(window.HA.key()); document.querySelectorAll('[data-ky-paddle]').forEach(el => { el.hidden = row; }); empty(); });
showFor(); empty();
dispatchEvent(new Event('ha:ex'));
})();
