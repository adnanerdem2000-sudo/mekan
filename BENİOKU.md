# Mekan, sürüm 0.7

Discord tarzı bir masaüstü sohbet uygulaması.

**Hesap ve sosyal**
- Kullanıcı adı ve şifreyle hesap açma ve giriş (uygulama oturumu hatırlar)
- **Arkadaş sistemi:** kullanıcı adıyla ya da sağ tıkla istek gönderme, kabul etme, reddetme, arkadaşlıktan çıkarma
- **Özel mesajlar** (sol üstteki 💬 düğmesi): okunmamış mesaj ve gelen istek sayısı burada görünür

**Sunucular ve kanallar**
- Herkesin otomatik girdiği ortak "Mekan Meydanı" sunucusu
- Kendi sunucunu kurma, davet koduyla katılma
- **Sunucu menüsü** (sunucu adına tıkla): davet kodu, **Kanal oluştur (Metin / Ses türü seçerek)**, Roller, Sunucudan ayrıl
- Kanala sağ tıkla: kanala katıl, kanal oluştur, kanalı sil

**Roller ve yetkiler**
- Renkli roller. Yetkiler: Yönetici, Kanalları yönet, Rolleri yönet, Üyeleri at, Üyeleri sustur, Mesajları yönet
- Üye listesi rollere göre gruplanır, isimler rol renginde görünür, sunucu sahibinin yanında 👑 çıkar

**Bir kişiye sağ tıklayınca**
- **Ses seviyesi %0–200** (kişi başına ayarlanır ve hatırlanır)
- **Sessize al** (yalnızca senin için)
- Mesaj gönder, Arkadaş ekle, **Sunucuya davet et ›** (karşı tarafa "Katıl" düğmeli davet kartı gider)
- Yetkin varsa: Roller ›, Sunucuda sustur, Sunucudan at

**Ses**
- Ses kanalında konuşanın etrafında yeşil halka, mikrofonu, kulaklığı kapalı ya da sunucuda susturulmuş olanlarda simge
- Mikrofon ve kulaklık kapatma
- **Ayarlar (⚙):** mikrofon ve hoparlör seçimi, **Ses etkinliği / Bas-konuş** modu
- **Tuş atamaları:** mikrofonu aç/kapat, sesi aç/kapat (Mekan arka plandayken, oyunun içindeyken bile çalışır) ve bas-konuş

**Mekan'a özel görünüm** *(yeni)*
- Sıcak "kafe" teması: koyu kahve zemin, kehribar vurgular, boşluklu ve yuvarlak köşeli yüzen paneller
- Sunucular ("mekanlar") üst çubukta sekme olarak durur; yanında Arkadaşlar, **+ Mekan aç** ve **Davetle katıl**
- Ses kanalları **masa** kartlarıdır: başlığa tıklayınca masaya oturursun, oturanlar kartın içinde görünür, boş masada "Boş masa · otur" yazar
- Mesajlar baloncuk: senin mesajların sağda kehribar baloncukta, diğerleri solda

**Kanal izinleri**
- Kanala sağ tıkla → **Kanal izinleri** (Kanalları yönet yetkisi gerekir)
- **Özel kanal** anahtarı: kanalı herkesten gizler, yalnızca izin verdiğin roller görür (listede 🔒 simgesi)
- @everyone ve her rol için ayrı ayrı: Kanalı görüntüle, Mesaj gönder (yazı); Kanalı görüntüle, Bağlan, Konuş (ses). Her izin: ✕ yasak / varsayılan / ✓ izin
- Rol ayarı @everyone ayarının önüne geçer; kişinin rollerinden biri izin veriyorsa izin kazanır
- Konuşma izni olmayan kişi ses kanalına girer ama mikrofonu kapalı kalır. Bağlanma izni kalkan kişi kanaldan çıkarılır
- Göremediğin kanalın adı ve mesajları bilgisayarına hiç gelmez. Sahip, yöneticiler ve kanalları yönetenler her kanalı görür

**Sesler** *(yenilendi)*
- Bütün efekt sesleri kulak tırmalamayan yumuşak tonlar: tiz üst ton yok, orta-alçak notalar, yavaş açılıp yavaş sönen sesler. Windows'un bildirim sesi artık çalmıyor
- Ses kanalına katılınca ve ayrılınca (sen ya da kanalındaki biri) kısa bir ses çalar
- Ayarlar → Ses → **Bildirim ve zil sesleri** kaydırıcısı (0 = kapalı) ve her ses için "Dinle" düğmeleri
- Bütün sesler bir sınırlayıcıdan geçer: kişi sesi %200'e açılsa ya da birkaç kişi aynı anda bağırsa bile ses patlamaz

**Profil**
- Ayarlar (⚙) → Profil: **profil fotoğrafı** yükle (kare olarak kırpılır, otomatik küçültülür) ya da kaldır, **Hakkımda** yazısı (190 karakter)
- Bir kişinin adına veya fotoğrafına tıklayınca **profil kartı** açılır: fotoğraf, çevrim içi durumu, ne zamandan beri Mekan'da olduğu, hakkımda, Mesaj gönder / Sesli ara / Arkadaş ekle

**Mesaj düzenleme ve silme**
- Mesajın üzerine gelince ✎ (düzenle) ve 🗑 (sil) düğmeleri çıkar; sağ tıkla da yapılabilir (Metni kopyala da orada)
- Boş mesaj kutusundayken **Yukarı ok**: son mesajını düzenle. Enter kaydeder, Esc vazgeçer. Düzenlenen mesajda "(düzenlendi)" yazar
- Silerken onay sorulur, **Shift ile tıklarsan** sormadan siler
- Herkes kendi mesajını düzenler ve siler. Yeni **Mesajları yönet** yetkisi olan rol, başkalarının mesajlarını da silebilir

**Ekran paylaşımı**
- Ses kanalındayken ya da aramadayken sol alttaki ekran düğmesine bas, bir ekran ya da pencere seç, kaliteyi belirle (720p/30, 1080p/30, 1080p/15 yazı için)
- Yayın yapanın adının yanında kırmızı **CANLI** etiketi çıkar. Tıklayan izler (Tam ekran, çift tıkla tam ekran, Kapat)
- Yayın yalnızca izleyenlere gönderilir, izlemeyenin interneti harcanmaz
- Şimdilik yalnızca görüntü gider, bilgisayarın sesi gitmez

**Birebir sesli arama**
- Arkadaşını ara: özel mesaj sayfasındaki 📞 düğmesi, arkadaş listesindeki düğme ya da sağ tık → **Sesli ara**
- Karşı tarafa zil sesiyle "Kabul et / Reddet" kartı gider. 30 saniyede açılmazsa cevapsız arama olur
- Aramada mikrofon, kulaklık, ekran paylaşımı ve kapatma düğmeleri. Karşı tarafın yayını kendiliğinden açılır
- Kişi başı ses seviyesi ve sessize alma aramada da çalışır. Bir aramaya girince ses kanalından çıkılır (Discord'daki gibi)

## Nasıl çalışır?

```
[ Arkadaşının bilgisayarı: Mekan.exe ] ─┐
[ Senin bilgisayarın: Mekan.exe ]  ─────┼──>  [ Mekan sunucusu (server klasörü) ]
[ Başka biri: Mekan.exe ]  ─────────────┘     hesaplar, mesajlar, kanallar burada
```

Ses doğrudan kullanıcılar arasında akar (WebRTC). Sunucu yalnızca kimin kimle bağlanacağını ayarlar.
Bu yüzden ses trafiği sunucuya yük bindirmez.

---

## 1) Bir kere yapılacak: Node.js kur

https://nodejs.org adresinden **LTS** sürümünü (22 veya üstü) indirip kur.

## 2) Sunucuyu başlat

`server` klasöründeki **`sunucuyu-baslat.bat`** dosyasına çift tıkla.
"Mekan sunucusu 3000 portunda çalışıyor" yazısını görünce sunucu hazırdır. Pencere açık kaldığı sürece sunucu çalışır.

## 3) .exe kurulum dosyasını oluştur

Bunun için iki yol var:

**A. Kendi bilgisayarında:** `client` klasöründeki **`exe-yap.bat`** dosyasına çift tıkla.
Birkaç dakika sonra `client\dist\Mekan-Kurulum-0.7.0.exe` oluşur. Arkadaşlarına bu dosyayı gönderirsin.

**B. GitHub'da, ücretsiz:** Projeyi bir GitHub deposuna yükle. `.github/workflows/exe-derle.yml` dosyası
.exe'yi her yüklemede otomatik derler. Dosyayı **Actions** sekmesinde, son çalıştırmanın altındaki
"Mekan-Kurulum" bölümünden indirebilirsin.

> Kurulum dosyası imzasız olduğu için Windows "bilgisayarınız korundu" uyarısı gösterebilir.
> **Ek bilgi → Yine de çalıştır** diyerek devam edilir. Bu uyarının kalkması için ücretli bir kod imzalama sertifikası gerekir.

Geliştirirken .exe derlemeden denemek için `client` klasöründe `npm install` ve ardından `npm start` çalıştırabilirsin.

## 4) Arkadaşlarının bağlanması

Giriş ekranında **"Sunucu adresi"** bölümü var. Varsayılan adres `ws://localhost:3000` olup yalnızca sunucunun çalıştığı bilgisayarda işe yarar.

| Durum | Arkadaşlarının yazacağı adres | Maliyet |
|---|---|---|
| Aynı ev veya okul ağındasınız | `ws://SENIN-YEREL-IP:3000` (ör. `ws://192.168.1.25:3000`; IP'ni `ipconfig` komutuyla öğrenirsin) | Ücretsiz |
| İnternet üzerinden, senin bilgisayarından | Modemde 3000 portunu yönlendir, sonra `ws://SENIN-DIŞ-IP:3000` | Ücretsiz (bilgisayarın açık kalmalı) |
| Port açamıyorsan | playit.gg gibi ücretsiz bir tünel servisi sana bir adres verir | Ücretsiz |
| **Sunucu 7/24 açık kalsın, senin bilgisayarın kapalı olabilsin (önerilen)** | Adımlar **CLOUDFLARE-KURULUMU.md** dosyasında: Cloudflare'in ücretsiz planı, kart istemez | Ücretsiz |
| Kendi bulut makinen olsun (ses aktarıcısı dahil) | Adımlar **BULUT-KURULUMU.md** dosyasında: Oracle Cloud'un ücretsiz makinesi (kart ister) | Ücretsiz |

Windows Güvenlik Duvarı sorarsa Node.js'e **izin ver**.

---

## Bilinen sınırlar (sonraki adımlarda çözülecek)

- **Ses odası boyutu:** Herkes herkese doğrudan bağlanır. Bu yöntem bir ses kanalında yaklaşık 6-8 kişiye kadar rahat çalışır. Daha kalabalık odalar için LiveKit (açık kaynak) gibi bir ses sunucusuna geçilir.
- **Bazı ağlarda ses:** Çok sıkı ağlarda (bazı okul, şirket ve mobil ağlarda) doğrudan bağlantı kurulamayabilir. Bunun için ücretsiz ve açık kaynak bir TURN sunucusu (coturn) eklenir.
- **Şifreleme:** Herkese açık kullanıma geçmeden önce sunucunun önüne ücretsiz bir HTTPS ve WSS katmanı (ör. Caddy) koyulmalı. Adres o zaman `wss://alanadin.com` olur.
- **Moderasyon:** Kullanıcı engelleme ve şikayet etme henüz yok (mesaj silme var).
- **Bas-konuş** tuşu şimdilik yalnızca Mekan penceresi öndeyken çalışır.
- Bir bilgisayarda aynı anda tek Mekan penceresi açılabilir (Discord da böyle çalışır).

## Yol haritası

1. ✅ Hesaplar, sunucular, yazı ve ses kanalları
2. ✅ Arkadaşlar, özel mesaj, roller, sağ tık menüsü, kişi başı ses seviyesi, tuş atamaları
3. ✅ Ekran paylaşımı ve birebir sesli arama (0.4), profil fotoğrafı ve mesaj düzenleme/silme (0.5), kanal izinleri *(0.6, bu sürüm)*. Sırada: engelleme ve şikayet
4. **Sinema odası** (YouTube videosunu herkesin aynı anda izlemesi, sesli ekran paylaşımıyla film izleme)
5. Sanalika tarzı **2D dünya:** avatarla gezilen odalar ve yakınlık sesi
6. Oda içi **mini oyunlar** (XOX, tavla, okey, bilgi yarışması)
7. Avatar kıyafetleri, oda dekorasyonu, sanal para

## Dosyalar

```
server/core.js           Sunucunun asıl mantığı (hesaplar, kanallar, mesajlar, ses sinyali)
server/server.js         Node sunucusu. Veriler mekan.db dosyasında tutulur.
cloudflare/              Cloudflare (ücretsiz, kartsız) sürümü
client/main.js           Electron penceresi ve genel kısayollar
client/preload.js        Kısayollar için arayüz köprüsü
client/index.html        Arayüz
client/style.css         Görünüm
client/app.js            İstemci mantığı (sohbet + WebRTC ses)
client/build/icon.png    Uygulama simgesi
```
