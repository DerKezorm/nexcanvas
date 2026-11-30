"""nexsicherung contract tests: nexcanvas' adapter (copied once from the module's template, now nexcanvas' file).

The contract tests in ``backend/tests/nexsicherung/`` run the module against nexcanvas' real hooks
(``app/services/backup_hooks.py``), its routes (``/api/server/storage`` and the old ``/api/backups``) and its data. The
database and data folder are the ones of the test session (``tests/conftest.py`` empties the database, the media and
the backups before every test). Content is a board in the operator's space with a photo in the media folder and a live
change that waits in ``board_updates`` (as an open board leaves it), so a backup must carry the live document too.
"""

from __future__ import annotations

import json
import os
import secrets
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sicherung_contract import StandardAdapter


class Adapter(StandardAdapter):
    package = "app.vendor.nexsicherung"
    prefix = "/api/server/storage"
    legacy_prefix = "/api/backups"
    legacy_header = "x-nexcanvas-password"
    # The old names stay FastAPI's own for the module's routes (nexcanvas publishes no description by default); the
    # old routes check a name against their pattern before the password, as 0.10.0 did (E55).
    operation_ids: dict[str, str] = {}  # noqa: RUF012 (the contract's base declares it so)
    summaries: dict[str, str] = {}  # noqa: RUF012
    schema_names: dict[str, str] = {}  # noqa: RUF012
    name_pattern = True
    openapi_path = "/api/openapi.json"

    def description(self) -> dict[str, Any]:
        """nexcanvas publishes its description only with NEXCANVAS_API_DOCS (off in the tests): its own, as FastAPI
        would serve it at /api/openapi.json."""
        from app.main import app

        found: dict[str, Any] = app.openapi()
        return found

    def start(self) -> None:
        from fastapi.testclient import TestClient

        from app.db import SessionLocal
        from app.main import app
        from app.models import MEMBER, OPERATOR
        from app.services import spaces
        from tests.conftest import TAB, make_account

        self._password = secrets.token_urlsafe(12)
        self._operator = make_account("olli", OPERATOR, password=self._password)
        self._member = make_account("mika", MEMBER, password=secrets.token_urlsafe(12))
        with SessionLocal() as db:
            self._space = spaces.create(db, self._operator, "Studio").id
        self._clients: list[Any] = []
        self._main = TestClient(app, base_url="http://testserver", headers=TAB)
        self._main.__enter__()

    def stop(self) -> None:
        for client in self._clients:
            client.close()
        self._main.__exit__(None, None, None)

    @property
    def password(self) -> str:
        return self._password

    def _client(self, account: Any) -> Any:
        from tests.conftest import new_client

        client = new_client(account)
        self._clients.append(client)
        return client

    def operator(self) -> Any:
        return self._client(self._operator)

    def member(self) -> Any:
        return self._client(self._member)

    def restart(self) -> None:
        """The next start: the database closed, the staged restore swapped in, the database opened and checked."""
        from app.db import engine, init_db
        from app.services import backups

        engine.dispose()
        backups.configure()
        backups.tidy_at_start()
        backups.apply_pending()
        init_db()

    def add_content(self, label: str) -> None:
        """A board with a photo (as an upload leaves it: the file in the media folder) and a note typed into the open
        board, which waits unfolded in ``board_updates`` as the live room stores it."""
        from pycrdt import Map, Text

        from app.db import SessionLocal
        from app.models import Account
        from app.services import backups
        from app.services import boards as boards_service

        root = backups.media_root()
        root.mkdir(parents=True, exist_ok=True)
        name = secrets.token_hex(8)
        (root / name).write_bytes(label.encode() * 50)
        with SessionLocal() as db:
            operator = db.get(Account, self._operator.id)
            assert operator is not None
            board = boards_service.create(db, operator, self._space, label)
            doc = boards_service.load(db, board)
            before = doc.get_state()
            item = secrets.token_hex(6)
            doc.get("items", type=Map)[item] = Map({"kind": "note", "x": 0, "y": 0, "w": 200, "h": 200, "z": 1})
            doc.get("texts", type=Map)[item] = Text(f"live {label}")
            boards_service.store_update(db, board.id, doc.get_update(before), operator.name, operator.id)

    def content(self) -> Any:
        from app.db import SessionLocal
        from app.models import Board
        from app.services import backup_hooks, backups
        from app.services import boards as boards_service
        from app.vendor.nexsicherung import tools

        with SessionLocal() as db:
            rows = db.query(Board).filter(Board.deleted_at.is_(None)).order_by(Board.title).all()
            boards = [(row.title, sorted(item.get("text", "") for item in
                                         boards_service.snapshot_of(boards_service.load(db, row))["items"]))
                      for row in rows]
        files = sorted((rel, tools.sha256_file(full)) for rel, full in backup_hooks.media_files(backups.media_root()))
        return {"boards": boards, "files": files}

    def legacy_archive(self) -> tuple[Path, Any]:
        """A backup as nexcanvas 0.10.0 made it (``services/backups.create`` before the module): the same members and
        manifest (its dataclass ``Manifest``: every field, in this order), version 0.10.0, the old name."""
        self.add_content("from the old version")
        held = self.content()
        from app.services import backup_hooks, backups

        folder = backups.folder()
        folder.mkdir(parents=True, exist_ok=True)
        moment = datetime(2026, 10, 1, 3, 0, 0, tzinfo=UTC)
        target = folder / f"nexcanvas-{moment.strftime('%Y-%m-%d-%H%M%S')}.zip"
        backup_hooks.write_archive(target, {"version": "0.10.0", "created": moment.isoformat(timespec="seconds"),
                                            "kind": "scheduled", "note": ""})
        with zipfile.ZipFile(target) as archive:
            manifest = json.loads(archive.read(backup_hooks.MANIFEST))
            members = [(info, archive.read(info)) for info in archive.infolist()
                       if info.filename != backup_hooks.MANIFEST]
        old = {key: manifest[key] for key in ("version", "created", "kind", "note", "boards", "files", "bytes", "media")}
        os.remove(target)
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
            for info, data in members:
                archive.writestr(info, data)
            archive.writestr(backup_hooks.MANIFEST, json.dumps(old, ensure_ascii=False))
        return target, held

    def settings_schedule(self) -> tuple[str, int]:
        found = self.operator().get("/api/settings").json()
        return found["backup_schedule"], found["backup_keep"]
