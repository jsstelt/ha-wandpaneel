"""Weer van Open-Meteo, plus "regent het nu?" van Buienradar (minutenverwachting).

Beide gratis en zonder sleutel; alleen de afgeronde locatie uit de instellingen gaat mee."""
import aiohttp

from .bronnen import Bron

URL = "https://api.open-meteo.com/v1/forecast"
BUIEN = "https://gpsgadget.buienradar.nl/data/raintext"
SNEEUW = {71, 73, 75, 77, 85, 86}
NAT = {51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99}


def bft(ms):
    grenzen = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]
    return next((i for i, g in enumerate(grenzen) if ms < g), 12)


class Weer(Bron):
    naam = "weer"
    interval = 300          # elke 5 minuten, voor regen/sneeuw op de tekening

    def __init__(self, cfg, locatie):
        super().__init__()
        self.lat, self.lon = round(float(locatie["lat"]), 2), round(float(locatie["lon"]), 2)

    async def ophalen(self, sessie):
        params = {"latitude": self.lat, "longitude": self.lon, "timezone": "Europe/Amsterdam", "forecast_days": 5,
                  "wind_speed_unit": "ms",
                  "current": "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day,precipitation,snowfall,snow_depth",
                  "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"}
        async with sessie.get(URL, params=params, timeout=aiohttp.ClientTimeout(total=10)) as r:
            r.raise_for_status()
            d = await r.json()
        c, dg = d["current"], d["daily"]
        return {
            "neerslag": await self._neerslag(sessie, c),
            "temp": c["temperature_2m"], "gevoel": c["apparent_temperature"], "code": c["weather_code"],
            "dag": bool(c.get("is_day", 1)), "bft": bft(c["wind_speed_10m"]),
            "sneeuwdek": round((c.get("snow_depth") or 0) * 100, 1),     # cm sneeuw die er ligt (model)
            "dagen": [{"datum": dg["time"][i], "code": dg["weather_code"][i], "max": dg["temperature_2m_max"][i],
                       "min": dg["temperature_2m_min"][i], "regen": dg["precipitation_probability_max"][i]}
                      for i in range(1, min(5, len(dg["time"])))],
            # vandaag (voor naast de klok als de agenda de weerkaart inneemt)
            "vandaag": {"code": dg["weather_code"][0], "max": dg["temperature_2m_max"][0], "min": dg["temperature_2m_min"][0],
                        "regen": dg["precipitation_probability_max"][0]} if dg.get("time") else None,
        }

    async def _buienradar(self, sessie):
        """mm/u nu volgens Buienradar (eerste blok van 5 minuten), of None als die niet bereikbaar is."""
        try:
            async with sessie.get(BUIEN, params={"lat": self.lat, "lon": self.lon},
                                  timeout=aiohttp.ClientTimeout(total=8)) as r:
                r.raise_for_status()
                regels = [x for x in (await r.text()).split() if "|" in x]
            v = int(regels[0].split("|")[0])
            return round(10 ** ((v - 109) / 32), 2) if v > 0 else 0.0
        except Exception:                                     # noqa: BLE001 – dan alleen Open-Meteo
            return None

    async def _neerslag(self, sessie, c):
        mmh = await self._buienradar(sessie)
        code, temp = c.get("weather_code"), c.get("temperature_2m")
        if mmh is None:                                       # terugval: Open-Meteo
            mmh = float(c.get("precipitation") or 0) or (0.5 if code in NAT | SNEEUW else 0.0)
        if mmh < 0.1:
            return {"soort": None, "mmh": mmh}
        sneeuw = code in SNEEUW or (c.get("snowfall") or 0) > 0 or (temp is not None and temp <= 0.5)
        return {"soort": "sneeuw" if sneeuw else "regen", "mmh": mmh}
