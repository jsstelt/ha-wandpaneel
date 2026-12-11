#!/bin/bash
# Uitrollen naar de server (vanuit Git Bash op de pc, in de hoofdmap van de repo):
#   bash app/deploy.sh
# Rolt de huidige stand van je werkmap uit, ook als die nog niet als versie is uitgebracht.
#
# Heeft de server de updater (pi/install.sh, map /opt/wandpaneel/src is dan een git-repo), dan komt deze
# testversie in /opt/wandpaneel/dev en blijft de updater ongemoeid. "Bijwerken" bij Instellingen →
# Software zet de server daarna weer op de nieuwste uitgebrachte versie.
set -e
HOST=${HOST:-joost@192.168.2.5}
cd "$(dirname "$0")/.."
tar czf /tmp/wandpaneel-src.tgz app config/www/paneel
scp -q /tmp/wandpaneel-src.tgz "$HOST":/tmp/
ssh "$HOST" 'set -e
if [ -d /opt/wandpaneel/src/.git ]; then DOEL=/opt/wandpaneel/dev; else DOEL=/opt/wandpaneel/src; fi
rm -rf "$DOEL" && mkdir -p "$DOEL" && tar xzf /tmp/wandpaneel-src.tgz -C "$DOEL"
cd "$DOEL" && docker compose -f app/docker-compose.yml up -d --build
docker ps --filter name=wandpaneel --format "{{.Status}}"
echo "Uitgerold vanuit $DOEL"'
