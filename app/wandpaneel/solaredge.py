"""SolarEdge-omvormer via Modbus TCP (SunSpec), lokaal en zonder cloud.

Modbus TCP moet op de omvormer aan staan (installateur of SetApp: Site Communication → Modbus TCP,
standaard poort 1502, apparaat-id 1). Gelezen registers (SolarEdge "SunSpec Implementation"):
  40069 C_SunSpec_DID (101/102/103 = 1/2/3-fase omvormer)
  40083 I_AC_Power + 40084 schaalfactor          → vermogen naar huis (W)
  40093-94 I_AC_Energy_WH (acc32) + 40095 SF     → totale opbrengst (Wh)
  40100 I_DC_Power + 40101 SF                     → vermogen van de panelen (W)
  40103 I_Temp_Sink + 40106 SF                    → temperatuur (°C)
  40107 I_Status (2 = slaapt, 4 = levert, ...)
"""
import asyncio
import re
import struct

from .bronnen import Bron

START, AANTAL = 40069, 40
STATUS = {1: "uit", 2: "slaapt", 3: "start op", 4: "levert", 5: "begrensd", 6: "schakelt uit", 7: "storing", 8: "onderhoud"}


def _s16(v):
    return v - 0x10000 if v & 0x8000 else v


def _schaal(waarde, sf):
    return waarde * (10 ** _s16(sf))


async def lees_registers(host, poort, eenheid, start, aantal, timeout=4.0):
    """Modbus TCP functie 3 (holding registers). Geeft een lijst uint16-waarden."""
    r, w = await asyncio.wait_for(asyncio.open_connection(host, poort), timeout)
    try:
        tid = 1
        w.write(struct.pack(">HHHBBHH", tid, 0, 6, eenheid, 3, start, aantal))
        await w.drain()
        kop = await asyncio.wait_for(r.readexactly(7), timeout)
        _, _, lengte, _ = struct.unpack(">HHHB", kop)
        rest = await asyncio.wait_for(r.readexactly(lengte - 1), timeout)
        if rest[0] & 0x80:
            raise RuntimeError(f"Modbus-fout {rest[1]}")
        n = rest[1]
        return list(struct.unpack(f">{n // 2}H", rest[2:2 + n]))
    finally:
        w.close()


def ontleden(regs):
    g = lambda adres: regs[adres - START]
    did = g(40069)
    if did not in (101, 102, 103):
        raise RuntimeError(f"geen SunSpec-omvormer op dit adres (DID {did})")
    ac = _schaal(_s16(g(40083)), g(40084))
    energie = _schaal((g(40093) << 16) | g(40094), g(40095))
    dc = _schaal(_s16(g(40100)), g(40101))
    temp = _schaal(_s16(g(40103)), g(40106))
    status = g(40107)
    return {"zon": max(0.0, round(ac, 1)), "zon_dc": round(dc, 1), "zon_kwh": round(energie / 1000, 3),
            "zon_temp": round(temp, 1), "zon_status": STATUS.get(status, str(status)), "fasen": did - 100}


class SolarEdge(Bron):
    """Eén of meer omvormers (IP-adressen gescheiden door komma's); de waarden worden opgeteld."""
    naam = "solaredge"
    interval = 3

    def __init__(self, cfg):
        super().__init__()
        self.hosts = [h for h in re.split(r"[\s,;]+", cfg.get("host", "")) if h]
        self.poort = int(cfg.get("poort") or 1502)
        self.eenheid = int(cfg.get("eenheid") or 1)

    async def _een(self, host):
        try:
            regs = await lees_registers(host, self.poort, self.eenheid, START, AANTAL)
        except (ConnectionRefusedError, OSError, asyncio.TimeoutError) as e:
            raise RuntimeError(f"geen Modbus-verbinding op {host}:{self.poort} – staat Modbus TCP aan? ({type(e).__name__})")
        return ontleden(regs)

    async def ophalen(self, sessie):
        if not self.hosts:
            raise RuntimeError("geen IP-adres ingevuld")
        res = await asyncio.gather(*(self._een(h) for h in self.hosts), return_exceptions=True)
        goed = [(h, r) for h, r in zip(self.hosts, res) if not isinstance(r, Exception)]
        fout = [str(r) for r in res if isinstance(r, Exception)]
        if not goed:
            raise RuntimeError("; ".join(fout))
        som = lambda k: round(sum(r[k] for _, r in goed), 3)
        return {"zon": som("zon"), "zon_dc": som("zon_dc"), "zon_kwh": som("zon_kwh"),
                "omvormers": [{"host": h, "w": r["zon"], "kwh": r["zon_kwh"], "temp": r["zon_temp"],
                               "status": r["zon_status"]} for h, r in goed],
                **({"fouten": fout} if fout else {})}
