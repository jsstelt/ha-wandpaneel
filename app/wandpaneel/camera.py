"""IP-camera's via ONVIF (o.a. Safire Smart, Hikvision, Dahua, Reolink).

Het paneel logt in met WS-Security (wachtwoord-digest), vraagt per camera het adres van een momentopname op
(GetSnapshotUri) en haalt die beelden zelf op. De browser krijgt alleen /api/camera/<id>/beeld: de inlog
staat alleen op de server. Zoeken gaat met WS-Discovery (multicast op het eigen netwerk).
"""
import asyncio
import base64
import hashlib
import os
import re
import socket
import time
import uuid
from datetime import datetime, timezone

import aiohttp

from .bronnen import Bron

T = aiohttp.ClientTimeout(total=8)
NS_DEV = "http://www.onvif.org/ver10/device/wsdl"
NS_MEDIA = "http://www.onvif.org/ver10/media/wsdl"


def _beveiliging(gebruiker, wachtwoord):
    nonce = os.urandom(16)
    tijd = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    digest = base64.b64encode(hashlib.sha1(nonce + tijd.encode() + wachtwoord.encode()).digest()).decode()
    return ('<s:Header><Security s:mustUnderstand="1" xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">'
            f'<UsernameToken><Username>{_xml(gebruiker)}</Username>'
            '<Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">'
            f'{digest}</Password><Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">'
            f'{base64.b64encode(nonce).decode()}</Nonce>'
            f'<Created xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">{tijd}</Created>'
            '</UsernameToken></Security></s:Header>')


def _xml(t):
    return str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


async def soap(sessie, url, body, gebruiker, wachtwoord):
    x = ('<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">'
         f'{_beveiliging(gebruiker, wachtwoord)}<s:Body>{body}</s:Body></s:Envelope>')
    async with sessie.post(url, data=x.encode(), headers={"Content-Type": "application/soap+xml; charset=utf-8"},
                           timeout=T) as r:
        t = await r.text(errors="ignore")
        if r.status == 401 or "NotAuthorized" in t:
            raise PermissionError("inloggen geweigerd – klopt de gebruikersnaam en het wachtwoord?")
        if r.status >= 400:
            raise RuntimeError(f"camera gaf HTTP {r.status}")
        return t


def _digest_kop(kop, gebruiker, wachtwoord, methode, pad):
    """HTTP Digest (RFC 2617) voor de momentopname, die veel camera's eisen."""
    v = dict(re.findall(r'(\w+)="?([^",]+)"?', kop))
    ha1 = hashlib.md5(f"{gebruiker}:{v.get('realm', '')}:{wachtwoord}".encode()).hexdigest()
    ha2 = hashlib.md5(f"{methode}:{pad}".encode()).hexdigest()
    cnonce, nc = uuid.uuid4().hex[:16], "00000001"
    if "auth" in v.get("qop", ""):
        resp = hashlib.md5(f"{ha1}:{v['nonce']}:{nc}:{cnonce}:auth:{ha2}".encode()).hexdigest()
        extra = f', qop=auth, nc={nc}, cnonce="{cnonce}"'
    else:
        resp = hashlib.md5(f"{ha1}:{v['nonce']}:{ha2}".encode()).hexdigest()
        extra = ""
    return (f'Digest username="{gebruiker}", realm="{v.get("realm", "")}", nonce="{v.get("nonce", "")}", uri="{pad}", '
            f'response="{resp}"' + (f', opaque="{v["opaque"]}"' if "opaque" in v else "") + extra)


async def momentopname(sessie, url, gebruiker, wachtwoord):
    async with sessie.get(url, timeout=T) as r:
        if r.status == 200 and r.content_type.startswith("image"):
            return await r.read()
        kop = r.headers.get("WWW-Authenticate", "")
    pad = url.split("://", 1)[-1]
    pad = "/" + pad.split("/", 1)[1] if "/" in pad else "/"
    if kop.lower().startswith("digest"):
        auth = _digest_kop(kop, gebruiker, wachtwoord, "GET", pad)
    else:
        auth = "Basic " + base64.b64encode(f"{gebruiker}:{wachtwoord}".encode()).decode()
    async with sessie.get(url, headers={"Authorization": auth}, timeout=T) as r:
        if r.status == 401:
            raise PermissionError("beeld: inloggen geweigerd")
        r.raise_for_status()
        return await r.read()


def zoeken(wacht=3.0):
    """WS-Discovery: alle ONVIF-camera's op het netwerk, met naam en model als de camera die meestuurt."""
    msg = ('<?xml version="1.0" encoding="UTF-8"?><e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" '
           'xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" '
           'xmlns:dn="http://www.onvif.org/ver10/network/wsdl"><e:Header>'
           f'<w:MessageID>uuid:{uuid.uuid4()}</w:MessageID><w:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>'
           '<w:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header><e:Body><d:Probe>'
           '<d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body></e:Envelope>').encode()
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.settimeout(0.5)
    s.sendto(msg, ("239.255.255.250", 3702))
    gevonden, eind = {}, time.time() + wacht
    while time.time() < eind:
        try:
            d, a = s.recvfrom(65535)
        except socket.timeout:
            continue
        t = d.decode(errors="ignore")
        adres = re.search(r"XAddrs>\s*(http://[^\s<]+/onvif/[^\s<]*)", t)   # alleen ONVIF-apparaten, geen NAS e.d.
        if not adres:
            continue
        from urllib.parse import unquote
        naam = re.search(r"onvif://www\.onvif\.org/name/([^\s<]+)", t)
        model = re.search(r"onvif://www\.onvif\.org/hardware/([^\s<]+)", t)
        host = re.sub(r"^http://([^/:]+).*", r"\1", adres.group(1))
        gevonden[host] = {"host": host, "naam": unquote(naam.group(1)) if naam else host,
                          "model": unquote(model.group(1)) if model else "", "adres": adres.group(1)}
    s.close()
    return sorted(gevonden.values(), key=lambda c: tuple(int(x) if x.isdigit() else 0 for x in c["host"].split(".")))


class Cameras(Bron):
    """Zoekt per camera het momentopname-adres op (eens per 10 min) en levert beelden op verzoek."""
    naam = "cameras"
    interval = 600

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.snap = {}            # id -> momentopname-url
        self.cache = {}           # id -> (tijd, jpeg)
        self.locks = {}

    def _lijst(self):
        return [c for c in self.cfg.get("lijst", []) if c.get("aan", True) and c.get("host")]

    async def _snap_url(self, sessie, c):
        u, w = self.cfg.get("gebruiker", ""), self.cfg.get("password", "")
        media = f"http://{c['host']}/onvif/Media"
        prof = await soap(sessie, media, f'<GetProfiles xmlns="{NS_MEDIA}"/>', u, w)
        tokens = re.findall(r'Profiles[^>]*token="([^"]+)"', prof)
        if not tokens:
            raise RuntimeError("geen profielen")
        token = tokens[1] if len(tokens) > 1 and self.cfg.get("substream", True) else tokens[0]   # substream = lichter
        t = await soap(sessie, media, f'<GetSnapshotUri xmlns="{NS_MEDIA}"><ProfileToken>{_xml(token)}</ProfileToken></GetSnapshotUri>', u, w)
        m = re.search(r"Uri>\s*([^<\s]+)", t)
        if not m:
            raise RuntimeError("camera geeft geen momentopname")
        return m.group(1).replace("&amp;", "&")

    async def ophalen(self, sessie):
        if not self.cfg.get("gebruiker"):
            raise RuntimeError("vul de inlog van de camera's in")
        uit = {}

        async def een(c):
            try:
                self.snap[c["id"]] = await self._snap_url(sessie, c)
                uit[c["id"]] = {"naam": c.get("naam") or c["host"], "ok": True}
            except Exception as e:                       # noqa: BLE001
                uit[c["id"]] = {"naam": c.get("naam") or c["host"], "ok": False, "fout": str(e)[:120]}
        await asyncio.gather(*(een(c) for c in self._lijst()))
        if uit and not any(v["ok"] for v in uit.values()):
            raise RuntimeError(next(iter(uit.values()))["fout"])
        return {"cams": uit}

    async def rtsp(self, sessie, cid):
        """RTSP-adres van de hoofdstream (met inlog), voor live beeld in Apple Woning. Alleen op de server."""
        from urllib.parse import quote
        c = next((c for c in self._lijst() if c["id"] == cid), None)
        if not c:
            raise KeyError(cid)
        u, w = self.cfg.get("gebruiker", ""), self.cfg.get("password", "")
        media = f"http://{c['host']}/onvif/Media"
        prof = await soap(sessie, media, f'<GetProfiles xmlns="{NS_MEDIA}"/>', u, w)
        tokens = re.findall(r'Profiles[^>]*token="([^"]+)"', prof)
        if not tokens:
            raise RuntimeError("geen profielen")
        t = await soap(sessie, media, f'<GetStreamUri xmlns="{NS_MEDIA}"><StreamSetup><Stream xmlns="http://www.onvif.org/ver10/schema">RTP-Unicast</Stream>'
                       '<Transport xmlns="http://www.onvif.org/ver10/schema"><Protocol>RTSP</Protocol></Transport></StreamSetup>'
                       f'<ProfileToken>{_xml(tokens[0])}</ProfileToken></GetStreamUri>', u, w)
        m = re.search(r"Uri>\s*(rtsp://[^<\s]+)", t)
        if not m:
            raise RuntimeError("camera geeft geen RTSP-adres")
        url = m.group(1).replace("&amp;", "&")
        return url.replace("rtsp://", f"rtsp://{quote(u, safe='')}:{quote(w, safe='')}@", 1) if u and "@" not in url else url

    async def beeld(self, sessie, cid, max_leeftijd=1.5):
        c = next((c for c in self._lijst() if c["id"] == cid), None)
        if not c:
            raise KeyError(cid)
        lock = self.locks.setdefault(cid, asyncio.Lock())
        async with lock:                                 # meerdere schermen tegelijk = één aanvraag bij de camera
            t, jpg = self.cache.get(cid, (0, None))
            if jpg and time.time() - t < max_leeftijd:
                return jpg
            if cid not in self.snap:
                self.snap[cid] = await self._snap_url(sessie, c)
            jpg = await momentopname(sessie, self.snap[cid], self.cfg.get("gebruiker", ""), self.cfg.get("password", ""))
            self.cache[cid] = (time.time(), jpg)
            return jpg


# ── lijnoverschrijding (ONVIF RuleEngine/LineDetector/Crossed): het paneel luistert mee, voor Automatisering ──
NS_EV = "http://www.onvif.org/ver10/events/wsdl"
LIJN = {}                     # camera-id → {"tijd": epoch, "teller": n}
BEWEGING = {}                 # idem voor beweging (o.a. voor gezichtsherkenning bij de voordeur)


async def _soap_wsa(sessie, adres, actie, body, gebruiker, wachtwoord, timeout=20):
    """SOAP met WS-Addressing (To + Action): verplicht voor PullMessages op een pull-point."""
    sec = _beveiliging(gebruiker, wachtwoord)[len("<s:Header>"):-len("</s:Header>")]
    x = ('<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" '
         'xmlns:a="http://www.w3.org/2005/08/addressing"><s:Header>'
         f'<a:Action s:mustUnderstand="1">{actie}</a:Action><a:MessageID>urn:uuid:{uuid.uuid4()}</a:MessageID>'
         f'<a:To s:mustUnderstand="1">{_xml(adres)}</a:To>{sec}</s:Header><s:Body>{body}</s:Body></s:Envelope>')
    async with sessie.post(adres, data=x.encode(), headers={"Content-Type": "application/soap+xml; charset=utf-8"},
                           timeout=aiohttp.ClientTimeout(total=timeout)) as r:
        t = await r.text(errors="ignore")
        if r.status >= 400:
            raise RuntimeError(f"camera gaf HTTP {r.status}")
        return t


async def _lijn_een(sessie, c, gebruiker, wachtwoord):
    """Eén camera: pull-point aanmaken en blijven ophalen; na 9 minuten (of een fout) opnieuw aanmaken."""
    t = await soap(sessie, f"http://{c['host']}/onvif/Events",
                   f'<CreatePullPointSubscription xmlns="{NS_EV}"><InitialTerminationTime>PT600S</InitialTerminationTime>'
                   '</CreatePullPointSubscription>', gebruiker, wachtwoord)
    m = re.search(r"Address>\s*([^<\s]+)\s*<", t)
    if not m:
        raise RuntimeError("geen pull-point")
    adres, eind = m.group(1).replace("&amp;", "&"), time.time() + 540
    while time.time() < eind:
        t = await _soap_wsa(sessie, adres, f"{NS_EV}/PullPointSubscription/PullMessagesRequest",
                            f'<PullMessages xmlns="{NS_EV}"><Timeout>PT10S</Timeout><MessageLimit>20</MessageLimit></PullMessages>',
                            gebruiker, wachtwoord)
        for blok in re.findall(r"NotificationMessage>(.*?)</[\w:]*NotificationMessage", t, re.S):
            top = re.search(r"Topic[^>]*>\s*([^<]+?)\s*<", blok)
            if not top or 'PropertyOperation="Initialized"' in blok:
                continue
            lijn = "LineDetector" in top.group(1)
            if not lijn and not re.search(r"Motion", top.group(1)):
                continue
            st = re.search(r'Name="(?:State|IsMotion)" Value="(\w+)"', blok)
            if st and st.group(1).lower() != "true":
                continue
            x = (LIJN if lijn else BEWEGING).setdefault(c["id"], {"tijd": None, "teller": 0})
            x["tijd"], x["teller"] = time.time(), x["teller"] + 1


async def lijnen_volgen(bron):
    """Achtergrondtaak: per ONVIF-camera meeluisteren met lijnoverschrijding. Camera's zonder events vallen stil af."""
    taken = {}

    async def volg(c):
        wacht = 10
        async with aiohttp.ClientSession() as sessie:
            while True:
                try:
                    await _lijn_een(sessie, c, bron.cfg.get("gebruiker", ""), bron.cfg.get("password", ""))
                    wacht = 10
                except asyncio.CancelledError:
                    raise
                except Exception:                        # noqa: BLE001 – camera uit, geen events: rustig opnieuw
                    wacht = min(wacht * 2, 600)
                await asyncio.sleep(wacht)
    while True:
        lijst = {c["id"]: c for c in bron._lijst()} if bron.cfg.get("gebruiker") else {}
        for cid in list(taken):
            if cid not in lijst:
                taken.pop(cid).cancel()
        for cid, c in lijst.items():
            if cid not in taken:
                taken[cid] = asyncio.create_task(volg(c))
        await asyncio.sleep(60)