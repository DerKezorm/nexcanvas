"""nexverbinden contract tests: nexcanvas' adapter (copied once from the module's template, now nexcanvas' file).

The partner the tests play is nexnotes (V66): nexcanvas reads notes there (``notes.read``), nexnotes sees boards here
(``boards.read``, ``/api/v1/board-cards``, the spaces given). nexcanvas had no connection typed in by hand; the older
version had API tokens (``nxa_``), which keep working at ``/api/v1``. The database is the one of the test session
(``tests/conftest.py`` empties it before every test); ``folder`` is not needed.
"""

from __future__ import annotations

import secrets
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
from verbinden_contract import StandardAdapter

TAB = {"X-Nexcanvas-Client": "tab-connect00"}
NAMES = ("owner", "other", "operator")
#: The user names the contract tests know the accounts by (as its partner names them, ``Store.account_name``).
USER = {"owner": "kim", "other": "sam", "operator": "op"}
#: Their shown names (``display_name``), which the consent page shows with the user name (verbinden 0.1.8, V43).
SHOWN = {"owner": "Kim Example", "other": "Sam Example", "operator": "Op Example"}


class Adapter(StandardAdapter):
    package = "app.vendor.nexverbinden"
    partner = "nexnotes"
    base = "https://canvas.example.com"
    older_link = False
    shown_names = {"owner": SHOWN["owner"], "other": SHOWN["other"]}  # noqa: RUF012 (read only)

    def start(self, folder: Path, *, older: bool = False) -> None:
        """Three accounts, each with two spaces and a board in each (``owner`` has two areas to give); with ``older``
        an API token of ``owner`` as nexcanvas made them before, and API tokens switched on."""
        from app.db import SessionLocal
        from app.models import MEMBER, OPERATOR, Account
        from app.security import brake, hash_password
        from app.services import apitokens, boards, partners, settings_service, spaces
        from app.services.verbinden_store import VerbindenStore

        brake.forget()
        partners.forget()
        self.ids: dict[str, int] = {}
        self.spaces: dict[str, int] = {}
        self.clients: dict[str, TestClient] = {}
        with SessionLocal() as db:
            for name in NAMES:
                row = Account(name=USER[name], display_name=SHOWN[name],
                              role=OPERATOR if name == "operator" else MEMBER,
                              password_hash=hash_password(secrets.token_urlsafe(16)))
                db.add(row)
                db.commit()
                self.ids[name] = row.id
                for which in ("sketches", "plans"):
                    space = spaces.create(db, row, f"{which.title()} of {name}")
                    self.spaces[space.name] = space.id
                    boards.create(db, row, space.id, f"Board of {name} in {which}")
            if older:
                settings_service.save(db, {"api_tokens_allowed": True})
                owner = db.get(Account, self.ids["owner"])
                assert owner is not None
                _row, self.older_key = apitokens.make(db, owner, "Home Assistant", "read", days=90)
                self.older_key_path = "/api/v1/me"
        self._session = SessionLocal()
        self.store = VerbindenStore(self._session)
        # Every call of nexcanvas' ``on_disconnected``, heard before nexcanvas clears up (``disconnected()``).
        from app.services import verbinden_store

        self._ended: list[tuple[Any, str]] = []
        self._clear_up = verbinden_store.disconnected

        def heard(store: Any, account_id: Any, partner: str) -> None:
            self._ended.append((account_id, partner))
            self._clear_up(store, account_id, partner)

        verbinden_store.disconnected = heard  # type: ignore[assignment]

    def disconnected(self) -> list[tuple[Any, str]]:
        return list(self._ended)

    def stop(self) -> None:
        from app.services import verbinden_store

        if hasattr(self, "_clear_up"):
            verbinden_store.disconnected = self._clear_up  # type: ignore[assignment]
            del self._clear_up
        for client in self.clients.values():
            client.close()
        self.clients = {}
        self._session.close()

    def asgi(self) -> Any:
        from app.main import app

        return app

    def client(self, role: str | None) -> TestClient:
        from app.db import SessionLocal
        from app.main import app
        from app.models import Account
        from app.security import SESSION_COOKIE, start_session

        key = role or "anonymous"
        if key not in self.clients:
            browser = TestClient(app, base_url=self.base, headers=TAB if role else {})
            if role:
                with SessionLocal() as db:
                    row = db.get(Account, self.ids[role])
                    assert row is not None
                    browser.cookies.set(SESSION_COOKIE, start_session(db, row, "127.0.0.1", "contract"))
            self.clients[key] = browser
        return self.clients[key]

    def config(self) -> Any:
        from app.services.verbinden_store import CONFIG

        return CONFIG

    def account_id(self, role: str) -> Any:
        return self.ids[role]

    def _account(self, role: str, **values: Any) -> None:
        from app.db import SessionLocal
        from app.models import Account

        with SessionLocal() as db:
            row = db.get(Account, self.ids[role])
            assert row is not None
            for name, value in values.items():
                setattr(row, name, value)
            db.commit()
        self._session.expire_all()

    def block(self, role: str, blocked: bool = True) -> None:
        from app.models import utcnow

        self._account(role, blocked_at=utcnow() if blocked else None)

    def lock(self, role: str, locked: bool = True) -> None:
        """Since verbinden 0.2.1 (E41, BS5): the account locked after failed sign-ins (or the lock over)."""
        from datetime import timedelta

        from app.models import utcnow
        from app.security import LOCK_MINUTES

        self._account(role, locked_until=utcnow() + timedelta(minutes=LOCK_MINUTES) if locked else None,
                      failed_logins=0)

    def require_second_factor(self, role: str, required: bool = True) -> None:
        """Since verbinden 0.2.1 (E41): the operator requires a second factor, and ``role`` (a password account) has
        none yet; nexcanvas requires it of all accounts at once."""
        from app.db import SessionLocal
        from app.services import settings_service

        with SessionLocal() as db:
            settings_service.save(db, {"two_factor_required": required})
        self._session.expire_all()

    def probe(self, purpose: str) -> str | None:
        # A connection with "boards.read" opens the boards of the spaces given, nothing else.
        return "/api/v1/board-cards"

    def areas_seen(self, purpose: str, answer: Any) -> set[str]:
        # A board names its space by name only (V66); the tests' spaces have names of their own.
        return {str(self.spaces[board["space"]["name"]]) for board in answer["boards"] if board.get("space")}

    def boards(self, answer: Any) -> list[dict[str, Any]]:
        return list(answer["boards"])

    def everything(self) -> str:
        import sqlite3

        from app.db import engine

        path = engine.url.database
        assert path
        with sqlite3.connect(path) as db:
            return "\n".join(db.iterdump())

    def own_tables(self) -> dict[str, Any]:
        """The API tokens of before, row by row (nexcanvas had no connection typed in by hand)."""
        from sqlalchemy import select

        from app.db import SessionLocal
        from app.models import ApiToken

        with SessionLocal() as db:
            keys = [(row.id, row.account_id, row.token_hash, row.level, row.spaces, row.expires_at)
                    for row in db.scalars(select(ApiToken).order_by(ApiToken.id))]
        return {"api_tokens": keys}
