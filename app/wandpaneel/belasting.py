"""Stekkers afschakelen als het huis te veel uit het net trekt (bv. laadpaal + boiler + oven tegelijk).

Per stekker in de instellingen: "Uit boven ... W" (max_net). Komt de afname uit het net (P1-meter) daar
twee metingen op rij boven, dan zet het paneel die stekker uit (de zwaarste eerst, één per keer, en dan even
wachten tot de P1-meter het verschil ziet). Is er weer ruimte voor het vermogen dat de stekker had, met wat
marge, en dat al 15 minuten lang, dan gaat hij vanzelf weer aan. Of, per stekker te kiezen (terug = "onder"):
zodra het net 15 minuten onder de grens zit, ook als het vermogen van de stekker daar niet meer bij past. Alleen stekkers die het paneel zelf uitzette
gaan weer aan; zet je hem intussen met de hand aan, dan neemt het paneel hem niet meer mee als 'uitgezet'.
Wat het paneel uitzette wordt bewaard (/data/afgeschakeld.json), zodat een herstart een stekker niet uit laat staan.
"""
import asyncio
import json
import logging
import time

from . import config

log = logging.getLogger("wandpaneel.belasting")
TIK = 5
OVER_TIKKEN = 2          # zo vaak op rij te hoog voor er iets uit gaat (geen reactie op een piekje)
NA_SCHAKELEN = 15        # seconden wachten na schakelen: de P1-meter moet het verschil eerst zien
TERUG_NA = 900           # zo lang ruimte (15 min) voor de stekker weer aan gaat
BESTAND = config.DATA / "afgeschakeld.json"
MARGE = 250              # W ruimte boven op het vermogen van de stekker


def grens(m):
    """Ingestelde grens in W (0 = uit)."""
    if m.get("max_net_aan") is False:
        return 0.0
    try:
        return max(0.0, float(m.get("max_net") or 0))
    except (TypeError, ValueError):
        return 0.0


class Bewaker:
    def __init__(self, melden=None):
        try:                           # id → {"t", "w", "grens"}: door het paneel uitgezet (ook van voor een herstart)
            self.uit = {k: v for k, v in json.loads(BESTAND.read_text()).items() if isinstance(v, dict) and "w" in v}
        except Exception:              # noqa: BLE001
            self.uit = {}
        self._bewaard = dict(self.uit)
        self.over = 0
        self.rust_tot = 0.0
        self.ruimte_sinds = {}
        self.melden = melden or (lambda tekst: None)

    def status(self, mid):
        u = self.uit.get(mid)
        return {"tijd": int(u["t"]), "grens": u["grens"]} if u else None

    def _bewaren(self):
        if self.uit != self._bewaard:
            try:
                BESTAND.write_text(json.dumps(self.uit))
                self._bewaard = dict(self.uit)
            except OSError as e:
                log.warning("afgeschakeld bewaren: %s", e)

    async def tik(self, verzamelaar, cfg):
        try:
            await self._tik(verzamelaar, cfg)
        finally:
            self._bewaren()

    async def _tik(self, verzamelaar, cfg):
        hw, mb = verzamelaar.bronnen.get("homewizard"), verzamelaar.bronnen.get("meters")
        lijst = [m for m in (cfg["bronnen"].get("meters") or {}).get("lijst", []) if grens(m) > 0]
        if not lijst or not hw or not hw.ok or not mb or time.time() - hw.tijd > 30:
            return
        net = (hw.waarden.get("p1") or {}).get("active_power_w")
        if net is None:
            return
        nu = time.time()
        # met de hand weer aangezet (of uit de lijst gehaald): niet meer als 'uitgezet' bijhouden
        for mid in list(self.uit):
            m = next((x for x in lijst if x["id"] == mid), None)
            if not m or (mb.waarden.get(mid) or {}).get("aan") is True:
                self.uit.pop(mid, None)
        if nu < self.rust_tot:
            return
        te_hoog = [m for m in lijst if net > grens(m)]
        self.over = self.over + 1 if te_hoog else 0
        if self.over >= OVER_TIKKEN:
            kandidaten = [m for m in te_hoog if (mb.waarden.get(m["id"]) or {}).get("aan") and not (mb.waarden.get(m["id"]) or {}).get("slot")]
            if kandidaten:
                m = max(kandidaten, key=lambda x: (mb.waarden.get(x["id"]) or {}).get("w") or 0)
                w = (mb.waarden.get(m["id"]) or {}).get("w") or 0
                try:
                    await mb.schakelen(verzamelaar.sessie, m["id"], False)
                except Exception as e:                    # noqa: BLE001
                    log.warning("%s uitzetten lukt niet: %s", m.get("naam"), e)
                    self.rust_tot = nu + 60
                    return
                self.uit[m["id"]] = {"t": nu, "w": float(w), "grens": grens(m)}
                self.ruimte_sinds.pop(m["id"], None)
                log.info("%s uitgezet: net %d W boven %d W", m.get("naam"), net, grens(m))
                self.melden(f"{m.get('naam') or 'Stekker'} uitgezet: meer dan {int(grens(m))} W uit het net")
                self.over, self.rust_tot = 0, nu + NA_SCHAKELEN
            return
        # weer aanzetten: genoeg ruimte voor het vermogen dat hij had, en dat al een tijdje
        for mid, u in list(self.uit.items()):
            m = next(x for x in lijst if x["id"] == mid)
            nodig = 0 if m.get("terug") == "onder" else u["w"] + MARGE      # "onder": alleen het net onder de grens
            if net + nodig < grens(m):
                self.ruimte_sinds.setdefault(mid, nu)
                if nu - self.ruimte_sinds[mid] >= TERUG_NA:
                    try:
                        await mb.schakelen(verzamelaar.sessie, mid, True)
                    except Exception as e:                # noqa: BLE001
                        log.warning("%s weer aanzetten lukt niet: %s", m.get("naam"), e)
                        self.rust_tot = nu + 60
                        return
                    self.uit.pop(mid, None)
                    self.ruimte_sinds.pop(mid, None)
                    log.info("%s weer aangezet", m.get("naam"))
                    self.melden(f"{m.get('naam') or 'Stekker'} weer aangezet")
                    self.rust_tot = nu + NA_SCHAKELEN
                    return                                # één per keer
            else:
                self.ruimte_sinds.pop(mid, None)


async def lus(bewaker, verzamelaar, cfg):
    while True:
        await asyncio.sleep(TIK)
        try:
            await bewaker.tik(verzamelaar, cfg)
        except asyncio.CancelledError:
            raise
        except Exception as e:                          # noqa: BLE001
            log.warning("belasting: %s", e)
