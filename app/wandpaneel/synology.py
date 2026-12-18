"""Synology NAS via de DSM Web API (lokaal): opslag, schijven, systeem en Hyper Backup.

Gebruik bij voorkeur een apart DSM-account voor het paneel (zonder tweestapsverificatie). Voor opslag- en
systeemgegevens moet dat account in de groep administrators zitten: DSM heeft geen alleen-lezen-beheerder.
Na een geweigerde login wacht de bron lang, zodat DSM het IP-adres van het paneel niet blokkeert.
"""
import time

import aiohttp

from .bronnen import Bron

T = aiohttp.ClientTimeout(total=10)
INLOGFOUT = {400: "gebruikersnaam of wachtwoord klopt niet", 401: "account uitgeschakeld", 402: "geen toegang",
             403: "tweestapsverificatie staat aan – gebruik een account zonder", 404: "tweestapsverificatie mislukt",
             406: "tweestapsverificatie verplicht – gebruik een account zonder", 407: "IP-adres van het paneel is geblokkeerd (Automatisch blokkeren)",
             408: "wachtwoord verlopen", 409: "wachtwoord verlopen", 410: "wachtwoord moet gewijzigd worden"}
SESSIEFOUT = {105, 106, 107, 119}           # geen rechten / sessie verlopen / onderbroken / sid ongeldig


class DSMFout(Exception):
    def __init__(self, code):
        super().__init__(f"DSM-fout {code}")
        self.code = code


class Synology(Bron):
    naam = "nas"
    interval = 60

    def __init__(self, cfg):
        super().__init__()
        self.host = (cfg.get("host") or "").strip()
        self.poort = int(cfg.get("poort") or 5000)
        self.https = bool(cfg.get("https")) or self.poort == 5001
        self.account, self.password = cfg.get("account", ""), cfg.get("password", "")
        self.sid, self.paden, self.geblokkeerd_tot = None, {}, 0.0
        self.sessie_naam = cfg.get("_sessie") or "Wandpaneel"     # back-upgebruiker: "FileStation" (geen DSM-rechten nodig)
        self.weigering = ""                                       # reden van de laatste geweigerde login
        self.backup_tijd, self.backups = 0.0, []
        self.update_tijd, self.update = 0.0, None

    @property
    def basis(self):
        return f"{'https' if self.https else 'http'}://{self.host}:{self.poort}/webapi/"

    async def _api_info(self, sessie):
        async with sessie.get(self.basis + "query.cgi", params={"api": "SYNO.API.Info", "version": "1", "method": "query",
                                                                "query": "all"}, ssl=False, timeout=T) as r:
            d = await r.json(content_type=None)
        self.paden = d.get("data") or {}

    async def _roep(self, sessie, api, methode, versie=None, **extra):
        info = self.paden.get(api)
        if not info:
            raise DSMFout(102)                              # API bestaat niet (pakket niet geïnstalleerd)
        v = versie or info.get("maxVersion", 1)
        v = max(info.get("minVersion", 1), min(v, info.get("maxVersion", v)))
        data = {"api": api, "version": str(v), "method": methode, **{k: str(w) for k, w in extra.items()}}
        if self.sid:
            data["_sid"] = self.sid
        async with sessie.post(self.basis + info.get("path", "entry.cgi"), data=data, ssl=False, timeout=T) as r:
            d = await r.json(content_type=None)
        if not d.get("success"):
            raise DSMFout((d.get("error") or {}).get("code", 0))
        return d.get("data") or {}

    async def _inloggen(self, sessie):
        if time.time() < self.geblokkeerd_tot:
            tot = time.strftime("%H:%M", time.localtime(self.geblokkeerd_tot))
            raise RuntimeError(f"{self.weigering or 'inloggen geweigerd'}; het paneel probeert het vanzelf weer om {tot} "
                               "(tik op Nu back-up om het meteen opnieuw te proberen, of pas gebruiker of wachtwoord aan)")
        try:
            d = await self._roep(sessie, "SYNO.API.Auth", "login", versie=6, account=self.account, passwd=self.password,
                                 session=self.sessie_naam, format="sid")
        except DSMFout as e:
            self.geblokkeerd_tot = time.time() + 1800         # half uur niet opnieuw: anders blokkeert DSM het paneel
            self.weigering = f"inloggen als {self.account} geweigerd: " + INLOGFOUT.get(e.code, f"code {e.code}")
            raise RuntimeError(self.weigering) from None
        self.weigering = ""
        self.sid = d.get("sid")

    async def _veilig(self, sessie, api, methode, **extra):
        """Aanroep die bij een verlopen sessie één keer opnieuw inlogt; None als de API er niet is of niet mag."""
        for poging in range(2):
            try:
                return await self._roep(sessie, api, methode, **extra)
            except DSMFout as e:
                if e.code in SESSIEFOUT and poging == 0:
                    self.sid = None
                    await self._inloggen(sessie)
                    continue
                return None
        return None

    async def gedeelde_mappen(self, sessie):
        """Gedeelde mappen waar dit account bij kan (File Station), met of er geschreven mag worden."""
        if not self.paden:
            await self._api_info(sessie)
        if not self.sid:
            await self._inloggen(sessie)
        d = await self._veilig(sessie, "SYNO.FileStation.List", "list_share", additional='["perm"]', limit=200)
        if d is None:
            raise RuntimeError("mappen ophalen lukt niet (File Station niet beschikbaar of geen rechten)")
        uit = []
        for s in d.get("shares") or []:
            perm = ((s.get("additional") or {}).get("perm") or {})
            schrijf = perm.get("acl", {}).get("write") if isinstance(perm.get("acl"), dict) else None
            if schrijf is None:
                schrijf = perm.get("share_right") == "RW" if perm.get("share_right") else None
            uit.append({"pad": s.get("path") or "/" + s.get("name", ""), "schrijven": schrijf})
        return sorted(uit, key=lambda x: x["pad"].lower())

    async def uploaden(self, sessie, map_, naam, data: bytes):
        """Bestand naar een gedeelde map op de NAS (File Station); maakt de map aan als die er nog niet is."""
        if not self.paden:
            await self._api_info(sessie)
        if not self.sid:
            await self._inloggen(sessie)
        info = self.paden.get("SYNO.FileStation.Upload")
        if not info:
            raise RuntimeError("File Station is niet beschikbaar op de NAS")
        versie = str(min(2, info.get("maxVersion", 2)))
        for poging in range(2):
            form = aiohttp.FormData()
            # api/version/method ook in het adres: DSM 7 geeft anders fout 101 (verzoek niet begrepen)
            for k, w in (("api", "SYNO.FileStation.Upload"), ("version", versie), ("method", "upload"),
                         ("path", map_), ("create_parents", "true"), ("overwrite", "true")):
                form.add_field(k, w)
            form.add_field("file", data, filename=naam, content_type="application/octet-stream")
            async with sessie.post(self.basis + info.get("path", "entry.cgi"), data=form,
                                   params={"api": "SYNO.FileStation.Upload", "version": versie, "method": "upload", "_sid": self.sid},
                                   ssl=False, timeout=aiohttp.ClientTimeout(total=60)) as r:
                d = await r.json(content_type=None)
            if d.get("success"):
                return
            code = (d.get("error") or {}).get("code", 0)
            if code in SESSIEFOUT and poging == 0:
                self.sid = None
                await self._inloggen(sessie)
                continue
            uitleg = {105: "geen rechten (geef het account schrijfrechten op die gedeelde map)",
                      401: "de NAS weigert het bestand (meestal: dit account mag niet schrijven in die map, of mag File Station niet gebruiken)", 408: "map bestaat niet",
                      407: "geen rechten op de map", 414: "bestand bestaat al", 415: "schijf vol"}
            raise RuntimeError("uploaden mislukt: " + uitleg.get(code, f"DSM-fout {code}"))

    async def ophalen(self, sessie):
        if not self.host or not self.account or not self.password:
            raise RuntimeError("vul het IP-adres, het account en het wachtwoord van de NAS in")
        if not self.paden:
            await self._api_info(sessie)
        if not self.sid:
            await self._inloggen(sessie)
        uit = {"problemen": []}
        # systeem
        s = await self._veilig(sessie, "SYNO.Core.System", "info") or {}
        uit.update(model=s.get("model"), dsm=s.get("firmware_ver"), temp=s.get("sys_temp") or s.get("temperature"),
                   heet=bool(s.get("temperature_warn") or s.get("sys_tempwarn")), aan_sinds=s.get("up_time"))
        u = await self._veilig(sessie, "SYNO.Core.System.Utilization", "get") or {}
        cpu = u.get("cpu") or {}
        if cpu:
            uit["cpu"] = sum(int(cpu.get(k) or 0) for k in ("user_load", "system_load", "other_load"))
        if (u.get("memory") or {}).get("real_usage") is not None:
            uit["geheugen"] = int(u["memory"]["real_usage"])
        net = next((n for n in u.get("network") or [] if n.get("device") == "total"), None)
        if net:
            uit.update(net_in=net.get("rx"), net_uit=net.get("tx"))
        # opslag en schijven
        st = await self._veilig(sessie, "SYNO.Storage.CGI.Storage", "load_info") or {}
        vols = []
        for v in st.get("volumes") or []:
            tot, geb = int((v.get("size") or {}).get("total") or 0), int((v.get("size") or {}).get("used") or 0)
            naam = (v.get("vol_path") or v.get("id") or "volume").replace("/volume", "Volume ")
            vols.append({"naam": naam, "totaal": tot, "gebruikt": geb, "status": v.get("status") or "normal"})
            pct = geb / tot * 100 if tot else 0
            if pct >= 90:
                uit["problemen"].append({"id": "vol-" + naam, "tekst": f"{naam} is bijna vol ({pct:.0f} %)"})
            if (v.get("status") or "normal") not in ("normal", "background"):
                uit["problemen"].append({"id": "volstatus-" + naam, "tekst": f"{naam}: {v.get('status')}"})
        schijven = []
        for d in st.get("disks") or []:
            ok = (d.get("status") or "normal") in ("normal", "initialized") and (d.get("smart_status") or "normal") in ("normal", "safe")
            schijven.append({"naam": d.get("longName") or d.get("name"), "model": (d.get("model") or "").strip(),
                             "temp": d.get("temp"), "ok": ok, "status": d.get("status")})
            if not ok:
                uit["problemen"].append({"id": "schijf-" + str(d.get("id") or d.get("name")),
                                         "tekst": f"{d.get('longName') or d.get('name')}: {d.get('smart_status') or d.get('status')}"})
        uit.update(volumes=vols, schijven=schijven)
        # Hyper Backup (eens per 10 minuten)
        if time.time() - self.backup_tijd > 600:
            self.backup_tijd = time.time()
            lijst = await self._veilig(sessie, "SYNO.Backup.Task", "list",
                                       additional='["last_bkp_time","last_bkp_result","next_bkp_time","status"]') or {}
            self.backups = [{"naam": t.get("name"), "resultaat": t.get("last_bkp_result"), "laatst": t.get("last_bkp_time"),
                             "volgende": t.get("next_bkp_time"), "bezig": t.get("status") in ("backup", "running")}
                            for t in lijst.get("task_list") or []]
        uit["backups"] = self.backups
        for b in self.backups:
            if b["resultaat"] in ("failed", "error", "partial"):
                uit["problemen"].append({"id": "backup-" + str(b["naam"]) + "-" + str(b["laatst"]),
                                         "tekst": f"Back-up {b['naam']} mislukt"})
        if uit.get("heet"):
            uit["problemen"].append({"id": "heet", "tekst": "NAS is te warm"})
        # DSM-update: eens per uur kijken
        if time.time() - self.update_tijd > 3600:
            self.update_tijd = time.time()
            up = await self._veilig(sessie, "SYNO.Core.Upgrade.Server", "check") or {}
            self.update = ((up.get("update") or {}).get("available") and (up.get("update") or {}).get("version")) or None
        uit["update"] = self.update
        return uit
