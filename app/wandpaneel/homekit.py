"""HomeKit-brug: apparaten van het paneel in Apple Woning (zoals Homebridge, maar ingebouwd).

Het paneel meldt zich op het netwerk als brug "Wandpaneel" (HAP-python). In de instellingen kies je per apparaat
of het in Apple Woning komt. Bedienen loopt via dezelfde acties als Automatisering (motor.actie), de stand komt
uit de staat van het paneel (elke paar seconden bijgewerkt).

Bewaard in de datamap: homekit.state (sleutels en koppelingen, van HAP-python) en homekit.json (koppelcode).
"""
import asyncio
import json
import logging
import os
import random
import re
import string
import time
import zlib

log = logging.getLogger(__name__)
DATA = os.environ.get("WANDPANEEL_DATA", "/data")
STAAT = os.path.join(DATA, "homekit.state")
CODE = os.path.join(DATA, "homekit.json")
POORT = 51830                                   # Homebridge gebruikt 51826 e.v.
EIGEN = ("lamp:", "groep:", "knop:", "tado:")    # Hue en tado hebben zelf een HomeKit-koppeling: alleen als daarvoor gekozen is
RUST = 8                                        # s: na bedienen even niet terugzetten (de bron moet eerst bijwerken)


def _naam(t):
    """HomeKit wil letters, cijfers en spaties, en begin/eind met een letter of cijfer."""
    t = re.sub(r"[^\w '\-.,]", " ", str(t or ""), flags=re.UNICODE)
    t = re.sub(r"\s+", " ", t).strip(" '-.,_")
    return (t or "Apparaat")[:60]


def _aid(sleutel):
    """Vaste accessoire-ID per apparaat (iOS herkent een apparaat aan zijn aid)."""
    a = zlib.crc32(sleutel.encode()) % 2_000_000_000 + 10
    return a


def apparaten(s, motor):
    """Alles wat het paneel in Apple Woning kan zetten: [{id, naam, groep, soort}]."""
    uit = []
    meters = s.get("meters") or []
    for m in meters:
        if m.get("aan") is not None:
            uit.append({"id": "stekker:" + m["id"], "naam": m["naam"], "groep": "TP-Link" if m.get("merk") == "tapo" else "HomeWizard",
                        "soort": "Stopcontact" + (" (Tapo)" if m.get("merk") == "tapo" else "")})
    for m in meters:
        if m.get("id") and m.get("naam"):
            uit.append({"id": "bezig:" + m["id"], "naam": m["naam"] + " bezig", "groep": "Apparaat bezig",
                        "soort": "Melder: aan zolang het apparaat stroom gebruikt"})
    hue = s.get("hue") or {}
    for k in hue.get("kamers") or []:
        uit.append({"id": "groep:" + str(k["id"]), "naam": k["naam"], "groep": "Hue-kamers", "soort": "Lamp (hele kamer)"})
        for l in k.get("lampen") or []:
            uit.append({"id": "lamp:" + str(l["id"]), "naam": str(l.get("naam")), "groep": "Hue-lampen · " + k["naam"],
                        "soort": "Lamp" + (" (dimbaar)" if l.get("dimbaar") else "")})
    for x in hue.get("schakelaars") or []:
        n = int(x.get("knoppen") or 1)
        uit.append({"id": "knop:" + str(x["id"]), "naam": x["naam"], "groep": "Hue-schakelaars",
                    "soort": f"Schakelaar met {n} knop{'pen' if n > 1 else ''} (kort en lang drukken)"})
    for x in s.get("sonos") or []:
        merk = "WiiM" if x.get("merk") == "wiim" else "Sonos"
        uit.append({"id": "muziek:" + str(x["id"]), "naam": x["naam"], "groep": "Muziek",
                    "soort": f"{merk}: aan = afspelen, uit = pauze, met volume"})
    for c in (s.get("cameras") or {}).get("lijst") or []:
        uit.append({"id": "camera:" + str(c["id"]), "naam": c["naam"], "groep": "Camera's", "soort": "Camera: beeld en live video"})
    for x in (s.get("jablotron") or {}).get("schakelaars") or []:
        if x.get("kan"):
            uit.append({"id": "jablotron:" + x["id"], "naam": x["naam"], "groep": "Jablotron", "soort": "Schakelaar"})
    for x in s.get("scenes") or []:
        uit.append({"id": "scene:" + x["id"], "naam": x["naam"], "groep": "Scènes",
                    "soort": "Schakelaar" if x.get("type") == "schakelaar" else "Knop (zet zichzelf weer uit)"})
    for z in (s.get("tado") or {}).get("zones") or []:
        uit.append({"id": "tado:" + str(z["id"]), "naam": z["naam"], "groep": "Verwarming", "soort": "Thermostaat (tado)"})
    for k in (s.get("adax") or {}).get("kamers") or []:
        uit.append({"id": "adax:" + str(k["id"]), "naam": k["naam"], "groep": "Verwarming", "soort": "Thermostaat (Adax)"})
    for d in (s.get("surepet") or {}).get("dieren") or []:
        uit.append({"id": "kat:" + str(d["id"]), "naam": d["naam"] + " thuis", "groep": "Huisdieren", "soort": "Melder: binnen"})
    for m in (s.get("xsense") or {}).get("melders") or []:
        if m.get("soort") in ("smoke", "combi", "heat", "co", "water", "temperature"):
            uit.append({"id": "xsense:" + str(m["id"]), "naam": m["naam"], "groep": "Rookmelders (X-Sense)",
                        "soort": m.get("soortnaam") or "Melder"})
    if (s.get("weer") or {}).get("temp") is not None:
        uit.append({"id": "buitentemp", "naam": "Buiten", "groep": "Sensoren", "soort": "Temperatuur"})
    return uit


class Brug:
    def __init__(self, cfg, motor, staat):
        self.cfg, self.motor, self.staat = cfg, motor, staat
        self.driver = None
        self.bridge = None
        self.acc = {}                   # apparaat-id → accessoire
        self.fout = ""
        self.slot = asyncio.Lock()
        self.taak = None
        self.rust = {}                  # apparaat-id → tijd tot wanneer niet terugzetten
        self.camera_bron = lambda cid: None   # door main ingevuld: cid → bron met beeld() en rtsp()
        self.sessie = lambda: None

    # ── instellingen ──
    @property
    def ik(self):
        return self.cfg.setdefault("homekit", {"aan": False, "apparaten": []})

    def _code(self):
        try:
            with open(CODE, encoding="utf-8") as f:
                d = json.load(f)
            if re.fullmatch(r"\d{3}-\d{2}-\d{3}", d.get("pin", "")) and re.fullmatch(r"[0-9A-Z]{4}", d.get("setup_id", "")):
                return d
        except (OSError, ValueError):
            pass
        verboden = {"000-00-000", "111-11-111", "222-22-222", "333-33-333", "444-44-444", "555-55-555", "666-66-666",
                    "777-77-777", "888-88-888", "999-99-999", "123-45-678", "876-54-321"}
        while True:
            c = "".join(random.SystemRandom().choice(string.digits) for _ in range(8))
            pin = f"{c[:3]}-{c[3:5]}-{c[5:]}"
            if pin not in verboden:
                break
        d = {"pin": pin, "setup_id": "".join(random.SystemRandom().choice(string.digits + string.ascii_uppercase) for _ in range(4))}
        os.makedirs(DATA, exist_ok=True)
        with open(CODE, "w", encoding="utf-8") as f:
            json.dump(d, f)
        return d

    # ── starten en stoppen ──
    async def herstarten(self):
        async with self.slot:
            await self._stop()
            if self.ik.get("aan"):
                try:
                    await self._start()
                    self.fout = ""
                except Exception as e:                                    # noqa: BLE001 – in de instellingen tonen
                    log.warning("HomeKit starten: %s", e)
                    self.fout = str(e)[:200]
                    await self._stop()

    async def _stop(self):
        if self.taak:
            self.taak.cancel()
            self.taak = None
        if self.driver:
            try:
                await self.driver.async_stop()
            except Exception as e:                                        # noqa: BLE001
                log.warning("HomeKit stoppen: %s", e)
        self.driver, self.bridge, self.acc = None, None, {}

    async def _start(self):
        from pyhap.accessory import Bridge
        from pyhap.accessory_driver import AccessoryDriver
        code = self._code()
        drv = AccessoryDriver(port=POORT, persist_file=STAAT, pincode=code["pin"].encode(), loop=asyncio.get_running_loop())
        drv.state.setup_id = code["setup_id"]
        br = Bridge(drv, "Wandpaneel")
        br.setup_message = lambda: None                                   # koppelcode niet in het logboek
        br.set_info_service(manufacturer="Wandpaneel", model="Brug", serial_number="wandpaneel")
        s = self.staat()
        bekend = {a["id"]: a for a in apparaten(s, self.motor)}
        gekozen = []
        for aid in self.ik.get("apparaten") or []:                       # oude X-Sense-id zonder basisstation: alle melders met dat nummer
            if aid.startswith("xsense:") and aid not in bekend and "-" not in aid:
                gekozen += [k for k in bekend if k.startswith("xsense:") and k.endswith("-" + aid[7:])]
            else:
                gekozen.append(aid)
        gekozen = list(dict.fromkeys(gekozen))
        if gekozen != (self.ik.get("apparaten") or []) and any(k.startswith("xsense:") and "-" in k for k in bekend):
            self.ik["apparaten"] = gekozen                                 # omgezet: zo bewaren
            try:
                from . import config
                config.opslaan(self.cfg)
            except Exception:                                              # noqa: BLE001
                pass
        for aid in gekozen:
            if aid in self.acc:
                continue
            if aid.startswith(EIGEN) and not self.ik.get("hue_tado"):
                continue
            a = bekend.get(aid)
            if not a:
                continue
            acc = self._maak(drv, a, s)
            if acc:
                br.add_accessory(acc)
                self.acc[aid] = acc
        drv.add_accessory(br)
        self.driver, self.bridge = drv, br
        await drv.async_start()
        self._bijwerken(s)
        self.taak = asyncio.create_task(self._lus())
        log.info("HomeKit-brug gestart met %d apparaten", len(self.acc))

    async def _lus(self):
        while True:
            await asyncio.sleep(3)
            try:
                self._bijwerken(self.staat())
            except Exception as e:                                        # noqa: BLE001 – volgende ronde opnieuw
                log.debug("HomeKit bijwerken: %s", e)

    # ── status voor de instellingen ──
    def status(self):
        d = self.driver
        uit = {"aan": bool(self.ik.get("aan")), "draait": d is not None, "fout": self.fout,
               "gekoppeld": bool(d and d.state.paired), "apparaten": self.ik.get("apparaten") or [],
               "hue_tado": bool(self.ik.get("hue_tado"))}
        if d and not d.state.paired:
            uit["code"] = d.state.pincode.decode()
            try:
                import segno
                uit["qr"] = segno.make(self._uri(), error="m").svg_inline(scale=5, border=2, dark="#000", light="#fff")
            except Exception as e:                                        # noqa: BLE001 – dan alleen de code
                log.debug("HomeKit QR: %s", e)
        return uit

    def _uri(self):
        """Setup-URI voor de QR-code (X-HM://), zoals HAP-python hem maakt maar zonder de base36-bibliotheek."""
        st = self.driver.state
        n = (((2 << 4) | 2) << 27) | (int(st.pincode.replace(b"-", b"")) & 0x7FFFFFFF)   # categorie brug, vlag IP
        tekens, s = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", ""
        while n:
            n, r = divmod(n, 36)
            s = tekens[r] + s
        return "X-HM://" + s.rjust(9, "0") + st.setup_id

    async def ontkoppelen(self):
        """Alle koppelingen vergeten en met een nieuwe code opnieuw beginnen (brug weg uit Apple Woning)."""
        async with self.slot:
            await self._stop()
            for p in (STAAT, CODE):
                try:
                    os.remove(p)
                except OSError:
                    pass
        await self.herstarten()

    # ── accessoires ──
    def _actie(self, aid, actie):
        self.rust[aid] = time.time() + RUST

        async def doen():
            try:
                await self.motor.acties([actie], "Apple Woning")
            except Exception as e:                                        # noqa: BLE001
                log.warning("HomeKit-actie %s: %s", aid, e)
        asyncio.get_running_loop().create_task(doen())

    def _volume(self, aid, doel, v):
        """Alleen het volume (zonder afspelen of pauzeren)."""
        self.rust[aid] = time.time() + RUST

        async def doen():
            try:
                bron = self.motor.ctx["speler_bron"](doel)
                if bron:
                    await bron.bedienen(self.motor.ctx["verzamelaar"].sessie, doel, "volume", max(0, min(100, v)))
            except Exception as e:                                        # noqa: BLE001
                log.warning("HomeKit-volume %s: %s", aid, e)
        asyncio.get_running_loop().create_task(doen())

    def _maak(self, drv, a, s):
        from pyhap.accessory import Accessory
        from pyhap import const
        soort, _, doel = a["id"].partition(":")
        if soort == "camera":
            return _camera(self, drv, a, doel)
        acc = Accessory(drv, _naam(a["naam"]), aid=_aid(a["id"]))
        acc.set_info_service(manufacturer="Wandpaneel", model=a["soort"][:60], serial_number=a["id"][:60])
        acc.chars = {}
        aid = a["id"]
        if soort == "stekker":
            acc.category = const.CATEGORY_OUTLET
            sv = acc.add_preload_service("Outlet")
            acc.chars["aan"] = sv.configure_char("On", setter_callback=lambda v: self._actie(aid, {"soort": "stekker", "doel": doel, "aan": bool(v)}))
            acc.chars["gebruik"] = sv.configure_char("OutletInUse")
        elif soort in ("lamp", "groep"):
            acc.category = const.CATEGORY_LIGHTBULB
            sv = acc.add_preload_service("Lightbulb", chars=["Brightness"])
            hid = f"{soort}:{doel}"
            acc.chars["aan"] = sv.configure_char("On", setter_callback=lambda v: self._actie(aid, {"soort": "hue", "doel": hid, "aan": bool(v)}))
            acc.chars["bri"] = sv.configure_char("Brightness", setter_callback=lambda v: self._actie(
                aid, {"soort": "hue", "doel": hid, "aan": v > 0, "bri": max(1, min(254, round(v * 2.54)))}))
        elif soort == "knop":
            acc.category = const.CATEGORY_PROGRAMMABLE_SWITCH
            x = next((x for x in (s.get("hue") or {}).get("schakelaars") or [] if str(x["id"]) == doel), {})
            n = max(1, min(4, int(x.get("knoppen") or 1)))
            if n > 1:
                acc.add_preload_service("ServiceLabel").configure_char("ServiceLabelNamespace", value=1)
            for k in range(1, n + 1):
                sv = acc.add_preload_service("StatelessProgrammableSwitch", chars=["ServiceLabelIndex"], unique_id=k)
                sv.configure_char("ServiceLabelIndex", value=k)
                acc.chars[f"k{k}"] = sv.configure_char("ProgrammableSwitchEvent", valid_values={"SinglePress": 0, "LongPress": 2})
            acc.tellers = dict((s.get("hue") or {}).get("tellers") or {})
        elif soort == "muziek":
            acc.category = const.CATEGORY_SPEAKER
            sv = acc.add_preload_service("Switch")
            acc.chars["aan"] = sv.configure_char("On", setter_callback=lambda v: self._actie(
                aid, {"soort": "muziek", "doel": doel, "actie": "play" if v else "pause"}))
            vs = acc.add_preload_service("Fan", chars=["RotationSpeed"])        # volume als schuif (zoals homebridge-zp)
            acc.chars["vol_aan"] = vs.configure_char("On", setter_callback=lambda v: self._actie(
                aid, {"soort": "muziek", "doel": doel, "actie": "play" if v else "pause"}))
            acc.chars["vol"] = vs.configure_char("RotationSpeed", setter_callback=lambda v: self._volume(aid, doel, int(v)))
        elif soort == "jablotron":
            acc.category = const.CATEGORY_SWITCH
            sv = acc.add_preload_service("Switch")
            acc.chars["aan"] = sv.configure_char("On", setter_callback=lambda v: self._actie(aid, {"soort": "jablotron", "doel": doel, "aan": bool(v)}))
        elif soort == "scene":
            acc.category = const.CATEGORY_SWITCH
            sv = acc.add_preload_service("Switch")
            sc = next((x for x in s.get("scenes") or [] if x["id"] == doel), {})
            if sc.get("type") == "schakelaar":
                acc.chars["aan"] = sv.configure_char("On", setter_callback=lambda v: self._actie(aid, {"soort": "scene", "doel": doel}))
            else:                                                         # knop: uitvoeren en na een tel weer uit
                def druk(v, c=None):
                    if v:
                        self._actie(aid, {"soort": "scene", "doel": doel})
                        asyncio.get_running_loop().call_later(1, lambda: acc.chars["aan"].set_value(False))
                acc.chars["aan"] = sv.configure_char("On", setter_callback=druk)
                acc.knop = True
        elif soort in ("tado", "adax"):
            acc.category = const.CATEGORY_THERMOSTAT
            sv = acc.add_preload_service("Thermostat")
            sv.configure_char("TemperatureDisplayUnits", value=0)
            acc.chars["nu"] = sv.configure_char("CurrentTemperature")
            acc.chars["doel"] = sv.configure_char("TargetTemperature", properties={"minValue": 5, "maxValue": 30, "minStep": 0.5},
                                                  setter_callback=lambda v: self._actie(aid, {"soort": soort, "doel": doel, "stand": "temp", "temp": float(v)}))
            acc.chars["stand"] = sv.configure_char("CurrentHeatingCoolingState")
            acc.chars["wil"] = sv.configure_char(
                "TargetHeatingCoolingState", valid_values={"Off": 0, "Heat": 1},
                setter_callback=lambda v: self._actie(aid, {"soort": soort, "doel": doel,
                                                            "stand": "uit" if not v else ("schema" if soort == "tado" else "aan")}))
        elif soort in ("bezig", "kat"):
            acc.category = const.CATEGORY_SENSOR
            sv = acc.add_preload_service("OccupancySensor")
            acc.chars["ja"] = sv.configure_char("OccupancyDetected")
        elif soort == "xsense":
            acc.category = const.CATEGORY_SENSOR
            m = next((x for x in (s.get("xsense") or {}).get("melders") or [] if str(x["id"]) == doel), {})
            dienst, kar = {"co": ("CarbonMonoxideSensor", "CarbonMonoxideDetected"), "water": ("LeakSensor", "LeakDetected"),
                           "temperature": ("TemperatureSensor", "CurrentTemperature")}.get(m.get("soort"), ("SmokeSensor", "SmokeDetected"))
            sv = acc.add_preload_service(dienst, chars=["StatusLowBattery"])
            acc.chars["alarm" if dienst != "TemperatureSensor" else "temp"] = sv.configure_char(kar)
            acc.chars["bat"] = sv.configure_char("StatusLowBattery")
            if dienst == "TemperatureSensor":
                acc.chars["vocht"] = acc.add_preload_service("HumiditySensor").configure_char("CurrentRelativeHumidity")
        elif a["id"] == "buitentemp":
            acc.category = const.CATEGORY_SENSOR
            sv = acc.add_preload_service("TemperatureSensor")
            acc.chars["temp"] = sv.configure_char("CurrentTemperature", properties={"minValue": -50, "maxValue": 60})
        else:
            return None
        return acc

    def _bijwerken(self, s):
        nu = time.time()
        meters = {m["id"]: m for m in s.get("meters") or []}
        hue = s.get("hue") or {}
        kamers = {str(k["id"]): k for k in hue.get("kamers") or []}
        lampen = {str(l["id"]): l for k in hue.get("kamers") or [] for l in k.get("lampen") or []}
        jab = {x["id"]: x for x in (s.get("jablotron") or {}).get("schakelaars") or []}
        scenes = {x["id"]: x for x in s.get("scenes") or []}
        tado = {str(z["id"]): z for z in (s.get("tado") or {}).get("zones") or []}
        adax = {str(k["id"]): k for k in (s.get("adax") or {}).get("kamers") or []}
        dieren = {str(d["id"]): d for d in (s.get("surepet") or {}).get("dieren") or []}
        melders = {str(m["id"]): m for m in (s.get("xsense") or {}).get("melders") or []}

        def zet(acc, k, v):
            c = acc.chars.get(k)
            if c is not None and v is not None and c.value != v:
                c.set_value(v)

        for aid, acc in self.acc.items():
            if self.rust.get(aid, 0) > nu:
                continue
            soort, _, doel = aid.partition(":")
            if soort == "stekker" and doel in meters:
                m = meters[doel]
                zet(acc, "aan", bool(m.get("aan")) if m.get("aan") is not None else None)
                zet(acc, "gebruik", bool((m.get("w") or 0) > 5))
            elif soort == "lamp" and doel in lampen:
                l = lampen[doel]
                zet(acc, "aan", bool(l.get("aan")))
                if l.get("bri"):
                    zet(acc, "bri", max(1, round(l["bri"] / 2.54)))
            elif soort == "groep" and doel in kamers:
                k = kamers[doel]
                zet(acc, "aan", bool(k.get("aan")))
                if k.get("bri"):
                    zet(acc, "bri", max(1, round(k["bri"] / 2.54)))
            elif soort == "knop":
                tellers = hue.get("tellers") or {}
                for k in range(1, 5):
                    c = acc.chars.get(f"k{k}")
                    if c is None:
                        continue
                    for druk, ev in (("kort", 0), ("lang", 2)):
                        sl = f"{doel}:{k}:{druk}"
                        if tellers.get(sl, 0) > acc.tellers.get(sl, 0):
                            c.set_value(ev)
                        acc.tellers[sl] = tellers.get(sl, 0)
            elif soort == "muziek":
                x = next((x for x in s.get("sonos") or [] if str(x.get("id")) == doel), None)
                if x:
                    zet(acc, "aan", bool(x.get("speelt")))
                    zet(acc, "vol_aan", bool(x.get("speelt")))
                    if x.get("volume") is not None:
                        zet(acc, "vol", max(0, min(100, int(x["volume"]))))
            elif soort == "jablotron" and doel in jab:
                zet(acc, "aan", bool(jab[doel].get("aan")) if jab[doel].get("aan") is not None else None)
            elif soort == "scene" and doel in scenes and scenes[doel].get("aan") is not None:
                zet(acc, "aan", bool(scenes[doel]["aan"]))
            elif soort in ("tado", "adax"):
                z = (tado if soort == "tado" else adax).get(doel)
                if z:
                    if z.get("temp") is not None:
                        zet(acc, "nu", round(float(z["temp"]), 1))
                    if z.get("doel") is not None:
                        zet(acc, "doel", max(5.0, min(30.0, round(float(z["doel"]) * 2) / 2)))
                    zet(acc, "wil", 1 if z.get("aan") else 0)
                    zet(acc, "stand", 1 if (z.get("verwarmt") or 0) > 0 or (soort == "adax" and z.get("aan")) else 0)
            elif soort == "bezig":
                zet(acc, "ja", 1 if (self.motor.apparaat.get(doel) or {}).get("start") else 0)
            elif soort == "kat" and doel in dieren:
                zet(acc, "ja", 1 if dieren[doel].get("binnen") else 0)
            elif soort == "xsense" and doel in melders:
                m = melders[doel]
                zet(acc, "alarm", 1 if m.get("alarm") else 0)
                zet(acc, "bat", 1 if m.get("batterij") is not None and m["batterij"] <= 34 else 0)
                if m.get("temp") is not None:
                    zet(acc, "temp", round(float(m["temp"]), 1))
                if m.get("vocht") is not None:
                    zet(acc, "vocht", max(0, min(100, round(float(m["vocht"])))))
            elif aid == "buitentemp":
                t = (s.get("weer") or {}).get("temp")
                if t is not None:
                    zet(acc, "temp", round(float(t), 1))


# ── camera's: momentopname via het paneel, live beeld met ffmpeg (RTSP → H.264 over SRTP) ──
PROFIEL = {0: "baseline", 1: "main", 2: "high"}


def _camera(brug, drv, a, cid):
    from pyhap import camera as hc

    class PaneelCamera(hc.Camera):
        async def async_get_snapshot(self, info):
            bron = brug.camera_bron(cid)
            if not bron:
                raise RuntimeError("camera's staan uit")
            return await bron.beeld(brug.sessie(), cid, max_leeftijd=5)

        async def start_stream(self, session_info, c):
            try:
                self._validate_stream_config(c)
                bron = brug.camera_bron(cid)
                url = await bron.rtsp(brug.sessie(), cid)
            except Exception as e:                                        # noqa: BLE001
                log.warning("HomeKit-camera %s: %s", a["naam"], e)
                return False
            fps, br = int(c.get("fps") or 30), int(c.get("v_max_bitrate") or 1000)
            cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-rtsp_transport", "tcp", "-i", url,
                   "-map", "0:v:0", "-an", "-c:v", "libx264", "-preset", "ultrafast", "-tune", "zerolatency",
                   "-pix_fmt", "yuv420p", "-profile:v", PROFIEL.get(c.get("v_profile_id"), "main"),
                   "-r", str(fps), "-g", str(fps * 2), "-b:v", f"{br}k", "-maxrate", f"{br}k", "-bufsize", f"{br * 2}k",
                   "-vf", f"scale={int(c['width'])}:{int(c['height'])}:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2",
                   "-payload_type", str(c.get("v_payload_type") or 99), "-ssrc", str(c["v_ssrc"]), "-f", "rtp",
                   "-srtp_out_suite", "AES_CM_128_HMAC_SHA1_80", "-srtp_out_params", c["v_srtp_key"],
                   f"srtp://{c['address']}:{c['v_port']}?rtcpport={c['v_port']}&localrtcpport={c['v_port']}&pkt_size={int(c.get('v_max_mtu') or 1316)}"]
            try:
                session_info["process"] = await asyncio.create_subprocess_exec(
                    *cmd, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
            except Exception as e:                                        # noqa: BLE001 – bv. ffmpeg ontbreekt
                log.warning("HomeKit-camera %s: ffmpeg starten: %s", a["naam"], e)
                return False
            return True

    p, l = hc.VIDEO_CODEC_PARAM_PROFILE_ID_TYPES, hc.VIDEO_CODEC_PARAM_LEVEL_TYPES
    opties = {
        "video": {"codec": {"profiles": [p["BASELINE"], p["MAIN"], p["HIGH"]], "levels": [l["TYPE3_1"], l["TYPE3_2"], l["TYPE4_0"]]},
                  "resolutions": [[1920, 1080, 30], [1280, 720, 30], [1024, 576, 30], [640, 360, 30], [480, 270, 30],
                                  [320, 240, 15], [320, 180, 15]]},
        "audio": {"codecs": [{"type": "OPUS", "samplerate": 24}, {"type": "AAC-eld", "samplerate": 16}]},
        "srtp": True, "address": drv.state.address, "stream_count": 2,
    }
    acc = PaneelCamera(opties, drv, _naam(a["naam"]), aid=_aid(a["id"]))
    acc.set_info_service(manufacturer="Wandpaneel", model="Camera", serial_number=a["id"][:60])
    acc.chars = {}
    return acc