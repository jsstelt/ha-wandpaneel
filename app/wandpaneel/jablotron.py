"""Jablotron (JA-100, JA-100+, JA-100F) via de cloud van de MyJABLOTRON-app: PG-uitgangen lezen en schakelen.

Jablotron heeft geen officiële API; dit is dezelfde mobiele API die de app gebruikt (zoals de bibliotheek
JablotronPy). Inloggen met het MyJABLOTRON-account; voor schakelen is de gebruikerscode (PIN) van de centrale
nodig. Inlog en code staan alleen op de server. Elke ronde vraagt de cloud de centrale om de actuele stand,
dus niet te vaak ophalen.
"""
import asyncio
import logging
import time

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.jablotron")
API = "https://api.jablonet.net/api/2.2"
KOP = {"x-vendor-id": "JABLOTRON:Jablotron", "x-client-version": "MYJ-PUB-ANDROID-15",
       "Accept": "application/json", "Content-Type": "application/json", "Accept-Language": "en"}
T = aiohttp.ClientTimeout(total=20)
NIET = ("FUTURA2", "AMBIENTA", "VOLTA", "LOGBOOK")        # geen alarmcentrale met PG-uitgangen


class TeVeel(RuntimeError):
    """HTTP 429: Jablotron remt af."""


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
        self.pauze_tot = 0.0                   # na HTTP 429: tot dit moment (monotonic) niets vragen
        self.live = 0                          # aantal keer dat de centrale zelf nog live bevraagd wordt (na schakelen)
        self.rondes = 0

    async def _post(self, sessie, pad, body):
        kop = dict(KOP)
        if self.sessie_id:
            kop["Cookie"] = f"PHPSESSID={self.sessie_id}"
        async with sessie.post(f"{API}/{pad}", json=body, headers=kop, timeout=T) as r:
            if r.status in (401, 408):
                raise Verlopen()
            if r.status == 429:
                self._remmen(r)
            if r.status != 200:
                raise RuntimeError(f"Jablotron gaf HTTP {r.status}")
            return (await r.json(content_type=None)).get("data") or {}

    def _remmen(self, r):
        """HTTP 429: Jablotron wil even geen aanvragen. Wacht wat de server vraagt (minstens 5 minuten)."""
        try:
            wacht = max(300, int(r.headers.get("Retry-After", 0)))
        except ValueError:
            wacht = 300
        self.pauze_tot = time.monotonic() + wacht
        raise TeVeel(f"Jablotron vraagt even te wachten (te veel aanvragen); over {round(wacht / 60)} min opnieuw")

    async def _inloggen(self, sessie):
        if not self.cfg.get("email") or not self.cfg.get("password"):
            raise RuntimeError("vul het MyJABLOTRON-account in")
        self.sessie_id = None
        async with sessie.post(f"{API}/userAuthorize.json", headers=KOP, timeout=T,
                               json={"login": self.cfg["email"], "password": self.cfg["password"]}) as r:
            if r.status in (400, 401):
                raise PermissionError("inloggen bij MyJABLOTRON geweigerd – klopt het e-mailadres en wachtwoord?")
            if r.status == 429:
                self._remmen(r)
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
        if time.monotonic() < self.pauze_tot:          # Jablotron remt af: laatste stand blijven tonen
            if self.waarden:
                return {**self.waarden, "wacht": True}
            raise TeVeel("Jablotron vraagt even te wachten (te veel aanvragen)")
        try:
            return await self._ophalen(sessie)
        except TeVeel:
            if self.waarden:                           # liever de laatste stand dan een foutmelding
                return {**self.waarden, "wacht": True}
            raise

    async def _ophalen(self, sessie):
        if not self.sessie_id:
            async with self.lock:
                await self._inloggen(sessie)
        # de centrale zelf laten verbinden is zwaar (en telt mee voor de limiet): alleen vlak na schakelen en
        # elke 10e ronde; verder de stand die de centrale zelf al aan de cloud doorgeeft
        self.rondes += 1
        live = self.live > 0 or self.rondes % 10 == 1
        self.live = max(0, self.live - 1)
        uit = []
        for dienst in self.diensten:
            try:
                d = await self._api(sessie, f"{dienst['type']}/programmableGatesGet.json",
                                    {"connect-device": live, "list-type": "FULL", "service-id": dienst["id"],
                                     "service-states": True})
            except TeVeel:
                raise
            except RuntimeError as e:                    # bv. een dienst zonder PG-uitgangen
                log.info("jablotron %s: %s", dienst["naam"], e)
                continue
            stand = {s.get("cloud-component-id"): s.get("state") for s in d.get("states") or []}
            for g in d.get("programmableGates") or []:
                cid = g.get("cloud-component-id")
                uit.append({"id": f"{dienst['id']}:{cid}", "naam": g.get("name") or cid, "systeem": dienst["naam"],
                            "aan": stand.get(cid) == "ON", "kan": bool(g.get("can-control"))})
        secties = []
        for dienst in self.diensten:
            try:
                d = await self._api(sessie, f"{dienst['type']}/sectionsGet.json",
                                    {"connect-device": live, "list-type": "FULL", "service-id": dienst["id"],
                                     "service-states": True})
            except TeVeel:
                raise
            except RuntimeError as e:
                log.info("jablotron %s secties: %s", dienst["naam"], e)
                continue
            stand = {s.get("cloud-component-id"): s.get("state") for s in d.get("states") or []}
            for s in d.get("sections") or []:
                cid = s.get("cloud-component-id")
                secties.append({"id": f"{dienst['id']}:{cid}", "naam": s.get("name") or cid, "systeem": dienst["naam"],
                                "stand": stand.get(cid) or "?", "kan": bool(s.get("can-control")),
                                "deels": bool(s.get("partial-arm-enabled"))})
        if not self.diensten:
            raise RuntimeError("geen Jablotron-centrale gevonden op dit account")
        return {"schakelaars": uit, "secties": secties}

    async def alarm(self, sessie, sid, stand, code=None):
        """Sectie inschakelen (ARM / PARTIAL_ARM) of uitschakelen (DISARM). Uitschakelen alleen met een op het
        paneel ingetikte code: wie voor het paneel staat, kan het alarm niet zonder code uitzetten."""
        if stand not in ("ARM", "PARTIAL_ARM", "DISARM"):
            raise ValueError("onbekende stand")
        self.live = 3
        dienst_id, _, cid = sid.partition(":")
        dienst = next((d for d in self.diensten if str(d["id"]) == dienst_id), None)
        sec = next((s for s in self.waarden.get("secties", []) if s["id"] == sid), None)
        if not dienst or not sec:
            raise KeyError(sid)
        if not sec["kan"]:
            raise PermissionError("deze sectie mag je account niet bedienen")
        if stand == "DISARM" and not code:
            raise PermissionError("tik de code in om uit te schakelen")
        pin = str(code or self.cfg.get("pin") or "")
        if not pin:
            raise PermissionError("vul de code van de centrale in (Instellingen → Jablotron)")
        try:
            d = await self._api(sessie, f"{dienst['type']}/controlComponent.json", {
                "service-id": dienst["id"], "authorization": {"authorization-code": pin},
                "control-components": [{"actions": {"action": "CONTROL-SECTION", "value": stand}, "component-id": cid, "force": False}]})
        except RuntimeError as e:
            if any(c in str(e) for c in ("HTTP 502", "HTTP 503", "HTTP 504")):
                log.info("jablotron: %s bij %s van %s – uitkomst onbekend", e, stand, sec["naam"])
                return
            raise
        gelukt = any(s.get("component-id") == cid and s.get("state") == stand for s in d.get("states") or [])
        for f in d.get("control-errors") or []:
            log.warning("jablotron: %s bij %s van %s (%s)", f.get("control-error"), stand, sec["naam"], "toch gelukt" if gelukt else "mislukt")
            if f.get("control-error") == "WRONG-CODE":
                raise PermissionError("de code klopt niet")
            if not gelukt:
                raise RuntimeError(f"alarm bedienen mislukt ({f.get('control-error')})")
        sec["stand"] = stand

    async def schakelen(self, sessie, sid, aan):
        self.live = 3                                   # de volgende rondes de centrale zelf bevragen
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
        try:
            d = await self._api(sessie, f"{dienst['type']}/controlComponent.json", {
                "service-id": dienst["id"], "authorization": {"authorization-code": str(self.cfg["pin"])},
                "control-components": [{"actions": {"action": "CONTROL-PG", "value": waarde}, "component-id": cid, "force": False}]})
        except RuntimeError as e:
            # Jablotron geeft bij schakelen vaak HTTP 502/504 terwijl de opdracht wel aankomt (ook in hun eigen app):
            # dan geen fout tonen; de volgende ronde haalt de echte stand op
            if any(c in str(e) for c in ("HTTP 502", "HTTP 503", "HTTP 504")):
                log.info("jablotron: %s bij schakelen van %s – uitkomst onbekend, waarschijnlijk gelukt", e, pg["naam"])
                pg["aan"] = bool(aan)
                return
            raise
        gelukt = any(s.get("component-id") == cid and s.get("state") == waarde for s in d.get("states") or [])
        for f in d.get("control-errors") or []:
            log.warning("jablotron: %s bij schakelen van %s (%s)", f.get("control-error"), pg["naam"], "toch gelukt" if gelukt else "mislukt")
            if f.get("control-error") == "WRONG-CODE":
                raise PermissionError("de code van de centrale klopt niet")
            if not gelukt:
                raise RuntimeError(f"schakelen mislukt ({f.get('control-error')})")
        pg["aan"] = bool(aan)                    # meteen tonen; de volgende ronde haalt de echte stand op
