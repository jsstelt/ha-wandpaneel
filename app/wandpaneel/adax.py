"""Adax WiFi-radiatoren via de Adax-cloud ("Remote API").

Inloggen: in de Adax WiFi-app → Account → Remote API (of "Third party integrations")
maak je een inlog aan. Daar staan het account-ID (een getal) en een wachtwoord dat
alleen voor deze koppeling geldt. Beide vul je in bij de instellingen; het wachtwoord
staat alleen op de server.

Adax staat maximaal één aanvraag per 30 seconden toe. Het paneel wacht daarom zelf
tussen aanvragen en verstuurt een nieuwe temperatuur op de achtergrond.
"""
import asyncio
import logging
import time

import aiohttp

from .bronnen import Bron

API = "https://api-1.adax.no/client-api"
PAUZE = 31                                   # seconden tussen twee aanvragen (Adax: max. 1 per 30 s)
T = aiohttp.ClientTimeout(total=15)
log = logging.getLogger("wandpaneel.adax")


def _graden(v):
    """Adax geeft temperaturen in honderdsten van een graad."""
    try:
        return round(float(v) / 100, 1)
    except (TypeError, ValueError):
        return None


class Adax(Bron):
    naam = "adax"

    def __init__(self, cfg):
        super().__init__()
        self.account = str(cfg.get("account", "")).strip()
        self.password = cfg.get("password", "")
        self.interval = max(60, int(cfg.get("interval") or 60))
        self.token = None
        self.vorige = 0.0                    # monotonic-tijd van de laatste aanvraag
        self.slot = asyncio.Lock()
        self.ids = {}                        # "12345" → id zoals Adax hem geeft
        self.doelen = {}                     # laatst ingestelde temperatuur, ook als de kamer uit staat
        self.wacht = {}                      # kamer-id → opdracht die nog verstuurd moet worden
        self.taak = None

    async def _token(self, sessie):
        if self.token:
            return self.token
        if not self.account or not self.password:
            raise RuntimeError("vul het account-ID en het wachtwoord van de Remote API in")
        async with sessie.post(f"{API}/auth/token", timeout=T,
                               headers={"Accept": "application/json"},
                               data={"grant_type": "password", "username": self.account, "password": self.password}) as r:
            d = await r.json(content_type=None)
        if r.status != 200 or not isinstance(d, dict) or not d.get("access_token"):
            raise RuntimeError("inloggen bij Adax mislukt – controleer account-ID en wachtwoord van de Remote API "
                               f"({r.status})")
        self.token = d["access_token"]
        return self.token

    async def _aanvraag(self, sessie, pad, json=None):
        async with self.slot:
            rust = self.vorige + PAUZE - time.monotonic()
            if rust > 0:
                await asyncio.sleep(rust)
            try:
                h = {"Authorization": "Bearer " + await self._token(sessie)}
                if json is None:
                    ctx = sessie.get(API + pad, headers=h, timeout=T)
                else:
                    ctx = sessie.post(API + pad, headers=h, json=json, timeout=T)
                async with ctx as r:
                    if r.status == 429:
                        raise RuntimeError("Adax: te veel aanvragen – probeert het zo opnieuw")
                    if r.status in (401, 403):
                        self.token = None
                        raise RuntimeError("Adax: niet (meer) ingelogd – probeert het opnieuw")
                    r.raise_for_status()
                    return await r.json(content_type=None)
            finally:
                self.vorige = time.monotonic()

    async def ophalen(self, sessie):
        d = await self._aanvraag(sessie, "/rest/v1/content/?withEnergy=1")
        apparaten = d.get("devices") or []
        kamers = []
        for k in d.get("rooms") or []:
            kid = str(k.get("id"))
            self.ids[kid] = k.get("id")
            eigen = [a for a in apparaten if a.get("roomId") == k.get("id")]
            wh = [a.get("energyWh") for a in eigen if isinstance(a.get("energyWh"), (int, float))]
            aan = bool(k.get("heatingEnabled"))
            self.doelen[kid] = _graden(k.get("targetTemperature"))
            kamer = {"id": kid, "naam": k.get("name") or f"Kamer {kid}",
                     "temp": _graden(k.get("temperature")),
                     "doel": _graden(k.get("targetTemperature")) if aan else None,
                     "aan": aan, "apparaten": len(eigen),
                     "kwh": round(sum(wh) / 1000, 2) if wh else None}
            if kid in self.wacht:                    # nog niet verstuurd: de eigen keuze blijven tonen
                kamer.update(self.wacht[kid]["toon"])
            kamers.append(kamer)
        return {"kamers": kamers, "interval": self.interval}

    def bedienen(self, sessie, kid, temp=None, uit=False, aan=False):
        """Zet de opdracht klaar en verstuurt hem op de achtergrond (Adax: 1 aanvraag per 30 s)."""
        kamer = next((k for k in self.waarden.get("kamers", []) if k["id"] == kid), None)
        if kamer is None or kid not in self.ids:
            raise KeyError(kid)
        if uit:
            opdracht, toon = {"heatingEnabled": False}, {"aan": False, "doel": None}
        else:
            if temp is None:                          # alleen weer aanzetten: laatste of huidige temperatuur
                temp = kamer.get("doel") or self.doelen.get(kid) or kamer.get("temp") or 20
            temp = round(max(5.0, min(30.0, float(temp))) * 2) / 2
            opdracht = {"heatingEnabled": True, "targetTemperature": str(int(temp * 100))}
            toon = {"aan": True, "doel": temp}
            self.doelen[kid] = temp
        self.wacht[kid] = {"opdracht": opdracht, "toon": toon}
        kamer.update(toon)                            # meteen tonen
        if not self.taak or self.taak.done():
            self.taak = asyncio.create_task(self._versturen(sessie))

    async def _versturen(self, sessie):
        await asyncio.sleep(1.5)                      # meerdere tikken op +/− in één keer
        while self.wacht:
            klaar = dict(self.wacht)
            rooms = [{"id": self.ids[kid], **w["opdracht"]} for kid, w in klaar.items()]
            try:
                await self._aanvraag(sessie, "/rest/v1/control/", json={"rooms": rooms})
            except Exception as e:                    # noqa: BLE001
                self.mislukt(f"versturen mislukt: {e}")
                for kid in klaar:
                    self.wacht.pop(kid, None)
                return
            for kid, w in klaar.items():              # alleen weghalen als er intussen niets nieuws kwam
                if self.wacht.get(kid) is w:
                    del self.wacht[kid]
