"""Staat de zon op? Eenvoudige NOAA-berekening van de zonshoogte (genoeg voor dag/nacht)."""
import math
from datetime import datetime, timezone


def zonshoogte(lat, lon, moment=None):
    t = moment or datetime.now(timezone.utc)
    dag = t.timetuple().tm_yday
    uur = t.hour + t.minute / 60 + t.second / 3600
    g = 2 * math.pi / 365 * (dag - 1 + (uur - 12) / 24)
    decl = (0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g)
            - 0.006758 * math.cos(2 * g) + 0.000907 * math.sin(2 * g)
            - 0.002697 * math.cos(3 * g) + 0.00148 * math.sin(3 * g))
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g)
                    - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    tijd = uur * 60 + eqt + 4 * lon                      # ware zonnetijd in minuten
    ha = math.radians(tijd / 4 - 180)
    la = math.radians(lat)
    cos_z = math.sin(la) * math.sin(decl) + math.cos(la) * math.cos(decl) * math.cos(ha)
    return 90 - math.degrees(math.acos(max(-1, min(1, cos_z))))


def is_dag(lat, lon, moment=None):
    # -0.833° = zonsopkomst/-ondergang (rand van de zon + breking)
    return zonshoogte(lat, lon, moment) > -0.833
