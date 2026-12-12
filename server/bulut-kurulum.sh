#!/usr/bin/env bash
# Mekan sunucusunu bir Ubuntu bulut sunucusuna (ör. Oracle Cloud Always Free) kurar.
# Sunucu 7/24 çalışır, çökerse ya da makine yeniden başlarsa kendiliğinden tekrar açılır.
# Ses için TURN aktarıcısı (coturn) da kurulur: sıkı ağlardaki (mobil, okul, bazı modemler) kullanıcılar da birbirini duyar.
#
# Kullanım (sunucuda, server klasörünün içindeyken):
#   bash bulut-kurulum.sh mekan.duckdns.org   -> şifreli bağlantı (wss://mekan.duckdns.org)  [önerilen]
#   bash bulut-kurulum.sh                     -> alan adı olmadan (ws://SUNUCU-IP:3000)
# Güncellemede aynı komut tekrar çalıştırılır; hesaplar, mesajlar ve TURN anahtarı korunur.
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR=/opt/mekan
DATA_DIR=/var/lib/mekan
CONF_DIR=/etc/mekan
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
TURN_MIN_PORT=49160
TURN_MAX_PORT=49200

PUBLIC_IP="$(curl -s --max-time 10 https://api.ipify.org || true)"
PRIVATE_IP="$(hostname -I | awk '{print $1}')"
TURN_HOST="${DOMAIN:-$PUBLIC_IP}"

echo "==> 1/6 Node.js 22 kuruluyor"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> 2/6 Mekan dosyaları kopyalanıyor"
sudo useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin mekan 2>/dev/null || true
sudo mkdir -p "$APP_DIR" "$DATA_DIR" "$CONF_DIR"
sudo cp "$SRC_DIR/server.js" "$SRC_DIR/core.js" "$SRC_DIR/package.json" "$APP_DIR/"
[ -f "$SRC_DIR/package-lock.json" ] && sudo cp "$SRC_DIR/package-lock.json" "$APP_DIR/"
(cd "$APP_DIR" && sudo npm install --omit=dev --no-audit --no-fund)
sudo chown -R mekan:mekan "$DATA_DIR"

echo "==> 3/6 Ses aktarıcısı (TURN / coturn) kuruluyor"
if ! command -v turnserver >/dev/null; then
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y coturn
fi
# Gizli anahtar bir kere üretilir ve saklanır (güncellemelerde değişmez)
if [ ! -f "$CONF_DIR/turn.env" ]; then
  SECRET="$(openssl rand -hex 32)"
  printf 'TURN_SECRET=%s\n' "$SECRET" | sudo tee "$CONF_DIR/turn.env" >/dev/null
fi
sudo chmod 600 "$CONF_DIR/turn.env"
SECRET="$(sudo sed -n 's/^TURN_SECRET=//p' "$CONF_DIR/turn.env")"
# Oracle makineleri NAT arkasında: coturn'e dış adresi (genel IP) ve iç adresi birlikte bildir
EXTERNAL="$PUBLIC_IP"
[ -n "$PRIVATE_IP" ] && [ "$PRIVATE_IP" != "$PUBLIC_IP" ] && EXTERNAL="$PUBLIC_IP/$PRIVATE_IP"
sudo tee /etc/turnserver.conf >/dev/null <<EOF
# Mekan için coturn ayarları (bulut-kurulum.sh tarafından yazıldı)
listening-port=3478
min-port=$TURN_MIN_PORT
max-port=$TURN_MAX_PORT
external-ip=$EXTERNAL
realm=${DOMAIN:-mekan}
fingerprint
use-auth-secret
static-auth-secret=$SECRET
no-cli
no-tls
no-dtls
no-multicast-peers
# Kötüye kullanım önlemleri: sunucunun kendi iç ağına aktarma yapılamaz, kişi başı oturum sınırlı
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
user-quota=12
total-quota=300
stale-nonce=600
syslog
EOF
[ -f /etc/default/coturn ] && sudo sed -i 's/^#\?TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn
sudo systemctl enable coturn >/dev/null 2>&1 || true
sudo systemctl restart coturn

echo "==> 4/6 Arka plan servisi oluşturuluyor"
sudo tee /etc/systemd/system/mekan.service >/dev/null <<EOF
[Unit]
Description=Mekan sohbet sunucusu
After=network-online.target
Wants=network-online.target

[Service]
User=mekan
WorkingDirectory=$APP_DIR
Environment=PORT=3000
Environment=DB_FILE=$DATA_DIR/mekan.db
Environment=TURN_HOST=$TURN_HOST
EnvironmentFile=$CONF_DIR/turn.env
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning $APP_DIR/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now mekan
sudo systemctl restart mekan

echo "==> 5/6 Güvenlik duvarında portlar açılıyor"
open_port() { # $1 = tcp|udp, $2 = port ya da aralık (49160:49200)
  if ! sudo iptables -C INPUT -p "$1" --dport "$2" -j ACCEPT 2>/dev/null; then
    sudo iptables -I INPUT 1 -p "$1" --dport "$2" -j ACCEPT
  fi
}
if [ -n "$DOMAIN" ]; then open_port tcp 80; open_port tcp 443; else open_port tcp 3000; fi
open_port tcp 3478
open_port udp 3478
open_port udp "$TURN_MIN_PORT:$TURN_MAX_PORT"
if command -v netfilter-persistent >/dev/null; then sudo netfilter-persistent save >/dev/null 2>&1 || true; fi

if [ -n "$DOMAIN" ]; then
  echo "==> 6/6 Caddy ile ücretsiz HTTPS (wss) ayarlanıyor: $DOMAIN"
  if ! command -v caddy >/dev/null; then
    sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg --yes
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
    sudo apt-get update
    sudo apt-get install -y caddy
  fi
  sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
$DOMAIN {
  reverse_proxy localhost:3000
}
EOF
  sudo systemctl reload caddy || sudo systemctl restart caddy
  ADDR="wss://$DOMAIN"
else
  echo "==> 6/6 Alan adı verilmedi, HTTPS adımı atlandı"
  ADDR="ws://${PUBLIC_IP:-SUNUCU-IP}:3000"
fi

sleep 2
ok=1
systemctl is-active --quiet mekan || ok=0
systemctl is-active --quiet coturn || echo "⚠️  Ses aktarıcısı (coturn) çalışmıyor: sudo journalctl -u coturn -n 50"
if [ "$ok" = 1 ]; then
  echo
  echo "✅ Mekan sunucusu çalışıyor."
  echo "   Uygulamadaki sunucu adresi: $ADDR"
  echo "   Ses aktarıcısı (TURN):      $TURN_HOST:3478"
  echo "   Durum:    sudo systemctl status mekan coturn"
  echo "   Kayıtlar: sudo journalctl -u mekan -f"
else
  echo "❌ Sunucu başlamadı. Ayrıntı için: sudo journalctl -u mekan -n 50"
  exit 1
fi
