#!/bin/bash
# Alleen in het wandpaneel-image (staat als /usr/local/sbin/wandpaneel-eerste-start).
# Haalt het installatiescript uit de repo en draait het; probeert het een paar keer als het internet
# nog niet klaar is. Lukt het niet, dan volgende keer opstarten opnieuw.
REPO_RAW=${WANDPANEEL_RAW:-https://raw.githubusercontent.com/jsstelt/ha-wandpaneel/main}
for poging in 1 2 3 4 5; do
    if curl -fsSL "$REPO_RAW/pi/install.sh" -o /tmp/wandpaneel-install.sh && bash /tmp/wandpaneel-install.sh; then
        exit 0
    fi
    echo "Poging $poging mislukt, over een minuut opnieuw…"
    sleep 60
done
exit 1
