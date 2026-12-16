"""TP-Link Tapo-stekkers, lokaal (bibliotheek `tapo`, ook het nieuwe TPAP-protocol).

De stekkers vragen voor de versleutelde verbinding het e-mailadres en wachtwoord van het Tapo-account; die worden
alleen lokaal gebruikt (er gaat niets naar de cloud). P100/P105: aan/uit. P110/P115: ook vermogen en verbruik.
Een totale meterstand kent een Tapo-stekker niet: kWh = opgetelde vorige maanden + verbruik deze maand (van de stekker
zelf), bewaard in /data/tapo-tellers.json zodat 'vandaag', 'deze maand' en 'dit jaar' net zo werken als bij HomeWizard.
"""
import asyncio
import json
import logging
import os
import time

log = logging.getLogger("wandpaneel.tapo")
TELLERS = os.path.join(os.environ.get("WANDPANEEL_DATA", "/data"), "tapo-tellers.json")
METEN = ("P110", "P115", "P110M", "P111")     # modellen met energiemeting
INTERVAL = 10                                   # seconden tussen twee keer aflezen per stekker


def _naam(n):
    """In de ruwe info is de naam uit de Tapo-app base64."""
    import base64
    try:
        return base64.b64decode(n or "").decode() or ""
    except Exception:                           # noqa: BLE001
        return n or ""


class Tapo:
    def __init__(self, cfg):
        cfg = cfg or {}
        self.account = (cfg.get("account") or "").strip()
        self.password = cfg.get("password") or ""
        self.klant = None
        self.stekkers = {}                      # host → handler
        self.model = {}                         # host → model ("P100", "P110" …)
        self.laatst = {}                        # host → (tijd, uitkomst)
        self.slot = {}                          # host → asyncio.Lock (niet twee keer tegelijk verbinden)
        try:
            with open(TELLERS) as f:
                self.tellers = json.load(f)
        except Exception:                       # noqa: BLE001
            self.tellers = {}

    @property
    def ingesteld(self):
        return bool(self.account and self.password)

    def _api(self):
        if self.klant is None:
            from tapo import ApiClient
            self.klant = ApiClient(self.account, self.password, timeout_s=8)
        return self.klant

    async def _handler(self, host):
        if host not in self.stekkers:
            api = self._api()
            h = await api.p100(host)            # eerst als gewone stekker; ruwe info (P100 mist velden van de P110)
            info = await h.get_device_info_json()
            self.model[host] = str(info.get("model") or "").upper()
            if self.model[host].startswith(METEN):
                h = await api.p110(host)
            self.stekkers[host] = h
        return self.stekkers[host]

    def _kwh(self, host, maand_wh):
        """Doorlopende meterstand uit het verbruik van deze maand (dat de stekker zelf bijhoudt)."""
        nu = time.strftime("%Y-%m")
        t = self.tellers.setdefault(host, {"maand": nu, "basis": 0.0, "laatst": 0.0})
        kwh = (maand_wh or 0) / 1000
        if t["maand"] != nu:                    # nieuwe maand: vorige maand bij de basis
            t["basis"] = round(t["basis"] + t["laatst"], 4)
            t["maand"] = nu
        t["laatst"] = kwh
        self._bewaar()
        return round(t["basis"] + kwh, 4)

    def _bewaar(self):
        try:
            tmp = TELLERS + ".tmp"
            with open(tmp, "w") as f:
                json.dump(self.tellers, f)
            os.replace(tmp, TELLERS)
        except Exception as e:                  # noqa: BLE001
            log.warning("tellers bewaren: %s", e)

    async def lezen(self, host):
        """{"ok", "aan", "w", "kwh", "type", "product"} van één stekker (hooguit eens per INTERVAL s echt gevraagd)."""
        if not self.ingesteld:
            return {"ok": False, "fout": "vul bij Plugin-instellingen → TP-Link Tapo je Tapo-account in"}
        oud = self.laatst.get(host)
        if oud and time.time() - oud[0] < INTERVAL:
            return oud[1]
        async with self.slot.setdefault(host, asyncio.Lock()):
            try:
                h = await self._handler(host)
                info = await h.get_device_info_json()
                model = self.model.get(host, "")
                uit = {"ok": True, "aan": bool(info.get("device_on")), "w": None, "kwh": None,
                       "type": "TAPO-" + (model.split("(")[0] or "STEKKER"), "product": "Tapo " + (model.split("(")[0] or ""),
                       "tapo_naam": _naam(info.get("nickname")),
                       "data": {"rssi": info.get("rssi"), "fw": info.get("fw_ver"), "aan_sinds_s": info.get("on_time")}}
                if model.startswith(METEN):
                    p = (await h.get_current_power()).to_dict()
                    e = (await h.get_energy_usage()).to_dict()
                    uit["w"] = p.get("current_power")
                    uit["kwh"] = self._kwh(host, e.get("month_energy"))
                    uit["data"]["vandaag_wh"] = e.get("today_energy")
            except Exception as e:              # noqa: BLE001
                self.stekkers.pop(host, None)   # volgende keer opnieuw verbinden
                tekst = str(e) or type(e).__name__
                if "credential" in tekst.lower() or "auth" in tekst.lower() or "1501" in tekst or "-1501" in tekst:
                    tekst = "inloggen geweigerd: controleer het Tapo-account (e-mail en wachtwoord)"
                uit = {"ok": False, "fout": tekst[:160]}
            self.laatst[host] = (time.time(), uit)
            return uit

    async def schakelen(self, host, aan):
        async with self.slot.setdefault(host, asyncio.Lock()):
            h = await self._handler(host)
            await (h.on() if aan else h.off())
        oud = self.laatst.get(host)
        if oud and oud[1].get("ok"):
            oud[1]["aan"] = bool(aan)

    async def zoeken(self, broadcast="255.255.255.255", wacht=5):
        """Tapo-stekkers op het netwerk (broadcast, zonder inloggen): [{"host", "model"}]. Twee rondes: UDP valt soms weg."""
        from tapo import ApiClient
        api = self.klant or ApiClient(self.account or "zoeken", self.password or "zoeken", timeout_s=8)
        gevonden = {}
        for _ in range(2):
            try:
                async for r in await api.discover_devices_raw(broadcast, timeout_s=wacht):
                    try:
                        d = r.get().to_dict()
                    except Exception:           # noqa: BLE001
                        continue
                    res = (d.get("message") or {}).get("result") or {}
                    if str(res.get("device_type", "")).upper() == "SMART.TAPOPLUG":
                        ip = res.get("ip") or d.get("ip")
                        gevonden[ip] = {"host": ip, "model": str(res.get("device_model") or "").split("(")[0], "mac": res.get("mac", "")}
            except Exception as e:              # noqa: BLE001
                log.warning("tapo zoeken: %s", e)
        uit = sorted(gevonden.values(), key=lambda x: tuple(int(p) for p in x["host"].split(".") if p.isdigit()))
        if self.ingesteld:                      # met account: ook de naam uit de Tapo-app
            for x in uit:
                r = await self.lezen(x["host"])
                x["naam"], x["ok"], x["fout"] = r.get("tapo_naam", ""), r.get("ok"), r.get("fout", "")
        return uit
