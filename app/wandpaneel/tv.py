"""Philips Android TV (JointSpace API v6, https op poort 1926): staat hij aan en wat speelt er.

Koppelen gaat één keer: de tv laat een pincode zien die je in de instellingen intypt. De tv geeft
dan een sleutel (digest-authenticatie) die alleen op de server bewaard wordt.
In stand-by antwoordt de tv meestal nog wel ("Standby"); is hij helemaal uit of onbereikbaar, dan telt hij als uit.
"""
import base64
import hashlib
import hmac
import os
import re
import secrets

import aiohttp

from .bronnen import Bron

T = aiohttp.ClientTimeout(total=4)
# vaste sleutel waarmee de pincode ondertekend wordt (zelfde als in de Philips-app en python-philipsjs)
GEDEELD = base64.b64decode("ZmVay1EQVFOaZhwQ4Kv81ypLAZNczV9sG4KkseXWn1NEk6cXmPKO/MCa9sryslvLCFMnNe4Z4CPXzToowvhHvA==")

# bekende apps → leesbare naam
APPS = {
    "org.droidtv.playtv": "Tv", "org.droidtv.channels": "Tv", "com.netflix.ninja": "Netflix",
    "com.google.android.youtube.tv": "YouTube", "com.google.android.youtube.tvkids": "YouTube Kids",
    "com.disney.disneyplus": "Disney+", "nl.rtl.videoland.v2": "Videoland", "nl.rtl.videoland": "Videoland",
    "com.amazon.amazonvideo.livingroom": "Prime Video", "com.spotify.tv.android": "Spotify",
    "nl.uitzendinggemist": "NPO Start", "nl.npo.player": "NPO Start", "com.hbo.hbonow": "HBO Max",
    "com.wbd.stream": "Max", "com.apple.atve.androidtv.appletv": "Apple TV", "com.plexapp.android": "Plex",
    "com.google.android.apps.tv.launcherx": "Startscherm", "com.google.android.tvlauncher": "Startscherm",
    "org.droidtv.nettvbrowser": "Browser", "com.ziggo.tv": "Ziggo GO", "nl.kpn.tv": "KPN TV", "com.kpn.tvplus": "KPN TV",
    "org.droidtv.zapster": "Tv", "org.droidtv.settings": "Instellingen", "com.google.android.katniss": "Zoeken",
}


def _apparaat(dev_id):
    return {"device_name": "Wandpaneel", "device_os": "Android", "app_name": "Wandpaneel", "type": "native",
            "app_id": "nl.wandpaneel", "id": dev_id}


def _md5(t):
    return hashlib.md5(t.encode()).hexdigest()


async def _verzoek(sessie, methode, url, gebruiker=None, sleutel=None, json=None):
    """https-verzoek naar de tv met digest-authenticatie (de tv heeft een eigen certificaat)."""
    async with sessie.request(methode, url, json=json, ssl=False, timeout=T) as r:
        if r.status != 401 or not gebruiker:
            inhoud = await r.read()
            return r.status, (await r.json(content_type=None)) if inhoud and r.status == 200 else None
        uitdaging = r.headers.get("WWW-Authenticate", "")
    v = dict(re.findall(r'(\w+)="?([^",]+)"?', uitdaging))
    pad = "/" + url.split("/", 3)[3]
    nc, cnonce = "00000001", secrets.token_hex(8)
    ha1, ha2 = _md5(f"{gebruiker}:{v.get('realm', '')}:{sleutel}"), _md5(f"{methode}:{pad}")
    if v.get("qop"):
        antwoord = _md5(f"{ha1}:{v['nonce']}:{nc}:{cnonce}:auth:{ha2}")
        kop = (f'Digest username="{gebruiker}", realm="{v.get("realm", "")}", nonce="{v["nonce"]}", uri="{pad}", '
               f'response="{antwoord}", qop=auth, nc={nc}, cnonce="{cnonce}"')
    else:
        antwoord = _md5(f"{ha1}:{v.get('nonce', '')}:{ha2}")
        kop = f'Digest username="{gebruiker}", realm="{v.get("realm", "")}", nonce="{v.get("nonce", "")}", uri="{pad}", response="{antwoord}"'
    if v.get("opaque"):
        kop += f', opaque="{v["opaque"]}"'
    async with sessie.request(methode, url, json=json, ssl=False, timeout=T, headers={"Authorization": kop}) as r:
        inhoud = await r.read()
        return r.status, (await r.json(content_type=None)) if inhoud else None


async def koppel_start(sessie, host):
    """Vraagt de tv om een pincode te tonen. Geeft wat nodig is om de koppeling af te maken."""
    dev_id = base64.b32encode(os.urandom(10)).decode().lower()[:16]
    status, d = await _verzoek(sessie, "POST", f"https://{host}:1926/6/pair/request",
                               json={"scope": ["read", "write", "control"], "device": _apparaat(dev_id)})
    if status != 200 or not d or d.get("error_id") != "SUCCESS":
        raise RuntimeError((d or {}).get("error_text") or f"de tv antwoordt niet zoals verwacht ({status})")
    return {"host": host, "gebruiker": dev_id, "sleutel": d["auth_key"], "tijd": d["timestamp"]}


async def koppel_pin(sessie, k, pin):
    """Maakt de koppeling af met de pincode die op de tv staat."""
    pin = re.sub(r"\D", "", str(pin))
    handtekening = base64.b64encode(hmac.new(GEDEELD, f"{k['tijd']}{pin}".encode(), hashlib.sha1).hexdigest().encode()).decode()
    status, d = await _verzoek(sessie, "POST", f"https://{k['host']}:1926/6/pair/grant", k["gebruiker"], k["sleutel"],
                               json={"auth": {"auth_AppId": "1", "pin": pin, "auth_timestamp": k["tijd"],
                                              "auth_signature": handtekening}, "device": _apparaat(k["gebruiker"])})
    if status != 200 or (d and d.get("error_id") not in (None, "SUCCESS")):
        raise RuntimeError("pincode niet geaccepteerd – vraag een nieuwe aan en probeer opnieuw")


# toetsen van de afstandsbediening die het paneel mag sturen
TOETSEN = {"Standby", "VolumeUp", "VolumeDown", "Mute", "ChannelStepUp", "ChannelStepDown", "Home", "Back",
           "PlayPause", "Confirm", "CursorUp", "CursorDown", "CursorLeft", "CursorRight", "Source", "Options"}


class TV(Bron):
    naam = "tv"
    interval = 5

    def __init__(self, cfg):
        super().__init__()
        self.host = (cfg.get("host") or "").strip()
        self.gebruiker, self.sleutel = cfg.get("gebruiker", ""), cfg.get("sleutel", "")
        self.naam_tv = cfg.get("naam") or ""
        self.apps, self.apps_tijd = [], 0.0

    async def _post(self, sessie, pad, body):
        status, _ = await _verzoek(sessie, "POST", self._url(pad), self.gebruiker, self.sleutel, json=body)
        if status == 401:
            raise RuntimeError("de tv weigert de sleutel – koppel opnieuw in de instellingen")
        if status not in (200, 204):
            raise RuntimeError(f"de tv antwoordt {status}")

    async def _apps_ophalen(self, sessie):
        """Geïnstalleerde apps (eens per uur, alleen als de tv aan staat)."""
        import time
        if self.apps and time.time() - self.apps_tijd < 3600:
            return
        d = await self._get(sessie, "applications") or {}
        lijst = [{"id": a.get("id") or a.get("label"), "naam": a.get("label"), "intent": a.get("intent")}
                 for a in d.get("applications") or [] if a.get("label") and a.get("intent")]
        if lijst:
            self.apps, self.apps_tijd = sorted(lijst, key=lambda a: a["naam"].lower()), time.time()

    async def bedienen(self, sessie, actie, waarde=None):
        if actie == "aan":
            try:
                await self._post(sessie, "powerstate", {"powerstate": "On"})
            except Exception:                                   # noqa: BLE001 – oudere software: aan/uit-toets
                await self._post(sessie, "input/key", {"key": "Standby"})
        elif actie == "uit":
            await self._post(sessie, "powerstate", {"powerstate": "Standby"})
        elif actie == "toets" and waarde in TOETSEN:
            await self._post(sessie, "input/key", {"key": waarde})
        elif actie == "app":
            app = next((a for a in self.apps if a["id"] == waarde), None)
            if not app:
                raise KeyError(waarde)
            await self._post(sessie, "activities/launch", {"intent": app["intent"]})
        else:
            raise KeyError(actie)

    def _url(self, pad):
        return f"https://{self.host}:1926/6/{pad}"

    async def _get(self, sessie, pad):
        status, d = await _verzoek(sessie, "GET", self._url(pad), self.gebruiker, self.sleutel)
        if status == 401:
            raise RuntimeError("de tv weigert de sleutel – koppel opnieuw in de instellingen")
        return d if status == 200 else None

    async def ophalen(self, sessie):
        if not self.host or not self.sleutel:
            raise RuntimeError("nog niet gekoppeld")
        try:
            p = await self._get(sessie, "powerstate")
        except (aiohttp.ClientError, TimeoutError, OSError):
            return {"aan": False, "stand": "Uit", "naam": self.naam_tv}     # helemaal uit: geen netwerk
        aan = (p or {}).get("powerstate") == "On"
        uit = {"aan": aan, "stand": "Aan" if aan else "Stand-by", "naam": self.naam_tv}
        if aan:
            try:
                act = await self._get(sessie, "activities/current") or {}
                pkg = (act.get("component") or {}).get("packageName") or ""
                uit["app"] = APPS.get(pkg) or (pkg.split(".")[-1].capitalize() if pkg else None)
                if uit["app"] == "Tv":
                    # de tv-app speelt ook de HDMI-ingangen af; "context" zegt wat er echt op het scherm staat
                    # (activities/tv geeft altijd de laatst gekozen zender, ook als er HDMI kijkt)
                    ctx = (await self._get(sessie, "context") or {}).get("level1") or ""
                    if ctx.startswith("WatchExtension"):
                        uit["app"] = "HDMI"
                    else:
                        ch = await self._get(sessie, "activities/tv") or {}
                        uit["zender"] = (ch.get("channel") or {}).get("name")
                vol = await self._get(sessie, "audio/volume") or {}
                if "current" in vol:
                    uit.update(volume=vol.get("current"), volume_max=vol.get("max"), stil=bool(vol.get("muted")))
                await self._apps_ophalen(sessie)
            except Exception:                                   # noqa: BLE001 – aan/uit is het belangrijkste
                pass
        uit["apps"] = [{"id": a["id"], "naam": a["naam"]} for a in self.apps]
        return uit
