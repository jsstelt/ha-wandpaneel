"""Eigen indeling van de Hue-pagina: volgorde van kamers en lampen, en lampen samengevoegd tot één knop.

Bewaard in cfg["hue_indeling"] = {"kamers": [kamer-id, ...], "lampen": {kamer-id: [lamp-id of "s:<id>", ...]},
"samen": [{"id": "1", "naam": "Spots", "lampen": [lamp-id, ...]}]}. Alles wat (nog) niet genoemd is komt achteraan;
toepassen gebeurt in de browser (hueIndelen in app.js).
"""
import re


def leeg():
    return {"kamers": [], "lampen": {}, "samen": []}


def schoon(d):
    """Controleert wat de browser stuurt; alleen ids en namen."""
    ok = re.compile(r"^(s:)?[A-Za-z0-9_-]{1,40}$")
    ind = leeg()
    ind["kamers"] = [str(k) for k in (d.get("kamers") or []) if ok.match(str(k))][:100]
    for k, lijst in (d.get("lampen") or {}).items():
        if ok.match(str(k)):
            ind["lampen"][str(k)] = [str(i) for i in lijst if ok.match(str(i))][:200]
    gebruikt = set()
    for s in (d.get("samen") or [])[:50]:
        leden = [str(i) for i in (s.get("lampen") or []) if ok.match(str(i)) and not str(i).startswith("s:") and str(i) not in gebruikt]
        sid = str(s.get("id") or "")
        if len(leden) >= 2 and ok.match(sid):
            gebruikt.update(leden)
            ind["samen"].append({"id": sid, "naam": str(s.get("naam") or "Lampen")[:40], "lampen": leden})
    return ind


def leden(ind, sid):
    for s in ind.get("samen", []):
        if "s:" + s["id"] == sid:
            return s["lampen"]
    return None
