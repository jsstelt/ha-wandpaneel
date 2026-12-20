"""Gezichtsherkenning bij de voordeur: alles lokaal op de server (OpenCV met YuNet en SFace).

Alleen op x86 (NUC): op een Raspberry Pi zit OpenCV niet in het image en staat deze functie uit.
- Wanneer kijken: iemand over de lijn, beweging of aanbellen bij de voordeur → een paar seconden van de hoofdstream bekijken.
- Personen: per persoon een paar gezichten (kenmerken van 128 getallen + een kleine uitsnede); bewaard in /data/gezichten.
- Laatst geziene gezichten (ook onbekende) 7 dagen bewaard in /data/gezichten/recent (hooguit 150), om ze bij Instellingen
  aan een persoon te koppelen; daarna weg. Ook een logboek van elke keer kijken (laatste 100).
- Bij aanbellen ook de foto van de deurbel zelf (EZVIZ), die recht van voren kijkt.
- Herkend → teller per persoon (voor Automatisering: "Persoon herkend bij de voordeur").
Config (cfg["gezicht"]): {"aan": bool, "melding": bool, "drempel": float}.
"""
import json
import logging
import os
import re
import threading
import time
import uuid
from pathlib import Path

from . import config

log = logging.getLogger("wandpaneel.gezicht")
MODELLEN = Path(os.environ.get("WANDPANEEL_MODELLEN", "/app/modellen"))
DETECTIE = MODELLEN / "face_detection_yunet_2023mar.onnx"
HERKENNING = MODELLEN / "face_recognition_sface_2021dec.onnx"
MAP = config.DATA / "gezichten"
PERSONEN = MAP / "personen.json"
RECENT = MAP / "recent"                 # uitsneden van laatst geziene gezichten + recent.json
RECENT_DAGEN = 7
RECENT_MAX = 150
DREMPEL = 0.42                  # cosinus-gelijkenis (OpenCV adviseert 0,363; iets strenger tegen vergissingen)
MIN_GROOTTE = 32                # kleinere gezichten (in pixels) zijn te onscherp om te herkennen
AFKOEL = 120                    # dezelfde persoon hooguit eens per 2 minuten


def beschikbaar():
    try:
        import cv2  # noqa: F401
        import numpy  # noqa: F401
    except ImportError:
        return False
    return DETECTIE.is_file() and HERKENNING.is_file()


class Gezichten:
    def __init__(self, cfg):
        self.cfg_alles = cfg
        self.slot = threading.Lock()                  # de OpenCV-modellen zijn niet thread-safe
        self.det = self.rec = None
        self.recent = []                              # [{"id", "tijd", "jpg", "kenmerk", "naam", "pid", "score", "bron"}]
        self.tellers = {"*": 0, "onbekend": 0}        # persoon-id → teller (Automatisering)
        self.laatst = {}                              # persoon-id → tijd van de laatste herkenning
        self.bezig = False
        self.laatste_scan = None                      # {"tijd", "bron", "beelden", "gezichten", "herkend": [namen]}
        self.fout = ""
        self.personen = self._laden()
        self.scans = []                               # logboek: [{"tijd", "bron", "beelden", "gezichten", "herkend"}]
        self._recent_laden()

    @property
    def cfg(self):
        return self.cfg_alles.get("gezicht") or {}

    # ── opslag ──
    def _laden(self):
        try:
            return json.loads(PERSONEN.read_text())
        except Exception:                             # noqa: BLE001
            return []

    def _bewaren(self):
        MAP.mkdir(parents=True, exist_ok=True)
        PERSONEN.write_text(json.dumps(self.personen))

    def _recent_laden(self):
        try:
            d = json.loads((RECENT / "recent.json").read_text())
            self.recent = [r for r in d.get("recent", []) if (RECENT / f"{r['id']}.jpg").is_file()]
            for r in self.recent:
                r["jpg"] = None                       # pas lezen als de beheerpagina hem opvraagt
            self.scans = d.get("scans", [])
            self.laatste_scan = self.scans[0] if self.scans else None
        except Exception:                             # noqa: BLE001
            pass

    def _recent_bewaren(self):
        nu = time.time()
        houden = [r for r in self.recent if nu - r["tijd"] < RECENT_DAGEN * 86400][:RECENT_MAX]
        weg = {r["id"] for r in self.recent} - {r["id"] for r in houden}
        self.recent = houden
        RECENT.mkdir(parents=True, exist_ok=True)
        for r in houden:
            f = RECENT / f"{r['id']}.jpg"
            if r.get("jpg") and not f.is_file():
                f.write_bytes(r["jpg"])
        for i in weg:
            (RECENT / f"{i}.jpg").unlink(missing_ok=True)
        for f in RECENT.glob("*.jpg"):                # losse bestanden die nergens meer bij horen
            if f.stem not in {r["id"] for r in houden}:
                f.unlink(missing_ok=True)
        meta = [{k: (v.tolist() if hasattr(v, "tolist") else v) for k, v in r.items() if k != "jpg"} for r in houden]
        (RECENT / "recent.json").write_text(json.dumps({"recent": meta, "scans": self.scans[:100]}))

    def _recent_jpg(self, r):
        if r.get("jpg") is None:
            f = RECENT / f"{r['id']}.jpg"
            r["jpg"] = f.read_bytes() if f.is_file() else b""
        return r["jpg"]

    def persoon(self, pid):
        return next((p for p in self.personen if p["id"] == pid), None)

    def nieuw(self, naam):
        p = {"id": uuid.uuid4().hex[:10], "naam": str(naam).strip()[:40] or "Persoon", "fotos": []}
        self.personen.append(p)
        self._bewaren()
        return p

    def hernoem(self, pid, naam):
        p = self.persoon(pid)
        if p:
            p["naam"] = str(naam).strip()[:40] or p["naam"]
            self._bewaren()

    def weg(self, pid):
        p = self.persoon(pid)
        if not p:
            return
        for f in p["fotos"]:
            (MAP / f"{pid}-{f['id']}.jpg").unlink(missing_ok=True)
        self.personen.remove(p)
        self.tellers.pop(pid, None)
        self._bewaren()

    def foto_weg(self, pid, fid):
        p = self.persoon(pid)
        if p:
            p["fotos"] = [f for f in p["fotos"] if f["id"] != fid]
            (MAP / f"{pid}-{fid}.jpg").unlink(missing_ok=True)
            self._bewaren()

    def _toevoegen(self, p, kenmerk, jpg):
        fid = uuid.uuid4().hex[:8]
        MAP.mkdir(parents=True, exist_ok=True)
        (MAP / f"{p['id']}-{fid}.jpg").write_bytes(jpg)
        p["fotos"] = (p["fotos"] + [{"id": fid, "kenmerk": [round(float(x), 5) for x in kenmerk], "tijd": int(time.time())}])[-20:]
        self._bewaren()

    def van_recent(self, pid, rid):
        p, r = self.persoon(pid), next((x for x in self.recent if x["id"] == rid), None)
        if not p or not r:
            raise KeyError("niet gevonden")
        import numpy as np
        self._toevoegen(p, np.asarray(r["kenmerk"], dtype=np.float32), self._recent_jpg(r))
        self.recent.remove(r)
        self._recent_bewaren()

    def recent_weg(self, rid):
        """Laatst gezien gezicht nu al wissen (rid), of allemaal ("alle"); anders gaan ze na 7 dagen vanzelf weg."""
        self.recent = [] if rid == "alle" else [r for r in self.recent if r["id"] != rid]
        self._recent_bewaren()

    def van_foto(self, pid, data):
        """Een geüploade foto: het grootste gezicht erop gebruiken."""
        p = self.persoon(pid)
        if not p:
            raise KeyError("persoon niet gevonden")
        import cv2
        import numpy as np
        beeld = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        if beeld is None:
            raise ValueError("geen foto (jpg of png)")
        if max(beeld.shape[:2]) > 1600:                 # grote telefoonfoto's eerst kleiner
            f = 1600 / max(beeld.shape[:2])
            beeld = cv2.resize(beeld, None, fx=f, fy=f)
        g = self._analyse(beeld, min_grootte=30)
        if not g:
            raise ValueError("geen gezicht gevonden op de foto")
        beste = max(g, key=lambda x: x["vak"][2] * x["vak"][3])
        self._toevoegen(p, beste["kenmerk"], beste["jpg"])

    def uitsnede(self, naam):
        """JPEG voor de beheerpagina: 'p-<pid>-<fid>' (persoon) of 'r-<id>' (recent, uit het geheugen)."""
        if naam.startswith("r-"):
            r = next((x for x in self.recent if x["id"] == naam[2:]), None)
            return self._recent_jpg(r) if r else None
        m = re.fullmatch(r"p-([0-9a-f]{10})-([0-9a-f]{8})", naam)
        f = MAP / f"{m.group(1)}-{m.group(2)}.jpg" if m else None
        return f.read_bytes() if f and f.is_file() else None

    # ── herkennen ──
    def _modellen(self):
        import cv2
        if self.det is None:
            self.det = cv2.FaceDetectorYN.create(str(DETECTIE), "", (320, 320), 0.7, 0.3, 50)
            self.rec = cv2.FaceRecognizerSF.create(str(HERKENNING), "")

    def _analyse(self, beeld, min_grootte=MIN_GROOTTE):
        """Gezichten in één beeld (BGR): [{"vak", "score", "kenmerk", "jpg"}]."""
        import cv2
        with self.slot:
            self._modellen()
            h, w = beeld.shape[:2]
            self.det.setInputSize((w, h))
            _, vakken = self.det.detect(beeld)
            uit = []
            for v in vakken if vakken is not None else []:
                x, y, bw, bh = (int(round(a)) for a in v[:4])
                if min(bw, bh) < min_grootte:
                    continue
                uitgelijnd = self.rec.alignCrop(beeld, v)
                kenmerk = self.rec.feature(uitgelijnd)[0].copy()
                m = int(max(bw, bh) * .35)               # uitsnede met wat ruimte rond het gezicht, 160 px
                sn = beeld[max(0, y - m):min(h, y + bh + m), max(0, x - m):min(w, x + bw + m)]
                if sn.size:
                    f = 160 / max(sn.shape[:2])
                    sn = cv2.resize(sn, None, fx=f, fy=f)
                ok, jpg = cv2.imencode(".jpg", sn, [cv2.IMWRITE_JPEG_QUALITY, 85])
                uit.append({"vak": [x, y, bw, bh], "score": float(v[14]), "kenmerk": kenmerk, "jpg": jpg.tobytes() if ok else b""})
            return uit

    def _vergelijk(self, kenmerk):
        """Beste persoon voor een kenmerk: (persoon of None, gelijkenis)."""
        import numpy as np
        a = kenmerk / (np.linalg.norm(kenmerk) or 1)
        beste, score = None, -1.0
        for p in self.personen:
            for f in p["fotos"]:
                b = np.asarray(f["kenmerk"], dtype=np.float32)
                s = float(np.dot(a, b / (np.linalg.norm(b) or 1)))
                if s > score:
                    beste, score = p, s
        drempel = float(self.cfg.get("drempel") or DREMPEL)
        return (beste if score >= drempel else None), score

    def _beelden(self, url, seconden=5, per_sec=2):
        """Beelden van de hoofdstream (RTSP) via OpenCV/FFmpeg: ongeveer per_sec per seconde, `seconden` lang."""
        import cv2
        os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp|stimeout;8000000")
        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        uit = []
        try:
            if not cap.isOpened():
                raise RuntimeError("camerastream niet te openen")
            eind, volgende = time.time() + seconden, 0
            while time.time() < eind:
                if not cap.grab():
                    break
                if time.time() >= volgende:
                    ok, b = cap.retrieve()
                    if ok:
                        uit.append(b)
                    volgende = time.time() + 1 / per_sec
        finally:
            cap.release()
        return uit

    def scan(self, url=None, jpg=None, bron="beweging"):
        """Blokkerend (draait in een thread): beelden bekijken, gezichten herkennen. Geeft de herkende personen terug."""
        import cv2
        import numpy as np
        beelden = []
        if url:
            try:
                beelden = self._beelden(url)
            except Exception as e:                     # noqa: BLE001
                self.fout = str(e)[:160]
        if not beelden and jpg:
            b = cv2.imdecode(np.frombuffer(jpg, np.uint8), cv2.IMREAD_COLOR)
            beelden = [b] if b is not None else []
        nu = time.time()
        gevonden = []                                  # per persoon/onbekend gezicht het beste beeld
        for b in beelden:
            for g in self._analyse(b):
                p, s = self._vergelijk(g["kenmerk"])
                g["pid"], g["naam"], g["gelijk"] = (p["id"] if p else None), (p["naam"] if p else None), s
                # hetzelfde gezicht in een volgend beeld: alleen het grootste/scherpste houden
                dubbel = next((x for x in gevonden if (p and x["pid"] == p["id"]) or (
                    not p and not x["pid"] and float(np.dot(g["kenmerk"] / np.linalg.norm(g["kenmerk"]),
                                                            np.asarray(x["kenmerk"]) / np.linalg.norm(x["kenmerk"]))) > .5)), None)
                if dubbel:
                    if g["vak"][2] * g["score"] > dubbel["vak"][2] * dubbel["score"]:
                        gevonden[gevonden.index(dubbel)] = g
                else:
                    gevonden.append(g)
        herkend = []
        for g in gevonden:
            self.recent.insert(0, {"id": uuid.uuid4().hex[:10], "tijd": int(nu), "jpg": g["jpg"], "kenmerk": [round(float(v), 5) for v in g["kenmerk"]],
                                   "pid": g["pid"], "naam": g["naam"], "score": round(g["gelijk"], 2), "bron": bron})
            sleutel = g["pid"] or "onbekend"
            if nu - self.laatst.get(sleutel, 0) < AFKOEL:
                continue
            self.laatst[sleutel] = nu
            self.tellers[sleutel] = self.tellers.get(sleutel, 0) + 1
            if g["pid"]:
                self.tellers["*"] += 1
                herkend.append(g["naam"])
        self.laatste_scan = {"tijd": int(nu), "bron": bron, "beelden": len(beelden), "gezichten": len(gevonden), "herkend": herkend}
        self.scans = ([self.laatste_scan] + self.scans)[:100]
        try:
            self._recent_bewaren()
        except Exception as e:                         # noqa: BLE001
            log.warning("gezichten bewaren: %s", e)
        if beelden:
            self.fout = ""
        return herkend

    # ── voor de beheerpagina en de staat ──
    def status(self):
        return {"beschikbaar": beschikbaar(), "aan": bool(self.cfg.get("aan")), "melding": self.cfg.get("melding", True) is not False,
                "bezig": self.bezig, "fout": self.fout, "laatste_scan": self.laatste_scan, "scans": self.scans[:30],
                "personen": [{"id": p["id"], "naam": p["naam"], "fotos": [f["id"] for f in p["fotos"]]} for p in self.personen],
                "recent": [{"id": r["id"], "tijd": r["tijd"], "naam": r["naam"], "pid": r["pid"], "score": r["score"], "bron": r["bron"]}
                           for r in self.recent]}

    def staat(self):
        return {"tellers": dict(self.tellers), "laatst": {k: int(v) for k, v in self.laatst.items()}} if self.cfg.get("aan") else {}
