#!/bin/bash
# Updater van het wandpaneel (draait als root op de Pi, gestart door wandpaneel-update.path).
#
# De app (in Docker) kan zichzelf niet opnieuw bouwen. Bij "Bijwerken" in de instellingen schrijft
# hij /opt/wandpaneel/data/update-aanvraag.json met de gewenste versie. systemd ziet dat bestand
# en start dit script, dat:
#   1. de versie (git-tag vX.Y.Z) uit de repo haalt,
#   2. de nieuwe container bouwt – mislukt dat, dan blijft de oude versie gewoon draaien,
#   3. de app herstart.
# Voortgang staat in update-status.json, de uitvoer in update.log (beide leest de app).
set -uo pipefail

BASIS=${WANDPANEEL_BASIS:-/opt/wandpaneel}
SRC=$BASIS/src
DATA=$BASIS/data
AANVRAAG=$DATA/update-aanvraag.json
STATUS=$DATA/update-status.json
LOG=$DATA/update.log
APP_UID=1000
COMPOSE=(docker compose -f app/docker-compose.yml)

status() {   # status <stap> <klaar:true|false> <ok:true|false> <melding>
    printf '{"stap": "%s", "klaar": %s, "ok": %s, "versie": "%s", "melding": "%s", "tijd": %s}\n' \
        "$1" "$2" "$3" "${WENS:-}" "$4" "$(date +%s)" > "$STATUS.tmp"
    chown "$APP_UID:$APP_UID" "$STATUS.tmp" 2>/dev/null || true
    mv -f "$STATUS.tmp" "$STATUS"
}
mislukt() {
    echo "!! $1" >> "$LOG"
    status "Mislukt" true false "$1"
    exit 1
}

[ -f "$AANVRAAG" ] || exit 0
WENS=$(sed -n 's/.*"versie" *: *"\([^"]*\)".*/\1/p' "$AANVRAAG" | head -n 1)
rm -f "$AANVRAAG"
: > "$LOG"
chown "$APP_UID:$APP_UID" "$LOG" 2>/dev/null || true
exec >> "$LOG" 2>&1
echo "== $(date '+%F %T') bijwerken naar ${WENS:-?}"

[[ $WENS =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { WENS=""; mislukt "Ongeldige versie gevraagd"; }
[ -d "$SRC/.git" ] || mislukt "Geen repo in $SRC – installeer opnieuw met pi/install.sh"
OUD=$(git -C "$SRC" rev-parse HEAD)

status "Ophalen" false false "Nieuwe versie ophalen"
git -C "$SRC" fetch -q --tags --force origin || mislukt "Ophalen mislukt – is er internet?"
git -C "$SRC" rev-parse -q --verify "refs/tags/$WENS^{commit}" >/dev/null || mislukt "Versie $WENS bestaat niet in de repo"
git -C "$SRC" checkout -q --detach "$WENS" || mislukt "Overschakelen naar $WENS mislukt"

status "Bouwen" false false "Nieuwe versie bouwen (enkele minuten)"
if ! (cd "$SRC" && "${COMPOSE[@]}" build); then
    git -C "$SRC" checkout -q --detach "$OUD"
    mislukt "Bouwen mislukt – de vorige versie blijft draaien"
fi

status "Herstarten" false false "Herstarten"
(cd "$SRC" && "${COMPOSE[@]}" up -d) || mislukt "Starten van de nieuwe versie mislukt"

# de updater zelf ook bijwerken voor de volgende keer
install -m 755 "$SRC/pi/update.sh" /usr/local/sbin/wandpaneel-update || true
install -m 644 "$SRC/pi/wandpaneel-update.path" "$SRC/pi/wandpaneel-update.service" /etc/systemd/system/ || true
systemctl daemon-reload || true
# netwerkhulp (IP-adres instellen vanuit het paneel) installeren of bijwerken
bash "$SRC/pi/netwerk-installeren.sh" >/dev/null 2>&1 || true
docker image prune -f >/dev/null 2>&1 || true

echo "== klaar: $WENS"
status "Klaar" true true "Bijgewerkt naar $WENS"
