"""Wandpaneel – dashboard voor energie, accu, muziek, licht en camera's.

Dashboard:  /            (alleen lezen, voor het LAN)
Beheer:     /admin       (wachtwoord; bronnen, koppeling en tegels instellen)
"""
import asyncio
import ipaddress
import json
import logging
import re
import time
import zlib
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import accusturing, auth, automatisering, belasting, config, gezicht, homekit, hue_indeling, netwerk, zon
from .historie import Historie, meten
from .bronnen import Verzamelaar
from .update import Updates, periodiek

VERSIE = "2.27.0"
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
STATIC = Path(__file__).parent / "static"

cfg = config.laden()
verzamelaar = Verzamelaar()
historie = Historie()
updates = Updates(VERSIE)
sturing = accusturing.Sturing()
# stekkers uitzetten bij te veel afname uit het net; melding op het dashboard (zoals Automatisering)
bewaker = belasting.Bewaker(lambda tekst: motor.melding(tekst))
gezichten = gezicht.Gezichten(cfg)               # gezichtsherkenning bij de voordeur (alleen op x86)


@asynccontextmanager
async def levensloop(app):
    await verzamelaar.starten(cfg)
    meet = asyncio.create_task(meten(historie, verzamelaar, cfg))
    upd = asyncio.create_task(periodiek(updates, verzamelaar))
    net = asyncio.create_task(netwerk.bewaken(cfg, verzamelaar, config.opslaan, historie))   # verhuisde apparaten (MAC)
    motor.start()                                 # automatisering: regels in de gaten houden
    bel = asyncio.create_task(_bel_volgen())      # aanbellen: foto van de voordeurcamera bewaren
    lijn = asyncio.create_task(_lijnen_starten())  # lijnoverschrijding van de ONVIF-camera's
    nas = asyncio.create_task(_nas_meldingen())    # NAS: schijf vol, schijf niet in orde, back-up mislukt
    gzt = asyncio.create_task(_gezicht_volgen())    # gezichtsherkenning: kijken bij lijn, beweging of aanbellen
    xs = asyncio.create_task(_xsense_meldingen())  # X-Sense: alarm meteen, batterij bijna leeg één keer per dag
    pc = asyncio.create_task(_picnic_meldingen())  # Picnic: bezorger bijna hier, bezorgd
    bkp = asyncio.create_task(_nachtelijke_backup())  # elke nacht alle instellingen naar de NAS
    acc = asyncio.create_task(accusturing.lus(sturing, verzamelaar, cfg))   # thuisaccu sturen (als dat aan staat)
    blt = asyncio.create_task(belasting.lus(bewaker, verzamelaar, cfg))     # stekkers uit bij te veel afname
    asyncio.get_running_loop().call_later(20, lambda: asyncio.ensure_future(brug.herstarten()))   # HomeKit: als de bronnen gegevens hebben
    yield
    await brug._stop()
    bel.cancel()
    lijn.cancel()
    nas.cancel()
    xs.cancel()
    pc.cancel()
    gzt.cancel()
    bkp.cancel()
    acc.cancel()
    blt.cancel()
    await sturing.terug(verzamelaar, cfg)         # bij afsluiten: accu terug naar zijn eigen werkmodus
    if motor.taak:
        motor.taak.cancel()
    meet.cancel()
    upd.cancel()
    net.cancel()
    historie.bewaren()
    await verzamelaar.stoppen()


app = FastAPI(title="Wandpaneel", version=VERSIE, lifespan=levensloop, docs_url=None, redoc_url=None)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


def is_admin(request: Request):
    if not auth.wachtwoord_aan(cfg):
        return True
    return auth.cookie_geldig(cfg, request.cookies.get(auth.COOKIE))


def eis_admin(request: Request):
    if not is_admin(request):
        raise HTTPException(401, "Niet ingelogd")


# ── pagina's ──
@app.get("/")
def dashboard():
    return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/manifest.webmanifest")
def manifest():
    """Web-app op het beginscherm (iPad/iPhone/Android): eigen naam en icoon, volledig scherm zonder browserbalken."""
    naam = cfg.get("naam") or "Wandpaneel"
    return JSONResponse({
        "name": naam, "short_name": naam[:12], "start_url": "/", "scope": "/", "display": "standalone",
        "orientation": "any", "background_color": "#1b1530", "theme_color": "#1b1530", "lang": "nl",
        "icons": [{"src": "/static/icoon-192.png", "sizes": "192x192", "type": "image/png"},
                  {"src": "/static/icoon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}],
    }, media_type="application/manifest+json", headers={"Cache-Control": "no-cache"})


_ACCU_BLOK = re.compile(r"<!-- ACCU-BEGIN.*?ACCU-EIND -->\s*", re.S)
_SCHUUR_BLOK = re.compile(r"<!-- SCHUUR-BEGIN.*?SCHUUR-EIND -->\s*", re.S)


@app.get("/scene/{naam}")
def tekening(naam: str, accu: int = 1, s: float = 1.0, kerst: int = 0, sneeuw: int = 0):
    """Tekening voor het dashboard; met accu=0 zonder thuisaccu (en de lijn ernaartoe).
    s: huis, mast en lijnen vergroot (vanuit de grond onder het knooppunt); lucht, heuvels en grond blijven gelijk.
    kerst=1: zonder de staande lamp in de woonkamer, daar zet het paneel de kerstboom neer.
    sneeuw=1: wintertekening (sneeuw op landschap, huis, bomen en haag, met sneeuwpop)."""
    if not re.fullmatch(r"(nu-basis|nu-nacht|woning)(-en)?\.svg", naam):
        raise HTTPException(404, "Onbekende tekening")
    svg = (STATIC / "scene" / naam).read_text(encoding="utf-8")
    if kerst:
        svg = re.sub(r'\s*<path d="M470 302V328M463 328h14"[^>]*/>\s*<path d="M462 291h16l-3 11h-10z"[^>]*/>', "", svg)
    if not accu:
        svg = _ACCU_BLOK.sub("", _SCHUUR_BLOK.sub("", svg))     # zonder accu ook geen berging
    if sneeuw and naam.startswith("nu-"):
        from .sneeuw import winter
        svg = winter(svg, naam.startswith("nu-nacht"))
    s = max(.8, min(1.4, s))
    a, b = svg.find("<!-- schaduw onder het huis -->"), svg.find("<!-- labels onderin")
    if naam.startswith("nu-") and s != 1 and 0 < a < b:
        # de draden naar links eindigen bij de verre mast in de achtergrond, die niet mee vergroot: eindpunt terugrekenen
        terug = lambda x, y: f"{440 + (x - 440) / s:.1f} {332 + (y - 332) / s:.1f}"   # noqa: E731
        deel = svg[a:b].replace("Q642 254 614 246", "Q642 254 " + terug(614, 246)).replace("Q648 270 618 262", "Q648 270 " + terug(618, 262))
        svg = (svg[:a] + f'<g transform="translate(440 332) scale({s}) translate(-440 -332)">' + deel + "</g>\n  " + svg[b:])
    return Response(svg, media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/admin/leveranciers")
def leveranciers(request: Request):
    eis_admin(request)
    from .prijzen import LEVERANCIERS
    return [{"id": k, "naam": n, "soort": s} for k, (n, s) in LEVERANCIERS.items()]


@app.get("/admin")
def beheer():
    return FileResponse(STATIC / "admin.html", headers={"Cache-Control": "no-cache"})


# ── dashboard-data ──
def _bronwaarden(naam):
    b = verzamelaar.bronnen.get(naam)
    return b.waarden if b and b.ok else None


def _sonos():
    """Alle muziekspelers (Sonos en WiiM) samen, voor de pagina en het blok Muziek."""
    uit = []
    for naam in ("sonos", "wiim"):
        b = verzamelaar.bronnen.get(naam)
        if not b:
            continue
        uit += [{"id": s["id"], "merk": naam,
                 **(b.waarden.get(s["id"]) or {"ok": False, "naam": s.get("naam") or s["host"]})} for s in b.spelers]
    for u in uit:                               # hoes via de eigen server (Sonos stuurt geen content-type)
        if u.get("hoes"):
            u["hoes"] = f"/api/sonos/{u['id']}/hoes?h={zlib.crc32(u['hoes'].encode())}"
    return uit


def _speler_bron(sid):
    """Bron (Sonos of WiiM) waar deze speler bij hoort."""
    for naam in ("sonos", "wiim"):
        b = verzamelaar.bronnen.get(naam)
        if b and b.host(sid):
            return b
    return None


def _hue():
    b = verzamelaar.bronnen.get("hue")
    if not b:
        return {"status": "uit"}
    if not b.ok:
        return {"status": "fout", "fout": b.fout}
    # volgorde en samengevoegde lampen past de pagina zelf toe (hueIndelen in app.js)
    # knoppen die (ook) in het paneel een functie hebben: Instellingen → Automatisering
    paneel = {}
    for r in (cfg.get("automatisering") or {}).get("regels") or []:
        als = r.get("als") or {}
        if als.get("soort") == "schakelaar" and r.get("aan", True):
            paneel.setdefault(str(als.get("doel")), []).append({"knop": str(als.get("knop") or "*"), "druk": als.get("druk") or "*"})
    sw = [{**x, "paneel": paneel.get(str(x["id"]), [])} for x in b.waarden.get("schakelaars") or []]
    return {"status": "ok", **b.waarden, "schakelaars": sw, "indeling": cfg.get("hue_indeling") or hue_indeling.leeg()}


def _cameras():
    """Camera's van de plugins ONVIF en Hikvision samen, voor het tabblad Camera's."""
    onvif, hk = verzamelaar.bronnen.get("cameras"), verzamelaar.bronnen.get("hikvision")
    if not onvif and not hk:
        return {"status": "uit"}
    lijst, cams, fouten = [], {}, []
    if onvif:
        lijst += [{"id": c["id"], "naam": c.get("naam") or c["host"]} for c in onvif._lijst()]
        cams.update(onvif.waarden.get("cams", {}))
        if not onvif.ok and onvif.fout:
            fouten.append("ONVIF: " + onvif.fout)
    if hk:
        lijst += hk.waarden.get("lijst", [])
        cams.update(hk.waarden.get("cams", {}))
        if not hk.ok and hk.fout:
            fouten.append("Hikvision: " + hk.fout)
    return {"status": "fout" if fouten else "ok", "fout": " · ".join(fouten), "lijst": lijst, "cams": cams}


def _jablotron():
    b = verzamelaar.bronnen.get("jablotron")
    if not b:
        return {"status": "uit"}
    w = dict(b.waarden)
    verborgen = set(cfg["bronnen"].get("jablotron", {}).get("verborgen") or [])   # zones die in de instellingen uit staan
    w["secties"] = [s for s in w.get("secties", []) if s.get("id") not in verborgen]
    return {"status": "ok" if b.ok else "fout", "fout": b.fout, **w}


def _tado():
    b = verzamelaar.bronnen.get("tado")
    if not b:
        return {"status": "uit"}
    # bij een fout (bv. daglimiet) de laatste stand blijven tonen
    return {"status": "ok" if b.ok else "fout", "fout": b.fout, "leeftijd": b.status()["leeftijd"], **b.waarden}


def _ezviz():
    b = verzamelaar.bronnen.get("ezviz")
    if not b:
        return {"status": "uit"}
    return {"status": "ok" if b.ok else "fout", "fout": b.fout, **b.waarden,
            "camera": cfg["bronnen"].get("ezviz", {}).get("camera", "")}


# ── aanbellen: meteen een momentopname van de camera bij de voordeur bewaren, voor de melding op het dashboard ──
BELFOTO = config.DATA / "belfoto"
BELLIJST = BELFOTO / "lijst.json"


def _voordeur_camera():
    """Gekozen bij Instellingen → EZVIZ, anders de camera met "voordeur" in de naam (zelfde keuze als het dashboard)."""
    keuze = cfg["bronnen"].get("ezviz", {}).get("camera", "")
    if keuze == "geen":
        return None
    lijst = _cameras().get("lijst") or []
    if keuze:
        return next((c for c in lijst if c["id"] == keuze), None)
    return (next((c for c in lijst if re.search(r"voordeur|front ?door", c.get("naam") or "", re.I)), None)
            or next((c for c in lijst if re.search(r"voor|deur|front", c.get("naam") or "", re.I)), None))


def _bellijst():
    import json
    try:
        return json.loads(BELLIJST.read_text())
    except Exception:                           # noqa: BLE001
        return []


def _bellijst_opslaan(lijst):
    import json
    import time as _t
    BELFOTO.mkdir(parents=True, exist_ok=True)
    lijst = [x for x in lijst if _t.time() - x["tijd"] < 7 * 86400][-20:]
    houden = {x["id"] for x in lijst}
    for f in BELFOTO.glob("*.jpg"):             # oude foto's opruimen
        if f.stem.removesuffix("-ez") not in houden:
            f.unlink(missing_ok=True)
    BELLIJST.write_text(json.dumps(lijst))
    return lijst


def _bel_bestand(bid, ez=False):
    return BELFOTO / (re.sub(r"[^A-Za-z0-9_-]", "_", bid) + ("-ez" if ez else "") + ".jpg")


async def _lijnen_starten():
    from .camera import lijnen_volgen
    while not verzamelaar.bronnen.get("cameras"):
        await asyncio.sleep(30)
    asyncio.create_task(_lijn_meldingen())
    await lijnen_volgen(verzamelaar.bronnen["cameras"])


def _lijn_camera():
    """Camera voor de melding bij de voordeur: de ONVIF-camera met voordeur in de naam (anders die van aanbellen)."""
    b = verzamelaar.bronnen.get("cameras")
    lijst = b._lijst() if b else []
    c = next((c for c in lijst if re.search(r"voordeur|front ?door", c.get("naam") or "", re.I)), None)
    return c or next((c for c in lijst if c["id"] == (_voordeur_camera() or {}).get("id")), None)


async def _lijn_meldingen():
    """Iemand over de lijn bij de voordeur: momentopname bewaren en een melding in de lijst (hooguit één per 2 minuten)."""
    import json
    import time as _t
    from .camera import LIJN
    gezien, laatst = None, 0
    while True:
        await asyncio.sleep(1)
        try:
            c = _lijn_camera()
            if not c:
                continue
            teller = (LIJN.get(c["id"]) or {}).get("teller", 0)
            if gezien is None or teller < gezien:
                gezien = teller
                continue
            if teller == gezien:
                continue
            gezien = teller
            if ((cfg.get("uiterlijk") or {}).get("meldingen") or {}).get("lijn") is False:
                continue                                # uitgezet bij Instellingen → Meldingen
            if _t.time() - laatst < 120:
                continue
            laatst = int(_t.time())
            foto = False
            try:
                BELFOTO.mkdir(parents=True, exist_ok=True)
                jpg = await verzamelaar.bronnen["cameras"].beeld(verzamelaar.sessie, c["id"], 0)
                (BELFOTO / f"lijn-{laatst}.jpg").write_bytes(jpg)
                foto = True
                for f in BELFOTO.glob("lijn-*.jpg"):     # na 7 dagen weg
                    if f.stat().st_mtime < _t.time() - 7 * 86400:
                        f.unlink(missing_ok=True)
            except Exception as e:                  # noqa: BLE001
                logging.getLogger("wandpaneel.lijn").warning("momentopname bij lijn mislukt: %s", e)
            naam = c.get("naam") or "Voordeur"
            log_ = _meldinglog()
            log_.append({"id": f"lijn:{laatst}", "t": laatst * 1000, "tekst": "Iemand bij de voordeur", "sub": naam,
                         "ruw": naam + (" · tik voor foto" if foto else ""), "soort": "lijn", "ico": "camera"})
            MELDINGLOG.write_text(json.dumps([x for x in log_ if x["t"] > (_t.time() - 30 * 86400) * 1000][-300:]))
        except asyncio.CancelledError:
            raise
        except Exception as e:                      # noqa: BLE001
            logging.getLogger("wandpaneel.lijn").warning("lijn volgen: %s", e)
            await asyncio.sleep(10)


async def _nas_meldingen():
    """Problemen van de NAS als melding: elk probleem hooguit één keer per dag (en niet als het uitgezet is)."""
    import json
    import time as _t
    while True:
        await asyncio.sleep(60)
        try:
            b = verzamelaar.bronnen.get("nas")
            if not b or not b.ok or ((cfg.get("uiterlijk") or {}).get("meldingen") or {}).get("nas") is False:
                continue
            dag = _t.strftime("%Y%m%d")
            log_ = _meldinglog()
            bekend = {x["id"] for x in log_}
            nieuw = [p for p in b.waarden.get("problemen") or [] if f"nas:{p['id']}:{dag}" not in bekend]
            if not nieuw:
                continue
            for p in nieuw:
                log_.append({"id": f"nas:{p['id']}:{dag}", "t": _t.time() * 1000, "tekst": p["tekst"][:120],
                             "sub": "Synology", "ruw": b.waarden.get("model") or "NAS", "soort": "nas", "ico": "nas"})
            MELDINGLOG.write_text(json.dumps([x for x in log_ if x["t"] > (_t.time() - 30 * 86400) * 1000][-300:]))
        except asyncio.CancelledError:
            raise
        except Exception as e:                      # noqa: BLE001
            logging.getLogger("wandpaneel.nas").warning("NAS-meldingen: %s", e)


async def _xsense_meldingen():
    """X-Sense: alarm als melding op het dashboard (bij het begin), batterij bijna leeg of einde levensduur in het logboek (1× per dag)."""
    import time as _t
    alarm_was = set()
    while True:
        await asyncio.sleep(15)
        try:
            b = verzamelaar.bronnen.get("xsense")
            if not b or not b.ok:
                continue
            melders = b.waarden.get("melders") or []
            nu_alarm = {m["id"] for m in melders if m.get("alarm")}
            for m in melders:
                if m["id"] in nu_alarm - alarm_was:
                    plek = f" ({m['kamer']})" if m.get("kamer") else ""
                    motor.melding(f"ALARM: {m['soortnaam']} {m['naam']}{plek} gaat af")
            alarm_was = nu_alarm
            if ((cfg.get("uiterlijk") or {}).get("meldingen") or {}).get("xsense") is False:
                continue
            dag = _t.strftime("%Y%m%d")
            log_ = _meldinglog()
            bekend = {x["id"] for x in log_}
            nieuw = []
            for m in melders:
                if m.get("batterij") is not None and m["batterij"] <= 34:
                    nieuw.append((f"xsense:bat:{m['id']}:{dag}", f"{m['naam']}: batterij bijna leeg"))
                if m.get("einde"):
                    nieuw.append((f"xsense:einde:{m['id']}:{dag}", f"{m['naam']}: einde levensduur, vervang de melder"))
                if not m.get("online"):
                    nieuw.append((f"xsense:off:{m['id']}:{dag}", f"{m['naam']}: niet bereikbaar"))
            nieuw = [x for x in nieuw if x[0] not in bekend]
            if not nieuw:
                continue
            for i, tekst in nieuw:
                log_.append({"id": i, "t": _t.time() * 1000, "tekst": tekst[:120], "sub": "X-Sense", "ruw": "X-Sense",
                             "soort": "xsense", "ico": "rook"})
            MELDINGLOG.write_text(json.dumps([x for x in log_ if x["t"] > (_t.time() - 30 * 86400) * 1000][-300:]))
        except asyncio.CancelledError:
            raise
        except Exception as e:                      # noqa: BLE001
            logging.getLogger("wandpaneel.xsense").warning("X-Sense-meldingen: %s", e)


async def _picnic_meldingen():
    """Picnic: melding op het dashboard als de bezorger er bijna is (één keer per bezorging) en als hij bezorgd is.
    DHL: als een pakket bij de bezorger is en als het bezorgd is."""
    import time as _t
    vorig = None
    while True:
        await asyncio.sleep(10)
        try:
            d = verzamelaar.bronnen.get("dhl")
            if d and d.gebeurd:
                gebeurd, d.gebeurd = d.gebeurd, []
                if ((cfg.get("uiterlijk") or {}).get("meldingen") or {}).get("dhl") is not False:
                    log_ = _meldinglog()
                    nu = int(_t.time())
                    for soort, x in gebeurd:
                        van = f" van {x['afzender']}" if x.get("afzender") else ""
                        tekst = (f"DHL-pakket{van} is bij de bezorger" + (f" (verwacht {_t.strftime('%H:%M', _t.localtime(x['van']))}"
                                 + (f"–{_t.strftime('%H:%M', _t.localtime(x['tot']))}" if x.get("tot") else "") + ")" if x.get("van") else "")
                                 if soort == "onderweg" else f"DHL-pakket{van} is bezorgd" + (f" bij {x['afhaalpunt']}" if x.get("afhaalpunt") else ""))
                        log_.append({"id": f"dhl:{soort}:{x['id']}:{nu}", "t": nu * 1000, "tekst": tekst[:120], "sub": "DHL", "ruw": "DHL",
                                     "soort": "dhl", "ico": "pakket"})
                    MELDINGLOG.write_text(json.dumps([x for x in log_ if x["t"] > (_t.time() - 30 * 86400) * 1000][-300:]))
            b = verzamelaar.bronnen.get("picnic")
            if not b or not b.ok:
                continue
            t = dict(b.tellers)
            if vorig is None:
                vorig = t
                continue
            nieuw = []
            if t["bijna"] > vorig["bijna"]:
                v = b.waarden.get("volgende") or {}
                wanneer = f" (verwacht {_t.strftime('%H:%M', _t.localtime(v['eta_van']))})" if v.get("eta_van") else ""
                nieuw.append(("bijna", "De Picnic-bezorger is er bijna" + wanneer))
            if t["bezorgd"] > vorig["bezorgd"]:
                nieuw.append(("bezorgd", "Picnic heeft de boodschappen bezorgd"))
            vorig = t
            if not nieuw or ((cfg.get("uiterlijk") or {}).get("meldingen") or {}).get("picnic") is False:
                continue
            log_ = _meldinglog()
            nu = int(_t.time())
            for soort, tekst in nieuw:
                log_.append({"id": f"picnic:{soort}:{nu}", "t": nu * 1000, "tekst": tekst, "sub": "Picnic", "ruw": "Picnic",
                             "soort": "picnic", "ico": "boodschappen"})
            MELDINGLOG.write_text(json.dumps([x for x in log_ if x["t"] > (_t.time() - 30 * 86400) * 1000][-300:]))
        except asyncio.CancelledError:
            raise
        except Exception as e:                      # noqa: BLE001
            logging.getLogger("wandpaneel.picnic").warning("Picnic-meldingen: %s", e)


# ── back-up van het hele paneel: alle instellingen van alle plugins (config.json, met wachtwoorden en sleutels),
#    automatiseringen, volgorde, historie, meldingen en kaarten; als zip, naar de NAS of als download ──
BACKUPSTATUS = config.DATA / "backup-status.json"


def _backup_zip():
    import io
    import time as _t
    import zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(config.DATA.rglob("*")):
            rel = f.relative_to(config.DATA).as_posix()
            if f.is_file() and not rel.endswith((".tmp", ".log")) and not rel.startswith("roborock-fotos/") and rel not in ("update-status.json", "backup-status.json"):
                z.write(f, rel)
        z.writestr("LEESMIJ.txt", f"Back-up van het wandpaneel, versie {VERSIE}, gemaakt {_t.strftime('%Y-%m-%d %H:%M')}.\n"
                   "Bevat alle instellingen, ook wachtwoorden en sleutels: bewaar hem op een veilige plek.\n"
                   "Terugzetten: pak de bestanden uit in de datamap van het paneel (/data) en herstart de container.\n")
    return buf.getvalue()


def _backup_naam():
    import time as _t
    return f"wandpaneel-{_t.strftime('%Y-%m-%d-%H%M')}.zip"


_BACKUP_NAS = {}


def _backup_bron():
    """NAS-verbinding voor de back-up: met het eigen back-upaccount als dat is ingevuld, anders die van de plugin."""
    from .synology import Synology
    n = cfg["bronnen"].get("nas") or {}
    acc, pw = (n.get("backup_account") or "").strip(), n.get("backup_password") or ""
    if not acc:
        return verzamelaar.bronnen.get("nas")
    if not n.get("host"):
        return None
    sleutel = (n.get("host"), n.get("poort"), n.get("https"), acc, pw)
    if _BACKUP_NAS.get("sleutel") != sleutel:          # gewijzigd: nieuwe verbinding (nieuwe login)
        _BACKUP_NAS.clear()
        _BACKUP_NAS.update(sleutel=sleutel, bron=Synology({**n, "account": acc, "password": pw, "_sessie": "FileStation"}))
    return _BACKUP_NAS["bron"]


def _smb_schrijven(n, map_, naam, data):
    """Back-up via SMB (Windows-delen) naar de NAS: geen tweestapsverificatie, wel SMB aan op de NAS.
    map_ = /GedeeldeMap/submap; gebruiker: die van de back-up, anders die van de NAS-plugin."""
    import smbclient
    from smbprotocol.exceptions import SMBAuthenticationError, SMBOSError
    acc = (n.get("backup_account") or "").strip() or n.get("account", "")
    pw = n.get("backup_password") if (n.get("backup_account") or "").strip() else n.get("password", "")
    import re as _re
    n = {**n, "host": _re.sub(r"^\w+://|[:/].*$", "", n["host"].strip())}
    delen = [x for x in map_.strip("/").split("/") if x]
    pad = "\\\\" + n["host"] + "\\" + "\\".join(delen)
    try:
        smbclient.register_session(n["host"], username=acc, password=pw, connection_timeout=10)
        if len(delen) > 1:
            smbclient.makedirs(pad, exist_ok=True)
        with smbclient.open_file(pad + "\\" + naam, mode="wb") as f:
            f.write(data)
    except SMBAuthenticationError:
        raise RuntimeError(f"SMB: inloggen als {acc} geweigerd (gebruikersnaam of wachtwoord)") from None
    except SMBOSError as e:
        uitleg = {2: "map niet gevonden", 3: "map niet gevonden", 5: "geen schrijfrechten op die map", 13: "geen schrijfrechten op die map"}
        raise RuntimeError("SMB: " + uitleg.get(e.errno, str(e)[:120])) from None
    except (OSError, ValueError) as e:
        raise RuntimeError(f"SMB: geen verbinding met {n['host']} (staat SMB aan op de NAS?) – {str(e)[:100]}") from None
    finally:
        try:
            smbclient.delete_session(n["host"])
        except Exception:                           # noqa: BLE001
            pass


async def _backup_naar_nas():
    import json
    import time as _t
    n = cfg["bronnen"].get("nas") or {}
    smb = n.get("backup_via") == "smb"
    b = None if smb else _backup_bron()
    map_ = (n.get("backup_map") or "").strip()
    st = {"t": _t.time(), "ok": False}
    try:
        if smb:
            if not n.get("host"):
                raise RuntimeError("vul bij Plugin-instellingen → Synology NAS het IP-adres van de NAS in")
            if not map_.startswith("/"):
                raise RuntimeError("vul een back-upmap in, bijvoorbeeld /Backup/wandpaneel")
            naam, data = _backup_naam(), _backup_zip()
            await asyncio.to_thread(_smb_schrijven, n, map_, naam, data)
            st.update(ok=True, bestand=f"{map_.rstrip('/')}/{naam}", grootte=len(data), via="smb")
            BACKUPSTATUS.write_text(json.dumps(st))
            return st
        if not b:
            raise RuntimeError("zet eerst de plugin Synology NAS aan (of vul het IP-adres van de NAS in)")
        if not map_.startswith("/"):
            raise RuntimeError("vul een back-upmap in, bijvoorbeeld /backup/wandpaneel")
        naam = _backup_naam()
        data = _backup_zip()
        await b.uploaden(verzamelaar.sessie, map_, naam, data)
        st.update(ok=True, bestand=f"{map_.rstrip('/')}/{naam}", grootte=len(data))
    except Exception as e:                          # noqa: BLE001
        st["fout"] = str(e)[:200]
        logging.getLogger("wandpaneel.backup").warning("back-up naar NAS: %s", e)
    BACKUPSTATUS.write_text(json.dumps(st))
    return st


async def _nachtelijke_backup():
    """Elke dag op de ingestelde tijd (standaard 03:30) een back-up naar de NAS (als dat aan staat)."""
    import json
    import time as _t
    while True:
        await asyncio.sleep(60)
        try:
            n = cfg["bronnen"].get("nas") or {}
            if not n.get("aan") or not n.get("backup_nacht") or not n.get("backup_map"):
                continue
            nu = _t.localtime()
            m = re.fullmatch(r"([01]\d|2[0-3]):([0-5]\d)", str(n.get("backup_tijd") or "03:30"))
            if (nu.tm_hour, nu.tm_min) < ((int(m[1]), int(m[2])) if m else (3, 30)):
                continue
            try:
                st = json.loads(BACKUPSTATUS.read_text())
            except Exception:                       # noqa: BLE001
                st = {}
            vorige = _t.localtime(st.get("t") or 0)
            if (vorige.tm_year, vorige.tm_yday) == (nu.tm_year, nu.tm_yday) and (st.get("ok") or st.get("nacht")):
                continue                            # vandaag al gedaan (of nachtelijke poging mislukt: morgen weer)
            st = await _backup_naar_nas()
            st["nacht"] = True
            BACKUPSTATUS.write_text(json.dumps(st))
        except asyncio.CancelledError:
            raise
        except Exception as e:                      # noqa: BLE001
            logging.getLogger("wandpaneel.backup").warning("nachtelijke back-up: %s", e)


async def _bel_volgen():
    import time as _t
    while True:
        await asyncio.sleep(1)
        try:
            b = verzamelaar.bronnen.get("ezviz")
            bel = getattr(b, "bel", None) if b else None
            if not bel or _t.time() - bel["tijd"] > 600:
                continue
            lijst = _bellijst()
            item = next((x for x in lijst if x["id"] == bel["id"]), None)
            if not item:
                item = {"id": bel["id"], "tijd": bel["tijd"], "naam": bel.get("naam") or "Deurbel", "cam": False, "ez": False}
                lijst = _bellijst_opslaan(lijst + [item])
                cam = _voordeur_camera()
                if cam:
                    bron = verzamelaar.bronnen.get("hikvision" if cam["id"].startswith("hk-") else "cameras")
                    try:
                        BELFOTO.mkdir(parents=True, exist_ok=True)
                        _bel_bestand(bel["id"]).write_bytes(await bron.beeld(verzamelaar.sessie, cam["id"]))
                        item["cam"] = True
                    except Exception as e:      # noqa: BLE001
                        logging.getLogger("wandpaneel.bel").warning("momentopname voordeur mislukt: %s", e)
                _bellijst_opslaan([item if x["id"] == item["id"] else x for x in lijst])
            elif not item.get("ez") and bel.get("foto") and b.foto(bel["serie"]):
                # de foto van de deurbel zelf komt vaak later binnen: die ook bewaren
                _bel_bestand(bel["id"], ez=True).write_bytes(b.foto(bel["serie"]))
                item["ez"] = True
                _bellijst_opslaan([item if x["id"] == item["id"] else x for x in lijst])
        except asyncio.CancelledError:
            raise
        except Exception as e:                  # noqa: BLE001
            logging.getLogger("wandpaneel.bel").warning("aanbellen volgen: %s", e)
            await asyncio.sleep(10)


def _roborock():
    b = verzamelaar.bronnen.get("roborock")
    if not b:
        return {"status": "uit"}
    verborgen = set(cfg["bronnen"].get("roborock", {}).get("verborgen") or [])   # in de instellingen uitgezet
    w = dict(b.waarden)
    w["stofzuigers"] = [v for v in w.get("stofzuigers", []) if v.get("id") not in verborgen]
    return {"status": "ok" if b.ok else "fout", "fout": b.fout, **w}


def _adax():
    b = verzamelaar.bronnen.get("adax")
    if not b:
        return {"status": "uit"}
    return {"status": "ok" if b.ok else "fout", "fout": b.fout, "leeftijd": b.status()["leeftijd"], **b.waarden}


def _adax_achtig(naam):
    b = verzamelaar.bronnen.get(naam)
    if not b:
        return {"status": "uit"}
    return {"status": "ok" if b.ok else "fout", "fout": b.fout, **b.waarden}


def _deco():
    return _adax_achtig("deco")


def _net(request):
    h = request.url.hostname or ""
    return ".".join(h.split(".")[:3]) if h.count(".") == 3 and h[0].isdigit() else "192.168.2"


@app.get("/api/historie")
def historie_lezen(van: float | None = None, tot: float | None = None):
    """Per meter: [[begin vakje (epoch), gemiddeld W, meterstand kWh], ...]; standaard de laatste 25 uur,
    met van/tot (epoch) een andere periode uit de laatste week (bv. gisteren)."""
    return {"vak": 600, "reeks": historie.uit(van, tot)}


@app.get("/api/historie/dagen")
def historie_dagen(van: str = "", tot: str = ""):
    """Dagtotalen in kWh (net in/uit, zon, accu, huis, per meter) en m³ (gas, water) uit de dagstanden; van/tot als JJJJ-MM-DD."""
    hw, se, an = (verzamelaar.bronnen.get(x) for x in ("homewizard", "solaredge", "anker"))
    p1 = (hw.waarden.get("p1") or {}) if hw and hw.ok else {}
    nu = {"imp": p1.get("total_power_import_kwh"), "exp": p1.get("total_power_export_kwh"),
          "zon": se.waarden.get("zon_kwh") if se and se.ok else None,
          "accu_in": an.waarden.get("geladen_kwh") if an and an.ok else None,
          "accu_uit": an.waarden.get("ontladen_kwh") if an and an.ok else None,
          "gas": p1.get("total_gas_m3"),
          "m": {m["id"]: m["kwh"] for m in verzamelaar.meters(cfg) if m.get("ok") and m.get("kwh") is not None}}
    water = next((x for x in p1.get("extern") or [] if x.get("type") == "water_meter"), None)
    nu["water"] = water.get("value") if water else None
    # zonnepanelen: 's avonds slapen de omvormers en is de live stand soms te laag; neem de hoogste stand uit de reeks
    se_kwh = [x[3] for x in historie.reeks.get("se", []) if x[3] is not None]
    if se_kwh:
        nu["zon"] = max([se_kwh[-1], *([nu["zon"]] if nu["zon"] is not None else [])])
    return {"dagen": historie.dagen(nu, van or None, tot or None)}


def _auto_met_afstand(lat, lon):
    """Auto's met de afstand van de parkeerplek tot huis (km), als de auto zijn locatie doorgeeft."""
    import math
    a = _adax_achtig("auto")
    loc = cfg["locatie"]
    # thuis voor de auto: de plek waar hij aan de eigen laadpaal laadt (vanzelf geleerd of via de instellingen gezet).
    # De ligging bij Algemeen is vaak het midden van de plaats (via Zoek), dus te grof voor 'thuis binnen 100 m'.
    if not loc.get("auto_thuis"):
        paal = any(m.get("soort") == "auto" and (m.get("w") or 0) > max(50, float(m.get("drempel") or 50))
                   for m in verzamelaar.meters(cfg))
        for v in a.get("autos") or []:
            vast = v.get("stekker") and "disconnect" not in str(v.get("stekker"))
            if paal and vast and v.get("laadt") and v.get("lat") is not None and v.get("lon") is not None:
                loc["auto_thuis"] = {"lat": v["lat"], "lon": v["lon"], "bron": "laadpaal"}
                config.opslaan(cfg)
                break
    if loc.get("auto_thuis"):
        lat, lon = loc["auto_thuis"]["lat"], loc["auto_thuis"]["lon"]
    for v in a.get("autos") or []:
        if v.get("lat") is not None and v.get("lon") is not None and lat is not None and lon is not None:
            dy = (v["lat"] - lat) * 111.2
            dx = (v["lon"] - lon) * 111.2 * math.cos(math.radians(lat))
            v["afstand"] = round(math.hypot(dx, dy), 2)
    return a


@app.post("/api/admin/auto/thuis")
async def auto_thuis_zetten(request: Request):
    """'De auto staat nu thuis': zijn huidige plek wordt thuis (of {"wissen": true} om het opnieuw te laten leren)."""
    eis_admin(request)
    body = await request.json()
    if body.get("wissen"):
        cfg["locatie"].pop("auto_thuis", None)
        config.opslaan(cfg)
        return {"ok": True}
    v = next((x for x in _adax_achtig("auto").get("autos") or [] if x.get("lat") is not None and x.get("lon") is not None), None)
    if not v:
        raise HTTPException(400, "De auto geeft (nog) geen locatie door.")
    cfg["locatie"]["auto_thuis"] = {"lat": v["lat"], "lon": v["lon"], "bron": "instellingen"}
    config.opslaan(cfg)
    return {"ok": True}


# ── automatisering: scènes en regels ──
motor = automatisering.Motor({
    "verzamelaar": verzamelaar, "cfg": cfg, "staat": lambda: state(), "speler_bron": lambda sid: _speler_bron(sid),
    "hue_leden": lambda hid: hue_indeling.leden(cfg.get("hue_indeling") or {}, hid)})
brug = homekit.Brug(cfg, motor, lambda: state())                 # HomeKit-brug (Apple Woning)
brug.camera_bron = lambda cid: verzamelaar.bronnen.get("hikvision" if cid.startswith("hk-") else "cameras")
brug.sessie = lambda: verzamelaar.sessie


# ── HomeKit: welke apparaten in Apple Woning ──
@app.get("/api/admin/homekit")
def homekit_lezen(request: Request):
    eis_admin(request)
    return brug.status() | {"lijst": homekit.apparaten(state(), motor)}


@app.post("/api/admin/homekit")
async def homekit_opslaan(request: Request):
    """{"aan": bool} en/of {"apparaten": [id, ...]}; daarna de brug opnieuw starten (duurt een paar tellen)."""
    eis_admin(request)
    body = await request.json()
    hk = cfg.setdefault("homekit", {"aan": False, "apparaten": []})
    if "aan" in body:
        hk["aan"] = bool(body["aan"])
    if "hue_tado" in body:
        hk["hue_tado"] = bool(body["hue_tado"])
    if isinstance(body.get("apparaten"), list):
        hk["apparaten"] = [str(x)[:120] for x in body["apparaten"]][:150]
    config.opslaan(cfg)
    await brug.herstarten()
    return brug.status()


@app.post("/api/admin/homekit/ontkoppelen")
async def homekit_ontkoppelen(request: Request):
    eis_admin(request)
    await brug.ontkoppelen()
    return brug.status()


def _scenes_dashboard():
    """Scèneknoppen voor het dashboard; schakelaars met hun huidige stand (aan/uit)."""
    uit, s = [], None
    for x in (cfg.get("automatisering") or {}).get("scenes", []):
        if not x.get("dashboard", True):
            continue
        k = {"id": x["id"], "naam": x["naam"], "ico": x.get("ico", "lamp")}
        if x.get("type") == "schakelaar":
            if s is None:
                s = {"meters": _meters_met_periodes(), "hue": _hue(), "jablotron": _jablotron()}
            k |= {"type": "schakelaar", "aan": automatisering.stand(x.get("schakel"), s,
                                                                    lambda hid: hue_indeling.leden(cfg.get("hue_indeling") or {}, hid))}
        uit.append(k)
    return uit


@app.post("/api/scene/{sid}")
async def scene_uitvoeren(sid: str):
    """Scèneknop op het paneel (zonder inloggen, net als lampen schakelen)."""
    sc = next((x for x in (cfg.get("automatisering") or {}).get("scenes", []) if x["id"] == sid), None)
    if not sc:
        raise HTTPException(404, "Onbekende scène")
    if any(a.get("soort") == "wacht" for a in sc["acties"]):
        motor.starten_op_achtergrond(sc["acties"], "Scène " + sc["naam"])
        return {"ok": True, "achtergrond": True}
    fouten = await motor.scene(sid)
    if fouten and len(fouten) >= len(sc["acties"]):       # alles mislukt (een schakelaar heeft geen acties: één fout)
        raise HTTPException(502, "; ".join(fouten)[:300])
    return {"ok": True, "fouten": fouten}


@app.get("/api/admin/automatisering")
def automatisering_lezen(request: Request):
    eis_admin(request)
    return {**(cfg.get("automatisering") or automatisering.leeg()), "logboek": motor.logboek, "opties": _automatisering_opties()}


@app.put("/api/admin/automatisering")
async def automatisering_opslaan(request: Request):
    eis_admin(request)
    cfg["automatisering"] = automatisering.schoon(await request.json())
    config.opslaan(cfg)
    return {"ok": True, **cfg["automatisering"]}


@app.post("/api/admin/automatisering/test")
async def automatisering_test(request: Request):
    """Acties van een regel of scène nu één keer uitvoeren, om te proberen."""
    eis_admin(request)
    body = await request.json()
    lijst = [x for x in map(automatisering._actie_schoon, (body.get("acties") or [])[:30]) if x]
    fouten = await motor.acties([a for a in lijst if a["soort"] != "wacht"], "Test " + str(body.get("naam") or "")[:40])
    return {"ok": not fouten, "fouten": fouten}


def _automatisering_opties():
    """Keuzelijsten voor de instellingen: wat er te bedienen is en waar een regel op kan letten."""
    s = state()
    hue = s.get("hue") or {}
    lampen = []
    for k in hue.get("kamers") or []:
        lampen.append({"id": "groep:" + str(k["id"]), "naam": k["naam"] + " (hele kamer)",
                       "kleur": any(l.get("xy") for l in k.get("lampen") or [])})
        lampen += [{"id": "lamp:" + str(l["id"]), "naam": k["naam"] + " · " + str(l.get("naam")), "kleur": bool(l.get("xy")),
                    **({"stekker": True} if l.get("bri") is None else {})} for l in k.get("lampen") or []]   # niet dimbaar: Hue-stopcontact
    for x in (hue.get("indeling") or {}).get("samen") or []:
        lampen.append({"id": "lamp:s:" + str(x["id"]), "naam": str(x.get("naam")) + " (samengevoegd)", "kleur": True})
    meters = s.get("meters") or []
    return {
        "hue": lampen,
        "stekker": [{"id": m["id"], "naam": m["naam"]} for m in meters if m.get("aan") is not None],
        "meters": [{"id": m["id"], "naam": m["naam"]} for m in meters],
        "jablotron": [{"id": x["id"], "naam": x["naam"]} for x in (s.get("jablotron") or {}).get("schakelaars") or [] if x.get("kan")],
        "muziek": [{"id": x["id"], "naam": x["naam"]} for x in s.get("sonos") or []],
        "tv": [{"id": "tv", "naam": (s.get("tv") or {}).get("naam") or "Tv"}] if verzamelaar.bronnen.get("tv") else [],
        "tv_apps": [{"id": x["id"], "naam": x["naam"]} for x in (s.get("tv") or {}).get("apps") or []],
        "hue_scene": [{"id": x["id"], "naam": (x["kamer"] + ": " if x.get("kamer") else "") + x["naam"]} for x in hue.get("scenes") or []],
        "tado": [{"id": x["id"], "naam": x["naam"]} for x in (s.get("tado") or {}).get("zones") or []],
        "adax": [{"id": x["id"], "naam": x["naam"]} for x in (s.get("adax") or {}).get("kamers") or []],
        "stofzuiger": [{"id": x["id"], "naam": x["naam"]} for x in (s.get("roborock") or {}).get("stofzuigers") or []],
        "dieren": [{"id": str(x["id"]), "naam": x["naam"]} for x in (s.get("surepet") or {}).get("dieren") or []],
        "schakelaars": [{"id": x["id"], "naam": x["naam"], "knoppen": x.get("knoppen", 1), "model": x.get("model") or "",
                         "knop": x.get("knop"), "druk": x.get("druk"), "tijd": x.get("tijd"), "accu": x.get("accu")}
                        for x in hue.get("schakelaars") or []],
        "personen": [{"id": p["id"], "naam": p["naam"]} for p in gezichten.personen] + [{"id": "onbekend", "naam": "Een onbekend gezicht"}],
        "cameras": [{"id": c["id"], "naam": c.get("naam") or c["host"]} for c in (verzamelaar.bronnen["cameras"]._lijst() if verzamelaar.bronnen.get("cameras") else [])],
    }


@app.get("/api/state")
def state():
    lat, lon = cfg["locatie"]["lat"], cfg["locatie"]["lon"]
    return {
        "naam": cfg["naam"],
        "uiterlijk": cfg["uiterlijk"],
        "dag": zon.is_dag(lat, lon),
        "waarden": (w := verzamelaar.waarden(cfg)),
        "zelf": historie.zelfvoorzienend(w.get("import_kwh"), w.get("export_kwh"), w.get("zon_kwh"),
                                         cfg["uiterlijk"].get("jaarstart", 1), cfg["uiterlijk"].get("startdag", 1)),
        "meters": _meters_met_periodes(),
        "weer": _bronwaarden("weer"),
        "plaats": cfg["locatie"].get("plaats", ""),
        "sonos": _sonos(),
        # details voor de pagina's HomeWizard, Energie en Hue
        "p1": (_bronwaarden("homewizard") or {}).get("p1"),
        "anker": _bronwaarden("anker"),
        "prijzen": _bronwaarden("prijzen"),
        "roborock": _roborock(),
        "auto": _auto_met_afstand(lat, lon),
        "ezviz": _ezviz(),
        "belmeldingen": _bellijst() if verzamelaar.bronnen.get("ezviz") else [],
        "meldingen": _meldingen_nu(),
        "cameralijn": _cameralijn(),
        "surepet": _adax_achtig("surepet"),
        "xsense": _adax_achtig("xsense"),
        "gezicht": gezichten.staat(),
        "agenda": _adax_achtig("agenda"),
        "zeromouse": _adax_achtig("zeromouse"),
        "picnic": _adax_achtig("picnic"),
        "dhl": _adax_achtig("dhl"),
        "nieuws": _adax_achtig("nieuws"),
        "bambu": _adax_achtig("bambu"),
        "tv": _adax_achtig("tv"),
        "appletv": _adax_achtig("appletv"),
        "deco": _deco(),
        "accusturing": {k: (cfg.get("accusturing") or {}).get(k) for k in ("aan", "laden", "ontladen", "max_laden", "max_ontladen")} | sturing.status
                       | {"max_net": (cfg["bronnen"].get("anker") or {}).get("max_net") or None, "max_net_aan": accusturing.max_net(cfg) > 0}
                       | {"kan": bool((cfg["bronnen"].get("anker") or {}).get("modbus")), "pin": auth.wachtwoord_aan(cfg)},
        "nas": _adax_achtig("nas"),
        "scenes": _scenes_dashboard(),
        "automeldingen": [m for m in motor.meldingen if __import__("time").time() - m["tijd"] < 7200],
        "solaredge": _bronwaarden("solaredge"),
        "hue": _hue(),
        "tado": _tado(),
        "adax": _adax(),
        "cameras": _cameras(),
        "jablotron": _jablotron(),
        "tegels": [t["id"] for t in cfg["tegels"] if t.get("aan")],
        "volgorde": cfg.get("volgorde") or {},
        "bronnen": {n: {"ok": b.ok, "leeftijd": b.status()["leeftijd"]} for n, b in verzamelaar.bronnen.items()},
        "versie": VERSIE,
        "update": updates.nieuwste if updates.nieuwer() else None,   # stipje bij het tandwiel
    }


def _tapo_status():
    """Tapo loopt via de bron "meters": groen stipje als alle Tapo-stekkers bereikbaar zijn."""
    lijst = [m for m in verzamelaar.meters(cfg) if m.get("merk") == "tapo"]
    if not (cfg["bronnen"].get("tapo") or {}).get("aan") or not lijst:
        return {}
    return {"tapo": {"ok": all(m.get("ok") for m in lijst), "leeftijd": None}}


# ── beheer ──
@app.get("/api/admin/status")
def admin_status(request: Request):
    return {"wachtwoord_gezet": auth.heeft_wachtwoord(cfg), "pin_gezet": auth.heeft_pin(cfg), "wachtwoord_aan": auth.wachtwoord_aan(cfg),
            "ingelogd": is_admin(request)}


@app.post("/api/admin/login")
async def login(request: Request, response: Response):
    body = await request.json()
    ww = str(body.get("wachtwoord", ""))
    if not auth.heeft_wachtwoord(cfg):            # eerste keer: pincode instellen
        if not auth.geldige_pin(ww):
            raise HTTPException(400, "Kies een pincode van 4 cijfers.")
        auth.wachtwoord_zetten(cfg, ww)
        config.opslaan(cfg)
    else:
        ok, fout = auth.controleren(cfg, ww, request.client.host if request.client else "?")
        if not ok:
            raise HTTPException(401, fout)
    response.set_cookie(auth.COOKIE, auth.cookie_maken(cfg), max_age=auth.GELDIG,
                        httponly=True, samesite="strict")
    return {"ok": True}


@app.post("/api/admin/logout")
def logout(response: Response):
    response.delete_cookie(auth.COOKIE)
    return {"ok": True}


@app.get("/api/admin/config")
def config_lezen(request: Request):
    eis_admin(request)
    import json
    bronnen = {n: b.status() for n, b in verzamelaar.bronnen.items()} | _tapo_status()
    try:
        backup = json.loads(BACKUPSTATUS.read_text())
    except Exception:                               # noqa: BLE001
        backup = None
    return {"config": config.voor_browser(cfg), "bronnen": bronnen, "backup": backup}


@app.get("/api/admin/backup")
def backup_download(request: Request):
    """Back-up van het hele paneel als zip om te downloaden."""
    eis_admin(request)
    return Response(_backup_zip(), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{_backup_naam()}"', "Cache-Control": "no-store"})


@app.post("/api/admin/backup/nas")
async def backup_nas(request: Request):
    """Nu een back-up naar de NAS. Meegestuurde map/nachtkeuze worden meteen bewaard (eerst Bewaar is niet nodig)."""
    eis_admin(request)
    try:
        body = await request.json()
    except Exception:                               # noqa: BLE001
        body = {}
    n = cfg["bronnen"].setdefault("nas", {})
    if isinstance(body.get("map"), str):
        m = body["map"].strip()
        n["backup_map"] = ("/" + m.lstrip("/")) if m else ""
    if "nacht" in body:
        n["backup_nacht"] = bool(body["nacht"])
    if isinstance(body.get("tijd"), str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", body["tijd"]):
        n["backup_tijd"] = body["tijd"]
    if body.get("via") in ("filestation", "smb"):
        n["backup_via"] = body["via"]
    if isinstance(body.get("account"), str):
        n["backup_account"] = body["account"].strip()[:80]
    if isinstance(body.get("password"), str) and body["password"] and body["password"] != "__ingevuld__":
        n["backup_password"] = body["password"]
    config.opslaan(cfg)
    b = _backup_bron()                              # met de hand: na een geweigerde login meteen opnieuw mogen proberen
    if b is not None and b is not verzamelaar.bronnen.get("nas"):
        b.geblokkeerd_tot = 0
    return await _backup_naar_nas()


@app.get("/api/admin/backup/mappen")
async def backup_mappen(request: Request):
    """Gedeelde mappen op de NAS (voor de keuzelijst bij de back-up) en met welk account het paneel daar inlogt."""
    eis_admin(request)
    n, b = cfg["bronnen"].get("nas") or {}, _backup_bron()
    info = {"host": n.get("host", ""), "account": n.get("backup_account") or n.get("account", ""), "aan": bool(n.get("aan")),
            "eigen": bool(n.get("backup_account")),
            "ok": bool(b and b.ok), "fout": (b.fout if b else "")}
    if not b:
        return info | {"mappen": [], "melding": "Zet eerst de plugin Synology NAS aan en vul daar IP-adres, account en wachtwoord in"}
    try:
        return info | {"mappen": await b.gedeelde_mappen(verzamelaar.sessie)}
    except Exception as e:                          # noqa: BLE001
        return info | {"mappen": [], "melding": str(e)[:200]}


@app.put("/api/admin/config")
async def config_opslaan(request: Request):
    eis_admin(request)
    nieuw = await request.json()
    voor = {s: ip for s, _, ip, _ in netwerk.adressen(cfg)}
    config.bijwerken(cfg, nieuw)
    # zelf een ander adres ingevuld: dat apparaat geldt, het onthouden MAC-adres van het oude vervalt
    macs = cfg.get("netwerk", {}).get("macs", {})
    for s, _, ip, _ in netwerk.adressen(cfg):
        if s in voor and voor[s] != ip:
            macs.pop(s, None)
    config.opslaan(cfg)
    try:                                          # Bewaar = bewust opnieuw proberen: Anker-pauze na geweigerde login weg
        import os
        from .bronnen import ANKER_PAUZE
        os.remove(ANKER_PAUZE)
    except OSError:
        pass
    await verzamelaar.starten(cfg)                # bronnen opnieuw starten met de nieuwe instellingen
    return {"ok": True}


@app.post("/api/admin/wachtwoord")
async def wachtwoord_wijzigen(request: Request, response: Response):
    """Pincode (4 cijfers) zetten/wijzigen en/of aan- of uitzetten. {"wachtwoord": "1234", "aan": true|false}"""
    eis_admin(request)
    body = await request.json()
    ww = str(body.get("wachtwoord") or "")
    if ww:
        if not auth.geldige_pin(ww):
            raise HTTPException(400, "De pincode moet uit 4 cijfers bestaan.")
        auth.wachtwoord_zetten(cfg, ww)
    if "aan" in body:
        if body["aan"] and not auth.heeft_pin(cfg):
            raise HTTPException(400, "Kies eerst een pincode van 4 cijfers.")
        cfg["admin"]["wachtwoord_aan"] = bool(body["aan"])
    config.opslaan(cfg)
    if auth.wachtwoord_aan(cfg):                  # deze browser blijft ingelogd
        response.set_cookie(auth.COOKIE, auth.cookie_maken(cfg), max_age=auth.GELDIG,
                            httponly=True, samesite="strict")
    return {"ok": True, "aan": auth.wachtwoord_aan(cfg)}


# ── software bijwerken (nieuwe versie = git-tag vX.Y.Z in de repo) ──
@app.get("/api/admin/update")
async def update_lezen(request: Request, opnieuw: int = 0):
    eis_admin(request)
    await updates.controleren(verzamelaar.sessie, opnieuw=bool(opnieuw))
    return updates.status()


@app.post("/api/admin/update")
async def update_starten(request: Request):
    eis_admin(request)
    versie = str((await request.json()).get("versie", ""))
    try:
        updates.aanvragen(versie)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except RuntimeError as e:
        raise HTTPException(409, str(e))
    return {"ok": True}


# ── netwerk van de server of Pi (IP-adres: DHCP of vast); uitvoeren doet pi/netwerk.sh op de computer zelf ──
NET_INFO, NET_STATUS = config.DATA / "netwerk-info.json", config.DATA / "netwerk-status.json"
NET_AANVRAAG, NET_BEVESTIGD = config.DATA / "netwerk-aanvraag.json", config.DATA / "netwerk-bevestigd"


def _json_bestand(p):
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return None


@app.get("/api/admin/netwerk")
def netwerk_lezen(request: Request):
    eis_admin(request)
    st = _json_bestand(NET_STATUS)
    return {"hulp": NET_INFO.exists(), "info": _json_bestand(NET_INFO), "status": st,
            "bezig": NET_AANVRAAG.exists() or bool(st and not st.get("klaar") and time.time() - (st.get("tijd") or 0) < 600)}


@app.post("/api/admin/netwerk")
async def netwerk_instellen(request: Request):
    eis_admin(request)
    if not NET_INFO.exists():
        raise HTTPException(409, "De netwerkhulp staat nog niet op deze computer (zie de uitleg)")
    b = await request.json()
    modus = b.get("modus")
    ipv4 = lambda s: bool(re.fullmatch(r"(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}", str(s or "").strip()))   # noqa: E731
    if modus == "dhcp":
        aanvraag = {"modus": "dhcp"}
    elif modus == "statisch":
        ip, gw = str(b.get("ip", "")).strip(), str(b.get("gateway", "")).strip()
        dns = [d for d in re.split(r"[\s,;]+", str(b.get("dns") or "")) if d]
        try:
            prefix = int(b.get("prefix") or 24)
        except (TypeError, ValueError):
            prefix = 0
        if not ipv4(ip) or not ipv4(gw) or not 8 <= prefix <= 30 or not all(ipv4(d) for d in dns):
            raise HTTPException(400, "Controleer IP-adres, subnet, gateway en DNS")
        if ipaddress.ip_address(gw) not in ipaddress.ip_network(f"{ip}/{prefix}", strict=False):
            raise HTTPException(400, "De gateway valt niet in hetzelfde subnet als het IP-adres")
        aanvraag = {"modus": "statisch", "ip": ip, "prefix": prefix, "gateway": gw, "dns": " ".join(dns or [gw])}
    else:
        raise HTTPException(400, "Kies DHCP of een vast adres")
    NET_BEVESTIGD.unlink(missing_ok=True)
    tmp = NET_AANVRAAG.with_suffix(".tmp")
    tmp.write_text(json.dumps(aanvraag))
    tmp.replace(NET_AANVRAAG)
    return {"ok": True}


@app.post("/api/admin/netwerk/bevestig")
def netwerk_bevestigen(request: Request):
    """Het paneel is bereikbaar op het nieuwe adres: de netwerkhulp houdt de nieuwe instelling."""
    eis_admin(request)
    NET_BEVESTIGD.write_text(str(int(time.time())))
    return {"ok": True}


# ── eigen achtergrondfoto ──
ACHTERGROND = config.DATA / "achtergrond"
FOTOSOORTEN = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG": "image/png", b"RIFF": "image/webp"}


def _fotosoort(kop: bytes):
    return next((t for m, t in FOTOSOORTEN.items() if kop.startswith(m)), None)


@app.get("/achtergrond")
def achtergrond():
    if not ACHTERGROND.exists():
        raise HTTPException(404, "Geen eigen achtergrond")
    with open(ACHTERGROND, "rb") as f:
        soort = _fotosoort(f.read(4))
    return FileResponse(ACHTERGROND, media_type=soort or "application/octet-stream",
                        headers={"Cache-Control": "max-age=86400"})


@app.post("/api/admin/achtergrond")
async def achtergrond_uploaden(request: Request):
    """Eigen foto als achtergrond (JPEG, PNG of WebP, max. 10 MB) – ruwe bytes in de body."""
    eis_admin(request)
    data = await request.body()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "De foto is groter dan 10 MB.")
    if not _fotosoort(data[:4]):
        raise HTTPException(400, "Alleen JPEG, PNG of WebP.")
    tmp = ACHTERGROND.with_suffix(".tmp")
    tmp.write_bytes(data)
    tmp.replace(ACHTERGROND)
    cfg["uiterlijk"]["achtergrond"] = "eigen"
    cfg["uiterlijk"]["versie"] = int(cfg["uiterlijk"].get("versie", 0)) + 1
    config.opslaan(cfg)
    return {"ok": True, "versie": cfg["uiterlijk"]["versie"]}


@app.exception_handler(HTTPException)
async def fout(request, exc):
    return JSONResponse({"fout": exc.detail}, status_code=exc.status_code)


# ── Sonos bedienen (vanaf het paneel, zonder inloggen: alleen afspelen en volume) ──
@app.post("/api/sonos/{sid}/{actie}")
async def sonos_bedienen(sid: str, actie: str, request: Request):
    if actie == "favoriet":                         # Sonos-favoriet afspelen (radio, Spotify-lijst …)
        return await sonos_favoriet(sid, request)
    b = _speler_bron(sid)
    if not b or actie not in ("play", "pause", "next", "previous", "volume", "mute", "bron") or (actie == "bron" and b.naam != "wiim"):
        raise HTTPException(404, "Onbekend")
    waarde = None
    if actie in ("volume", "mute", "bron"):
        waarde = (await request.json()).get("waarde")
    try:
        await b.bedienen(verzamelaar.sessie, sid, actie, waarde)
    except KeyError:
        raise HTTPException(404, "Onbekende speler")
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"{'WiiM' if b.naam == 'wiim' else 'Sonos'}: {e}")
    return {"ok": True}


@app.get("/api/admin/sonos/zoeken")
async def sonos_zoeken(request: Request):
    eis_admin(request)
    import aiohttp
    from . import sonos
    async with aiohttp.ClientSession() as s:
        return {"spelers": await sonos.zoeken(s, _net(request))}


@app.get("/api/admin/wiim/zoeken")
async def wiim_zoeken(request: Request):
    eis_admin(request)
    import aiohttp
    from . import wiim
    async with aiohttp.ClientSession() as s:
        return {"spelers": await wiim.zoeken(s, _net(request))}


@app.get("/api/sonos-favorieten")
async def sonos_favorieten():
    """Sonos-favorieten (voor alle Sonos-spelers) en de voorkeuzes van elke WiiM (alleen voor die speler)."""
    uit = []
    for merk in ("sonos", "wiim"):
        b = verzamelaar.bronnen.get(merk)
        if not b:
            continue
        try:
            lijst = await b.favorieten(verzamelaar.sessie)
        except Exception:                           # noqa: BLE001
            lijst = []
        uit += [{k: f[k] for k in ("id", "naam", "soort", "dienst")} | {"merk": merk, "speler": f.get("speler"), "plaat": bool(f["plaat"])}
                for f in lijst]
    return {"favorieten": uit}


@app.get("/api/sonos-favorieten/plaat")
async def sonos_fav_plaat(id: str):
    """Plaatje van een favoriet via de server (de bron mag http of een adres op de speler zijn)."""
    import aiohttp
    alle = [x for m in ("sonos", "wiim") for x in (getattr(verzamelaar.bronnen.get(m), "fav", None) or [])]
    f = next((x for x in alle if x["id"] == id), None)
    if not f or not f["plaat"].startswith(("http://", "https://")):
        raise HTTPException(404, "Geen plaatje")
    try:
        async with verzamelaar.sessie.get(f["plaat"], timeout=aiohttp.ClientTimeout(total=6)) as r:
            data, soort = await r.read(), r.headers.get("Content-Type", "image/jpeg")
        if not r.ok or not soort.startswith("image/"):
            raise HTTPException(404, "Geen plaatje")
    except HTTPException:
        raise
    except Exception:                               # noqa: BLE001
        raise HTTPException(404, "Geen plaatje")
    return Response(data, media_type=soort, headers={"Cache-Control": "max-age=86400"})


async def sonos_favoriet(sid: str, request: Request):
    b = _speler_bron(sid)                           # Sonos of WiiM
    if not b or not hasattr(b, "favoriet"):
        raise HTTPException(404, "Onbekende speler")
    try:
        await b.favoriet(verzamelaar.sessie, sid, str((await request.json()).get("id") or ""))
    except KeyError:
        raise HTTPException(404, "Onbekende favoriet")
    except Exception as e:                          # noqa: BLE001
        logging.getLogger("wandpaneel.sonos").warning("favoriet op %s: %s", sid, e)
        raise HTTPException(502, str(e)[:160])
    return {"ok": True}


@app.get("/api/sonos/{sid}/hoes")
async def sonos_hoes(sid: str):
    b = _speler_bron(sid)
    url = ((b.waarden.get(sid) or {}).get("hoes") if b else "") or ""
    # Sonos: altijd van de speler zelf; WiiM: het adres dat de speler opgeeft (bv. de hoes van de radiozender)
    if not (url.startswith("http://") and ":1400/" in url) and not (b and b.naam == "wiim" and url.startswith(("http://", "https://"))):
        raise HTTPException(404, "Geen hoes")
    import aiohttp
    try:
        eigen = b.naam == "wiim" and b.host(sid) in url   # hoes van de WiiM zelf: eigen certificaat
        async with verzamelaar.sessie.get(url, timeout=aiohttp.ClientTimeout(total=6), ssl=False if eigen else None) as r:
            data = await r.read()
        if not r.ok:
            raise HTTPException(502, "Hoes niet bereikbaar")
    except Exception:                           # noqa: BLE001
        raise HTTPException(502, "Hoes niet bereikbaar")
    soort = "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
    return Response(data, media_type=soort, headers={"Cache-Control": "max-age=3600"})


# ── HomeWizard-stekkers en Hue bedienen (vanaf het paneel, zonder inloggen) ──
@app.post("/api/hw/{mid}/grens")
async def hw_grens(mid: str, request: Request):
    """Stekker uitzetten bij te veel afname uit het net: {"aan": true|false} en/of {"w": 8000}."""
    body = await request.json()
    m = next((x for x in (cfg["bronnen"].get("meters") or {}).get("lijst", []) if x.get("id") == mid), None)
    if not m:
        raise HTTPException(404, "Onbekende stekker")
    if "w" in body:
        try:
            m["max_net"] = max(500, min(50000, int(float(body["w"]))))
        except (TypeError, ValueError):
            raise HTTPException(400, "Ongeldige grens")
    if "aan" in body:
        m["max_net_aan"] = bool(body["aan"])
        if m["max_net_aan"] and not m.get("max_net"):
            m["max_net"] = 8000
    if body.get("terug") in ("ruimte", "onder"):      # weer aan: als hij er weer bij past, of zodra het net onder de grens is
        m["terug"] = body["terug"]
    config.opslaan(cfg)
    return {"ok": True}


@app.post("/api/hw/{mid}/schakel")
async def hw_schakelen(mid: str, request: Request):
    b = verzamelaar.bronnen.get("meters")
    if not b:
        raise HTTPException(404, "Geen meters")
    try:
        await b.schakelen(verzamelaar.sessie, mid, (await request.json()).get("aan"))
    except KeyError:
        raise HTTPException(404, "Geen stekker")
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Stekker: {e}")
    return {"ok": True}


@app.post("/api/jablotron/{sid}")
async def jablotron_schakelen(sid: str, request: Request):
    """PG-uitgang van de Jablotron-centrale aan of uit (vanaf het paneel; de code staat op de server)."""
    b = verzamelaar.bronnen.get("jablotron")
    if not b:
        raise HTTPException(404, "Jablotron staat uit")
    body = await request.json()
    try:
        if "stand" in body:                     # alarmsectie: ARM / PARTIAL_ARM / DISARM (uit alleen met ingetikte code)
            code = str(body.get("code") or "")
            if code and not code.isdigit():
                raise HTTPException(400, "De code bestaat uit cijfers")
            await b.alarm(verzamelaar.sessie, sid, str(body["stand"]), code or None)
        else:
            await b.schakelen(verzamelaar.sessie, sid, bool(body.get("aan")))
    except HTTPException:
        raise
    except KeyError:
        raise HTTPException(404, "Onbekende schakelaar")
    except PermissionError as e:
        raise HTTPException(403, f"Jablotron: {e}")
    except Exception as e:                      # noqa: BLE001
        logging.getLogger("wandpaneel.jablotron").warning("schakelen %s: %s", sid, e)
        raise HTTPException(502, f"Jablotron: {e}")
    return {"ok": True}


@app.post("/api/tv/{actie}")
async def tv_bedienen(actie: str, request: Request):
    """Philips-tv bedienen: aan, uit, toets (VolumeUp, Mute, …) of app (id uit de lijst)."""
    b = verzamelaar.bronnen.get("tv")
    if not b or actie not in ("aan", "uit", "toets", "app"):
        raise HTTPException(404, "Onbekend")
    waarde = (await request.json()).get("waarde") if actie in ("toets", "app") else None
    try:
        await b.bedienen(verzamelaar.sessie, actie, waarde)
    except KeyError:
        raise HTTPException(404, "Onbekende toets of app")
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Tv: {e}")
    return {"ok": True}


@app.post("/api/hue/{soort}/{hid}")
async def hue_bedienen(soort: str, hid: str, request: Request):
    b = verzamelaar.bronnen.get("hue")
    if not b or soort not in ("groep", "lamp"):
        raise HTTPException(404, "Onbekend")
    body = await request.json()
    try:
        groep = hue_indeling.leden(cfg.get("hue_indeling") or {}, hid) if soort == "lamp" and hid.startswith("s:") else None
        if groep is not None:                   # samengevoegde lamp: alle lampen tegelijk
            await asyncio.gather(*(b.bedienen(verzamelaar.sessie, "lamp", i, body.get("aan"), body.get("bri"), body.get("xy"), body.get("ct")) for i in groep))
        else:
            await b.bedienen(verzamelaar.sessie, soort, hid, body.get("aan"), body.get("bri"), body.get("xy"), body.get("ct"))
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Hue: {e}")
    return {"ok": True}


def _perioden():
    from .historie import jaarbegin, maandbegin
    u = cfg["uiterlijk"]
    return jaarbegin(u.get("jaarstart", 1), u.get("startdag", 1)), maandbegin(u.get("startdag", 1))


def _meters_met_periodes():
    """kWh-meters en stekkers met het verbruik van dit (contract)jaar en deze (contract)maand."""
    jaar, maand = _perioden()
    zelf = cfg.get("meters_jaarstart") or {}
    uit = []
    for m in verzamelaar.meters(cfg):
        j = historie.meter_periode(m["id"], m.get("kwh"), jaar, zelf.get(m["id"]))
        mnd = historie.meter_periode(m["id"], m.get("kwh"), maand)
        if j and mnd and mnd["kwh"] > j["kwh"]:          # zelf ingevuld jaarverbruik is leidend
            mnd["kwh"] = j["kwh"]
        uit.append(m | {"jaar": j, "maand": mnd, "afgeschakeld": bewaker.status(m["id"])})
    return uit


@app.put("/api/admin/jaarverbruik")
async def jaarverbruik(request: Request):
    """Zelf ingevuld verbruik dit (contract)jaar per meter {id: kWh | null}: daaruit de stand op de begindag."""
    eis_admin(request)
    body = await request.json()
    jaar, _ = _perioden()
    nu = {m["id"]: m.get("kwh") for m in verzamelaar.meters(cfg)}
    zelf = cfg.setdefault("meters_jaarstart", {})
    for mid, waarde in body.items():
        if waarde in (None, ""):
            zelf.pop(mid, None)
        elif mid in nu and nu[mid] is not None:
            zelf[mid] = {"datum": jaar.isoformat(), "kwh": round(nu[mid] - max(0.0, float(waarde)), 3)}
    config.opslaan(cfg)
    return {"ok": True, "meters": _meters_met_periodes()}


@app.api_route("/api/accu/sturing", methods=["PUT", "POST"])
async def accu_sturing(request: Request):
    """Keuzes voor de thuisaccu vanaf het paneel: sturing aan/uit, laden (zon/goedkoop/beide), ontladen (altijd/duur/nooit).
    Met de pincode aan alleen na ontgrendelen (zelfde pincode en cookie als Instellingen)."""
    eis_admin(request)
    body = await request.json()
    st = cfg.setdefault("accusturing", dict(accusturing.STANDAARD))
    if body.get("laden") in ("zon", "goedkoop", "beide"):
        st["laden"] = body["laden"]
    if body.get("ontladen") in ("altijd", "duur", "nooit"):
        st["ontladen"] = body["ontladen"]
    for k in ("max_laden", "max_ontladen"):                # hoogste laad- en ontlaadvermogen (W, alle accu's samen)
        if k in body:
            try:
                st[k] = max(100, min(10000, int(float(body[k]))))
            except (TypeError, ValueError):
                raise HTTPException(400, "Ongeldig vermogen")
    an = cfg["bronnen"].setdefault("anker", {})
    if "max_net" in body:                                   # grens voor het net tijdens laden (W)
        try:
            an["max_net"] = max(500, min(50000, int(float(body["max_net"]))))
        except (TypeError, ValueError):
            raise HTTPException(400, "Ongeldige grens")
    if "max_net_aan" in body:
        an["max_net_aan"] = str(body["max_net_aan"]).lower() in ("1", "true")
        if an["max_net_aan"] and not an.get("max_net"):
            an["max_net"] = 8000
    if "aan" in body:
        if body["aan"] and not (cfg["bronnen"].get("anker") or {}).get("modbus"):
            raise HTTPException(400, "Vul eerst bij Instellingen → Anker het Modbus-adres van de accu in")
        st["aan"] = bool(body["aan"])
        if not st["aan"]:
            await sturing.terug(verzamelaar, cfg)
            st["vorige_modi"] = {}
    config.opslaan(cfg)
    return {"ok": True}


@app.put("/api/volgorde")
async def volgorde_opslaan(request: Request):
    """Volgorde van de kaarten in één lijst op het dashboard (vanaf het paneel zelf, net als de Hue-indeling)."""
    body = await request.json()
    lijst, ids = str(body.get("lijst", "")), body.get("ids")
    if not re.fullmatch(r"[a-z]{1,20}", lijst) or not isinstance(ids, list) or len(ids) > 200:
        raise HTTPException(400, "Ongeldige volgorde")
    cfg.setdefault("volgorde", {})[lijst] = [str(i)[:100] for i in ids]
    config.opslaan(cfg)
    return {"ok": True}


@app.put("/api/hue/indeling")
async def hue_indeling_opslaan(request: Request):
    """Volgorde en samengevoegde lampen van de Hue-pagina (vanaf het paneel zelf, net als lampen schakelen)."""
    cfg["hue_indeling"] = hue_indeling.schoon(await request.json())
    config.opslaan(cfg)
    return {"ok": True, "indeling": cfg["hue_indeling"]}


@app.get("/api/camera/{cid}/beeld")
async def camera_beeld(cid: str):
    """Momentopname via de server: de inlog van de camera komt nooit in de browser."""
    b = verzamelaar.bronnen.get("hikvision" if cid.startswith("hk-") else "cameras")
    if not b:
        raise HTTPException(404, "Camera's staan uit")
    try:
        jpg = await b.beeld(verzamelaar.sessie, cid)
    except KeyError:
        raise HTTPException(404, "Onbekende camera")
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Camera: {e}")
    return Response(jpg, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@app.get("/api/admin/camera/zoeken")
async def camera_zoeken(request: Request):
    eis_admin(request)
    from . import camera
    gevonden = await asyncio.to_thread(camera.zoeken)
    return {"cameras": gevonden}


@app.post("/api/tado/{zid}")
async def tado_bedienen(zid: str, request: Request):
    """Temperatuur tot het volgende schemablok, uit, of terug naar het schema (telt mee voor de daglimiet van tado)."""
    b = verzamelaar.bronnen.get("tado")
    if not b:
        raise HTTPException(404, "tado staat uit")
    body = await request.json()
    try:
        await b.bedienen(verzamelaar.sessie, zid, temp=body.get("temp"), schema=bool(body.get("schema")),
                         uit=bool(body.get("uit")))
        if body.get("schema"):                  # nieuwe doeltemperatuur uit het schema meteen ophalen
            b.gelukt(await b.ophalen(verzamelaar.sessie))
    except KeyError:
        raise HTTPException(404, "Onbekende zone")
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"tado: {e}")
    return {"ok": True}


@app.post("/api/adax/{kid}")
async def adax_bedienen(kid: str, request: Request):
    """Temperatuur, aan of uit. Adax staat 1 aanvraag per 30 s toe: de opdracht gaat op de achtergrond weg."""
    b = verzamelaar.bronnen.get("adax")
    if not b:
        raise HTTPException(404, "Adax staat uit")
    body = await request.json()
    try:
        b.bedienen(verzamelaar.sessie, kid, temp=body.get("temp"), uit=bool(body.get("uit")), aan=bool(body.get("aan")))
    except KeyError:
        raise HTTPException(404, "Onbekende kamer")
    except (TypeError, ValueError):
        raise HTTPException(400, "Ongeldige temperatuur")
    return {"ok": True}


@app.post("/api/roborock/{duid}")
async def roborock_bedienen(duid: str, request: Request):
    """Start, pauze, stop, terug naar het dock of zoeken (de robot laat een geluid horen)."""
    b = verzamelaar.bronnen.get("roborock")
    if not b:
        raise HTTPException(404, "Roborock staat uit")
    actie = str((await request.json()).get("actie", ""))
    try:
        await b.bedienen(duid, actie)
    except KeyError:
        raise HTTPException(404, "Onbekende stofzuiger")
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:                      # noqa: BLE001
        logging.getLogger("wandpaneel.roborock").warning("%s %s: %s", duid, actie, e)
        raise HTTPException(502, f"Roborock: {e}")
    asyncio.create_task(_roborock_verversen(b))
    return {"ok": True}


async def _roborock_verversen(b):
    await asyncio.sleep(3)                      # de robot heeft even nodig om van toestand te wisselen
    try:
        b.gelukt(await b.ophalen(verzamelaar.sessie))
    except Exception:                           # noqa: BLE001
        pass


@app.get("/api/roborock/{duid}/kaart.png")
def roborock_kaart(duid: str):
    b = verzamelaar.bronnen.get("roborock")
    png = b.kaart(duid) if b else None
    if not png:
        raise HTTPException(404, "Geen kaart")
    return Response(png, media_type="image/png", headers={"Cache-Control": "no-store"})


@app.get("/api/roborock/{duid}/foto/{fid}.jpg")
def roborock_foto(duid: str, fid: str):
    b = verzamelaar.bronnen.get("roborock")
    jpg = b.foto(duid, fid) if b else None
    if not jpg:
        raise HTTPException(404, "Geen foto")
    return Response(jpg, media_type="image/jpeg", headers={"Cache-Control": "max-age=86400"})


@app.get("/api/ezviz/{serie}/foto.jpg")
def ezviz_foto(serie: str):
    """Foto van de laatste gebeurtenis (aanbellen of beweging) van een EZVIZ-apparaat."""
    b = verzamelaar.bronnen.get("ezviz")
    data = b.foto(serie) if b else None
    if not data:
        raise HTTPException(404, "Geen foto")
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


# ── logboek van alle meldingen (de schermen sturen nieuwe meldingen door; te zien bij Instellingen → Meldingen) ──
MELDINGLOG = config.DATA / "meldingen.json"


def _meldinglog():
    import json
    try:
        return json.loads(MELDINGLOG.read_text())
    except Exception:                           # noqa: BLE001
        return []


@app.post("/api/meldingen")
async def meldingen_bewaren(request: Request):
    """Nieuwe meldingen van een scherm; dezelfde melding (id, of zelfde tekst binnen 12 uur) maar één keer."""
    import json
    import time as _t
    body = await request.json()
    log_ = _meldinglog()
    for m in (body.get("items") or [])[:20]:
        if not isinstance(m, dict):
            continue
        item = {"id": str(m.get("id") or "")[:120], "t": float(m.get("t") or _t.time() * 1000),
                "tekst": str(m.get("tekst") or "")[:120], "sub": str(m.get("sub") or "")[:160],
                "soort": str(m.get("soort") or "")[:30], "ico": str(m.get("ico") or "bel")[:20],
                "ruw": str(m.get("ruw") or "")[:160], "kleur": str(m.get("kleur") or "")[:9]}
        if not item["id"] or not item["tekst"]:
            continue
        if any(x["id"] == item["id"] or (x["tekst"] == item["tekst"] and abs(x["t"] - item["t"]) < 12 * 3600000) for x in log_):
            continue
        log_.append(item)
    grens = (_t.time() - 30 * 86400) * 1000
    log_ = sorted([x for x in log_ if x["t"] > grens], key=lambda x: x["t"])[-300:]
    MELDINGLOG.write_text(json.dumps(log_))
    return {"ok": True}


@app.post("/api/meldingen/weg")
async def melding_weg(request: Request):
    """Melding weggetikt op een scherm: dan op alle schermen weg (in het logboek blijft hij staan)."""
    import json
    mid = str((await request.json()).get("id") or "")
    log_ = _meldinglog()
    for x in log_:
        if x["id"] == mid:
            x["weg"] = True
    MELDINGLOG.write_text(json.dumps(log_))
    return {"ok": True}


# ── gezichtsherkenning bij de voordeur ──
async def _gezicht_kijken(bron):
    """Een paar seconden van de voordeurcamera bekijken (in een thread) en herkende personen melden."""
    import json
    import time as _t
    c = _lijn_camera()
    if not c or gezichten.bezig:
        return None
    gezichten.bezig = True
    try:
        cams = verzamelaar.bronnen["cameras"]
        url = jpg = None
        try:
            url = await cams.rtsp(verzamelaar.sessie, c["id"])
        except Exception as e:                  # noqa: BLE001 – dan de momentopname
            logging.getLogger("wandpaneel.gezicht").info("geen RTSP: %s", e)
        if not url:
            jpg = await cams.beeld(verzamelaar.sessie, c["id"], 0)
        herkend = await asyncio.to_thread(gezichten.scan, url, jpg, bron)
        foto = jpg
        if herkend and not foto:                  # foto van dat moment voor bij de melding (tik op de melding)
            try:
                foto = await cams.beeld(verzamelaar.sessie, c["id"], 0)
            except Exception:                       # noqa: BLE001
                foto = None
        _gezicht_melden(herkend, c.get("naam") or "Voordeur", foto)
        return herkend
    finally:
        gezichten.bezig = False


def _gezicht_melden(herkend, waar, foto=None):
    import json
    import time as _t
    if not herkend or gezichten.cfg.get("melding", True) is False:
        return
    if ((cfg.get("uiterlijk") or {}).get("meldingen") or {}).get("gezicht") is False:
        return                                          # uitgezet bij Instellingen → Meldingen
    log_ = _meldinglog()
    nu = int(_t.time())
    if foto:
        try:
            BELFOTO.mkdir(parents=True, exist_ok=True)
            (BELFOTO / f"gezicht-{nu}.jpg").write_bytes(foto)
            for f in BELFOTO.glob("gezicht-*.jpg"):     # na 7 dagen weg
                if f.stat().st_mtime < _t.time() - 7 * 86400:
                    f.unlink(missing_ok=True)
        except Exception:                               # noqa: BLE001
            foto = None
    for naam in herkend:
        log_.append({"id": f"gezicht:{naam}:{nu}", "t": nu * 1000, "tekst": f"{naam} bij de voordeur",
                     "ruw": waar + (" · tik voor foto" if foto else ""), "soort": "gezicht", "ico": "camera"})
    MELDINGLOG.write_text(json.dumps([x for x in log_ if x["t"] > (_t.time() - 30 * 86400) * 1000][-300:]))


async def _gezicht_deurbel(bid):
    """Na het aanbellen: de foto van de deurbel zelf (EZVIZ, recht van voren) ook bekijken, zodra hij binnen is."""
    for _ in range(45):
        await asyncio.sleep(2)
        f = _bel_bestand(bid, ez=True)
        if f.is_file():
            while gezichten.bezig:
                await asyncio.sleep(1)
            gezichten.bezig = True
            try:
                herkend = await asyncio.to_thread(gezichten.scan, None, f.read_bytes(), "deurbel")
            finally:
                gezichten.bezig = False
            _gezicht_melden(herkend, "Deurbel")
            return


async def _gezicht_volgen():
    """Kijkt bij elke lijnoverschrijding, beweging of aanbelactie bij de voordeur (hooguit eens per 10 seconden)."""
    import time as _t
    from .camera import LIJN, BEWEGING
    if not gezicht.beschikbaar():
        return                                  # Raspberry Pi: geen OpenCV in het image
    vorige, laatst = None, 0
    while True:
        await asyncio.sleep(1)
        try:
            c = _lijn_camera()
            b = verzamelaar.bronnen.get("ezviz")
            cid = c["id"] if c else ""
            nu = ((LIJN.get(cid) or {}).get("teller", 0), (BEWEGING.get(cid) or {}).get("teller", 0),
                  (getattr(b, "bel", None) or {}).get("id") if b else None)
            if vorige is None or not gezichten.cfg.get("aan") or not c:
                vorige = nu
                continue
            if nu == vorige or _t.time() - laatst < 10:
                continue
            bron = "aanbellen" if nu[2] != vorige[2] else "lijn" if nu[0] != vorige[0] else "beweging"
            vorige, laatst = nu, _t.time()
            if bron == "aanbellen" and nu[2]:
                asyncio.create_task(_gezicht_deurbel(nu[2]))
            await _gezicht_kijken(bron)
        except asyncio.CancelledError:
            raise
        except Exception as e:                  # noqa: BLE001
            logging.getLogger("wandpaneel.gezicht").warning("gezicht volgen: %s", e)
            await asyncio.sleep(10)


@app.get("/api/admin/gezicht")
def gezicht_lezen(request: Request):
    eis_admin(request)
    return gezichten.status()


@app.post("/api/admin/gezicht")
async def gezicht_opslaan(request: Request):
    """{"aan"}, {"melding"}, {"nieuw": naam}, {"hernoem": pid, "naam"}, {"weg": pid}, {"foto_weg": [pid, fid]},
    {"koppel": [pid, recent-id]}, {"recent_weg": recent-id of "alle"} of {"kijk": true} (nu een paar seconden kijken)."""
    eis_admin(request)
    b = await request.json()
    g = cfg.setdefault("gezicht", {"aan": False, "melding": True})
    if "aan" in b or "melding" in b:
        if "aan" in b:
            g["aan"] = bool(b["aan"])
        if "melding" in b:
            g["melding"] = bool(b["melding"])
        config.opslaan(cfg)
    try:
        if b.get("nieuw"):
            gezichten.nieuw(b["nieuw"])
        if b.get("hernoem"):
            gezichten.hernoem(str(b["hernoem"]), b.get("naam") or "")
        if b.get("weg"):
            gezichten.weg(str(b["weg"]))
        if isinstance(b.get("foto_weg"), list) and len(b["foto_weg"]) == 2:
            gezichten.foto_weg(*map(str, b["foto_weg"]))
        if isinstance(b.get("koppel"), list) and len(b["koppel"]) == 2:
            gezichten.van_recent(*map(str, b["koppel"]))
        if b.get("recent_weg"):
            gezichten.recent_weg(str(b["recent_weg"]))
        if b.get("kijk"):
            if not gezicht.beschikbaar():
                raise ValueError("Gezichtsherkenning is op dit apparaat niet beschikbaar")
            await _gezicht_kijken("handmatig")
    except (KeyError, ValueError) as e:
        raise HTTPException(400, str(e).strip("'"))
    return gezichten.status()


@app.post("/api/admin/gezicht/{pid}/foto")
async def gezicht_foto(pid: str, request: Request):
    """Foto uploaden (jpg/png, ruwe bytes): het grootste gezicht erop wordt aan de persoon toegevoegd."""
    eis_admin(request)
    data = await request.body()
    if not data or len(data) > 15_000_000:
        raise HTTPException(400, "Geen of te grote foto")
    if not gezicht.beschikbaar():
        raise HTTPException(400, "Gezichtsherkenning is op dit apparaat niet beschikbaar")
    try:
        await asyncio.to_thread(gezichten.van_foto, pid, data)
    except (KeyError, ValueError) as e:
        raise HTTPException(400, str(e).strip("'"))
    return gezichten.status()


@app.get("/api/admin/gezicht/beeld/{naam}.jpg")
def gezicht_beeld(naam: str, request: Request):
    eis_admin(request)
    jpg = gezichten.uitsnede(naam)
    if not jpg:
        raise HTTPException(404, "Geen beeld")
    return Response(jpg, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})


def _cameralijn():
    from .camera import LIJN
    return {k: dict(v) for k, v in LIJN.items()}


def _meldingen_nu():
    """Meldingen voor het dashboard: laatste 7 dagen, niet weggetikt (op elk scherm dezelfde)."""
    import time as _t
    grens = (_t.time() - 7 * 86400) * 1000
    return [{k: x.get(k) for k in ("id", "t", "tekst", "ruw", "ico", "kleur", "soort")} for x in _meldinglog() if x["t"] > grens and not x.get("weg")]


@app.get("/api/admin/meldingen")
def meldingen_lezen(request: Request):
    eis_admin(request)
    return {"meldingen": list(reversed(_meldinglog()))}


@app.get("/api/gezicht/{t}/foto.jpg")
def gezicht_foto(t: str):
    """Momentopname van de voordeurcamera toen een bekend persoon werd herkend."""
    f = BELFOTO / f"gezicht-{t}.jpg"
    if not t.isdigit() or not f.is_file():
        raise HTTPException(404, "Geen foto")
    return Response(f.read_bytes(), media_type="image/jpeg", headers={"Cache-Control": "max-age=3600"})


@app.get("/api/lijn/{lid}/foto.jpg")
def lijn_foto(lid: str):
    """Momentopname van de voordeurcamera toen iemand over de lijn liep."""
    f = BELFOTO / f"lijn-{lid}.jpg"
    if not lid.isdigit() or not f.is_file():
        raise HTTPException(404, "Geen foto")
    return Response(f.read_bytes(), media_type="image/jpeg", headers={"Cache-Control": "max-age=3600"})


@app.get("/api/bel/{bid}/foto.jpg")
def bel_foto(bid: str):
    """Momentopname van de voordeurcamera bij het aanbellen (anders de foto van de deurbel zelf)."""
    for ez in (False, True):
        f = _bel_bestand(bid, ez)
        if f.is_file():
            return Response(f.read_bytes(), media_type="image/jpeg", headers={"Cache-Control": "max-age=3600"})
    raise HTTPException(404, "Geen foto")


@app.get("/api/bambu/beeld")
async def bambu_beeld():
    """Camerabeeld van de Bambu Lab-printer (lokaal, poort 6000); de toegangscode blijft op de server."""
    b = verzamelaar.bronnen.get("bambu")
    if not b or not b.cfg.get("host"):
        raise HTTPException(404, "Printer staat uit")
    try:
        jpg = await b.beeld()
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Printer: {e}")
    return Response(jpg, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@app.get("/api/bambu/klaar.jpg")
def bambu_klaar_foto():
    """Camerabeeld van de printer van kort nadat de laatste print klaar (of mislukt) was."""
    b = verzamelaar.bronnen.get("bambu")
    if not b or not getattr(b, "klaar_foto", None):
        raise HTTPException(404, "Geen foto")
    return Response(b.klaar_foto, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@app.post("/api/appletv/{actie}")
async def appletv_bedienen(actie: str, request: Request):
    """Apple TV bedienen: aan, uit, toets (play_pause, next, previous, menu, home, volume_up, …) of app (bundle-id)."""
    b = verzamelaar.bronnen.get("appletv")
    if not b or actie not in ("aan", "uit", "toets", "app"):
        raise HTTPException(404, "Onbekend")
    waarde = (await request.json()).get("waarde") if actie in ("toets", "app") else None
    try:
        await b.bedienen(actie, waarde)
    except KeyError:
        raise HTTPException(404, "Onbekende toets")
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Apple TV: {e}")
    return {"ok": True}


@app.get("/api/appletv/hoes/{sleutel}.jpg")
def appletv_hoes(sleutel: str):
    b = verzamelaar.bronnen.get("appletv")
    h = getattr(b, "hoes", None) if b else None
    if not h or h[0] != sleutel or not h[1]:
        raise HTTPException(404, "Geen hoes")
    return Response(h[1], media_type="image/jpeg", headers={"Cache-Control": "max-age=86400"})


@app.get("/api/zeromouse/{eid}/foto.jpg")
async def zeromouse_foto(eid: str):
    """Foto van een passage door het kattenluik (ZeroMOUSE); de sleutels blijven op de server."""
    b = verzamelaar.bronnen.get("zeromouse")
    try:
        data = await b.foto(verzamelaar.sessie, eid) if b else None
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"ZeroMOUSE: {e}")
    if not data:
        raise HTTPException(404, "Geen foto")
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "max-age=3600"})


@app.post("/api/admin/lijn/test")
def lijn_test(request: Request):
    """Doet alsof iemand bij de voordeur over de lijn loopt (melding + momentopname)."""
    eis_admin(request)
    from .camera import LIJN
    c = _lijn_camera()
    if not c:
        raise HTTPException(400, "Geen camera met Voordeur in de naam")
    x = LIJN.setdefault(c["id"], {"tijd": None, "teller": 0})
    x["tijd"], x["teller"] = __import__("time").time(), x["teller"] + 1
    return {"ok": True, "camera": c.get("naam")}


@app.post("/api/admin/ezviz/test")
def ezviz_test(request: Request):
    """Doet alsof er wordt aangebeld, om de melding op het dashboard te zien (met de laatste foto als die er is)."""
    eis_admin(request)
    b = verzamelaar.bronnen.get("ezviz")
    if not b:
        raise HTTPException(404, "Zet EZVIZ eerst aan en log in.")
    import time as _t
    serie = next(iter(b.fotos), None) or next(iter(b.vorige), "test")
    naam = next((a["naam"] for a in b.waarden.get("apparaten", []) if a["id"] == serie), "Deurbel")
    b.teller += 1
    b.bel = {"id": f"test-{b.teller}-{int(_t.time())}", "serie": serie, "naam": naam, "tijd": int(_t.time()),
             "foto": serie in b.fotos}
    b.waarden = {**b.waarden, "bel": b.bel}
    return {"ok": True}


EZVIZ_KOPPEL = {}


@app.post("/api/admin/ezviz/login")
async def ezviz_login(request: Request):
    """Inloggen in stappen: wachtwoord → eventueel plaatje (captcha, typ je zelf over) → eventueel code per sms/e-mail."""
    eis_admin(request)
    from . import ezviz
    body = await request.json()
    try:
        if body.get("code"):
            if not EZVIZ_KOPPEL.get("k"):
                raise HTTPException(400, "Begin opnieuw met inloggen.")
            uit = await asyncio.to_thread(EZVIZ_KOPPEL["k"].met_code, str(body["code"]).strip())
        elif body.get("captcha"):
            if not EZVIZ_KOPPEL.get("k"):
                raise HTTPException(400, "Begin opnieuw met inloggen.")
            uit = await asyncio.to_thread(EZVIZ_KOPPEL["k"].met_captcha, str(body["captcha"]).strip())
        else:
            e = cfg["bronnen"].get("ezviz", {})
            email = str(body.get("email") or e.get("email") or "").strip()
            pw = str(body.get("password") or "")
            if pw == "__ingevuld__" or not pw:
                pw = e.get("password", "")
            if "@" not in email and not email.replace("+", "").isdigit():
                raise HTTPException(400, "Vul het e-mailadres (of telefoonnummer) van je EZVIZ-account in.")
            if not pw:
                raise HTTPException(400, "Vul je EZVIZ-wachtwoord in.")
            k = await asyncio.to_thread(ezviz.Koppelen, email, pw, e.get("url") or ezviz.URL)
            EZVIZ_KOPPEL.clear()
            EZVIZ_KOPPEL.update(k=k, email=email, pw=pw)
            uit = await asyncio.to_thread(k.start)
    except HTTPException:
        raise
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(400, f"EZVIZ: {e}")
    if uit["stap"] != "klaar":
        return uit
    e = cfg["bronnen"].setdefault("ezviz", {})
    e.update(aan=True, email=EZVIZ_KOPPEL["email"], password=EZVIZ_KOPPEL["pw"], token=uit["token"])
    e.setdefault("interval", 20)
    EZVIZ_KOPPEL.clear()
    config.opslaan(cfg)
    await verzamelaar.starten(cfg)
    return {"stap": "klaar"}


ROBOROCK_KOPPEL = {}


@app.post("/api/admin/roborock/code")
async def roborock_code(request: Request):
    """Stap 1: Roborock stuurt een inlogcode naar het e-mailadres van het account."""
    eis_admin(request)
    from . import roborock
    email = str((await request.json()).get("email", "")).strip()
    if "@" not in email:
        raise HTTPException(400, "Vul het e-mailadres van je Roborock-account in.")
    try:
        ROBOROCK_KOPPEL.clear()
        ROBOROCK_KOPPEL.update(client=await roborock.code_aanvragen(email), email=email)
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Roborock: {e}")
    return {"ok": True}


@app.post("/api/admin/roborock/login")
async def roborock_login(request: Request):
    """Stap 2: inloggen met de code uit de e-mail; alleen de sessie wordt bewaard."""
    eis_admin(request)
    from . import roborock
    code = str((await request.json()).get("code", "")).strip()
    if not ROBOROCK_KOPPEL.get("client"):
        raise HTTPException(400, "Vraag eerst een code aan.")
    if not code.isdigit():
        raise HTTPException(400, "De code bestaat uit cijfers.")
    try:
        sessie, base_url = await roborock.inloggen(ROBOROCK_KOPPEL["client"], code)
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(400, f"Inloggen mislukt: {e}")
    r = cfg["bronnen"].setdefault("roborock", {})
    r.update(aan=True, email=ROBOROCK_KOPPEL["email"], sessie=sessie, base_url=base_url or "")
    r.setdefault("interval", 30)
    ROBOROCK_KOPPEL.clear()
    config.opslaan(cfg)
    await verzamelaar.starten(cfg)
    return {"ok": True}


TADO_KOPPEL = {}


@app.post("/api/admin/tado/start")
async def tado_start(request: Request):
    """Begint het inloggen bij tado: geeft de link waar de gebruiker zelf inlogt."""
    eis_admin(request)
    from . import tado
    try:
        d = await tado.koppel_start(verzamelaar.sessie)
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"tado niet bereikbaar: {e}")
    TADO_KOPPEL.clear()
    TADO_KOPPEL.update(code=d["device_code"])
    return {"link": d.get("verification_uri_complete") or d.get("verification_uri"), "code": d.get("user_code"),
            "geldig": d.get("expires_in", 300)}


@app.get("/api/admin/tado/controle")
async def tado_controle(request: Request):
    eis_admin(request)
    from . import tado
    if not TADO_KOPPEL.get("code"):
        raise HTTPException(400, "Begin eerst met koppelen.")
    try:
        sleutel = await tado.koppel_controle(verzamelaar.sessie, TADO_KOPPEL["code"])
    except Exception as e:                      # noqa: BLE001
        TADO_KOPPEL.clear()
        raise HTTPException(400, f"tado: {e}")
    if not sleutel:
        return {"klaar": False}
    TADO_KOPPEL.clear()
    t = cfg["bronnen"].setdefault("tado", {})
    t.update(aan=True, sleutel=sleutel)
    t.setdefault("interval", 900)
    config.opslaan(cfg)
    await verzamelaar.starten(cfg)
    return {"klaar": True}


@app.get("/api/admin/hw/zoeken")
async def hw_zoeken(request: Request):
    eis_admin(request)
    import aiohttp
    from .bronnen import hw_zoeken as zoek
    async with aiohttp.ClientSession() as s:
        return {"apparaten": await zoek(s, _net(request))}


@app.get("/api/admin/tapo/zoeken")
async def tapo_zoeken(request: Request):
    """Tapo-stekkers op het netwerk (broadcast). Met een bewaard account ook hun naam uit de Tapo-app."""
    eis_admin(request)
    from .tapo import Tapo
    b = verzamelaar.bronnen.get("meters")
    t = (b.tapo if b and getattr(b, "tapo", None) else None) or Tapo(cfg["bronnen"].get("tapo"))
    try:
        stekkers = await t.zoeken()
    except Exception as e:                          # noqa: BLE001
        raise HTTPException(502, f"Tapo zoeken: {e}"[:200])
    return {"stekkers": stekkers, "account": t.ingesteld}


@app.get("/api/admin/hue/zoeken")
async def hue_zoeken(request: Request):
    eis_admin(request)
    import aiohttp
    from . import hue
    async with aiohttp.ClientSession() as s:
        return {"bridges": await hue.zoeken(s, _net(request))}


@app.post("/api/admin/hue/koppelen")
async def hue_koppelen(request: Request):
    """Wacht tot 30 s tot de knop op de bridge is ingedrukt en bewaart dan de sleutel (alleen op de server)."""
    eis_admin(request)
    import aiohttp
    from . import hue
    host = str((await request.json()).get("host", "")).strip()
    if not host:
        raise HTTPException(400, "Vul eerst het IP-adres van de bridge in.")
    try:
        async with aiohttp.ClientSession() as s:
            if not await hue.bridge_info(s, host):
                raise HTTPException(400, "Op dit adres staat geen Hue-bridge.")
            sleutel = await hue.koppelen(s, host)
    except HTTPException:
        raise
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Bridge niet bereikbaar: {e}")
    if not sleutel:
        raise HTTPException(408, "Geen knop ingedrukt. Druk op de ronde knop op de bridge en probeer het opnieuw.")
    cfg["bronnen"]["hue"] = {"aan": True, "host": host, "sleutel": sleutel}
    config.opslaan(cfg)
    await verzamelaar.starten(cfg)
    return {"ok": True}


ATV_KOPPEL = {}


@app.post("/api/admin/appletv/zoeken")
async def appletv_zoeken(request: Request):
    eis_admin(request)
    from . import appletv
    try:
        return {"tvs": await appletv.zoeken()}
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Zoeken lukt niet: {e}")


@app.post("/api/admin/appletv/koppel")
async def appletv_koppel(request: Request):
    """Koppelen in twee rondes (AirPlay, dan Companion). Body: {host, naam} = beginnen, {pin} = code van het tv-scherm."""
    eis_admin(request)
    from . import appletv
    body = await request.json()
    a = cfg["bronnen"].setdefault("appletv", {})
    try:
        if body.get("host"):
            host = str(body["host"]).strip()
            if not re.fullmatch(r"[\w.\-]+", host):
                raise HTTPException(400, "Ongeldig adres")
            a.update(host=host, naam=str(body.get("naam") or "")[:60], sleutels={})
            ATV_KOPPEL.clear()
            ATV_KOPPEL["k"] = appletv.Koppelen(host, "AirPlay")
            await ATV_KOPPEL["k"].begin()
            return {"stap": "pin", "ronde": 1}
        k = ATV_KOPPEL.get("k")
        if not k:
            raise HTTPException(400, "Begin eerst met koppelen")
        sleutel = await k.pin(body.get("pin", ""))
        a.setdefault("sleutels", {})[k.protocol.lower()] = sleutel
        config.opslaan(cfg)
        if k.protocol == "AirPlay":
            ATV_KOPPEL["k"] = appletv.Koppelen(k.host, "Companion")
            await ATV_KOPPEL["k"].begin()
            return {"stap": "pin", "ronde": 2}
        ATV_KOPPEL.clear()
        await verzamelaar.starten(cfg)
        return {"stap": "ok"}
    except HTTPException:
        raise
    except Exception as e:                      # noqa: BLE001
        ATV_KOPPEL.clear()
        raise HTTPException(502, f"Koppelen lukt niet: {e}")


TV_KOPPEL = {}


@app.post("/api/admin/tv/start")
async def tv_start(request: Request):
    """Vraagt de Philips-tv om een pincode op het scherm te tonen."""
    eis_admin(request)
    from . import tv
    host = str((await request.json()).get("host", "")).strip()
    if not re.fullmatch(r"[\w.\-]+", host):
        raise HTTPException(400, "Vul eerst het IP-adres van de tv in.")
    try:
        k = await tv.koppel_start(verzamelaar.sessie, host)
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(502, f"Tv niet bereikbaar of weigert: {e}")
    TV_KOPPEL.clear()
    TV_KOPPEL.update(k)
    return {"ok": True}


@app.post("/api/admin/tv/pin")
async def tv_pin(request: Request):
    """Maakt de koppeling af met de pincode van het tv-scherm; de sleutel blijft op de server."""
    eis_admin(request)
    from . import tv
    if not TV_KOPPEL:
        raise HTTPException(400, "Vraag eerst een pincode aan.")
    try:
        await tv.koppel_pin(verzamelaar.sessie, TV_KOPPEL, (await request.json()).get("pin", ""))
    except Exception as e:                      # noqa: BLE001
        raise HTTPException(400, f"Tv: {e}")
    t = cfg["bronnen"].setdefault("tv", {})
    t.update(aan=True, host=TV_KOPPEL["host"], gebruiker=TV_KOPPEL["gebruiker"], sleutel=TV_KOPPEL["sleutel"])
    TV_KOPPEL.clear()
    config.opslaan(cfg)
    await verzamelaar.starten(cfg)
    return {"ok": True}


@app.get("/api/admin/tv/zoeken")
async def tv_zoeken(request: Request):
    """Philips-tv's op het netwerk (antwoorden op https-poort 1926 met /6/system)."""
    eis_admin(request)
    import asyncio
    import aiohttp

    async def een(ip):
        try:
            async with verzamelaar.sessie.get(f"https://{ip}:1926/6/system", ssl=False,
                                              timeout=aiohttp.ClientTimeout(total=2)) as r:
                d = await r.json(content_type=None)
            return {"host": ip, "naam": d.get("name") or "Philips TV"} if isinstance(d, dict) and d.get("api_version") else None
        except Exception:                       # noqa: BLE001
            return None
    res = await asyncio.gather(*(een(f"{_net(request)}.{i}") for i in range(1, 255)))
    return {"tvs": [r for r in res if r]}


@app.get("/api/admin/solaredge/zoeken")
async def solaredge_zoeken(request: Request):
    """SolarEdge-omvormers op het netwerk: Modbus TCP (poort van de instellingen, standaard 1502) met SunSpec-kop
    "SunS" en fabrikant SolarEdge (alleen lezen). Omvormers die al zijn ingesteld worden niet aangesproken
    (een SolarEdge accepteert maar één Modbus-verbinding tegelijk)."""
    eis_admin(request)
    from .solaredge import lees_registers, ontleden, START, AANTAL
    se = cfg["bronnen"].get("solaredge") or {}
    poort, eenheid = int(se.get("poort") or 1502), int(se.get("eenheid") or 1)
    bekend = [h for h in re.split(r"[\s,;]+", se.get("host", "")) if h]

    async def open_(ip):
        try:
            _, w = await asyncio.wait_for(asyncio.open_connection(ip, poort), 1)
            w.close()
            return ip
        except Exception:                           # noqa: BLE001
            return None

    def tekst(regs):
        return b"".join(r.to_bytes(2, "big") for r in regs).split(b"\0")[0].decode(errors="ignore").strip()

    async def omvormer(ip):
        try:
            kop = await lees_registers(ip, poort, eenheid, 40000, 36, timeout=3)
            if kop[0:2] != [0x5375, 0x6E53]:           # "SunS"
                return None
            fabrikant, model = tekst(kop[4:20]), tekst(kop[20:36])
            await asyncio.sleep(.3)
            w = ontleden(await lees_registers(ip, poort, eenheid, START, AANTAL, timeout=3))
            return {"host": ip, "fabrikant": fabrikant, "model": model, "w": w["zon"], "status": w["zon_status"],
                    "solaredge": "solaredge" in fabrikant.lower()}
        except Exception:                           # noqa: BLE001 – ander Modbus-apparaat
            return None
    kandidaten = [ip for ip in await asyncio.gather(*(open_(f"{_net(request)}.{i}") for i in range(1, 255)))
                  if ip and ip not in bekend]
    gevonden = [r for r in await asyncio.gather(*(omvormer(ip) for ip in kandidaten)) if r]
    return {"poort": poort, "bekend": bekend, "omvormers": gevonden}

SCHERMEN = []


@app.post("/api/scherm")
async def scherm_melden(request: Request):
    """Schermmaten van een paneel (om de indeling op een iPad na te kijken); alleen de laatste 20, in het geheugen."""
    try:
        d = await request.json()
    except Exception:                               # noqa: BLE001
        return {"ok": False}
    SCHERMEN.insert(0, {"t": int(__import__("time").time()), "ua": request.headers.get("user-agent", "")[:160],
                        **{k: d[k] for k in list(d)[:30] if isinstance(d[k], (int, float, str, bool))}})
    del SCHERMEN[20:]
    return {"ok": True}


@app.get("/api/admin/schermen")
async def schermen(request: Request):
    eis_admin(request)
    return SCHERMEN


@app.post("/api/admin/picnic")
async def picnic_inloggen(request: Request):
    """Picnic: inloggen (stuurt meestal een sms-code), de code invullen of uitloggen. Body: {email, password} | {code} | {uit}."""
    eis_admin(request)
    b = verzamelaar.bronnen.get("picnic")
    if not b:
        raise HTTPException(400, "Zet eerst de plugin Picnic aan en druk op Bewaar")
    body = await request.json()
    p = cfg["bronnen"].setdefault("picnic", {})
    try:
        if body.get("uit"):
            b.uitloggen()
            return {"stap": "uit"}
        if body.get("code"):
            stap = await asyncio.to_thread(b.code, body["code"])
        else:
            if isinstance(body.get("email"), str) and body["email"].strip():
                p["email"] = body["email"].strip()[:120]
            if isinstance(body.get("password"), str) and body["password"] and body["password"] != "__ingevuld__":
                p["password"] = body["password"]
            if not p.get("email") or not p.get("password"):
                raise RuntimeError("vul je e-mailadres en wachtwoord van Picnic in")
            config.opslaan(cfg)
            stap = await asyncio.to_thread(b.inloggen, p["email"], p["password"])
    except Exception as e:                          # noqa: BLE001
        raise HTTPException(400, f"Picnic: {e}"[:200])
    if stap == "ok":
        b.wekker.set()                              # meteen de bezorgingen ophalen
    return {"stap": stap}


@app.get("/api/admin/anker/zoeken")
async def anker_zoeken(request: Request):
    """Anker-accu's op het netwerk: Modbus TCP (poort 502) die op de Anker-registers antwoordt (alleen lezen)."""
    eis_admin(request)
    from .bronnen import anker_zoeken as zoeken
    return {"accus": await zoeken(_net(request))}


@app.get("/api/admin/plaats")
async def plaats_zoeken(request: Request, q: str = ""):
    """Plaatsnaam → coördinaten (Open-Meteo geocoding; alleen de getypte naam gaat mee)."""
    eis_admin(request)
    q = q.strip()[:80]
    if len(q) < 2:
        return {"plaatsen": []}
    import aiohttp
    if any(c.isdigit() for c in q):                # met huisnummer: een adres (OpenStreetMap), tot op de meter
        try:
            async with verzamelaar.sessie.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={"q": q, "format": "jsonv2", "addressdetails": 1, "limit": 6, "accept-language": "nl"},
                    headers={"User-Agent": "wandpaneel/" + VERSIE},
                    timeout=aiohttp.ClientTimeout(total=8)) as r:
                d = await r.json()
        except Exception:                       # noqa: BLE001
            raise HTTPException(502, "Zoeken lukt nu niet")
        uit = []
        for p in d or []:
            a = p.get("address") or {}
            stad = a.get("city") or a.get("town") or a.get("village") or a.get("municipality") or ""
            straat = " ".join(x for x in (a.get("road"), a.get("house_number")) if x)
            uit.append({"naam": stad or straat, "adres": straat, "regio": a.get("state") or "", "land": a.get("country") or "",
                        "lat": round(float(p["lat"]), 5), "lon": round(float(p["lon"]), 5)})
        return {"plaatsen": uit}
    try:
        async with verzamelaar.sessie.get("https://geocoding-api.open-meteo.com/v1/search",
                                          params={"name": q, "count": 8, "language": "nl", "format": "json"},
                                          timeout=aiohttp.ClientTimeout(total=8)) as r:
            d = await r.json()
    except Exception:                           # noqa: BLE001
        raise HTTPException(502, "Zoeken lukt nu niet")
    return {"plaatsen": [{"naam": p.get("name"), "regio": p.get("admin1") or "", "land": p.get("country") or "",
                          "lat": round(p["latitude"], 3), "lon": round(p["longitude"], 3)}
                         for p in d.get("results", []) or []]}
