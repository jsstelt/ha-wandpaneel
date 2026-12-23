"""Thuisaccu (Anker Solarbank Max AC) sturen via Modbus: wanneer laden en wanneer ontladen.

Laden:    "zon"      alleen met overschot van de zonnepanelen
          "goedkoop" alleen uit het net in de goedkoopste kwartieren (genoeg om de accu vol te krijgen)
          "beide"    zon én de goedkoopste kwartieren
Max. laad- en ontlaadvermogen (max_laden, max_ontladen, W, voor alle accu's samen) zijn in te stellen op de pagina Energie.
Ontladen: "altijd"   wanneer het huis stroom afneemt
          "duur"     alleen als de stroom duurder is dan het midden van de prijzen van vandaag
          "nooit"    accu vasthouden (reserve)

Werkwijze: de accu gaat in werkmodus 3 ("sturing door derden"); het paneel zet elke 5 seconden het vermogen:
vast laden uit het net in een goedkoop kwartier, en anders bijregelen op de P1-meter (overschot erin, afname eruit),
begrensd door wat volgens de keuzes mag, en door de grens voor het net (max_net bij Anker): laden gaat
nooit zo hard dat het huis meer dan die grens uit het net haalt. Valt de P1-meter of Modbus weg, of gaat de sturing uit, dan krijgt de
accu zijn oude werkmodus terug (bv. de AI-modus van Anker).
"""
import asyncio
import logging
import math
import time

from .modbus import VERMOGEN, WERKMODUS

log = logging.getLogger("wandpaneel.accu")
TIK = 5
STANDAARD = {"aan": False, "laden": "zon", "ontladen": "altijd", "max_laden": 2400, "max_ontladen": 2400, "vorige_modi": {}}


def max_net(cfg):
    """Hoeveel W het huis hooguit uit het net mag halen terwijl de accu laadt (0 = geen grens)."""
    a = cfg["bronnen"].get("anker") or {}
    if a.get("max_net_aan") is False:
        return 0.0
    try:
        return max(0.0, float(a.get("max_net") or 0))
    except (TypeError, ValueError):
        return 0.0


class Sturing:
    def __init__(self):
        self.status = {"actief": False, "tekst": "Uit", "setpunt": 0}
        self.setpunt = 0.0
        self.geschreven = {}                     # host → (modus, vermogen, tijd)

    def _bron(self, verzamelaar):
        a = verzamelaar.bronnen.get("anker")
        return a if a and getattr(a, "mb", None) and a.ok else None

    async def _zet(self, a, modus, vermogen):
        """Vermogen verdelen over de accu's (naar wat elk kan laden/ontladen); alleen schrijven wat veranderd is,
        en het vermogen minstens elke 30 s opnieuw (houdt de sturing levend)."""
        eenheden = {e["host"]: e for e in a.waarden.get("eenheden") or []}
        sleutel = "laadbaar" if vermogen < 0 else "ontlaadbaar"
        kan = {h: max(0, e.get(sleutel) or 0) for h, e in eenheden.items() if h in a.mb}   # alleen bereikbare accu's
        if not kan:
            return
        if sum(kan.values()) <= 0:
            kan = {h: 1 for h in kan}
        totaal = sum(kan.values())
        for h, mb in a.mb.items():
            if h not in kan:
                continue
            v = round(vermogen * kan[h] / totaal / 10) * 10
            m, vo, t = self.geschreven.get(h, (None, None, 0.0))
            if modus != m:
                await mb.schrijf16(WERKMODUS, modus)
            if modus == 3 and (v != vo or time.time() - t > 30 or modus != m):
                await mb.schrijf32(VERMOGEN, int(v))
            self.geschreven[h] = (modus, v, time.time())

    async def terug(self, verzamelaar, cfg):
        """Sturing uit: elke accu terug naar zijn werkmodus van daarvoor."""
        st = cfg.setdefault("accusturing", dict(STANDAARD))
        a = verzamelaar.bronnen.get("anker")
        vorige = st.get("vorige_modi") or {}
        gelukt = True
        for h, (m, _, _) in list(self.geschreven.items()):
            mb = (getattr(a, "mb", None) or {}).get(h) if a else None
            if m == 3 and mb:
                try:
                    await mb.schrijf32(VERMOGEN, 0)
                    await mb.schrijf16(WERKMODUS, vorige.get(h, 0))
                except Exception as e:                  # noqa: BLE001
                    log.warning("accu %s terugzetten: %s", h, e)
                    gelukt = False
                    continue
            self.geschreven.pop(h, None)
        self.setpunt = 0.0
        self.status = {"actief": False, "tekst": "Uit · de accu volgt de Anker-app", "setpunt": 0}
        return gelukt

    def bezig(self):
        return any(m == 3 for m, _, _ in self.geschreven.values())

    @staticmethod
    def _prijzen(verzamelaar):
        p = verzamelaar.bronnen.get("prijzen")
        return (p.waarden.get("stroom") or []) if p and p.ok else []

    def plan(self, st, w, prijzen, cap_kwh, nu=None):
        """Wat mag er nu? → (vast vermogen of None, ondergrens, bovengrens, uitleg). − = laden, + = ontladen."""
        nu = nu or time.time()
        soc = w.get("accu_soc") or 0
        laadbaar = max(0, w.get("laadbaar") or st.get("max_laden") or 2400)
        ontlaadbaar = min(max(0, w.get("ontlaadbaar") or 2400), st.get("max_ontladen") or 2400)   # zelf in te stellen maximum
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

    def vooruit(self, st, w, prijzen, cap_kwh, nu=None):
        """Planning voor de komende 24 uur, per kwartier met een bekende prijs (zelfde regels als plan()):
        L = laden uit het net (goedkoopste kwartieren), O = ontladen mag, - = vasthouden.
        Elke 5 s opnieuw gerekend: met de prijzen van morgen (± 14 uur bekend) en de lading van nu."""
        nu = nu or time.time()
        alle = sorted((t, v) for t, v in prijzen if t + 900 > nu)
        komend = [(t, v) for t, v in alle if t < nu + 24 * 3600]
        if not komend:
            return None
        soc = w.get("accu_soc") or 0
        p_laden = min(max(0, w.get("laadbaar") or st.get("max_laden") or 2400), st.get("max_laden") or 2400)
        drempel = None
        if st.get("laden") in ("goedkoop", "beide") and soc < (w.get("laadgrens") or 100) and p_laden > 0:
            nodig_kwh = (min(100, w.get("laadgrens") or 100) - soc) / 100 * cap_kwh
            n = max(1, math.ceil(nodig_kwh / (p_laden / 1000 * 0.25)))
            drempel = sorted(v for _, v in alle)[:n][-1]
        ontl = st.get("ontladen", "altijd")
        midden = {}
        for t, v in prijzen:
            midden.setdefault(time.localtime(t).tm_yday, []).append(v)
        midden = {d: sorted(l)[len(l) // 2] for d, l in midden.items()}
        tekens = []
        for t, v in komend:
            if drempel is not None and v <= drempel:
                tekens.append("L")
            elif ontl == "altijd" or (ontl == "duur" and v >= midden.get(time.localtime(t).tm_yday, v)):
                tekens.append("O")
            else:
                tekens.append("-")
        return {"van": komend[0][0], "a": "".join(tekens), "zon": st.get("laden") in ("zon", "beide"),
                "laden": st.get("laden"), "ontladen": ontl}

    async def tik(self, verzamelaar, cfg):
        st = cfg.setdefault("accusturing", dict(STANDAARD))
        if not st.get("aan"):
            if self.bezig():
                await self.terug(verzamelaar, cfg)
            return
        a = self._bron(verzamelaar)
        hw = verzamelaar.bronnen.get("homewizard")
        p1 = (hw.waarden.get("p1") or {}) if hw and hw.ok else {}
        net = p1.get("active_power_w")
        vers = hw and hw.ok and time.time() - hw.tijd < 30 and a and time.time() - a.tijd < 30
        if not a or net is None or not vers:
            if self.bezig():
                await self.terug(verzamelaar, cfg)
            self.status = {"actief": False, "tekst": "Wacht op de accu (Modbus) en de P1-meter", "setpunt": 0}
            return
        w = a.waarden
        vorige = st.setdefault("vorige_modi", {})
        nieuw = {e["host"]: e["werkmodus"] for e in w.get("eenheden") or []
                 if e["host"] not in vorige and e.get("werkmodus") not in (None, 3)}
        if nieuw:                                        # eigen werkmodus van elke accu: om later terug te zetten
            vorige.update(nieuw)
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
        # grens voor het net: nooit zo hard laden dat het huis meer dan max_net uit het net haalt
        # (bv. auto aan de lader en de boiler springt aan); zit het huis zelf al boven de grens, dan levert
        # de accu bij als ontladen nu mag.
        grens = max_net(cfg)
        if grens:
            accu_nu = w.get("accu")
            zonder_accu = net + (accu_nu if accu_nu is not None else self.setpunt)   # afname als de accu niets deed
            minimum = min(hi if vast is None else 0, zonder_accu - grens)
            if self.setpunt < minimum:
                self.setpunt = minimum
                tekst += f" · begrensd: max {int(grens)} W uit het net"
        doel = round(self.setpunt / 10) * 10
        await self._zet(a, 3, doel)
        self.status = {"actief": True, "tekst": tekst, "setpunt": doel,
                       "planning": self.vooruit(st, w, self._prijzen(verzamelaar), cap)}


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
