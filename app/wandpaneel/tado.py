"""tado° via de cloud (er is geen lokale API).

Inloggen gaat met de "device code"-methode van tado: de instellingenpagina toont een link,
je logt daar zelf in bij tado, en het paneel krijgt een vernieuwbare sleutel (refresh token)
die alleen op de server staat. Die sleutel verandert bij elke vernieuwing en wordt dan opnieuw bewaard.

Let op: zonder Auto-Assist-abonnement staat tado ongeveer 100 aanvragen per dag toe.
Standaard haalt het paneel daarom eens per 15 minuten de stand op (± 96 per dag).
"""
import time

import aiohttp

from .bronnen import Bron

LOGIN = "https://login.tado.com/oauth2"
API = "https://my.tado.com/api/v2"
HOPS = "https://hops.tado.com"                     # tado X (generation LINE_X)
CLIENT = "1bb50063-6b0c-4d11-bd99-387f4a91cc46"     # openbare client-id van tado voor apps
T = aiohttp.ClientTimeout(total=10)


async def koppel_start(sessie):
    async with sessie.post(f"{LOGIN}/device_authorize", data={"client_id": CLIENT, "scope": "offline_access"}, timeout=T) as r:
        d = await r.json(content_type=None)
    if "device_code" not in d:
        raise RuntimeError(d.get("error_description") or d.get("error") or "tado gaf geen code")
    return d


async def koppel_controle(sessie, device_code):
    """None = nog wachten; anders de refresh token."""
    async with sessie.post(f"{LOGIN}/token", data={"client_id": CLIENT, "device_code": device_code,
                           "grant_type": "urn:ietf:params:oauth:grant-type:device_code"}, timeout=T) as r:
        d = await r.json(content_type=None)
    if d.get("refresh_token"):
        return d["refresh_token"]
    if d.get("error") in ("authorization_pending", "slow_down"):
        return None
    raise RuntimeError(d.get("error_description") or d.get("error") or "inloggen mislukt")


class Tado(Bron):
    naam = "tado"

    def __init__(self, cfg, bewaren=None):
        super().__init__()
        self.cfg = cfg
        self.bewaren = bewaren or (lambda: None)
        self.interval = max(60, int(cfg.get("interval") or 900))
        self.token, self.token_tot = None, 0
        self.home, self.zones, self.zones_tijd = None, {}, 0
        self.x = False                                        # tado X gebruikt een andere API

    async def _token(self, sessie):
        if self.token and time.time() < self.token_tot - 30:
            return self.token
        if not self.cfg.get("sleutel"):
            raise RuntimeError("nog niet gekoppeld")
        async with sessie.post(f"{LOGIN}/token", data={"client_id": CLIENT, "grant_type": "refresh_token",
                               "refresh_token": self.cfg["sleutel"]}, timeout=T) as r:
            d = await r.json(content_type=None)
        if not d.get("access_token"):
            raise RuntimeError("tado-sleutel verlopen – koppel opnieuw in de instellingen "
                               f"({d.get('error_description') or d.get('error') or r.status})")
        self.token, self.token_tot = d["access_token"], time.time() + int(d.get("expires_in", 600))
        if d.get("refresh_token") and d["refresh_token"] != self.cfg.get("sleutel"):
            self.cfg["sleutel"] = d["refresh_token"]          # tado geeft elke keer een nieuwe
            self.bewaren()
        return self.token

    async def _get(self, sessie, pad, basis=API):
        h = {"Authorization": "Bearer " + await self._token(sessie)}
        async with sessie.get(basis + pad, headers=h, timeout=T) as r:
            if r.status == 429:
                raise RuntimeError("tado: daglimiet bereikt (te veel aanvragen) – probeert het later opnieuw")
            r.raise_for_status()
            return await r.json(content_type=None)

    async def ophalen(self, sessie):
        if self.home is None:
            me = await self._get(sessie, "/me")
            homes = me.get("homes") or []
            if not homes:
                raise RuntimeError("geen tado-huis op dit account")
            self.home = homes[0]["id"]
            self.x = (await self._get(sessie, f"/homes/{self.home}")).get("generation") == "LINE_X"
        if self.x:
            return await self._ophalen_x(sessie)
        if time.time() - self.zones_tijd > 6 * 3600:          # namen van de zones: af en toe
            zs = await self._get(sessie, f"/homes/{self.home}/zones")
            self.zones = {str(z["id"]): {"naam": z.get("name"), "type": z.get("type")} for z in zs}
            self.zones_tijd = time.time()
        st = (await self._get(sessie, f"/homes/{self.home}/zoneStates")).get("zoneStates", {})
        uit = []
        for zid, z in self.zones.items():
            s = st.get(zid) or {}
            sens, inst = s.get("sensorDataPoints") or {}, s.get("setting") or {}
            act = s.get("activityDataPoints") or {}
            uit.append({
                "id": zid, "naam": z["naam"], "type": z["type"],
                "temp": ((sens.get("insideTemperature") or {}).get("celsius")),
                "vocht": ((sens.get("humidity") or {}).get("percentage")),
                "aan": inst.get("power") == "ON",
                "doel": ((inst.get("temperature") or {}).get("celsius")) if inst.get("power") == "ON" else None,
                "verwarmt": ((act.get("heatingPower") or {}).get("percentage")),
                "handmatig": bool(s.get("overlayType")),
                "open_raam": bool(s.get("openWindow") or s.get("openWindowDetected")),
                "online": (s.get("link") or {}).get("state", "ONLINE") == "ONLINE",
            })
        return {"zones": uit, "interval": self.interval}

    async def _ophalen_x(self, sessie):
        """tado X: één aanvraag geeft alle kamers met hun stand."""
        uit = []
        for k in await self._get(sessie, f"/homes/{self.home}/rooms", HOPS):
            sens, inst = k.get("sensorDataPoints") or {}, k.get("setting") or {}
            aan = inst.get("power") == "ON"
            uit.append({
                "id": str(k["id"]), "naam": k.get("name"), "type": "HEATING",
                "temp": (sens.get("insideTemperature") or {}).get("value"),
                "vocht": (sens.get("humidity") or {}).get("percentage"),
                "aan": aan, "doel": (inst.get("temperature") or {}).get("value") if aan else None,
                "verwarmt": (k.get("heatingPower") or {}).get("percentage"),
                "handmatig": bool(k.get("manualControlTermination")) or bool(k.get("boostMode")),
                "open_raam": bool(k.get("openWindow")),
                "online": (k.get("connection") or {}).get("state", "CONNECTED") == "CONNECTED",
            })
        self.zones = {z["id"]: {"naam": z["naam"], "type": "HEATING"} for z in uit}
        return {"zones": uit, "interval": self.interval}

    async def _bedienen_x(self, sessie, zid, temp, schema, uit):
        h = {"Authorization": "Bearer " + await self._token(sessie)}
        basis = f"{HOPS}/homes/{self.home}/rooms/{zid}"
        if schema:
            async with sessie.post(basis + "/resumeSchedule", headers=h, json={}, timeout=T) as r:   # tado X eist JSON
                r.raise_for_status()
            return
        setting = {"power": "OFF"} if uit else {"power": "ON", "temperature": {"value": round(max(5, min(25, float(temp))) * 2) / 2}}
        body = {"setting": setting, "termination": {"type": "NEXT_TIME_BLOCK"}}
        async with sessie.post(basis + "/manualControl", headers=h, json=body, timeout=T) as r:
            r.raise_for_status()

    async def bedienen(self, sessie, zid, temp=None, schema=False, uit=False):
        if self.home is None or zid not in self.zones:
            raise KeyError(zid)
        if self.x:
            await self._bedienen_x(sessie, zid, temp, schema, uit)
            self._lokaal(zid, temp, schema, uit)
            return
        h = {"Authorization": "Bearer " + await self._token(sessie)}
        url = f"{API}/homes/{self.home}/zones/{zid}/overlay"
        if schema:
            async with sessie.delete(url, headers=h, timeout=T) as r:
                r.raise_for_status()
        else:
            setting = {"type": self.zones[zid]["type"] or "HEATING", "power": "OFF" if uit else "ON"}
            if not uit:
                setting["temperature"] = {"celsius": round(max(5, min(25, float(temp))) * 2) / 2}
            body = {"setting": setting, "termination": {"typeSkillBasedApp": "NEXT_TIME_BLOCK"}}
            async with sessie.put(url, headers=h, json=body, timeout=T) as r:
                r.raise_for_status()
        self._lokaal(zid, temp, schema, uit)

    def _lokaal(self, zid, temp, schema, uit):
        for z in self.waarden.get("zones", []):               # meteen tonen, niet wachten op de volgende ronde
            if z["id"] == zid:
                z["handmatig"] = not schema
                if uit:
                    z["aan"], z["doel"] = False, None
                elif not schema:
                    z["aan"], z["doel"] = True, round(float(temp) * 2) / 2
