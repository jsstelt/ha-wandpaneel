#!/bin/bash
# Eenmalig: de eigen server overzetten op de updater (net als een Pi elders), vanuit Git Bash op de pc:
#   bash tools/server-updater.sh
# Draait pi/install.sh op de server (vraagt je sudo-wachtwoord). Daarna staat de nieuwste uitgebrachte
# versie erop en werkt "Bijwerken" bij Instellingen → Software. Instellingen in /opt/wandpaneel/data blijven staan.
# app/deploy.sh blijft werken voor testversies (zie daar).
set -e
HOST=${HOST:-joost@192.168.2.5}
ssh -t "$HOST" 'curl -fsSL https://raw.githubusercontent.com/jsstelt/ha-wandpaneel/main/pi/install.sh -o /tmp/wandpaneel-install.sh && sudo bash /tmp/wandpaneel-install.sh'
