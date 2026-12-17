#!/bin/bash
# Installeert de netwerkhulp (IP-adres instellen vanuit het paneel) vanuit de map waar dit script staat.
# Wordt ook gedaan door install.sh en bij "Bijwerken"; met de hand op een bestaande server:
#   sudo bash /opt/wandpaneel/src/pi/netwerk-installeren.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Draai dit met sudo."; exit 1; }
HIER=$(cd "$(dirname "$0")" && pwd)
install -m 755 "$HIER/netwerk.sh" /usr/local/sbin/wandpaneel-netwerk
install -m 644 "$HIER/wandpaneel-netwerk.path" "$HIER/wandpaneel-netwerk.service" "$HIER/wandpaneel-netwerk-info.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now wandpaneel-netwerk.path
systemctl enable wandpaneel-netwerk-info.service
/usr/local/sbin/wandpaneel-netwerk info
echo "Netwerkhulp geinstalleerd: het IP-adres staat nu bij Instellingen -> Netwerk."
