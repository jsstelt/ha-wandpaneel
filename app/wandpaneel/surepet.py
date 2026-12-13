"""Sure Petcare (SureFlap-kattenluik met hub) via de cloud van de Sure Petcare-app.

Sure Petcare heeft geen officiële koppeling; dit is dezelfde API die de app gebruikt (zoals surepy en de
Home Assistant-integratie). Per huisdier: binnen of buiten en sinds wanneer; per luik de accu en of hij online is.
Config (bronnen.surepet): {"aan", "email", "password", "token", "interval"}.
"""
import logging
import uuid
from datetime import datetime

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.surepet")
BASIS = "https://app-api.production.surehub.io/api"
SOORT_LUIK = {3: "Kattenluik", 6: "Kattenluik", 4: "Voerbak", 8: "Drinkbak", 1: "Hub", 7: "Feeder"}


class SurePet(Bron):
    naam = "surepet"

    def __init__(self, cfg, bewaar=None):
        super().__init__()
        self.cfg = cfg
        self.bewaar = bewaar
        self.interval = max(20, int(cfg.get("interval") or 30))
        self.apparaat = cfg.get("apparaat") or str(uuid.uuid4())

    def _kop(self):
        k = {"Content-Type": "application/json", "Accept": "application/json", "X-Device-Id": self.apparaat,
             "X-App-Version": "wandpaneel"}
        if self.cfg.get("token"):
            k["Authorization"] = "Bearer " + str(self.cfg["token"])
        return k

    async def _inloggen(self, sessie):
        if not self.cfg.get("email") or not self.cfg.get("password"):
            raise RuntimeError("vul je Sure Petcare-account in (Instellingen → Sure Petcare)")
        self.cfg["token"] = ""
        async with sessie.post(BASIS + "/auth/login", headers=self._kop(), timeout=aiohttp.ClientTimeout(total=20),
                               json={"email_address": self.cfg["email"], "password": self.cfg["password"],
                                     "device_id": self.apparaat}) as r:
            d = await r.json(content_type=None)
            if r.status >= 400:
                raise RuntimeError(f"inloggen mislukt ({r.status}): {((d or {}).get('error') or {}).get('login') or d}"[:200])
        token = ((d or {}).get("data") or {}).get("token")
        if not token:
            raise RuntimeError("Sure Petcare gaf geen token terug")
        self.cfg["token"], self.cfg["apparaat"] = token, self.apparaat
        if self.bewaar:
            try:
                self.bewaar()
            except Exception:                              # noqa: BLE001
                pass

    async def _start(self, sessie):
        for poging in range(2):
            if not self.cfg.get("token"):
                await self._inloggen(sessie)
            async with sessie.get(BASIS + "/me/start", headers=self._kop(), timeout=aiohttp.ClientTimeout(total=20)) as r:
                if r.status == 401 and poging == 0:
                    self.cfg["token"] = ""                 # verlopen: opnieuw inloggen
                    continue
                r.raise_for_status()
                return ((await r.json(content_type=None)) or {}).get("data") or {}
        raise RuntimeError("Sure Petcare weigert het inloggen")

    async def ophalen(self, sessie):
        d = await self._start(sessie)
        luiknaam = {x.get("id"): x.get("name") for x in d.get("devices") or []}
        dieren = []
        for p in d.get("pets") or []:
            pos = p.get("position") or ((p.get("status") or {}).get("activity")) or {}
            waar = pos.get("where")
            dieren.append({"id": p.get("id"), "naam": p.get("name") or "Huisdier",
                           "binnen": True if waar == 1 else False if waar == 2 else None,
                           "sinds": _tijd(pos.get("since")), "luik": luiknaam.get(pos.get("device_id")),
                           "foto": ((p.get("photo") or {}).get("location"))})
        luiken = []
        for x in d.get("devices") or []:
            if x.get("product_id") == 1:                    # de hub zelf niet tonen
                continue
            st = x.get("status") or {}
            accu = st.get("battery")
            luiken.append({"id": x.get("id"), "naam": x.get("name") or SOORT_LUIK.get(x.get("product_id"), "Apparaat"),
                           "soort": SOORT_LUIK.get(x.get("product_id"), "Apparaat"),
                           "online": bool(st.get("online", True)),
                           # accuspanning (4 AA): ongeveer 5,0 V leeg tot 6,0 V vol
                           "accu": None if accu is None else max(0, min(100, round((float(accu) - 5.0) / 1.0 * 100))),
                           "slot": (st.get("locking") or {}).get("mode")})
        return {"dieren": dieren, "luiken": luiken}


def _tijd(t):
    """ISO-tijd van Sure Petcare → unix-seconden (of None)."""
    if not t:
        return None
    try:
        return int(datetime.fromisoformat(str(t).replace("Z", "+00:00")).timestamp())
    except ValueError:
        return None
