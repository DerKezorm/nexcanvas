"""Builds the "Bestand" test database with the code that is checked out right now.

The test ``tests/test_bestand.py`` loads what this script wrote and checks that every way in that worked in that
version still works in the running one. That only means something if the database comes from the OLD code. So:

    git archive 1e77f1e backend | tar -x -C <somewhere>     (0.10.0 plus the commits up to the module pass)
    cd <somewhere>/backend
    <venv>/python <this repo>/backend/tests/bestand/bauen.py --ziel <this repo>/backend/tests/bestand

⚠️ **Never rebuild it with a newer version and commit the result.** It would then describe the new schema, and the
test would prove nothing about installations that run 0.10.0 today. The script refuses to run when ``__version__`` is
not ``FASSUNG``; a fixture for a later version gets its own file name.

Every account is made the way a person makes it in 0.10.0: through the routes (setup with the code, invitations into
nexcanvas and into a space, the provider, the operator's list). One thing cannot be made by one request: two accounts
with one address. 0.10.0 writes the address of an invitation into the new account without asking whether another
account has it, so two invitations to one address (one into nexcanvas, one into a space) leave it at two accounts.

The board history is written by the version's own functions (``boards.store_update``, ``boards.fold``) the way the
live room writes it: a browser speaks Yjs over a websocket, which a test client does not.

Only invented people and ``example.*`` addresses. Every random value that the test needs to know (session cookies,
API tokens, the invitation links, recovery codes, second-factor seeds, the public page) is made predictable by
replacing ``secrets`` in the few modules that draw them; the code paths themselves are the ones of the version. Ids
and password hashes stay as the version makes them.

⚠️ **Stored as gzip'ed SQL, not as ``.db``.** A database file in the repository looks like operating data.
"""

from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import io
import json
import os
import secrets
import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlencode, urlsplit

HIER = Path(__file__).resolve().parent
FASSUNG = "0.10.0"
#: The same values as ``tests/conftest.py``: the test opens the fixture with them (sealed TOTP seeds, the client
#: secret of the provider, the mail password).
TESTSCHLUESSEL = "test-secret-key-for-the-test-run-only"
EINRICHTUNGSCODE = "bestand-einrichtung"
ISSUER = "https://sso.example.com"
CLIENT_ID = "nexcanvas-bestand"
CLIENT_GEHEIMNIS = "bestand-client"
KUERZEL = "sso"
OEFFENTLICHE_ADRESSE = "https://canvas.example.com"
TAB = {"X-Nexcanvas-Client": "tab-bestand0"}

#: The mail server the operator saved (made-up host and password, never reached).
MAILSERVER = {
    "smtp_host": "smtp.example.com",
    "smtp_port": 465,
    "smtp_security": "tls",
    "smtp_user": "canvas@example.com",
    "smtp_from": "canvas@example.com",
}
MAIL_PASSWORT = "bestand-mail-26"


def _png() -> bytes:
    """A small picture made at run time (no file in Git)."""
    from PIL import Image

    out = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 120, 40)).save(out, format="PNG")
    return out.getvalue()


def dump_datei(ordner: Path = HIER) -> Path:
    return ordner / f"bestand-{FASSUNG}.sql.gz"


def manifest_datei(ordner: Path = HIER) -> Path:
    return ordner / f"bestand-{FASSUNG}.json"


def totp_geheimnis(etikett: str) -> str:
    """The TOTP seed of an account in the fixture, derived instead of stored (no secret-looking value in Git)."""
    return base64.b32encode(hashlib.sha256(f"bestand-totp-{etikett}".encode()).digest()[:20]).decode().rstrip("=")


class FesterZufall:
    """Stands in for ``secrets`` in the modules that hand out values the test must know.

    ``token_urlsafe`` returns ``bestand-<etikett>-<n>``; the script sets ``etikett`` before each call that draws one,
    so each value is unique and readable. ``choice`` walks the alphabet (recovery codes). Everything else is the real
    module, ``compare_digest`` included.
    """

    def __init__(self) -> None:
        self.etikett = "unbenannt"
        self._schritt = 0
        self._zaehler = 0

    def token_urlsafe(self, nbytes: int | None = None) -> str:
        self._zaehler += 1
        return f"bestand-{self.etikett}-{self._zaehler}"

    def choice(self, folge):
        self._schritt += 1
        return folge[(self._schritt * 7) % len(folge)]

    def __getattr__(self, name: str):
        return getattr(secrets, name)


def _umgebung(daten: Path) -> None:
    os.environ["NEXCANVAS_DATA_DIR"] = str(daten)
    os.environ["NEXCANVAS_MEDIA_DIR"] = str(daten / "media")
    os.environ["NEXCANVAS_SECRET_KEY"] = TESTSCHLUESSEL
    os.environ["NEXCANVAS_SETUP_TOKEN"] = EINRICHTUNGSCODE
    os.environ["NEXCANVAS_DISABLE_BACKGROUND"] = "1"
    os.environ["NEXCANVAS_FRONTEND_DIST"] = str(daten / "no-frontend")
    os.environ["NEXCANVAS_LOCALES_DIR"] = str(daten / "locales")
    os.environ["NEXCANVAS_API_DOCS"] = "false"
    os.environ["NEXCANVAS_LOG_LEVEL"] = ""
    os.environ["NEXCANVAS_UPDATE_URL"] = "http://127.0.0.1:9/releases/latest"
    # Cheap hashes: the parameters travel inside each hash, the test verifies them whatever its own settings are.
    os.environ["NEXCANVAS_ARGON2_TIME"] = "1"
    os.environ["NEXCANVAS_ARGON2_MEMORY_KIB"] = "1024"
    os.environ["NEXCANVAS_ARGON2_PARALLELISM"] = "1"


def bauen(ziel: Path) -> None:
    daten = Path(tempfile.mkdtemp(prefix="nexcanvas-bestand-"))
    _umgebung(daten)
    backend = Path.cwd()
    sys.path.insert(0, str(backend))
    sys.path.insert(0, str(backend / "tests" / "nexoidc"))

    import time

    import oidc_fakes as fakes
    from fastapi.testclient import TestClient
    from pycrdt import Map

    from app import __version__, security
    from app.config import get_settings
    from app.db import SessionLocal, engine
    from app.main import app
    from app.models import Account, Board, Space
    from app.routers import shares as shares_router
    from app.services import accounts, apitokens, boards, settings_service, totp
    from app.vendor import nexoidc
    from app.vendor.nexoidc import attempt, protocol

    if __version__ != FASSUNG:
        sys.exit(f"This is nexcanvas {__version__}; the fixture describes {FASSUNG}. Check out 1e77f1e first.")

    zufall = FesterZufall()
    for modul in (security, accounts, apitokens, totp, shares_router):
        modul.secrets = zufall  # type: ignore[attr-defined]
    totp.generate_seed = lambda: totp_geheimnis(zufall.etikett)

    netz = fakes.Network()
    nexoidc.use_transport(netz.transport())
    protocol.clear_caches()
    attempt.forget_used_states()
    anbieter = netz.add(fakes.FakeProvider(ISSUER, client_id=CLIENT_ID, client_secret=CLIENT_GEHEIMNIS))

    konten: list[dict] = []
    start = TestClient(app, base_url="http://testserver", headers=TAB)
    start.__enter__()  # the start of the version: tables, columns, indexes, the setup code in the log

    def browser() -> TestClient:
        return TestClient(app, base_url=OEFFENTLICHE_ADRESSE, follow_redirects=False, headers=TAB)

    def ok(antwort, *codes: int):
        assert antwort.status_code in (codes or (200,)), (antwort.status_code, antwort.text[:300])
        return antwort

    def wer(klient: TestClient) -> dict:
        return ok(klient.get("/api/auth/me")).json()

    def zwei_faktor_an(klient: TestClient, etikett: str, passwort: str) -> list[str]:
        zufall.etikett = etikett
        geheimnis = ok(klient.post("/api/auth/totp/begin")).json()["secret"]
        assert geheimnis == totp_geheimnis(etikett)
        code = totp.code_at(geheimnis, time.time())
        antwort = ok(klient.post("/api/auth/totp/confirm", json={"code": code, "password": passwort}))
        return antwort.json()["recovery_codes"]

    def einladen(etikett: str, *, email: str = "", days: int = 7, space: int | None = None, role: str = "") -> str:
        zufall.etikett = f"einladung-{etikett}"
        body: dict = {"days": days, "email": email}
        if space is not None:
            body |= {"space": space, "role": role}
        antwort = ok(betrieb.post("/api/invites", json=body), 201)
        return antwort.json()["link"].rsplit("/", 1)[-1]

    def annehmen(schluessel: str, *, name: str, passwort: str) -> TestClient:
        klient = browser()
        zufall.etikett = f"sitzung-{name}"
        ok(klient.post(f"/api/invite/{schluessel}", json={"name": name, "password": passwort}))
        return klient

    def ueber_anbieter(klient: TestClient, person: dict, etikett: str, *, einladung: str | None = None):
        anbieter.person = dict(person)
        zufall.etikett = f"sitzung-{etikett}"
        params = {"invite": einladung} if einladung else {}
        ziel_url = klient.get(f"/api/oidc/{KUERZEL}/start", params=params).headers["location"]
        pfad = urlsplit(fakes.query_of(ziel_url)["redirect_uri"]).path
        zurueck = klient.get(f"{pfad}?{urlencode(anbieter.authorize(ziel_url))}")
        assert zurueck.status_code in (302, 303) and "error=" not in zurueck.headers["location"], zurueck.headers

    # --- The operator: setup with the code, a display name, second factor, an API token ----------------------------
    betrieb = browser()
    zufall.etikett = "sitzung-anna"
    pw_anna = "Bestand-anna-26"
    ok(betrieb.post("/api/setup", json={"name": "anna", "password": pw_anna, "language": "de",
                                         "code": EINRICHTUNGSCODE}))
    ok(betrieb.put("/api/me/profile", json={"display_name": "Anna Beispiel"}))
    codes_anna = zwei_faktor_an(betrieb, "anna", pw_anna)
    ok(betrieb.put("/api/auth/avatar", content=_png()))

    with SessionLocal() as db:
        settings_service.save(db, {"public_url": OEFFENTLICHE_ADRESSE})
    # The mail server as the settings page of the version saves it (the password sealed with the server's key), API
    # tokens and public pages opened.
    ok(betrieb.put("/api/settings", json=MAILSERVER | {"smtp_password": MAIL_PASSWORT, "api_tokens_allowed": True,
                                                       "shares_allowed": True}))
    ok(betrieb.post("/api/oidc/admin/providers", json={"label": "SSO", "slug": KUERZEL, "issuer": ISSUER,
                                                        "client_id": CLIENT_ID, "client_secret": CLIENT_GEHEIMNIS}),
       201)
    zufall.etikett = "api-anna"
    api_anna = ok(betrieb.post("/api/api-tokens", json={"name": "nexdeck", "level": "read"}), 201).json()["secret"]
    with SessionLocal() as db:
        persoenlich = db.query(Space).one()
        raum = persoenlich.id
    konten.append({
        "name": "anna", "passwort": pw_anna, "email": "", "operator": True, "zweiter_faktor": "anna",
        "wiederherstellungscodes": codes_anna, "api_token": api_anna, "bild": True,
        "anzeigename": "Anna Beispiel",
        "fall": "operator from the setup, display name, second factor, own picture, API token (nexdeck)",
    })

    # --- Invited with an address into the space, writes on a board ------------------------------------------------
    pw_ben = "Bestand-ben-26"
    ben = annehmen(einladen("ben", email="ben@example.net", space=raum, role="write"), name="ben", passwort=pw_ben)
    assert wer(ben)["email"] == "ben@example.net"
    konten.append({"name": "ben", "passwort": pw_ben, "email": "ben@example.net",
                   "sitzung": ben.cookies.get(security.SESSION_COOKIE),
                   "fall": "invited with an address into a space (write), open browser session"})

    # --- One address, two accounts: two invitations to the same address in two places -----------------------------
    pw_cara, pw_dora = "Bestand-cara-26", "Bestand-dora-26"
    cara = einladen("cara", email="familie@example.net")
    dora = einladen("dora", email="Familie@Example.net", space=raum, role="read")
    annehmen(cara, name="cara", passwort=pw_cara).close()
    annehmen(dora, name="dora", passwort=pw_dora).close()
    konten += [
        {"name": "cara", "passwort": pw_cara, "email": "familie@example.net", "doppelte_adresse": True,
         "fall": "address shared with dora (two invitations to one address)"},
        {"name": "dora", "passwort": pw_dora, "email": "Familie@Example.net", "doppelte_adresse": True,
         "fall": "address shared with cara, other case, read right in the space"},
    ]

    # --- Password and a provider; the account took the provider's address ------------------------------------------
    pw_fritz = "Bestand-fritz26"
    fritz = annehmen(einladen("fritz"), name="fritz", passwort=pw_fritz)
    fritz_person = {"sub": "bestand-fritz", "preferred_username": "fritz", "name": "Fritz Beispiel",
                    "email": "fritz@example.org"}
    verknuepfung = ok(fritz.post(f"/api/oidc/{KUERZEL}/link", json={"password": pw_fritz})).json()["url"]
    anbieter.person = dict(fritz_person)
    pfad = urlsplit(fakes.query_of(verknuepfung)["redirect_uri"]).path
    zurueck = fritz.get(f"{pfad}?{urlencode(anbieter.authorize(verknuepfung))}")
    assert zurueck.status_code in (302, 303) and "error=" not in zurueck.headers["location"], zurueck.headers
    assert wer(fritz)["provider_email"] == "fritz@example.org"
    ok(fritz.post("/api/oidc/me/address"))
    zufall.etikett = "api-fritz"
    api_fritz = ok(fritz.post("/api/api-tokens", json={"name": "Skript", "level": "read", "days": 365}),
                   201).json()["secret"]
    konten.append({"name": "fritz", "passwort": pw_fritz, "email": "fritz@example.org", "email_source": "provider",
                   "anbieter": fritz_person, "api_token": api_fritz,
                   "fall": "password and a linked provider; took the provider's address; API token for a year"})

    # --- Only a provider, through an invitation into the space -----------------------------------------------------
    emil_person = {"sub": "bestand-emil", "preferred_username": "Emil.SSO", "name": "Emil Beispiel",
                   "email": "emil@sso.example.com"}
    emil = browser()
    ueber_anbieter(emil, emil_person, "emil", einladung=einladen("emil", email="emil@example.com", space=raum,
                                                                 role="read"))
    emil_ich = wer(emil)
    assert emil_ich["sign_in"] == "oidc", emil_ich
    konten.append({"name": emil_ich["name"], "email": emil_ich["email"], "email_source": "provider",
                   "anbieter": emil_person,
                   "fall": "provider only, invited into a space, name from preferred_username"})

    # --- Blocked by the operator -----------------------------------------------------------------------------------
    pw_gesperrt = "Bestand-sperr26"
    annehmen(einladen("gesperrt", email="gesperrt@example.com"), name="gesperrt", passwort=pw_gesperrt).close()
    with SessionLocal() as db:
        ids = {row.name: row.id for row in db.query(Account).all()}
    ok(betrieb.post(f"/api/accounts/{ids['gesperrt']}/block", json={"current_password": pw_anna}), 204)
    konten.append({"name": "gesperrt", "passwort": pw_gesperrt, "email": "gesperrt@example.com", "gesperrt": True,
                   "fall": "blocked by the operator: hears so only after the right password"})

    # --- Boards: a public page, history with names, notices with names ----------------------------------------------
    plan = ok(betrieb.post("/api/boards", json={"space_id": raum, "title": "Plan", "content": {"items": [
        {"id": "zettel1", "kind": "note", "x": 0, "y": 0, "w": 200, "h": 200, "text": "Erster Zettel"}]}}), 201).json()
    zufall.etikett = "seite-plan"
    seite = ok(betrieb.put(f"/api/boards/{plan['id']}/share", json={"days": None})).json()
    seite_token = seite["link"].rsplit("/", 1)[-1]
    with SessionLocal() as db:
        board = db.get(Board, plan["id"])
        doc = boards.load(db, board)
        before = doc.get_state()
        with doc.transaction():
            doc.get("items", type=Map)["zettel2"] = {"kind": "note", "x": 240.0, "y": 0.0, "w": 200.0, "h": 200.0,
                                                "z": 2.0}
        update = doc.get_update(before)
        boards.store_update(db, plan["id"], update, "ben")
        boards.fold(db, plan["id"], doc, {"anna", "ben"})
    # A space of ben's own; the operator gives cara a right there (a notice with both names) and invites dora by name
    # into the space of anna (a notice with anna's name).
    bens_raum = ok(ben.post("/api/spaces", json={"name": "Bens Ideen"}), 201).json()["id"]
    ok(betrieb.put(f"/api/spaces/{bens_raum}/members/cara", json={"role": "read"}))
    zweiter = ok(betrieb.post("/api/spaces", json={"name": "Werkstatt"}), 201).json()["id"]
    ok(betrieb.put(f"/api/spaces/{zweiter}/members/fritz", json={"role": "write"}), 202)

    # --- Open links: an invitation into nexcanvas with an address, one into the space -------------------------------
    offen = einladen("gast", email="gast@example.org", days=30)
    offen_raum = einladen("gast-raum", days=30, space=raum, role="read")

    for klient in (betrieb, ben, fritz, emil):
        klient.close()
    start.__exit__(None, None, None)
    nexoidc.use_transport(None)
    engine.dispose()

    ziel.mkdir(parents=True, exist_ok=True)
    _sql_schreiben(get_settings().database_path, dump_datei(ziel))
    manifest = {
        "fassung": FASSUNG,
        "testschluessel": "tests/conftest.py (NEXCANVAS_SECRET_KEY)",
        "anbieter": {"kuerzel": KUERZEL, "issuer": ISSUER, "client_id": CLIENT_ID, "client_geheimnis": CLIENT_GEHEIMNIS},
        "oeffentliche_adresse": OEFFENTLICHE_ADRESSE,
        "konten": konten,
        "offene_einladung": {"schluessel": offen, "email": "gast@example.org"},
        "offene_einladung_raum": {"schluessel": offen_raum, "raum": raum, "recht": "read"},
        "board": {"id": plan["id"], "titel": "Plan", "seite": seite_token, "raum": raum,
                  "zuletzt": "ben", "autoren": ["anna", "ben"]},
        "mitteilungen": {"cara": {"raum": bens_raum, "von": "anna"}, "fritz": {"raum": zweiter, "von": "anna"}},
        "mailserver": MAILSERVER | {"smtp_password": MAIL_PASSWORT},
    }
    manifest_datei(ziel).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    shutil.rmtree(daten, ignore_errors=True)
    print(f"Wrote {dump_datei(ziel)} and {manifest_datei(ziel)}.")


def _sql_schreiben(db_pfad: Path, ziel: Path) -> None:
    verbindung = sqlite3.connect(str(db_pfad))
    try:
        zeilen = [z for z in verbindung.iterdump() if not z.startswith("PRAGMA writable_schema")]
    finally:
        verbindung.close()
    roh = ("\n".join(zeilen) + "\n").encode("utf-8")
    puffer = io.BytesIO()
    # mtime 0: the same SQL gives the same file.
    with gzip.GzipFile(fileobj=puffer, mode="wb", mtime=0) as gepackt:
        gepackt.write(roh)
    ziel.write_bytes(puffer.getvalue())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ziel", type=Path, default=HIER, help="where the .sql.gz and .json go (default: here)")
    bauen(parser.parse_args().ziel)
