"""Philips Hue via de lokale bridge (API v1 over https; de bridge heeft een eigen certificaat).

Koppelen: druk op de knop op de bridge en klik binnen 30 s op "Koppelen" in de instellingen;
de bridge geeft dan een sleutel die alleen op de server bewaard wordt.
"""
import asyncio
import logging
import time

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.hue")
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


TAP = {34: 1, 16: 2, 17: 3, 18: 4, 98: 1, 99: 1, 100: 2, 101: 2}   # Hue Tap en Friends of Hue (Green Power)


def _knop(typ, ev):
    """buttonevent → (knop, 'kort'|'lang'). ZLL: 1002 = knop 1 kort losgelaten, 1003 = lang, 1001 = vastgehouden."""
    try:
        ev = int(ev)
    except (TypeError, ValueError):
        return None, None
    if typ == "ZGPSwitch":
        return TAP.get(ev), "kort"
    knop, code = ev // 1000, ev % 1000
    # alleen loslaten telt (0 = net ingedrukt en 1 = vastgehouden komen ook voorbij, die zouden dubbel tellen)
    return (knop or None), {2: "kort", 3: "lang"}.get(code)


def _aantal_knoppen(typ, model):
    if typ == "ZGPSwitch" or model.startswith(("RWL", "RDM002")):
        return 4
    if model.startswith("RDM"):
        return 2
    return 1                                             # Smart button (ROM001) en onbekend


def _actietekst(c, waar, scenes):
    """Eén druk op een knop (configuratie uit de Hue-app) als leesbare tekst, of None als er niets gebeurt."""
    kamers = " (" + ", ".join(waar) + ")" if waar else ""
    vast = {"all_off": "Uit", "all_on": "Aan", "last_on": "Aan (laatste stand)", "dim_up": "Feller", "dim_down": "Zwakker"}

    def acties(lijst):
        per_scene, los = {}, []                          # scène → kamers, zodat "Nachtlampje (Keuken, Eetkamer)" één keer staat
        for a in lijst or []:
            a = a.get("action") if isinstance(a, dict) else a
            if isinstance(a, dict) and a.get("recall"):
                naam, kamer = scenes.get(a["recall"].get("rid"), ("onbekende scène", ""))
                per_scene.setdefault(naam, []).append(kamer)
            elif a in vast:
                los.append(vast[a] + kamers)
        return " + ".join([n + (f" ({', '.join(k for k in ks if k)})" if any(ks) else "") for n, ks in per_scene.items()] + los)

    if not isinstance(c, dict) or c.get("action") == "do_nothing":
        return None
    if isinstance(c.get("action"), str):
        return vast.get(c["action"], c["action"]) + kamers
    for sleutel in ("recall_single_extended", "recall_single"):
        if c.get(sleutel):
            x = c[sleutel]
            x = x if isinstance(x, dict) else {"actions": x}
            return acties(x.get("actions")) + (", nog een keer = uit" if (x.get("with_off") or {}).get("enabled") else "")
    for sleutel in ("scene_cycle_extended", "scene_cycle"):
        if c.get(sleutel):
            x = c[sleutel]
            x = x if isinstance(x, dict) else {"slots": x}
            return "Om de beurt: " + " → ".join([acties(s) for s in x.get("slots") or []]
                                                + (["Uit"] if (x.get("with_off") or {}).get("enabled") else []))
    for sleutel in ("time_based_extended", "time_based"):
        if c.get(sleutel):
            x = c[sleutel]
            x = x if isinstance(x, dict) else {"slots": x}
            delen = []
            for s in x.get("slots") or []:
                t = s.get("start_time") or {}
                t = t.get("time") or t
                delen.append((f"{t.get('hour', 0):02d}:{t.get('minute', 0):02d}", acties(s.get("actions") or s.get("recall_single"))))
            tekst = delen[0][1] if len({w for _, w in delen}) == 1 else " · ".join(f"vanaf {t}: {w}" for t, w in delen)
            return tekst + (", nog een keer = uit" if (x.get("with_off") or {}).get("enabled") else "")
    return "Ingesteld in de Hue-app"


def knopfuncties(d):
    """Instellingen van de schakelaars uit de Hue-app: {sensor-id (v1): {"knoppen": {...}, "draaien": tekst}}."""
    groepen = {x["id"]: x["metadata"]["name"] for x in d["room"] + d["zone"]}
    scenes = {x["id"]: (x["metadata"]["name"], groepen.get((x.get("group") or {}).get("rid"), "")) for x in d["scene"]}
    nummer = {x["id"]: str((x.get("metadata") or {}).get("control_id") or "") for x in d["button"]}
    sensor = {x["id"]: (x.get("id_v1") or "").split("/")[-1] for x in d["device"]}
    for b in d["button"]:                                  # de knop zelf verwijst het zekerst naar de sensor van API v1
        if (b.get("id_v1") or "").startswith("/sensors/"):
            sensor[(b.get("owner") or {}).get("rid")] = b["id_v1"].split("/")[-1]
    uit = {}
    for x in d["behavior_instance"]:
        c = x.get("configuration") or {}
        sid = sensor.get((c.get("device") or {}).get("rid"))
        if not sid or not x.get("enabled") or not (c.get("buttons") or c.get("rotaries")):
            continue

        def waar(k):
            return [groepen[g["group"]["rid"]] for g in k.get("where") or [] if (g.get("group") or {}).get("rid") in groepen]
        f = uit.setdefault(sid, {"knoppen": {}, "draaien": None})
        for bid, k in (c.get("buttons") or {}).items():
            kort = _actietekst(k.get("on_short_release"), waar(k), scenes)
            lang = _actietekst(k.get("on_long_press") or k.get("on_repeat"), waar(k), scenes)
            f["knoppen"][nummer.get(bid) or "?"] = {"kort": kort, "lang": lang}
        for k in (c.get("rotaries") or {}).values():
            f["draaien"] = "Dimmen" + (" (" + ", ".join(waar(k)) + ")" if waar(k) else "")
    return uit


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
        schakelaars = await self._schakelaars(sessie)
        scenes = await self._scenes(sessie, {gid: g.get("name", gid) for gid, g in groepen.items()})
        return {"kamers": kamers, "aantal": len(alle), "aan": sum(l["aan"] for l in alle.values()),
                "schakelaars": schakelaars, "scenes": scenes, "tellers": dict(self.tellers)}

    # ── scènes uit de Hue-app (per kamer), elke minuut opnieuw ──
    scenes_tijd = 0.0

    async def _scenes(self, sessie, groepnamen):
        import time
        if time.time() - self.scenes_tijd < 60 and "scenes" in self.waarden:
            return self.waarden["scenes"]
        try:
            async with sessie.get(self._url("scenes"), ssl=False, timeout=T) as r:
                d = await r.json(content_type=None)
        except Exception:                                  # noqa: BLE001
            return self.waarden.get("scenes", [])
        if not isinstance(d, dict):
            return []
        self.scenes_tijd = time.time()
        uit = [{"id": sid, "naam": s.get("name") or sid, "groep": s.get("group"), "kamer": groepnamen.get(s.get("group"), "")}
               for sid, s in d.items() if s.get("type") == "GroupScene" and s.get("group") and not s.get("recycle")]
        return sorted(uit, key=lambda x: (x["kamer"].lower(), x["naam"].lower()))

    KLEUREN = {"rood": [0.675, 0.322], "oranje": [0.6, 0.38], "geel": [0.47, 0.47], "groen": [0.17, 0.7],
               "blauw": [0.153, 0.06], "paars": [0.27, 0.12], "roze": [0.47, 0.25], "wit": [0.3227, 0.329]}

    async def knipperen(self, sessie, soort, id_, lang=False, leden=None, kleur=None):
        """Lamp(en) laten knipperen met de alert van de bridge; kleur en helderheid blijven zoals ze waren.
        Een lamp die uit staat gaat even aan om te knipperen en daarna weer uit."""
        alle = {l["id"]: l for k in self.waarden.get("kamers", []) for l in k["lampen"]}
        if leden is not None:
            ids = list(leden)
        elif soort == "groep":
            ids = [l["id"] for k in self.waarden.get("kamers", []) if k["id"] == id_ for l in k["lampen"]]
        else:
            ids = [id_]
        uit = [i for i in ids if i in alle and not alle[i]["aan"]]
        alert = "lselect" if lang else "select"

        async def zet(i, body):
            async with sessie.put(self._url(f"lights/{i}/state"), json=body, ssl=False, timeout=T) as r:
                d = await r.json(content_type=None)
            fout = [x["error"]["description"] for x in d if isinstance(x, dict) and "error" in x] if isinstance(d, list) else []
            if fout:
                raise RuntimeError(fout[0])
        xy = self.KLEUREN.get(kleur)
        gekleurd = [i for i in ids if xy and i in alle and alle[i].get("xy")]        # alleen kleurlampen
        oud = {i: dict(alle[i]) for i in gekleurd}
        if gekleurd:                                       # eerst de kleur, dan knipperen (anders knippert hij in de oude kleur)
            await asyncio.gather(*(zet(i, {"on": True, "xy": xy, "bri": 254, "transitiontime": 0}) for i in gekleurd))
            await asyncio.sleep(.4)
        await asyncio.gather(*(zet(i, {"alert": alert} if i in gekleurd else {"on": True, "alert": alert} if i in uit else {"alert": alert}) for i in ids))
        if uit or gekleurd:
            await asyncio.sleep(15.5 if lang else 1.6)
        terug = []
        for i, l in oud.items():                           # kleur, helderheid en aan/uit zoals ze waren
            body = {"transitiontime": 0}
            if l.get("aan"):
                if l.get("modus") == "ct" and l.get("ct"):
                    body["ct"] = l["ct"]
                elif l.get("xy"):
                    body["xy"] = l["xy"]
                if l.get("bri"):
                    body["bri"] = l["bri"]
            else:
                body["on"] = False
            terug.append(zet(i, body))
        terug += [zet(i, {"on": False}) for i in uit if i not in oud]
        if terug:
            await asyncio.gather(*terug)

    async def scene_starten(self, sessie, sid):
        sc = next((x for x in self.waarden.get("scenes", []) if x["id"] == sid), None)
        if not sc:
            raise RuntimeError("Hue-scène niet gevonden")
        async with sessie.put(self._url(f"groups/{sc['groep']}/action"), json={"scene": sid}, ssl=False, timeout=T) as r:
            d = await r.json(content_type=None)
        fout = [x["error"]["description"] for x in d if isinstance(x, dict) and "error" in x] if isinstance(d, list) else []
        if fout:
            raise RuntimeError(fout[0])

    # ── wat elke knop doet volgens de Hue-app (API v2, behavior_instance), elke 5 minuten; alleen lezen ──
    functies = None
    functies_tijd = 0.0

    async def _functies(self, sessie):
        """{sensor-id (v1): {"knoppen": {"1": {"kort": tekst, "lang": tekst}}, "draaien": tekst}}"""
        if self.functies is not None and time.time() - self.functies_tijd < 300:
            return self.functies
        self.functies_tijd = time.time()
        try:
            d = {}
            for soort in ("behavior_instance", "button", "device", "room", "zone", "scene"):
                async with sessie.get(f"https://{self.host}/clip/v2/resource/{soort}", ssl=False, timeout=T,
                                      headers={"hue-application-key": self.sleutel}) as r:
                    r.raise_for_status()
                    d[soort] = (await r.json(content_type=None)).get("data") or []
            self.functies = knopfuncties(d)
        except Exception as e:                             # noqa: BLE001 – lampen gaan voor
            log.info("Hue: functies van de schakelaars niet gelezen: %s", e)
            self.functies = self.functies or {}
        return self.functies

    # ── schakelaars (dimmer, Smart button, Tap, Tap dial, wandmodule): elke druk telt op, voor Automatisering ──
    tellers = None
    vorige = None

    async def _schakelaars(self, sessie):
        if self.tellers is None:
            self.tellers, self.vorige = {}, {}
        try:
            async with sessie.get(self._url("sensors"), ssl=False, timeout=T) as r:
                sensoren = await r.json(content_type=None)
        except Exception:                                  # noqa: BLE001 – lampen gaan voor
            return self.waarden.get("schakelaars", [])
        if not isinstance(sensoren, dict):
            return []
        uit, functies = [], await self._functies(sessie)
        for sid, s in sensoren.items():
            typ, st = s.get("type") or "", s.get("state") or {}
            if typ not in ("ZLLSwitch", "ZGPSwitch") or "buttonevent" not in st:
                continue
            knop, druk = _knop(typ, st.get("buttonevent"))
            tijd = st.get("lastupdated")
            item = {"id": sid, "naam": s.get("name") or sid, "model": s.get("modelid") or "",
                    "knoppen": _aantal_knoppen(typ, s.get("modelid") or ""), "knop": knop, "druk": druk,
                    "tijd": tijd if tijd and tijd != "none" else None, "functies": functies.get(sid),
                    "accu": (s.get("config") or {}).get("battery"), "bereikbaar": (s.get("config") or {}).get("reachable", True)}
            if sid in self.vorige and tijd and tijd != self.vorige[sid] and knop and druk:
                for k in (f"{sid}:{knop}:{druk}", f"{sid}:*:{druk}", f"{sid}:{knop}:*", f"{sid}:*:*"):
                    self.tellers[k] = self.tellers.get(k, 0) + 1
            self.vorige[sid] = tijd
            uit.append(item)
        return sorted(uit, key=lambda x: x["naam"].lower())

    async def bedienen(self, sessie, soort, id_, aan=None, bri=None, xy=None, ct=None):
        body = {}
        if aan is not None:
            body["on"] = bool(aan)
        if bri is not None:
            body["bri"] = max(1, min(254, int(bri)))
            body.setdefault("on", True)
        if xy is not None:                                 # kleur (alleen kleurlampen)
            body["xy"] = [round(max(0.0, min(1.0, float(v))), 4) for v in list(xy)[:2]]
            body.setdefault("on", True)
        elif ct is not None:                               # wittint in mired: 153 koel … 500 warm
            body["ct"] = max(153, min(500, int(ct)))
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
                    if "xy" in body and l.get("xy"):
                        l["xy"], l["modus"] = body["xy"], "xy"
                    if "ct" in body and l.get("ct"):
                        l["ct"], l["modus"] = body["ct"], "ct"
            k["aan"] = any(l["aan"] for l in k["lampen"])
