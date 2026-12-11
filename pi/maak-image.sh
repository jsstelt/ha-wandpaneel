#!/bin/bash
# Maakt het wandpaneel-image: het officiële Raspberry Pi OS Lite (64-bit) plus een dienst die bij de
# eerste start alles uit de repo installeert (pi/install.sh). Het image zelf bevat dus alleen de basis;
# de app en de updates komen altijd vers uit de repo.
#
#   sudo bash pi/maak-image.sh <raspios-lite-arm64.img.xz> <uit.img.xz>
#
# Draait normaal in GitHub Actions (.github/workflows/pi-image.yml). Nodig: sfdisk, losetup, mount, xz.
set -euo pipefail

IN=${1:?gebruik: maak-image.sh <raspios.img.xz|.img> <uit.img.xz>}
UIT=${2:?gebruik: maak-image.sh <raspios.img.xz|.img> <uit.img.xz>}
HIER=$(cd "$(dirname "$0")" && pwd)
[ "$(id -u)" = 0 ] || { echo "Draai dit met sudo."; exit 1; }

WERK=$(mktemp -d)
LOOP=""
opruimen() {
    mountpoint -q "$WERK/root" && umount "$WERK/root"
    [ -n "$LOOP" ] && losetup -d "$LOOP"
    rm -rf "$WERK"
}
trap opruimen EXIT

echo "-- uitpakken"
IMG=$WERK/wandpaneel.img
case "$IN" in
    *.xz) xz -dc "$IN" > "$IMG" ;;
    *)    cp "$IN" "$IMG" ;;
esac

echo "-- systeempartitie koppelen"
# begin van partitie 2 uit de partitietabel; koppelen op die plek (werkt ook zonder /dev/loopXp2)
START=$(sfdisk -d "$IMG" | awk -F'[=,]' '/^[^ ]*2 :/ {gsub(/ /, "", $2); print $2}')
[ -n "$START" ] || { echo "Geen tweede partitie gevonden – is dit een Raspberry Pi OS-image?"; exit 1; }
LOOP=$(losetup -f --show -o $((START * 512)) "$IMG")
mkdir -p "$WERK/root"
mount "$LOOP" "$WERK/root"
R=$WERK/root
[ -d "$R/etc/systemd/system" ] || { echo "Partitie 2 is geen Linux-systeem."; exit 1; }

echo "-- eerste-startdienst toevoegen"
install -D -m 755 "$HIER/eerste-start.sh" "$R/usr/local/sbin/wandpaneel-eerste-start"
install -D -m 644 "$HIER/wandpaneel-eerste-start.service" "$R/etc/systemd/system/wandpaneel-eerste-start.service"
mkdir -p "$R/etc/systemd/system/multi-user.target.wants"
ln -sf ../wandpaneel-eerste-start.service "$R/etc/systemd/system/multi-user.target.wants/wandpaneel-eerste-start.service"
# wachten op het netwerk moet echt wachten (anders start de installatie te vroeg)
if [ -e "$R/lib/systemd/system/NetworkManager-wait-online.service" ]; then
    mkdir -p "$R/etc/systemd/system/network-online.target.wants"
    ln -sf /lib/systemd/system/NetworkManager-wait-online.service \
        "$R/etc/systemd/system/network-online.target.wants/NetworkManager-wait-online.service"
fi
echo "wandpaneel-image $(date +%F) – app wordt bij de eerste start uit de repo geïnstalleerd" > "$R/etc/wandpaneel-image"

umount "$R"
losetup -d "$LOOP"; LOOP=""

echo "-- inpakken naar $UIT"
xz -T0 -6 -c "$IMG" > "$UIT"
ls -lh "$UIT"
