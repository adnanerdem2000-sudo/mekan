# Mekan'ı Cloudflare'e taşıma (ücretsiz, kart gerekmez)

Sunucu Cloudflare'in ücretsiz planında 7/24 çalışır, senin bilgisayarının açık olması gerekmez.
Bağlantı şifrelidir (`wss://`) ve alan adı almana gerek yoktur: Cloudflare ücretsiz bir `workers.dev` adresi verir.

## 1. Hesap aç
https://dash.cloudflare.com/sign-up adresinden e-posta ve şifreyle kaydol, e-postana gelen onay bağlantısına tıkla. Kart istenmez.

## 2. Bilgisayardan Cloudflare'e giriş yap (bir kere)
PowerShell'de:

```powershell
cd C:\Users\adnan\Documents\Mekan\cloudflare
npx wrangler login
```

Tarayıcıda Cloudflare sayfası açılır, **Allow** de.

## 3. Yayınla

```powershell
npm run deploy
```

İlk yayında Cloudflare senden bir **workers.dev alt adı** seçmeni isteyebilir (ör. `adopeek`).
Sonunda şuna benzer bir adres yazar: `https://mekan.mekan-cloudflare.workers.dev`

## 4. Adresi uygulamaya göm
`client/app.js` dosyasının en başındaki satırı değiştir (`https` yerine `wss`):

```js
const DEFAULT_SERVER_URL = 'wss://mekan.mekan-cloudflare.workers.dev';
```

GitHub'a gönderince Actions yeni `.exe`'yi derler; bu sürümü kuran herkes doğrudan bulut sunucuna bağlanır.

---

## Güncelleme
Sunucu kodunu (`server/core.js`) değiştirdikten sonra `cloudflare` klasöründe `npm run deploy` yeterli. Hesaplar ve mesajlar silinmez.

## Ücretsiz planın sınırları
- Günde 100.000 istek; gelen her 20 WebSocket mesajı 1 istek sayılır (yaklaşık 2 milyon mesaj/gün).
- Veritabanı için 5 GB yer.
- Sınır aşılırsa ücret çıkmaz, o günün geri kalanında yeni istekler hata verir (her gün 03:00'te, Türkiye saatiyle, sıfırlanır).

## Bilmen gerekenler
- Bu sürümde ses aktarıcısı (TURN) yok: sesli konuşma kişiler arasında doğrudan kurulur. Ev internetlerinin çoğunda çalışır;
  çok sıkı ağlarda (bazı mobil hatlar, okul ağları) ses bağlanmayabilir. Mesajlaşma her ağda çalışır.
- Bulut sunucusu yeni ve boş bir veritabanıyla başlar: herkes orada yeniden hesap açar.
