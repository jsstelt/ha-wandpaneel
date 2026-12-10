#!/bin/bash
# Eenmalig: Docker installeren op de server (Ubuntu) voor de paneel-app.
# Draaien met:  sudo bash install-docker.sh
set -e
export DEBIAN_FRONTEND=noninteractive
APT="apt-get -o Dpkg::Use-Pty=0 -y"

$APT update </dev/null
$APT install docker.io docker-compose-v2 </dev/null
systemctl enable --now docker

# gebruiker joost mag Docker bedienen (= root-rechten via Docker; bewuste keuze)
usermod -aG docker joost

# map voor de app en zijn instellingen
mkdir -p /opt/wandpaneel/data
chown -R joost:joost /opt/wandpaneel

docker --version
docker compose version
echo "Klaar. Log één keer opnieuw in als joost zodat de groep docker actief wordt."
