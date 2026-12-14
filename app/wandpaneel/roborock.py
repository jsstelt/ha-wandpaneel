"""Roborock-stofzuigers via het Roborock-account (python-roborock).

Inloggen gaat met een code die Roborock naar je e-mail stuurt (Instellingen → Roborock). Het paneel bewaart daarna
alleen de sessie van het account (op de server), geen wachtwoord. De bibliotheek praat waar het kan lokaal met de
robot en anders via de Roborock-cloud (MQTT).
Config (bronnen.roborock): {"aan", "email", "sessie": UserData als dict, "base_url", "interval"}.
"""
import asyncio
import inspect
import logging
from pathlib import Path
import re
import time

from .bronnen import Bron

log = logging.getLogger("wandpaneel.roborock")
KAARTMAP = Path("/data")
FOTOMAP = KAARTMAP / "roborock-fotos"                   # obstakelfoto's per robot
FOTO_AANTAL = 8
OBSTAKEL = {"shoe": "Schoen", "shoes": "Schoen", "sock": "Sok", "socks": "Sok", "cable": "Kabel", "wire": "Kabel",
            "power strip": "Stekkerdoos", "pet waste": "Poep", "poop": "Poep", "feces": "Poep", "pet bowl": "Etensbak",
            "weighing scale": "Weegschaal", "scale": "Weegschaal", "rug": "Kleed", "carpet": "Kleed", "dustpan": "Blik",
            "fabric": "Stof", "clothes": "Kleding", "towel": "Handdoek", "toy": "Speelgoed", "pedestal": "Voet",
            "chair": "Stoel", "base": "Voet", "bin": "Prullenbak", "trash can": "Prullenbak", "fan": "Ventilator",
            "pet": "Huisdier", "cat": "Kat", "dog": "Hond", "dock": "Dock", "furniture": "Meubel"}


def _bijsnijden(png):
    """Lege rand rond de kaart weg (de kleur van de hoek) en die achtergrond doorzichtig: alle kaarten even groot."""
    try:
        import io
        from PIL import Image, ImageChops
        im = Image.open(io.BytesIO(png)).convert("RGBA")
        achter = im.getpixel((0, 0))
        verschil = ImageChops.difference(im, Image.new("RGBA", im.size, achter)).convert("L").point(lambda v: 255 if v > 8 else 0)
        vak = verschil.getbbox()
        if not vak:
            return png
        rand = 6
        vak = (max(0, vak[0] - rand), max(0, vak[1] - rand), min(im.width, vak[2] + rand), min(im.height, vak[3] + rand))
        im.putalpha(ImageChops.multiply(im.getchannel("A"), verschil))
        uit = io.BytesIO()
        im.crop(vak).save(uit, "PNG", optimize=True)
        return uit.getvalue()
    except Exception as e:                               # noqa: BLE001 – dan de kaart zoals hij is
        log.info("roborock kaart bijsnijden: %s", e)
        return png

TOESTAND = {
    "starting": "Start", "charger_disconnected": "Losgekoppeld", "idle": "Klaar", "remote_control_active": "Op afstand",
    "cleaning": "Zuigt", "returning_home": "Terug naar dock", "manual_mode": "Handmatig", "charging": "Laadt",
    "charging_problem": "Probleem met laden", "paused": "Gepauzeerd", "spot_cleaning": "Plekreiniging",
    "error": "Fout", "shutting_down": "Schakelt uit", "updating": "Update", "docking": "Dockt",
    "going_to_target": "Onderweg", "zoned_cleaning": "Zone reinigen", "segment_cleaning": "Kamer reinigen",
    "emptying_the_bin": "Leegt de bak", "washing_the_mop": "Wast de dweil", "going_to_wash_the_mop": "Naar het wassen",
    "charging_complete": "Opgeladen", "device_offline": "Offline", "in_call": "In gesprek", "mapping": "Maakt kaart",
    "egg_attack": "Bezig", "patrol": "Patrouille", "air_drying_stopping": "Droogt",
}
OPDRACHT = {"start": "APP_START", "pauze": "APP_PAUSE", "stop": "APP_STOP", "dock": "APP_CHARGE", "zoek": "FIND_ME"}


async def _waarde(v):
    return await v if inspect.isawaitable(v) else v


# ── inloggen (instellingen): code aanvragen en daarmee inloggen ──
async def code_aanvragen(email):
    from roborock.web_api import RoborockApiClient
    client = RoborockApiClient(username=email)
    try:
        await client.request_code_v4()
    except Exception:                                    # noqa: BLE001 – oudere accounts: oude route
        await client.request_code()
    return client


async def inloggen(client, code):
    try:
        ud = await client.code_login_v4(code)
    except Exception:                                    # noqa: BLE001
        ud = await client.code_login(code)
    return ud.as_dict(), await _waarde(client.base_url)


class Roborock(Bron):
    naam = "roborock"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = max(15, int(cfg.get("interval") or 30))
        self.beheer = None
        self.apparaten = {}                              # duid → RoborockDevice
        self.kaarten = {}                                # duid → (tijd, png-bytes)
        self.kaartpogingen = {}                          # duid → tijd van de laatste poging
        self.fotos = {}                                  # duid → [{id, wat, t}] obstakelfoto's, nieuwste eerst
        # laatst bekende kaarten van schijf: na een herstart staat de kaart er meteen weer
        for p in KAARTMAP.glob("roborock-kaart-*.png"):
            try:
                self.kaarten[p.stem.removeprefix("roborock-kaart-")] = (p.stat().st_mtime, _bijsnijden(p.read_bytes()))
            except OSError:
                pass
        self.slot = asyncio.Lock()

    async def _verbinden(self):
        if self.beheer:
            return
        if not self.cfg.get("sessie"):
            raise RuntimeError("nog niet ingelogd: vraag een code aan bij Instellingen → Roborock")
        from roborock.data import UserData
        from roborock.devices.device_manager import UserParams, create_device_manager
        params = UserParams(username=self.cfg.get("email", ""), user_data=UserData.from_dict(self.cfg["sessie"]),
                            base_url=self.cfg.get("base_url") or None)
        self.beheer = await create_device_manager(params)
        self.apparaten = {d.duid: d for d in await self.beheer.get_devices()}

    async def sluiten(self):
        if self.beheer:
            try:
                await self.beheer.close()
            except Exception:                            # noqa: BLE001
                pass
        self.beheer, self.apparaten = None, {}

    async def _kaart(self, duid, props, actief):
        """Kaart als PNG: tijdens het zuigen elke minuut, anders elke 10 minuten; mislukt het, na een minuut opnieuw."""
        oud, poging = self.kaarten.get(duid), self.kaartpogingen.get(duid, 0)
        if time.time() - poging < 60 or (oud and time.time() - oud[0] < (60 if actief else 600)):
            return
        self.kaartpogingen[duid] = time.time()
        mc = getattr(props, "map_content", None)
        if not mc:
            return
        try:
            await mc.refresh()
            png = getattr(mc, "image_content", None)
            if png:
                png = _bijsnijden(png)
                self.kaarten[duid] = (time.time(), png)
                try:
                    (KAARTMAP / f"roborock-kaart-{duid}.png").write_bytes(png)
                except OSError as e:
                    log.info("roborock kaart bewaren: %s", e)
        except Exception as e:                           # noqa: BLE001 – kaart is bijzaak; de laatst bekende blijft staan
            log.info("roborock kaart %s: %s", duid, e)
            return
        await self._fotos(duid, props, mc)

    async def _fotos(self, duid, props, mc):
        """Obstakelfoto's (robots met camera): de foto-namen staan in de kaart; nieuwe foto's ophalen en bewaren."""
        trait = getattr(props, "obstacle_photos", None)
        md = getattr(mc, "map_data", None)
        if not trait or not md:
            return
        obst = [o for o in (md.obstacles_with_photo or []) + (md.ignored_obstacles_with_photo or [])
                if getattr(o.details, "photo_name", None)]
        map_ = FOTOMAP / duid
        lijst = []
        for o in obst[-FOTO_AANTAL:]:
            fid = re.sub(r"[^A-Za-z0-9_.-]", "_", str(o.details.photo_name))[:80]
            pad = map_ / f"{fid}.jpg"
            if not pad.exists():
                try:
                    foto = await asyncio.wait_for(trait.get_photo(o.details.photo_name), 20)
                    map_.mkdir(parents=True, exist_ok=True)
                    pad.write_bytes(foto.image_content)
                except Exception as e:                   # noqa: BLE001 – volgende keer opnieuw
                    log.info("roborock foto %s: %s", fid, e)
                    continue
            oms = (o.details.description or "").strip()
            lijst.append({"id": fid, "wat": OBSTAKEL.get(oms.lower(), oms.capitalize() or "Obstakel"),
                          "t": int(pad.stat().st_mtime)})
        self.fotos[duid] = list(reversed(lijst))         # nieuwste eerst
        try:                                             # oude foto's (niet meer op de kaart) na 14 dagen weg
            for p in map_.glob("*.jpg"):
                if p.stat().st_mtime < time.time() - 14 * 86400:
                    p.unlink(missing_ok=True)
        except OSError:
            pass

    def foto(self, duid, fid):
        p = FOTOMAP / re.sub(r"[^A-Za-z0-9_-]", "", duid) / f"{re.sub(r'[^A-Za-z0-9_.-]', '_', fid)}.jpg"
        return p.read_bytes() if p.is_file() and ".." not in fid else None

    async def ophalen(self, sessie):
        async with self.slot:
            try:
                await self._verbinden()
            except Exception:
                await self.sluiten()
                raise
            lijst = []
            for duid, d in self.apparaten.items():
                props = d.v1_properties
                item = {"id": duid, "naam": d.name, "online": bool(d.is_connected),
                        "lokaal": bool(getattr(d, "is_local_connected", False))}
                k = self.kaarten.get(duid)                # laatst bekende kaart altijd meegeven
                item["kaart"] = int(k[0]) if k and k[1] else None
                if not props:
                    item["fout"] = "dit model wordt nog niet ondersteund"
                    lijst.append(item)
                    continue
                st = props.status
                try:
                    await st.refresh()
                except Exception as e:                   # noqa: BLE001
                    item["fout"] = str(e)[:120]
                    lijst.append(item)
                    continue
                naam = (st.state_name or "").lower()
                actief = bool(st.in_cleaning) or naam in ("cleaning", "segment_cleaning", "zoned_cleaning",
                                                          "spot_cleaning", "returning_home")
                fout = st.error_code_name if st.error_code else None
                item.update(toestand=TOESTAND.get(naam, naam.replace("_", " ").capitalize() or "–"), code=naam,
                            accu=st.battery, actief=actief, laadt=bool(st.is_battery_charging),
                            oppervlak=st.square_meter_clean_area, tijd=round((st.clean_time or 0) / 60),
                            zuigkracht=(st.fan_speed_name or "").replace("_", " ") or None,
                            fout=str(fout).replace("_", " ") if fout else None)
                await self._kaart(duid, props, actief)
                k = self.kaarten.get(duid)
                item["kaart"] = int(k[0]) if k and k[1] else None
                item["camera"] = getattr(props, "obstacle_photos", None) is not None
                item["fotos"] = self.fotos.get(duid, [])
                lijst.append(item)
        return {"stofzuigers": lijst}

    async def bedienen(self, duid, actie):
        if actie not in OPDRACHT:
            raise ValueError("onbekende opdracht")
        from roborock.roborock_typing import RoborockCommand
        async with self.slot:
            await self._verbinden()
            d = self.apparaten.get(duid)
            if not d or not d.v1_properties:
                raise KeyError(duid)
            await d.v1_properties.command.send(getattr(RoborockCommand, OPDRACHT[actie]))

    def kaart(self, duid):
        k = self.kaarten.get(duid)
        return k[1] if k else None
