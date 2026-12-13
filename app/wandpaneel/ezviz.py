"""EZVIZ (deurbel en camera's) via de EZVIZ-cloud met pyezvizapi.

Accudeurbellen zoals de EP8 hebben geen RTSP/ONVIF; live beeld kan dus niet. Wel: wie er aanbelt (met de foto die de
deurbel maakt), de laatste beweging, de accu en of het apparaat online is.
- Push: na het inloggen registreert het paneel zich voor meldingen (zoals de EZVIZ-app). Een melding maakt de bron
  meteen wakker, zodat aanbellen binnen een paar seconden op het dashboard staat. Zonder push vraagt het paneel elke
  20 seconden de laatste gebeurtenis op.
- Foto's kunnen versleuteld zijn ("beeldversleuteling" in de app); dan is de verificatiecode van de deurbel nodig
  (sticker op het apparaat, ook in de app bij de apparaatinfo).
Config (bronnen.ezviz): {"aan", "email", "password", "token", "url", "verificatiecode", "interval"}.
"""
import asyncio
import logging
import threading
import time

from .bronnen import Bron

log = logging.getLogger("wandpaneel.ezviz")
URL = "apiieu.ezvizlife.com"
# woorden in de naam van een gebeurtenis die op aanbellen wijzen (EZVIZ geeft namen per taal en model)
BELWOORDEN = ("call", "ring", "bell", "doorbell", "press", "visitor", "bezoek", "aanbel", "anruf", "klingel")


def _is_bel(naam, code):
    n = str(naam or "").lower()
    return any(w in n for w in BELWOORDEN) or str(code) in ("2701", "10013", "11001", "11002")


class Ezviz(Bron):
    naam = "ezviz"

    def __init__(self, cfg, bewaar=None):
        super().__init__()
        self.cfg = cfg
        self.bewaar = bewaar
        self.interval = max(10, int(cfg.get("interval") or 20))
        self.client = None
        self.push = None
        self.push_fout = ""
        self.lus = None
        self.wekker = asyncio.Event()                     # push-melding → meteen opnieuw ophalen
        self.vorige = {}                                   # serienummer → tijd van de laatste gebeurtenis
        self.fotos = {}                                    # serienummer → jpg-bytes van de laatste gebeurtenis
        self.pics = {}                                     # serienummer → URL van de laatst opgehaalde foto
        self.fotoversie = {}                               # serienummer → teller, telt op bij elke nieuwe foto
        self.bel = None                                    # laatste keer aanbellen
        self.teller = 0
        self.soorten = []                                  # laatst geziene soorten gebeurtenissen (om af te stemmen)
        self.slot = threading.Lock()

    # ── token: de bibliotheek ververst hem zelf; altijd meteen bewaren ──
    def _token_bijgewerkt(self, token):
        self.cfg["token"] = token
        if self.bewaar:
            try:
                self.bewaar()
            except Exception:                              # noqa: BLE001
                pass

    def _push_melding(self, bericht):
        try:
            ext = bericht.get("ext") if isinstance(bericht, dict) else None
            log.info("ezviz push: %s", {k: (ext or {}).get(k) for k in ("alert_type_code", "alarm_type", "channel_type")}
                     if isinstance(ext, dict) else type(bericht).__name__)
        except Exception:                                  # noqa: BLE001
            pass
        if self.lus:
            self.lus.call_soon_threadsafe(self.wekker.set)

    def _verbinden(self):
        if self.client:
            return
        token = self.cfg.get("token")
        if not token:
            raise RuntimeError("nog niet ingelogd: log in bij Instellingen → EZVIZ")
        from pyezvizapi import EzvizClient
        self.client = EzvizClient(self.cfg.get("email") or None, self.cfg.get("password") or None,
                                  self.cfg.get("url") or URL, token=token, on_token_updated=self._token_bijgewerkt,
                                  # de login (channel-99) maakt een eigen installatie-ID; daarmee moet de client verder
                                  feature_code=token.get("feature_code") if isinstance(token, dict) else None)
        try:
            self.push = self.client.get_mqtt_client(on_message_callback=self._push_melding)
            self.push.connect()
            self.push_fout = ""
        except Exception as e:                             # noqa: BLE001 – dan alleen periodiek ophalen
            self.push, self.push_fout = None, str(e)[:160]
            log.warning("ezviz push niet gestart: %s", e)

    def _foto(self, url):
        import requests
        r = requests.get(url, timeout=15)
        r.raise_for_status()
        data = r.content
        if data.startswith(b"hikencodepicture"):
            code = str(self.cfg.get("verificatiecode") or "").strip()
            if not code:
                return None, "foto is versleuteld: vul de verificatiecode van de deurbel in"
            from pyezvizapi._shared.image_crypto import decrypt_image
            data = decrypt_image(data, code)
        return data, ""

    def _lees(self):
        with self.slot:
            self._verbinden()
            apparaten = []
            for serie, st in (self.client.load_cameras() or {}).items():
                cat = str(st.get("device_category") or "") + " " + str(st.get("device_sub_category") or "")
                tijd, soort = st.get("last_alarm_time"), st.get("last_alarm_type_name")
                code, pic = st.get("last_alarm_type_code"), st.get("last_alarm_pic")
                item = {"id": serie, "naam": st.get("name") or serie, "online": st.get("status") in (1, "1", True),
                        "deurbel": "bell" in cat.lower() or "door" in cat.lower(), "accu": st.get("battery_level"),
                        "laatste": tijd, "soort": soort if soort and soort != "NoAlarm" else None,
                        "bel": _is_bel(soort, code), "foto": serie in self.fotos, "fotofout": ""}
                if soort and soort != "NoAlarm" and (soort, code) not in self.soorten:
                    self.soorten = (self.soorten + [(soort, code)])[-12:]
                nieuw = tijd and self.vorige.get(serie) != tijd
                eerste = serie not in self.vorige
                self.vorige[serie] = tijd
                # de foto komt vaak pas seconden na de melding: ook ophalen als alleen de foto-URL veranderd is
                nieuwe_pic = pic and self.pics.get(serie) != pic
                self.pics[serie] = pic
                versie_voor = self.fotoversie.get(serie, 0)
                if nieuwe_pic:
                    try:
                        data, fout = self._foto(pic)
                        if data:
                            self.fotos[serie] = data
                            self.fotoversie[serie] = self.fotoversie.get(serie, 0) + 1
                        item["fotofout"] = fout
                        item["foto"] = serie in self.fotos
                    except Exception as e:                 # noqa: BLE001
                        item["fotofout"] = f"foto ophalen mislukt: {e}"[:160]
                if nieuw and not eerste and item["bel"]:
                    self.teller += 1
                    self.bel = {"id": f"{serie}-{self.teller}-{int(time.time())}", "serie": serie,
                                "naam": item["naam"], "tijd": int(time.time()), "v0": versie_voor}
                if self.bel and self.bel["serie"] == serie and "v0" in self.bel:
                    # alleen een foto die na het aanbellen binnenkwam hoort bij de bezoeker (geen oude foto van beweging)
                    v = self.fotoversie.get(serie, 0)
                    self.bel = {**self.bel, "foto": v > self.bel["v0"], "v": v}
                apparaten.append(item)
        return {"apparaten": apparaten, "bel": self.bel, "push": self.push is not None,
                "push_fout": self.push_fout, "soorten": [f"{s} ({c})" for s, c in self.soorten]}

    async def ophalen(self, sessie):
        self.lus = asyncio.get_running_loop()
        try:
            uit = await asyncio.to_thread(self._lees)
            # vlak na aanbellen elke 4 s kijken, zodat de foto van de bezoeker snel binnen is
            if self.bel and time.time() - self.bel["tijd"] < 45:
                self.lus.call_later(4, self.wekker.set)
            return uit
        except Exception:
            await self.sluiten()
            raise

    async def sluiten(self):
        p, c = self.push, self.client
        self.push = self.client = None

        def stop():
            try:
                if p:
                    p.stop()
            except Exception:                              # noqa: BLE001
                pass
            try:
                if c:
                    c.close_session()
            except Exception:                              # noqa: BLE001
                pass
        await asyncio.to_thread(stop)

    def foto(self, serie):
        return self.fotos.get(serie)


# ── inloggen vanuit de instellingen: wachtwoord, eventueel een plaatje (captcha) en een code per sms/e-mail ──
class Koppelen:
    """Eén inlogpoging over meerdere stappen. Het paneel registreert zich meteen voor pushmeldingen."""

    def __init__(self, email, password, url=URL):
        from pyezvizapi import EzvizClient
        self.client = EzvizClient(email, password, url or URL)
        self.captcha = None
        self.captcha_mfa = False

    def _stap(self, fn):
        from pyezvizapi.exceptions import EzvizAuthVerificationCode, EzvizLoginError
        try:
            fn()
        except EzvizAuthVerificationCode:
            return {"stap": "code"}
        except EzvizLoginError as e:
            if e.reason != "captcha_required":
                raise RuntimeError(f"{e} ({e.reason})") from None
            self.captcha_mfa = e.code in (1101, 1141)
            self.captcha = self.client.get_captcha(for_mfa=self.captcha_mfa)
            import base64
            return {"stap": "captcha", "afbeelding": f"data:{self.captcha.content_type or 'image/png'};base64,"
                    + base64.b64encode(self.captcha.image).decode()}
        return {"stap": "klaar", "token": self.client.export_token()}

    def start(self):
        return self._stap(lambda: self.client.enable_channel99())

    def met_captcha(self, antwoord):
        if not self.captcha:
            raise RuntimeError("geen plaatje gevraagd")
        ch, self.captcha = self.captcha, None
        if self.captcha_mfa:                               # plaatje was nodig om de code te laten versturen
            if not self.client.send_mfa_code(captcha=ch, captcha_code=antwoord):
                raise RuntimeError("EZVIZ accepteerde het plaatje niet")
            return {"stap": "code"}
        return self._stap(lambda: self.client.enable_channel99(captcha=ch, captcha_code=antwoord))

    def met_code(self, code):
        return self._stap(lambda: self.client.enable_channel99(sms_code=code))
