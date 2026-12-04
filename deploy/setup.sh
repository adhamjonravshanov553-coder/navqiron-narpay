#!/usr/bin/env bash
# NAVQIRON NARPAY — serverni BITTA buyruq bilan sozlash (Ubuntu 22.04 / 24.04, root yoki sudo)
# Ishlatish:   sudo bash deploy/setup.sh domen.uz [email@misol.uz]
set -euo pipefail

DOMAIN="${1:-}"; EMAIL="${2:-}"
if [ -z "$DOMAIN" ]; then echo "Ishlatish: sudo bash deploy/setup.sh domen.uz [email@misol.uz]"; exit 1; fi
if [ "$(id -u)" -ne 0 ]; then echo "Root huquqi kerak: sudo bash deploy/setup.sh $DOMAIN"; exit 1; fi

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP=/var/www/navqiron
DATA=/var/lib/navqiron
export DEBIAN_FRONTEND=noninteractive DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
say() { echo; echo "==> $*"; }

[ -f "$SRC/backend/NavqironNarpay.Api/NavqironNarpay.Api.csproj" ] || { echo "Loyiha papkasi topilmadi: $SRC"; exit 1; }

say "1/8  Dasturlar oʻrnatilmoqda (3–5 daqiqa)"
apt-get update -y
apt-get install -y nginx certbot python3-certbot-nginx dotnet-sdk-8.0 sqlite3 ufw rsync openssl unzip curl

say "2/8  Foydalanuvchi va papkalar"
id navqiron >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin navqiron
mkdir -p "$APP/api" "$APP/web" "$DATA/uploads" "$DATA/keys" /var/backups/navqiron
chown -R navqiron:navqiron "$DATA"

say "3/8  Maxfiy sozlamalar"
if [ ! -f /etc/navqiron.env ]; then
  while true; do
    read -rsp "Admin paneli uchun parol o'ylab toping (kamida 8 belgi): " PW; echo
    if [ "${#PW}" -lt 8 ] || [ "$PW" = "1234" ]; then echo "Parol juda oddiy, qayta kiriting."; continue; fi
    read -rsp "Parolni takrorlang: " PW2; echo
    if [ "$PW" = "$PW2" ]; then break; fi
    echo "Parollar mos kelmadi."
  done
  JWT="$(openssl rand -base64 48 | tr -d '\n')"
  ( umask 077
    {
      echo "Jwt__Key=$JWT"
      echo "Admin__Password=$PW"
      echo "ConnectionStrings__Default=Data Source=$DATA/navqiron.db"
      echo "Storage__UploadsPath=$DATA/uploads"
      echo "Storage__KeysPath=$DATA/keys"
    } > /etc/navqiron.env )
  chmod 600 /etc/navqiron.env
else
  echo "/etc/navqiron.env mavjud — oʻzgartirilmadi."
fi

say "4/8  Backend yigʻilmoqda (2–4 daqiqa)"
rm -rf /tmp/navqiron-api
dotnet publish "$SRC/backend/NavqironNarpay.Api" -c Release -o /tmp/navqiron-api
systemctl stop navqiron 2>/dev/null || true
rsync -a --delete /tmp/navqiron-api/ "$APP/api/"
rsync -a --delete "$SRC/frontend/" "$APP/web/"
chmod -R a+rX "$APP"

say "5/8  Xizmat (systemd) ishga tushirilmoqda"
cat > /etc/systemd/system/navqiron.service <<UNIT
[Unit]
Description=Navqiron Narpay API
After=network.target

[Service]
WorkingDirectory=$APP/api
ExecStart=/usr/bin/dotnet $APP/api/NavqironNarpay.Api.dll
EnvironmentFile=/etc/navqiron.env
Environment=ASPNETCORE_ENVIRONMENT=Production
User=navqiron
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable navqiron >/dev/null 2>&1
systemctl restart navqiron

OK=0
for i in $(seq 1 15); do
  if curl -fsS http://127.0.0.1:5000/api/issues >/dev/null 2>&1; then OK=1; break; fi
  sleep 2
done
if [ "$OK" -ne 1 ]; then
  echo "XATO: API ishga tushmadi. Sababi:"; journalctl -u navqiron -n 40 --no-pager; exit 1
fi
# Admin yaratilgach, parol maxfiy fayldan olib tashlanadi
if [ "$(sqlite3 "$DATA/navqiron.db" 'select count(*) from Admins;' 2>/dev/null || echo 0)" -ge 1 ]; then
  sed -i '/^Admin__Password=/d' /etc/navqiron.env
fi

say "6/8  nginx sozlanmoqda"
WWW=""
if getent hosts "www.$DOMAIN" >/dev/null 2>&1; then WWW="www.$DOMAIN"; fi
sed "s/navqironnarpay\.uz/$DOMAIN/g" "$SRC/deploy/nginx.conf" > /etc/nginx/sites-available/navqiron
sed -i "s/^\([[:space:]]*server_name\).*/\1 $DOMAIN $WWW;/" /etc/nginx/sites-available/navqiron
ln -sf /etc/nginx/sites-available/navqiron /etc/nginx/sites-enabled/navqiron
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

say "7/8  Xavfsizlik devori va zaxira nusxa"
SSHP="$(ss -tlnp 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]; exit}')"
ufw allow "${SSHP:-22}/tcp" >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null
cat > /etc/cron.d/navqiron-backup <<'CRON'
0 3 * * * root mkdir -p /var/backups/navqiron/uploads /var/backups/navqiron/keys && sqlite3 /var/lib/navqiron/navqiron.db ".backup /var/backups/navqiron/db-$(date +\%F).db" && rsync -a /var/lib/navqiron/uploads/ /var/backups/navqiron/uploads/ && rsync -a /var/lib/navqiron/keys/ /var/backups/navqiron/keys/ && find /var/backups/navqiron -maxdepth 1 -name 'db-*.db' -mtime +14 -delete
CRON

say "8/8  HTTPS (certbot)"
CB=(certbot --nginx -d "$DOMAIN")
if [ -n "$WWW" ]; then CB+=(-d "$WWW"); fi
CB+=(--agree-tos --non-interactive --redirect)
if [ -n "$EMAIL" ]; then CB+=(-m "$EMAIL"); else CB+=(--register-unsafely-without-email); fi
if ! "${CB[@]}"; then
  echo
  echo "OGOHLANTIRISH: HTTPS ulanmadi. Domen DNS'i (A yozuv) shu server IP'siga yoʻnaltirilganini tekshiring,"
  echo "bir necha daqiqa kutib, quyidagini qayta ishga tushiring:  sudo ${CB[*]}"
fi

echo
echo "=============================================================="
echo " TAYYOR!"
echo "  Sayt:   https://$DOMAIN"
echo "  Admin:  https://$DOMAIN/admin   (login: admin, parol: siz kiritgan)"
echo " Birinchi kirgach: Admin panel -> 'Parolni oʻzgartirish', so'ng son yarating."
echo "=============================================================="
