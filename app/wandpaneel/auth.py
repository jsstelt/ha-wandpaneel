"""Beheercode (pincode van 4 cijfers, scrypt-hash) en ondertekende sessiecookie voor /admin.

Vroeger was het een wachtwoord van minstens 8 tekens; zo'n oud wachtwoord blijft werken tot er een pincode
is ingesteld (soort "pin" in cfg["admin"]). Tegen raden: na 5 foute pogingen een kwartier niets per IP-adres."""
import hashlib
import hmac
import re
import secrets
import time

COOKIE = "wandpaneel_admin"
GELDIG = 12 * 3600          # 12 uur
_pogingen = {}              # ip -> [aantal, geblokkeerd_tot]


def _hash(wachtwoord, salt):
    return hashlib.scrypt(wachtwoord.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex()


def geldige_pin(s):
    return bool(re.fullmatch(r"\d{4}", s or ""))


def wachtwoord_zetten(cfg, wachtwoord):
    """Nieuwe pincode (4 cijfers) bewaren."""
    salt = secrets.token_hex(16)
    cfg["admin"]["salt"] = salt
    cfg["admin"]["hash"] = _hash(wachtwoord, salt)
    cfg["admin"]["soort"] = "pin"


def heeft_pin(cfg):
    return bool(cfg["admin"]["hash"]) and cfg["admin"].get("soort") == "pin"


def heeft_wachtwoord(cfg):
    return bool(cfg["admin"]["hash"])


def wachtwoord_aan(cfg):
    """Vraagt /admin om een wachtwoord? Standaard niet: iedereen op het eigen netwerk mag instellen."""
    return bool(cfg["admin"].get("wachtwoord_aan"))


def controleren(cfg, wachtwoord, ip):
    n, tot = _pogingen.get(ip, (0, 0))
    if tot > time.time():
        return False, "Te veel pogingen, probeer het over een kwartier opnieuw."
    ok = heeft_wachtwoord(cfg) and hmac.compare_digest(
        _hash(wachtwoord, cfg["admin"]["salt"]), cfg["admin"]["hash"])
    if ok:
        _pogingen.pop(ip, None)
        return True, ""
    n += 1
    _pogingen[ip] = (0, time.time() + 900) if n >= 5 else (n, 0)
    return False, "Onjuiste pincode." if heeft_pin(cfg) else "Onjuist wachtwoord."


def cookie_maken(cfg):
    t = str(int(time.time()))
    sig = hmac.new(cfg["admin"]["geheim"].encode(), t.encode(), "sha256").hexdigest()
    return f"{t}.{sig}"


def cookie_geldig(cfg, waarde):
    try:
        t, sig = (waarde or "").split(".", 1)
        goed = hmac.new(cfg["admin"]["geheim"].encode(), t.encode(), "sha256").hexdigest()
        return hmac.compare_digest(sig, goed) and time.time() - int(t) < GELDIG
    except ValueError:
        return False
