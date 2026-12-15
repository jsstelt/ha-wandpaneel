"""WiiM (en andere LinkPlay-spelers) via de lokale HTTP-API: https://<ip>/httpapi.asp?command=…

Geen account of cloud nodig. De speler gebruikt een eigen certificaat, dus dat wordt niet gecontroleerd
(alleen op het eigen netwerk). Waarden per speler in dezelfde vorm als Sonos, zodat de pagina Muziek ze
samen kan tonen.
"""
import asyncio
import json
import ssl

import aiohttp

from .bronnen import Bron

T = aiohttp.ClientTimeout(total=4)
_SSL = ssl.create_default_context()
_SSL.check_hostname = False
_SSL.verify_mode = ssl.CERT_NONE

# mode uit getPlayerStatus → ingang (zonder titel tonen we waar het geluid vandaan komt)
INGANGEN = {"31": "Spotify", "32": "TIDAL", "36": "TIDAL", "40": "Line-in", "41": "Bluetooth", "43": "Optisch",
            "45": "Coax", "47": "Line-in 2", "49": "HDMI", "51": "USB", "54": "Phono"}
# bronnen om naar te wisselen: (code voor switchmode, naam, mode-nummer, bit in plm_support van getStatusEx)
BRONNEN = [("wifi", "Wi-Fi", None, None), ("bluetooth", "Bluetooth", "41", 0x4), ("line-in", "Line-in", "40", 0x2),
           ("optical", "Optisch", "43", 0x10), ("co-axial", "Coax", "45", 0x40), ("line-in2", "Line-in 2", "47", 0x100),
           ("HDMI", "HDMI", "49", 0x2000000), ("udisk", "USB", "51", 0x8)]
FYSIEK = {m for _, _, m, _ in BRONNEN if m}


async def opdracht(sessie, host, cmd, timeout=T):
    async with sessie.get(f"https://{host}/httpapi.asp?command={cmd}", ssl=_SSL, timeout=timeout) as r:
        r.raise_for_status()
        return await r.text()


def _hex(t):
    """Titel/artiest staan in getPlayerStatus als hex-tekst."""
    try:
        return bytes.fromhex(t).decode("utf-8")
    except (ValueError, TypeError):
        return t or ""


def _leeg(t):
    return "" if (t or "").strip().lower() in ("unknow", "unknown", "un_known", "") else t.strip()


class WiiM(Bron):
    """Config: {"spelers": [{"id", "naam", "host"}]}. Waarden per speler-id."""
    naam = "wiim"
    interval = 3

    def __init__(self, cfg):
        super().__init__()
        self.spelers = [s for s in cfg.get("spelers", []) if s.get("host", "").strip()]
        self.bronlijst = {}                    # host → [(code, naam)] uit plm_support

    async def _bronnen(self, sessie, host):
        if host not in self.bronlijst:
            st = json.loads(await opdracht(sessie, host, "getStatusEx"))
            plm = int(str(st.get("plm_support") or "0"), 16)
            amp = "amp" in str(st.get("project") or "").lower() or "ultra" in str(st.get("project") or "").lower()
            self.bronlijst[host] = [(c, n) for c, n, _, bit in BRONNEN
                                    if bit is None or plm & bit or (c == "HDMI" and amp)]
        return self.bronlijst[host]

    async def _speler(self, sessie, s):
        host = s["host"].strip()
        try:
            st = json.loads(await opdracht(sessie, host, "getPlayerStatus"))
            try:
                meta = json.loads(await opdracht(sessie, host, "getMetaInfo")).get("metaData") or {}
            except Exception:                  # noqa: BLE001 – oudere firmware kent getMetaInfo niet
                meta = {}
            titel = _leeg(meta.get("title")) or _leeg(_hex(st.get("Title")))
            artiest = _leeg(meta.get("artist")) or _leeg(_hex(st.get("Artist")))
            album = _leeg(meta.get("album")) or _leeg(_hex(st.get("Album")))
            zender = _leeg(meta.get("subtitle"))
            ingang = INGANGEN.get(str(st.get("mode")), "")
            if ingang and not titel:
                titel = ingang
            hoes = meta.get("albumArtURI") or ""
            stand = st.get("status", "")
            try:
                bronnen = await self._bronnen(sessie, host)
            except Exception:                  # noqa: BLE001
                bronnen = []
            mode = str(st.get("mode"))
            bron = next((c for c, _, m, _ in BRONNEN if m == mode), "wifi" if mode not in FYSIEK else "")
            return {"bronnen": [{"code": c, "naam": n} for c, n in bronnen], "bron": bron,
                    "ok": True, "merk": "wiim", "naam": s.get("naam") or host, "stand": stand,
                    "speelt": stand == "play", "volume": int(st.get("vol") or 0), "stil": str(st.get("mute")) == "1",
                    "titel": titel, "artiest": artiest, "album": album,
                    "zender": zender if zender != titel else "", "hoes": hoes if hoes.startswith("http") else "",
                    "groep": False, "ingang": ingang}
        except Exception as e:                 # noqa: BLE001
            return {"ok": False, "merk": "wiim", "naam": s.get("naam") or host, "fout": str(e)[:120] or type(e).__name__}

    async def ophalen(self, sessie):
        uit = await asyncio.gather(*(self._speler(sessie, s) for s in self.spelers))
        if self.spelers and not any(u["ok"] for u in uit):
            raise RuntimeError("geen enkele WiiM bereikbaar")
        return {s["id"]: u for s, u in zip(self.spelers, uit)}

    def host(self, sid):
        return next((s["host"].strip() for s in self.spelers if s["id"] == sid), None)

    async def favorieten(self, sessie):
        """Voorkeuzes (presets) per WiiM: elke 10 minuten opnieuw. id = '<speler>:<nummer>'."""
        import time
        if time.time() - getattr(self, "fav_tijd", 0) < 600 and getattr(self, "fav", None) is not None:
            return self.fav
        uit = []
        for s in self.spelers:
            try:
                d = json.loads(await opdracht(sessie, s["host"].strip(), "getPresetInfo"))
            except Exception:                  # noqa: BLE001
                continue
            for p in d.get("preset_list") or []:
                if p.get("name") and p.get("number"):
                    bron = str(p.get("source") or "")
                    uit.append({"id": f"{s['id']}:{p['number']}", "naam": p["name"], "plaat": p.get("picurl") or "",
                                "soort": "radio" if "tunein" in bron.lower() or "radio" in bron.lower() else "lijst",
                                "dienst": {"newtunein": "TuneIn", "tunein": "TuneIn", "spotify": "Spotify"}.get(bron.lower(), bron),
                                "speler": s["id"]})
        self.fav, self.fav_tijd = uit, time.time()
        return uit

    async def favoriet(self, sessie, sid, fid):
        host = self.host(sid)
        if not host:
            raise KeyError(sid)
        spl, _, nr = fid.rpartition(":")
        if spl != sid or not nr.isdigit():
            raise KeyError(fid)
        await opdracht(sessie, host, f"MCUKeyShortClick:{int(nr)}")

    async def bedienen(self, sessie, sid, actie, waarde=None):
        host = self.host(sid)
        if not host:
            raise KeyError(sid)
        cmd = {"play": "setPlayerCmd:resume", "pause": "setPlayerCmd:pause",
               "next": "setPlayerCmd:next", "previous": "setPlayerCmd:prev"}.get(actie)
        if actie == "volume":
            cmd = f"setPlayerCmd:vol:{max(0, min(100, int(waarde)))}"
        elif actie == "mute":
            cmd = f"setPlayerCmd:mute:{1 if waarde else 0}"
        elif actie == "bron":
            if waarde not in {c for c, *_ in BRONNEN}:
                raise ValueError(waarde)
            cmd = f"setPlayerCmd:switchmode:{waarde}"
        if not cmd:
            raise ValueError(actie)
        await opdracht(sessie, host, cmd)
        w = self.waarden.get(sid)                # meteen tonen, niet pas na de volgende ronde
        if w and w.get("ok"):
            if actie in ("play", "pause"):
                w["speelt"] = actie == "play"
            elif actie == "volume":
                w["volume"] = max(0, min(100, int(waarde)))
            elif actie == "mute":
                w["stil"] = bool(waarde)
            elif actie == "bron":
                w["bron"] = waarde


async def zoeken(sessie, net):
    """Zoekt WiiM/LinkPlay-spelers in een /24-netwerk (bv. "192.168.2") via getStatusEx."""
    async def een(ip):
        try:
            d = json.loads(await opdracht(sessie, ip, "getStatusEx", aiohttp.ClientTimeout(total=2)))
            if isinstance(d, dict) and (d.get("DeviceName") or d.get("ssid")):
                return {"host": ip, "naam": d.get("DeviceName") or d.get("ssid"), "model": d.get("project", "")}
        except Exception:                      # noqa: BLE001
            return None
        return None
    uit = await asyncio.gather(*(een(f"{net}.{i}") for i in range(1, 255)))
    return [u for u in uit if u]
