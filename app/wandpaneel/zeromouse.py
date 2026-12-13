"""ZeroMOUSE (prooidetectie op het kattenluik) via de cloud van de ZeroMOUSE-app.

ZeroMOUSE heeft geen officiële koppeling. Dit is dezelfde cloud die de app gebruikt (AWS, eu-central-1), zoals
uitgezocht door de Home Assistant-integratie JoergWall/zeromouse-homeassistant (MIT). Inloggen met e-mail en
wachtwoord (Cognito SRP); passages via AppSync GraphQL; foto's uit S3 (tijdelijke sleutels via Cognito Identity).
Het paneel leest alleen: de laatste passages en de foto van een passage. Bedienen van het luik zit er niet in.
Config (bronnen.zeromouse): {"aan", "email", "password", "interval"}.
"""
import base64
import json
import logging
import time
from urllib.parse import quote

import aiohttp

from .bronnen import Bron

log = logging.getLogger("wandpaneel.zeromouse")
REGIO = "eu-central-1"
USER_POOL_ID = "eu-central-1_LS6CKN0t1"
CLIENT_ID = "7pdec0rbivg5hg8u3pke4veg0f"
IDENTITY_POOL_ID = "eu-central-1:2b2f7d40-d6f9-474e-a06b-6441c4059601"
GRAPHQL = "https://f36gc6o7jnewxe37dhn3fochza.appsync-api.eu-central-1.amazonaws.com/graphql"
BUCKET = "mbr-ptf-images-eu-central-1-dev"
TIMEOUT = aiohttp.ClientTimeout(total=20)

# soort passage (classification_byNet) → paneel
SOORT = {"clean": "schoon", "early": "schoon", "prey": "prooi", "undecidable": "onduidelijk", "late": "onduidelijk",
         "unknown": "onduidelijk", "out": "naar buiten", "hand": "hand", "test": "hand", "free": "vrij"}

Q_LUIKEN = """query listFlapByOwnerID($ownerID: String!, $limit: Int, $nextToken: String) {
  listFlapByOwnerID(ownerID: $ownerID, limit: $limit, nextToken: $nextToken) {
    items { deviceID name model catClusters { id name } }
    nextToken
  }
}"""
Q_PASSAGES = """query listEventbyDeviceChrono($deviceID: String!, $sortDirection: ModelSortDirection, $limit: Int, $nextToken: String) {
  listEventbyDeviceChrono(deviceID: $deviceID, sortDirection: $sortDirection, limit: $limit, nextToken: $nextToken) {
    items {
      eventID eventTime type deviceID isDeleted isHidden titleImageIndex classification_byNet catClusterId catClusterId_byUser createdAt
      images { imageIndex }
    }
    nextToken
  }
}"""


def _claims(token):
    deel = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(deel + "=" * (-len(deel) % 4)))


def _tijd(v):
    if v is None or v == "":
        return None
    try:
        n = float(v)
        return int(n / 1000 if n > 1e12 else n)
    except (TypeError, ValueError):
        pass
    try:
        from datetime import datetime
        return int(datetime.fromisoformat(str(v).replace("Z", "+00:00")).timestamp())
    except ValueError:
        return None


class _GeenBoto:
    """pycognito wil een boto3-client; wij doen de netwerkaanroepen zelf, alleen de SRP-rekenkunde komt van pycognito."""


class ZeroMouse(Bron):
    naam = "zeromouse"

    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.interval = max(15, int(cfg.get("interval") or 20))
        self.id_token = self.access_token = self.refresh_token = None
        self.token_tot = 0
        self.identity_id = None
        self.aws = None                                    # (sleutel, geheim, sessie, tot)
        self.luiken = {}                                   # deviceID → {"naam", "katten": {clusterId: naam}}
        self.luiken_tijd = 0
        self.passages = {}                                 # eventID → passage (voor de foto)
        self.fotos = {}                                    # eventID → jpg-bytes (laatste paar)

    # ── inloggen (Cognito) ──
    async def _idp(self, sessie, actie, data):
        async with sessie.post(f"https://cognito-idp.{REGIO}.amazonaws.com/", data=json.dumps(data), timeout=TIMEOUT,
                               headers={"Content-Type": "application/x-amz-json-1.1",
                                        "X-Amz-Target": f"AWSCognitoIdentityProviderService.{actie}"}) as r:
            d = await r.json(content_type=None)
            if r.status >= 400:
                raise RuntimeError(f"ZeroMOUSE-login: {(d or {}).get('message') or (d or {}).get('__type') or r.status}")
            return d

    def _bewaar(self, res):
        self.id_token, self.access_token = res["IdToken"], res["AccessToken"]
        self.refresh_token = res.get("RefreshToken") or self.refresh_token
        self.token_tot = float(_claims(self.access_token)["exp"])

    async def _inloggen(self, sessie):
        if not self.cfg.get("email") or not self.cfg.get("password"):
            raise RuntimeError("vul je ZeroMOUSE-account in (Plugin-instellingen → ZeroMOUSE)")
        from pycognito.aws_srp import AWSSRP
        srp = AWSSRP(username=self.cfg["email"], password=self.cfg["password"], pool_id=USER_POOL_ID,
                     client_id=CLIENT_ID, client=_GeenBoto())
        params = srp.get_auth_params()
        d = await self._idp(sessie, "InitiateAuth", {"AuthFlow": "USER_SRP_AUTH", "ClientId": CLIENT_ID, "AuthParameters": params})
        if d.get("ChallengeName") != "PASSWORD_VERIFIER":
            raise RuntimeError(f"ZeroMOUSE vraagt een onbekende stap: {d.get('ChallengeName')}")
        antwoord = srp.process_challenge(d["ChallengeParameters"], params)
        t = await self._idp(sessie, "RespondToAuthChallenge", {"ClientId": CLIENT_ID, "ChallengeName": "PASSWORD_VERIFIER",
                                                               "ChallengeResponses": antwoord})
        if "AuthenticationResult" not in t:
            raise RuntimeError(f"ZeroMOUSE vraagt een extra stap ({t.get('ChallengeName')}); tweestapsverificatie wordt niet ondersteund")
        self._bewaar(t["AuthenticationResult"])

    async def _token(self, sessie):
        if self.access_token and time.time() < self.token_tot - 300:
            return
        if self.refresh_token:
            try:
                d = await self._idp(sessie, "InitiateAuth", {"AuthFlow": "REFRESH_TOKEN_AUTH", "ClientId": CLIENT_ID,
                                                             "AuthParameters": {"REFRESH_TOKEN": self.refresh_token}})
                self._bewaar(d["AuthenticationResult"])
                return
            except Exception:                              # noqa: BLE001 – dan opnieuw met wachtwoord
                self.refresh_token = None
        await self._inloggen(sessie)

    async def _gql(self, sessie, query, variabelen):
        await self._token(sessie)
        async with sessie.post(GRAPHQL, json={"query": query, "variables": variabelen}, timeout=TIMEOUT,
                               headers={"Authorization": self.access_token}) as r:
            d = await r.json(content_type=None)
            if r.status == 401:
                self.access_token = None
            if r.status >= 400 or (d or {}).get("errors"):
                raise RuntimeError(f"ZeroMOUSE: {((d or {}).get('errors') or [{}])[0].get('message') or r.status}"[:200])
            return d.get("data") or {}

    # ── luiken en passages ──
    async def ophalen(self, sessie):
        if not self.luiken or time.time() - self.luiken_tijd > 3600:
            eigenaar = str(_claims(self.id_token)["sub"]) if self.id_token else None
            if not eigenaar:
                await self._token(sessie)
                eigenaar = str(_claims(self.id_token)["sub"])
            d = await self._gql(sessie, Q_LUIKEN, {"ownerID": eigenaar, "limit": 100})
            self.luiken = {x["deviceID"]: {"naam": x.get("name") or "ZeroMOUSE",
                                           "katten": {c.get("id"): c.get("name") for c in x.get("catClusters") or []}}
                           for x in (d.get("listFlapByOwnerID") or {}).get("items") or [] if x.get("deviceID")}
            self.luiken_tijd = time.time()
            if not self.luiken:
                raise RuntimeError("geen ZeroMOUSE gevonden op dit account")
        passages = []
        for dev, luik in self.luiken.items():
            d = await self._gql(sessie, Q_PASSAGES, {"deviceID": dev, "sortDirection": "DESC", "limit": 10})
            for e in (d.get("listEventbyDeviceChrono") or {}).get("items") or []:
                if not e or e.get("isDeleted") or e.get("isHidden"):
                    continue
                cl = e.get("classification_byNet") or "unknown"
                kat = luik["katten"].get(e.get("catClusterId_byUser") or e.get("catClusterId"))
                idx = e.get("titleImageIndex")
                if idx is None:
                    beelden = [i["imageIndex"] for i in e.get("images") or [] if i and i.get("imageIndex") is not None]
                    idx = min(beelden) if beelden else None
                p = {"id": e["eventID"], "tijd": _tijd(e.get("eventTime")) or _tijd(e.get("createdAt")), "soort": SOORT.get(cl, cl),
                     "kat": kat, "luik": luik["naam"], "foto": idx is not None, "_dev": dev, "_idx": idx}
                passages.append(p)
                self.passages[p["id"]] = p
        passages.sort(key=lambda x: x["tijd"] or 0, reverse=True)
        bewaar = {p["id"] for p in passages[:30]}
        self.passages = {k: v for k, v in self.passages.items() if k in bewaar}
        self.fotos = {k: v for k, v in self.fotos.items() if k in bewaar}
        return {"passages": [{k: v for k, v in p.items() if not k.startswith("_")} for p in passages[:10]],
                "luiken": [x["naam"] for x in self.luiken.values()]}

    # ── foto van een passage (S3, ondertekend met tijdelijke sleutels) ──
    async def _sleutels(self, sessie):
        if self.aws and time.time() < self.aws[3] - 120:
            return self.aws
        await self._token(sessie)
        logins = {f"cognito-idp.{REGIO}.amazonaws.com/{USER_POOL_ID}": self.id_token}

        async def ident(actie, data):
            async with sessie.post(f"https://cognito-identity.{REGIO}.amazonaws.com/", data=json.dumps(data), timeout=TIMEOUT,
                                   headers={"Content-Type": "application/x-amz-json-1.1",
                                            "X-Amz-Target": f"AWSCognitoIdentityService.{actie}"}) as r:
                d = await r.json(content_type=None)
                if r.status >= 400:
                    raise RuntimeError(f"ZeroMOUSE-foto: {(d or {}).get('message') or r.status}")
                return d
        if not self.identity_id:
            self.identity_id = (await ident("GetId", {"IdentityPoolId": IDENTITY_POOL_ID, "Logins": logins}))["IdentityId"]
        c = (await ident("GetCredentialsForIdentity", {"IdentityId": self.identity_id, "Logins": logins}))["Credentials"]
        self.aws = (c["AccessKeyId"], c["SecretKey"], c["SessionToken"], float(c["Expiration"]))
        return self.aws

    async def foto(self, sessie, event_id):
        if event_id in self.fotos:
            return self.fotos[event_id]
        p = self.passages.get(event_id)
        if not p or p.get("_idx") is None:
            return None
        from botocore.auth import S3SigV4Auth
        from botocore.awsrequest import AWSRequest
        from botocore.credentials import Credentials
        from yarl import URL
        sleutel, geheim, sessietoken, _ = await self._sleutels(sessie)
        key = f"private/{self.identity_id}/devices/{p['_dev']}/events/{event_id}/images/{p['_idx']}.jpg"
        url = f"https://{BUCKET}.s3.{REGIO}.amazonaws.com/{quote(key, safe='/')}"
        verzoek = AWSRequest(method="GET", url=url)
        S3SigV4Auth(Credentials(sleutel, geheim, sessietoken), "s3", REGIO).add_auth(verzoek)
        async with sessie.get(URL(url, encoded=True), headers=dict(verzoek.headers), timeout=TIMEOUT) as r:
            if r.status in (403, 404):
                return None
            r.raise_for_status()
            data = await r.read()
        self.fotos[event_id] = data
        return data
