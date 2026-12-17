"""Hikvision-camera's en -recorders (NVR/DVR) via de eigen Hikvision-API (ISAPI), lokaal.

Werkt ook als ONVIF op de camera uit staat. Inloggen met HTTP Digest; de inlog staat alleen op de server en
de browser krijgt alleen /api/camera/hk-…/beeld. Bij een recorder worden alle kanalen opgehaald, tenzij er
een kanaal is ingevuld.
"""
import asyncio
import html
import re
import time

import aiohttp

from .bronnen import Bron
from .camera import _digest_kop

T = aiohttp.ClientTimeout(total=8)


async def isapi(sessie, url, gebruiker, wachtwoord, beeld=False):
    """GET met HTTP Digest (of Basic, als de camera daarom vraagt). Geeft bytes (beeld) of tekst."""
    async with sessie.get(url, timeout=T) as r:
        if r.status == 200:
            return await (r.read() if beeld else r.text(errors="ignore"))
        kop = r.headers.get("WWW-Authenticate", "")
        if r.status != 401:
            raise RuntimeError(f"camera gaf HTTP {r.status}")
    pad = "/" + url.split("://", 1)[-1].split("/", 1)[1]
    if kop.lower().startswith("digest"):
        auth = _digest_kop(kop, gebruiker, wachtwoord, "GET", pad)
    else:
        import base64
        auth = "Basic " + base64.b64encode(f"{gebruiker}:{wachtwoord}".encode()).decode()
    async with sessie.get(url, headers={"Authorization": auth}, timeout=T) as r:
        if r.status == 401:
            raise PermissionError("inloggen geweigerd – klopt de gebruikersnaam en het wachtwoord?")
        if r.status == 403:
            raise PermissionError("deze gebruiker mag dit niet (geef hem kijkrechten op de camera)")
        if r.status >= 400:
            raise RuntimeError(f"camera gaf HTTP {r.status}")
        return await (r.read() if beeld else r.text(errors="ignore"))


def _tag(xml, naam):
    m = re.search(rf"<{naam}>(.*?)</{naam}>", xml or "", re.S)
    return html.unescape(m.group(1).strip()) if m else ""


class Hikvision(Bron):
    """Config: {"gebruiker", "password", "lijst": [{"id", "host", "naam", "kanaal", "aan"}]}."""
    naam = "hikvision"
    interval = 600

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.cams = {}            # cid → {"host", "kanaal", "naam"}
        self.pad = {}             # cid → werkend beeldpad (substream of hoofdstream)
        self.cache = {}           # cid → (tijd, jpeg)
        self.locks = {}

    def _apparaten(self):
        return [a for a in self.cfg.get("lijst", []) if a.get("aan", True) and (a.get("host") or "").strip()]

    def _inlog(self):
        return self.cfg.get("gebruiker", ""), self.cfg.get("password", "")

    async def _apparaat(self, sessie, a):
        """Camera's van één apparaat: één kanaal, of alle kanalen van een recorder."""
        host, u = a["host"].strip(), self._inlog()
        info = await isapi(sessie, f"http://{host}/ISAPI/System/deviceInfo", *u)
        soort, naam = _tag(info, "deviceType"), a.get("naam") or _tag(info, "deviceName") or host
        kanaal = str(a.get("kanaal") or "").strip()
        if kanaal:
            return [(f"hk-{a['id']}", host, int(kanaal), naam)]
        if "VR" in soort.upper():                         # NVR, DVR, HVR: recorder met kanalen
            t = await isapi(sessie, f"http://{host}/ISAPI/ContentMgmt/InputProxy/channels", *u)
            uit = []
            for blok in re.findall(r"<InputProxyChannel[^>]*>(.*?)</InputProxyChannel>", t, re.S):
                ch = _tag(blok, "id")
                if ch.isdigit():
                    uit.append((f"hk-{a['id']}-{ch}", host, int(ch), _tag(blok, "name") or f"{naam} {ch}"))
            if not uit:
                raise RuntimeError("recorder geeft geen kanalen")
            return uit
        return [(f"hk-{a['id']}", host, 1, naam)]

    async def ophalen(self, sessie):
        if not self.cfg.get("gebruiker"):
            raise RuntimeError("vul de inlog van de Hikvision-camera's in")
        cams, status = {}, {}

        async def een(a):
            try:
                for cid, host, ch, naam in await self._apparaat(sessie, a):
                    cams[cid] = {"host": host, "kanaal": ch, "naam": naam}
                    status[cid] = {"naam": naam, "ok": True}
            except Exception as e:                       # noqa: BLE001
                cid = f"hk-{a['id']}"
                cams.setdefault(cid, {"host": a["host"].strip(), "kanaal": int(a.get("kanaal") or 1),
                                      "naam": a.get("naam") or a["host"]})
                status[cid] = {"naam": a.get("naam") or a["host"], "ok": False, "fout": str(e)[:120]}
        await asyncio.gather(*(een(a) for a in self._apparaten()))
        self.cams = cams
        if status and not any(v["ok"] for v in status.values()):
            raise RuntimeError(next(iter(status.values()))["fout"])
        return {"cams": status, "lijst": [{"id": cid, "naam": c["naam"]} for cid, c in cams.items()]}

    async def rtsp(self, sessie, cid):
        """RTSP-adres van de hoofdstream (met inlog), voor live beeld in Apple Woning. Alleen op de server."""
        from urllib.parse import quote
        c = self.cams.get(cid)
        if not c:
            raise KeyError(cid)
        u, w = self._inlog()
        return f"rtsp://{quote(u, safe='')}:{quote(w, safe='')}@{c['host']}:554/Streaming/Channels/{c['kanaal']}01"

    async def beeld(self, sessie, cid, max_leeftijd=1.5):
        c = self.cams.get(cid)
        if not c:
            raise KeyError(cid)
        lock = self.locks.setdefault(cid, asyncio.Lock())
        async with lock:                                 # meerdere schermen tegelijk = één aanvraag bij de camera
            t, jpg = self.cache.get(cid, (0, None))
            if jpg and time.time() - t < max_leeftijd:
                return jpg
            basis = f"http://{c['host']}/ISAPI/Streaming/channels/{c['kanaal']}"
            paden = [self.pad[cid]] if cid in self.pad else ["02", "01"]   # substream is lichter; niet elke camera kan dat
            fout = None
            for p in paden:
                try:
                    jpg = await isapi(sessie, f"{basis}{p}/picture", *self._inlog(), beeld=True)
                    if jpg[:2] == b"\xff\xd8":
                        self.pad[cid] = p
                        self.cache[cid] = (time.time(), jpg)
                        return jpg
                    fout = RuntimeError("camera gaf geen JPEG")
                except PermissionError:
                    raise
                except Exception as e:                   # noqa: BLE001
                    fout = e
            self.pad.pop(cid, None)
            raise fout or RuntimeError("geen beeld")
