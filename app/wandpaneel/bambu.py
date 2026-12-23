"""Bambu Lab-printer (P1/A1/X1) lokaal via het eigen netwerk: MQTT over TLS (poort 8883) en de camera (poort 6000).

Inloggen met gebruiker "bblp" en de toegangscode van het printerscherm (Instellingen → WLAN → Access Code).
Het serienummer en IP-adres vindt het paneel zelf via SSDP (de printer meldt zich elke paar seconden op UDP 2021).
Alleen lezen: status, voortgang, temperaturen, AMS en het camerabeeld. Het paneel stuurt geen printopdrachten.
Config (bronnen.bambu): {"aan", "host", "serie", "toegangscode"}.
"""
import asyncio
import json
import logging
import socket
import ssl
import struct
import time

from .bronnen import Bron

log = logging.getLogger("wandpaneel.bambu")
STATUS = {"IDLE": "Klaar voor gebruik", "PREPARE": "Voorbereiden", "RUNNING": "Printen", "PAUSE": "Gepauzeerd",
          "FINISH": "Print klaar", "FAILED": "Print mislukt", "SLICING": "Voorbereiden"}


def _tls():
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE                       # de printer heeft een eigen, niet-openbaar certificaat
    return ctx


def zoeken(wacht=8):
    """Bambu-printers op het netwerk via SSDP: [{"host", "serie", "model", "naam"}]."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    uit = {}
    try:
        s.bind(("", 2021))
        s.settimeout(1)
        eind = time.time() + wacht
        while time.time() < eind:
            try:
                d, a = s.recvfrom(4096)
            except socket.timeout:
                continue
            kop = {}
            for r in d.decode(errors="ignore").splitlines():
                if ":" in r:
                    k, v = r.split(":", 1)
                    kop[k.strip().lower()] = v.strip()
            if "devmodel.bambu.com" in kop:
                uit[a[0]] = {"host": kop.get("location") or a[0], "serie": kop.get("usn", ""),
                             "model": kop.get("devmodel.bambu.com"), "naam": kop.get("devname.bambu.com") or "Bambu Lab"}
    finally:
        s.close()
    return list(uit.values())


class Bambu(Bron):
    naam = "bambu"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 10
        self.staat = {}                                    # samengevoegde "print"-gegevens van de printer
        self.taak = None
        self.laatst = 0                                    # tijd van het laatste bericht
        self.fout = None
        self.naam_printer = None
        self.vorige_code = None                            # om het moment van klaar/mislukt zelf te zien
        self.klaar_tijd = None                             # epoch waarop een print (die we zagen lopen) klaar of mislukt was
        self.klaar_foto = None                             # camerabeeld kort na klaar/mislukt (voor bij de melding)

    async def _vinden(self):
        if self.cfg.get("host") and self.cfg.get("serie"):
            if self.naam_printer is None:                  # naam (bv. "Bambu P1S") eenmalig via SSDP, mag mislukken
                self.naam_printer = ""
                try:
                    gevonden = await asyncio.get_running_loop().run_in_executor(None, zoeken, 6)
                    self.naam_printer = next((p["naam"] for p in gevonden if p["host"] == self.cfg["host"]), "")
                except Exception:                          # noqa: BLE001
                    pass
            return
        gevonden = await asyncio.get_running_loop().run_in_executor(None, zoeken, 8)
        p = next((x for x in gevonden if not self.cfg.get("host") or x["host"] == self.cfg["host"]), None)
        if not p:
            raise RuntimeError("geen Bambu Lab-printer gevonden op het netwerk; vul het IP-adres en serienummer in")
        self.cfg.setdefault("host", "")
        self.cfg["host"] = self.cfg["host"] or p["host"]
        self.cfg["serie"] = self.cfg.get("serie") or p["serie"]
        self.naam_printer = p["naam"]

    async def _verbinden(self):
        import aiomqtt
        serie = self.cfg["serie"]
        while True:
            try:
                async with aiomqtt.Client(self.cfg["host"], port=8883, username="bblp", password=self.cfg["toegangscode"],
                                          tls_context=_tls(), keepalive=30, timeout=15) as c:
                    await c.subscribe(f"device/{serie}/report")
                    # eenmaal alles opvragen; daarna stuurt de printer alleen wijzigingen
                    await c.publish(f"device/{serie}/request", json.dumps({"pushing": {"sequence_id": "0", "command": "pushall"}}))
                    self.fout = None
                    async for bericht in c.messages:
                        try:
                            d = json.loads(bericht.payload)
                        except ValueError:
                            continue
                        p = d.get("print")
                        if isinstance(p, dict):
                            self.staat.update(p)
                            self.laatst = time.time()
            except asyncio.CancelledError:
                raise
            except Exception as e:                       # noqa: BLE001
                t = str(e)
                self.fout = ("de toegangscode wordt geweigerd – kijk op het printerscherm bij WLAN → Access Code"
                             if "auth" in t.lower() or "not authorized" in t.lower() or "code:5" in t.lower() or "code:4" in t.lower() else t[:200])
                await asyncio.sleep(30)

    async def ophalen(self, sessie):
        if not self.cfg.get("toegangscode"):
            raise RuntimeError("vul de toegangscode van de printer in (printerscherm → Instellingen → WLAN → Access Code)")
        await self._vinden()
        if self.taak is None or self.taak.done():
            self.taak = asyncio.create_task(self._verbinden())
        if self.fout and time.time() - self.laatst > 120:
            raise RuntimeError(self.fout)
        if not self.staat:
            return {"wacht": True}
        s = self.staat
        code = str(s.get("gcode_state") or "").upper()
        # alleen een melding als de printer hier van printen naar klaar/mislukt ging (niet als hij al uren op klaar staat)
        if code in ("FINISH", "FAILED") and self.vorige_code in ("RUNNING", "PAUSE", "PREPARE", "SLICING"):
            self.klaar_tijd = int(time.time())
            self.klaar_foto = None
            asyncio.create_task(self._klaar_foto(self.klaar_tijd))
        elif code not in ("FINISH", "FAILED"):
            self.klaar_tijd = None
        if code:
            self.vorige_code = code
        trays = []
        for ams in ((s.get("ams") or {}).get("ams") or []):
            for tr in ams.get("tray") or []:
                if tr.get("tray_type"):
                    trays.append({"soort": tr.get("tray_type"), "kleur": "#" + str(tr.get("tray_color") or "888888FF")[:6],
                                  "rest": tr.get("remain") if isinstance(tr.get("remain"), int) and tr.get("remain") >= 0 else None,
                                  "actief": str(tr.get("id")) == str((s.get("ams") or {}).get("tray_now")) and ams.get("id") in ("0", 0)})
        return {
            "naam": self.naam_printer or "3D-printer", "code": code, "toestand": STATUS.get(code, code.title() or "Onbekend"),
            "bestand": (s.get("subtask_name") or s.get("gcode_file") or "").removesuffix(".gcode").removesuffix(".3mf"),
            "procent": s.get("mc_percent"), "rest_min": s.get("mc_remaining_time"),
            "laag": s.get("layer_num"), "lagen": s.get("total_layer_num"),
            "spuitkop": s.get("nozzle_temper"), "spuitkop_doel": s.get("nozzle_target_temper"),
            "bed": s.get("bed_temper"), "bed_doel": s.get("bed_target_temper"),
            "printfout": s.get("print_error") or 0, "klaar_tijd": self.klaar_tijd, "klaar_foto": bool(self.klaar_foto),
            "ams": trays, "bijgewerkt": int(self.laatst), "verbonden": time.time() - self.laatst < 300,
        }

    async def _klaar_foto(self, t):
        """Kort na het einde van een print een camerabeeld bewaren (de spuitkop is dan weg van het werkstuk)."""
        for wacht in (20, 40, 60):
            await asyncio.sleep(wacht)
            if self.klaar_tijd != t:
                return
            try:
                self.klaar_foto = await self.beeld()
                return
            except Exception as e:                       # noqa: BLE001 – nog een keer proberen
                log.info("geen beeld na print: %s", e)

    async def beeld(self):
        """Eén camerabeeld (JPEG) via poort 6000 (P1/A1): aanmelden met bblp + toegangscode, eerste frame lezen."""
        r, w = await asyncio.wait_for(asyncio.open_connection(self.cfg["host"], 6000, ssl=_tls()), 10)
        try:
            aanmelding = struct.pack("<IIII", 0x40, 0x3000, 0, 0) + b"bblp".ljust(32, b"\0") \
                + str(self.cfg["toegangscode"]).encode().ljust(32, b"\0")
            w.write(aanmelding)
            await w.drain()
            kop = await asyncio.wait_for(r.readexactly(16), 10)
            lengte = struct.unpack("<I", kop[:4])[0]
            if not 0 < lengte < 5_000_000:
                raise RuntimeError("onverwacht antwoord van de camera")
            data = await asyncio.wait_for(r.readexactly(lengte), 10)
            if not data.startswith(b"\xff\xd8"):
                raise RuntimeError("geen camerabeeld")
            return data
        finally:
            w.close()

    def stop(self):
        if self.taak:
            self.taak.cancel()
