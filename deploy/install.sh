#!/usr/bin/env bash
# First installation on a NEW, empty Ubuntu 24.04 server. Run as root:
#   bash install.sh test.clearvincode.com
# The site starts password-protected, hidden from search engines, with test payments.
set -euo pipefail
DOMAIN="${1:-}"
REPO="${REPO:-https://github.com/lumpicsplay-maker/clearvincode.git}"
ENV_FILE=/etc/clearvincode.env

[ "$(id -u)" = 0 ] || { echo "Run as root."; exit 1; }
[[ "$DOMAIN" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || { echo "Usage: bash install.sh test.example.com"; exit 1; }
# Refuse to touch a server that already hosts something.
if [ -e "$ENV_FILE" ] || [ -e /opt/clearvincode ] || [ -e /etc/caddy/Caddyfile ] || [ -n "$(ss -ltnH '( sport = :80 or sport = :443 or sport = :3000 )')" ]; then
  echo "This server already runs a website, or an earlier installation started here. Use a new, empty server. Nothing was changed."; exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq ca-certificates curl git gnupg ufw unattended-upgrades caddy
install -d -m 755 /etc/apt/keyrings
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
apt-get update -q && apt-get install -yq nodejs

useradd --system --create-home --home-dir /var/lib/clearvincode --shell /usr/sbin/nologin clearvincode
chmod 700 /var/lib/clearvincode
install -d -o clearvincode -g clearvincode /opt/clearvincode /opt/clearvincode/releases
install -d -m 700 -o clearvincode -g clearvincode /var/backups/clearvincode
cd /opt/clearvincode
runuser -u clearvincode -- git clone -q "$REPO" /opt/clearvincode/source

install -m 600 /opt/clearvincode/source/deploy/env.example "$ENV_FILE"
sed -i "s|^SITE_URL=.*|SITE_URL=https://$DOMAIN|; s|^APP_SECRET=.*|APP_SECRET=$(openssl rand -hex 32)|" "$ENV_FILE"

SITE_PASSWORD="$(openssl rand -hex 8)"
HASH="$(caddy hash-password --plaintext "$SITE_PASSWORD")"
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
	# Keeps the test site private. Remove these three lines only at launch.
	basic_auth {
		preview $HASH
	}
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
}
EOF
# Caddy before 2.8 spells this option differently.
sed -i 's/basic_auth/basicauth/' /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 || { sed -i 's/basicauth/basic_auth/' /etc/caddy/Caddyfile; caddy validate --config /etc/caddy/Caddyfile; }

cp /opt/clearvincode/source/deploy/*.service /opt/clearvincode/source/deploy/*.timer /etc/systemd/system/
systemctl daemon-reload
bash /opt/clearvincode/source/deploy/update.sh
systemctl enable -q clearvincode clearvincode-backup.timer
systemctl start clearvincode-backup.timer
systemctl restart caddy

ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null; ufw --force enable >/dev/null

echo
echo "Installed: https://$DOMAIN"
echo "Test site login: preview / $SITE_PASSWORD   (write it down, it is not stored)"
echo "Next: create your administrator with  bash /opt/clearvincode/current/deploy/admin.sh you@example.com"
