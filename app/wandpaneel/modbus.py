"""Kleine Modbus TCP-client (lezen 0x03/0x04, schrijven 0x06/0x10) voor de Anker SOLIX Solarbank Max AC.

Registers volgens "Anker SOLIX Modbus Protocol V1.0.0": poort 502, unit 1, adressen vanaf 0, 32-bit waarden
big-endian met het hoge woord eerst.
"""
import asyncio
import struct


class Modbus:
    def __init__(self, host, poort=502, unit=1):
        self.host, self.poort, self.unit = host, poort, unit
        self.r = self.w = None
        self.tid = 0
        self.slot = asyncio.Lock()

    async def _verbind(self):
        if self.w is None or self.w.is_closing():
            self.r, self.w = await asyncio.wait_for(asyncio.open_connection(self.host, self.poort), 4)

    async def sluiten(self):
        if self.w:
            self.w.close()
        self.r = self.w = None

    async def _vraag(self, pdu):
        async with self.slot:
            for poging in range(2):
                try:
                    await self._verbind()
                    self.tid = (self.tid + 1) & 0xFFFF
                    self.w.write(struct.pack(">HHHB", self.tid, 0, len(pdu) + 1, self.unit) + pdu)
                    await self.w.drain()
                    kop = await asyncio.wait_for(self.r.readexactly(7), 4)
                    _, _, lengte, _ = struct.unpack(">HHHB", kop)
                    antw = await asyncio.wait_for(self.r.readexactly(lengte - 1), 4)
                    if antw[0] & 0x80:
                        raise RuntimeError(f"Modbus-fout {antw[1]} (functie {antw[0] & 0x7F})")
                    return antw
                except (OSError, asyncio.IncompleteReadError, asyncio.TimeoutError):
                    await self.sluiten()
                    if poging:
                        raise
        return b""

    async def lees(self, adres, aantal, functie=4):
        antw = await self._vraag(struct.pack(">BHH", functie, adres, aantal))
        return list(struct.unpack(f">{aantal}H", antw[2:2 + 2 * aantal]))

    async def schrijf16(self, adres, waarde):
        await self._vraag(struct.pack(">BHH", 6, adres, int(waarde) & 0xFFFF))

    async def schrijf32(self, adres, waarde):
        v = int(waarde) & 0xFFFFFFFF
        await self._vraag(struct.pack(">BHHBHH", 0x10, adres, 2, 4, v >> 16, v & 0xFFFF))


def s32(r, i):
    v = (r[i] << 16) | r[i + 1]
    return v - (1 << 32) if v >= 1 << 31 else v


def u32(r, i):
    return (r[i] << 16) | r[i + 1]


# Anker-registers
STATUS, ACCU_W, NET_W, SOC = 10000, 10008, 10012, 10014
WERKMODUS, VERMOGEN = 10064, 10071          # werkmodus 3 = sturing door derden: dan geldt het vermogen (+ ontladen, − laden)
LAADGRENS, ONTLAADGRENS = 60000, 60001
MODI = {0: "Eigen verbruik", 1: "Tijdsschema", 3: "Gestuurd", 4: "Eigen instelling", 6: "AI-modus", 7: "Dynamische prijs"}


async def anker_lezen(mb):
    """Alles wat het paneel van de accu wil weten, in één keer (input-registers 10000–10039, holding 10064 en 60000–60003)."""
    r = await mb.lees(10000, 40)
    h = await mb.lees(WERKMODUS, 1, functie=3)
    g = await mb.lees(LAADGRENS, 4, functie=3)
    return {"status": {1: "Net", 2: "Los van het net", 3: "Stand-by", 4: "Storing"}.get(r[0], str(r[0])),
            "accu_status": {0: "In rust", 1: "Laden", 2: "Ontladen"}.get(r[1], str(r[1])),
            "accu": s32(r, 8),                    # + ontladen, − laden (W)
            "net_anker": s32(r, 12), "last": s32(r, 10),
            "accu_soc": r[14], "soh": r[15],
            "geladen_kwh": u32(r, 22) / 10, "ontladen_kwh": u32(r, 24) / 10,
            "laadbaar": s32(r, 36), "ontlaadbaar": s32(r, 38),
            "werkmodus": h[0], "werkmodus_naam": MODI.get(h[0], str(h[0])),
            "laadgrens": g[0], "ontlaadgrens": g[1], "reserve": g[2]}
