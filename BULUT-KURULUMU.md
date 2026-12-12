# Mekan'ı buluta taşıma: bilgisayarın kapalıyken de herkes konuşabilsin

Kurulum bitince sunucu Oracle'ın ücretsiz bulut makinesinde 7/24 çalışır. Senin bilgisayarının açık olması gerekmez.
Kullanıcılar yalnızca **Mekan.exe**'yi kurar, hesap açar; yazışır ve sesli konuşur.

Kurulan şeyler (hepsi ücretsiz):
- **Mekan sunucusu** (hesaplar, mesajlar, kanallar)
- **Caddy**: ücretsiz HTTPS sertifikası, bağlantı şifreli olur (`wss://`)
- **coturn (TURN)**: ses aktarıcısı. Sıkı ağlardaki (mobil internet, okul, bazı modemler) kişiler de birbirini duyar.
  Her kullanıcıya 24 saat geçerli şifre verilir, uygulamanın içine şifre gömülmez.

Toplam süre yaklaşık 30-45 dakika ve bir kere yapılır.

---

## 1. Oracle Cloud hesabı aç (ücretsiz)

1. https://www.oracle.com/cloud/free/ adresinden kaydol.
2. Kimlik doğrulaması için **gerçek bir kredi veya banka kartı** istenir. Sanal ve ön ödemeli kartlar kabul edilmiyor.
   "Always Free" kaynaklarda kaldığın sürece kartından ücret çekilmez.
3. **Ana bölge (home region)** seçerken dikkat et, sonradan değiştirilemiyor. Sana yakın olduğu için **Frankfurt** iyi bir seçim.

## 2. Ücretsiz sanal makineyi oluştur

1. Menüden **Compute → Instances → Create instance**'a git.
2. **Image:** Canonical **Ubuntu 24.04**
3. **Shape:** *Ampere* sekmesinden **VM.Standard.A1.Flex** seç (1 OCPU ve 6 GB RAM fazlasıyla yeter).
   "Out of capacity" hatası alırsan *AMD* sekmesinden **VM.Standard.E2.1.Micro** seç. Mekan onda da çalışır.
4. **SSH anahtarı:** "Generate a key pair for me" seç ve **Save private key** ile özel anahtarı indir (`.key` dosyası). Bu dosyayı kaybetme.
5. **Create**'e bas. Birkaç dakika sonra makinenin **Public IP address**'i görünür. Bu adresi not et.

## 3. Bulut tarafında portları aç

Makinenin sayfasında **Primary VNIC → Subnet**'e, oradan **Security Lists → Default Security List → Add Ingress Rules**'a git.
Aşağıdaki dört kuralı ekle (her satır ayrı kural; "Source CIDR" hepsinde `0.0.0.0/0`):

| IP Protocol | Destination Port Range | Ne için |
|---|---|---|
| TCP | `80,443` | Şifreli bağlantı (HTTPS / wss) |
| TCP | `3478` | Ses aktarıcısı (TURN) |
| UDP | `3478` | Ses aktarıcısı (TURN) |
| UDP | `49160-49200` | Ses aktarıcısının ses akışları |

(Alan adı kullanmayacaksan `80,443` yerine `3000` portunu aç.)

## 4. Ücretsiz alan adı al (önerilen)

Şifreli bağlantı (wss) için bir alan adı gerekiyor:

1. https://www.duckdns.org adresine GitHub ya da Google hesabınla gir.
2. Bir isim al, örneğin `mekan-sohbet` → adresin **`mekan-sohbet.duckdns.org`** olur.
3. "current ip" kutusuna 2. adımda not ettiğin **Public IP**'yi yaz ve **update ip**'ye bas.

## 5. Sunucu dosyalarını gönder ve kurulumu çalıştır

Windows'ta **PowerShell**'i aç (Windows'ta `ssh` ve `scp` hazır gelir). `ANAHTAR.key`, `PUBLIC-IP` ve alan adını kendi değerlerinle değiştir.

Önce Mekan'ın `server` klasörünü makineye gönder (GitHub deposu gizli olduğu için `git clone` yerine bu yol daha kolay):

```powershell
scp -i C:\Users\SEN\Downloads\ANAHTAR.key -r C:\Users\SEN\Documents\Mekan\server ubuntu@PUBLIC-IP:~/mekan-server
```

Sonra kurulumu çalıştır:

```powershell
ssh -i C:\Users\SEN\Downloads\ANAHTAR.key ubuntu@PUBLIC-IP "cd ~/mekan-server && bash bulut-kurulum.sh mekan-sohbet.duckdns.org"
```

> Windows "UNPROTECTED PRIVATE KEY FILE" derse anahtar dosyasının izinlerini daraltman gerekir:
> `icacls ANAHTAR.key /inheritance:r /grant:r "$($env:USERNAME):R"`

Sonunda şu çıktıyı görmelisin:

```
✅ Mekan sunucusu çalışıyor.
   Uygulamadaki sunucu adresi: wss://mekan-sohbet.duckdns.org
   Ses aktarıcısı (TURN):      mekan-sohbet.duckdns.org:3478
```

## 6. Adresi uygulamaya göm ve .exe'yi yeniden derle

`client/app.js` dosyasının en başındaki satırı kendi adresinle değiştir:

```js
const DEFAULT_SERVER_URL = 'wss://mekan-sohbet.duckdns.org';
```

Sonra değişikliği GitHub'a gönder; Actions yeni `.exe`'yi derler. Bu sürümü kuran herkes
hiçbir adres girmeden doğrudan senin bulut sunucuna bağlanır. 🎉

---

## Güncelleme yaparken

Sunucu kodunu değiştirdiğinde 5. adımdaki iki komutu (gönder + kurulum) tekrar çalıştırman yeterli.
Hesaplar ve mesajlar `/var/lib/mekan/mekan.db` dosyasında durur, TURN anahtarı `/etc/mekan/turn.env` dosyasındadır.
Güncelleme yapmak bunları silmez.

## Faydalı komutlar (makineye `ssh` ile bağlanınca)

| Ne için | Komut |
|---|---|
| Sunucu çalışıyor mu? | `sudo systemctl status mekan coturn` |
| Canlı kayıtlar | `sudo journalctl -u mekan -f` |
| Yeniden başlat | `sudo systemctl restart mekan` |
| Veritabanı yedeği | `sudo cp /var/lib/mekan/mekan.db ~/yedek-$(date +%F).db` |

## Bilmen gerekenler

- Oracle, ücretsiz makinelerde uzun süre neredeyse hiç işlem yapılmazsa makineyi geri alabildiğini söylüyor.
  Kullanıcılar aktif oldukça bu sorun olmaz.
- Ses çoğu zaman kullanıcılar arasında doğrudan akar; yalnızca doğrudan bağlantı kurulamayan kişilerin sesi
  TURN aktarıcısından geçer. Oracle'ın ücretsiz planı ayda 10 TB çıkış trafiği veriyor, küçük bir topluluk için fazlasıyla yeter.
- Bulut sunucusu yeni ve boş bir veritabanıyla başlar: herkes orada yeniden hesap açar.
