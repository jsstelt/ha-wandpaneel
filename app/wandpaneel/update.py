"""Updates: is er een nieuwere uitgebrachte versie in de repo, en zo ja, de updater op de Pi vragen om bij te werken.

Een versie "uitbrengen" = een git-tag vX.Y.Z in de repo (tools/release.sh doet dat). Gewone commits op main
komen dus niet vanzelf op andermans paneel; alleen wat je als versie uitbrengt.

- Controleren: `git ls-remote --tags` (geen GitHub-API, dus geen limiet), eens per 6 uur en als de
  instellingen open gaan. Wat er nieuw is, komt uit de regels "- vX.Y.Z: …" in de README van die versie.
- Bijwerken: de app schrijft data/update-aanvraag.json; de updater op de Pi (pi/update.sh, door systemd
  gestart) haalt de versie op, bouwt hem en herstart de app. Zonder updater (bv. de eigen server met
  app/deploy.sh) toont de pagina alleen dat er een nieuwe versie is.
"""
import asyncio
import json
import logging
import os
import re
import time

import aiohttp

from . import config

log = logging.getLogger("wandpaneel.update")
STANDAARD_REPO = "https://github.com/jsstelt/ha-wandpaneel"
TAG = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")
UPDATER = config.DATA / "updater.json"           # schrijft pi/install.sh
AANVRAAG = config.DATA / "update-aanvraag.json"
STATUS = config.DATA / "update-status.json"
LOGBESTAND = config.DATA / "update.log"


def _versie(t):
    m = TAG.match(t if t.startswith("v") else "v" + t)
    return tuple(int(x) for x in m.groups()) if m else None


def _repo():
    try:
        return json.loads(UPDATER.read_text()).get("repo") or STANDAARD_REPO
    except (OSError, ValueError):
        return STANDAARD_REPO


def updater_aanwezig():
    return UPDATER.exists()


class Updates:
    def __init__(self, huidig):
        self.huidig = huidig
        self.nieuwste = None          # "v0.28.0"
        self.notities = []
        self.fout = ""
        self.tijd = 0.0
        self._slot = asyncio.Lock()

    def nieuwer(self):
        return bool(self.nieuwste and _versie(self.nieuwste) > _versie(self.huidig))

    async def controleren(self, sessie, opnieuw=False):
        async with self._slot:
            if not opnieuw and time.time() - self.tijd < 600:
                return
            self.tijd = time.time()
            try:
                tags = await self._tags()
                self.nieuwste = max(tags, key=_versie) if tags else None
                self.fout = ""
                self.notities = await self._notities(sessie) if self.nieuwer() else []
            except Exception as e:                        # noqa: BLE001
                self.fout = f"controleren lukt nu niet ({str(e)[:120] or type(e).__name__})"
                log.warning(self.fout)

    async def _tags(self):
        p = await asyncio.create_subprocess_exec(
            "git", "ls-remote", "--tags", "--refs", _repo(),
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
            env={**os.environ, "HOME": "/tmp", "GIT_TERMINAL_PROMPT": "0"})
        try:
            uit, err = await asyncio.wait_for(p.communicate(), 30)
        except asyncio.TimeoutError:
            p.kill()
            raise RuntimeError("geen antwoord van GitHub")
        if p.returncode:
            raise RuntimeError(err.decode(errors="replace").strip().splitlines()[-1] if err else "git ls-remote mislukt")
        tags = [r.rsplit("refs/tags/", 1)[-1] for r in uit.decode().split("\n") if "refs/tags/" in r]
        return [t for t in tags if TAG.match(t)]

    async def _notities(self, sessie):
        """Regels '- vX.Y.Z: …' uit de README van de nieuwste versie, nieuwer dan de huidige."""
        repo = _repo()
        m = re.match(r"https://github\.com/([^/]+/[^/]+?)(?:\.git)?/?$", repo)
        if not m:
            return []
        url = f"https://raw.githubusercontent.com/{m.group(1)}/{self.nieuwste}/README.md"
        try:
            async with sessie.get(url, timeout=aiohttp.ClientTimeout(total=15)) as r:
                if r.status != 200:
                    return []
                tekst = await r.text()
        except Exception:                                 # noqa: BLE001
            return []
        uit = []
        for regel in tekst.splitlines():
            m = re.match(r"^- v(\d+\.\d+\.\d+): (.*)", regel)
            if m and _versie(self.huidig) < _versie(m.group(1)) <= _versie(self.nieuwste):
                uit.append({"versie": m.group(1), "tekst": m.group(2)[:600]})
        return uit[:10]

    def status(self):
        try:
            st = json.loads(STATUS.read_text())
        except (OSError, ValueError):
            st = None
        if AANVRAAG.exists():
            st = {"stap": "Wachten", "klaar": False, "ok": False, "melding": "Wachten op de updater…", "tijd": time.time()}
        try:
            regels = LOGBESTAND.read_text(errors="replace").splitlines()[-12:]
        except OSError:
            regels = []
        return {"huidig": self.huidig, "nieuwste": self.nieuwste, "nieuwer": self.nieuwer(),
                "notities": self.notities, "fout": self.fout, "gecontroleerd": round(self.tijd) or None,
                "updater": updater_aanwezig(), "voortgang": st, "log": regels}

    def aanvragen(self, versie):
        if not updater_aanwezig():
            raise RuntimeError("Op deze installatie is geen updater; werk bij met app/deploy.sh.")
        if not TAG.match(versie or "") or versie != self.nieuwste or not self.nieuwer():
            raise ValueError("Deze versie kan niet (meer) worden geïnstalleerd; controleer opnieuw.")
        if AANVRAAG.exists():
            raise RuntimeError("Er loopt al een update.")
        tmp = AANVRAAG.with_suffix(".tmp")
        tmp.write_text(json.dumps({"versie": versie, "van": self.huidig, "tijd": int(time.time())}))
        tmp.replace(AANVRAAG)                             # systemd ziet het bestand en start de updater


async def periodiek(updates, verzamelaar):
    """Eens per 6 uur kijken of er een nieuwe versie is (eerste keer na 1 minuut)."""
    await asyncio.sleep(60)
    while True:
        if verzamelaar.sessie:
            await updates.controleren(verzamelaar.sessie, opnieuw=True)
        await asyncio.sleep(6 * 3600)
