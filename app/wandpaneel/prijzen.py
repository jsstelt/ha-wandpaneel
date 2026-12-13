"""Energieprijzen: dynamische stroomprijs per kwartier en gasprijs per dag (EnergyZero, openbaar, geen account).

EnergyZero levert per kwartier de beursprijs (EPEX) en de prijs inclusief energiebelasting ("all_in"), met en
zonder btw. Wat je echt betaalt = (all_in + opslag van je leverancier) × (1 + btw). Bij een vast contract tonen we je
vaste tarief en ter vergelijking de beursprijs. De opslag (inkoopvergoeding) staat op je contract; die verschilt per
leverancier en verandert af en toe, dus die is instelbaar.
Config (bronnen.prijzen): {"aan", "leverancier", "opslag_stroom", "opslag_gas", "vast_stroom", "vast_gas", "btw"}.
"""
import datetime as dt

import aiohttp

from .bronnen import Bron

URL = "https://public.api.energyzero.nl/public/v1/prices"
T = aiohttp.ClientTimeout(total=15)

# id → (naam, soort). Dynamisch: prijs per kwartier; vast: één tarief.
LEVERANCIERS = {
    "anwb": ("ANWB Energie", "dynamisch"), "budget": ("Budget Energie", "dynamisch"),
    "coolblue": ("Coolblue Energie", "dynamisch"), "eneco": ("Eneco", "dynamisch"),
    "energiedirect": ("Energiedirect", "dynamisch"), "energyzero": ("EnergyZero", "dynamisch"),
    "essent": ("Essent", "dynamisch"), "frank": ("Frank Energie", "dynamisch"),
    "greenchoice": ("Greenchoice", "dynamisch"), "innova": ("Innova Energie", "dynamisch"),
    "nextenergy": ("NextEnergy", "dynamisch"), "pure": ("Pure Energie", "dynamisch"),
    "tibber": ("Tibber", "dynamisch"), "vandebron": ("Vandebron", "dynamisch"),
    "vattenfall": ("Vattenfall", "dynamisch"), "zonneplan": ("Zonneplan", "dynamisch"),
    "anders": ("Andere leverancier (dynamisch)", "dynamisch"),
    "vast": ("Vast of variabel contract", "vast"),
}


def _getal(v, standaard=0.0):
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return standaard


class Prijzen(Bron):
    naam = "prijzen"
    interval = 900                     # elk kwartier; nieuwe prijzen voor morgen komen rond 13–15 uur

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg

    async def _dag(self, sessie, soort, datum, interval):
        params = {"energyType": f"ENERGY_TYPE_{soort}", "date": datum.strftime("%d-%m-%Y"), "interval": interval}
        async with sessie.get(URL, params=params, timeout=T,
                              headers={"Accept": "application/json", "User-Agent": "wandpaneel"}) as r:
            if r.status == 404:                        # (nog) geen prijzen voor die dag
                return []
            if r.status != 200:
                raise RuntimeError(f"EnergyZero gaf HTTP {r.status}")
            d = await r.json(content_type=None)
        uit = []
        for blok in d.get("all_in") or []:
            begin = dt.datetime.strptime(blok["start"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
            uit.append((int(begin.timestamp()), _getal(blok["price"]["value"])))
        beurs = {}
        for blok in d.get("base") or []:
            begin = dt.datetime.strptime(blok["start"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
            beurs[int(begin.timestamp())] = _getal(blok["price"]["value"])
        return [(t, p, beurs.get(t)) for t, p in uit]

    async def ophalen(self, sessie):
        c = self.cfg
        vandaag = dt.date.today()
        stroom, gas = {}, {}
        for datum in (vandaag, vandaag + dt.timedelta(days=1)):
            for t, p, b in await self._dag(sessie, "ELECTRICITY", datum, "INTERVAL_QUARTER"):
                stroom[t] = (p, b)
            for t, p, b in await self._dag(sessie, "GAS", datum, "INTERVAL_DAY"):
                gas[t] = (p, b)
        if not stroom:
            raise RuntimeError("geen stroomprijzen ontvangen")
        lev = c.get("leverancier") or "anders"
        naam, soort = LEVERANCIERS.get(lev, LEVERANCIERS["anders"])
        btw = 1 + _getal(c.get("btw"), 21) / 100
        o_s, o_g = _getal(c.get("opslag_stroom"), 0.02), _getal(c.get("opslag_gas"), 0.06)
        vast_s, vast_g = _getal(c.get("vast_stroom"), 0) or None, _getal(c.get("vast_gas"), 0) or None
        nu = dt.datetime.now().timestamp()
        # van middernacht vandaag (lokale tijd) tot en met morgen
        begin = dt.datetime.combine(vandaag, dt.time()).timestamp()

        def prijs_s(p):
            return round(vast_s, 4) if soort == "vast" and vast_s else round((p + o_s) * btw, 4)

        def prijs_g(p):
            return round(vast_g, 4) if soort == "vast" and vast_g else round((p + o_g) * btw, 4)
        vast = soort == "vast" and vast_s
        # staafjes: wat je per kwartier betaalt; bij een vast contract ter vergelijking de beursprijs (incl. btw)
        reeks = [[t, round((b or 0) * btw, 4) if vast else prijs_s(p)]
                 for t, (p, b) in sorted(stroom.items()) if t >= begin]
        huidig = next((r for r in reversed(reeks) if r[0] <= nu), None)
        gas_nu = next(((t, v) for t, v in sorted(gas.items(), reverse=True) if t <= nu), None)
        gas_morgen = next(((t, v) for t, v in sorted(gas.items()) if t > nu), None)
        return {"leverancier": naam, "soort": soort, "stroom": reeks,
                "nu": round(vast_s, 4) if vast else huidig[1] if huidig else None,
                "gas": prijs_g(gas_nu[1][0]) if gas_nu else None,
                "gas_morgen": prijs_g(gas_morgen[1][0]) if gas_morgen else None,
                "opslag": {"stroom": o_s, "gas": o_g}, "btw": round((btw - 1) * 100)}
