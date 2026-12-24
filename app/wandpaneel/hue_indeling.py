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


def _op_volgorde(items, ids):
    plek = {str(i): n for n, i in enumerate(ids or [])}
    return sorted(items, key=lambda x: plek.get(str(x["id"]), len(plek)))      # wat niet genoemd is blijft achteraan


def keuzes(kamers, ind):
    """Keuzelijst voor scènes en regels, zoals de pagina Verlichting: per kamer de hele kamer, dan de lampen, met
    samengevoegde lampen als één keuze. De losse leden staan er met "lid" achteraan (alleen om een oude keuze te tonen)."""
    alle = {str(l["id"]): l for k in kamers for l in k.get("lampen") or []}
    groep_van = {i: s for s in ind.get("samen") or [] for i in s["lampen"]}
    uit, geplaatst = [], set()

    def kan(ls):
        return {"kleur": any(l.get("xy") for l in ls), "wit": any(l.get("ct") for l in ls), "dim": any(l.get("dimbaar") for l in ls),
                **({"stekker": True} if all(l.get("bri") is None for l in ls) else {})}      # niet dimbaar: Hue-stopcontact
    for k in _op_volgorde([k for k in kamers if k.get("lampen")], ind.get("kamers")):
        naam, rij, leden_ = k["naam"], [], []
        if str(k["id"]) != "0":                            # "Overige lampen" is geen echte kamer op de bridge
            uit.append({"id": f"groep:{k['id']}", "kamer": naam, "naam": naam + " (hele kamer)", **kan(k["lampen"]), "stekker": False})
        for l in k["lampen"]:
            s = groep_van.get(str(l["id"]))
            if not s:
                rij.append({"id": str(l["id"]), "naam": l.get("naam"), **kan([l])})
                continue
            leden_.append({"id": f"lamp:{l['id']}", "kamer": naam, "naam": f"{naam} · {l.get('naam')}", **kan([l]), "lid": True})
            if s["id"] not in geplaatst:                   # in de kamer van de eerste lamp
                geplaatst.add(s["id"])
                rij.append({"id": "s:" + s["id"], "naam": s["naam"], **kan([alle[i] for i in s["lampen"] if i in alle])})
        uit += [{**x, "id": "lamp:" + x["id"], "kamer": naam, "naam": f"{naam} · {x['naam']}"}
                for x in _op_volgorde(rij, (ind.get("lampen") or {}).get(str(k["id"])))] + leden_
    return uit
