"""X-Sense (rookmelders, CO-melders, hitte-, water- en temperatuursensoren) via de cloud van de X-Sense-app.

Bibliotheek python-xsense (dezelfde API als de app, ook gebruikt door de Home Assistant-integratie). Per melder:
alarm, batterij, online, levensduur; per basisstation online. Inloggen gebeurt één keer; daarna blijft de sessie
in het geheugen en wordt ververst. Tip: X-Sense laat een account maar op één plek tegelijk ingelogd, dus gebruik
een tweede account waarmee je je huis deelt (in de X-Sense-app: Delen).
Config (bronnen.xsense): {"aan", "email", "password", "interval"}.
"""
import logging
import time

from .bronnen import Bron

log = logging.getLogger("wandpaneel.xsense")
SOORT = {"smoke": "Rookmelder", "co": "CO-melder", "combi": "Rook- en CO-melder", "heat": "Hittemelder",
         "water": "Watermelder", "temperature": "Thermometer", "door": "Deursensor", "motion": "Bewegingsmelder",
         "keypad": "Bedieningspaneel", "mailbox": "Brievenbus", "alarm": "Sirene"}


class XSense(Bron):
    naam = "xsense"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = max(30, int(cfg.get("interval") or 60))
        self.api = None
        self.laatste_login = 0.0

    async def _api(self):
        if self.api:
            return self.api
        if not self.cfg.get("email") or not self.cfg.get("password"):
            raise RuntimeError("vul je X-Sense-account in (Plugin-instellingen → X-Sense)")
        if time.time() - self.laatste_login < 600:                   # niet steeds opnieuw proberen na een fout
            raise RuntimeError(self.fout or "inloggen mislukt, over een paar minuten opnieuw")
        self.laatste_login = time.time()
        from xsense import AsyncXSense
        api = AsyncXSense()
        await api.init()
        try:
            await api.login(self.cfg["email"], self.cfg["password"])
        except Exception as e:                                         # noqa: BLE001 – tekst van Cognito tonen
            raise RuntimeError(f"inloggen mislukt: {e}"[:200]) from e
        await api.load_all()
        self.api = api
        return api

    async def ophalen(self, sessie):
        api = await self._api()
        try:
            for h in api.houses.values():
                await api.get_house_state(h)
                for st in (h.stations or {}).values():
                    try:
                        await api.get_station_state(st)
                    except Exception as e:                             # noqa: BLE001 – andere stations gaan door
                        log.debug("station %s: %s", st.sn, e)
                    await api.get_state(st)
        except Exception as e:
            if type(e).__name__ in ("SessionExpired", "AuthFailed"):
                self.api, self.laatste_login = None, 0                 # volgende ronde opnieuw inloggen
            raise
        stations, melders = [], []
        for h in api.houses.values():
            kamers = _kamers(h)
            for st in (h.stations or {}).values():
                stations.append({"id": st.sn, "naam": st.name or st.type or "Basisstation", "type": st.type,
                                 "online": st.online is not False, "huis": h.name})
                for d in (st.devices or {}).values():
                    w = d.data or {}
                    soort = getattr(d.entity_type, "value", None) or ""
                    bat = w.get("batInfo")
                    melders.append({
                        "id": f"{st.sn}-{d.sn}",                    # melder-nummers beginnen per basisstation bij 1
                        "naam": d.name or d.type, "type": d.type, "soort": soort,
                        "soortnaam": SOORT.get(soort, "Melder"), "kamer": kamers.get(str(d.room_id or "")),
                        "station": st.name, "online": d.online is not False,
                        "alarm": bool(w.get("alarmStatus")),
                        "stil": bool(w.get("muteStatus")),
                        "batterij": None if bat is None else max(0, min(100, round(int(bat) * 100 / 3))),
                        "einde": bool(w.get("isLifeEnd")),
                        "co": w.get("coPpm"), "temp": w.get("temperature"), "vocht": w.get("humidity"),
                    })
        return {"stations": stations, "melders": melders, "alarm": any(m["alarm"] for m in melders)}


def _kamers(h):
    """roomId → naam (de API geeft een lijst of een dict)."""
    r = h.rooms or {}
    if isinstance(r, dict):
        return {str(k): (v.get("roomName") if isinstance(v, dict) else str(v)) for k, v in r.items()}
    return {str(x.get("roomId")): x.get("roomName") for x in r if isinstance(x, dict)}
