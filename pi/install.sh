#!/bin/bash
# Wandpaneel installeren (of herstellen) op een Raspberry Pi met Raspberry Pi OS Lite 64-bit.
# Werkt ook op Debian/Ubuntu. Draait vanzelf bij de eerste start van het wandpaneel-image,
# of met de hand:
#   curl -fsSL https://raw.githubusercontent.com/jsstelt/ha-wandpaneel/main/pi/install.sh | sudo bash
#
# Wat het doet:
#   1. Docker en git installeren
#   2. de repo ophalen naar /opt/wandpaneel/src en de nieuwste uitgebrachte versie (tag vX.Y.Z) kiezen
#   3. de updater en de netwerkhulp installeren (de knop "Bijwerken" en het IP-adres in de instellingen)
#   4. de paneel-app bouwen en starten op poort 8080
# Instellingen staan in /opt/wandpaneel/data en blijven bij opnieuw installeren bewaard.
set -euo pipefail

REPO=${WANDPANEEL_REPO:-https://github.com/jsstelt/ha-wandpaneel.git}
BASIS=/opt/wandpaneel
SRC=$BASIS/src
DATA=$BASIS/data
LOG=/var/log/wandpaneel-installatie.log
APP_UID=1000                                   # de container draait als 1000:1000 (zie app/Dockerfile)

[ "$(id -u)" = 0 ] || { echo "Draai dit met sudo."; exit 1; }
exec > >(tee -a "$LOG") 2>&1
echo "== $(date '+%F %T') wandpaneel installeren vanuit $REPO"

echo "-- wachten op internet"
for _ in $(seq 1 60); do
    getent hosts github.com >/dev/null 2>&1 && break
    sleep 5
done
getent hosts github.com >/dev/null || { echo "Geen internet (github.com onbereikbaar)."; exit 1; }

export DEBIAN_FRONTEND=noninteractive
APT="apt-get -o Dpkg::Use-Pty=0 -y -q"
echo "-- git en curl"
$APT update </dev/null
$APT install git ca-certificates curl </dev/null

if ! docker compose version >/dev/null 2>&1; then
    echo "-- Docker installeren (officieel script van docker.com)"
    curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "-- repo ophalen"
mkdir -p "$BASIS" "$DATA"
chown "$APP_UID:$APP_UID" "$DATA"
chmod 700 "$DATA"
if [ ! -d "$SRC/.git" ]; then
    rm -rf "$SRC"
    git clone -q "$REPO" "$SRC"
fi
git -C "$SRC" remote set-url origin "$REPO"
git -C "$SRC" fetch -q --tags --force origin
TAG=$(git -C "$SRC" tag -l 'v*' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -n 1 || true)
if [ -n "$TAG" ]; then
    echo "-- versie $TAG"
    git -C "$SRC" checkout -q --detach "$TAG"
else
    echo "-- nog geen uitgebrachte versie (tag): main"
    git -C "$SRC" checkout -q --detach origin/main
fi

echo "-- updater installeren"
install -m 755 "$SRC/pi/update.sh" /usr/local/sbin/wandpaneel-update
install -m 644 "$SRC/pi/wandpaneel-update.path" "$SRC/pi/wandpaneel-update.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now wandpaneel-update.path
echo "-- netwerkhulp installeren (IP-adres instellen vanuit de instellingen)"
bash "$SRC/pi/netwerk-installeren.sh" || echo "   (netwerkhulp overgeslagen)"
# laat de app weten dat er een updater is en waar de repo staat
printf '{"repo": "%s"}\n' "${REPO%.git}" > "$DATA/updater.json"
chown "$APP_UID:$APP_UID" "$DATA/updater.json"

echo "-- paneel-app bouwen en starten (op een Pi 4 enkele minuten)"
cd "$SRC"
docker compose -f app/docker-compose.yml up -d --build

touch "$BASIS/.geinstalleerd"
IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "== klaar: open http://${IP:-<ip-van-de-pi>}:8080 (instellingen: /admin)"
