# Mekan: şimdiye kadarki konuşmanın özeti

## Fikir
Discord mantığında çalışan bir **sesli ve yazılı sohbet uygulaması**. Uzun vadede Sanalika gibi kendi dünyası olan
sosyal alanlar da olacak: avatarla gezilen odalar, birlikte film/video izleme, mini oyunlar.
Şartlar: **Windows .exe** olarak dağıtılacak, **hesap ve kullanıcı adı** olacak, mümkün olduğunca **ücretsiz** yollarla yapılacak.
Sunucu, benim bilgisayarım kapalıyken de çalışmalı ki insanlar ben olmadan da konuşabilsin.

## Verilen kararlar
- **İstemci:** Electron (`client/`). Düz HTML, CSS ve JS kullanılıyor, çerçeve yok. .exe, electron-builder (NSIS) ile derleniyor.
  Derlemek için `client/exe-yap.bat` dosyası ya da GitHub Actions kullanılıyor.
- **Sunucu:** Node.js 22.13+, `ws` ve yerleşik `node:sqlite` modülü (`server/server.js`, tek dosya). Veriler `mekan.db` dosyasında.
- **Ses:** Kullanıcılar birbirine doğrudan WebRTC ile bağlanıyor, sunucu yalnızca sinyal aktarıyor. Ses kanalı başına yaklaşık 6-8 kişiye kadar rahat.
  Daha büyük odalar için ileride LiveKit kullanılacak, zor ağlar için TURN sunucusu (coturn) eklenecek.
- **7/24 barındırma:** Oracle Cloud **Always Free** sanal makinesi seçildi. Render'ın ücretsiz planı elendi, çünkü 15 dakika boşta kalınca uykuya geçiyor
  ve diskteki SQLite verisini kaybediyor. Fly.io artık yeni kullanıcılara ücretsiz değil.
  Kurulum için `server/bulut-kurulum.sh` var: systemd servisi ve Caddy ile ücretsiz wss kuruyor, alan adı DuckDNS'ten alınıyor.
  Adım adım rehber `BULUT-KURULUMU.md` dosyasında. Bulut adresi belli olunca `client/app.js` dosyasının başındaki
  `DEFAULT_SERVER_URL` değiştirilip .exe yeniden derlenecek.

## Şu an çalışanlar (sürüm 0.7)
- Kayıt ve giriş: scrypt ile şifreleme, oturum hatırlama. Herkes otomatik olarak ortak "Mekan Meydanı" sunucusuna giriyor.
- Sunucu kurma, davet koduyla katılma, sunucudan ayrılma
- Sunucu menüsü: davet kodu, **Metin/Ses türü seçerek kanal oluşturma**, roller. Kanala sağ tıklayınca kanal silme.
- **Roller:** Renk ve yetki (Yönetici, Kanalları yönet, Rolleri yönet, Üyeleri at, Üyeleri sustur). Üye listesi rollere göre gruplanıyor, sahibin yanında 👑 var.
- **Bir kişiye sağ tıklayınca:** ses seviyesi %0–200 (kişi başına hatırlanır), kendin için sessize alma, mesaj gönderme, arkadaş ekleme,
  **sunucuya davet etme** (karşı tarafa "Katıl" kartı gider), rol verme, sunucuda susturma, sunucudan atma
- **Arkadaşlar:** İstek gönderme, kabul etme, reddetme, arkadaşlıktan çıkarma ve **özel mesajlar** (💬 ana sayfa)
- **Ses:** Konuşanın etrafında yeşil halka, mikrofonu/kulaklığı kapalı ve sunucuda susturulmuş olanlarda simge
- **Ayarlar:** Mikrofon ve hoparlör seçimi, Ses etkinliği / Bas-konuş modu, **tuş atamaları**.
  Mikrofon ve ses kısayolları Electron globalShortcut sayesinde arka planda da çalışıyor. Bas-konuş tuşu yalnızca pencere öndeyken çalışıyor.
- **Ekran paylaşımı (0.4):** Electron desktopCapturer ile kendi ekran/pencere seçicimiz, 3 kalite seçeneği. Yayın yapanın yanında CANLI etiketi.
  Görüntü yalnızca "izle" diyen kişiye gönderiliyor (sinyal kanalından `{watch:true/false}`); bağlantıya sonradan video eklemek için
  "perfect negotiation" düzeniyle yeniden müzakere yapılıyor. Şimdilik ses paylaşılmıyor (loopback ses karşı tarafa kendi sesini yankı olarak geri yollar).
- **Birebir sesli arama (0.4):** yalnızca arkadaşlar arasında. Zil sesi, Kabul et/Reddet kartı, 30 sn'de cevapsız arama, arama çubuğu (mikrofon, kulaklık, ekran, kapat).
  Arama iki kişilik ses odası gibi aynı WebRTC kodunu kullanıyor. Aramaya girince ses kanalından çıkılıyor. Karşı tarafın yayını kendiliğinden açılıyor.
- **Profil (0.5):** profil fotoğrafı (istemcide 256x256 WEBP'ye kırpılıp küçültülür, sunucuda `avatars` tablosunda BLOB olarak durur,
  `/avatar/<id>?v=<sürüm>` HTTP adresinden sunulur; sunucu dosya türünü ilk baytlarından doğrular). "Hakkımda" yazısı (users.bio). Ada/fotoğrafa tıklayınca profil kartı.
- **Mesaj düzenleme/silme (0.5):** kendi mesajını düzenleme ve silme, "(düzenlendi)" etiketi, Yukarı ok ile son mesajı düzenleme, Shift+tık ile onaysız silme.
  Yeni yetki: Mesajları yönet (32), başkalarının mesajlarını siler. Özel mesajlarda yalnızca kendi mesajın.
- **Kanal izinleri (0.6):** `channel_overrides` tablosu (role_id 0 = @everyone), allow/deny bit maskeleri: VIEW=1, SEND=2, CONNECT=4, SPEAK=8.
  Hesap: varsayılan hepsi açık → @everyone ayarı → rollerin ayarları (izin kazanır). Sahip/yönetici her şeyi yapar, Kanalları yönet yetkisi olan her kanalı görür.
  Sunucu paketi kişiye özel: görülemeyen kanal hiç gönderilmez; mesaj ve ses durumu yalnızca kanalı görenlere gider. Konuşma izni yoksa `suppressed` ile mikrofon zorla kapalı.
- **Sesler (0.6):** bütün çıkış bir DynamicsCompressor sınırlayıcıdan geçer (eskiden %200 sesle kırpılıp patlıyordu). Zil/bildirim sesleri
  `sfx` nesnesinde yalnızca saf sinüs (+ bir oktav alttan tok ton), 1200 Hz alçak geçiren filtre ve yavaş zarfla üretiliyor (kullanıcı "soft, kulak tırmalamayan" sesler istedi). Kanala katılma/ayrılma sesleri var., düzeyi ayarlardan (`settings.sfxVolume`). İşletim sistemi bildirimleri sessiz.
- **Görünüm (0.7):** kullanıcı "Discord'a birebir benzemesin, bize özel olsun" dedi; "Sıcak kafe" teması ve yeni düzen seçildi.
  Üstte mekan sekmeleri (`.topbar`, `.stab`), boşluklu yüzen paneller, ses kanalları "masa" kartları (`.table-card`), baloncuk mesajlar (`.msg.mine` sağda).
  Stiller `style.css` sonundaki "0.7 · Kafe teması" bölümünde. Arayüzde "Sohbet" (yazı kanalları) ve "Masalar" (ses kanalları) adları kullanılıyor.
  Sesler 0.6'daki yumuşak hâliyle kalıyor; kullanıcı beğendi, değiştirilmemeli.
- Otomatik test: playwright-core ile iki Electron penceresi açılıp kayıt, mesaj, ses kanalı, ekran paylaşımı, arama, profil ve mesaj düzenleme uçtan uca denendi (gerçek ekran yakalama 1280x720/30 doğrulandı).

## Bilinen eksikler ve sınırlar
- Kullanıcı engelleme ve şikayet henüz yok
- Bas-konuş arka planda çalışmıyor
- Aynı bilgisayarda tek Mekan penceresi açılabiliyor (single instance lock)
- .exe imzasız olduğu için Windows SmartScreen uyarısı çıkıyor
- Herkese açık kullanıma geçmeden önce wss (Caddy) ve moderasyon şart. Platformu gençler de kullanabilir, KVKK da düşünülmeli.

## Yol haritası (sıradaki adımlar)
1. ✅ Hesaplar, sunucular, yazı ve ses kanalları
2. ✅ Arkadaşlar, özel mesaj, roller, sağ tık menüsü, kişi başı ses seviyesi, tuş atamaları
3. ✅ Ekran paylaşımı ve birebir sesli arama (0.4), profil fotoğrafı ve mesaj düzenleme/silme (0.5), kanal izinleri (0.6). **Sırada:** engelleme ve şikayet.
4. Sinema odası: YouTube IFrame API ile herkesin aynı anda izlemesi, ekran paylaşımıyla film izleme
5. Sanalika tarzı 2D dünya: Phaser/PixiJS ile izometrik odalar, avatarla gezinme, yakınlık sesi
6. Oda içi mini oyunlar (XOX, tavla, okey, bilgi yarışması)
7. Avatar kıyafetleri, oda dekorasyonu, sanal para

## Yapılacak küçük işler
- ✅ Proje GitHub'da: https://github.com/adnanerdem2000-sudo/mekan (gizli depo). Her gönderimde Actions .exe'yi derler (Actions → son çalıştırma → Artifacts → Mekan-Kurulum). Derleme ayarında yayınlama kapalı (--publish never); açılırsa izin hatasıyla düşer.
