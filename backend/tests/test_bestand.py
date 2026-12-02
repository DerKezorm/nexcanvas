"""Test "Bestand": every way in that worked in 0.10.0 still works in the running version.

The database comes from 0.10.0 itself (``tests/bestand/bauen.py``, run against the code of ``1e77f1e``, stored as
``bestand-0.10.0.sql.gz``, the accounts and their test values in ``bestand-0.10.0.json``). Each test loads it in place
of the test database and then starts the app exactly like a container after an update (the lifespan: backup check,
tables, columns, indexes, the migrations of the shared account module). Then it signs in the way each account could
sign in before: name and password (any case), second factor and recovery code, a provider, an open browser session, an
API token (nexdeck reads ``/api/v1/dashboard``), an open invitation into nexcanvas and into a space, a public page; and
the blocked account stays out as before. What 0.10.0 stored as names (who changed a board last, who changed it between
two versions, whom an operator's notice is about) is bound to the accounts and follows a new username.

⚠️ **Nothing here may be adapted to make a new version pass.** A red test means: an installation that runs 0.10.0
today loses a way in after the update. Change the code, not the test. The only thing that is allowed to change is the
block at the end (``AFTER_THE_CHANGE``): what the account module changes on purpose (draft "Konten, Einrichtung und
Anmeldung", rule 3 and "Passwort vergessen"; the operator no longer sets a password).

⚠️ **The fixture ages.** Sessions run out after 30 days, invitations after their days, an API token after its year;
loading pushes those dates into the future, and nothing else is touched before the start.
"""

from __future__ import annotations

import gzip
import json
import re
import sqlite3
import sys
import time
from pathlib import Path
from urllib.parse import urlencode, urlsplit

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent / "nexoidc"))
sys.path.insert(0, str(Path(__file__).resolve().parent / "bestand"))

import oidc_fakes as fakes
from bauen import TAB, dump_datei, manifest_datei, totp_geheimnis

from app.config import get_settings
from app.db import TEAM_TABLES, SessionLocal, engine
from app.main import app
from app.models import Account
from app.security import MAX_FAILURES, SESSION_COOKIE, brake
from app.services import settings_service, totp
from app.vendor import nexoidc
from app.vendor.nexoidc import attempt, protocol

MANIFEST = json.loads(manifest_datei().read_text(encoding="utf-8"))
KONTEN = MANIFEST["konten"]
ANBIETER = MANIFEST["anbieter"]
ADRESSE_DER_APP = MANIFEST["oeffentliche_adresse"]
BOARD = MANIFEST["board"]

MIT_PASSWORT = [k for k in KONTEN if k.get("passwort")]
#: Accounts that sign in with a password today: not blocked.
OFFEN = [k for k in MIT_PASSWORT if not k.get("gesperrt")]
MIT_FAKTOR = [k for k in KONTEN if k.get("zweiter_faktor")]
MIT_ANBIETER = [k for k in KONTEN if k.get("anbieter")]
_ZAHL: dict[str, int] = {}
for _k in KONTEN:
    if _k["email"]:
        _ZAHL[_k["email"].lower()] = _ZAHL.get(_k["email"].lower(), 0) + 1
#: Addresses only one account has: since the account module they sign in too (rule 2 of the draft).
EINDEUTIGE_ADRESSE = [k for k in OFFEN if k["email"] and _ZAHL[k["email"].lower()] == 1]
DOPPELTE_ADRESSE = [k for k in OFFEN if k["email"] and _ZAHL[k["email"].lower()] > 1]

#: The tables whose rows the start must leave as they are (nothing renamed, nothing deleted).
ZAEHLEN = (
    "accounts",
    "auth_sessions",
    "invites",
    "api_tokens",
    "oidc_providers",
    "oidc_links",
    "spaces",
    "memberships",
    "boards",
    "board_versions",
    "shares",
    "space_notices",
)


def _name(konto: dict) -> str:
    return konto["name"]


def _schema(datei: Path) -> tuple[dict[str, set[str]], dict[str, int]]:
    verbindung = sqlite3.connect(str(datei))
    try:
        tabellen = [
            z[0]
            for z in verbindung.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
            )
        ]
        spalten = {t: {z[1] for z in verbindung.execute(f'PRAGMA table_info("{t}")')} for t in tabellen}
        # Table names from the constant above, never input.
        zahlen = {
            t: verbindung.execute(f'SELECT count(*) FROM "{t}"').fetchone()[0]  # noqa: S608
            for t in ZAEHLEN
            if t in spalten
        }
    finally:
        verbindung.close()
    return spalten, zahlen


@pytest.fixture
def bestand():
    """The 0.10.0 database in place of the test one, then the start of the running version.

    Gives back what the old database had (columns per table, rows per counted table), read before the start.
    """
    engine.dispose()
    ziel = get_settings().database_path
    for rest in ("", "-wal", "-shm"):
        Path(str(ziel) + rest).unlink(missing_ok=True)
    verbindung = sqlite3.connect(str(ziel))
    try:
        verbindung.executescript(gzip.decompress(dump_datei().read_bytes()).decode("utf-8"))
        verbindung.execute("UPDATE auth_sessions SET expires_at = datetime('now', '+30 days')")
        verbindung.execute("UPDATE invites SET expires_at = datetime('now', '+30 days')")
        verbindung.execute("UPDATE api_tokens SET expires_at = datetime('now', '+365 days') "
                           "WHERE expires_at IS NOT NULL")
        # The notices of 0.10.0 are shown for 30 days.
        verbindung.execute("UPDATE space_notices SET created_at = datetime('now')")
        verbindung.commit()
    finally:
        verbindung.close()
    vorher = _schema(ziel)
    with TestClient(app, base_url=ADRESSE_DER_APP, headers=TAB):
        pass
    brake.forget()
    totp.forget()
    yield vorher


@pytest.fixture
def anbieter():
    netz = fakes.Network()
    nexoidc.use_transport(netz.transport())
    protocol.clear_caches()
    attempt.forget_used_states()
    fake = netz.add(
        fakes.FakeProvider(
            ANBIETER["issuer"], client_id=ANBIETER["client_id"], client_secret=ANBIETER["client_geheimnis"]
        )
    )
    yield fake
    nexoidc.use_transport(None)
    protocol.clear_caches()
    attempt.forget_used_states()


@pytest.fixture
def post(monkeypatch):
    """A mail server counts as set up (the fixture has one, never reached); what goes out at once is caught.
    "Forgot your password?" does its work before the answer here (it runs after the answer otherwise)."""
    from app.routers import auth as auth_router
    from app.vendor.nexpost import testing

    monkeypatch.setattr(auth_router, "FORGOT_AT_ONCE", True)
    with testing.catch_mail() as gefangen:
        yield gefangen


def browser() -> TestClient:
    # The fixture's public address is https: cookies are Secure there, as in production.
    return TestClient(app, base_url=ADRESSE_DER_APP, follow_redirects=False, headers=TAB)


def ich(klient: TestClient) -> dict | None:
    antwort = klient.get("/api/auth/me")
    return antwort.json() if antwort.status_code == 200 else None


def code_wieder_frei() -> None:
    """A TOTP code counts once per 30 seconds; a second sign-in in the same test needs the step freed again."""
    with engine.begin() as verbindung:
        verbindung.exec_driver_sql("UPDATE accounts SET totp_last_step = 0")


def anmelden(klient: TestClient, konto: dict, eingabe: str | None = None, passwort: str | None = None):
    """The sign-in form of 0.10.0: field ``name``, then the code if the account has a second factor."""
    antwort = klient.post(
        "/api/auth/login", json={"name": eingabe or _name(konto), "password": passwort or konto["passwort"]}
    )
    assert antwort.status_code == 200, (_name(konto), eingabe, antwort.status_code, antwort.text)
    if antwort.json().get("second_factor"):
        code = totp.code_at(totp_geheimnis(konto["zweiter_faktor"]), time.time())
        zweiter = klient.post("/api/auth/login/totp", json={"code": code})
        assert zweiter.status_code == 200, (_name(konto), zweiter.text)
    else:
        assert antwort.json()["name"] == _name(konto), antwort.json()


def ueber_anbieter(klient: TestClient, fake, person: dict):
    fake.person = dict(person)
    start = klient.get(f"/api/oidc/{ANBIETER['kuerzel']}/start")
    assert start.status_code in (302, 303), start.text
    beim_anbieter = start.headers["location"]
    pfad = urlsplit(fakes.query_of(beim_anbieter)["redirect_uri"]).path
    return klient.get(f"{pfad}?{urlencode(fake.authorize(beim_anbieter))}")


def konto_von(name: str) -> dict:
    return next(k for k in KONTEN if _name(k) == name)


def angemeldet(name: str) -> TestClient:
    brake.forget()
    code_wieder_frei()
    klient = browser()
    anmelden(klient, konto_von(name))
    return klient


# --- The start after the update -------------------------------------------------------------------------------------


def test_the_fixture_is_from_0_10_0():
    assert MANIFEST["fassung"] == "0.10.0"
    roh = gzip.decompress(dump_datei().read_bytes()).decode("utf-8")
    assert 'CREATE TABLE "accounts"' in roh or "CREATE TABLE accounts" in roh
    assert "former_names" not in roh and "password_resets" not in roh, "a database of before the account module"


def test_the_start_only_adds(bestand):
    """Rule 10 of the draft: new columns with a default, nothing renamed or deleted, no row lost. One exception on
    purpose (decided 02.12.2026, 0.13.0): the tables of the teams go, after their rights moved to the people
    (``test_bestand_teams.py``)."""
    spalten_vorher, zahlen_vorher = bestand
    spalten_nachher, zahlen_nachher = _schema(get_settings().database_path)
    for tabelle, spalten in spalten_vorher.items():
        if tabelle in TEAM_TABLES:
            assert tabelle not in spalten_nachher, f"table {tabelle} is still there"
            continue
        assert tabelle in spalten_nachher, f"table {tabelle} is gone"
        fehlt = spalten - spalten_nachher[tabelle]
        assert not fehlt, f"{tabelle}: columns gone {sorted(fehlt)}"
    assert zahlen_nachher == zahlen_vorher


def test_every_account_is_still_there_with_its_names(bestand):
    with SessionLocal() as db:
        leute = {row.name: row for row in db.query(Account).all()}
    assert set(leute) == {_name(k) for k in KONTEN}
    for konto in KONTEN:
        person = leute[_name(konto)]
        assert person.email == konto["email"], _name(konto)
        assert (person.email_source or "") == konto.get("email_source", ""), _name(konto)
        assert bool(person.password_hash) == bool(konto.get("passwort")), _name(konto)
        assert bool(person.totp_secret_enc) == bool(konto.get("zweiter_faktor")), _name(konto)
        assert (person.role == "operator") == bool(konto.get("operator")), _name(konto)
        assert (person.blocked_at is not None) == bool(konto.get("gesperrt")), _name(konto)
        assert person.deleted_at is None, _name(konto)
        # Every address of before counts and, since the start of the module pass (E23), is proven: no box
        # "Address not confirmed yet" for it.
        if konto["email"]:
            assert person.email_confirmed and person.email_proven, _name(konto)
    assert leute["anna"].display_name == konto_von("anna")["anzeigename"]


# --- Name and password ----------------------------------------------------------------------------------------------


@pytest.mark.parametrize("konto", OFFEN, ids=_name)
def test_the_name_and_password_still_sign_in(bestand, konto):
    klient = browser()
    anmelden(klient, konto)
    assert ich(klient)["name"] == _name(konto)


@pytest.mark.parametrize("konto", OFFEN, ids=_name)
def test_the_name_in_capitals_still_signs_in(bestand, konto):
    """0.10.0 lowers what was typed; ``BEN`` is ``ben``."""
    klient = browser()
    anmelden(klient, konto, eingabe="  " + _name(konto).upper())
    assert ich(klient)["name"] == _name(konto)


@pytest.mark.parametrize("konto", OFFEN, ids=_name)
def test_a_wrong_password_is_still_refused(bestand, konto):
    antwort = browser().post("/api/auth/login", json={"name": _name(konto), "password": konto["passwort"] + "x"})
    assert antwort.status_code == 401
    assert antwort.json()["detail"]["code"] == "wrong_credentials"


@pytest.mark.parametrize("konto", MIT_FAKTOR, ids=_name)
def test_a_recovery_code_still_replaces_the_app(bestand, konto):
    klient = browser()
    antwort = klient.post("/api/auth/login", json={"name": _name(konto), "password": konto["passwort"]})
    assert antwort.status_code == 200 and antwort.json() == {"second_factor": True}, antwort.text
    zweiter = klient.post("/api/auth/login/totp", json={"code": konto["wiederherstellungscodes"][0]})
    assert zweiter.status_code == 200, zweiter.text
    assert ich(klient)["name"] == _name(konto)


@pytest.mark.parametrize("konto", MIT_FAKTOR, ids=_name)
def test_the_authenticator_app_of_0_10_0_still_answers_and_a_code_counts_once(bestand, konto):
    """The seed sealed by 0.10.0 opens through the shared module's store; a code is spent once."""
    code = totp.code_at(totp_geheimnis(konto["zweiter_faktor"]), time.time())
    erster = browser()
    assert erster.post("/api/auth/login", json={"name": _name(konto), "password": konto["passwort"]}).status_code == 200
    assert erster.post("/api/auth/login/totp", json={"code": code}).status_code == 200
    brake.forget()
    zweiter = browser()
    assert zweiter.post("/api/auth/login", json={"name": _name(konto), "password": konto["passwort"]}).status_code == 200
    wieder = zweiter.post("/api/auth/login/totp", json={"code": code})
    assert wieder.status_code == 401 and wieder.json()["detail"]["code"] == "totp_code_wrong"


def test_a_blocked_account_still_hears_it_only_after_its_password(bestand):
    konto = next(k for k in KONTEN if k.get("gesperrt"))
    brake.forget()
    richtig = browser().post("/api/auth/login", json={"name": _name(konto), "password": konto["passwort"]})
    assert richtig.status_code == 403 and richtig.json()["detail"]["code"] == "account_blocked", richtig.text
    falsch = browser().post("/api/auth/login", json={"name": _name(konto), "password": "Bestand-falsch-1"})
    assert falsch.status_code == 401 and falsch.json()["detail"]["code"] == "wrong_credentials"


def test_the_blocked_account_comes_back_with_its_sign_in(bestand):
    konto = next(k for k in KONTEN if k.get("gesperrt"))
    chef = angemeldet("anna")
    with SessionLocal() as db:
        konto_id = db.query(Account).filter(Account.name == _name(konto)).one().id
    zurueck = chef.post(f"/api/accounts/{konto_id}/unblock", json={"current_password": konto_von("anna")["passwort"]})
    assert zurueck.status_code == 204, zurueck.text
    brake.forget()
    klient = browser()
    anmelden(klient, konto)
    assert ich(klient)["name"] == _name(konto)


def test_password_sign_in_switched_off_still_keeps_members_out_and_lets_the_operator_in(bestand):
    with SessionLocal() as db:
        settings_service.save(db, {"password_login": False})
    for konto in OFFEN:
        brake.forget()
        code_wieder_frei()
        klient = browser()
        if konto.get("operator"):
            anmelden(klient, konto)
            assert ich(klient)["name"] == _name(konto)
        else:
            antwort = klient.post("/api/auth/login", json={"name": _name(konto), "password": konto["passwort"]})
            assert antwort.status_code == 403 and antwort.json()["detail"]["code"] == "password_login_off", (
                _name(konto),
                antwort.text,
            )


def test_wrong_passwords_still_lock_the_account(bestand):
    konto = konto_von("ben")
    for _ in range(MAX_FAILURES):
        brake.forget()
        antwort = browser().post("/api/auth/login", json={"name": _name(konto), "password": "Bestand-falsch-1"})
        assert antwort.status_code == 401, antwort.text
    brake.forget()
    antwort = browser().post("/api/auth/login", json={"name": _name(konto), "password": konto["passwort"]})
    assert antwort.status_code == 401, antwort.text


# --- Providers ------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize("konto", MIT_ANBIETER, ids=_name)
def test_the_provider_still_signs_in(bestand, anbieter, konto):
    klient = browser()
    zurueck = ueber_anbieter(klient, anbieter, konto["anbieter"])
    assert zurueck.status_code in (302, 303), zurueck.text
    assert "error=" not in zurueck.headers["location"], zurueck.headers["location"]
    assert ich(klient)["name"] == _name(konto)


@pytest.mark.parametrize("konto", [k for k in MIT_ANBIETER if not k.get("passwort")], ids=_name)
def test_an_account_without_password_still_has_none(bestand, konto):
    """A provider-only account must not get a password sign-in by the update (no empty or guessed password)."""
    for eingabe in (_name(konto), konto["email"]):
        for versuch in ("-", " ", _name(konto)):
            brake.forget()
            antwort = browser().post("/api/auth/login", json={"name": eingabe, "password": versuch})
            assert antwort.status_code == 401, antwort.text


# --- What is already signed in, and what programs hold --------------------------------------------------------------


def test_an_open_browser_session_stays_open(bestand):
    konto = next(k for k in KONTEN if k.get("sitzung"))
    klient = browser()
    klient.cookies.set(SESSION_COOKIE, konto["sitzung"])
    assert (ich(klient) or {}).get("name") == _name(konto)


def test_the_session_of_0_10_0_is_listed_and_can_be_signed_out_alone(bestand):
    """"Signed-in devices" knows the browser session 0.10.0 started (it got its id at the start)."""
    konto = next(k for k in KONTEN if k.get("sitzung"))
    alt = browser()
    alt.cookies.set(SESSION_COOKIE, konto["sitzung"])
    liste = alt.get("/api/auth/sessions")
    assert liste.status_code == 200, liste.text
    assert [eintrag["current"] for eintrag in liste.json()] == [True]
    neu = angemeldet(_name(konto))
    fremd = next(e for e in neu.get("/api/auth/sessions").json() if not e["current"])
    assert neu.delete(f"/api/auth/sessions/{fremd['uid']}").status_code == 204
    assert ich(alt) is None and ich(neu) is not None


@pytest.mark.parametrize("konto", [k for k in KONTEN if k.get("api_token")], ids=_name)
def test_an_api_token_keeps_working_for_programs_and_nexdeck(bestand, konto):
    for pfad in ("/api/v1/me", "/api/v1/spaces", "/api/v1/boards", "/api/v1/dashboard"):
        antwort = browser().get(pfad, headers={"Authorization": f"Bearer {konto['api_token']}"})
        assert antwort.status_code == 200, (pfad, antwort.text)
    me = browser().get("/api/v1/me", headers={"Authorization": f"Bearer {konto['api_token']}"}).json()
    assert me["name"] == _name(konto)


def test_the_public_page_of_a_board_stays_open(bestand):
    antwort = browser().get(f"/api/public/{BOARD['seite']}")
    assert antwort.status_code == 200, antwort.text
    assert antwort.json()["title"] == BOARD["titel"]


def test_a_profile_picture_of_0_10_0_is_still_shown(bestand):
    konto = next(k for k in KONTEN if k.get("bild"))
    klient = angemeldet(_name(konto))
    selbst = ich(klient)
    assert selbst["avatar"], "the picture is still there"
    bild = klient.get(f"/api/avatars/{selbst['id']}")
    assert bild.status_code == 200 and bild.headers["content-type"].startswith("image/")


def test_the_mail_server_of_0_10_0_still_reads_with_its_password(bestand):
    """The shared post module reads the settings 0.10.0 saved (``smtp_*``, the password sealed with the server's
    key) as they were."""
    from app.services.post_store import PostStore

    saved = MANIFEST["mailserver"]
    with SessionLocal() as db:
        settings = PostStore(db).mail_settings()
    assert (settings.host, settings.port, settings.security, settings.user, settings.sender) == (
        saved["smtp_host"], saved["smtp_port"], saved["smtp_security"], saved["smtp_user"], saved["smtp_from"]
    )
    assert settings.password == saved["smtp_password"] and settings.configured


# --- Open invitations -----------------------------------------------------------------------------------------------


def test_the_open_invitation_is_still_accepted_with_the_form_of_0_10_0(bestand):
    """Rule 7: an invitation of 0.10.0 stays valid, and the page of 0.10.0 (name and password only) still makes an
    account; the invitation's address comes along."""
    offen = MANIFEST["offene_einladung"]
    klient = browser()
    vorschau = klient.get(f"/api/invite/{offen['schluessel']}")
    assert vorschau.status_code == 200, vorschau.text
    passwort = "Bestand-gast-26"
    annahme = klient.post(f"/api/invite/{offen['schluessel']}", json={"name": "gast", "password": passwort})
    assert annahme.status_code == 200, annahme.text
    selbst = ich(klient)
    assert (selbst["name"], selbst["email"], selbst["role"]) == ("gast", offen["email"], "member")
    # A request of 0.10.0 sends no display name: the username stands in for it.
    assert selbst["display_name"] == "gast"
    brake.forget()
    zweiter = browser()
    anmelden(zweiter, {"name": "gast", "passwort": passwort})


def test_the_open_invitation_into_a_space_still_brings_its_right(bestand):
    offen = MANIFEST["offene_einladung_raum"]
    klient = browser()
    passwort = "Bestand-raum-26"
    annahme = klient.post(f"/api/invite/{offen['schluessel']}", json={"name": "raumgast", "password": passwort})
    assert annahme.status_code == 200, annahme.text
    raeume = {raum["id"]: raum for raum in klient.get("/api/spaces").json()}
    assert raeume[offen["raum"]]["role"] == offen["recht"]


# --- Names of 0.10.0 bound to their accounts ------------------------------------------------------------------------


def test_who_changed_a_board_is_kept_and_follows_a_new_username(bestand):
    ben = angemeldet("ben")
    board = ben.get(f"/api/boards/{BOARD['id']}").json()
    assert board["updated_by"] == BOARD["zuletzt"]
    versionen = ben.get(f"/api/boards/{BOARD['id']}/versions").json()
    assert versionen[0]["authors"] == ", ".join(BOARD["autoren"])
    # ben picks another username: the history names him by it, as everybody who looks at it sees him now.
    umbenannt = ben.put("/api/me/profile", json={"name": "benno", "password": konto_von("ben")["passwort"]})
    assert umbenannt.status_code == 200, umbenannt.text
    anna = angemeldet("anna")
    assert anna.get(f"/api/boards/{BOARD['id']}").json()["updated_by"] == "benno"
    assert anna.get(f"/api/boards/{BOARD['id']}/versions").json()[0]["authors"] == "anna, benno"
    token = konto_von("anna")["api_token"]
    programm = browser().get(f"/api/v1/boards/{BOARD['id']}", headers={"Authorization": f"Bearer {token}"})
    assert programm.json()["updated_by"] == "benno"


def test_the_notices_of_0_10_0_name_the_accounts_by_their_names_of_now(bestand):
    cara = angemeldet("cara")
    vorher = cara.get("/api/notices").json()
    assert [(n["kind"], n["actor"], n["subject"]) for n in vorher] == [("operator_added", "anna", "cara")]
    assert vorher[0]["subject_id"] == ich(cara)["id"]
    assert cara.put("/api/me/profile", json={"name": "carla", "password": konto_von("cara")["passwort"]}).status_code \
        == 200
    anna = angemeldet("anna")
    assert anna.put("/api/me/profile", json={"name": "annika", "password": konto_von("anna")["passwort"]}).status_code \
        == 200
    nachher = cara.get("/api/notices").json()
    assert [(n["actor"], n["subject"]) for n in nachher] == [("annika", "carla")]
    # The invitation by name fritz got from anna names her by the new name too.
    fritz = angemeldet("fritz")
    assert [(n["kind"], n["actor"]) for n in fritz.get("/api/notices").json()] == [("invite", "annika")]


# --- What the account module changed on purpose (draft rule 3, "Passwort vergessen") --------------------------------
# AFTER_THE_CHANGE


@pytest.mark.parametrize("konto", EINDEUTIGE_ADRESSE, ids=_name)
def test_after_the_change_a_unique_address_signs_in_in_any_case(bestand, konto):
    """Rule 2: 0.10.0 signed in by name only; every address of before counts now, when only one account has it."""
    for eingabe in (konto["email"], konto["email"].upper()):
        brake.forget()
        code_wieder_frei()
        klient = browser()
        anmelden(klient, konto, eingabe=eingabe)
        assert ich(klient)["name"] == _name(konto)


def test_after_the_change_a_shared_address_signs_in_neither(bestand):
    """Rule 3: an address two accounts of 0.10.0 have signs neither in; both still by name."""
    assert DOPPELTE_ADRESSE
    for konto in DOPPELTE_ADRESSE:
        brake.forget()
        antwort = browser().post("/api/auth/login", json={"name": konto["email"], "password": konto["passwort"]})
        assert antwort.status_code == 401, (_name(konto), antwort.text)


@pytest.mark.parametrize("konto", [k for k in EINDEUTIGE_ADRESSE if k.get("passwort")], ids=_name)
def test_after_the_change_forgot_password_mails_a_link(bestand, post, konto):
    """"Passwort vergessen" by mail, with name or unique address (the fixture has a mail server and the public
    address); the link holds one hour."""
    for eingabe in (_name(konto), konto["email"].upper()):
        vorher = len(post.sent)
        brake.forget()
        antwort = browser().post("/api/auth/forgot", json={"name": eingabe})
        assert antwort.status_code == 202, antwort.text
        neu = post.sent[vorher:]
        assert [brief.to.lower() for brief in neu] == [konto["email"].lower()]
        assert re.search(re.escape(ADRESSE_DER_APP) + r"/reset/[A-Za-z0-9_-]{20,}", neu[0].text)


def test_after_the_change_forgot_password_never_mails_a_shared_address_or_none(bestand, post):
    for eingabe in [k["email"] for k in DOPPELTE_ADRESSE] + [_name(k) for k in OFFEN if not k["email"]]:
        brake.forget()
        antwort = browser().post("/api/auth/forgot", json={"name": eingabe})
        assert antwort.status_code == 202, antwort.text
    assert post.sent == []


def test_after_the_change_the_operator_makes_a_link_instead_of_setting_a_password(bestand):
    """0.10.0 let the operator set another account's password; the route answers 410 for one version and the link
    lets the person set it."""
    chef = angemeldet("anna")
    with SessionLocal() as db:
        ben_id = db.query(Account).filter(Account.name == "ben").one().id
    bestaetigt = {"current_password": konto_von("anna")["passwort"]}
    alt = chef.put(f"/api/accounts/{ben_id}/password", json={**bestaetigt, "password": "Bestand-neu-2026"})
    assert alt.status_code == 410 and alt.json()["detail"]["code"] == "use_reset_link"
    link = chef.post(f"/api/accounts/{ben_id}/reset-link", json=bestaetigt)
    assert link.status_code == 201, link.text


# --- Phase B of the module pass: API keys (module schluessel) and backups (module sicherung) ------------------------


@pytest.mark.parametrize("konto", [k for k in KONTEN if k.get("api_token")], ids=_name)
def test_after_the_change_a_token_of_0_10_0_stands_in_the_shared_key_list_and_rests_while_blocked(bestand, konto):
    """Module schluessel: the token of 0.10.0 is one of the account's API keys (My account › Connections), the old
    list names the same one, and the operator's block over the module's route takes it off ``/api/v1`` until
    unblocked. Its secret never stands in an answer."""
    token = konto["api_token"]
    bearer = {"Authorization": f"Bearer {token}"}
    eigen = angemeldet(_name(konto))
    liste = eigen.get("/api/connections/keys")
    assert liste.status_code == 200, liste.text
    schluessel = [k for k in liste.json()["keys"] if k["prefix"] == token[:8]]
    assert len(schluessel) == 1 and schluessel[0]["kind"] == "api" and schluessel[0]["right"] == "read"
    assert token not in liste.text
    alt = eigen.get("/api/api-tokens").json()["tokens"]
    assert [t["id"] for t in alt if t["prefix"] == token[:8]] == [schluessel[0]["id"]]
    chef = angemeldet("anna")
    alle = chef.get("/api/connections/admin/keys")
    assert alle.status_code == 200 and schluessel[0]["id"] in [k["id"] for k in alle.json()["keys"]]
    assert chef.post(f"/api/connections/admin/keys/{schluessel[0]['id']}/block").status_code == 200
    assert browser().get("/api/v1/dashboard", headers=bearer).status_code == 401
    assert chef.post(f"/api/connections/admin/keys/{schluessel[0]['id']}/unblock").status_code == 200
    assert browser().get("/api/v1/dashboard", headers=bearer).status_code == 200


def _archiv_wie_0_10_0(ziel: Path, foto: bytes) -> str:
    """A backup as 0.10.0's ``services/backups.create`` wrote it: the 0.10.0 database of the fixture as
    ``database/nexcanvas.db``, one photo under ``media/`` (stored, not deflated), and the manifest last, as its
    dataclass ``Manifest`` (every field, in this order). The name in the form of 0.10.0."""
    import hashlib
    import tempfile
    import zipfile

    from app.services import backups

    name = "nexcanvas-2026-10-01-030000.zip"
    with tempfile.TemporaryDirectory() as ordner:
        datenbank = Path(ordner) / "nexcanvas.db"
        verbindung = sqlite3.connect(str(datenbank))
        try:
            verbindung.executescript(gzip.decompress(dump_datei().read_bytes()).decode("utf-8"))
            verbindung.commit()
            bretter = verbindung.execute("SELECT count(*) FROM boards WHERE deleted_at IS NULL").fetchone()[0]
        finally:
            verbindung.close()
        manifest = {"version": "0.10.0", "created": "2026-10-01T03:00:00+00:00", "kind": "scheduled", "note": "",
                    "boards": bretter, "files": 1, "bytes": len(foto),
                    "media": {"bestandfoto01": [len(foto), hashlib.sha256(foto).hexdigest()]}}
        backups.folder().mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(ziel / name, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archiv:
            archiv.write(datenbank, "database/nexcanvas.db")
            archiv.writestr("media/bestandfoto01", foto, compress_type=zipfile.ZIP_STORED)
            archiv.writestr("nexcanvas-backup.json", json.dumps(manifest, ensure_ascii=False))
    return name


def test_after_the_change_a_backup_of_0_10_0_is_listed_checked_and_restored(bestand, monkeypatch):
    """Module sicherung: an archive 0.10.0 made is listed (old and new way, with its boards and files), checks whole
    and comes back at the next start: the accounts of 0.10.0 sign in with their passwords again, the token reads
    ``/api/v1/dashboard``, the photo is in the media folder. Asked as the operator, the password once more."""
    from app.services import backups
    from app.vendor.nexsicherung import restore

    foto = b"photo of 0.10.0 " * 64
    name = _archiv_wie_0_10_0(backups.folder(), foto)
    chef = angemeldet("anna")
    alt = {e["name"]: e for e in chef.get("/api/backups").json()}
    assert alt[name]["version"] == "0.10.0" and alt[name]["kind"] == "scheduled"
    assert alt[name]["boards"] >= 1 and alt[name]["files"] == 1
    neu = {e["name"]: e for e in chef.get("/api/server/storage/backups").json()["backups"]}
    assert neu[name]["readable"] is True and neu[name]["facts"]["files"] == 1
    geprueft = chef.post(f"/api/backups/{name}/check")
    assert geprueft.status_code == 200 and geprueft.json()["usable"] is True, geprueft.text
    # Something changed since the backup: ben's password, every token gone.
    with engine.begin() as verbindung:
        verbindung.exec_driver_sql("UPDATE accounts SET password_hash = 'x' WHERE name = 'ben'")
        verbindung.exec_driver_sql("DELETE FROM api_tokens")
    monkeypatch.setattr(restore, "restart_soon", lambda *_args, **_kw: None)
    zurueck = chef.post(f"/api/server/storage/backups/{name}/restore",
                        json={"password": konto_von("anna")["passwort"]})
    assert zurueck.status_code == 202, zurueck.text
    # The next start, as Docker makes it.
    engine.dispose()
    with TestClient(app, base_url=ADRESSE_DER_APP, headers=TAB):
        pass
    brake.forget()
    for konto in OFFEN:
        code_wieder_frei()
        brake.forget()
        anmelden(browser(), konto)
    for konto in [k for k in KONTEN if k.get("api_token")]:
        antwort = browser().get("/api/v1/dashboard", headers={"Authorization": f"Bearer {konto['api_token']}"})
        assert antwort.status_code == 200, antwort.text
    assert (backups.media_root() / "bestandfoto01").read_bytes() == foto


@pytest.mark.parametrize("konto", [k for k in KONTEN if k.get("api_token")], ids=_name)
def test_mcp_comes_off_and_an_api_token_of_0_10_0_never_opens_it(bestand, konto):
    """Module mcp (new in nexcanvas): an installation of 0.10.0 starts with "MCP-Zugang" off (MCP decision 5),
    ``/api/mcp`` answers 404 like a route that is not there; switched on, an API token of 0.10.0 is still no MCP key
    (401), and it keeps reading ``/api/v1`` as before."""
    bearer = {"Authorization": f"Bearer {konto['api_token']}"}
    hallo = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}
    chef = angemeldet("anna")
    assert chef.get("/api/connections/interfaces").json()["mcp"] is False
    assert browser().post("/api/mcp", headers=bearer, json=hallo).status_code == 404
    assert chef.put("/api/connections/interfaces", json={"mcp": True}).status_code == 200
    assert browser().post("/api/mcp", headers=bearer, json=hallo).status_code == 401
    assert browser().get("/api/v1/dashboard", headers=bearer).status_code == 200


def test_the_languages_of_0_10_0_stay_and_the_mails_speak_them(bestand):
    """konten 1.2.0: nexcanvas kept the browser's language at the account since 0.3.0 (``browser_language``); the
    module takes that very column. A language an account chose stays, a kept browser language stays and the mails of
    the account module speak it, and an account with neither gets the operator's language as before."""
    from app.services import mailer

    # What 0.10.0 wrote at a sign-in from a French browser (the fixture's sign-ins sent no header).
    with engine.begin() as verbindung:
        verbindung.exec_driver_sql("UPDATE accounts SET browser_language = 'fr' WHERE name = 'ben'")
    # Another start, as after the next update: it leaves the column as it is.
    with TestClient(app, base_url=ADRESSE_DER_APP, headers=TAB):
        pass
    with SessionLocal() as db:
        zeilen = {row.name: row for row in db.query(Account)}
        assert (zeilen["anna"].language, zeilen["ben"].browser_language) == ("de", "fr")
        assert mailer.mail_language(db, zeilen["ben"].id) == "fr"
        assert mailer.mail_language(db, zeilen["cara"].id) == "de", "nothing kept: the operator's German"
        assert mailer.mail_language(db, zeilen["anna"].id) == "de"


# --- Sharing through the module teilen (0.11.0): the right write of 0.10.0 is edit -----------------------------------


def test_the_right_write_of_0_10_0_is_edit_and_the_dialog_shares_on(bestand):
    with engine.connect() as verbindung:
        uebrig = sum(int(verbindung.exec_driver_sql(f'SELECT count(*) FROM "{t}" WHERE "{s}" = \'write\'').scalar())  # noqa: S608
                     for t, s in (("memberships", "role"), ("invites", "space_role"), ("space_notices", "role")))
    assert uebrig == 0, "every right of 0.10.0 is turned at the start (the teams' rights went with their tables)"
    ben = angemeldet("ben")
    raeume = {raum["id"]: raum["role"] for raum in ben.get("/api/spaces").json()}
    assert raeume[1] == "edit" and raeume[2] == "manage"
    assert ben.patch(f"/api/boards/{BOARD['id']}", json={"title": BOARD["titel"]}).status_code == 200
    anna = angemeldet("anna")
    dialog = anna.get("/api/sharing/space/1")
    assert dialog.status_code == 200, dialog.text
    stufen = {zeile["person"]["id"]: zeile["level"] for zeile in dialog.json()["people"]}
    assert stufen[ich(ben)["id"]] == "edit" and stufen[ich(anna)["id"]] == "manage"
    assert ich(ben)["email"] not in dialog.text
    # Sharing on with the dialog of 0.11.0: cara gets space 1 at once, without an invitation to accept.
    cara = angemeldet("cara")
    geteilt = anna.put(f"/api/sharing/space/1/people/{ich(cara)['id']}", json={"level": "read"})
    assert geteilt.status_code == 200, geteilt.text
    assert 1 in {raum["id"] for raum in cara.get("/api/spaces").json()}


def test_the_invitation_by_name_of_0_10_0_brings_edit_when_accepted(bestand):
    fritz = angemeldet("fritz")
    einladung = next(n for n in fritz.get("/api/notices").json() if n["kind"] == "invite")
    assert einladung["role"] == "edit"
    assert fritz.post(f"/api/notices/{einladung['id']}/accept").status_code == 200
    raeume = {raum["id"]: raum["role"] for raum in fritz.get("/api/spaces").json()}
    assert raeume[MANIFEST["mitteilungen"]["fritz"]["raum"]] == "edit"
