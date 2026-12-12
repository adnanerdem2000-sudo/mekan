#!/usr/bin/env bash
# Mekan sunucusunu bir Ubuntu bulut sunucusuna (ör. Oracle Cloud Always Free) kurar.
# Sunucu 7/24 çalışır, çökerse ya da makine yeniden başlarsa kendiliğinden tekrar açılır.
#
# Kullanım (sunucuda, server klasörünün içindeyken):
#   bash bulut-kurulum.sh mekan.duckdns.org   -> şifreli bağlantı (wss://mekan.duckdns.org)  [önerilen]
#   bash bulut-kurulum.sh                     -> alan adı olmadan (ws://SUNUCU-IP:3000)
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR=/opt/mekan
DATA_DIR=/var/lib/mekan
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "==> 1/5 Node.js 22 kuruluyor"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> 2/5 Mekan dosyaları kopyalanıyor"
sudo useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin mekan 2>/dev/null || true
sudo mkdir -p "$APP_DIR" "$DATA_DIR"
sudo cp "$SRC_DIR/server.js" "$SRC_DIR/package.json" "$APP_DIR/"
(cd "$APP_DIR" && sudo npm install --omit=dev --no-audit --no-fund)
sudo chown -R mekan:mekan "$DATA_DIR"

echo "==> 3/5 Arka plan servisi oluşturuluyor"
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
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning $APP_DIR/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now mekan
sudo systemctl restart mekan

echo "==> 4/5 Güvenlik duvarında port açılıyor"
open_port() {
  if ! sudo iptables -C INPUT -p tcp --dport "$1" -j ACCEPT 2>/dev/null; then
    sudo iptables -I INPUT 1 -p tcp --dport "$1" -j ACCEPT
  fi
}
if [ -n "$DOMAIN" ]; then open_port 80; open_port 443; else open_port 3000; fi
if command -v netfilter-persistent >/dev/null; then sudo netfilter-persistent save; fi

if [ -n "$DOMAIN" ]; then
  echo "==> 5/5 Caddy ile ücretsiz HTTPS (wss) ayarlanıyor: $DOMAIN"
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
  echo "==> 5/5 Alan adı verilmedi, HTTPS adımı atlandı"
  ADDR="ws://$(curl -s https://api.ipify.org || echo SUNUCU-IP):3000"
fi

sleep 2
if systemctl is-active --quiet mekan; then
  echo
  echo "✅ Mekan sunucusu çalışıyor."
  echo "   Uygulamadaki sunucu adresi: $ADDR"
  echo "   Durum:    sudo systemctl status mekan"
  echo "   Kayıtlar: sudo journalctl -u mekan -f"
else
  echo "❌ Sunucu başlamadı. Ayrıntı için: sudo journalctl -u mekan -n 50"
  exit 1
fi
