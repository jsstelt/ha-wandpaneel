"""Nieuws: het laatste nieuws van NU.nl via hun openbare RSS-feed (www.nu.nl/rss/<rubriek>). Zonder account, alleen lezen.

Elke 10 minuten ophalen (de feed zegt zelf ttl 60, maar nieuws mag vlot binnenkomen). Per bericht: titel, korte
samenvatting (zonder HTML), tijd, foto (images.nu.nl, vierkant) en rubriek.

Config (bronnen.nieuws): {"aan", "rubriek"}; rubriek is een van RUBRIEKEN, standaard "Algemeen".
"""
import html
import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

import aiohttp

from .bronnen import Bron

RUBRIEKEN = ["Algemeen", "Binnenland", "Buitenland", "Politiek", "Economie", "Sport", "Tech", "Wetenschap",
             "Gezondheid", "Klimaat", "Opmerkelijk", "Entertainment", "Achterklap"]
T = aiohttp.ClientTimeout(total=15)


def _tekst(s):
    s = re.sub(r"<[^>]+>", "", html.unescape(s or ""))
    return re.sub(r"\s+", " ", s).strip()


class Nieuws(Bron):
    naam = "nieuws"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 600

    async def ophalen(self, sessie):
        rubriek = self.cfg.get("rubriek") if self.cfg.get("rubriek") in RUBRIEKEN else "Algemeen"
        async with sessie.get(f"https://www.nu.nl/rss/{rubriek}", timeout=T,
                              headers={"User-Agent": "Mozilla/5.0 (wandpaneel)"}) as r:
            if r.status != 200:
                raise RuntimeError(f"NU.nl antwoordt {r.status}")
            data = await r.read()
        kanaal = ET.fromstring(data).find("channel")
        if kanaal is None:
            raise RuntimeError("NU.nl: onverwachte feed")
        berichten = []
        for it in kanaal.findall("item")[:10]:
            try:
                t = int(parsedate_to_datetime(it.findtext("pubDate") or "").timestamp())
            except (TypeError, ValueError):
                t = None
            enc = it.find("enclosure")
            berichten.append({
                "id": it.findtext("guid") or it.findtext("link") or "",
                "titel": _tekst(it.findtext("title")),
                "tekst": _tekst(it.findtext("description"))[:450],
                "link": it.findtext("link") or "",
                "tijd": t,
                "foto": enc.get("url") if enc is not None and (enc.get("type") or "").startswith("image") else "",
                "rubriek": (it.findtext("category") or "").strip(),
            })
        return {"rubriek": rubriek, "berichten": berichten}
