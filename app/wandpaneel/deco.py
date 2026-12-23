"""TP-Link Deco (mesh-wifi) lokaal via de webinterface van de hoofd-Deco (bibliotheek tplinkrouterc6u voor het inloggen).

Alleen lichte verzoeken, elke 5 minuten: de lijst met Deco's (admin/device, met wie aan wie hangt) en het WAN-adres.
De apparatenlijst (admin/client?form=client_list) vragen we NOOIT op: op de X50 liep de webserver daarop vast en viel
de hoofd-Deco even weg (23-12-2026, heel het internet een minuut uit). Na een fout wacht het paneel 30 minuten.

Aantal apparaten: een schatting uit de MAC-adressen die de Deco's achter hun bedrade poorten zien (geen exacte telling).
Extern IP: het WAN-adres van de hoofd-Deco; is dat een privé-adres (Deco achter een modem), dan via api.ipify.org.
Config (bronnen.deco): {"aan", "host", "password"}.
"""
import asyncio
import ipaddress
import json
import logging
import time

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.deco")
PAUZE_NA_FOUT = 1800


def _mac(m):
    return str(m or "").upper().replace(":", "-")


class Deco(Bron):
    naam = "deco"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 300
        self.client = None
        self.rust_tot = 0
        self.publiek = (None, 0)                           # (adres, tijd)

    def _client(self):
        from tplinkrouterc6u import TPLinkDecoClient
        if self.client is None:
            host = (self.cfg.get("host") or "192.168.2.1").strip()
            self.client = TPLinkDecoClient(host if host.startswith("http") else "http://" + host,
                                           self.cfg["password"], timeout=20, verify_ssl=False)   # eigen certificaat
            self.client.authorize()
        return self.client

    def _lees(self):
        try:
            c = self._client()
            decos = c._fetch_devices()                                         # admin/device?form=device_list
            time.sleep(2)                                                      # de Deco rustig aan
            wan = c.request("admin/network?form=wan_ipv4", json.dumps({"operation": "read"}))
            return decos, wan
        except Exception:
            self.client = None
            raise

    async def _extern(self, sessie, wan_ip):
        try:
            if wan_ip and not ipaddress.ip_address(wan_ip).is_private:
                return wan_ip
        except ValueError:
            pass
        adres, t = self.publiek
        if time.time() - t > 1800:
            try:
                async with sessie.get("https://api.ipify.org", timeout=aiohttp.ClientTimeout(total=8)) as r:
                    if r.status == 200:
                        adres = (await r.text()).strip()[:45]
            except Exception as e:                                             # noqa: BLE001
                log.info("extern IP: %s", e)
            self.publiek = (adres, time.time())
        return adres

    async def ophalen(self, sessie):
        if not self.cfg.get("password"):
            raise RuntimeError("vul het beheerwachtwoord van de Deco in")
        if time.time() < self.rust_tot:
            raise RuntimeError(self.fout or "even rust na een fout")
        try:
            decos, wan = await asyncio.to_thread(self._lees)
        except Exception:
            self.rust_tot = time.time() + PAUZE_NA_FOUT
            raise
        eigen = set()                                      # adressen van de Deco's zelf (niet meetellen)
        for d in decos:
            for k in ("mac", "bssid_2g", "bssid_5g", "bssid_sta_2g", "bssid_sta_5g"):
                if d.get(k):
                    eigen.add(_mac(d[k])[3:14])            # zonder eerste byte (lokale variant) en laatste byte
        gezien = set()
        for d in decos:
            for p in d.get("wired_port_list") or []:
                m = _mac(p.get("mac"))
                if m and m[3:14] not in eigen:
                    gezien.add(m)
        per_mac = {_mac(d.get("mac")): d for d in decos}
        lijst = []
        for d in decos:
            soort = d.get("connection_type") or []
            kabel = "wired" in soort
            sig = d.get("signal_level") or {}
            vorige = _mac(d.get("previous"))
            lijst.append({
                "id": _mac(d.get("mac")), "naam": d.get("nickname") or d.get("device_model") or "Deco",
                "eigen": bool(d.get("custom_nickname")),             # zelf gekozen naam (anders een standaardnaam uit de app)
                "model": d.get("device_model") or "", "ip": d.get("device_ip") or "",
                "hoofd": d.get("role") == "master", "online": d.get("group_status") == "connected",
                "internet": d.get("inet_status") == "online",
                "ouder": vorige if vorige in per_mac else None,
                "verbinding": "kabel" if kabel else "draadloos" if soort else "",
                "snelheid": int(d["backhual_speed"]) if str(d.get("backhual_speed") or "").isdigit() else None,
                "signaal": max((int(v) for v in sig.values() if str(v).isdigit()), default=None) if not kabel else None,
                "firmware": (d.get("software_ver") or "").split(" ")[0],
            })
        lijst.sort(key=lambda x: (not x["hoofd"], x["naam"].lower()))
        ip = ((wan.get("wan") or {}).get("ip_info") or {})
        hoofd = next((x for x in lijst if x["hoofd"]), None)
        return {
            "decos": lijst, "aantal": len(gezien),
            "internet": hoofd["internet"] if hoofd else None,
            "wan_ip": ip.get("ip") or "", "extern_ip": await self._extern(sessie, ip.get("ip")),
            "verbinding": (wan.get("wan") or {}).get("dial_type") or "",
        }

    async def sluiten(self):
        try:
            if self.client:
                await asyncio.to_thread(self.client.logout)
        except Exception:                                  # noqa: BLE001
            pass
