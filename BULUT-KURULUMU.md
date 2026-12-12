# Mekan'ı buluta taşıma: bilgisayarın kapalıyken de herkes konuşabilsin

Kurulum bitince sunucu Oracle'ın ücretsiz bulut makinesinde 7/24 çalışır. Senin bilgisayarının açık olması gerekmez,
bat dosyası da kullanılmaz. Kullanıcılar sadece **Mekan.exe**'yi kurar, hesap açar ve konuşur.

Toplam süre yaklaşık 30-45 dakika ve bir kere yapılır.

---

## 1. Oracle Cloud hesabı aç (ücretsiz)

1. https://www.oracle.com/cloud/free/ adresinden kaydol.
2. Kimlik doğrulaması için **gerçek bir kredi veya banka kartı** istenir. Sanal ve ön ödemeli kartlar kabul edilmiyor.
   "Always Free" kaynaklarda kullandığın sürece kartından ücret çekilmez.
3. **Ana bölge (home region)** seçerken dikkat et, sonradan değiştirilemiyor. Sana yakın olduğu için **Frankfurt** iyi bir seçim.

## 2. Ücretsiz sanal makineyi oluştur

1. Menüden **Compute → Instances → Create instance**'a git.
2. **Image:** Canonical **Ubuntu 24.04**
3. **Shape:** *Ampere* sekmesinden **VM.Standard.A1.Flex** seç (1 OCPU ve 6 GB RAM fazlasıyla yeter).
   "Out of capacity" hatası alırsan *AMD* sekmesinden **VM.Standard.E2.1.Micro** seç. Mekan onda da çalışır.
4. **SSH anahtarı:** "Generate a key pair for me" seç ve **özel anahtarı indir** (`.key` dosyası). Bu dosyayı kaybetme.
5. **Create**'e bas. Birkaç dakika sonra makinenin **Public IP** adresi görünür. Bu adresi bir yere not et.

## 3. Bulut tarafında portları aç

Makinenin sayfasında **Subnet**'e, oradan **Security List → Default Security List → Add Ingress Rules**'a git:

| Source CIDR | IP Protocol | Destination Port |
|---|---|---|
| `0.0.0.0/0` | TCP | `80,443` |

(Alan adı kullanmayacaksan bunun yerine `3000` portunu aç.)

## 4. Ücretsiz alan adı al (önerilen)

Şifreli bağlantı (wss) için bir alan adı gerekiyor. Ücretsiz bir alan adını şöyle alabilirsin:

1. https://www.duckdns.org adresine GitHub ya da Google hesabınla gir.
2. Bir isim al, örneğin `mekan-sohbet` → adresin **`mekan-sohbet.duckdns.org`** olur.
3. "current ip" kutusuna 2. adımda not ettiğin **Public IP**'yi yaz ve **update ip**'ye bas.

## 5. Makineye bağlan ve kurulumu çalıştır

Windows'ta **PowerShell**'i aç (Windows'ta `ssh` hazır gelir):

```powershell
ssh -i C:\Users\SEN\Downloads\ssh-key.key ubuntu@PUBLIC-IP
```

Bağlandıktan sonra:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/KULLANICI-ADIN/mekan.git
cd mekan/server
bash bulut-kurulum.sh mekan-sohbet.duckdns.org
```

> Projeyi GitHub'a yüklemediysen `git clone` yerine dosyaları kendi bilgisayarından gönderebilirsin:
> `scp -i anahtar.key -r mekan ubuntu@PUBLIC-IP:~`

Sonunda şu çıktıyı görmelisin:

```
✅ Mekan sunucusu çalışıyor.
   Uygulamadaki sunucu adresi: wss://mekan-sohbet.duckdns.org
```

## 6. Adresi uygulamaya göm ve .exe'yi yeniden derle

`client/app.js` dosyasının en başındaki satırı kendi adresinle değiştir:

```js
const DEFAULT_SERVER_URL = 'wss://mekan-sohbet.duckdns.org';
```

Sonra `.exe`'yi yeniden derle: GitHub'a yükleyebilir ya da `exe-yap.bat` dosyasını çalıştırabilirsin. Bu sürümü kuran herkes
hiçbir adres girmeden doğrudan senin bulut sunucuna bağlanır. 🎉

---

## Güncelleme yaparken

Sunucu kodunu değiştirdiğinde makineye bağlanıp şunları çalıştırman yeterli:

```bash
cd ~/mekan && git pull && cd server && bash bulut-kurulum.sh mekan-sohbet.duckdns.org
```

Hesaplar ve mesajlar `/var/lib/mekan/mekan.db` dosyasında durur. Güncelleme yapmak bu verileri silmez.

## Faydalı komutlar

| Ne için | Komut |
|---|---|
| Sunucu çalışıyor mu? | `sudo systemctl status mekan` |
| Canlı kayıtlar | `sudo journalctl -u mekan -f` |
| Yeniden başlat | `sudo systemctl restart mekan` |
| Veritabanı yedeği | `sudo cp /var/lib/mekan/mekan.db ~/yedek-$(date +%F).db` |

## Bilmen gerekenler

- Oracle, ücretsiz makinelerde uzun süre neredeyse hiç işlem yapılmazsa makineyi geri alabildiğini söylüyor.
  Kullanıcılar aktif oldukça bu sorun olmaz.
- Ses kullanıcılar arasında doğrudan aktığı için bulut makinesine yük bindirmez. Bu ücretsiz makine
  yazılı sohbet ve bağlantı kurma işleri için yüzlerce kullanıcıyı rahatça taşır.
