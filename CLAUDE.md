# Mekan: proje notları

Mekan, Discord tarzı bir masaüstü sohbet uygulaması (Electron istemcisi + Node.js sunucusu).
Uzun vadeli hedef: Sanalika tarzı sosyal alanlar (2D dünya, sinema odası, mini oyunlar). Yol haritası BENİOKU.md dosyasında.
Kullanıcıyla Türkçe konuş. Arayüz metinleri ve kod yorumları da Türkçe.

## Yapı
- `server/core.js`: Sunucunun asıl mantığı (`createMekan({ db, ... })`). Hem Node sunucusu hem Cloudflare sürümü bunu kullanır; yeni özellikler buraya yazılır.
  Hesaplar (scrypt ile şifrelenir), sunucular, kanallar, roller ve yetkiler (bit maskesi: ADMIN=1, MANAGE_CHANNELS=2, MANAGE_ROLES=4, KICK=8, MUTE_MEMBERS=16, MANAGE_MESSAGES=32; ALL_PERMS=63),
  arkadaşlar, özel mesajlar, birebir aramalar (`call_*` işleyicileri, bellekteki `calls` haritası) ve WebRTC sinyal aktarımı burada.
  İstemciyle JSON mesajlarla haberleşir: `{ t: 'mesaj_türü', ... }`. İşleyiciler `handlers` nesnesindedir.
  Şifreler Node'da scrypt, Cloudflare'de PBKDF2 (`pbkdf2$<tur>$<hex>`) ile saklanır; doğrulama ikisini de tanır.
- `server/server.js`: Node girişi. `ws` (WebSocket) ve Node'un yerleşik `node:sqlite` modülüyle core.js'i çalıştırır (Node 22.13+).
- `cloudflare/`: Ücretsiz ve kartsız bulut sürümü (Cloudflare Workers + SQLite'lı tek Durable Object "mekan"). `src/index.js`, core.js'i DO SQLite'ı üzerinde (`prepare().get/all/run` taklidiyle) çalıştırır.
  Ücretsiz planda istek başına 10 ms işlemci sınırı var: ağır işlemlerden kaçın. Yerelde: `cd cloudflare && npm run dev` (port 8787). Kurulum: CLOUDFLARE-KURULUMU.md.
- `client/`: Electron uygulaması. `main.js` pencereyi açar ve genel kısayolları yönetir, `preload.js` kısayol ve ekran kaynağı seçme köprüsüdür (ekran paylaşımı: `desktopCapturer` + `setDisplayMediaRequestHandler`).
  `index.html`, `style.css` ve `app.js` çerçevesiz, düz JS arayüzdür.
  Ses: kişiler birbirine doğrudan WebRTC ile bağlanır (arama da aynı eş kodunu kullanır). Yeniden müzakere "perfect negotiation" düzeniyle yapılır; ekran yayını yalnızca `watch` isteyen eşe eklenir. Uzaktan gelen ses GainNode'dan geçer (kişi başı %0–200 ses seviyesi için).
  `DEFAULT_SERVER_URL`, `app.js` dosyasının başındadır.
- `server/bulut-kurulum.sh`: Ubuntu bulut makinesine (Oracle Always Free) systemd + Caddy (wss) + coturn kurulumu yapar (Cloudflare'e alternatif).
- `.github/workflows/exe-derle.yml`: Windows .exe'yi GitHub Actions'ta derler.

## Çalıştırma
- Sunucu: `cd server && npm install && npm start` (port 3000)
- İstemci: `cd client && npm install && npm start`
- .exe: `cd client && npm run dist` → `client/dist/Mekan-Kurulum-<sürüm>.exe`

## Notlar
- Veritabanı şeması `CREATE TABLE IF NOT EXISTS` ile kurulur. Yeni sütun eklerken eski veritabanları için `addColumn(tablo, sütun, tanım)` yardımcısıyla geçiş yazılmalı.
- Profil fotoğrafları `avatars` tablosunda; sunucu bunları HTTP'den `/avatar/<id>?v=<sürüm>` olarak verir. Kullanıcı listesi taşıyan paketlerde `av` (fotoğraf sürümü, 0 = yok) alanı bulunur; istemci bunu `avatars` haritasında tutar.
- Kanal izinleri: `channelPerms(userId, kanal)` (sunucu) ve `channel_overrides` tablosu. `serverPayload(s, userId)` kişiye özeldir; kanala ait yayınlar için `sendToServer` yerine `sendToChannel` kullanılmalı (kanalı göremeyene veri sızmasın).
- Arayüz, sunucudan gelen tam `server_update` paketleriyle yeniden çizilir. Kullanıcı girdisi her zaman `esc()` ile kaçırılmalı.
