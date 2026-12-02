"""Test "Bestand" with teams: nobody loses access when 0.12.0 takes teams away.

The database comes from 0.11.0 itself (``tests/bestand/bauen_teams.py``, run against the code of ``d663ff2``: the
database of 0.10.0 after its update, then teams and their rights made through the routes of 0.11.0), stored as
``bestand-0.11.0-teams.sql.gz``; what 0.11.0 said each account may do in each space is in
``bestand-0.11.0-teams.json``. Each test loads it in place of the test database and starts the app like a container
after an update.

⚠️ **Nothing here may be adapted to make a new version pass.** A red test means: somebody who had a space through a
team in 0.11.0 loses it, or gets more than it had, after the update.
"""

from __future__ import annotations

import gzip
import json
import sqlite3
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent / "bestand"))

from bauen import TAB
from bauen_teams import dump_datei, manifest_datei

from app.config import get_settings
from app.db import SessionLocal, engine, move_team_rights
from app.main import app
from app.models import Account, Membership, MovedTeamRight
from app.security import SESSION_COOKIE, start_session
from app.services import backups, rights

MANIFEST = json.loads(manifest_datei().read_text(encoding="utf-8"))
ZUGANG: dict[str, dict[str, str | None]] = MANIFEST["zugang"]
NUR_TEAM = MANIFEST["raeume"]["nur_team"]
ARCHIV = MANIFEST["raeume"]["archiv"]
TEAM_TABELLEN = ("teams", "team_members", "team_grants")


def _zeilen(datei: Path, tabelle: str) -> list[tuple]:
    verbindung = sqlite3.connect(str(datei))
    try:
        # Table names from the constant above, never input.
        return sorted(verbindung.execute(f'SELECT * FROM "{tabelle}"').fetchall())  # noqa: S608
    finally:
        verbindung.close()


@pytest.fixture
def bestand(monkeypatch):
    """The 0.11.0 database with teams in place of the test one, then the start of the running version. Gives back
    the rows of the team tables before the start and the notes of the backups made at it."""
    engine.dispose()
    ziel = get_settings().database_path
    for rest in ("", "-wal", "-shm"):
        Path(str(ziel) + rest).unlink(missing_ok=True)
    verbindung = sqlite3.connect(str(ziel))
    try:
        verbindung.executescript(gzip.decompress(dump_datei().read_bytes()).decode("utf-8"))
        verbindung.commit()
    finally:
        verbindung.close()
    vorher = {tabelle: _zeilen(ziel, tabelle) for tabelle in TEAM_TABELLEN}
    gemacht: list[str] = []
    echt = backups.create

    def mitschreiben(**kwargs):
        gemacht.append(kwargs.get("note", ""))
        return echt(**kwargs)

    monkeypatch.setattr(backups, "create", mitschreiben)
    monkeypatch.setattr(backups, "made_before_update", False)
    with TestClient(app, base_url="http://testserver", headers=TAB):
        pass
    yield vorher, gemacht


def _konten() -> dict[str, Account]:
    with SessionLocal() as db:
        zeilen = db.query(Account).all()
        for zeile in zeilen:
            db.expunge(zeile)
    return {zeile.name: zeile for zeile in zeilen}


def _als(konto: Account) -> TestClient:
    klient = TestClient(app, base_url="http://testserver", headers=TAB)
    with SessionLocal() as db:
        zeile = db.get(Account, konto.id)
        assert zeile is not None
        klient.cookies.set(SESSION_COOKIE, start_session(db, zeile, "127.0.0.1", "bestand-teams"))
    return klient


def test_the_fixture_is_from_0_11_0_with_teams():
    assert MANIFEST["fassung"] == "0.11.0"
    roh = gzip.decompress(dump_datei().read_bytes()).decode("utf-8")
    assert 'INSERT INTO "team_grants"' in roh and 'INSERT INTO "team_members"' in roh
    assert "moved_team_rights" not in roh, "a database of before 0.12.0"


def test_nobody_loses_or_gains_a_right_in_any_space(bestand):
    """Each account's right in each space, as 0.11.0 counted it (its own or a team's, the higher), is now its own
    share: the same, space by space, also for the blocked account and the space in the bin."""
    konten = _konten()
    with SessionLocal() as db:
        for name, raeume in ZUGANG.items():
            for raum, recht in raeume.items():
                jetzt = rights.own_role_in(db, konten[name], int(raum))
                assert jetzt == recht, (name, raum, recht, jetzt)


def test_everybody_sees_the_spaces_as_in_0_11_0(bestand):
    """Signed in, every account that can sign in sees the spaces it saw with the right 0.11.0 gave it; the operator
    keeps its powers in every space."""
    konten = _konten()
    for name, raeume in MANIFEST["mit_betreiber"].items():
        if konten[name].blocked_at is not None:
            continue
        with _als(konten[name]) as klient:
            gesehen = {str(raum["id"]): raum["role"] for raum in klient.get("/api/spaces").json()}
        erwartet = {raum: recht for raum, recht in raeume.items() if recht is not None}
        assert gesehen == erwartet, (name, gesehen, erwartet)


def test_the_dialog_lists_everybody_who_had_access_through_a_team(bestand):
    """"Has access" names the people of a team with the team's right: dora and emil.sso read of their own and managed
    through "Druck", cara was only in the team."""
    konten = _konten()
    with _als(konten["anna"]) as anna:
        dialog = anna.get("/api/sharing/space/1")
        assert dialog.status_code == 200, dialog.text
        stufen = {zeile["person"]["name"]: zeile["level"] for zeile in dialog.json()["people"]}
    namen = {konto.id: konto.shown_name for konto in konten.values()}
    assert stufen == {namen[konten[n].id]: r for n, r in (("anna", "manage"), ("ben", "edit"), ("cara", "manage"),
                                                         ("dora", "manage"), ("emil.sso", "manage"))}
    # A manager through a team of 0.11.0 shares on in the module's dialog, as a person of its own.
    with _als(konten["dora"]) as dora:
        assert dora.get("/api/sharing/space/1").json()["me"]["level"] == "manage"
        geteilt = dora.put(f"/api/sharing/space/1/people/{konten['fritz'].id}", json={"level": "read"})
        assert geteilt.status_code == 200, geteilt.text


def test_the_space_only_a_team_had_stays_theirs_and_not_the_operators(bestand):
    konten = _konten()
    with SessionLocal() as db:
        leute = {zeile.account_id: zeile.role for zeile in db.query(Membership).filter_by(space_id=NUR_TEAM)}
        assert rights.owned(db, NUR_TEAM)
    assert leute == {konten[n].id: "manage" for n in ("ben", "cara", "gesperrt")}
    # The operator manages it through its powers only: its own small dialog, not the module's.
    with _als(konten["anna"]) as anna:
        raum = next(r for r in anna.get("/api/spaces").json() if r["id"] == NUR_TEAM)
        assert (raum["role"], raum["own_role"]) == ("manage", None)
        assert anna.get(f"/api/sharing/space/{NUR_TEAM}").status_code == 404


def test_the_tables_of_the_teams_stay_as_they_were_for_the_way_back(bestand):
    """Nothing of the teams is deleted or changed: 0.11.0 started on this database finds its teams and their rights
    again. What moved, and from which right of its own, is written down."""
    vorher, _gemacht = bestand
    ziel = get_settings().database_path
    for tabelle in TEAM_TABELLEN:
        assert _zeilen(ziel, tabelle) == vorher[tabelle], tabelle
    konten = _konten()
    with SessionLocal() as db:
        bewegt = {(z.space_id, z.account_id): (z.role, z.before) for z in db.query(MovedTeamRight)}
    assert bewegt[(1, konten["dora"].id)] == ("manage", "read")
    assert bewegt[(1, konten["cara"].id)] == ("manage", None)
    assert bewegt[(2, konten["cara"].id)] == ("read", "read"), "same right: nothing to give, written all the same"
    assert bewegt[(ARCHIV, konten["dora"].id)] == ("edit", None), "the space in the bin keeps it for its way back"
    assert (3, konten["gesperrt"].id) in bewegt, "the blocked account keeps it for when it is unblocked"


def test_a_backup_comes_first(bestand):
    _vorher, gemacht = bestand
    assert gemacht, "a backup before the start changes the database"
    assert len(gemacht) == 1, gemacht


def test_a_second_start_moves_nothing_and_a_share_taken_back_stays_taken_back(bestand):
    konten = _konten()
    with _als(konten["anna"]) as anna:
        assert anna.delete(f"/api/sharing/space/3/people/{konten['cara'].id}").status_code == 200
    assert move_team_rights(engine) == 0
    with TestClient(app, base_url="http://testserver", headers=TAB):
        pass
    with SessionLocal() as db:
        assert db.get(Membership, (3, konten["cara"].id)) is None


def test_a_team_right_given_by_0_11_0_in_between_moves_at_the_next_start(bestand):
    """Back to 0.11.0 for a while (it reads the team tables again) and up again: what 0.11.0 gave a team meanwhile
    moves too; what moved before stays where the managers left it."""
    konten = _konten()
    with engine.begin() as verbindung:
        verbindung.exec_driver_sql("INSERT INTO team_members (team_id, account_id, created_at) "
                                   "VALUES (3, ?, '2026-12-03 10:00:00')", (konten["fritz"].id,))
        verbindung.exec_driver_sql("UPDATE team_grants SET role = 'manage' WHERE space_id = 3 AND team_id = 1")
    assert move_team_rights(engine) == 4, "fritz in Leer (edit in 2), ben, cara, gesperrt manage in 3"
    with SessionLocal() as db:
        assert db.get(Membership, (2, konten["fritz"].id)).role == "edit"
        assert db.get(Membership, (3, konten["cara"].id)).role == "manage"
        zeile = db.get(MovedTeamRight, (3, konten["cara"].id))
        assert (zeile.role, zeile.before) == ("manage", None), "the right before the first move stays written"


def test_the_ways_of_teams_are_gone(bestand):
    konten = _konten()
    with _als(konten["anna"]) as anna:
        for methode, pfad in (("GET", "/api/directory"), ("POST", "/api/teams"), ("PATCH", "/api/teams/1"),
                              ("DELETE", "/api/teams/1"), ("PUT", "/api/spaces/1/teams/2"),
                              ("DELETE", "/api/spaces/1/teams/2")):
            antwort = anna.request(methode, pfad, json={"role": "read", "name": "x"})
            assert antwort.status_code in (404, 405), (methode, pfad, antwort.status_code)
        assert "may_edit_led_teams" not in anna.get("/api/auth/me").json()
        assert "team_leads_edit" not in anna.get("/api/settings").json()
        assert all("teams" not in raum for raum in anna.get("/api/spaces").json())


def test_a_move_after_the_start_makes_its_own_backup_once(bestand, monkeypatch):
    """The start of an update made its backup already (``main._backup_before_update``). A move that finds something on
    a start without one makes it itself, before it changes a row, and only once."""
    konten = _konten()
    gemacht: list[str] = []
    monkeypatch.setattr(backups, "create", lambda **kwargs: gemacht.append(kwargs.get("note", "")))
    monkeypatch.setattr(backups, "made_before_update", False)
    assert move_team_rights(engine, backup=True) == 0
    assert gemacht == [], "nothing to move: no backup"
    with engine.begin() as verbindung:
        verbindung.exec_driver_sql("INSERT INTO team_members (team_id, account_id, created_at) "
                                   "VALUES (2, ?, '2026-12-03 10:00:00')", (konten["fritz"].id,))
    assert move_team_rights(engine, backup=True) == 3, "Druck: fritz in 1, 2 and the space in the bin"
    assert gemacht == ["before moving the rights of teams to people"]
    assert move_team_rights(engine, backup=True) == 0
    assert gemacht == ["before moving the rights of teams to people"]


def test_a_space_only_an_empty_team_had_falls_to_the_operator(bestand):
    """A right of a team without members gave nobody anything in 0.11.0, but kept the space from being the operator's.
    With teams gone nobody had it: it is the operator's, as every space nobody has, and nobody loses anything."""
    konten = _konten()
    with engine.begin() as verbindung:
        verbindung.exec_driver_sql("INSERT INTO spaces (id, name, color, created_at, external_id) "
                                   "VALUES (60, 'Leerlauf', '#94a3b8', '2026-12-01 10:00:00', '')")
        verbindung.exec_driver_sql("INSERT INTO team_grants (space_id, team_id, role, created_at) "
                                   "VALUES (60, 3, 'edit', '2026-12-01 10:00:00')")
    assert move_team_rights(engine) == 0
    with SessionLocal() as db:
        assert not rights.owned(db, 60)
        assert rights.sharing_role_in(db, konten["anna"], 60) == "manage"
