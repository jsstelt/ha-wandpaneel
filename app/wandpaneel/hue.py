"""Philips Hue via de lokale bridge (API v1 over https; de bridge heeft een eigen certificaat).

Koppelen: druk op de knop op de bridge en klik binnen 30 s op "Koppelen" in de instellingen;
de bridge geeft dan een sleutel die alleen op de server bewaard wordt.
"""
import asyncio

import aiohttp

from .bronnen import Bron

T = aiohttp.ClientTimeout(total=5)


async def bridge_info(sessie, host):
    async with sessie.get(f"https://{host}/api/0/config", ssl=False, timeout=aiohttp.ClientTimeout(total=2)) as r:
        d = await r.json(content_type=None)
    return d if isinstance(d, dict) and d.get("bridgeid") else None


async def zoeken(sessie, net):
    async def een(ip):
        try:
            d = await bridge_info(sessie, ip)
            return {"host": ip, "naam": d.get("name"), "model": d.get("modelid")} if d else None
        except Exception:                        # noqa: BLE001
            return None
    res = await asyncio.gather(*(een(f"{net}.{i}") for i in range(1, 255)))
    return [r for r in res if r]


async def koppelen(sessie, host, wachten=30):
    """Vraagt een sleutel aan; lukt pas als de knop op de bridge ingedrukt is."""
    for _ in range(wachten // 2):
        async with sessie.post(f"https://{host}/api", json={"devicetype": "wandpaneel#paneel"}, ssl=False, timeout=T) as r:
            d = await r.json(content_type=None)
        d = d[0] if isinstance(d, list) and d else {}
        if "success" in d:
            return d["success"]["username"]
        if d.get("error", {}).get("type") != 101:          # 101 = knop nog niet ingedrukt
            raise RuntimeError(d.get("error", {}).get("description", "onbekende fout"))
        await asyncio.sleep(2)
    return None


class Hue(Bron):
    naam = "hue"
    interval = 2

    def __init__(self, cfg):
        super().__init__()
        self.host = cfg.get("host", "").strip()
        self.sleutel = cfg.get("sleutel", "")

    def _url(self, pad):
        return f"https://{self.host}/api/{self.sleutel}/{pad}"

    async def ophalen(self, sessie):
        if not self.host or not self.sleutel:
            raise RuntimeError("nog niet gekoppeld")
        async with sessie.get(self._url("lights"), ssl=False, timeout=T) as r:
            lampen = await r.json(content_type=None)
        async with sessie.get(self._url("groups"), ssl=False, timeout=T) as r:
            groepen = await r.json(content_type=None)
        if isinstance(lampen, list):
            raise RuntimeError(lampen[0].get("error", {}).get("description", "fout van de bridge"))

        def lamp(i, l):
            s = l.get("state", {})
            return {"id": i, "naam": l.get("name", i), "aan": bool(s.get("on")), "bri": s.get("bri"),
                    "bereikbaar": s.get("reachable", True), "modus": s.get("colormode"),
                    "xy": s.get("xy"), "ct": s.get("ct"), "dimbaar": "bri" in s,
                    "stekker": "plug" in (l.get("type") or "").lower() or "plug" in (l.get("productname") or "").lower()}
        alle = {i: lamp(i, l) for i, l in lampen.items()}
        kamers, gebruikt = [], set()
        for gid, g in sorted(groepen.items(), key=lambda x: x[1].get("name", "")):
            if g.get("type") != "Room":
                continue
            ls = [alle[i] for i in g.get("lights", []) if i in alle]
            gebruikt.update(l["id"] for l in ls)
            kamers.append({"id": gid, "naam": g.get("name", gid), "klasse": g.get("class"),
                           "aan": bool(g.get("state", {}).get("any_on")), "allemaal": bool(g.get("state", {}).get("all_on")),
                           "bri": g.get("action", {}).get("bri"), "lampen": ls})
        los = [l for i, l in alle.items() if i not in gebruikt]
        if los:
            kamers.append({"id": "0", "naam": "Overige lampen", "klasse": None, "aan": any(l["aan"] for l in los),
                           "allemaal": all(l["aan"] for l in los), "bri": None, "lampen": los})
        return {"kamers": kamers, "aantal": len(alle), "aan": sum(l["aan"] for l in alle.values())}

    async def bedienen(self, sessie, soort, id_, aan=None, bri=None):
        body = {}
        if aan is not None:
            body["on"] = bool(aan)
        if bri is not None:
            body["bri"] = max(1, min(254, int(bri)))
            body.setdefault("on", True)
        pad = f"groups/{id_}/action" if soort == "groep" else f"lights/{id_}/state"
        async with sessie.put(self._url(pad), json=body, ssl=False, timeout=T) as r:
            d = await r.json(content_type=None)
        fout = [x["error"]["description"] for x in d if isinstance(x, dict) and "error" in x] if isinstance(d, list) else []
        if fout:
            raise RuntimeError(fout[0])
        # meteen in de eigen stand zetten, zodat het paneel niet 2 s achterloopt
        for k in self.waarden.get("kamers", []):
            for l in k["lampen"]:
                if (soort == "lamp" and l["id"] == id_) or (soort == "groep" and k["id"] == id_):
                    if "on" in body:
                        l["aan"] = body["on"]
                    if "bri" in body:
                        l["bri"] = body["bri"]
            k["aan"] = any(l["aan"] for l in k["lampen"])
