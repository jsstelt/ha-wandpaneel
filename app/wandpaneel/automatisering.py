"""Automatisering: scènes (één knop, meerdere acties) en regels (als dit, dan dat).

Config (cfg["automatisering"]):
  scenes: [{"id", "naam", "ico", "dashboard": bool, "acties": [actie, ...]}]
  regels: [{"id", "naam", "aan": bool, "als": trigger, "van": "HH:MM", "tot": "HH:MM", "donker": bool,
            "acties": [actie, ...]}]
Actie: {"soort": "hue"|"stekker"|"jablotron"|"muziek"|"tado"|"adax"|"stofzuiger"|"scene"|"melding"|"wacht", ...}
Trigger: {"soort": "tijd"|"zon_op"|"zon_onder"|"auto_thuis"|"auto_weg"|"auto_vol"|"kat_binnen"|"kat_buiten"|
          "deurbel"|"apparaat_klaar"|"stofzuiger_klaar"|"teruglevering"|"verbruik"|"prijs_onder"|"schakelaar", ...}
De motor kijkt elke 5 seconden naar de stand van het huis (dezelfde gegevens als het dashboard) en voert een regel
uit op het moment dat de trigger waar wordt (niet zolang hij waar blijft).
"""
import asyncio
import logging
import re
import time
from datetime import datetime

log = logging.getLogger("wandpaneel.automatisering")
PAUZE = 5 * 60                       # apparaat klaar: zo lang onder de drempel na een programma
NAWERK_W, NAWERK_MAX = 1.0, 90 * 60  # vaatwasser: droogt nog op een paar watt; klaar onder 1 W (of na 90 min)


MAX_KNOPPEN = 6                      # scèneknoppen op het dashboard: zoveel passen er naast elkaar onder de tekening


def leeg():
    return {"scenes": [], "regels": []}


def _tekst(x, n=80):
    return str(x if x is not None else "")[:n]


def _getal(x, standaard=None, lo=None, hi=None):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return standaard
    if lo is not None:
        v = max(lo, v)
    if hi is not None:
        v = min(hi, v)
    return v


def _tijd(x):
    return x if isinstance(x, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", x) else ""


def _actie_schoon(a):
    if not isinstance(a, dict):
        return None
    s = _tekst(a.get("soort"), 20)
    uit = {"soort": s}
    if s in ("hue", "stekker", "jablotron"):
        uit.update(doel=_tekst(a.get("doel"), 80), aan=bool(a.get("aan")))
        if s == "hue" and a.get("bri") not in (None, ""):
            uit["bri"] = int(_getal(a.get("bri"), 254, 1, 254))
        if s == "hue" and uit["aan"] and a.get("knipper") not in ("kort", "lang"):       # kleur (tint in graden) of wittint (mired)
            if _getal(a.get("tint")) is not None:
                uit["tint"] = int(_getal(a["tint"], 0, 0, 359))
            elif _getal(a.get("ct")) is not None:
                uit["ct"] = int(_getal(a["ct"], 370, 153, 500))
        if s == "hue" and a.get("knipper") in ("kort", "lang"):   # alleen knipperen, de stand blijft
            uit["knipper"] = a["knipper"]
            uit.pop("bri", None)
            if a.get("kleur") in ("rood", "oranje", "geel", "groen", "blauw", "paars", "roze", "wit"):
                uit["kleur"] = a["kleur"]
    elif s == "muziek":
        uit.update(doel=_tekst(a.get("doel"), 80), actie=a.get("actie") if a.get("actie") in ("play", "pause", "next") else "pause")
        if a.get("volume") not in (None, ""):
            uit["volume"] = int(_getal(a.get("volume"), 10, 0, 100))
    elif s in ("tado", "adax"):
        st = a.get("stand") if a.get("stand") in ("temp", "uit", "schema", "aan") else "temp"
        uit.update(doel=_tekst(a.get("doel"), 80), stand=st)
        if st == "temp":
            uit["temp"] = _getal(a.get("temp"), 20, 5, 30)
    elif s == "stofzuiger":
        uit.update(doel=_tekst(a.get("doel"), 80), actie=a.get("actie") if a.get("actie") in ("start", "dock", "pauze", "stop") else "start")
    elif s == "tv":
        act = a.get("actie") if a.get("actie") in ("aan", "uit", "dempen", "pauze", "harder", "zachter", "app") else "aan"
        uit.update(doel="tv", actie=act)
        if act == "app":
            uit["app"] = _tekst(a.get("app"), 120)
    elif s in ("scene", "hue_scene"):
        uit["doel"] = _tekst(a.get("doel"), 40)
    elif s == "melding":
        uit["tekst"] = _tekst(a.get("tekst"), 120)
    elif s == "wacht":
        uit["sec"] = int(_getal(a.get("sec"), 10, 1, 3600))
    else:
        return None
    return uit


def tint_xy(h):
    """Tint (0-359 graden, volle verzadiging) → CIE xy voor Hue; zelfde berekening als hoekNaarXy in app.js."""
    def f(n):
        k = (n + h / 60) % 6
        v = 1 - max(0, min(k, 4 - k, 1))
        return ((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92
    r, g, b = f(5), f(3), f(1)
    x = r * 0.664511 + g * 0.154324 + b * 0.162028
    y = r * 0.283881 + g * 0.668433 + b * 0.047685
    z = r * 0.000088 + g * 0.072310 + b * 0.986039
    s = x + y + z or 1
    return [round(x / s, 4), round(y / s, 4)]


SCHAKELBAAR = ("hue", "stekker", "jablotron")


def stand(sw, s, leden=None):
    """Aan/uit-stand van het apparaat achter een schakelaar-knop, uit de stand van het huis (None = onbekend)."""
    soort, doel = (sw or {}).get("soort"), str((sw or {}).get("doel") or "")
    if not doel:
        return None
    if soort == "stekker":
        m = next((m for m in s.get("meters") or [] if m.get("id") == doel), None)
        return None if not m or m.get("aan") is None else bool(m["aan"])
    if soort == "jablotron":
        x = next((x for x in (s.get("jablotron") or {}).get("schakelaars") or [] if x.get("id") == doel), None)
        return None if not x or x.get("aan") is None else bool(x["aan"])
    if soort == "hue":
        kamers = (s.get("hue") or {}).get("kamers") or []
        wat, _, hid = doel.partition(":")
        if wat == "groep":
            k = next((k for k in kamers if str(k.get("id")) == hid), None)
            return None if not k or k.get("aan") is None else bool(k["aan"])
        lampen = {str(l.get("id")): l for k in kamers for l in k.get("lampen") or []}
        ids = (leden(hid) or []) if hid.startswith("s:") and leden else [hid]
        st = [lampen[str(i)].get("aan") for i in ids if str(i) in lampen]
        return any(st) if st else None
    return None


TRIGGERS = ("tijd", "zon_op", "zon_onder", "auto_thuis", "auto_weg", "auto_vol", "kat_binnen", "kat_buiten", "deurbel",
            "apparaat_klaar", "stofzuiger_klaar", "teruglevering", "verbruik", "prijs_onder", "schakelaar", "camera_lijn", "gezicht",
            "picnic_bijna", "picnic_bezorgd", "dhl_onderweg", "dhl_bezorgd", "zeromouse")


def schoon(d):
    """Alleen bekende velden bewaren (de lijst komt uit de browser)."""
    d = d if isinstance(d, dict) else {}
    uit = leeg()
    for sc in (d.get("scenes") or [])[:40]:
        if not isinstance(sc, dict):
            continue
        nieuw = {"id": re.sub(r"[^a-z0-9]", "", str(sc.get("id") or ""))[:16] or f"s{int(time.time() * 1000) % 10**9}{len(uit['scenes'])}",
                 "naam": _tekst(sc.get("naam") or "Scène", 40), "ico": _tekst(sc.get("ico") or "lamp", 20),
                 "dashboard": sc.get("dashboard", True) is not False,
                 "acties": [x for x in map(_actie_schoon, (sc.get("acties") or [])[:30]) if x]}
        if sc.get("type") == "schakelaar":                # één apparaat dat bij elke tik omschakelt (aan ↔ uit)
            sw = sc.get("schakel") if isinstance(sc.get("schakel"), dict) else {}
            nieuw["type"] = "schakelaar"
            nieuw["schakel"] = {"soort": sw.get("soort") if sw.get("soort") in SCHAKELBAAR else "hue", "doel": _tekst(sw.get("doel"), 80)}
        if nieuw["dashboard"] and sum(x["dashboard"] for x in uit["scenes"]) >= MAX_KNOPPEN:
            nieuw["dashboard"] = False
        uit["scenes"].append(nieuw)
    for r in (d.get("regels") or [])[:150]:
        if not isinstance(r, dict):
            continue
        a = r.get("als") if isinstance(r.get("als"), dict) else {}
        als = {"soort": a.get("soort") if a.get("soort") in TRIGGERS else "tijd"}
        if als["soort"] == "tijd":
            als["tijd"] = _tijd(a.get("tijd")) or "07:00"
            als["dagen"] = sorted({int(x) for x in (a.get("dagen") or range(7)) if str(x).isdigit() and 0 <= int(x) <= 6})
        if als["soort"] == "zeromouse":                   # "" = elke kat die binnenkomt, "schoon" of "prooi"
            als["doel"] = a.get("doel") if a.get("doel") in ("schoon", "prooi") else ""
        if als["soort"] in ("kat_binnen", "kat_buiten", "apparaat_klaar", "stofzuiger_klaar"):
            als["doel"] = _tekst(a.get("doel"), 80)
        if als["soort"] in ("teruglevering", "verbruik"):
            als["w"] = int(_getal(a.get("w"), 1000, 0, 50000))
        if als["soort"] == "prijs_onder":
            als["prijs"] = _getal(a.get("prijs"), 0.1, -2, 5)
        if als["soort"] == "camera_lijn":
            als["doel"] = _tekst(a.get("doel"), 40)
        if als["soort"] == "gezicht":                     # persoon-id, "" = iedereen die bekend is, "onbekend" = een onbekend gezicht
            als["doel"] = _tekst(a.get("doel"), 20)
        if als["soort"] == "schakelaar":                  # Hue-schakelaar: welke, welke knop (* = elke), kort of lang (* = beide)
            als["doel"] = _tekst(a.get("doel"), 40)
            als["knop"] = str(a.get("knop")) if str(a.get("knop")) in ("1", "2", "3", "4") else "*"
            als["druk"] = a.get("druk") if a.get("druk") in ("kort", "lang") else "*"
        uit["regels"].append({"id": re.sub(r"[^a-z0-9]", "", str(r.get("id") or ""))[:16] or f"r{int(time.time() * 1000) % 10**9}{len(uit['regels'])}",
                              "naam": _tekst(r.get("naam") or "Regel", 60), "aan": r.get("aan", True) is not False,
                              "als": als, "van": _tijd(r.get("van")), "tot": _tijd(r.get("tot")), "donker": bool(r.get("donker")),
                              "acties": [x for x in map(_actie_schoon, (r.get("acties") or [])[:30]) if x],
                              **({"bron": "knop"} if r.get("bron") == "knop" and als["soort"] == "schakelaar" else {})})
    return uit


class Motor:
    """Voert acties uit en houdt de regels in de gaten. `ctx` levert de bronnen en hulpfuncties uit main."""

    def __init__(self, ctx):
        self.ctx = ctx                    # {"verzamelaar", "cfg", "staat", "speler_bron", "hue_leden"}
        self.vorige = {}                  # regel-id → laatste waarde van de trigger (om de flank te zien)
        self.tijd_gedaan = {}             # regel-id → datum waarop de tijd-trigger al liep
        self.apparaat = {}                # meter-id → {"start", "laatst"} programma bezig
        self.klaar_teller = {}            # meter-id → teller die ophoogt als een programma klaar is
        self.rr_teller = {}               # stofzuiger-id → teller (klaar met zuigen)
        self.rr_actief = {}
        self.meldingen = []               # [{"id", "tekst", "tijd"}] voor het dashboard
        self.logboek = []                 # laatste uitvoeringen voor de instellingen
        self.taak = None
        self.bezig = set()

    @property
    def cfg(self):
        return self.ctx["cfg"].get("automatisering") or leeg()

    def _log(self, wat, ok=True, fout=""):
        self.logboek = ([{"tijd": int(time.time()), "wat": wat, "ok": ok, "fout": str(fout)[:160]}] + self.logboek)[:40]

    # ── acties ──
    async def actie(self, a, diepte=0):
        v = self.ctx["verzamelaar"]
        b = lambda n: v.bronnen.get(n)                                  # noqa: E731
        s = a.get("soort")
        if s == "wacht":
            await asyncio.sleep(a.get("sec", 10))
        elif s == "melding":
            self.melding(a.get("tekst") or "Melding")

        elif s == "scene":
            if diepte < 3:
                await self.scene(a.get("doel"), diepte + 1)
        elif s == "tv":
            bron = b("tv")
            if not bron:
                raise RuntimeError("de tv staat uit in Plugins")
            act = a.get("actie")
            if act in ("aan", "uit"):
                await bron.bedienen(v.sessie, act)
            elif act == "app":
                if not bron.apps:
                    raise RuntimeError("apps van de tv nog niet bekend (zet de tv een keer aan)")
                await bron.bedienen(v.sessie, "app", a.get("app"))
            else:
                await bron.bedienen(v.sessie, "toets", {"dempen": "Mute", "pauze": "PlayPause", "harder": "VolumeUp", "zachter": "VolumeDown"}[act])
        elif s == "hue_scene":
            bron = b("hue")
            if not bron:
                raise RuntimeError("Hue staat uit")
            await bron.scene_starten(v.sessie, a.get("doel"))
        elif s == "hue":
            bron = b("hue")
            if not bron:
                raise RuntimeError("Hue staat uit")
            soort, _, hid = str(a.get("doel") or "").partition(":")
            leden = self.ctx["hue_leden"](hid) if soort == "lamp" and hid.startswith("s:") else None
            if a.get("knipper"):
                await bron.knipperen(v.sessie, "groep" if soort == "groep" else "lamp", hid, a["knipper"] == "lang", leden, a.get("kleur"))
            else:
                xy = tint_xy(a["tint"]) if a.get("aan") and a.get("tint") is not None else None
                ct = a.get("ct") if a.get("aan") else None
                if soort == "groep":                                      # de bridge geeft kleur alleen aan lampen die het kunnen
                    await bron.bedienen(v.sessie, "groep", hid, a.get("aan"), a.get("bri"), xy, ct)
                else:
                    alle = {str(l["id"]): l for k in bron.waarden.get("kamers", []) for l in k["lampen"]}
                    kan = lambda i, wat: i not in alle or bool(alle[i].get(wat))        # noqa: E731
                    await asyncio.gather(*(bron.bedienen(v.sessie, "lamp", i, a.get("aan"), a.get("bri") if kan(i, "dimbaar") else None,
                                                         xy if kan(i, "xy") else None, ct if kan(i, "ct") else None)
                                           for i in (leden if leden is not None else [hid])))
        elif s == "stekker":
            bron = b("meters")
            if not bron:
                raise RuntimeError("HomeWizard-meters staan uit")
            await bron.schakelen(v.sessie, a.get("doel"), bool(a.get("aan")))
        elif s == "jablotron":
            bron = b("jablotron")
            if not bron:
                raise RuntimeError("Jablotron staat uit")
            await bron.schakelen(v.sessie, a.get("doel"), bool(a.get("aan")))
        elif s == "muziek":
            bron = self.ctx["speler_bron"](a.get("doel"))
            if not bron:
                raise RuntimeError("speler niet gevonden")
            if a.get("volume") is not None:
                await bron.bedienen(v.sessie, a["doel"], "volume", a["volume"])
            await bron.bedienen(v.sessie, a["doel"], a.get("actie") or "pause", None)
        elif s == "tado":
            bron = b("tado")
            if not bron:
                raise RuntimeError("tado staat uit")
            st = a.get("stand")
            await bron.bedienen(v.sessie, a.get("doel"), temp=a.get("temp") if st == "temp" else None,
                                schema=st == "schema", uit=st == "uit")
        elif s == "adax":
            bron = b("adax")
            if not bron:
                raise RuntimeError("Adax staat uit")
            st = a.get("stand")
            bron.bedienen(v.sessie, a.get("doel"), temp=a.get("temp") if st == "temp" else None, uit=st == "uit", aan=st == "aan")
        elif s == "stofzuiger":
            bron = b("roborock")
            if not bron:
                raise RuntimeError("Roborock staat uit")
            await bron.bedienen(a.get("doel"), a.get("actie") or "start")

    async def acties(self, lijst, naam, diepte=0):
        fouten = []
        for a in lijst:
            if not a.get("soort"):                                        # nog geen accessoire gekozen
                continue
            try:
                await self.actie(a, diepte)
            except Exception as e:                                       # noqa: BLE001 – volgende actie gaat door
                fouten.append(f"{a.get('soort')}: {e}")
                log.warning("automatisering %s, %s: %s", naam, a.get("soort"), e)
        self._log(naam, not fouten, "; ".join(fouten))
        return fouten

    async def scene(self, sid, diepte=0):
        sc = next((x for x in self.cfg.get("scenes", []) if x["id"] == sid), None)
        if not sc:
            raise KeyError(sid)
        if sc.get("type") == "schakelaar":
            if not (sc.get("schakel") or {}).get("doel"):     # nog geen apparaat gekozen: niets doen (anders een Hue-opdracht zonder lamp)
                return [f"Knop {sc['naam']}: kies bij Instellingen → Automatisering welk apparaat hij schakelt"]
            nu = stand(sc.get("schakel"), self.ctx["staat"](), self.ctx["hue_leden"])
            return await self.acties([{**sc["schakel"], "aan": not nu}], f"Schakelaar {sc['naam']} {'uit' if nu else 'aan'}", diepte)
        return await self.acties(sc["acties"], "Scène " + sc["naam"], diepte)

    def starten_op_achtergrond(self, lijst, naam):
        """Lange reeksen (met wachten) niet laten wachten op het antwoord aan het paneel."""
        t = asyncio.create_task(self.acties(lijst, naam))
        self.bezig.add(t)
        t.add_done_callback(self.bezig.discard)

    # ── triggers ──
    def _apparaten_volgen(self, meters):
        nu = time.time()
        for m in meters or []:
            drempel = max(5, float(m.get("drempel") or (50 if m.get("soort") == "auto" else 5)))
            p = self.apparaat.setdefault(m["id"], {})
            w = m.get("w") or 0
            if w > drempel:
                p.setdefault("start", nu)
                p["laatst"] = p["nalaatst"] = nu
            elif p.get("start") and re.search(r"vaat|dish", m.get("naam") or "", re.I) and w > NAWERK_W \
                    and nu - p.get("laatst", 0) <= NAWERK_MAX:
                p["nalaatst"] = nu                                         # vaatwasser droogt nog (paar watt)
            elif p.get("start") and nu - p.get("laatst", 0) > PAUZE and (
                    nu - p.get("nalaatst", 0) > 120 or nu - p.get("laatst", 0) > NAWERK_MAX):
                if p["laatst"] - p["start"] >= 5 * 60:                    # alleen een echt programma (≥ 5 min)
                    self.klaar_teller[m["id"]] = self.klaar_teller.get(m["id"], 0) + 1
                self.apparaat[m["id"]] = {}

    def _stofzuigers_volgen(self, lijst):
        for r in lijst or []:
            if r.get("actief"):
                self.rr_actief[r["id"]] = True
            elif self.rr_actief.pop(r["id"], False) and not r.get("fout"):
                self.rr_teller[r["id"]] = self.rr_teller.get(r["id"], 0) + 1

    def _waarde(self, als, s):
        """Huidige waarde van een trigger: een boolean, of een teller die ophoogt bij elke gebeurtenis."""
        k = als.get("soort")
        autos = (s.get("auto") or {}).get("autos") or []
        if k in ("zon_op", "zon_onder"):
            return bool(s.get("dag")) == (k == "zon_op")
        if k in ("auto_thuis", "auto_weg"):
            bekend = [a for a in autos if a.get("afstand") is not None]
            if not bekend:
                return None
            thuis = any(a["afstand"] <= .1 for a in bekend)
            return thuis if k == "auto_thuis" else not thuis
        if k == "auto_vol":
            return any(a.get("stekker") and "disconnect" not in str(a.get("stekker")) and not a.get("laadt")
                       and a.get("soc") is not None and a["soc"] >= (a.get("doel") or 100) - 1 for a in autos)
        if k in ("kat_binnen", "kat_buiten"):
            dieren = [d for d in (s.get("surepet") or {}).get("dieren") or [] if not als.get("doel") or str(d.get("id")) == als["doel"]]
            if not dieren:
                return None
            # teller: elke keer dat een dier binnen/buiten komt, verandert 'sinds'
            return "|".join(f"{d.get('id')}:{d.get('sinds')}" for d in dieren if d.get("binnen") is (k == "kat_binnen")) or False
        if k == "camera_lijn":
            return ((s.get("cameralijn") or {}).get(als.get("doel") or "") or {}).get("teller", 0)
        if k == "gezicht":
            return ((s.get("gezicht") or {}).get("tellers") or {}).get(als.get("doel") or "*", 0)
        if k == "schakelaar":
            if not als.get("doel"):
                return None
            t = ((s.get("hue") or {}).get("tellers") or {})
            return t.get(f"{als['doel']}:{als.get('knop', '*')}:{als.get('druk', '*')}", 0)
        if k in ("dhl_onderweg", "dhl_bezorgd"):
            p = s.get("dhl") or {}
            return None if p.get("status") in (None, "uit") else (p.get("tellers") or {}).get(k[4:], 0)
        if k in ("picnic_bijna", "picnic_bezorgd"):
            p = s.get("picnic") or {}
            return None if p.get("status") in (None, "uit") else (p.get("tellers") or {}).get(k[7:], 0)
        if k == "zeromouse":                              # id van de nieuwste passage die past: verandert bij elke nieuwe
            z = s.get("zeromouse") or {}
            if z.get("status") in (None, "uit") or "passages" not in z:
                return None
            soorten = (als["doel"],) if als.get("doel") else ("schoon", "prooi", "onduidelijk")
            return next((p["id"] for p in z["passages"] if p.get("soort") in soorten), "")
        if k == "deurbel":
            return ((s.get("ezviz") or {}).get("bel") or {}).get("id")
        if k == "apparaat_klaar":
            return self.klaar_teller.get(als.get("doel"), 0)
        if k == "stofzuiger_klaar":
            return sum(v for i, v in self.rr_teller.items() if not als.get("doel") or i == als["doel"])
        w = s.get("waarden") or {}
        if k == "teruglevering":
            return w.get("net") is not None and -w["net"] > als.get("w", 1000)
        if k == "verbruik":
            return w.get("net") is not None and w["net"] > als.get("w", 1000)
        if k == "prijs_onder":
            nu = time.time()
            p = [x for t, x in ((s.get("prijzen") or {}).get("stroom") or []) if t <= nu < t + 900]
            return bool(p) and p[0] < als.get("prijs", 0)
        return None

    @staticmethod
    def _in_venster(r, s):
        if r.get("donker") and s.get("dag"):
            return False
        van, tot = r.get("van"), r.get("tot")
        if not van or not tot:
            return True
        nu = datetime.now().strftime("%H:%M")
        return van <= nu < tot if van <= tot else (nu >= van or nu < tot)

    async def ronde(self):
        s = self.ctx["staat"]()
        self._apparaten_volgen(s.get("meters"))
        self._stofzuigers_volgen((s.get("roborock") or {}).get("stofzuigers"))
        nu = datetime.now()
        for r in self.cfg.get("regels", []):
            als = r.get("als") or {}
            if als.get("soort") == "tijd":
                vuur = (r.get("aan") and nu.strftime("%H:%M") == als.get("tijd") and nu.weekday() in [(d - 1) % 7 for d in als.get("dagen", range(7))]
                        and self.tijd_gedaan.get(r["id"]) != nu.date())
                if vuur:
                    self.tijd_gedaan[r["id"]] = nu.date()
            else:
                w = self._waarde(als, s)
                oud = self.vorige.get(r["id"], "∅")
                self.vorige[r["id"]] = w
                vuur = r.get("aan") and oud != "∅" and w not in (None, False, 0, "") and w != oud and oud is not None
                if isinstance(w, bool):
                    vuur = vuur and oud is False
                elif isinstance(w, str):                                 # alleen als er iets nieuws bij komt (niet bij weggaan)
                    vuur = vuur and bool(set(w.split("|")) - set(str(oud or "").split("|")))
            if vuur and self._in_venster(r, s):
                log.info("regel %s", r.get("naam"))
                self.starten_op_achtergrond(r.get("acties") or [], "Regel " + r.get("naam", ""))

    async def lus(self):
        await asyncio.sleep(20)                                          # eerst de bronnen laten opstarten
        while True:
            try:
                await self.ronde()
            except Exception as e:                                       # noqa: BLE001
                log.warning("automatisering: %s", e)
            await asyncio.sleep(5)

    def melding(self, tekst):
        """Melding op het dashboard (2 uur zichtbaar, hooguit 10)."""
        self.meldingen = [m for m in self.meldingen if time.time() - m["tijd"] < 7200][-9:]
        self.meldingen.append({"id": f"am{int(time.time() * 1000)}", "tekst": tekst, "tijd": int(time.time())})

    def start(self):
        if not self.taak:
            self.taak = asyncio.create_task(self.lus())
