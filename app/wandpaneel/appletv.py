"""Apple TV lokaal via het netwerk (bibliotheek pyatv): wat er speelt (app, titel, hoes), aan/uit en bediening.

Koppelen gaat één keer per protocol: AirPlay (voor wat er speelt) en Companion (apps, aan/uit, volume). De Apple TV
toont dan een code van vier cijfers op het scherm; die vul je in bij Instellingen. De sleutels blijven op de server.
Config (bronnen.appletv): {"aan", "host", "naam", "sleutels": {"airplay": ..., "companion": ...}}.
"""
import asyncio
import hashlib
import logging
import time

from .bronnen import Bron

log = logging.getLogger("wandpaneel.appletv")
TOETSEN = {"play_pause", "next", "previous", "up", "down", "left", "right", "select", "menu", "home",
           "volume_up", "volume_down"}


async def zoeken(timeout=5):
    """Apple TV's op het netwerk: [{"host", "naam", "model"}] (geen HomePods, Macs of AirPlay-speakers)."""
    import pyatv
    uit = []
    for c in await pyatv.scan(asyncio.get_running_loop(), timeout=timeout):
        model = c.device_info.model_str or ""
        if "Apple TV" in model:
            uit.append({"host": str(c.address), "naam": c.name, "model": model})
    return uit


async def _conf(host):
    import pyatv
    lijst = await pyatv.scan(asyncio.get_running_loop(), hosts=[host], timeout=6)
    if not lijst:
        raise RuntimeError(f"geen Apple TV gevonden op {host}")
    return lijst[0]


class Koppelen:
    """Eén koppeling: begin() laat de code op de tv zien, pin(code) maakt hem af en geeft de sleutel."""

    def __init__(self, host, protocol):
        self.host, self.protocol, self.p = host, protocol, None

    async def begin(self):
        import pyatv
        from pyatv.const import Protocol
        conf = await _conf(self.host)
        self.p = await pyatv.pair(conf, getattr(Protocol, self.protocol), asyncio.get_running_loop(), name="Wandpaneel")
        await self.p.begin()

    async def pin(self, code):
        try:
            self.p.pin(int(str(code).strip()))
            await self.p.finish()
            if not self.p.has_paired:
                raise RuntimeError("de code klopt niet")
            return self.p.service.credentials
        finally:
            await self.p.close()


class AppleTV(Bron):
    naam = "appletv"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 5
        self.atv = None
        self.verbinden_na = 0
        self.hoes = None                                   # (sleutel, jpeg-bytes)
        self.apps = []

    async def _verbinden(self):
        import pyatv
        from pyatv.const import Protocol
        conf = await _conf(self.cfg["host"])
        sl = self.cfg.get("sleutels") or {}
        for naam, prot in (("airplay", Protocol.AirPlay), ("companion", Protocol.Companion)):
            if sl.get(naam):
                conf.set_credentials(prot, sl[naam])
        self.atv = await pyatv.connect(conf, asyncio.get_running_loop())
        self.atv.listener = self
        try:
            self.apps = sorted(({"id": a.identifier, "naam": a.name} for a in await self.atv.apps.app_list()),
                               key=lambda a: a["naam"].lower())
        except Exception as e:                            # noqa: BLE001 – zonder Companion geen lijst
            log.info("geen app-lijst: %s", e)

    # pyatv-listener: verbinding weg → opnieuw verbinden bij de volgende ronde
    def connection_lost(self, exception):
        self.atv = None

    def connection_closed(self):
        self.atv = None

    async def ophalen(self, sessie):
        if not self.cfg.get("host"):
            raise RuntimeError("kies de Apple TV bij Instellingen")
        if not (self.cfg.get("sleutels") or {}).get("airplay"):
            raise RuntimeError("koppel de Apple TV bij Instellingen (code op het tv-scherm)")
        if self.atv is None:
            if time.time() < self.verbinden_na:
                raise RuntimeError(self.fout or "verbinden…")
            self.verbinden_na = time.time() + 30
            await self._verbinden()
        a = self.atv
        try:
            from pyatv.const import DeviceState, PowerState
            aan = None
            try:
                aan = a.power.power_state == PowerState.On
            except Exception:                              # noqa: BLE001
                pass
            p = await a.metadata.playing()
            app = None
            try:
                app = a.metadata.app.name if a.metadata.app else None
            except Exception:                              # noqa: BLE001
                pass
            stand = {DeviceState.Playing: "speelt", DeviceState.Paused: "gepauzeerd", DeviceState.Loading: "laden",
                     DeviceState.Seeking: "speelt"}.get(p.device_state, "")
            hoes = None
            if p.title and stand:
                sleutel = hashlib.sha1(f"{app}|{p.title}|{p.artist}|{p.album}".encode()).hexdigest()[:12]
                if not self.hoes or self.hoes[0] != sleutel:
                    try:
                        art = await a.metadata.artwork(width=400)
                        self.hoes = (sleutel, art.bytes if art and art.bytes else None)
                    except Exception:                      # noqa: BLE001
                        self.hoes = (sleutel, None)
                hoes = sleutel if self.hoes[1] else None
            return {"naam": self.cfg.get("naam") or a.device_info.model_str or "Apple TV", "aan": aan, "app": app,
                    "stand": stand, "titel": p.title, "artiest": p.artist, "album": p.album, "serie": p.series_name,
                    "seizoen": p.season_number, "aflevering": p.episode_number,
                    "positie": p.position, "duur": p.total_time, "hoes": hoes, "apps": self.apps,
                    "companion": bool((self.cfg.get("sleutels") or {}).get("companion"))}
        except Exception:
            self.stop()
            raise

    async def bedienen(self, actie, waarde=None):
        if self.atv is None:
            raise RuntimeError("geen verbinding met de Apple TV")
        a = self.atv
        if actie == "aan":
            await a.power.turn_on()
        elif actie == "uit":
            await a.power.turn_off()
        elif actie == "app":
            await a.apps.launch_app(str(waarde))
        elif actie == "toets" and waarde in TOETSEN:
            await getattr(a.audio if waarde.startswith("volume") else a.remote_control, waarde)()
        else:
            raise KeyError(actie)

    async def sluiten(self):
        self.stop()

    def stop(self):
        if self.atv is not None:
            try:
                self.atv.close()
            except Exception:                              # noqa: BLE001
                pass
        self.atv = None
