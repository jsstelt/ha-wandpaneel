#!/bin/bash
# Netwerk (IP-adres) van de server of Pi instellen vanuit de instellingen van het paneel.
# Draait als root, gestart door wandpaneel-netwerk.path (en met "info" bij het opstarten).
#
# De app (in Docker) kan het netwerk van de computer niet zelf aanpassen. Bij "Toepassen" in de instellingen
# schrijft hij /opt/wandpaneel/data/netwerk-aanvraag.json:
#   {"modus": "dhcp"}  of  {"modus": "statisch", "ip": "192.168.2.5", "prefix": 24, "gateway": "192.168.2.1", "dns": "192.168.2.1"}
# Dit script:
#   1. bewaart de huidige instelling (om terug te kunnen),
#   2. zet de nieuwe instelling (NetworkManager, netplan of dhcpcd, wat de computer gebruikt),
#   3. wacht tot iemand het paneel op het nieuwe adres opent en op "Bevestigen" drukt
#      (data/netwerk-bevestigd). Gebeurt dat niet binnen 3 minuten, dan gaat de oude instelling terug,
#      zodat je jezelf nooit buitensluit.
# Voortgang in data/netwerk-status.json, de huidige instelling in data/netwerk-info.json (beide leest de app).
set -uo pipefail

BASIS=${WANDPANEEL_BASIS:-/opt/wandpaneel}
DATA=$BASIS/data
AANVRAAG=$DATA/netwerk-aanvraag.json
STATUS=$DATA/netwerk-status.json
INFO=$DATA/netwerk-info.json
BEVESTIGD=$DATA/netwerk-bevestigd
BACKUP=/var/lib/wandpaneel-netwerk
APP_UID=1000
WACHT=${WACHT:-180}
LOG=$DATA/netwerk.log

schrijf() {   # schrijf <bestand> <inhoud>: atomair, leesbaar voor de app
    printf '%s\n' "$2" > "$1.tmp"
    chown "$APP_UID:$APP_UID" "$1.tmp" 2>/dev/null || true
    mv -f "$1.tmp" "$1"
}
status() {    # status <stap> <klaar> <ok> <melding> [ip] [tot]
    schrijf "$STATUS" "{\"stap\": \"$1\", \"klaar\": $2, \"ok\": $3, \"melding\": \"$4\", \"ip\": \"${5:-}\", \"tijd\": $(date +%s), \"tot\": ${6:-0}}"
}
mislukt() { echo "!! $1" >> "$LOG"; status "Mislukt" true false "$1"; info; exit 1; }

iface() { ip -4 route show default 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "dev") { print $(i + 1); exit }}'; }
backend() {
    if systemctl is-active -q NetworkManager 2>/dev/null; then echo nm
    elif compgen -G "/etc/netplan/*.yaml" >/dev/null; then echo netplan
    elif [ -f /etc/dhcpcd.conf ]; then echo dhcpcd
    else echo onbekend; fi
}
ip_van() { ip -4 -o addr show dev "$1" 2>/dev/null | awk '{print $4; exit}'; }

info() {      # huidige instelling voor de app
    local IF ADR IP PRE MODUS GW DNS WIFI
    IF=$(iface)
    ADR=$(ip_van "$IF"); IP=${ADR%/*}; PRE=${ADR#*/}
    if ip -4 -o addr show dev "$IF" 2>/dev/null | grep -q dynamic; then MODUS=dhcp; else MODUS=statisch; fi
    GW=$(ip -4 route show default 2>/dev/null | awk '{print $3; exit}')
    DNS=$(resolvectl dns "$IF" 2>/dev/null | cut -d: -f2- | xargs || true)
    [ -n "$DNS" ] || DNS=$(awk '/^nameserver/ && $2 !~ /^127\./ {print $2}' /etc/resolv.conf 2>/dev/null | xargs)
    WIFI=false; [ -d "/sys/class/net/$IF/wireless" ] && WIFI=true
    schrijf "$INFO" "{\"interface\": \"$IF\", \"modus\": \"$MODUS\", \"ip\": \"$IP\", \"prefix\": ${PRE:-24}, \"gateway\": \"$GW\", \"dns\": \"$DNS\", \"wifi\": $WIFI, \"beheer\": \"$(backend)\", \"tijd\": $(date +%s)}"
}

[ "$(id -u)" = 0 ] || { echo "Draai dit als root."; exit 1; }
mkdir -p "$DATA"
if [ "${1:-}" = "info" ]; then info; exit 0; fi
[ -f "$AANVRAAG" ] || { info; exit 0; }

# ── aanvraag lezen en controleren ──
lees() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(str(d.get(sys.argv[2]) or '').strip())" "$AANVRAAG" "$1" 2>/dev/null; }
MODUS=$(lees modus); NIP=$(lees ip); PRE=$(lees prefix); GW=$(lees gateway); DNS=$(lees dns | tr ',;' '  ' | xargs)
rm -f "$AANVRAAG" "$BEVESTIGD"
: > "$LOG"; chown "$APP_UID:$APP_UID" "$LOG" 2>/dev/null || true
exec >> "$LOG" 2>&1
echo "== $(date '+%F %T') netwerk: $MODUS $NIP/$PRE via $GW (dns $DNS)"

isip() { [[ $1 =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]] && for o in "${BASH_REMATCH[@]:1}"; do [ "$o" -le 255 ] || return 1; done; }
case "$MODUS" in
    dhcp) ;;
    statisch)
        isip "$NIP" || mislukt "Ongeldig IP-adres"
        [[ $PRE =~ ^[0-9]+$ ]] && [ "$PRE" -ge 8 ] && [ "$PRE" -le 30 ] || mislukt "Ongeldig subnet (prefix 8 tot 30)"
        isip "$GW" || mislukt "Ongeldige gateway"
        for d in $DNS; do isip "$d" || mislukt "Ongeldige DNS-server: $d"; done
        [ -n "$DNS" ] || DNS=$GW ;;
    *) mislukt "Onbekende keuze: $MODUS" ;;
esac

IF=$(iface); [ -n "$IF" ] || mislukt "Geen netwerkaansluiting met een standaardroute gevonden"
OUD=$(ip_van "$IF"); OUD=${OUD%/*}
BE=$(backend)
mkdir -p "$BACKUP"; chmod 700 "$BACKUP"
status "Instellen" false false "Nieuwe instelling zetten" "$NIP"

# ── per beheerprogramma: bewaren, zetten, terugzetten ──
case "$BE" in
nm)
    CON=$(nmcli -g GENERAL.CONNECTION device show "$IF" 2>/dev/null)
    [ -n "$CON" ] || mislukt "Geen NetworkManager-verbinding op $IF"
    for veld in ipv4.method ipv4.addresses ipv4.gateway ipv4.dns; do
        nmcli -g "$veld" connection show "$CON" > "$BACKUP/nm.$veld"
    done
    zetten() {
        if [ "$MODUS" = dhcp ]; then
            nmcli connection modify "$CON" ipv4.method auto ipv4.addresses "" ipv4.gateway "" ipv4.dns ""
        else
            nmcli connection modify "$CON" ipv4.method manual ipv4.addresses "$NIP/$PRE" ipv4.gateway "$GW" ipv4.dns "${DNS// /,}"
        fi && nmcli connection up "$CON"
    }
    terug() {
        local m; m=$(cat "$BACKUP/nm.ipv4.method")
        if [ "$m" = manual ]; then
            nmcli connection modify "$CON" ipv4.method manual ipv4.addresses "$(sed 's/\\//g' "$BACKUP/nm.ipv4.addresses")" \
                ipv4.gateway "$(cat "$BACKUP/nm.ipv4.gateway")" ipv4.dns "$(cat "$BACKUP/nm.ipv4.dns")"
        else
            nmcli connection modify "$CON" ipv4.method "$m" ipv4.addresses "" ipv4.gateway "" ipv4.dns ""
        fi
        nmcli connection up "$CON"
    } ;;
netplan)
    [ -d "/sys/class/net/$IF/wireless" ] && mislukt "Wifi via netplan: pas dit met de hand aan"
    rm -rf "$BACKUP/netplan"; mkdir -p "$BACKUP/netplan"; cp -a /etc/netplan/. "$BACKUP/netplan/"
    MET_IF=$(grep -l -E "^[[:space:]]+$IF:" /etc/netplan/*.yaml 2>/dev/null || true)
    for f in $MET_IF; do
        grep -q -E "^[[:space:]]*(wifis|bridges|bonds|vlans|tunnels):" "$f" && mislukt "$(basename "$f") bevat meer dan alleen $IF: pas dit met de hand aan"
    done
    zetten() {
        local f=/etc/netplan/01-wandpaneel.yaml
        rm -f $MET_IF
        if [ "$MODUS" = dhcp ]; then
            printf 'network:\n  version: 2\n  ethernets:\n    %s:\n      dhcp4: true\n' "$IF" > "$f"
        else
            printf 'network:\n  version: 2\n  ethernets:\n    %s:\n      dhcp4: false\n      addresses: [%s/%s]\n      routes:\n        - to: default\n          via: %s\n      nameservers:\n        addresses: [%s]\n' \
                "$IF" "$NIP" "$PRE" "$GW" "$(echo "$DNS" | sed 's/ /, /g')" > "$f"
        fi
        chmod 600 "$f"
        netplan generate || { echo "netplan generate mislukt"; return 1; }
        netplan apply
    }
    terug() {
        rm -f /etc/netplan/*.yaml
        cp -a "$BACKUP/netplan/." /etc/netplan/
        netplan apply
    } ;;
dhcpcd)
    cp -a /etc/dhcpcd.conf "$BACKUP/dhcpcd.conf"
    # een eigen "interface $IF"-blok van iemand anders laten we liever met rust
    sed '/^# wandpaneel-begin/,/^# wandpaneel-eind/d' /etc/dhcpcd.conf | grep -q -E "^interface[[:space:]]+$IF\b" \
        && mislukt "/etc/dhcpcd.conf heeft al een eigen instelling voor $IF: pas dit met de hand aan"
    zetten() {
        sed -i '/^# wandpaneel-begin/,/^# wandpaneel-eind/d' /etc/dhcpcd.conf
        if [ "$MODUS" = statisch ]; then
            printf '# wandpaneel-begin\ninterface %s\nstatic ip_address=%s/%s\nstatic routers=%s\nstatic domain_name_servers=%s\n# wandpaneel-eind\n' \
                "$IF" "$NIP" "$PRE" "$GW" "$DNS" >> /etc/dhcpcd.conf
        fi
        ip -4 addr flush dev "$IF"
        systemctl restart dhcpcd
    }
    terug() {
        cp -a "$BACKUP/dhcpcd.conf" /etc/dhcpcd.conf
        ip -4 addr flush dev "$IF"
        systemctl restart dhcpcd
    } ;;
*)
    mislukt "Onbekend netwerkbeheer op deze computer: pas het IP-adres met de hand aan" ;;
esac

terugzetten() {
    echo "-- oude instelling terug"
    terug || echo "!! terugzetten gaf een fout"
    sleep 10
    info
}

if ! zetten; then
    terugzetten
    mislukt "Instellen lukte niet; de oude instelling staat er weer"
fi

# ── nieuw adres afwachten ──
NIEUW=""
for _ in $(seq 1 30); do
    NIEUW=$(ip_van "$IF"); NIEUW=${NIEUW%/*}
    if [ -n "$NIEUW" ] && { [ "$MODUS" = dhcp ] || [ "$NIEUW" = "$NIP" ]; }; then break; fi
    sleep 1
done
info
if [ -z "$NIEUW" ]; then
    terugzetten
    mislukt "Geen IP-adres gekregen; de oude instelling ($OUD) staat er weer"
fi
echo "-- nieuw adres: $NIEUW (oud: $OUD)"

TOT=$(( $(date +%s) + WACHT ))
status "Bevestigen" false false "Open het paneel op het nieuwe adres en druk op Bevestigen" "$NIEUW" "$TOT"
while [ "$(date +%s)" -lt "$TOT" ]; do
    if [ -f "$BEVESTIGD" ]; then
        rm -f "$BEVESTIGD"
        echo "== bevestigd: $NIEUW"
        status "Klaar" true true "Nieuw adres: $NIEUW" "$NIEUW"
        exit 0
    fi
    sleep 2
done
terugzetten
mislukt "Niet bevestigd binnen $((WACHT / 60)) minuten: het oude adres ($OUD) staat er weer"
