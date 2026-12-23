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
        self.interval = 300                                # rustig: de Deco-webserver is gevoelig
        self.client = None
        self.gezien = {}                                   # mac → laatste keer verbonden
        self.thuis = {}                                    # mac → sinds wanneer thuis (epoch)

    def _client(self):
        from tplinkrouterc6u import TPLinkDecoClient
        if self.client is None:
            host = (self.cfg.get("host") or "192.168.2.1").strip()
            self.client = TPLinkDecoClient(host if host.startswith("http") else "http://" + host,
                                           self.cfg["password"], timeout=30, verify_ssl=False)   # eigen certificaat van de Deco
            self.client.authorize()
        return self.client

    def _lees(self):
        try:
            # alleen de lijst met Deco's: de apparatenlijst (client_list) laat de webserver van de X50 vastlopen
            # (Bad Gateway, en daarna was de hoofd-Deco even onbereikbaar), die vragen we dus niet op
            return None, self._client().get_mesh_nodes()
        except Exception:
            self.client = None                             # volgende keer opnieuw inloggen
            raise

    async def ophalen(self, sessie):
        # stilgezet (23-12-2026): de webserver van de X50 liep vast op onze verzoeken en de hoofd-Deco viel weg
        # (heel het internet even uit). Tot de gebruiker zegt dat het weer mag, spreekt het paneel de Deco niet aan.
        raise RuntimeError("tijdelijk uitgeschakeld: het paneel spreekt de Deco niet aan")
        if not self.cfg.get("password"):
            raise RuntimeError("vul het beheerwachtwoord van de Deco in")
        st, nodes = await asyncio.to_thread(self._lees)
        nu = time.time()
        apparaten = []
        for d in (st.devices if st else []) or []:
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
            "mesh": mesh, "apparaten": apparaten, "aantal": st.clients_total if st else None,
            "gasten": st.guest_clients_total if st else 0,
            "personen": personen,
        }

    async def sluiten(self):
        try:
            if self.client:
                self.client.logout()
        except Exception:                                  # noqa: BLE001
            pass
