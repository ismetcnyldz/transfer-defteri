# Transfer Defteri — Proje Durumu (31 Ekim 2026)

Bu dosya yeni bir Claude sohbetinde kaldığımız yerden devam etmek için özet.

## Ne yapıldı
- **Uygulama (operatör):** `index.html` — rezervasyon listesi (tarihe göre), form, otel/havalimanı/ilçe otomatik tamamlama, fotoğraf, hatırlatma, ödeme durumu, müşteri linki paneli, Ayarlar (firma adı, WhatsApp, plaka, link kısa adı), ilk girişte şifre değiştirme, süresi dolan firma duvarı, **Yönetim paneli** (sadece platform yöneticisi).
- **Müşteri formu:** `r/index.html` — TR/EN/RU/DE, `r/?c=<slug>`; kısa yol `/<slug>` (`404.html` yönlendirir). Fiyat gösterilmez.
- **Yer listesi:** `places-data.js` (21 havalimanı, 134 ilçe/köy, ~370 otel).
- **Veritabanı:** Supabase projesi `transfer-defteri` (ref `ppqfcasjawbbfohjnvjr`, Zürih). Şema: `supabase/001_schema.sql`, `supabase/002_admin.sql` (uygulanmış durumda). Tablolar: companies, members, bookings, places, settings, payments, platform_admins, platform_settings, app_assets (kullanılmıyor). RLS açık; müşteri formu `submit_booking` RPC ile yazar.
- **Giriş:** kullanıcı adı + şifre (e-posta `kullaniciadi@firma.transferdefteri.net` olarak saklanır) veya e-posta. "Confirm email" KAPALI (ücretsiz plan e-posta sınırı). Platform yöneticisi: kenzcn0@gmail.com.
- **Abonelik modeli:** 30 gün deneme, aylık 250 TL, yıllık 3000 TL (platform_settings'ten değişir). Ödeme kaydı yönetici panelinden elle; IBAN ve destek WhatsApp panelden girilir.
- **Yayın:** GitHub Pages, repo `ismetcnyldz/transfer-defteri`, branch main. Özel alan adı **transferdefteri.net** (Natro, müşteri no 910554; DNS: 4 A kaydı GitHub IP'leri + www CNAME). HTTPS DNS yayılınca GitHub Pages ayarından "Enforce HTTPS" işaretlenecek.
- Eski adres: https://ismetcnyldz.github.io/transfer-defteri/ (CNAME eklendiği için artık transferdefteri.net'e yönlenir).

## Adresler
- Uygulama / giriş: https://transferdefteri.net
- Müşteri formu (kurucu firma): https://transferdefteri.net/vip
- Firma kayıt (kendi kendine): https://transferdefteri.net/#kayit (yönetici genelde panelden açar)

## Kalanlar / sıradaki işler
1. HTTPS kontrolü ve "Enforce HTTPS".
2. Yönetim paneli ilk kullanım: Platform ayarları (WhatsApp, IBAN, uygulama adresi = https://transferdefteri.net), ilk firmalar.
3. Tasarım: daha renkli/kurumsal görünüm, logo, WhatsApp link önizlemesi (og:image), plaka rozeti büyütme.
4. Ekran görüntüsünden otomatik doldurma (AI ile WhatsApp mesajı okuma).
5. Raporlar (ciro/kâr), şoför/araç listesi, gerçek push bildirimi.
6. Mağaza (Google Play / App Store) sürümü — kış.

## Notlar
- Supabase ücretsiz plan: 1 hafta erişilmezse proje uyur (panelden uyandırılır).
- Natro .net yenileme ~26,49 $/yıl; DNS servisi 0,10 $/ay.
- Kod güncellemeleri: Claude GitHub'a push eder, Pages 1–2 dk içinde yayınlar.

## 21 Kasım 2026
- transferdefteri.net artık tanıtım sitesi (index.html + site/img). Uygulama /app/ altında. Telefona kurulu uygulama (standalone) ve şifre sıfırlama bağlantıları kökten /app/'e yönlendirilir.
- Müşteri linkleri değişmedi: /r/?c=slug, /k/?c=slug, kısa /slug.
- Uygulamada ikon seti (IC, ic()), bölüm başlıklarına renkli ikon (decorateSections).
- Ayarlar: kullanıcı adı değiştirme (change_username RPC), yetkili adı, e-posta, adres, web/instagram.
- Güvenlik: companies_protect tetikleyicisi — firmalar plan/bitiş/durum/kullanıcı adını REST ile değiştiremez (supabase/008_account.sql).
- Admin panelinde firma kaydedince firma adı artık ezilmiyor.

## 25 Kasım 2026
- 3D ikonlar (app/ic3d/*.webp), 3D amblem rozeti, uygulama simgesi, giriş ekranı fotoğrafı.
- Kendi kendine üyelik: public_signup RPC (supabase/009_signup.sql), /app/#kayit.
- Şoförler (settings.drivers), rezervasyona şoför atama + "Şoföre gönder", "Günün işlerini paylaş" (bugün/yarın, şoföre göre), Flightradar24 uçuş takip linki, acenta linki (?a=Ad → bookings.agent). supabase/010_drivers.sql.

## 25 Kasım – karşılama içeriği
- Melita Transfer'e ait karşılama yazısı/fotoğraf/video kaldırıldı (companies.meeting = {}), media/melita-transfer silindi. Eski metin supabase/005_meeting.sql içinde duruyor. Her firma kendi karşılamasını Ayarlar > Karşılama'dan ekler.

## 25 Kasım – U-ETDS
- 011/012 SQL çalıştırıldı: yolcu kimlik alanları (nat/sex/doc), bookings.plate, uetds_status/ref/msg/at, uetds_accounts (şifre geri okunmaz, uetds_save RPC), onaylanınca otomatik sıraya alma tetikleyicisi, iptal/silmede iptal sırası, uetds_claim/uetds_unstick (service_role).
- Müşteri formu: firma U-ETDS açtıysa her yolcu için uyruk/cinsiyet/pasaport ister; gizlilik notu.
- Uygulama: Ayarlar → U-ETDS, şoför TC, plaka, rezervasyonda eksik listesi ve "bildir" düğmesi, kartta durum.
- uetds-worker/: sabit IP sunucuda çalışacak gönderici (alan adları WSDL ile doğrulanacak). UETDS_IP sabiti sunucu kurulunca doldurulacak.
- Siteye "Telefona yükleme" bölümü.
- Gizlilik/Kullanım sayfaları /home/claude/work/*_body.html + build_legal.py ile hazır; firma unvan/adres/e-posta gelince yayınlanacak.

## 4 Aralık 2026 — Güvenlik sertleştirme
- Hukuki sayfalar: /gizlilik/ (KVKK aydınlatma), /sozlesme/ (kullanıcı sözleşmesi); kayıt formunda zorunlu onay kutusu. Hizmet sağlayıcı: Çağatay Yıldız.
- `supabase/013_guvenlik.sql` CANLIDA UYGULANDI: IP bazlı hız sınırı (müşteri formu: IP başına 10 dk'da 8 / günde 40, firma başına saatte 120; üyelik: IP başına 10 dk'da 3 / günde 6), üyelikte şifre ≥ 8, yönetici/firma fonksiyonları ziyaretçiye (anon) kapalı. IP `cf-connecting-ip` başlığından okunuyor (canlıda doğrulandı).
- Sayfalara CSP meta etiketi; supabase-js 2.45.4 SRI (integrity) ile kilitli — sürüm değişirse hash de güncellenmeli.
- Giriş sayfasında başka sitenin içine gömülme (clickjacking) koruması.
- robots.txt + sitemap.xml eklendi.
- Kalan: alan adı DNS'i Natro'da → DMARC/SPF ve Cloudflare kalkanı yok; Cloudflare'e taşınması önerilir.
- DNS artık Cloudflare'de (4 Aralık 2026): NS albert/clarissa.ns.cloudflare.com, kayıtlar turuncu bulut (proxy), SSL Full, HTTPS zorunlu, TLS ≥1.2, HSTS, güvenlik başlıkları (Transform Rule), SPF "-all", DMARC p=reject. Natro'da transfer kilidi açık (Transfer Edilemez). Search Console'da URL ön eki mülkü doğrulandı, sitemap gönderildi.
- Supabase: standart kayıt (auth signup) KAPALI — hesaplar yalnızca public_signup / admin_create_company ile açılır. Şifre alt sınırı 8. 014_danisman.sql uygulandı.

## 21 Aralık 2026 — Hesap türü
- companies.kind: solo (kendi aracıyla) / firma (varsayılan). 015_kind.sql canlıda.
- Üyelikte "Nasıl çalışıyorsunuz?" seçimi; Ayarlar → Firma üstünde geçiş. Solo: şoför bölümü/seçimi, günün işlerini paylaş, acente linki gizli (U-ETDS açıksa şoför bilgisi bölümü görünür).
- 016_cari.sql canlıda: bookings.bill_to (customer/agent), settings.agents.
- Firma hesaplarında "Cari & hakediş": acente alacak/borç (açık, bu ay, geçen ay), ekstre WhatsApp, toplu tahsil/ödendi; şoför hakedişi (Kime ödenecek boşsa atanmış şoföre sayılır), döküm WhatsApp. Rezervasyonda Acente/otel alanı ve "ücreti acente ödeyecek" anahtarı; Ayarlar → Acenteler.
- Site özellik listesi güncellendi (şoföre iş, acente cari, hakediş, U-ETDS hazır, uçuş takibi, tek araç/firma) + SSS "Tek aracım var".
- Demo: /app/?demo=1 → app/demo-sb.js tarayıcı içi sahte veri katmanı (sunucuya hiçbir şey gitmez); sitede "Demo'yu dene" düğmesi.

## 21 Aralık 2026 — iyzico abonelik (hazır, KAPALI: app SUBS_ON=false)
- 017_subscription.sql canlıda: subscriptions tablosu, payments.ext_ref, td.allow_billing bayrağı, sub_apply (yalnız service_role; aynı sipariş iki kez sayılmaz; denemede abone olanın kalan deneme günleri korunur). Geri alınan testle doğrulandı.
- Edge Function "billing" yayında (Verify JWT kapalı; oturumu kod doğruluyor). İşlemler: setup (platform yöneticisi), start, callback, cardback, webhook, cancel, card, sync. Kaynak: supabase/functions/billing/index.ts
- Gerekli Secrets (Supabase → Edge Functions → Secrets, kullanıcı girer): IYZICO_API_KEY, IYZICO_SECRET_KEY, IYZICO_BASE (sandbox: https://sandbox-api.iyzipay.com).
- iyzico panelinde bildirim adresi: https://ppqfcasjawbbfohjnvjr.supabase.co/functions/v1/billing?a=webhook
- Ödeme sayfası: /odeme/?plan=monthly|yearly, kart güncelleme /odeme/?mode=card. Ayarlar → Hesap altında abonelik kutusu; süre dolunca duvarda "Kartla abone ol".
- CANLIYA GEÇERKEN: SUBS_ON=true; sozlesme/index.html "3. Deneme süresi ve ücret" maddesindeki "havale/EFT… otomatik çekim yapılmaz" cümleleri kartla otomatik yenilemeyi anlatacak şekilde güncellenmeli; iyzico canlı başvurusu.
- Bilet görseli: onaylı rezervasyonda iletişim çubuğunda "Bilet görseli" → müşterinin dilinde (tr/en/de/ru) PNG onay kartı (firma adı, plaka, yolcu, tarih, uçuş, nereden/nereye, kişi, araç, şoför, dönüş, ücret [acente ödüyorsa gizli], rez. no, iletişim). Telefonda Paylaş → WhatsApp; masaüstünde indir + WhatsApp aç.
- Logo: Ayarlar → Firma → Logo yükle (PNG 400px, media/{company}/logo-*.png, companies.logo_url). Bilet, müşteri formu (r/) ve karşılama sayfasında (k/) görünür; bilet çiziminde CORS sorunu olursa logosuz yedek.
- Fiyat listesi: settings.prices [{area,vehicle,price,cur}] (018_prices.sql canlıda). Ayarlar → Fiyat listesi; rezervasyonda bölge/araç/otel değişince boş (ya da otomatik doldurulmuş) tutara yazılır, dönüşlüde dönüşe de. Elle yazılan tutar korunur.
- Şoför ekranı: 019_driver_screen.sql canlıda (bookings.trip_state/ret_trip_state, driver_links, driver_link [firma], driver_jobs & driver_set_state [anon, token ile]). Sayfa /s/?t=TOKEN. Ayarlar → Şoförler → "Şoför ekranı" ile link (WhatsApp/kopyala/yenile). Kartlarda "Şoför yolda / Yolcu araçta / Bırakıldı". Tek yön işte "Bıraktım" durumu Tamamlandı yapar.
