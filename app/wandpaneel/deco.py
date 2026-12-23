"""TP-Link Deco (mesh-wifi) lokaal via de webinterface van de hoofd-Deco (bibliotheek tplinkrouterc6u).

Alleen lezen: of het internet werkt, de Deco's in het mesh, welke apparaten verbonden zijn (met hun snelheid)
en wie er thuis is: een telefoon die je bij Instellingen aan een naam koppelt telt als "thuis" zolang hij in de
laatste THUIS_MIN minuten verbonden was (telefoons laten de wifi in slaap soms even los).

Inloggen met het beheerwachtwoord van de Deco (hetzelfde als in de Deco-app bij lokaal beheer).
Config (bronnen.deco): {"aan", "host", "password", "personen": {mac: naam}}.
"""
import asyncio
import time

from .bronnen import Bron

THUIS_MIN = 10


class Deco(Bron):
    naam = "deco"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = 60
        self.client = None
        self.gezien = {}                                   # mac → laatste keer verbonden
        self.thuis = {}                                    # mac → sinds wanneer thuis (epoch)

    def _client(self):
        from tplinkrouterc6u import TPLinkDecoClient
        if self.client is None:
            host = (self.cfg.get("host") or "192.168.2.1").strip()
            self.client = TPLinkDecoClient(host if host.startswith("http") else "http://" + host,
                                           self.cfg["password"], timeout=30)
            self.client.authorize()
        return self.client

    def _lees(self):
        try:
            c = self._client()
            return c.get_status(), c.get_mesh_nodes()
        except Exception:
            self.client = None                             # volgende keer opnieuw inloggen
            raise

    async def ophalen(self, sessie):
        if not self.cfg.get("password"):
            raise RuntimeError("vul het beheerwachtwoord van de Deco in")
        st, nodes = await asyncio.to_thread(self._lees)
        nu = time.time()
        apparaten = []
        for d in st.devices or []:
            mac = str(d.macaddr).upper().replace("-", ":")
            self.gezien[mac] = nu
            soort = getattr(d.type, "name", str(d.type)).lower()
            apparaten.append({"mac": mac, "naam": d.hostname or mac, "ip": d.ipaddr,
                              "soort": "kabel" if "wired" in soort else "gast" if "guest" in soort else "wifi",
                              "down": d.down_speed, "up": d.up_speed})
        apparaten.sort(key=lambda a: a["naam"].lower())
        personen = []
        for mac, naam in (self.cfg.get("personen") or {}).items():
            if not naam:
                continue
            mac = mac.upper().replace("-", ":")
            thuis = nu - self.gezien.get(mac, 0) < THUIS_MIN * 60
            if thuis and mac not in self.thuis:
                self.thuis[mac] = int(nu)
            elif not thuis:
                self.thuis.pop(mac, None)
            personen.append({"naam": naam, "thuis": thuis, "sinds": self.thuis.get(mac),
                             "gezien": int(self.gezien[mac]) if mac in self.gezien else None})
        mesh = [{"naam": n.name or n.model, "model": n.model, "hoofd": n.role == "master",
                 "online": str(n.group_status or "").lower() in ("connected", "online", ""), "ip": str(n.ipaddr or "")}
                for n in nodes]
        hoofd = next((n for n in nodes if n.role == "master"), None)
        internet = str(getattr(hoofd, "internet_status", "") or "").lower()
        return {
            "internet": None if not internet else internet in ("online", "connected"),
            "wan_ip": str(getattr(st, "_wan_ipv4_addr", None) or ""),
            "mesh": mesh, "apparaten": apparaten, "aantal": st.clients_total,
            "wifi": st.wifi_clients_total, "kabel": st.wired_total, "gasten": st.guest_clients_total,
            "gast_aan": bool(st.guest_2g_enable or st.guest_5g_enable),
            "personen": personen,
        }

    async def sluiten(self):
        try:
            if self.client:
                self.client.logout()
        except Exception:                                  # noqa: BLE001
            pass
