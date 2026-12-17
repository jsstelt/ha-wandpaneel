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
            uit.append({"id": "stekker:" + m["id"], "naam": m["naam"], "groep": "Stekkers", "soort": "Stopcontact"})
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
        for aid in self.ik.get("apparaten") or []:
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
               "gekoppeld": bool(d and d.state.paired), "apparaten": self.ik.get("apparaten") or []}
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

    def _maak(self, drv, a, s):
        from pyhap.accessory import Accessory
        from pyhap import const
        soort, _, doel = a["id"].partition(":")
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
