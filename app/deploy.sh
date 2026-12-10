#!/bin/bash
# Uitrollen naar de server (vanuit Git Bash op de pc, in de hoofdmap van de repo):
#   bash app/deploy.sh
set -e
HOST=${HOST:-joost@192.168.2.5}
cd "$(dirname "$0")/.."
tar czf /tmp/wandpaneel-src.tgz app config/www/paneel
scp -q /tmp/wandpaneel-src.tgz "$HOST":/tmp/
ssh "$HOST" "rm -rf /opt/wandpaneel/src && mkdir -p /opt/wandpaneel/src && tar xzf /tmp/wandpaneel-src.tgz -C /opt/wandpaneel/src && cd /opt/wandpaneel/src && docker compose -f app/docker-compose.yml up -d --build && docker ps --filter name=wandpaneel --format '{{.Status}}'"
