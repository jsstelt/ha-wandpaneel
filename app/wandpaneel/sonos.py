"""Sonos via de lokale UPnP/SOAP-API (poort 1400). Geen account of cloud nodig."""
import asyncio
import html
import re
import time

import aiohttp

from .bronnen import Bron

AVT = ("/MediaRenderer/AVTransport/Control", "urn:schemas-upnp-org:service:AVTransport:1")
RC = ("/MediaRenderer/RenderingControl/Control", "urn:schemas-upnp-org:service:RenderingControl:1")
TOP = ("/ZoneGroupTopology/Control", "urn:schemas-upnp-org:service:ZoneGroupTopology:1")
CD = ("/MediaServer/ContentDirectory/Control", "urn:schemas-upnp-org:service:ContentDirectory:1")


# ingangen: Sonos geeft dan geen titel, alleen de interne code van de speler (RINCON_…) als naam
INGANGEN = (("x-sonos-htastream:", "TV"), ("x-rincon-stream:", "Line-in"))
RINCON = re.compile(r"^RINCON_[0-9A-Fa-f]{12,}")


def _code(t):
    """Interne Sonos-code of een adres in plaats van een leesbare naam?"""
    return bool(RINCON.match(t or "")) or (t or "").startswith(("x-sonosapi", "x-rincon", "x-sonos-", "http"))


def _tag(xml, naam):
    m = re.search(rf"<(?:\w+:)?{naam}(?:\s[^>]*)?>(.*?)</(?:\w+:)?{naam}>", xml or "", re.S)
    return html.unescape(m.group(1)) if m else ""


async def soap(sessie, host, dienst, actie, args=None, timeout=4):
    pad, urn = dienst
    a = {"InstanceID": "0", **(args or {})}
    if dienst is RC:
        a.setdefault("Channel", "Master")
    if dienst is TOP:
        a.pop("InstanceID")
    velden = "".join(f"<{k}>{html.escape(str(v))}</{k}>" for k, v in a.items())
    body = ('<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
            's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>'
            f'<u:{actie} xmlns:u="{urn}">{velden}</u:{actie}></s:Body></s:Envelope>')
    async with sessie.post(f"http://{host}:1400{pad}", data=body.encode(),
                           headers={"Content-Type": 'text/xml; charset="utf-8"', "SOAPACTION": f'"{urn}#{actie}"'},
                           timeout=aiohttp.ClientTimeout(total=timeout)) as r:
        t = await r.text()
        if r.status != 200:
            code = _tag(t, "errorCode")
            uitleg = UPNPFOUT.get(code, "")
            raise RuntimeError(f"{actie}: {'Sonos-fout ' + code if code else 'HTTP ' + str(r.status)}{' (' + uitleg + ')' if uitleg else ''}")
        return t


UPNPFOUT = {"402": "ongeldige gegevens", "701": "kan nu niet (speler bezig of in een groep)", "711": "niet toegestaan",
            "714": "dit soort bron speelt deze speler niet af", "800": "speler zit in een groep: kies de groepsleider",
            "1023": "bron niet bereikbaar"}


class Sonos(Bron):
    """Config: {"spelers": [{"id", "naam", "host"}]}. Waarden per speler-id."""
    naam = "sonos"
    interval = 3

    def __init__(self, cfg):
        super().__init__()
        self.spelers = [s for s in cfg.get("spelers", []) if s.get("host", "").strip()]
        self.rincon = {}                       # RINCON_xxx → host (voor groepen)
        self.rincon_tijd = 0
        self.fav, self.fav_tijd = [], 0.0       # Sonos-favorieten (radio, Spotify …), elke 10 minuten opnieuw
        self.eigen = {}                         # host → eigen RINCON_… (voor de wachtrij)

    async def favorieten(self, sessie):
        """Mijn Sonos-favorieten (FV:2): naam, plaatje, adres en metadata om ze af te spelen."""
        if time.time() - self.fav_tijd < 600 and self.fav:
            return self.fav
        for s in self.spelers:
            host = s["host"].strip()
            try:
                t = await soap(sessie, host, CD, "Browse", {"ObjectID": "FV:2", "BrowseFlag": "BrowseDirectChildren",
                               "Filter": "dc:title,res,upnp:albumArtURI,r:resMD,r:description", "StartingIndex": "0",
                               "RequestedCount": "200", "SortCriteria": ""}, timeout=6)
            except Exception:                  # noqa: BLE001
                continue
            uit = []
            # _tag ontsleutelt Result al één keer; nóg een keer maakt van de ingesloten resMD losse XML (met een eigen
            # <item>), waardoor de metadata leeg bleef en Sonos de favoriet weigerde (fout 402)
            for it in re.findall(r"<item\b[\s\S]*?</item>", _tag(t, "Result")):
                fid = (re.search(r'\bid="([^"]+)"', it) or [None, ""])[1]
                res = re.search(r"<res[^>]*>(.*?)</res>", it, re.S)
                plaat = _tag(it, "albumArtURI")
                if plaat.startswith("/"):
                    plaat = f"http://{host}:1400{plaat}"
                # oude TuneIn-logo's staan nog op een opgeheven cloudfront-adres: zelfde bestand bij TuneIn zelf
                plaat = re.sub(r"^https?://d1i6vahw24eb07\.cloudfront\.net/(s\d+)q\.gif$", r"http://cdn-radiotime-logos.tunein.com/\1q.png", plaat)
                uri = html.unescape(res.group(1)) if res else ""
                if fid and uri:
                    soort = "lijst" if uri.startswith("x-rincon-cpcontainer:") else \
                            "radio" if uri.startswith(("x-sonosapi-stream:", "x-sonosapi-radio:", "x-rincon-mp3radio:", "aac:", "hls-radio:")) else "nummer"
                    uit.append({"id": fid, "naam": _tag(it, "title"), "plaat": plaat, "uri": uri,
                                "md": _tag(it, "resMD"), "soort": soort,
                                "dienst": "Spotify" if "spotify" in uri.lower() else _tag(it, "description")})
            self.fav, self.fav_tijd = uit, time.time()
            return uit
        return self.fav

    async def _eigen_rincon(self, sessie, host):
        if host not in self.eigen:
            async with sessie.get(f"http://{host}:1400/xml/device_description.xml", timeout=aiohttp.ClientTimeout(total=4)) as r:
                self.eigen[host] = _tag(await r.text(), "UDN").removeprefix("uuid:")
        return self.eigen[host]

    async def favoriet(self, sessie, sid, fid):
        """Speelt een favoriet af op deze speler (bij een groep: op de groepsleider)."""
        host = self.host(sid)
        if not host:
            raise KeyError(sid)
        f = next((x for x in await self.favorieten(sessie) if x["id"] == fid), None)
        if not f:
            raise KeyError(fid)
        pos = await soap(sessie, host, AVT, "GetPositionInfo")
        uri = _tag(pos, "TrackURI")
        leider = self.rincon.get(uri[9:], host) if uri.startswith("x-rincon:") else host
        if f["soort"] == "lijst":                # afspeellijst of album: via de wachtrij
            await soap(sessie, leider, AVT, "RemoveAllTracksFromQueue")
            await soap(sessie, leider, AVT, "AddURIToQueue", {"EnqueuedURI": f["uri"], "EnqueuedURIMetaData": f["md"],
                                                              "DesiredFirstTrackNumberEnqueued": "0", "EnqueueAsNext": "0"}, timeout=10)
            await soap(sessie, leider, AVT, "SetAVTransportURI",
                       {"CurrentURI": f"x-rincon-queue:{await self._eigen_rincon(sessie, leider)}#0", "CurrentURIMetaData": ""})
        else:                                    # radiozender of los nummer: direct
            await soap(sessie, leider, AVT, "SetAVTransportURI", {"CurrentURI": f["uri"], "CurrentURIMetaData": f["md"]}, timeout=8)
        await soap(sessie, leider, AVT, "Play", {"Speed": "1"})

    async def _rincons(self, sessie):
        if time.time() - self.rincon_tijd < 300 or not self.spelers:
            return
        for s in self.spelers:
            try:
                t = await soap(sessie, s["host"], TOP, "GetZoneGroupState")
                st = html.unescape(_tag(t, "ZoneGroupState"))
                for uuid, loc in re.findall(r'UUID="(RINCON_\w+)"\s+Location="http://([\d.]+):1400', st):
                    self.rincon[uuid] = loc
                self.rincon_tijd = time.time()
                return
            except Exception:                  # noqa: BLE001
                continue

    async def _speler(self, sessie, s):
        host = s["host"].strip()
        try:
            vol = await soap(sessie, host, RC, "GetVolume")
            mute = await soap(sessie, host, RC, "GetMute")
            pos = await soap(sessie, host, AVT, "GetPositionInfo")
            uri = _tag(pos, "TrackURI")
            bron = host
            if uri.startswith("x-rincon:"):    # speelt mee in een groep: de groepsleider heeft de info
                bron = self.rincon.get(uri[9:], host)
                pos = await soap(sessie, bron, AVT, "GetPositionInfo")
            tr = await soap(sessie, bron, AVT, "GetTransportInfo")
            media = await soap(sessie, bron, AVT, "GetMediaInfo")
            meta = _tag(pos, "TrackMetaData")
            titel, artiest, album = _tag(meta, "title"), _tag(meta, "creator"), _tag(meta, "album")
            stream = _tag(meta, "streamContent")
            zender = _tag(_tag(media, "CurrentURIMetaData"), "title")
            if stream and " - " in stream:
                artiest, titel = stream.split(" - ", 1)
            elif stream:
                titel = stream
            titel, artiest, album, zender = ("" if _code(x) else x for x in (titel, artiest, album, zender))
            adres = _tag(pos, "TrackURI") or _tag(media, "CurrentURI")   # bij een groep: die van de leider
            ingang = next((n for voor, n in INGANGEN if adres.startswith(voor)), "")
            if ingang and not titel:                # tv of line-in: geen nummer, wel waar het geluid vandaan komt
                titel, artiest, zender = ingang, "", ""
            hoes = _tag(meta, "albumArtURI")
            if hoes.startswith("/"):
                hoes = f"http://{bron}:1400{hoes}"
            stand = _tag(tr, "CurrentTransportState")
            return {"ok": True, "naam": s.get("naam") or host, "stand": stand,
                    "speelt": stand == "PLAYING", "volume": int(_tag(vol, "CurrentVolume") or 0),
                    "stil": _tag(mute, "CurrentMute") == "1", "titel": titel, "artiest": artiest,
                    "album": album, "zender": zender if zender != titel else "", "hoes": hoes,
                    "groep": bron != host, "ingang": ingang}
        except Exception as e:                 # noqa: BLE001
            return {"ok": False, "naam": s.get("naam") or host, "fout": str(e)[:120] or type(e).__name__}

    async def ophalen(self, sessie):
        await self._rincons(sessie)
        uit = await asyncio.gather(*(self._speler(sessie, s) for s in self.spelers))
        if self.spelers and not any(u["ok"] for u in uit):
            raise RuntimeError("geen enkele Sonos bereikbaar")
        return {s["id"]: u for s, u in zip(self.spelers, uit)}

    def host(self, sid):
        return next((s["host"].strip() for s in self.spelers if s["id"] == sid), None)

    async def bedienen(self, sessie, sid, actie, waarde=None):
        host = self.host(sid)
        if not host:
            raise KeyError(sid)
        pos = await soap(sessie, host, AVT, "GetPositionInfo")
        uri = _tag(pos, "TrackURI")
        leider = self.rincon.get(uri[9:], host) if uri.startswith("x-rincon:") else host
        if actie == "play":
            await soap(sessie, leider, AVT, "Play", {"Speed": "1"})
        elif actie == "pause":
            try:
                await soap(sessie, leider, AVT, "Pause")
            except RuntimeError:               # radio kan soms niet pauzeren
                await soap(sessie, leider, AVT, "Stop")
        elif actie == "next":
            await soap(sessie, leider, AVT, "Next")
        elif actie == "previous":
            await soap(sessie, leider, AVT, "Previous")
        elif actie == "volume":
            await soap(sessie, host, RC, "SetVolume", {"DesiredVolume": max(0, min(100, int(waarde)))})
        elif actie == "mute":
            await soap(sessie, host, RC, "SetMute", {"DesiredMute": "1" if waarde else "0"})
        else:
            raise ValueError(actie)


async def zoeken(sessie, net):
    """Zoekt Sonos-spelers in een /24-netwerk (bv. "192.168.2"): poort 1400, device_description.xml."""
    async def een(ip):
        try:
            async with sessie.get(f"http://{ip}:1400/xml/device_description.xml",
                                  timeout=aiohttp.ClientTimeout(total=2)) as r:
                t = await r.text()
            if "Sonos" in t:
                return {"host": ip, "naam": _tag(t, "roomName") or ip, "model": _tag(t, "modelName")}
        except Exception:                      # noqa: BLE001
            return None
    uit = await asyncio.gather(*(een(f"{net}.{i}") for i in range(1, 255)))
    return [u for u in uit if u]
