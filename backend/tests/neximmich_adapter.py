"""neximmich contract tests: nexcanvas' adapter (copied once from the module's template, now nexcanvas' file).

The contract tests in ``backend/tests/neximmich/`` run the module inside nexcanvas: its configuration and store
(``services/immich_store.py``), its routes under ``/api/immich``, the right "Immich erlaubt" of konten 1.3.0 (the
column ``accounts.immich_allowed``), the operator's limit per file (``upload_max_mb``), and a board as the place a file
is taken onto (the way of ``POST /api/media`` into the board's space). Every place is a board in a new space of the
role: the same bytes in one space are kept once, under the name of their first upload, and the contract takes the
same picture twice. nexcanvas has no iPhone app: no ``/api/app/1`` (``app_prefix`` and ``hello`` None). The database
is the one of the test session (``tests/conftest.py`` empties it before every test).
"""

from __future__ import annotations

import itertools
import re
from typing import Any

from immich_contract import StandardAdapter

ROLES = ("operator", "member", "other")
#: Every request names its tab, as the page does (changes are refused without it).
TAB = {"X-Nexcanvas-Client": "tab-immich00"}
_names = itertools.count()


class Adapter(StandardAdapter):
    package = "app.vendor.neximmich"
    prefix = "/api/immich"
    app_prefix: str | None = None
    hello: str | None = None

    def start(self) -> None:
        from app.db import SessionLocal
        from app.models import MEMBER, OPERATOR, Account
        from app.security import hash_password
        from app.services import immich_store

        immich_store.configure()
        self.ids: dict[str, int] = {}
        self.clients: list[Any] = []
        run = next(_names)
        with SessionLocal() as db:
            for role in ROLES:
                row = Account(name=f"immich{run}{role}", display_name=f"{role.capitalize()} {run}",
                              email=f"{role}{run}@example.com", role=OPERATOR if role == "operator" else MEMBER,
                              password_hash=hash_password("correct horse battery"))
                db.add(row)
                db.commit()
                self.ids[role] = row.id

    def stop(self) -> None:
        for found in self.clients:
            found.close()

    def client(self, role: str) -> Any:
        from fastapi.testclient import TestClient

        from app.db import SessionLocal
        from app.main import app
        from app.models import Account
        from app.security import SESSION_COOKIE, start_session

        made = TestClient(app, base_url="http://testserver", headers=TAB)
        if role in self.ids:
            with SessionLocal() as db:
                row = db.get(Account, self.ids[role])
                assert row is not None
                made.cookies.set(SESSION_COOKIE, start_session(db, row, "127.0.0.1", "contract"))
        self.clients.append(made)
        return made

    def device(self, role: str) -> Any:
        raise NotImplementedError("nexcanvas has no app interface")

    def set_right(self, role: str, allowed: bool) -> None:
        # konten 1.3.0 names nexcanvas in no row of its feature table yet, so ``manage.set_right`` answers
        # ``feature_off``; the right is the account's column all the same, written by nexcanvas' store.
        from app.db import SessionLocal
        from app.services.konten_store import KontenStore

        with SessionLocal() as db:
            KontenStore(db).set_right(self.ids[role], "immich", allowed)
            db.commit()

    def set_limit_mb(self, megabytes: int) -> None:
        from app.db import SessionLocal
        from app.services import settings_service

        with SessionLocal() as db:
            settings_service.save(db, {"upload_max_mb": megabytes})

    def target(self, role: str) -> dict[str, Any]:
        browser = self.client(role)
        space = browser.post("/api/spaces", json={"name": f"Moodboard {next(_names)}"})
        assert space.status_code == 201, space.text
        board = browser.post("/api/boards", json={"space_id": space.json()["id"], "title": "Holiday"})
        assert board.status_code == 201, board.text
        return {"board_id": board.json()["id"]}

    def _space_of(self, target: dict[str, Any]) -> int:
        from app.db import SessionLocal
        from app.models import Board

        with SessionLocal() as db:
            board = db.get(Board, target["board_id"])
            assert board is not None
            return board.space_id

    def holds(self, role: str, target: dict[str, Any], answer: dict[str, Any]) -> bool:
        from app.db import SessionLocal
        from app.models import Media

        found = self.client(role).get(f"/api/media/{answer['id']}")
        with SessionLocal() as db:
            row = db.get(Media, answer["id"])
            space = row.space_id if row is not None else None
        return found.status_code == 200 and len(found.content) > 0 and space == self._space_of(target)

    def kept_name(self, role: str, target: dict[str, Any], answer: dict[str, Any]) -> str | None:
        # The file's name as the board shows it and hands it out, read through nexcanvas' own route.
        found = self.client(role).get(f"/api/media/{answer['id']}", params={"download": "true"})
        if found.status_code != 200:
            return ""
        named = re.search(r'filename="([^"]*)"', found.headers.get("content-disposition", ""))
        return named.group(1) if named else ""

    def stored_link(self, role: str) -> str:
        from app.db import SessionLocal
        from app.models_immich import ImmichLink

        with SessionLocal() as db:
            row = db.get(ImmichLink, self.ids[role])
            return row.sealed if row is not None else ""
