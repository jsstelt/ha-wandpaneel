"""Databronnen. Elke bron levert een dict met waarden; de koppeling in de config
bepaalt welke bron welke waarde voor het dashboard levert."""
import asyncio
import logging
import time

import aiohttp

log = logging.getLogger("wandpaneel.bronnen")


class Bron:
    naam = "?"

    def __init__(self):
        self.waarden = {}
        self.ok = False
        self.fout = ""
        self.tijd = 0.0

    def status(self):
        return {"ok": self.ok, "fout": self.fout,
                "leeftijd": round(time.time() - self.tijd) if self.tijd else None,
                "waarden": self.waarden}

    def gelukt(self, waarden):
        self.waarden, self.ok, self.fout, self.tijd = waarden, True, "", time.time()

    def mislukt(self, fout):
        self.ok, self.fout = False, str(fout)[:300]
        log.warning("%s: %s", self.naam, fout)


class HomeWizard(Bron):
    """P1-meter, lokale API v1 (in de HomeWizard-app: Instellingen → Meters → Lokale API aan)."""
    naam = "homewizard"
    interval = 2

    def __init__(self, cfg):
        super().__init__()
        self.host = cfg["host"].strip()
        self.water_host = (cfg.get("water") or "").strip()   # losse HomeWizard-watermeter (HWE-WTR)
        self.water, self.water_tijd = None, 0

    async def _water(self, sessie):
        """Losse watermeter: elke 10 s, zijn fout stopt de P1-meter niet."""
        if not self.water_host:
            return None
        if time.time() - self.water_tijd >= 10:
            self.water_tijd = time.time()
            try:
                async with sessie.get(f"http://{self.water_host}/api/v1/data", timeout=aiohttp.ClientTimeout(total=4)) as r:
                    r.raise_for_status()
                    d = await r.json()
                self.water = {"type": "water_meter", "unit": "m3", "bron": "HWE-WTR",
                              "value": d.get("total_liter_m3"), "lpm": d.get("active_liter_lpm")}
            except Exception as e:                       # noqa: BLE001
                log.warning("watermeter %s: %s", self.water_host, e)
                self.water = None
        return self.water

    async def ophalen(self, sessie):
        async with sessie.get(f"http://{self.host}/api/v1/data", timeout=aiohttp.ClientTimeout(total=5)) as r:
            r.raise_for_status()
            d = await r.json()
        water = await self._water(sessie)
        w = {"net": d.get("active_power_w")}
        if d.get("total_gas_m3") is not None:
            w["gas"] = d["total_gas_m3"]
        for k_in, k_uit in (("total_power_import_kwh", "import_kwh"), ("total_power_export_kwh", "export_kwh")):
            if d.get(k_in) is not None:
                w[k_uit] = d[k_in]
        w["p1"] = {k: v for k, v in d.items() if not isinstance(v, (list, dict))}   # alles voor de HomeWizard-pagina
        if isinstance(d.get("external"), list):
            w["p1"]["extern"] = d["external"]                                          # bv. watermeter/gasmeter
        if water and water.get("value") is not None:
            # losse watermeter erbij, in dezelfde vorm als een watermeter die aan de P1-meter hangt
            w["p1"]["extern"] = [x for x in w["p1"].get("extern", []) if x.get("type") != "water_meter"] + [water]
        return w


def modbus_adressen(cfg):
    """IP-adressen van de accu's (Modbus), los of gescheiden door komma's."""
    return [h.strip() for h in str(cfg.get("modbus") or "").replace(";", ",").split(",") if h.strip()]


async def anker_zoeken(net):
    """Anker-accu's op het netwerk (net = eerste drie getallen van het IP-adres): Modbus TCP (poort 502)
    die op de Anker-registers antwoordt. Alleen lezen."""
    from .modbus import Modbus, anker_lezen

    async def open_(ip):
        try:
            _, w = await asyncio.wait_for(asyncio.open_connection(ip, 502), 1)
            w.close()
            return ip
        except Exception:                               # noqa: BLE001
            return None

    async def anker(ip):
        mb = Modbus(ip)
        try:
            m = await asyncio.wait_for(anker_lezen(mb), 6)
            return {"host": ip, "soc": m["accu_soc"], "modus": m["werkmodus_naam"], "accu": m["accu"]}
        except Exception:                               # noqa: BLE001 – ander Modbus-apparaat (bv. omvormer)
            return None
        finally:
            await mb.sluiten()
    kandidaten = [ip for ip in await asyncio.gather(*(open_(f"{net}.{i}") for i in range(1, 255))) if ip]
    return [r for r in await asyncio.gather(*(anker(ip) for ip in kandidaten)) if r]


ANKER_PAUZE =__import__("os").path.join(__import__("os").environ.get("WANDPANEEL_DATA", "/data"), "anker-pauze.json")


class Anker(Bron):
    """Anker Solix Solarbank via de Anker-cloud (bibliotheek anker-solix-api)."""
    naam = "anker"

    def __init__(self, cfg, opslaan=None):
        super().__init__()
        self.cfg = cfg
        self.opslaan = opslaan
        self.interval = max(30, int(cfg.get("interval", 60)))
        self.mb = None
        self.mb_fout_sinds, self.mb_zocht = 0.0, 0.0     # voor het opnieuw zoeken van de accu (nieuw IP-adres)
        if modbus_adressen(cfg):
            self.interval = 5                            # lokaal: vaak uitlezen kan
        self.api = None
        self.details_tijd = 0
        self.login_na = 0                                # na een geweigerde login pas dan opnieuw (unix-tijd)
        self.login_fout = ""
        try:                                             # pauze overleeft een herstart of update (Bewaar heft hem op)
            import json
            p = json.load(open(ANKER_PAUZE))
            self.login_na, self.login_fout = float(p.get("tot") or 0), str(p.get("fout") or "")
        except Exception:                                # noqa: BLE001
            pass

    def pauzeren(self, fout):
        import json
        # 26161/429 = Anker blokkeert het IP-adres 24 uur (elke poging verlengt dat); andere weigeringen: 6 uur
        # 36 uur i.p.v. 24: een poging precies na 24 uur valt vaak nog net in de ban en verlengt hem weer
        uren = 36 if any(c in str(fout) for c in ("26161", "429", "too soon")) else 6
        self.login_na, self.login_fout = time.time() + uren * 3600, str(fout)[:200]
        try:
            with open(ANKER_PAUZE, "w") as f:
                json.dump({"tot": self.login_na, "fout": self.login_fout}, f)
        except OSError:
            pass

    async def _modbus(self):
        """Lokaal via Modbus TCP (aan te zetten in de Anker-app): elke 5 seconden, zonder Anker-account.
        Meerdere accu's (elk een eigen IP-adres) worden samengeteld: vermogen opgeteld, lading gemiddeld."""
        from .modbus import Modbus, anker_lezen
        if self.mb is None:
            self.mb = {h: Modbus(h) for h in modbus_adressen(self.cfg)}
        uit, fouten = [], []
        for h, mb in self.mb.items():
            try:
                uit.append({"host": h, **await anker_lezen(mb)})
            except Exception as e:                       # noqa: BLE001 – één accu weg: de rest telt nog
                fouten.append(f"{h}: {e}")
        if fouten:
            await self._opnieuw_zoeken([f.split(":")[0] for f in fouten])
        else:
            self.mb_fout_sinds = 0.0
        if not uit:
            raise RuntimeError("geen accu bereikbaar via Modbus (" + "; ".join(fouten)[:200] + ")")
        som = lambda k: sum(x.get(k) or 0 for x in uit)   # noqa: E731
        m = dict(uit[0]) if len(uit) == 1 else {
            **uit[0], "accu": som("accu"), "last": som("last"), "net_anker": som("net_anker"),
            "accu_soc": round(som("accu_soc") / len(uit)), "soh": round(som("soh") / len(uit)),
            "geladen_kwh": som("geladen_kwh"), "ontladen_kwh": som("ontladen_kwh"),
            "laadbaar": som("laadbaar"), "ontlaadbaar": som("ontlaadbaar")}
        m["accu_status"] = "Laden" if m["accu"] < -5 else "Ontladen" if m["accu"] > 5 else "In rust"
        naam = self.cfg.get("naam") or "Solarbank Max AC"
        return {**m, "zon": 0.0, "accu_uit": 0.0, "geen_accu": False, "via": "modbus", "fouten": fouten,
                "apparaat": naam if len(self.mb) == 1 else f"{len(self.mb)} accu's", "eenheden": uit}

    async def _opnieuw_zoeken(self, weg):
        """Accu antwoordt niet meer op zijn adres (bv. na een stroomstoring een ander IP-adres van de router):
        na 2 minuten zelf het netwerk afzoeken (hooguit elke 10 minuten) en het nieuwe adres bewaren."""
        nu = time.time()
        if not self.mb_fout_sinds:
            self.mb_fout_sinds = nu
        if nu - self.mb_fout_sinds < 120 or nu - self.mb_zocht < 600:
            return
        self.mb_zocht = nu
        net = ".".join(weg[0].split(".")[:3])
        try:
            gevonden = [a["host"] for a in await anker_zoeken(net) if a["host"] not in self.mb]
        except Exception as e:                           # noqa: BLE001
            log.warning("Anker: opnieuw zoeken mislukt: %s", e)
            return
        if not gevonden:
            log.info("Anker: accu niet bereikbaar op %s en niet elders op %s.x gevonden", ", ".join(weg), net)
            return
        nieuw = {h: gevonden.pop(0) for h in weg if gevonden}
        from .modbus import Modbus
        for oud in nieuw:
            try:
                await self.mb[oud].sluiten()
            except Exception:                            # noqa: BLE001
                pass
        self.mb = {nieuw.get(h, h): (Modbus(nieuw[h]) if h in nieuw else mb) for h, mb in self.mb.items()}
        self.cfg["modbus"] = ", ".join(self.mb)
        log.warning("Anker: accu op een nieuw adres gevonden (%s), bewaard", ", ".join(f"{a} → {b}" for a, b in nieuw.items()))
        self.mb_fout_sinds = 0.0
        if self.opslaan:
            try:
                self.opslaan()
            except Exception as e:                       # noqa: BLE001
                log.warning("Anker: nieuw adres bewaren mislukt: %s", e)

    async def sluiten(self):
        for mb in (getattr(self, "mb", None) or {}).values():
            await mb.sluiten()

    async def ophalen(self, sessie):
        if modbus_adressen(self.cfg):
            return await self._modbus()
        if self.cfg.get("account") is False:
            raise RuntimeError("Anker-account staat uit en er is geen Modbus-adres: zoek de accu bij Plugin-instellingen → Anker")
        from anker_solix_api import api as solix   # pas laden als Anker aan staat
        if self.api is None:
            if time.time() < self.login_na:
                wanneer = time.strftime("%d-%m %H:%M", time.localtime(self.login_na))
                if "26161" in self.login_fout or "429" in self.login_fout:
                    raise RuntimeError(f"Anker blokkeert je internetadres tijdelijk ({self.login_fout}), meestal een etmaal; "
                                       "elke nieuwe poging verlengt dat. Het paneel wacht tot " + wanneer + ". Sneller: "
                                       "herstart je router (nieuw IP-adres) en tik daarna bij Anker op Bewaar.")
                raise RuntimeError(f"Anker weigerde het inloggen ({self.login_fout}). Het paneel probeert het niet meer "
                                   "vanzelf, zodat je account niet geblokkeerd raakt: controleer e-mail en wachtwoord bij "
                                   "Plugin-instellingen → Anker en tik op Bewaar (of wacht tot " + wanneer + ")")
            self.api = solix.AnkerSolixApi(self.cfg["email"], self.cfg["password"],
                                           self.cfg.get("land", "NL"), sessie, log)
            # de login (token) bewaren in /data: anders logt het paneel na elke update opnieuw in, en na te vaak
            # inloggen weigert Anker een tijd lang (fout 26161)
            try:
                import hashlib
                import os
                map_ = os.environ.get("WANDPANEEL_DATA", "/data")
                naam = hashlib.sha1(self.cfg["email"].lower().encode()).hexdigest()[:12]
                self.api.apisession._authFile = os.path.join(map_, f"anker-login-{naam}.json")
            except Exception:                            # noqa: BLE001 – dan de standaardplek van de bibliotheek
                pass
            # inloggen gebeurt vanzelf bij de eerste update-aanroep
        if time.time() - self.details_tijd > 600:
            await self.api.update_sites()
            await self.api.update_device_details()
            self.details_tijd = time.time()
        else:
            await self.api.update_sites()
        apparaten = list(self.api.devices.values())
        bank = next((d for d in apparaten if d.get("type") == "solarbank" or "battery_soc" in d), None)
        meter = next((d for d in apparaten if d.get("type") == "smartmeter"), None)

        def f(d, k):
            try:
                return float(d.get(k))
            except (TypeError, ValueError):
                return None
        uit = {"accu_soc": None, "zon": None, "accu_uit": None, "accu": None, "geen_accu": bank is None}
        if bank:
            laden = f(bank, "charging_power")            # + = laden, − = ontladen
            # de losse velden laden/ontladen zijn betrouwbaarder: charging_power bleef soms op een oude 0 staan
            bl, bo = f(bank, "bat_charge_power"), f(bank, "bat_discharge_power")
            if bl is not None or bo is not None:
                laden = (bl or 0) - (bo or 0)
            uit.update(accu_soc=f(bank, "battery_soc"), zon=f(bank, "input_power"),
                       accu_uit=f(bank, "output_power"),   # wat de Solarbank aan huis levert
                       accu=-laden if laden is not None else None,
                       apparaat=bank.get("name") or bank.get("device_pn") or "Solarbank")
        if meter:
            # Anker-meter (bv. SOLIX P1 Meter): live waarden alleen als hij in een systeem met accu zit
            afname, terug = f(meter, "grid_to_home_power"), f(meter, "photovoltaic_to_grid_power")
            pn = meter.get("device_pn") or ""
            uit["meter"] = (meter.get("alias_name") or meter.get("name")
                            or {"AE1R0": "SOLIX P1 Meter", "A17X7": "SOLIX Smart Meter"}.get(pn) or "Anker-meter")
            if afname is not None or terug is not None:
                uit["net"] = (afname or 0) - (terug or 0)
        uit["geen_apparaten"] = not bank and not meter   # wel ingelogd, (nog) niets aan het account gekoppeld
        return uit


class Meters(Bron):
    """Losse HomeWizard kWh-meters/stekkers (lokale API v1), bv. laadpaal of airco.
    Config: {"lijst": [{"id", "naam", "host", "soort"}]}. Eén mislukte meter stopt de rest niet."""
    naam = "meters"
    interval = 3

    def __init__(self, cfg, tapo_cfg=None):
        super().__init__()
        # HomeWizard-meters alleen als die plugin aan staat, Tapo-stekkers (merk "tapo") alleen met de Tapo-plugin aan
        self.tapo = None
        if (tapo_cfg or {}).get("aan"):
            from .tapo import Tapo
            self.tapo = Tapo(tapo_cfg)
        hw = cfg.get("aan", False)
        self.lijst = [m for m in cfg.get("lijst", []) if m.get("host", "").strip()
                      and ((m.get("merk") == "tapo" and self.tapo) or (m.get("merk") != "tapo" and hw))]
        self.info = {}                                   # host → {"type", "product"} (één keer opgehaald)

    async def _een(self, sessie, m):
        host = m["host"].strip()
        if m.get("merk") == "tapo":
            return await self.tapo.lezen(host)
        t = aiohttp.ClientTimeout(total=4)
        try:
            if host not in self.info:
                async with sessie.get(f"http://{host}/api", timeout=t) as r:
                    r.raise_for_status()
                    i = await r.json()
                self.info[host] = {"type": i.get("product_type"), "product": i.get("product_name")}
            async with sessie.get(f"http://{host}/api/v1/data", timeout=t) as r:
                r.raise_for_status()
                d = await r.json()
            uit = {"ok": True, "w": d.get("active_power_w"), "kwh": d.get("total_power_import_kwh"),
                   "data": {k: v for k, v in d.items() if not isinstance(v, (list, dict))}, **self.info[host]}
            if self.info[host]["type"] == "HWE-SKT":     # Energy Socket: aan/uit en kinderslot
                async with sessie.get(f"http://{host}/api/v1/state", timeout=t) as r:
                    s = await r.json()
                uit.update(aan=s.get("power_on"), slot=s.get("switch_lock"))
            return uit
        except Exception as e:                           # noqa: BLE001
            return {"ok": False, "fout": str(e)[:120] or type(e).__name__}

    async def schakelen(self, sessie, mid, aan):
        m = next((m for m in self.lijst if m["id"] == mid), None)
        if m and m.get("merk") == "tapo":
            await self.tapo.schakelen(m["host"].strip(), bool(aan))
            if mid in self.waarden:
                self.waarden[mid]["aan"] = bool(aan)
            return
        if not m or self.info.get(m["host"].strip(), {}).get("type") != "HWE-SKT":
            raise KeyError(mid)
        if (self.waarden.get(mid) or {}).get("slot"):
            raise RuntimeError("deze stekker staat op slot (in de HomeWizard-app)")
        async with sessie.put(f"http://{m['host'].strip()}/api/v1/state", json={"power_on": bool(aan)},
                              timeout=aiohttp.ClientTimeout(total=4)) as r:
            r.raise_for_status()
        if mid in self.waarden:
            self.waarden[mid]["aan"] = bool(aan)

    async def ophalen(self, sessie):
        uit = await asyncio.gather(*(self._een(sessie, m) for m in self.lijst))
        w = {m["id"]: u for m, u in zip(self.lijst, uit)}
        if self.lijst and not any(u["ok"] for u in uit):
            raise RuntimeError("geen enkele meter bereikbaar")
        return w


async def hw_zoeken(sessie, net):
    """Alle HomeWizard-apparaten op het netwerk; ook die met de lokale API nog uit."""
    async def een(ip):
        try:
            async with sessie.get(f"http://{ip}/api", timeout=aiohttp.ClientTimeout(total=3)) as r:   # sommige (watermeter) zijn traag
                d = await r.json(content_type=None)
            if r.status == 200 and isinstance(d, dict) and d.get("product_type"):
                return {"host": ip, "type": d["product_type"], "product": d.get("product_name"), "api": True}
            if r.status == 403 and isinstance(d, dict) and (d.get("error") or {}).get("id") == 202:
                return {"host": ip, "type": None, "product": None, "api": False}
        except Exception:                                # noqa: BLE001
            pass
        return None
    res = await asyncio.gather(*(een(f"{net}.{i}") for i in range(1, 255)))
    return [r for r in res if r]


SOORTEN = {"homewizard": HomeWizard, "anker": Anker, "meters": Meters}


def _maak(naam, bcfg, cfg):
    if naam == "sonos":
        from .sonos import Sonos
        return Sonos(bcfg)
    if naam == "wiim":
        from .wiim import WiiM
        return WiiM(bcfg)
    if naam == "jablotron":
        from .jablotron import Jablotron
        return Jablotron(bcfg)
    if naam == "hikvision":
        from .hikvision import Hikvision
        return Hikvision(bcfg)
    if naam == "solaredge":
        from .solaredge import SolarEdge
        return SolarEdge(bcfg)
    if naam == "cameras":
        from .camera import Cameras
        return Cameras(bcfg)
    if naam == "tado":
        from . import config
        from .tado import Tado
        return Tado(bcfg, lambda: config.opslaan(cfg))
    if naam == "adax":
        from .adax import Adax
        return Adax(bcfg)
    if naam == "hue":
        from .hue import Hue
        return Hue(bcfg)
    if naam == "nas":
        from .synology import Synology
        return Synology(bcfg)
    if naam == "tv":
        from .tv import TV
        return TV(bcfg)
    if naam == "ezviz":
        from . import config
        from .ezviz import Ezviz
        return Ezviz(bcfg, lambda: config.opslaan(cfg))
    if naam == "surepet":
        from . import config
        from .surepet import SurePet
        return SurePet(bcfg, lambda: config.opslaan(cfg))
    if naam == "dhl":
        from .dhl import DHL
        return DHL(bcfg)
    if naam == "nieuws":
        from .nieuws import Nieuws
        return Nieuws(bcfg)
    if naam == "picnic":
        from . import config
        from .picnic import Picnic
        return Picnic(bcfg, lambda: config.opslaan(cfg))
    if naam == "xsense":
        from .xsense import XSense
        return XSense(bcfg)
    if naam == "zeromouse":
        from .zeromouse import ZeroMouse
        return ZeroMouse(bcfg)
    if naam == "bambu":
        from .bambu import Bambu
        return Bambu(bcfg)
    if naam == "deco":
        from .deco import Deco
        return Deco(bcfg)
    if naam == "appletv":
        from .appletv import AppleTV
        return AppleTV(bcfg)
    if naam == "agenda":
        from .agenda import Agenda
        return Agenda(bcfg)
    if naam == "auto":
        from .auto import Auto
        return Auto(bcfg)
    if naam == "roborock":
        from .roborock import Roborock
        return Roborock(bcfg)
    if naam == "prijzen":
        from .prijzen import Prijzen
        return Prijzen(bcfg)
    if naam == "weer":
        from .weer import Weer
        return Weer(bcfg, cfg["locatie"])
    if naam == "anker":
        from . import config
        return Anker(bcfg, lambda: config.opslaan(cfg))
    if naam == "meters":
        return Meters(bcfg, cfg["bronnen"].get("tapo"))
    return SOORTEN[naam](bcfg) if naam in SOORTEN else None


class Verzamelaar:
    """Draait alle ingeschakelde bronnen in de achtergrond."""

    def __init__(self):
        self.bronnen = {}
        self.taken = []
        self.sessie = None

    async def starten(self, cfg):
        await self.stoppen()
        self.sessie = aiohttp.ClientSession()
        tapo_aan = (cfg["bronnen"].get("tapo") or {}).get("aan")
        for naam, bcfg in cfg["bronnen"].items():
            if naam == "tapo":                          # Tapo-stekkers lopen via de bron "meters"
                continue
            aan = bcfg.get("aan") or (naam == "meters" and tapo_aan)
            bron = _maak(naam, bcfg, cfg) if aan else None
            if bron:
                self.bronnen[naam] = bron
                self.taken.append(asyncio.create_task(self._lus(bron)))

    async def stoppen(self):
        for t in self.taken:
            t.cancel()
        for b in self.bronnen.values():                 # bv. Adax: opdracht die nog verstuurd moest worden
            if getattr(b, "taak", None):
                b.taak.cancel()
            if hasattr(b, "sluiten"):                   # bv. Roborock: verbinding met de robots netjes sluiten
                try:
                    await b.sluiten()
                except Exception:                       # noqa: BLE001
                    pass
        self.taken, self.bronnen = [], {}
        if self.sessie:
            await self.sessie.close()
            self.sessie = None

    async def _lus(self, bron):
        wacht = bron.interval
        while True:
            try:
                bron.gelukt(await bron.ophalen(self.sessie))
                wacht = bron.interval
            except asyncio.CancelledError:
                raise
            except Exception as e:                       # noqa: BLE001 – bron mag nooit de app stoppen
                bron.mislukt(e)
                if isinstance(bron, Anker) and not bron.mb:
                    t = str(e).lower()
                    if bron.api is not None and any(w in t for w in ("26161", "10019", "sign in", "login", "password", "account")):
                        # inloggen geweigerd: niet steeds opnieuw proberen, anders blokkeert Anker het account.
                        # Opnieuw na Bewaar bij Plugin-instellingen → Anker (bron start dan opnieuw) of na 6 uur.
                        bron.pauzeren(e)
                    bron.api = None                      # volgende keer opnieuw (met de bewaarde login als die er is)
                wacht = min(300, wacht * 2)
            wekker = getattr(bron, "wekker", None)        # bv. EZVIZ: pushmelding → meteen opnieuw ophalen
            if wekker is None:
                await asyncio.sleep(wacht)
            else:
                try:
                    await asyncio.wait_for(wekker.wait(), wacht)
                except TimeoutError:
                    pass
                wekker.clear()

    def meters(self, cfg):
        """Lijst voor de tegels 'Apparaten': naam, soort, vermogen (W) en meterstand (kWh)."""
        bron = self.bronnen.get("meters")
        uit = []
        tapo_aan, hw_aan = (cfg["bronnen"].get("tapo") or {}).get("aan"), cfg["bronnen"].get("meters", {}).get("aan")
        for m in cfg["bronnen"].get("meters", {}).get("lijst", []):
            if not m.get("host", "").strip() or not (tapo_aan if m.get("merk") == "tapo" else hw_aan):
                continue
            v = bron.waarden.get(m["id"], {}) if bron else {}
            try:                                  # vanaf dit vermogen telt het apparaat als "aan" (laadpaal: niet bij een lampje)
                drempel = max(0.0, float(m.get("drempel")))
            except (TypeError, ValueError):
                drempel = 50.0 if m.get("soort") == "auto" else 5.0
            uit.append({"id": m["id"], "naam": m.get("naam") or m["host"], "soort": m.get("soort", "stekker"), "drempel": drempel,
                        "ok": bool(v.get("ok")), "w": v.get("w"), "kwh": v.get("kwh"),
                        "type": v.get("type"), "product": v.get("product"), "aan": v.get("aan"),
                        "slot": v.get("slot"), "data": v.get("data") or {}, "merk": m.get("merk") or "homewizard",
                        "fout": v.get("fout", ""), "max_net": m.get("max_net") or None, "max_net_aan": m.get("max_net_aan") is not False and bool(m.get("max_net"))})
        return uit

    def waarden(self, cfg):
        """Waarden voor het dashboard volgens de koppeling in de config."""
        def accu_bijdrage(w):
            # Solarbank met panelen erop (1/2): wat hij aan huis levert (zon + accu). AC-gekoppelde accu (bv. Solarbank
            # Max AC, aan het stopcontact): levert 0 "uit", maar ontlaadt (+) of laadt uit het net (−) via de accu zelf
            if (w.get("accu_uit") or 0) > 0:
                return w["accu_uit"]
            return w.get("accu") or 0
        w = {}
        for sleutel, bronnaam in cfg["koppeling"].items():
            bron = self.bronnen.get(bronnaam)
            if bron and bron.ok:
                w[sleutel] = bron.waarden.get(sleutel)
        a = self.bronnen.get("anker")
        if a and a.ok:
            w["accu_uit"] = a.waarden.get("accu_uit")
        se = self.bronnen.get("solaredge")
        se_zon = se.waarden.get("zon") if se and se.ok else None
        if se_zon is not None:
            # SolarEdge-omvormer (achter de P1-meter): zon = omvormer + eventueel zon op de Solarbank
            anker_zon = (a.waarden.get("zon") or 0) if a and a.ok else 0
            w["zon"] = se_zon + anker_zon
            w["zon_kwh"] = se.waarden.get("zon_kwh")
            if w.get("net") is not None:
                w["huis"] = max(0, w["net"] + se_zon + accu_bijdrage(w))
        # verbruik in huis = net + wat de Solarbank levert (of net + zon + accu zonder Solarbank)
        elif w.get("net") is not None:
            if w.get("accu_uit") is not None:
                w["huis"] = max(0, w["net"] + accu_bijdrage(w))
            else:
                w["huis"] = max(0, w["net"] + (w.get("zon") or 0) + (w.get("accu") or 0))
        hw = self.bronnen.get("homewizard")
        if hw and hw.ok:
            for k in ("import_kwh", "export_kwh"):
                w[k] = hw.waarden.get(k)
        return w
