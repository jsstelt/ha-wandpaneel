"""Google Agenda (of een andere agenda) via het geheime iCal-adres: alleen lezen, geen Google-account nodig.

In Google Agenda (op de computer): Instellingen → je agenda → Agenda integreren → "Geheim adres in iCal-indeling".
Meerdere agenda's: één adres per regel. Herhalende afspraken worden uitgerekend (recurring-ical-events).
Config (bronnen.agenda): {"aan", "ical", "interval"}. Levert de afspraken van de komende 60 dagen.
"""
import logging
from datetime import date, datetime, time as dtijd, timedelta
from zoneinfo import ZoneInfo

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.agenda")
TZ = ZoneInfo("Europe/Amsterdam")
DAGEN_VOORUIT = 60


class Agenda(Bron):
    naam = "agenda"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = max(300, int(cfg.get("interval") or 600))

    def _adressen(self):
        uit = []
        for regel in str(self.cfg.get("ical") or "").replace(",", "\n").splitlines():
            a = regel.strip()
            if a.startswith("webcal://"):
                a = "https://" + a[len("webcal://"):]
            if a.startswith("http"):
                uit.append(a)
        return uit

    async def ophalen(self, sessie):
        import icalendar
        import recurring_ical_events
        adressen = self._adressen()
        if not adressen:
            raise RuntimeError("vul het geheime iCal-adres van je agenda in (Plugin-instellingen → Agenda)")
        begin = datetime.combine(date.today(), dtijd.min, TZ)
        eind = begin + timedelta(days=DAGEN_VOORUIT)
        items, fouten = [], []
        for i, url in enumerate(adressen):
            try:
                async with sessie.get(url, timeout=aiohttp.ClientTimeout(total=25)) as r:
                    if r.status in (401, 403, 404):
                        raise RuntimeError(f"het agenda-adres wordt geweigerd ({r.status}) – kopieer het geheime iCal-adres opnieuw")
                    r.raise_for_status()
                    tekst = await r.read()
                cal = icalendar.Calendar.from_ical(tekst)
                naam = str(cal.get("X-WR-CALNAME") or f"Agenda {i + 1}")
                for ev in recurring_ical_events.of(cal).between(begin, eind):
                    if str(ev.get("STATUS") or "").upper() == "CANCELLED":
                        continue
                    b, e = ev.get("DTSTART"), ev.get("DTEND")
                    b = b.dt if b else None
                    e = e.dt if e else None
                    if b is None:
                        continue
                    hele_dag = not isinstance(b, datetime)
                    if hele_dag:
                        e = e or (b + timedelta(days=1))
                        bt, et = datetime.combine(b, dtijd.min, TZ), datetime.combine(e, dtijd.min, TZ)
                    else:
                        bt = b if b.tzinfo else b.replace(tzinfo=TZ)
                        et = e if isinstance(e, datetime) else bt + (ev.get("DURATION").dt if ev.get("DURATION") else timedelta(hours=1))
                        et = et if et.tzinfo else et.replace(tzinfo=TZ)
                    items.append({"titel": str(ev.get("SUMMARY") or "(geen titel)")[:120],
                                  "plaats": str(ev.get("LOCATION") or "")[:120],
                                  "begin": int(bt.timestamp()), "eind": int(et.timestamp()),
                                  "hele_dag": hele_dag, "agenda": naam, "nr": i})
            except Exception as e:                       # noqa: BLE001 – één kapotte agenda stopt de rest niet
                fouten.append(str(e)[:200])
        if fouten and not items:
            raise RuntimeError("; ".join(fouten))
        items.sort(key=lambda x: (x["begin"], not x["hele_dag"], x["titel"]))
        return {"items": items[:300], "agendas": len(adressen), "fout": "; ".join(fouten) or None}
