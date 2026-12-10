"""Wandpaneel – dashboard voor energie, accu, muziek, licht en camera's.

Dashboard:  /            (alleen lezen, voor het LAN)
Beheer:     /admin       (wachtwoord; bronnen, koppeling en tegels instellen)
"""
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import auth, config, zon
from .bronnen import Verzamelaar

VERSIE = "0.2.0"
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
STATIC = Path(__file__).parent / "static"

cfg = config.laden()
verzamelaar = Verzamelaar()


@asynccontextmanager
async def levensloop(app):
    await verzamelaar.starten(cfg)
    yield
    await verzamelaar.stoppen()


app = FastAPI(title="Wandpaneel", version=VERSIE, lifespan=levensloop, docs_url=None, redoc_url=None)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


def is_admin(request: Request):
    return auth.cookie_geldig(cfg, request.cookies.get(auth.COOKIE))


def eis_admin(request: Request):
    if not is_admin(request):
        raise HTTPException(401, "Niet ingelogd")


# ── pagina's ──
@app.get("/")
def dashboard():
    return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/admin")
def beheer():
    return FileResponse(STATIC / "admin.html", headers={"Cache-Control": "no-cache"})


# ── dashboard-data ──
@app.get("/api/state")
def state():
    lat, lon = cfg["locatie"]["lat"], cfg["locatie"]["lon"]
    return {
        "naam": cfg["naam"],
        "dag": zon.is_dag(lat, lon),
        "waarden": verzamelaar.waarden(cfg),
        "tegels": [t["id"] for t in cfg["tegels"] if t.get("aan")],
        "bronnen": {n: {"ok": b.ok, "leeftijd": b.status()["leeftijd"]} for n, b in verzamelaar.bronnen.items()},
        "versie": VERSIE,
    }


# ── beheer ──
@app.get("/api/admin/status")
def admin_status(request: Request):
    return {"wachtwoord_gezet": auth.heeft_wachtwoord(cfg), "ingelogd": is_admin(request)}


@app.post("/api/admin/login")
async def login(request: Request, response: Response):
    body = await request.json()
    ww = str(body.get("wachtwoord", ""))
    if not auth.heeft_wachtwoord(cfg):            # eerste keer: wachtwoord instellen
        if len(ww) < 8:
            raise HTTPException(400, "Kies een wachtwoord van minstens 8 tekens.")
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
    bronnen = {n: b.status() for n, b in verzamelaar.bronnen.items()}
    return {"config": config.voor_browser(cfg), "bronnen": bronnen}


@app.put("/api/admin/config")
async def config_opslaan(request: Request):
    eis_admin(request)
    nieuw = await request.json()
    config.bijwerken(cfg, nieuw)
    await verzamelaar.starten(cfg)                # bronnen opnieuw starten met de nieuwe instellingen
    return {"ok": True}


@app.post("/api/admin/wachtwoord")
async def wachtwoord_wijzigen(request: Request):
    eis_admin(request)
    ww = str((await request.json()).get("wachtwoord", ""))
    if len(ww) < 8:
        raise HTTPException(400, "Kies een wachtwoord van minstens 8 tekens.")
    auth.wachtwoord_zetten(cfg, ww)
    config.opslaan(cfg)
    return {"ok": True}


@app.exception_handler(HTTPException)
async def fout(request, exc):
    return JSONResponse({"fout": exc.detail}, status_code=exc.status_code)
