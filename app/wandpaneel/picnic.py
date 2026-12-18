"""Picnic (boodschappen): volgende bezorging, tijdvak en de verwachte aankomst van de bezorger.

Picnic heeft geen officiële koppeling; dit is dezelfde API die de app gebruikt (python-picnic-api2, zoals de
Home Assistant-integratie). Inloggen gebeurt één keer bij Instellingen (Picnic stuurt dan meestal een sms-code);
daarna blijft het paneel ingelogd met het bewaarde token. Alleen lezen: het paneel bestelt of wijzigt niets.

Config (bronnen.picnic): {"aan", "email", "password", "token", "apparaat"}.
Tellers voor Automatisering en meldingen: "bijna" (bezorger is er binnen ~10 minuten) en "bezorgd".
"""
import asyncio
import logging
import time
from datetime import datetime

from .bronnen import Bron

log = logging.getLogger("wandpaneel.picnic")
BIJNA_MIN = 10            # binnen zoveel minuten voor de verwachte aankomst: "de bezorger is er bijna"


def _t(s):
    """ISO-tijd van Picnic → unix-tijd (of None)."""
    if not s:
        return None
    try:
        return int(datetime.fromisoformat(str(s).replace("Z", "+00:00")).timestamp())
    except ValueError:
        return None


class Picnic(Bron):
    naam = "picnic"

    def __init__(self, cfg, bewaar=None):
        super().__init__()
        self.cfg = cfg
        self.bewaar = bewaar
        self.interval = 1800
        self.api = None
        self.tellers = {"bijna": 0, "bezorgd": 0}
        self.gemeld = {}                     # bezorging-id → "bijna" al gemeld
        self.vorige = {}                     # bezorging-id → laatst bekende gegevens (om "bezorgd" te zien)
        self.wekker = asyncio.Event()        # na inloggen meteen ophalen

    # ── inloggen (vanuit Instellingen) ──
    def _nieuwe_api(self, token=None):
        from python_picnic_api2 import PicnicAPI
        if not self.cfg.get("apparaat"):
            import secrets
            self.cfg["apparaat"] = secrets.token_hex(8).upper()
        return PicnicAPI(auth_token=token, device_id=self.cfg["apparaat"], country_code="NL")

    def _token_bewaren(self, api):
        tok = api.session.auth_token
        if tok and tok != self.cfg.get("token"):
            self.cfg["token"] = tok
            if self.bewaar:
                try:
                    self.bewaar()
                except Exception:                                    # noqa: BLE001
                    pass

    def inloggen(self, email, wachtwoord):
        """Geeft "ok" of "code" (Picnic heeft een sms-code gestuurd). Synchroon: via asyncio.to_thread."""
        from python_picnic_api2.session import Picnic2FARequired, PicnicAuthError
        api = self._nieuwe_api()
        try:
            api.login(email, wachtwoord)
        except Picnic2FARequired:
            api.generate_2fa_code("SMS")
            self.api = api                                           # wacht op de code
            return "code"
        except PicnicAuthError as e:
            uitleg = str(e).split(":", 1)[-1].strip()
            log.warning("Picnic-login geweigerd: %s", uitleg)
            raise RuntimeError("inloggen geweigerd" + (f" ({uitleg})" if uitleg and uitleg != "Picnic authentication error" else "")
                               + " – klopt het e-mailadres en wachtwoord van je Picnic-account?") from None
        self._token_bewaren(api)
        self.api, self.fout = api, ""
        return "ok"

    def code(self, code):
        from python_picnic_api2.session import Picnic2FAError
        if not self.api:
            raise RuntimeError("tik eerst op Inloggen")
        try:
            self.api.verify_2fa_code(str(code).strip())
        except Picnic2FAError as e:
            raise RuntimeError(f"code niet goed: {e}") from None
        self._token_bewaren(self.api)
        self.fout = ""
        return "ok"

    def uitloggen(self):
        self.api = None
        self.cfg["token"] = ""
        if self.bewaar:
            self.bewaar()

    # ── ophalen ──
    def _lees(self):
        from python_picnic_api2.session import PicnicAuthError
        if not self.cfg.get("token"):
            raise RuntimeError("nog niet ingelogd: Plugin-instellingen → Picnic → Inloggen")
        if not self.api or not self.api.session.auth_token:
            self.api = self._nieuwe_api(self.cfg["token"])
        try:
            lijst = self.api.get_current_deliveries()
        except PicnicAuthError:
            self.api = None
            raise RuntimeError("Picnic heeft je uitgelogd: log opnieuw in bij Plugin-instellingen → Picnic") from None
        self._token_bewaren(self.api)
        uit = []
        for d in lijst:
            slot, eta = d.slot, d.eta2
            artikelen = sum(len(o.items or []) for o in d.orders or [])
            prijs = sum((o.total_price or 0) for o in d.orders or [])
            uit.append({"id": d.delivery_id, "status": d.status,
                        "van": _t(slot.window_start) if slot else None, "tot": _t(slot.window_end) if slot else None,
                        "eta_van": _t(eta.start) if eta else None, "eta_tot": _t(eta.end) if eta else None,
                        "artikelen": artikelen, "bedrag": round(prijs / 100, 2) if prijs else None})
        # bezorgingen die uit "huidige" verdwijnen: nakijken of ze bezorgd zijn
        weg = [i for i in self.vorige if i not in {x["id"] for x in uit}]
        for i in weg:
            try:
                if (self.api.get_delivery(i).status or "").upper() == "COMPLETED":
                    self.tellers["bezorgd"] += 1
            except Exception as e:                                   # noqa: BLE001
                log.debug("picnic bezorging %s: %s", i, e)
            self.vorige.pop(i, None)
            self.gemeld.pop(i, None)
        return sorted([x for x in uit if x["van"]], key=lambda x: x["van"]) + [x for x in uit if not x["van"]]

    async def ophalen(self, sessie):
        lijst = await asyncio.to_thread(self._lees)
        nu = time.time()
        for x in lijst:
            self.vorige[x["id"]] = x
            begin = x["eta_van"] or x["van"]
            x["bijna"] = bool(x["eta_van"] and x["eta_van"] - nu <= BIJNA_MIN * 60 and (x["eta_tot"] or x["eta_van"]) > nu - 1800)
            if x["bijna"] and not self.gemeld.get(x["id"]):
                self.gemeld[x["id"]] = True
                self.tellers["bijna"] += 1
            x["vandaag"] = bool(begin and datetime.fromtimestamp(begin).date() == datetime.now().date())
        # vaker kijken naarmate de bezorging dichterbij komt
        eerst = min([(x["eta_van"] or x["van"]) for x in lijst if (x["eta_van"] or x["van"])] or [None], key=lambda v: v or 0)
        if eerst and eerst - nu < 2 * 3600:
            self.interval = 60
        elif eerst and eerst - nu < 12 * 3600:
            self.interval = 300
        else:
            self.interval = 1800
        return {"bezorgingen": lijst, "volgende": lijst[0] if lijst else None, "tellers": dict(self.tellers)}
