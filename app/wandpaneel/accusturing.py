"""Thuisaccu (Anker Solarbank Max AC) sturen via Modbus: wanneer laden en wanneer ontladen.

Laden:    "zon"      alleen met overschot van de zonnepanelen
          "goedkoop" alleen uit het net in de goedkoopste kwartieren (genoeg om de accu vol te krijgen)
          "beide"    zon én de goedkoopste kwartieren
Ontladen: "altijd"   wanneer het huis stroom afneemt
          "duur"     alleen als de stroom duurder is dan het midden van de prijzen van vandaag
          "nooit"    accu vasthouden (reserve)

Werkwijze: de accu gaat in werkmodus 3 ("sturing door derden"); het paneel zet elke 5 seconden het vermogen:
vast laden uit het net in een goedkoop kwartier, en anders bijregelen op de P1-meter (overschot erin, afname eruit),
begrensd door wat volgens de keuzes mag. Valt de P1-meter of Modbus weg, of gaat de sturing uit, dan krijgt de
accu zijn oude werkmodus terug (bv. de AI-modus van Anker).
"""
import asyncio
import logging
import math
import time

from .modbus import VERMOGEN, WERKMODUS

log = logging.getLogger("wandpaneel.accu")
TIK = 5
STANDAARD = {"aan": False, "laden": "zon", "ontladen": "altijd", "max_laden": 2400, "vorige_modus": None}


class Sturing:
    def __init__(self):
        self.status = {"actief": False, "tekst": "Uit", "setpunt": 0}
        self.setpunt = 0.0
        self.geschreven = (None, None, 0.0)      # (modus, vermogen, tijd)

    def _bron(self, verzamelaar):
        a = verzamelaar.bronnen.get("anker")
        return a if a and getattr(a, "mb", None) and a.ok else None

    async def _zet(self, mb, modus, vermogen):
        """Alleen schrijven wat veranderd is, en het vermogen minstens elke 30 s opnieuw (houdt de sturing levend)."""
        m, v, t = self.geschreven
        if modus != m:
            await mb.schrijf16(WERKMODUS, modus)
        if modus == 3 and (vermogen != v or time.time() - t > 30 or modus != m):
            await mb.schrijf32(VERMOGEN, int(vermogen))
        self.geschreven = (modus, vermogen, time.time())

    async def terug(self, verzamelaar, cfg):
        """Sturing uit: accu terug naar de werkmodus van daarvoor."""
        st = cfg.setdefault("accusturing", dict(STANDAARD))
        a = self._bron(verzamelaar)
        vorige = st.get("vorige_modus")
        if a and self.geschreven[0] == 3:
            try:
                await a.mb.schrijf32(VERMOGEN, 0)
                await a.mb.schrijf16(WERKMODUS, vorige if vorige is not None else 0)
            except Exception as e:                      # noqa: BLE001
                log.warning("accu terugzetten: %s", e)
                return False
        self.geschreven, self.setpunt = (None, None, 0.0), 0.0
        self.status = {"actief": False, "tekst": "Uit · de accu volgt de Anker-app", "setpunt": 0}
        return True

    @staticmethod
    def _prijzen(verzamelaar):
        p = verzamelaar.bronnen.get("prijzen")
        return (p.waarden.get("stroom") or []) if p and p.ok else []

    def plan(self, st, w, prijzen, cap_kwh, nu=None):
        """Wat mag er nu? → (vast vermogen of None, ondergrens, bovengrens, uitleg). − = laden, + = ontladen."""
        nu = nu or time.time()
        soc = w.get("accu_soc") or 0
        laadbaar = max(0, w.get("laadbaar") or st.get("max_laden") or 2400)
        ontlaadbaar = max(0, w.get("ontlaadbaar") or 2400)
        p_laden = min(laadbaar, st.get("max_laden") or 2400)
        rest = [(t, v) for t, v in prijzen if t + 900 > nu]
        huidig = next((v for t, v in prijzen if t <= nu < t + 900), None)
        # goedkoop laden: de goedkoopste kwartieren vanaf nu, zoveel als nodig om vol te komen
        if st.get("laden") in ("goedkoop", "beide") and huidig is not None and soc < (w.get("laadgrens") or 100) and p_laden > 0:
            nodig_kwh = (min(100, w.get("laadgrens") or 100) - soc) / 100 * cap_kwh
            n = max(1, math.ceil(nodig_kwh / (p_laden / 1000 * 0.25)))
            goedkoopste = sorted(v for _, v in rest)[:n]
            if goedkoopste and huidig <= goedkoopste[-1]:
                return -p_laden, None, None, f"Laadt uit het net: goedkoop kwartier (€ {huidig:.3f})".replace(".", ",")
        lo = -p_laden if st.get("laden") in ("zon", "beide") else 0
        ontl = st.get("ontladen", "altijd")
        if ontl == "nooit":
            hi, waarom = 0, "vasthouden"
        elif ontl == "duur" and huidig is not None:
            vandaag = sorted(v for t, v in prijzen if time.localtime(t).tm_yday == time.localtime(nu).tm_yday) or [huidig]
            midden = vandaag[len(vandaag) // 2]
            hi, waarom = (ontlaadbaar, "dure stroom") if huidig >= midden else (0, "goedkope stroom: vasthouden")
        else:
            hi, waarom = ontlaadbaar, ""
        delen = (["laadt met zon"] if lo < 0 else ["laadt niet met zon"]) + (["levert aan huis"] if hi > 0 else [])
        return None, lo, hi, (", ".join(delen) + (f" ({waarom})" if waarom else "")).capitalize()

    async def tik(self, verzamelaar, cfg):
        st = cfg.setdefault("accusturing", dict(STANDAARD))
        if not st.get("aan"):
            if self.geschreven[0] == 3:
                await self.terug(verzamelaar, cfg)
            return
        a = self._bron(verzamelaar)
        hw = verzamelaar.bronnen.get("homewizard")
        p1 = (hw.waarden.get("p1") or {}) if hw and hw.ok else {}
        net = p1.get("active_power_w")
        vers = hw and hw.ok and time.time() - hw.tijd < 30 and a and time.time() - a.tijd < 30
        if not a or net is None or not vers:
            if self.geschreven[0] == 3:
                await self.terug(verzamelaar, cfg)
            self.status = {"actief": False, "tekst": "Wacht op de accu (Modbus) en de P1-meter", "setpunt": 0}
            return
        w = a.waarden
        if st.get("vorige_modus") is None and w.get("werkmodus") is not None and w.get("werkmodus") != 3:
            st["vorige_modus"] = w["werkmodus"]          # om later terug te zetten
            from . import config
            config.opslaan(cfg)
        cap = float((cfg["bronnen"].get("anker") or {}).get("capaciteit") or 5)
        vast, lo, hi, tekst = self.plan(st, w, self._prijzen(verzamelaar), cap)
        if vast is not None:
            self.setpunt = vast
        else:
            # bijregelen op de P1-meter: afname → meer ontladen, teruglevering → meer laden
            if abs(net) > 25:
                self.setpunt += 0.8 * net
            self.setpunt = max(lo, min(hi, self.setpunt))
        doel = round(self.setpunt / 10) * 10
        await self._zet(a.mb, 3, doel)
        self.status = {"actief": True, "tekst": tekst, "setpunt": doel}


async def lus(sturing, verzamelaar, cfg):
    while True:
        await asyncio.sleep(TIK)
        try:
            await sturing.tik(verzamelaar, cfg)
        except asyncio.CancelledError:
            raise
        except Exception as e:                          # noqa: BLE001
            log.warning("accusturing: %s", e)
            sturing.status = {"actief": False, "tekst": f"Fout: {str(e)[:80]}", "setpunt": 0}
