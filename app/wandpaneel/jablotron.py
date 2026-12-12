"""Jablotron (JA-100, JA-100+, JA-100F) via de cloud van de MyJABLOTRON-app: PG-uitgangen lezen en schakelen.

Jablotron heeft geen officiële API; dit is dezelfde mobiele API die de app gebruikt (zoals de bibliotheek
JablotronPy). Inloggen met het MyJABLOTRON-account; voor schakelen is de gebruikerscode (PIN) van de centrale
nodig. Inlog en code staan alleen op de server. Elke ronde vraagt de cloud de centrale om de actuele stand,
dus niet te vaak ophalen.
"""
import asyncio
import logging

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.jablotron")
API = "https://api.jablonet.net/api/2.2"
KOP = {"x-vendor-id": "JABLOTRON:Jablotron", "x-client-version": "MYJ-PUB-ANDROID-15",
       "Accept": "application/json", "Content-Type": "application/json", "Accept-Language": "en"}
T = aiohttp.ClientTimeout(total=20)
NIET = ("FUTURA2", "AMBIENTA", "VOLTA", "LOGBOOK")        # geen alarmcentrale met PG-uitgangen


class Verlopen(Exception):
    pass


class Jablotron(Bron):
    """Config: {"email", "password", "pin", "interval"}. Waarden: {"schakelaars": [...]}."""
    naam = "jablotron"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = max(30, int(cfg.get("interval") or 60))
        self.sessie_id = None
        self.diensten = []                     # [{"id", "type", "naam"}]
        self.lock = asyncio.Lock()

    async def _post(self, sessie, pad, body):
        kop = dict(KOP)
        if self.sessie_id:
            kop["Cookie"] = f"PHPSESSID={self.sessie_id}"
        async with sessie.post(f"{API}/{pad}", json=body, headers=kop, timeout=T) as r:
            if r.status in (401, 408):
                raise Verlopen()
            if r.status == 429:
                raise RuntimeError("te veel aanvragen bij Jablotron – even wachten")
            if r.status != 200:
                raise RuntimeError(f"Jablotron gaf HTTP {r.status}")
            return (await r.json(content_type=None)).get("data") or {}

    async def _inloggen(self, sessie):
        if not self.cfg.get("email") or not self.cfg.get("password"):
            raise RuntimeError("vul het MyJABLOTRON-account in")
        self.sessie_id = None
        async with sessie.post(f"{API}/userAuthorize.json", headers=KOP, timeout=T,
                               json={"login": self.cfg["email"], "password": self.cfg["password"]}) as r:
            if r.status in (400, 401):
                raise PermissionError("inloggen bij MyJABLOTRON geweigerd – klopt het e-mailadres en wachtwoord?")
            if r.status != 200:
                raise RuntimeError(f"Jablotron gaf HTTP {r.status}")
            c = r.cookies.get("PHPSESSID")
        if not c or not c.value:
            raise RuntimeError("Jablotron gaf geen sessie terug")
        self.sessie_id = c.value
        d = await self._post(sessie, "serviceListGet.json", {"list-type": "EXTENDED", "visibility": "DEFAULT"})
        self.diensten = [{"id": s["service-id"], "type": s.get("service-type") or "JA100", "naam": s.get("name") or ""}
                         for s in d.get("services") or [] if s.get("service-type") not in NIET]

    async def _api(self, sessie, pad, body):
        """Aanroep met één keer opnieuw inloggen als de sessie verlopen is."""
        async with self.lock:
            if not self.sessie_id:
                await self._inloggen(sessie)
        try:
            return await self._post(sessie, pad, body)
        except Verlopen:
            async with self.lock:
                await self._inloggen(sessie)
            return await self._post(sessie, pad, body)

    async def ophalen(self, sessie):
        if not self.sessie_id:
            async with self.lock:
                await self._inloggen(sessie)
        uit = []
        for dienst in self.diensten:
            try:
                d = await self._api(sessie, f"{dienst['type']}/programmableGatesGet.json",
                                    {"connect-device": True, "list-type": "FULL", "service-id": dienst["id"],
                                     "service-states": True})
            except RuntimeError as e:                    # bv. een dienst zonder PG-uitgangen
                log.info("jablotron %s: %s", dienst["naam"], e)
                continue
            stand = {s.get("cloud-component-id"): s.get("state") for s in d.get("states") or []}
            for g in d.get("programmableGates") or []:
                cid = g.get("cloud-component-id")
                uit.append({"id": f"{dienst['id']}:{cid}", "naam": g.get("name") or cid, "systeem": dienst["naam"],
                            "aan": stand.get(cid) == "ON", "kan": bool(g.get("can-control"))})
        if not self.diensten:
            raise RuntimeError("geen Jablotron-centrale gevonden op dit account")
        return {"schakelaars": uit}

    async def schakelen(self, sessie, sid, aan):
        dienst_id, _, cid = sid.partition(":")
        dienst = next((d for d in self.diensten if str(d["id"]) == dienst_id), None)
        pg = next((s for s in self.waarden.get("schakelaars", []) if s["id"] == sid), None)
        if not dienst or not pg:
            raise KeyError(sid)
        if not pg["kan"]:
            raise PermissionError("deze uitgang mag je account niet bedienen")
        if not self.cfg.get("pin"):
            raise PermissionError("vul de code van de centrale in (Instellingen → Jablotron)")
        waarde = "ON" if aan else "OFF"
        d = await self._api(sessie, f"{dienst['type']}/controlComponent.json", {
            "service-id": dienst["id"], "authorization": {"authorization-code": str(self.cfg["pin"])},
            "control-components": [{"actions": {"action": "CONTROL-PG", "value": waarde}, "component-id": cid, "force": False}]})
        for f in d.get("control-errors") or []:
            if f.get("control-error") == "WRONG-CODE":
                raise PermissionError("de code van de centrale klopt niet")
            raise RuntimeError(f"schakelen mislukt ({f.get('control-error')})")
        pg["aan"] = bool(aan)                    # meteen tonen; de volgende ronde haalt de echte stand op
