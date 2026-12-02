"""Builds the "Bestand" database with teams: the database of 0.10.0 (``bestand-0.10.0.sql.gz``) after its update to
0.11.0, then teams and their rights in spaces made through the routes of 0.11.0.

The test ``tests/test_bestand_teams.py`` loads what this script wrote and checks that nobody loses access when 0.12.0
moves the rights of teams to the people in them. That only means something if the rights come from the OLD code. So:

    git archive d663ff2 backend | tar -x -C <somewhere>     (nexcanvas 0.11.0, the last version with teams)
    cd <somewhere>/backend
    <venv>/python <this repo>/backend/tests/bestand/bauen_teams.py --ziel <this repo>/backend/tests/bestand

⚠️ **Never rebuild it with a newer version and commit the result.** 0.12.0 has no teams any more. The script refuses
to run when ``__version__`` is not ``FASSUNG``.

What 0.11.0 says each account may do in each space (``rights.own_role_in``: its own right or a team's, the higher;
``rights.role_in``: the same with the operator's powers) is written into the manifest **by 0.11.0 itself**: the test
compares the new version's answer with it, so a right that only a team gave cannot get lost unnoticed.

The cases: a team that edits a space nobody of it was in (one member blocked), a team that manages a space where one
member only read (the higher counts) and that reads a second space where one member read already, a team without
members, a space only a team has (its maker left it to the team), a space in the bin with a team's right, one person
in two teams. Only invented people and ``example.*`` addresses, as in ``bauen.py``.

⚠️ **Stored as gzip'ed SQL, not as ``.db``.**
"""

from __future__ import annotations

import argparse
import gzip
import json
import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))

from bauen import TAB, _sql_schreiben, _umgebung  # noqa: E402
from bauen import dump_datei as dump_0_10_0  # noqa: E402

FASSUNG = "0.11.0"
NAME = f"bestand-{FASSUNG}-teams"


def dump_datei(ordner: Path = HIER) -> Path:
    return ordner / f"{NAME}.sql.gz"


def manifest_datei(ordner: Path = HIER) -> Path:
    return ordner / f"{NAME}.json"


def bauen(ziel: Path) -> None:
    daten = Path(tempfile.mkdtemp(prefix="nexcanvas-bestand-teams-"))
    _umgebung(daten)
    backend = Path.cwd()
    sys.path.insert(0, str(backend))

    # The database of 0.10.0 first, as an installation has it before the update.
    datei = daten / "nexcanvas.db"
    verbindung = sqlite3.connect(str(datei))
    try:
        verbindung.executescript(gzip.decompress(dump_0_10_0().read_bytes()).decode("utf-8"))
        verbindung.commit()
    finally:
        verbindung.close()

    from fastapi.testclient import TestClient

    from app import __version__
    from app.config import get_settings
    from app.db import SessionLocal, engine
    from app.main import app
    from app.models import Account, Space
    from app.security import SESSION_COOKIE, start_session
    from app.services import rights

    if __version__ != FASSUNG:
        sys.exit(f"This is nexcanvas {__version__}; the fixture describes {FASSUNG}. Check out d663ff2 first.")
    assert get_settings().database_path == datei, get_settings().database_path

    start = TestClient(app, base_url="http://testserver", headers=TAB)
    start.__enter__()  # the start of 0.11.0 on the data of 0.10.0: write becomes edit, a backup first

    ids: dict[str, int] = {}
    with SessionLocal() as db:
        for row in db.query(Account).all():
            ids[row.name] = row.id

    def als(name: str) -> TestClient:
        klient = TestClient(app, base_url="http://testserver", headers=TAB)
        with SessionLocal() as db:
            row = db.get(Account, ids[name])
            assert row is not None
            klient.cookies.set(SESSION_COOKIE, start_session(db, row, "127.0.0.1", "bestand-teams"))
        return klient

    def ok(antwort, *erwartet: int):
        assert antwort.status_code in (erwartet or (200,)), (antwort.request.url, antwort.status_code, antwort.text)
        return antwort.json() if antwort.content else None

    anna, ben = als("anna"), als("ben")

    def team(name: str, farbe: str, leute: list[str], leitung: str | None = None) -> int:
        made = ok(anna.post("/api/teams", json={"name": name, "color": farbe, "members": [ids[n] for n in leute],
                                                "lead": ids[leitung] if leitung else None}), 201)
        return int(made["id"])

    netz = team("Netz", "#60a5fa", ["ben", "cara", "gesperrt"], leitung="ben")
    druck = team("Druck", "#fbbf24", ["dora", "cara", "emil.sso"])
    leer = team("Leer", "#a78bfa", [])

    # Werkstatt (3, anna manages): Netz edits; none of them was in it, gesperrt is blocked.
    ok(anna.put(f"/api/spaces/3/teams/{netz}", json={"role": "edit"}))
    # Persönlich (1): Druck manages; dora and emil.sso only read of their own (the higher counts).
    ok(anna.put(f"/api/spaces/1/teams/{druck}", json={"role": "manage"}))
    # Bens Ideen (2, ben manages): Druck reads (cara read already), Leer edits (nobody in it).
    ok(ben.put(f"/api/spaces/2/teams/{druck}", json={"role": "read"}))
    ok(ben.put(f"/api/spaces/2/teams/{leer}", json={"role": "edit"}))
    # Nur Team: ben makes it, gives it to Netz to manage and leaves it: only the team has it now.
    nur_team = int(ok(ben.post("/api/spaces", json={"name": "Nur Team", "color": "#f472b6"}), 201)["id"])
    ok(ben.put(f"/api/spaces/{nur_team}/teams/{netz}", json={"role": "manage"}))
    ok(ben.delete(f"/api/sharing/space/{nur_team}/people/{ids['ben']}"), 204)
    # Archiv: anna makes it, Druck edits, anna puts it into the bin (its rights wait for its way back).
    archiv = int(ok(anna.post("/api/spaces", json={"name": "Archiv", "color": "#94a3b8"}), 201)["id"])
    ok(anna.put(f"/api/spaces/{archiv}/teams/{druck}", json={"role": "edit"}))
    ok(anna.delete(f"/api/spaces/{archiv}"), 204)

    # What 0.11.0 itself says: each account's right in each space, of its own or through a team, and with the
    # operator's powers.
    zugang: dict[str, dict[str, str | None]] = {}
    mit_betreiber: dict[str, dict[str, str | None]] = {}
    with SessionLocal() as db:
        raeume = [space.id for space in db.query(Space).order_by(Space.id)]
        for name, konto in ids.items():
            row = db.get(Account, konto)
            assert row is not None
            zugang[name] = {str(raum): rights.own_role_in(db, row, raum) for raum in raeume}
            mit_betreiber[name] = {str(raum): rights.role_in(db, row, raum) for raum in raeume}
    assert zugang["cara"][str(nur_team)] == "manage" and zugang["ben"][str(nur_team)] == "manage"
    assert zugang["dora"]["1"] == "manage" and zugang["gesperrt"]["3"] == "edit"

    for klient in (anna, ben):
        klient.close()
    start.__exit__(None, None, None)
    engine.dispose()

    ziel.mkdir(parents=True, exist_ok=True)
    _sql_schreiben(datei, dump_datei(ziel))
    manifest = {
        "fassung": FASSUNG,
        "grundlage": "bestand-0.10.0.sql.gz, gestartet mit 0.11.0 (d663ff2), dann Teams über die Wege von 0.11.0",
        "teams": {
            "Netz": {"id": netz, "leute": ["ben", "cara", "gesperrt"], "leitung": "ben",
                     "rechte": {"3": "edit", str(nur_team): "manage"}},
            "Druck": {"id": druck, "leute": ["dora", "cara", "emil.sso"],
                      "rechte": {"1": "manage", "2": "read", str(archiv): "edit"}},
            "Leer": {"id": leer, "leute": [], "rechte": {"2": "edit"}},
        },
        "raeume": {"nur_team": nur_team, "archiv": archiv},
        # own_role_in of 0.11.0: what nobody may lose.
        "zugang": zugang,
        # role_in of 0.11.0 (the operator's powers included; None for a space in the bin).
        "mit_betreiber": mit_betreiber,
    }
    manifest_datei(ziel).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    shutil.rmtree(daten, ignore_errors=True)
    print(f"Wrote {dump_datei(ziel)} and {manifest_datei(ziel)}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ziel", type=Path, default=HIER, help="where the .sql.gz and .json go (default: here)")
    bauen(parser.parse_args().ziel)
