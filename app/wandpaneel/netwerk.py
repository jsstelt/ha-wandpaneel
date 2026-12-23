"""Apparaten herkennen op MAC-adres, zodat een nieuw IP-adres (bv. na een stroomstoring) vanzelf wordt gevonden.

Werkt doordat de container in het host-netwerk draait: de server ziet de ARP-tabel (IP → MAC) van het eigen netwerk.
- Leren: van elk adres in de instellingen waarvan de bron het doet, onthouden we het MAC-adres (één keer; een
  bekend MAC wordt nooit vanzelf overschreven, zodat een ander apparaat op een oud IP het niet kan 'overnemen').
- Herstellen: zit een bekend MAC niet meer op zijn IP, dan wordt het netwerk kort afgetast (zodat de ARP-tabel
  gevuld is), het nieuwe IP opgezocht en in de instellingen gezet. Daarna starten de bronnen opnieuw.
Sleutels in cfg["netwerk"]["macs"]: "homewizard.host", "homewizard.water", "solaredge.host#1", "meters.<id>",
"sonos.<id>", ... Het werkt alleen binnen hetzelfde netwerk (/24) als de server.
"""
import asyncio
import ipaddress
import logging
import time
from pathlib import Path

log = logging.getLogger("wandpaneel.netwerk")
ARP = Path("/proc/net/arp")
VEEG_POORTEN = (80, 443, 1400, 1502)
INTERVAL = 60                       # elke minuut kijken
VEEG_MIN = 300                      # hooguit elke 5 minuten het netwerk aftasten


def arp_tabel():
    """{ip: mac} van alle volledige ARP-regels."""
    try:
        regels = ARP.read_text().splitlines()[1:]
    except OSError:
        return {}
    uit = {}
    for r in regels:
        d = r.split()
        if len(d) >= 4 and d[2] != "0x0" and d[3] != "00:00:00:00:00:00":
            uit[d[0]] = d[3].lower()
    return uit


def _is_ip(s):
    try:
        ipaddress.IPv4Address(s)
        return True
    except ValueError:
        return False


def adressen(cfg):
    """Alle IP-adressen in de instellingen: [(sleutel, bron, ip, zetter)]. De zetter vervangt alleen dat ene adres."""
    uit = []
    for naam, b in (cfg.get("bronnen") or {}).items():
        if not isinstance(b, dict) or not b.get("aan"):
            continue
        for veld in ("host", "water", "modbus"):        # modbus: thuisaccu (Anker) via Modbus TCP
            waarde = b.get(veld)
            if not isinstance(waarde, str):
                continue
            delen = [x.strip() for x in waarde.split(",")]
            for i, ip in enumerate(delen):
                if not _is_ip(ip):
                    continue
                sleutel = f"{naam}.{veld}" + (f"#{i}" if len(delen) > 1 else "")

                def zet(nieuw, b=b, veld=veld, i=i):
                    d = [x.strip() for x in b[veld].split(",")]
                    d[i] = nieuw
                    b[veld] = ", ".join(d)
                uit.append((sleutel, naam, ip, zet))
        for lijstnaam in ("lijst", "spelers"):
            for item in b.get(lijstnaam) or []:
                ip = (item.get("host") or "").strip() if isinstance(item, dict) else ""
                if item.get("id") and _is_ip(ip):
                    def zet(nieuw, item=item):
                        item["host"] = nieuw
                    uit.append((f"{naam}.{item['id']}", naam, ip, zet))
    return uit


async def veeg(eigen_ip=None):
    """Kort alle adressen in het eigen /24-netwerk aanroepen, zodat de ARP-tabel weer gevuld is."""
    bekend = list(arp_tabel())
    basis = eigen_ip or next((ip for ip in bekend if ip.startswith(("192.168.", "10.", "172."))), None)
    if not basis:
        return
    net = ipaddress.IPv4Network(basis + "/24", strict=False)
    sem = asyncio.Semaphore(96)

    async def raak(ip, poort):
        async with sem:
            try:
                _, w = await asyncio.wait_for(asyncio.open_connection(str(ip), poort), 0.8)
                w.close()
            except Exception:                         # noqa: BLE001 – dicht of geen apparaat: prima
                pass
    await asyncio.gather(*(raak(ip, p) for ip in net.hosts() for p in VEEG_POORTEN))


def _bron_ok(verzamelaar, naam, sleutel, ip=None):
    b = verzamelaar.bronnen.get(naam)
    if not b or not b.ok:
        return False
    if naam == "meters":                              # per meter: alleen een meter die zelf antwoordt
        return bool((b.waarden.get(sleutel.split(".", 1)[1]) or {}).get("ok"))
    if sleutel.startswith("anker.modbus"):            # alleen als deze accu nu zelf via Modbus antwoordt
        return b.waarden.get("via") == "modbus" and any(e.get("host") == ip for e in b.waarden.get("eenheden") or [])
    return True


def leren(cfg, verzamelaar, arp):
    """MAC-adressen onthouden van adressen die werken. Geeft True als er iets nieuws is."""
    macs = cfg.setdefault("netwerk", {}).setdefault("macs", {})
    nieuw = False
    for sleutel, naam, ip, _ in adressen(cfg):
        if sleutel not in macs and ip in arp and _bron_ok(verzamelaar, naam, sleutel, ip):
            macs[sleutel] = arp[ip]
            nieuw = True
            log.info("MAC onthouden: %s = %s (%s)", sleutel, arp[ip], ip)
    return nieuw


def herstellen(cfg, arp, historie=None):
    """Adressen waarvan het MAC nu op een ander IP zit, bijwerken. Geeft de lijst wijzigingen [(sleutel, oud, nieuw)]."""
    macs = (cfg.get("netwerk") or {}).get("macs") or {}
    per_mac = {}
    for ip, mac in arp.items():
        per_mac.setdefault(mac, ip)
    wijz = []
    for sleutel, naam, ip, zet in adressen(cfg):
        mac = macs.get(sleutel)
        if not mac or arp.get(ip) == mac:
            continue
        nieuw = per_mac.get(mac)
        if nieuw and nieuw != ip:
            zet(nieuw)
            wijz.append((sleutel, ip, nieuw))
            if historie is not None and naam == "solaredge":   # historie per omvormer staat onder zijn IP
                historie.hernoemen(f"se:{ip}", f"se:{nieuw}")
    return wijz


def te_zoeken(cfg, arp):
    """Zijn er bekende MAC-adressen die niet (meer) op hun IP staan?"""
    macs = (cfg.get("netwerk") or {}).get("macs") or {}
    return any(macs.get(s) and arp.get(ip) != macs[s] for s, _, ip, _ in adressen(cfg))


async def bewaken(cfg, verzamelaar, opslaan, historie=None):
    """Achtergrondtaak: leren en herstellen. opslaan() bewaart de instellingen."""
    laatste_veeg = 0.0
    await asyncio.sleep(90)                           # bronnen eerst laten opstarten
    while True:
        try:
            arp = arp_tabel()
            if leren(cfg, verzamelaar, arp):
                opslaan(cfg)
            if te_zoeken(cfg, arp) and time.monotonic() - laatste_veeg > VEEG_MIN:
                laatste_veeg = time.monotonic()
                await veeg()
                await asyncio.sleep(2)
                arp = arp_tabel()
            wijz = herstellen(cfg, arp, historie)
            if wijz:
                for s, oud, nieuw in wijz:
                    log.warning("apparaat verhuisd: %s %s → %s", s, oud, nieuw)
                cfg.setdefault("netwerk", {})["laatst"] = {"tijd": int(time.time()), "wijzigingen": wijz}
                opslaan(cfg)
                await verzamelaar.starten(cfg)
        except asyncio.CancelledError:
            raise
        except Exception as e:                        # noqa: BLE001
            log.warning("netwerk bewaken: %s", e)
        await asyncio.sleep(INTERVAL)
