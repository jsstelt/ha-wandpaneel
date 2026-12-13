"""Accu van de auto: Skoda (officiële Škoda Public API) en Volkswagen (Volkswagen ID-account), via CarConnectivity.

- Skoda: maak in de MyŠkoda-app (v8.16+) een API-sleutel en vul die met het VIN in. Geen wachtwoord nodig.
  Limiet: 20 aanvragen per uur per sleutel, daarom elke 5 minuten (minimum van de bibliotheek).
- Volkswagen: e-mail en wachtwoord van je Volkswagen ID (de We Connect / Volkswagen-app). Elke 10 minuten.
De bibliotheek haalt zelf op de achtergrond op; het paneel leest elke minuut de laatste stand.
Config (bronnen.auto): {"aan", "api_key", "vins", "email", "password"}.
"""
import asyncio
import logging
import os
from datetime import datetime
from enum import Enum

from .bronnen import Bron

log = logging.getLogger("wandpaneel.auto")
TOKENS = os.path.join(os.environ.get("WANDPANEEL_DATA", "/data"), "auto-tokens.json")
LADEN = {"charging": "Laadt", "ready_for_charging": "Klaar om te laden", "conservation": "Accu-onderhoud",
         "off": "Laadt niet", "error": "Fout bij laden", "discharging": "Ontlaadt"}


class _Fouten(logging.Handler):
    """Onthoudt de laatste fout van de bibliotheek (die meldt problemen alleen in het log)."""

    def __init__(self):
        super().__init__(logging.ERROR)
        self.laatste = None

    def emit(self, record):
        try:
            self.laatste = record.getMessage()[:300]
        except Exception:                                # noqa: BLE001
            pass


def _w(attr):
    """Waarde van een CarConnectivity-attribuut als iets wat in JSON past (of None)."""
    try:
        if attr is None or not attr.enabled:
            return None
        v = attr.value
    except Exception:                                    # noqa: BLE001
        return None
    if isinstance(v, Enum):
        return str(v.value).lower()
    if isinstance(v, datetime):
        return v.isoformat()
    if isinstance(v, float):
        return round(v, 1)
    return v


class Auto(Bron):
    naam = "auto"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 60
        self.cc = None
        self.fouten = _Fouten()
        logging.getLogger("carconnectivity").addHandler(self.fouten)

    def _config(self):
        con = []
        vins = [v.strip().upper() for v in str(self.cfg.get("vins") or "").replace(";", ",").split(",") if v.strip()]
        if self.cfg.get("api_key"):
            if not vins:
                raise RuntimeError("vul bij Skoda ook het VIN (chassisnummer) van de auto in")
            con.append({"type": "skoda", "config": {"api_key": self.cfg["api_key"], "vins": vins, "interval": 300}})
        if self.cfg.get("email") and self.cfg.get("password"):
            con.append({"type": "volkswagen", "config": {"username": self.cfg["email"], "password": self.cfg["password"],
                                                         "interval": 600}})
        if not con:
            raise RuntimeError("vul een Skoda-API-sleutel met VIN of een Volkswagen-account in (Instellingen → Auto)")
        return {"carConnectivity": {"log_level": "warning", "connectors": con}}

    def _start(self):
        from carconnectivity.carconnectivity import CarConnectivity
        cc = CarConnectivity(config=self._config(), tokenstore_file=TOKENS)
        cc.startup()
        self.cc = cc

    def _lees(self):
        uit = []
        for v in self.cc.garage.list_vehicles():
            drives = getattr(getattr(v, "drives", None), "drives", None) or {}
            elek = [d for d in drives.values() if _w(getattr(d, "type", None)) == "electric"]
            d = (elek or [d for d in drives.values() if _w(getattr(d, "level", None)) is not None] or [None])[0]
            ch = getattr(v, "charging", None)
            st = getattr(ch, "settings", None)
            laad = _w(getattr(ch, "state", None))
            uit.append({
                "id": _w(v.vin) or v.id,
                "naam": _w(v.name) or _w(v.model) or _w(v.vin),
                "merk": _w(v.manufacturer), "model": _w(v.model),
                "soc": _w(getattr(d, "level", None)) if d else None,
                "bereik": _w(getattr(d, "range", None)) if d else None,
                "laden": laad, "laden_tekst": LADEN.get(laad or "", ""),
                "laadt": laad == "charging",
                "vermogen": _w(getattr(ch, "power", None)),
                "klaar": _w(getattr(ch, "estimated_date_reached", None)),
                "doel": _w(getattr(st, "target_level", None)),
                "km": _w(getattr(v, "odometer", None)),
                "stekker": _w(getattr(getattr(ch, "connector", None), "connection_state", None)),
            })
        return uit

    async def ophalen(self, sessie):
        if self.cc is None:
            await asyncio.to_thread(self._start)
        autos = await asyncio.to_thread(self._lees)
        if not autos and self.fouten.laatste:
            raise RuntimeError(self.fouten.laatste)
        return {"autos": autos, "wacht": not autos}

    async def sluiten(self):
        logging.getLogger("carconnectivity").removeHandler(self.fouten)
        if self.cc is not None:
            cc, self.cc = self.cc, None
            await asyncio.to_thread(cc.shutdown)
