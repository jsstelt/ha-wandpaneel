"""Verbruik van de laatste 24 uur per meter (stekkers, kWh-meters, P1), in vakjes van 10 minuten.

Eens per minuut wordt het vermogen gemeten; per vakje bewaren we het gemiddelde en de laatste meterstand
(voor "vandaag verbruikt"). Bewaard in /data/historie.json, zodat een herstart niets kost.
"""
import asyncio
import json
import logging
import time

from .config import DATA

BESTAND = DATA / "historie.json"
VAK = 600                      # 10 minuten
BEWAAR = 25 * 3600             # iets meer dan een dag, voor "sinds middernacht"
log = logging.getLogger(__name__)


class Historie:
    def __init__(self):
        self.reeks = {}        # sleutel -> [[begin, som_w, aantal, kwh], ...]
        try:
            self.reeks = json.loads(BESTAND.read_text(encoding="utf-8"))
        except FileNotFoundError:
            pass
        except Exception as e:                                   # noqa: BLE001
            log.warning("historie niet gelezen: %s", e)

    def meet(self, sleutel, w, kwh=None, nu=None):
        if w is None:
            return
        nu = nu or time.time()
        t = int(nu // VAK * VAK)
        r = self.reeks.setdefault(sleutel, [])
        if r and r[-1][0] == t:
            r[-1][1] += w
            r[-1][2] += 1
            if kwh is not None:
                r[-1][3] = kwh
        else:
            r.append([t, w, 1, kwh])
        while r and r[0][0] < nu - BEWAAR:
            r.pop(0)

    def hernoemen(self, oud, nieuw):
        """Reeks onder een nieuwe sleutel (bv. een omvormer die een ander IP-adres kreeg)."""
        if oud in self.reeks and oud != nieuw:
            self.reeks[nieuw] = self.reeks.pop(oud) + self.reeks.get(nieuw, [])
            self.reeks[nieuw].sort(key=lambda x: x[0])

    def uit(self):
        return {k: [[t, round(s / n, 1), kwh] for t, s, n, kwh in r] for k, r in self.reeks.items() if r}

    def bewaren(self):
        tmp = BESTAND.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.reeks), encoding="utf-8")
        tmp.replace(BESTAND)


async def meten(hist, verzamelaar, cfg):
    n = 0
    while True:
        await asyncio.sleep(60)
        try:
            for m in verzamelaar.meters(cfg):
                if m["ok"]:
                    hist.meet("m:" + m["id"], m["w"], m["kwh"])
            se = verzamelaar.bronnen.get("solaredge")
            if se and se.ok:
                hist.meet("se", se.waarden.get("zon"), se.waarden.get("zon_kwh"))
                for o in se.waarden.get("omvormers") or []:
                    hist.meet("se:" + o["host"], o.get("w"), o.get("kwh"))
            hw = verzamelaar.bronnen.get("homewizard")
            p1 = (hw.waarden.get("p1") or {}) if hw and hw.ok else {}
            if p1.get("active_power_w") is not None:
                hist.meet("p1", p1["active_power_w"], p1.get("total_power_import_kwh"))
            # gas en water: alleen de meterstand (voor "vandaag" in de cirkels op het dashboard)
            if p1.get("total_gas_m3") is not None:
                hist.meet("gas", 0, p1["total_gas_m3"])
            water = next((x for x in p1.get("extern") or [] if x.get("type") == "water_meter"), None)
            if water and water.get("value") is not None:
                hist.meet("water", water.get("lpm") or 0, water["value"])   # liter per minuut + stand (m³)
            n += 1
            if n % 10 == 0:
                hist.bewaren()
        except Exception as e:                                   # noqa: BLE001 – meten mag nooit de app stoppen
            log.warning("historie: %s", e)
