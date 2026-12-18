"""DHL (Nederland): pakketten die naar je onderweg zijn, via het consumentenaccount van Mijn DHL (my.dhlecommerce.nl).

DHL heeft hier geen officiële koppeling voor; dit is dezelfde API als de website (zoals de Home Assistant-integratie
ha-dhl-nl). Inloggen met e-mail en wachtwoord; de sessie zit in cookies (X-AUTH-TOKEN, XSRF-TOKEN). Alleen lezen.
Rustig ophalen: elke 45 minuten, elk kwartier als er een pakket bij de bezorger is, 's nachts (0-6 uur) niet.
Na een geweigerde login 6 uur niet opnieuw proberen, zodat het account niet geblokkeerd raakt.

Config (bronnen.dhl): {"aan", "email", "password"}.
Tellers voor Automatisering en meldingen: "onderweg" (pakket is bij de bezorger) en "bezorgd".
"""
import asyncio
import logging
import time
from datetime import datetime

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.dhl")
BASIS = "https://my.dhlecommerce.nl"
ONDERWEG = {"OUT_FOR_DELIVERY", "LOAD_VEHICLE", "PARCEL_INTO_FALLBACK", "PARCEL_WILL_BE_DELIVERED_SOON"}
AFHALEN = {"NOTIFICATION_FOR_PARCELSHOP_COLLECTION_HAS_BEEN_SENT"}
BEZORGD = {"COLLECTED_AT_PARCELSHOP", "DELIVERED"}
T = aiohttp.ClientTimeout(total=20)


def _t(s):
    if not s:
        return None
    try:
        d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return int(d.timestamp())                  # zonder tijdzone: lokale tijd (de server staat op Europe/Amsterdam)
    except ValueError:
        return None


def _stand(p):
    st, cat = str(p.get("status") or "").upper(), str(p.get("category") or "").upper()
    if st in ONDERWEG:
        return "bezorger"
    if st in AFHALEN:
        return "afhalen"
    if st in BEZORGD or cat == "DELIVERED":
        return "bezorgd"
    if cat in ("IN_DELIVERY", "IN_TRANSIT", "UNDERWAY"):
        return "onderweg"
    return "aangemeld" if cat in ("DATA_RECEIVED", "PRENOTIFICATION", "") else "onderweg"


class DHL(Bron):
    naam = "dhl"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 45 * 60
        self.sessie = None
        self.pauze_tot = 0.0
        self.tellers = {"onderweg": 0, "bezorgd": 0}
        self.vorige = None                          # barcode → stand bij de vorige keer
        self.gebeurd = []                           # [(soort, pakket)] sinds de laatste keer, voor de meldingen

    async def _sessie(self):
        if self.sessie is None or self.sessie.closed:
            self.sessie = aiohttp.ClientSession(cookie_jar=aiohttp.CookieJar(), timeout=T)
        return self.sessie

    async def sluiten(self):
        if self.sessie and not self.sessie.closed:
            await self.sessie.close()

    async def _inloggen(self):
        if not self.cfg.get("email") or not self.cfg.get("password"):
            raise RuntimeError("vul je Mijn DHL-account in (Plugin-instellingen → DHL)")
        if time.time() < self.pauze_tot:
            raise RuntimeError(self.fout or "inloggen even gepauzeerd na een geweigerde login")
        s = await self._sessie()
        async with s.post(BASIS + "/api/user/login", json={"email": self.cfg["email"], "password": self.cfg["password"]}) as r:
            if r.status in (401, 403):
                self.pauze_tot = time.time() + 6 * 3600
                raise RuntimeError(f"Mijn DHL weigert het inloggen ({r.status}) – klopt het e-mailadres en wachtwoord? "
                                   f"Volgende poging om {time.strftime('%H:%M', time.localtime(self.pauze_tot))}, of na Bewaar.")
            if r.status != 200:
                raise RuntimeError(f"Mijn DHL antwoordt {r.status} bij inloggen")

    async def _get(self, pad):
        s = await self._sessie()
        for poging in range(2):
            xsrf = next((c.value for c in s.cookie_jar if c.key == "XSRF-TOKEN"), None)
            if xsrf is None and poging == 0:
                await self._inloggen()
                continue
            async with s.get(BASIS + pad, headers={"x-xsrf-token": xsrf or "", "Accept": "application/json"}) as r:
                if r.status in (401, 403) and poging == 0:
                    s.cookie_jar.clear()
                    await self._inloggen()
                    continue
                if r.status != 200:
                    raise RuntimeError(f"Mijn DHL antwoordt {r.status}")
                return await r.json(content_type=None)
        raise RuntimeError("Mijn DHL: niet ingelogd")

    async def ophalen(self, sessie):
        uur = datetime.now().hour
        if 0 <= uur < 6 and self.waarden:                  # 's nachts niet: er wordt toch niet bezorgd
            self.interval = (6 - uur) * 3600 - datetime.now().minute * 60 + 60
            return self.waarden
        d = await self._get("/receiver-parcel-api/parcels")
        pakketten = []
        for p in (d or {}).get("parcels") or []:
            if p.get("isReturn"):
                continue
            ind = p.get("receivingTimeIndication") or {}
            van = _t(ind.get("moment") if ind.get("indicationType") == "MomentIndication" else ind.get("start"))
            tot = None if ind.get("indicationType") == "MomentIndication" else _t(ind.get("end"))
            bestemming = p.get("destination") or {}
            pakketten.append({
                "id": p.get("barcode") or p.get("parcelId"), "stand": _stand(p), "status": p.get("status"),
                "afzender": (p.get("sender") or {}).get("name") or "", "van": van, "tot": tot,
                "afhaalpunt": bestemming.get("name") if bestemming.get("locationType") == "SERVICEPOINT" else None,
            })
        nu = time.time()
        actief = [x for x in pakketten if x["stand"] != "bezorgd"]
        bezorgd = sorted([x for x in pakketten if x["stand"] == "bezorgd" and x["van"] and nu - x["van"] < 2 * 86400],
                         key=lambda x: -x["van"])
        actief.sort(key=lambda x: (x["stand"] != "bezorger", x["van"] or 9e9))
        # wat is er veranderd sinds de vorige keer (de eerste keer alleen onthouden)
        nieuw = {x["id"]: x["stand"] for x in pakketten if x["id"]}
        if self.vorige is not None:
            for x in pakketten:
                oud = self.vorige.get(x["id"])
                if x["stand"] == "bezorger" and oud != "bezorger":
                    self.tellers["onderweg"] += 1
                    self.gebeurd.append(("onderweg", x))
                if x["stand"] == "bezorgd" and oud not in (None, "bezorgd"):
                    self.tellers["bezorgd"] += 1
                    self.gebeurd.append(("bezorgd", x))
        self.vorige = nieuw
        heet = any(x["stand"] == "bezorger" for x in actief)
        self.interval = 15 * 60 if heet else 45 * 60
        return {"pakketten": actief, "bezorgd": bezorgd[:5], "tellers": dict(self.tellers)}
