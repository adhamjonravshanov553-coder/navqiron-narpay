#!/usr/bin/env bash
# Kod yangilanganda: yangi loyiha papkasini serverga yuborib, shuni ishga tushiring:
#   sudo bash deploy/update.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "sudo bash deploy/update.sh"; exit 1; }
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
rm -rf /tmp/navqiron-api
dotnet publish "$SRC/backend/NavqironNarpay.Api" -c Release -o /tmp/navqiron-api   # xato boʻlsa — sayt toʻxtamaydi
systemctl stop navqiron
rsync -a --delete /tmp/navqiron-api/ /var/www/navqiron/api/
rsync -a --delete "$SRC/frontend/" /var/www/navqiron/web/
chmod -R a+rX /var/www/navqiron
systemctl start navqiron
sleep 3
systemctl is-active navqiron && echo "Yangilandi ✓"
