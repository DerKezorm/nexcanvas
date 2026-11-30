"""nexschluessel contract tests: nexcanvas' adapter (copied once from the module's template, now nexcanvas' file).

The contract tests in ``backend/tests/nexschluessel/`` run the module's routes (``/api/connections``) over nexcanvas'
real table ``api_tokens`` (``app.services.schluessel_store``) and present every key, old and new, to nexcanvas' own
route ``GET /api/v1/me``. The database is the one of the test session (``tests/conftest.py`` empties it before every
test). Keys are made at run time.
"""

from __future__ import annotations

import secrets
from datetime import timedelta
from typing import Any

from schluessel_contract import LegacyKey, StandardAdapter

TAB = {"X-Nexcanvas-Client": "tab-contract"}
NAMES = ("owner", "other", "operator")


class Adapter(StandardAdapter):
    package = "app.vendor.nexschluessel"
    prefix = "/api/connections"

    def start(self) -> None:
        """Three accounts with passwords and no second factor, each in a space of its own; API tokens and MCP keys
        switched on."""
        from app.db import SessionLocal
        from app.models import MEMBER, OPERATOR, Account
        from app.security import brake, hash_password
        from app.services import apitokens, settings_service, spaces

        brake.forget()
        apitokens.forget()
        self.ids: dict[str, int] = {}
        self.spaces: dict[str, int] = {}
        self.clients: dict[str, Any] = {}
        with SessionLocal() as db:
            for name in NAMES:
                row = Account(name=f"contract-{name}", display_name=f"Contract {name}",
                              role=OPERATOR if name == "operator" else MEMBER,
                              password_hash=hash_password(secrets.token_urlsafe(16)))
                db.add(row)
                db.flush()
                self.ids[name] = row.id
            db.commit()
            for name in NAMES:
                account = db.get(Account, self.ids[name])
                assert account is not None
                self.spaces[name] = spaces.create(db, account, f"Space of {name}").id
            # API tokens and, since the module mcp, MCP keys switched on (both are off on a new installation).
            settings_service.save(db, {"api_tokens_allowed": True, "mcp_enabled": True})

    def stop(self) -> None:
        for client in self.clients.values():
            client.close()

    def config(self) -> Any:
        from app.services.schluessel_store import CONFIG

        return CONFIG

    def client(self, role: str) -> Any:
        from fastapi.testclient import TestClient

        from app.db import SessionLocal
        from app.main import app
        from app.models import Account
        from app.security import SESSION_COOKIE, start_session

        if role not in self.clients:
            browser = TestClient(app, base_url="https://canvas.example.com", headers=TAB)
            if role != "anonymous":
                with SessionLocal() as db:
                    row = db.get(Account, self.ids[role])
                    assert row is not None
                    browser.cookies.set(SESSION_COOKIE, start_session(db, row, "127.0.0.1", "contract"))
            self.clients[role] = browser
        return self.clients[role]

    def legacy_keys(self) -> list[LegacyKey]:
        return [
            LegacyKey("API token for all spaces", "api", "nxa_", "read"),
        ]

    def make_legacy(self, spec: LegacyKey, *, account: str = "owner", expired: bool = False) -> str:
        """As 0.10.0 wrote them: ``apitokens.make``, for every space the account may read, running out after 90
        days."""
        from app.db import SessionLocal
        from app.models import Account, utcnow
        from app.services import apitokens

        with SessionLocal() as db:
            row = db.get(Account, self.ids[account])
            assert row is not None
            key, token = apitokens.make(db, row, spec.label, spec.right, None, 90)
            if expired:
                key.expires_at = utcnow() - timedelta(hours=1)
                db.commit()
        return token

    def probe(self, kind: str, secret: str) -> int:
        from app.security import brake
        from app.services import apitokens

        brake.forget()
        apitokens.forget()
        client = self.client("anonymous")
        headers = {"Authorization": f"Bearer {secret}"}
        if kind == "mcp":
            return client.post("/api/mcp", headers=headers,
                               json={"jsonrpc": "2.0", "id": 1, "method": "initialize"}).status_code
        return client.get("/api/v1/me", headers=headers).status_code

    def owe_factor(self) -> None:
        """The operator requires a second factor; the owner signs in with a password and has none. Its browser still
        reaches its keys (``deps.SETUP_ONLY_PREFIXES``): it may make them, they rest until the factor is there."""
        from app.db import SessionLocal
        from app.services import settings_service

        with SessionLocal() as db:
            settings_service.save(db, {"two_factor_required": True})

    def foreign_area(self) -> Any:
        return self.spaces["other"]
