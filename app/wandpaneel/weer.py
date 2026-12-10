"""Weer van Open-Meteo (gratis, geen sleutel). Stuurt alleen de afgeronde locatie uit de instellingen mee."""
import aiohttp

from .bronnen import Bron

URL = "https://api.open-meteo.com/v1/forecast"


def bft(ms):
    grenzen = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]
    return next((i for i, g in enumerate(grenzen) if ms < g), 12)


class Weer(Bron):
    naam = "weer"
    interval = 900

    def __init__(self, cfg, locatie):
        super().__init__()
        self.lat, self.lon = round(float(locatie["lat"]), 2), round(float(locatie["lon"]), 2)

    async def ophalen(self, sessie):
        params = {"latitude": self.lat, "longitude": self.lon, "timezone": "Europe/Amsterdam", "forecast_days": 5,
                  "wind_speed_unit": "ms",
                  "current": "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day",
                  "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"}
        async with sessie.get(URL, params=params, timeout=aiohttp.ClientTimeout(total=10)) as r:
            r.raise_for_status()
            d = await r.json()
        c, dg = d["current"], d["daily"]
        return {
            "temp": c["temperature_2m"], "gevoel": c["apparent_temperature"], "code": c["weather_code"],
            "dag": bool(c.get("is_day", 1)), "bft": bft(c["wind_speed_10m"]),
            "dagen": [{"datum": dg["time"][i], "code": dg["weather_code"][i], "max": dg["temperature_2m_max"][i],
                       "min": dg["temperature_2m_min"][i], "regen": dg["precipitation_probability_max"][i]}
                      for i in range(1, min(5, len(dg["time"])))],
        }
