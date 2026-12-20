"""Verbruik van de laatste 24 uur per meter (stekkers, kWh-meters, P1), in vakjes van 10 minuten.

Eens per minuut wordt het vermogen gemeten; per vakje bewaren we het gemiddelde en de laatste meterstand
(voor "vandaag verbruikt"). Bewaard in /data/historie.json, zodat een herstart niets kost.
"""
import asyncio
import datetime as dt
import json
import logging
import time

from .config import DATA

BESTAND = DATA / "historie.json"
VAK = 600                      # 10 minuten
BEWAAR = 8 * 86400 + 3600       # ruim een week: om bij Energie dagen terug te kijken
STANDAARD = 25 * 3600           # /api/historie zonder van/tot: iets meer dan een dag
STANDEN = DATA / "standen.json"   # meterstanden aan het begin van elke dag (voor zelfvoorzienend per week/maand/jaar)
STANDEN_DAGEN = 400
log = logging.getLogger(__name__)


def jaarbegin(maand=1, dag=1):
    """Eerste dag van het lopende (contract)jaar, bv. 1 januari of 15 november."""
    vandaag = dt.date.today()
    maand, dag = min(12, max(1, int(maand or 1))), min(28, max(1, int(dag or 1)))
    b = dt.date(vandaag.year, maand, dag)
    return b if b <= vandaag else b.replace(year=b.year - 1)


def maandbegin(dag=1):
    """Eerste dag van de lopende (contract)maand: de 1e, of bv. de 15e als je maand op die dag begint."""
    vandaag = dt.date.today()
    dag = min(28, max(1, int(dag or 1)))
    if vandaag.day >= dag:
        return vandaag.replace(day=dag)
    vorige = vandaag.replace(day=1) - dt.timedelta(days=1)
    return vorige.replace(day=dag)


class Historie:
    def __init__(self):
        self.reeks = {}        # sleutel -> [[begin, som_w, aantal, kwh], ...]
        try:
            self.reeks = json.loads(BESTAND.read_text(encoding="utf-8"))
        except FileNotFoundError:
            pass
        except Exception as e:                                   # noqa: BLE001
            log.warning("historie niet gelezen: %s", e)
        self.standen = {}      # "JJJJ-MM-DD" -> {"imp", "exp", "zon"} in kWh, eerste meting van die dag
        try:
            self.standen = json.loads(STANDEN.read_text(encoding="utf-8"))
        except FileNotFoundError:
            pass
        except Exception as e:                                   # noqa: BLE001
            log.warning("dagstanden niet gelezen: %s", e)

    def accustand(self, geladen, ontladen):
        """Tellers van de thuisaccu (kWh geladen/ontladen) bij de dagstand van vandaag, voor de dagtotalen."""
        dag = self.standen.get(dt.date.today().isoformat())
        if dag is None or geladen is None or ontladen is None or "accu_in" in dag:
            return
        dag["accu_in"], dag["accu_uit"] = geladen, ontladen
        tmp = STANDEN.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.standen), encoding="utf-8")
        tmp.replace(STANDEN)

    def dagen(self, nu, van=None, tot=None):
        """Per dag (kWh): uit het net, teruggeleverd, zon, accu geladen/ontladen en het verbruik van het huis.
        Een dag = stand van die dag tot de stand van de volgende dag (vandaag: tot `nu`, de huidige standen)."""
        k = sorted(self.standen)
        uit = []
        for i, d in enumerate(k):
            if (van and d < van) or (tot and d > tot):
                continue
            a = self.standen[d]
            b = self.standen[k[i + 1]] if i + 1 < len(k) else (nu if d == dt.date.today().isoformat() else None)
            if not b:
                continue
            verschil = lambda s: (max(0.0, b[s] - a[s]) if a.get(s) is not None and b.get(s) is not None else None)   # noqa: E731
            r = {"dag": d, "imp": verschil("imp"), "exp": verschil("exp"), "zon": verschil("zon"),
                 "accu_in": verschil("accu_in"), "accu_uit": verschil("accu_uit"), "gas": verschil("gas"),
                 "water": verschil("water"), "volledig": i + 1 < len(k)}
            ma, mb = a.get("m") or {}, b.get("m") or {}                # per kWh-meter / stekker
            r["m"] = {m: round(max(0.0, mb[m] - ma[m]), 3) for m in ma if ma[m] is not None and mb.get(m) is not None}
            if r["imp"] is not None and r["exp"] is not None:
                r["huis"] = max(0.0, r["imp"] + (r["zon"] or 0) - r["exp"] + (r["accu_uit"] or 0) - (r["accu_in"] or 0))
            uit.append({x: (round(v, 2) if isinstance(v, float) else v) for x, v in r.items()})
        return uit

    def stand(self, imp, exp, zon):
        """Meterstanden van nu; de eerste van elke dag wordt bewaard. Ontbreekt vandaag nog (eerste keer), dan
        schatten we de stand van middernacht uit de reeksen van vandaag (import en zon) en het teruggeleverde vermogen."""
        if imp is None or exp is None:
            return
        vandaag = dt.date.today().isoformat()
        if vandaag in self.standen:
            return
        middernacht = dt.datetime.combine(dt.date.today(), dt.time()).timestamp()
        p1 = [r for r in self.reeks.get("p1", []) if r[0] >= middernacht and r[3] is not None]
        se = [r for r in self.reeks.get("se", []) if r[0] >= middernacht and r[3] is not None]
        if p1 and p1[0][0] - middernacht < 1800:                 # reeks begint rond middernacht: terugrekenen
            terug = sum(max(0, -s / n) * VAK / 3600000 for _, s, n, _ in p1)    # teruggeleverd sinds middernacht (kWh)
            self.standen[vandaag] = {"imp": p1[0][3], "exp": max(0, exp - terug),
                                     "zon": se[0][3] if se and zon is not None else zon}
        else:
            self.standen[vandaag] = {"imp": imp, "exp": exp, "zon": zon}
        for d in sorted(self.standen)[:-STANDEN_DAGEN]:
            del self.standen[d]
        tmp = STANDEN.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.standen), encoding="utf-8")
        tmp.replace(STANDEN)

    def meterstand(self, mid, kwh):
        """Eerste stand van vandaag per kWh-meter bewaren (voor "verbruik dit jaar"). Begint de reeks van vandaag
        rond middernacht, dan nemen we die stand (zo telt de eerste dag ook mee)."""
        if kwh is None:
            return
        vandaag = dt.date.today().isoformat()
        dag = self.standen.get(vandaag)
        if dag is None or mid in dag.setdefault("m", {}):
            return
        middernacht = dt.datetime.combine(dt.date.today(), dt.time()).timestamp()
        r = [x for x in self.reeks.get("m:" + mid, []) if x[0] >= middernacht and x[3] is not None]
        dag["m"][mid] = r[0][3] if r and r[0][0] - middernacht < 1800 else kwh
        tmp = STANDEN.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.standen), encoding="utf-8")
        tmp.replace(STANDEN)

    def extrastand(self, sleutel, waarde):
        """Dagstand van gas of water (m³). Dagen die hem nog missen vullen we aan uit de reeks (die gaat ruim een
        week terug): de stand van het eerste vakje rond middernacht. Vandaag zonder zo'n vakje: de stand van nu."""
        if waarde is None or not self.standen:
            return
        r = [x for x in self.reeks.get(sleutel, []) if x[3] is not None]
        vandaag, nieuw = dt.date.today().isoformat(), False
        for d, dag in self.standen.items():
            if sleutel in dag:
                continue
            middernacht = dt.datetime.combine(dt.date.fromisoformat(d), dt.time()).timestamp()
            x = next((x for x in r if middernacht <= x[0] < middernacht + 1800), None)
            if x or d == vandaag:
                dag[sleutel], nieuw = x[3] if x else waarde, True
        if nieuw:
            tmp = STANDEN.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.standen), encoding="utf-8")
            tmp.replace(STANDEN)

    def meter_periode(self, mid, kwh, start, begin=None):
        """Verbruik van een kWh-meter sinds `start` (begin van het contractjaar of de contractmaand).
        `begin`: zelf ingevulde stand {"datum", "kwh"} (geldt als hij op `start` staat); anders de eerste bewaarde dag."""
        if kwh is None:
            return None
        start = start.isoformat()
        if begin and begin.get("datum") == start and begin.get("kwh") is not None:
            return {"kwh": round(max(0.0, kwh - begin["kwh"]), 2), "vanaf": start, "volledig": True}
        dag = next((d for d in sorted(self.standen) if d >= start and mid in (self.standen[d].get("m") or {})), None)
        if not dag:
            return None
        return {"kwh": round(max(0.0, kwh - self.standen[dag]["m"][mid]), 2), "vanaf": dag, "volledig": dag == start}

    def zelfvoorzienend(self, imp, exp, zon, maand=1, dag=1):
        """Per periode: deel van het verbruik in huis dat niet uit het net kwam. Verbruik = import + zon − export
        (de accu laadt en ontlaadt binnen het huis, dat valt over een periode weg)."""
        if imp is None or exp is None or not self.standen:
            return {}
        vandaag = dt.date.today()
        begin = {"dag": vandaag, "week": vandaag - dt.timedelta(days=vandaag.weekday()),
                 "maand": maandbegin(dag), "jaar": jaarbegin(maand, dag)}
        uit = {}
        for periode, b in begin.items():
            dag = next((d for d in sorted(self.standen) if d >= b.isoformat()), None)
            if not dag:
                continue
            s = self.standen[dag]
            d_imp = max(0.0, imp - s["imp"])
            d_zon = max(0.0, (zon or 0) - (s.get("zon") or 0)) if zon is not None and s.get("zon") is not None else 0.0
            d_exp = max(0.0, exp - s["exp"])
            huis = d_imp + d_zon - d_exp
            pct = 100 if huis <= 0.05 else round(max(0.0, min(1.0, 1 - d_imp / huis)) * 100)
            uit[periode] = {"pct": pct, "vanaf": dag, "volledig": dag == b.isoformat(),
                            "kwh_huis": round(huis, 2), "kwh_net": round(d_imp, 2)}
        return uit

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

    def uit(self, van=None, tot=None):
        van = van if van is not None else time.time() - STANDAARD
        tot = tot if tot is not None else time.time() + VAK
        return {k: [[t, round(s / n, 1), kwh] for t, s, n, kwh in r if van - VAK < t < tot] for k, r in self.reeks.items() if r}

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
                hist.stand(p1.get("total_power_import_kwh"), p1.get("total_power_export_kwh"),
                           se.waarden.get("zon_kwh") if se and se.ok else None)
                for m in verzamelaar.meters(cfg):                # na de dagstand: per kWh-meter de stand van vandaag
                    if m["ok"]:
                        hist.meterstand(m["id"], m["kwh"])
            # thuisaccu: + laden, − ontladen (W), met de lading (%) op de plek van de meterstand
            an = verzamelaar.bronnen.get("anker")
            if an and an.ok and an.waarden.get("accu") is not None:
                hist.meet("accu", -an.waarden["accu"], an.waarden.get("accu_soc"))
                hist.accustand(an.waarden.get("geladen_kwh"), an.waarden.get("ontladen_kwh"))
            # gas en water: alleen de meterstand (voor "vandaag" in de cirkels op het dashboard)
            if p1.get("total_gas_m3") is not None:
                hist.meet("gas", 0, p1["total_gas_m3"])
                hist.extrastand("gas", p1["total_gas_m3"])
            water = next((x for x in p1.get("extern") or [] if x.get("type") == "water_meter"), None)
            if water and water.get("value") is not None:
                hist.meet("water", water.get("lpm") or 0, water["value"])   # liter per minuut + stand (m³)
                hist.extrastand("water", water["value"])
            n += 1
            if n % 10 == 0:
                hist.bewaren()
        except Exception as e:                                   # noqa: BLE001 – meten mag nooit de app stoppen
            log.warning("historie: %s", e)
