"""Instellingen van de paneel-app: één JSON-bestand in /data (alleen op de server)."""
import copy
import json
import os
import secrets
import threading
from pathlib import Path

DATA = Path(os.environ.get("WANDPANEEL_DATA", "/data"))
FILE = DATA / "config.json"

# Velden die nooit naar de browser gaan (alleen "is ingevuld" of niet).
GEHEIM = {"password", "token", "api_token", "api_key", "app_key", "sleutel", "pin", "sessie", "verificatiecode", "ical", "toegangscode", "backup_password", "sleutels"}

STANDAARD = {
    "naam": "Thuis",
    "locatie": {"plaats": "Amsterdam", "lat": 52.37, "lon": 4.89},     # voor zonsopkomst/-ondergang (dag/nacht)
    "bronnen": {
        "homewizard": {"aan": False, "host": "", "api": "v1"},
        "anker": {"aan": False, "email": "", "password": "", "land": "NL", "interval": 60},
        "solaredge": {"aan": False, "host": "", "poort": 1502, "eenheid": 1},   # omvormer, Modbus TCP
        # losse HomeWizard kWh-meters/stekkers: [{"id", "naam", "host", "soort": auto|airco|stekker|warmtepomp}]
        "meters": {"aan": False, "lijst": []},
        # TP-Link Tapo-stekkers (lokaal); de stekkers zelf staan in meters.lijst met "merk": "tapo"
        "tapo": {"aan": False, "account": "", "password": ""},
        "weer": {"aan": True},                   # Open-Meteo, op de locatie hierboven
        # energieprijzen (EnergyZero): opslag = inkoopvergoeding van je leverancier per kWh / m³, excl. btw
        "prijzen": {"aan": True, "leverancier": "anders", "opslag_stroom": 0.02, "opslag_gas": 0.06,
                    "vast_stroom": 0, "vast_gas": 0, "btw": 21},
        "sonos": {"aan": False, "spelers": []},  # [{"id", "naam", "host"}]
        "wiim": {"aan": False, "spelers": []},   # WiiM/LinkPlay, lokaal: [{"id", "naam", "host"}]
        "hue": {"aan": False, "host": "", "sleutel": ""},   # Hue-bridge; sleutel via "Koppelen" in de instellingen
        "nas": {"aan": False, "host": "", "poort": 5000, "account": "", "password": "",
                "backup_map": "", "backup_nacht": False, "backup_tijd": "03:30",
                "backup_account": "", "backup_password": "", "backup_via": "filestation"},   # eigen account voor de back-up (leeg = account van de plugin)   # Synology DSM; back-up van het paneel naar backup_map
        "tv": {"aan": False, "host": "", "gebruiker": "", "sleutel": ""},   # Philips-tv; sleutel via pincode in de instellingen
        "cameras": {"aan": False, "gebruiker": "", "password": "", "lijst": []},   # ONVIF; lijst: [{id, host, naam, aan}]
        # Hikvision via ISAPI; lijst: [{id, host, naam, kanaal}] (kanaal leeg = alle kanalen van een recorder)
        "hikvision": {"aan": False, "gebruiker": "", "password": "", "lijst": []},
        # Jablotron via de MyJABLOTRON-cloud: PG-uitgangen; pin = gebruikerscode van de centrale (om te schakelen)
        "jablotron": {"aan": False, "email": "", "password": "", "pin": "", "interval": 60, "verborgen": []},
        "tado": {"aan": False, "sleutel": "", "interval": 900},
        # EZVIZ-cloud (deurbel/camera's): token via inloggen in de instellingen, verificatiecode voor versleutelde foto's
        # Google Agenda (of andere) via het geheime iCal-adres; één adres per regel
        "agenda": {"aan": False, "ical": "", "interval": 600},
        # ZeroMOUSE (prooidetectie kattenluik), cloud van de app; alleen lezen
        "zeromouse": {"aan": False, "email": "", "password": "", "interval": 20},
        # Picnic (boodschappen): volgende bezorging en wanneer de bezorger er bijna is; token na inloggen met sms-code
        "picnic": {"aan": False, "email": "", "password": "", "token": "", "apparaat": ""},
        # DHL (Mijn DHL, consumentenaccount): pakketten die onderweg zijn
        "dhl": {"aan": False, "email": "", "password": ""},
        # Nieuws: laatste berichten van NU.nl (openbare RSS-feed), één rubriek
        "nieuws": {"aan": False, "rubriek": "Algemeen"},
        # Bambu Lab-printer lokaal (MQTT, LAN): IP-adres, serienummer en toegangscode van het printerscherm
        "bambu": {"aan": False, "host": "", "serie": "", "toegangscode": ""},
        # TP-Link Deco (mesh-wifi) lokaal: beheerwachtwoord; alleen lichte gegevens (Deco's, topologie, extern IP)
        "deco": {"aan": False, "host": "192.168.2.1", "password": ""},
        # Apple TV lokaal (pyatv): sleutels na koppelen met de code op het tv-scherm
        "appletv": {"aan": False, "host": "", "naam": "", "sleutels": {}},
        "xsense": {"aan": False, "email": "", "password": "", "interval": 60},
        "surepet": {"aan": False, "email": "", "password": "", "token": "", "apparaat": "", "interval": 30},
        "ezviz": {"aan": False, "email": "", "password": "", "token": {}, "url": "apiieu.ezvizlife.com", "verificatiecode": "", "interval": 20, "camera": ""},
        # accu van de auto: Skoda (API-sleutel uit de MyŠkoda-app + VIN) en/of Volkswagen (Volkswagen ID-account)
        "auto": {"aan": False, "api_key": "", "vins": "", "email": "", "password": "", "merk": "VOLKSWAGEN_PASSENGER_CARS"},
        "roborock": {"aan": False, "email": "", "sessie": {}, "base_url": "", "interval": 30},   # sessie via e-mailcode
        "adax": {"aan": False, "account": "", "password": "", "interval": 60},   # Adax WiFi (cloud, Remote API)   # tado° (cloud); sleutel via "Koppelen", 900 s = binnen de daglimiet
    },
    # welke bron levert welke waarde
    "koppeling": {
        "net": "homewizard",        # W, + = afname, − = teruglevering
        "gas": "homewizard",        # m³ meterstand
        "zon": "anker",             # W
        "accu": "anker",            # W, + = ontladen (naar huis), − = laden
        "accu_soc": "anker",        # %
    },
    # dashboard: thema auto = licht overdag, donker na zonsondergang; achtergrond = voorbeeld of "eigen" (foto)
    "uiterlijk": {"taal": "nl", "thema": "auto", "achtergrond": "kleur", "vaag": False, "versie": 0, "scene": "klassiek", "tablet": False, "hw_energie": False, "neerslag": True, "terug_na": 0, "hue_schakelaars": True, "grafiek": "24u", "tekening": {"auto": "auto", "accu": "auto", "buiten": "auto"}, "hue_kamers": {}, "camera_hoofd": "", "camera_hoofd_aan": False,
                  "auto": {"type": "enyaq", "kleur": "#6e7378"},  # auto bij de laadpaal
                  # verbruiksmeter onder de tekening: balk, cirkels of uit; max_w = hoofdzekering (35 A × 230 V ≈ 8000 W)
                  "meter": {"stijl": "balk", "max_w": 8000, "net": True, "accu": True, "gas": True, "water": True, "gas_max": 5, "water_max": 500}},
    "tegels": [
        {"id": "scene", "aan": True},
        {"id": "energie", "aan": True},
        {"id": "accu", "aan": True},
        {"id": "apparaten", "aan": True},
        {"id": "agenda", "aan": True},       # alleen te zien als de plugin Google Agenda aan staat
        {"id": "weer", "aan": True},
        {"id": "meldingen", "aan": True},
        {"id": "sonos", "aan": True},
        {"id": "klok", "aan": True},
        {"id": "camera", "aan": False},
    ],
    "netwerk": {"macs": {}},   # MAC-adres per apparaat: een nieuw IP-adres wordt vanzelf gevonden (netwerk.py)
    "volgorde": {},   # volgorde van kaarten per lijst op het dashboard: {"muziek": [id, ...], ...}
    "admin": {"hash": "", "salt": "", "geheim": "", "wachtwoord_aan": False},   # uit = instellingen zonder inloggen (alleen LAN)
}

_lock = threading.Lock()


def _merge(basis, extra):
    for k, v in extra.items():
        if isinstance(v, dict) and isinstance(basis.get(k), dict):
            _merge(basis[k], v)
        else:
            basis[k] = v
    return basis


def laden():
    cfg = copy.deepcopy(STANDAARD)
    if FILE.exists():
        _merge(cfg, json.loads(FILE.read_text(encoding="utf-8")))
    # nieuwe tegels uit een nieuwere versie achteraan toevoegen
    bekend = {t["id"] for t in cfg["tegels"]}
    for t in STANDAARD["tegels"]:
        if t["id"] not in bekend:
            n = dict(t)
            if n["id"] == "camera":          # was een losse schakelaar "Camera op het hoofdscherm"
                u = cfg["uiterlijk"]
                n["aan"] = bool(u.get("camera_hoofd") and u.get("camera_hoofd_aan"))
            if n["id"] == "agenda":          # stond in het vak van het weer: zelfde plek en stand
                i = next((i for i, x in enumerate(cfg["tegels"]) if x["id"] == "weer"), len(cfg["tegels"]))
                n["aan"] = cfg["tegels"][i]["aan"] if i < len(cfg["tegels"]) else True
                cfg["tegels"].insert(i, n)
                continue
            if n["id"] == "meldingen":       # hoorde bij de agenda of het weer: direct daarna, aan als een van beide aan stond
                bij = [i for i, x in enumerate(cfg["tegels"]) if x["id"] in ("agenda", "weer")]
                n["aan"] = any(cfg["tegels"][i]["aan"] for i in bij)
                cfg["tegels"].insert(max(bij, default=len(cfg["tegels"]) - 1) + 1, n)
                continue
            cfg["tegels"].append(n)
    if not cfg["admin"]["geheim"]:
        cfg["admin"]["geheim"] = secrets.token_hex(32)
        opslaan(cfg)
    return cfg


def opslaan(cfg):
    with _lock:
        DATA.mkdir(parents=True, exist_ok=True)
        tmp = FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
        os.chmod(tmp, 0o600)
        tmp.replace(FILE)


def voor_browser(cfg):
    """Kopie zonder geheimen; geheime velden worden '__ingevuld__' of ''."""
    uit = copy.deepcopy(cfg)
    uit.pop("admin", None)
    for bron in uit["bronnen"].values():
        for k in list(bron):
            if k in GEHEIM:
                bron[k] = "__ingevuld__" if bron[k] else ""
    return uit


def bijwerken(cfg, nieuw):
    """Neemt wijzigingen uit de adminpagina over; '__ingevuld__' laat een geheim staan."""
    nieuw = copy.deepcopy(nieuw)
    nieuw.pop("admin", None)
    for naam, bron in nieuw.get("bronnen", {}).items():
        for k in list(bron):
            if k in GEHEIM and bron[k] == "__ingevuld__":
                bron.pop(k)
    _merge(cfg, nieuw)
    if "tegels" in nieuw:
        cfg["tegels"] = nieuw["tegels"]
    opslaan(cfg)
    return cfg
