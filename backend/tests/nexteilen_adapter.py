"""nexteilen contract tests: nexcanvas' adapter (copied once from the module's template, now nexcanvas' file).

The contract tests in ``backend/tests/nexteilen/`` run the module inside nexcanvas: its configuration
(``services/teilen_store.py``), its routes under ``/api/sharing``, spaces as the things, ``GET /api/spaces`` as what a
person sees. The database is the one of the test session (``tests/conftest.py`` empties it before every test).

A space has **no owner** (``has_owner`` False): the contract's "owner" is the account that made the space and manages
it alone. nexcanvas has no iPhone app: no ``/api/app/1`` (``app_prefix`` and ``hello`` None). The server has an
operator of its own besides the three of the contract, who are members: the operator manages every space in the
interface, and the contract is about people. ``tests/test_teilen.py`` keeps what goes beyond the contract (teams, the
operator, the rights of before, "Leave" under "New").
"""

from __future__ import annotations

import itertools
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from teilen_contract import StandardAdapter

ROLES = ("owner", "friend", "other")
TAB = {"X-Nexcanvas-Client": "tab-teilen00"}
_names = itertools.count()


class Adapter(StandardAdapter):
    package = "app.vendor.nexteilen"
    post_package = "app.vendor.nexpost"
    prefix = "/api/sharing"
    app_prefix: str | None = None
    hello: str | None = None
    # A space belongs to its members: "owner" made it and manages it alone.
    has_owner = False

    def start(self) -> None:
        from app.db import SessionLocal
        from app.models import MEMBER, OPERATOR, Account
        from app.security import hash_password
        from app.services import settings_service, teilen_store

        teilen_store.configure()
        self.ids: dict[str, int] = {}
        self.clients: list[Any] = []
        run = next(_names)
        with SessionLocal() as db:
            if db.query(Account).filter_by(role=OPERATOR).first() is None:
                db.add(Account(name=f"op{run}", role=OPERATOR, password_hash=hash_password("correct horse battery")))
            for role in ROLES:
                row = Account(name=f"teilen{run}{role}", display_name=f"{role.capitalize()} {run}",
                              email=f"{role}{run}@example.com", role=MEMBER,
                              password_hash=hash_password("correct horse battery"))
                db.add(row)
                db.commit()
                self.ids[role] = row.id
            settings_service.save(db, {"smtp_host": "smtp.example.com", "smtp_from": "canvas@example.com",
                                       "public_url": "https://canvas.example.com"})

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

    def account_id(self, role: str) -> Any:
        return self.ids[role]

    def address(self, role: str) -> str:
        from app.db import SessionLocal
        from app.models import Account

        with SessionLocal() as db:
            row = db.get(Account, self.ids[role])
            assert row is not None
            return row.email

    def thing(self) -> tuple[str, Any]:
        # A new space of the owner: it manages it alone; read, edit and manage are offered.
        made = self.client("owner").post("/api/spaces", json={"name": f"Studio {next(_names)}"})
        assert made.status_code == 201, made.text
        return "space", int(made.json()["id"])

    def sees(self, role: str, kind: str, thing_id: Any) -> bool:
        listed = self.client(role).get("/api/spaces")
        assert listed.status_code == 200, listed.text
        return int(thing_id) in {row["id"] for row in listed.json()}

    def guest_opens(self, url: str) -> bool:
        return False

    def allow_guest_links(self, allowed: bool) -> None:
        return None

    def switch_share_mail(self, role: str, on: bool) -> None:
        # The person's own switch under My account › Notifications: its preferences (``PUT /api/me/preferences``).
        answer = self.client(role).put("/api/me/preferences", json={"share_mail": on})
        assert answer.status_code == 200, answer.text
        assert answer.json()["share_mail"] is on

    def block(self, role: str) -> None:
        from app.db import SessionLocal
        from app.models import Account, utcnow

        with SessionLocal() as db:
            row = db.get(Account, self.ids[role])
            assert row is not None
            row.blocked_at = utcnow()
            db.commit()

    @contextmanager
    def store(self) -> Iterator[Any]:
        from app.db import SessionLocal
        from app.services.teilen_store import TeilenStore

        with SessionLocal() as db:
            yield TeilenStore(db, base="https://canvas.example.com")
