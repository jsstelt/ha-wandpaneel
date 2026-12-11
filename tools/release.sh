#!/bin/bash
# Nieuwe versie uitbrengen, zodat panelen elders hem bij Instellingen → Software zien:
#   bash tools/release.sh 0.29.0
#
# Werkwijze thuis: werk en commit gewoon op main (en rol uit naar je eigen server met app/deploy.sh).
# Andere panelen merken daar niets van. Pas als je dit script draait, krijgen ze de melding
# "Nieuwe versie" en kunnen ze bijwerken.
#
# Het script:
#   1. zet de versie in main.py en de ?v=… in index.html en admin.html (als dat nog niet zo is),
#   2. commit dat, maakt de tag v<versie> en pusht beide naar GitHub.
# Wat er nieuw is, komt in de updatemelding uit de regel "- v<versie>: …" in README.md: schrijf die eerst.
set -euo pipefail

V=${1:-}
[[ $V =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Gebruik: bash tools/release.sh 0.29.0"; exit 1; }
cd "$(dirname "$0")/.."

MAIN=app/wandpaneel/main.py
HTML=(app/wandpaneel/static/index.html app/wandpaneel/static/admin.html)

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "Er zijn nog wijzigingen die niet gecommit zijn. Commit die eerst (of zet ze opzij)."
    exit 1
fi
git fetch -q --tags origin
if git rev-parse -q --verify "refs/tags/v$V" >/dev/null; then
    echo "Versie v$V bestaat al."
    exit 1
fi
LAATSTE=$(git tag -l 'v*' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -n 1 || true)
if [ -n "$LAATSTE" ] && [ "$(printf '%s\nv%s\n' "$LAATSTE" "$V" | sort -V | tail -n 1)" != "v$V" ]; then
    echo "v$V is niet nieuwer dan de laatst uitgebrachte versie $LAATSTE."
    exit 1
fi
if ! grep -q "^- v$V: " README.md; then
    echo "README.md heeft nog geen regel '- v$V: …'. Schrijf daar wat er nieuw is (dat komt in de updatemelding)."
    exit 1
fi

HUIDIG=$(sed -n 's/^VERSIE = "\(.*\)"/\1/p' "$MAIN")
if [ "$HUIDIG" != "$V" ]; then
    sed -i "s/^VERSIE = \".*\"/VERSIE = \"$V\"/" "$MAIN"
    sed -i "s/?v=[0-9][0-9.]*\"/?v=$V\"/g" "${HTML[@]}"
    git add "$MAIN" "${HTML[@]}"
    git commit -q -m "Paneel-app $V"
    echo "Versie in de code op $V gezet en gecommit."
fi
git tag -a "v$V" -m "Paneel-app $V"
git push -q origin HEAD
git push -q origin "v$V"
echo "Versie v$V uitgebracht. Panelen met de updater zien hem binnen 6 uur (of meteen met 'Controleer')."
