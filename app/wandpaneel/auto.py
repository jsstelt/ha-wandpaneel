"""Accu van de auto: Skoda (officiële Škoda Public API) en Volkswagen (Volkswagen ID-account), via CarConnectivity.

- Skoda: maak in de MyŠkoda-app (v8.16+) een API-sleutel en vul die met het VIN in. Geen wachtwoord nodig.
  Limiet: 20 aanvragen per uur per sleutel, daarom elke 5 minuten (minimum van de bibliotheek).
- Volkswagen (en Audi, SEAT, Cupra): Volkswagen blokkeert sinds mei 2026 alle apps van derden op de
  WeConnect-API. Wat werkt is het officiële EU Data Act-portaal van VW Group (alleen lezen, elke 15 minuten nieuwe
  gegevens). Met je Volkswagen ID; op het portaal moet eenmalig een doorlopende gegevensaanvraag (15 min) aanstaan.
De bibliotheek haalt zelf op de achtergrond op; het paneel leest elke minuut de laatste stand.
Config (bronnen.auto): {"aan", "api_key", "vins", "email", "password", "merk"}.
"""
import asyncio
import logging
import os
import time
from datetime import datetime
from enum import Enum

from .bronnen import Bron

log = logging.getLogger("wandpaneel.auto")
TOKENS = os.path.join(os.environ.get("WANDPANEEL_DATA", "/data"), "auto-tokens.json")
LADEN = {"charging": "Laadt", "ready_for_charging": "Klaar om te laden", "conservation": "Accu-onderhoud",
         "off": "Laadt niet", "error": "Fout bij laden", "discharging": "Ontlaadt"}


UITLEG = {   # bekende meldingen van de bibliotheken, in gewone taal
    "API key rejected or expired": "de API-sleutel wordt geweigerd – maak in de MyŠkoda-app een nieuwe sleutel en plak hem volledig",
    "did not return the password form": "het VW-portaal vraagt na het e-mailadres niet om het wachtwoord – klopt het e-mailadres van je Volkswagen ID? Log anders eenmaal zelf in op eu-data-act.vwgroup-datahub.com (voorwaarden accepteren, auto koppelen)",
    "No dataset yet": "nog geen gegevens op het EU Data Act-portaal – staat de doorlopende aanvraag (15 min) aan?",
}


class _Fouten(logging.Handler):
    """Onthoudt per merk de laatste waarschuwing of fout (de bibliotheken melden problemen alleen in het log)."""

    def __init__(self):
        super().__init__(logging.WARNING)
        self.per_merk = {}

    def emit(self, record):
        try:
            naam = record.name.lower()
            merk = "Skoda" if "skoda" in naam else "Volkswagen" if "data_act" in naam or "volkswagen" in naam else None
            if not merk:
                return
            tekst = record.getMessage()[:300]
            for sleutel, uitleg in UITLEG.items():
                if sleutel.lower() in tekst.lower():
                    tekst = uitleg
            self.per_merk[merk] = tekst
        except Exception:                                # noqa: BLE001
            pass

    @property
    def laatste(self):
        return "; ".join(f"{m}: {t}" for m, t in sorted(self.per_merk.items())) or None


def _w(attr, decimalen=1):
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
        return round(v, decimalen)
    return v


def _uitleg(tekst):
    for sleutel, uitleg in UITLEG.items():
        if sleutel.lower() in tekst.lower():
            return uitleg
    return tekst[:300]


class Auto(Bron):
    """Per merk een eigen CarConnectivity: een geweigerde Skoda-sleutel houdt Volkswagen niet tegen (en andersom)."""
    naam = "auto"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 60
        self.cc = {}                                     # merk → CarConnectivity
        self.volgende = {}                               # merk → monotonic: na een mislukte start pas dan opnieuw
        self.fouten = _Fouten()
        logging.getLogger("carconnectivity").addHandler(self.fouten)

    def _connectors(self):
        con = {}
        vins = [v.strip().upper() for v in str(self.cfg.get("vins") or "").replace(";", ",").split(",") if v.strip()]
        if self.cfg.get("api_key"):
            con["Skoda"] = {"type": "skoda", "config": {"api_key": self.cfg["api_key"], "vins": vins, "interval": 300}}
            if not vins:
                self.fouten.per_merk["Skoda"] = "vul ook het VIN (chassisnummer) van de auto in"
                con.pop("Skoda")
        if self.cfg.get("email") and self.cfg.get("password"):
            con["Volkswagen"] = {"type": "vw_eu_data_act", "config": {
                "username": self.cfg["email"], "password": self.cfg["password"], "interval": 900, "country": "nl",
                "language": "nl", "brand": self.cfg.get("merk") or "VOLKSWAGEN_PASSENGER_CARS"}}
        return con

    def _start(self, merk, connector):
        from carconnectivity.carconnectivity import CarConnectivity
        bestand = TOKENS.replace(".json", f"-{merk.lower()}.json")
        cc = CarConnectivity(config={"carConnectivity": {"log_level": "warning", "connectors": [connector]}}, tokenstore_file=bestand)
        cc.startup()
        return cc

    def _lees(self):
        uit = []
        for merk, cc in self.cc.items():
            for v in cc.garage.list_vehicles():
                drives = getattr(getattr(v, "drives", None), "drives", None) or {}
                elek = [d for d in drives.values() if _w(getattr(d, "type", None)) == "electric"]
                d = (elek or [d for d in drives.values() if _w(getattr(d, "level", None)) is not None] or [None])[0]
                ch = getattr(v, "charging", None)
                st = getattr(ch, "settings", None)
                laad = _w(getattr(ch, "state", None))
                pos = getattr(v, "position", None)                # Skoda geeft de parkeerplek door (Volkswagen meestal niet)
                lat, lon = _w(getattr(pos, "latitude", None), 6), _w(getattr(pos, "longitude", None), 6)   # niet op 0,1 graad (~10 km)
                uit.append({
                    "id": _w(v.vin) or v.id, "bron": merk,
                    "naam": _w(v.name) or _w(v.model) or merk,
                    "merk": _w(v.manufacturer) or merk, "model": _w(v.model),
                    "soc": _w(getattr(d, "level", None)) if d else None,
                    "bereik": _w(getattr(d, "range", None)) if d else None,
                    "laden": laad, "laden_tekst": LADEN.get(laad or "", ""),
                    "laadt": laad == "charging",
                    "vermogen": _w(getattr(ch, "power", None)),
                    "klaar": _w(getattr(ch, "estimated_date_reached", None)),
                    "doel": _w(getattr(st, "target_level", None)),
                    "km": _w(getattr(v, "odometer", None)),
                    "stekker": _w(getattr(getattr(ch, "connector", None), "connection_state", None)),
                    "lat": lat if isinstance(lat, (int, float)) else None,
                    "lon": lon if isinstance(lon, (int, float)) else None,
                })
        return uit

    async def ophalen(self, sessie):
        con = self._connectors()
        if not con and not self.fouten.per_merk:
            raise RuntimeError("vul een Skoda-API-sleutel met VIN of een Volkswagen-account in (Instellingen → Auto)")
        for merk, c in con.items():
            if merk in self.cc or time.monotonic() < self.volgende.get(merk, 0):
                continue
            try:
                self.cc[merk] = await asyncio.to_thread(self._start, merk, c)
            except Exception as e:                       # noqa: BLE001 – dit merk later opnieuw, de andere gaan door
                self.fouten.per_merk[merk] = _uitleg(str(e))
                self.volgende[merk] = time.monotonic() + 600
                log.warning("auto %s: %s", merk, e)
        autos = await asyncio.to_thread(self._lees) if self.cc else []
        for merk in {a["bron"] for a in autos}:          # merk levert gegevens: oude melding weg
            self.fouten.per_merk.pop(merk, None)
        if not autos and self.fouten.laatste:
            raise RuntimeError(self.fouten.laatste)
        return {"autos": autos, "wacht": not autos, "meldingen": self.fouten.laatste}

    async def sluiten(self):
        logging.getLogger("carconnectivity").removeHandler(self.fouten)
        oud, self.cc = self.cc, {}
        for cc in oud.values():
            try:
                await asyncio.to_thread(cc.shutdown)
            except Exception:                            # noqa: BLE001
                pass