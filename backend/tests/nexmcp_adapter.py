"""nexmcp contract tests: nexcanvas' adapter (from the module's ``tests-fuer-apps/adapter_template.py``, now nexcanvas'
file).

The app as in production: MCP keys and programs in ``mcp_keys`` through the key module (``/api/connections``), the
module's routes (``routers/mcp.py``), the tools of ``services/mcp.py`` over ``services/mcp_tools.py`` (the same rights
as the interface). nexcanvas had no MCP before (``legacy_keys`` empty, no program), no "KI erlaubt" per account, MCP off
on every installation. The database is the test session's (``tests/conftest.py`` empties it before every test);
``start_older`` is the same start, since a database of 0.10.0 has nothing of MCP.
"""

from __future__ import annotations

import secrets
from typing import Any

from mcp_contract import LegacyKey, LegacyProgram, StandardAdapter

TAB = {"X-Nexcanvas-Client": "tab-contract"}
NAMES = ("owner", "other", "operator")


class Adapter(StandardAdapter):
    package = "app.vendor.nexmcp"
    keys_prefix = "/api/connections"
    prefix = "/api/connections/mcp"
    has_ai = False
    older_had_mcp_on = False

    def start(self) -> None:
        """Three accounts with passwords and no second factor, each in a space of its own with a board; the owner has
        a second board (the dangerous call trashes it)."""
        from app.db import SessionLocal
        from app.models import MEMBER, OPERATOR, Account
        from app.security import brake, hash_password
        from app.services import apitokens, boards, mcp, spaces

        brake.forget()
        apitokens.forget()
        self.ids: dict[str, int] = {}
        self.spaces: dict[str, int] = {}
        self.boards: dict[str, str] = {}
        self._clients: dict[str, Any] = {}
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
                self.boards[name] = boards.create(db, account, self.spaces[name], f"Plan of {name}").id
            owner = db.get(Account, self.ids["owner"])
            assert owner is not None
            self.boards["old"] = boards.create(db, owner, self.spaces["owner"], "Old plan").id
        # Every call of the app's hook "a program waits" (MCP 14), recorded and passed on to nexcanvas' way (mail).
        self._notify = mcp.notify
        self._notified: list[tuple[str, Any]] = []

        def recorded(event: str, request: Any) -> None:
            self._notified.append((event, request.id))
            self._notify(event, request)

        mcp.notify = recorded

    def start_older(self) -> None:
        # A database of 0.10.0 has no MCP at all: nothing to write before the start.
        self.start()

    def stop(self) -> None:
        from app.services import mcp

        mcp.notify = self._notify
        for client in self._clients.values():
            client.close()

    def client(self, role: str) -> Any:
        from fastapi.testclient import TestClient

        from app.db import SessionLocal
        from app.main import app
        from app.models import Account
        from app.security import SESSION_COOKIE, start_session

        if role not in self._clients:
            browser = TestClient(app, base_url="https://canvas.example.com", headers=TAB)
            if role != "anonymous":
                with SessionLocal() as db:
                    row = db.get(Account, self.ids[role])
                    assert row is not None
                    browser.cookies.set(SESSION_COOKIE, start_session(db, row, "127.0.0.1", "contract"))
            self._clients[role] = browser
        return self._clients[role]

    def config(self) -> Any:
        from app.services import mcp

        return mcp.CONFIG

    def keys_config(self) -> Any:
        from app.services.schluessel_store import CONFIG

        return CONFIG

    def read_call(self) -> tuple[str, dict[str, Any]]:
        return "read_board", {"board_id": self.boards["owner"]}

    def change_call(self) -> tuple[str, dict[str, Any]]:
        return "rename_board", {"board_id": self.boards["owner"], "title": "From the program"}

    def foreign_call(self) -> tuple[str, dict[str, Any]]:
        return "read_board", {"board_id": self.boards["other"]}

    def dangerous_call(self) -> tuple[str, dict[str, Any]] | None:
        return "trash_board", {"board_id": self.boards["old"]}

    def change_arguments(self, request_id: Any, arguments: str) -> None:
        from app.db import SessionLocal
        from app.models_mcp import McpRequest

        with SessionLocal() as db:
            row = db.get(McpRequest, int(request_id))
            assert row is not None
            row.arguments = arguments
            db.commit()

    def notified(self) -> list[tuple[str, Any]]:
        return list(self._notified)

    def legacy_keys(self) -> list[LegacyKey]:
        return []

    def legacy_program(self) -> LegacyProgram | None:
        return None


__all__ = ["Adapter", "LegacyKey", "LegacyProgram"]
