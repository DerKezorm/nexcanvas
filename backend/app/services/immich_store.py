"""The shared module immich (``vendor/neximmich``) over nexcanvas' own tables and settings: "Aus Immich" beside
uploading a photo or file onto a board.

- **The operator's settings** are ``immich_allowed`` (off on a new server) and ``immich_address`` in the settings; the
  right per account is ``Account.immich_allowed`` (konten 1.3.0, on until the operator takes it).
- **A person's connection** lies in ``immich_links``, sealed with the server's key in a context of the account (a value
  sealed for one account never opens for another); it goes with its account.
- **What nexcanvas takes:** photos and videos, as the original, up to the operator's limit per file
  (``upload_max_mb``). The place is the board the page has open (``{"board_id"}``): a file taken goes the way of an
  upload (``POST /api/media``) into the board's space, with the same right (edit in the space), the same limit, the
  same handling (place and device taken out where the operator wants it, HEIC as WebP, the smaller copy of a large
  photo, the same bytes in a space kept once). The page puts the answer on the board as it puts an upload.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from dataclasses import asdict
from typing import Any

from fastapi import Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..errors import error
from ..models import OPERATOR, WRITE, Account, Board
from ..models_immich import ImmichLink
from ..security import decrypt_secret, encrypt_secret
from ..vendor import neximmich
from . import media_store, rights, settings_service

#: What nexcanvas takes from Immich: photos and videos, the original, no people.
CONFIG = neximmich.AppConfig(app_name="nexcanvas", accepts=("image", "video"), forms=("original",), people=False,
                             logger_name="nexcanvas.immich")


def configure() -> None:
    neximmich.configure(CONFIG)


def _context(account: Any) -> str:
    return f"immich|{int(account)}"


def _too_large(limit: int) -> Exception:
    return error("too_large", "The file is larger than allowed.", 413, max_mb=limit // (1024 * 1024))


class ImmichStore:
    """``neximmich.Store`` inside one session."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # --- The operator -------------------------------------------------------------------------------------------

    def settings(self) -> neximmich.Settings:
        values = settings_service.get_all(self.db)
        return neximmich.Settings(address=str(values.get("immich_address") or ""),
                                  allowed=bool(values.get("immich_allowed")))

    def save_settings(self, settings: neximmich.Settings) -> None:
        settings_service.save(self.db, {"immich_address": settings.address, "immich_allowed": settings.allowed},
                              commit=False)

    def allowed(self, account: Any) -> bool:
        return bool(self.db.scalar(select(Account.immich_allowed).where(Account.id == account)))

    # --- The person's connection ---------------------------------------------------------------------------------

    def link(self, account: Any) -> str | None:
        return self.db.scalar(select(ImmichLink.sealed).where(ImmichLink.account_id == account))

    def save_link(self, account: Any, sealed: str) -> None:
        row = self.db.get(ImmichLink, account)
        if row is None:
            self.db.add(ImmichLink(account_id=account, sealed=sealed))
        else:
            row.sealed = sealed
        self.db.flush()

    def remove_link(self, account: Any) -> None:
        self.db.execute(delete(ImmichLink).where(ImmichLink.account_id == account))

    def links(self) -> int:
        return int(self.db.scalar(select(func.count()).select_from(ImmichLink)) or 0)

    def seal(self, account: Any, text: str) -> str:
        return encrypt_secret(text, _context(account))

    def unseal(self, account: Any, sealed: str) -> str:
        return decrypt_secret(sealed, _context(account))

    def time_zone(self, account: Any) -> str:
        # nexcanvas keeps no time zone per account: the server's (``TZ`` of the container).
        return os.environ.get("TZ", "").strip().lstrip(":")

    # --- Taking a file ------------------------------------------------------------------------------------------------

    def limit(self, viewer: neximmich.Viewer) -> int | None:
        return media_store.max_bytes(self.db)

    def _board(self, viewer: neximmich.Viewer, target: dict[str, Any]) -> tuple[Account, Board]:
        """The account and the board it may change (edit in the board's space), as ``POST /api/media`` asks it of the
        space; the same 404 for a board it may not see as for one that is not there."""
        account = self.db.get(Account, viewer.id)
        if account is None:
            raise error("not_found", "Not found.", 404)
        try:
            board = rights.board_for(self.db, account, str(target.get("board_id") or "")[:24], WRITE)
        except rights.RightsError as exc:
            raise error(exc.code, exc.text, exc.status) from exc
        return account, board

    def admit(self, viewer: neximmich.Viewer, target: dict[str, Any], name: str, size: int | None) -> None:
        """Before anything is fetched: the checks of an upload (the right to change the board, the limit per file), so
        that nothing is loaded from Immich in vain."""
        self._board(viewer, target)
        limit = media_store.max_bytes(self.db)
        if size is not None and size > limit:
            raise _too_large(limit)

    def take(self, viewer: neximmich.Viewer, fetched: neximmich.Fetched, target: dict[str, Any]) -> dict[str, Any]:
        """The way of ``POST /api/media`` (``routers/media.py``) for a file at hand: into the space of the board, under
        Immich's name of the file. Answers what an upload answers (``MediaInfo`` of the page)."""
        account, board = self._board(viewer, target)
        space_id = board.space_id
        limit = media_store.max_bytes(self.db)
        # The read transaction ends before the file is written and kept (``finish`` commits in this session).
        self.db.rollback()
        received = media_store.temporary()
        size = 0
        try:
            with open(received, "wb") as handle:
                for chunk in fetched.chunks():
                    size += len(chunk)
                    if size > limit:
                        raise _too_large(limit)
                    handle.write(chunk)
                handle.flush()
                os.fsync(handle.fileno())
            if not size:
                raise error("empty", "The file is empty.")
            stored = media_store.finish(self.db, account, space_id, received, fetched.name)
        except media_store.MediaError as exc:
            raise error(exc.code, exc.text, exc.status, **exc.values()) from exc
        finally:
            received.unlink(missing_ok=True)
        return asdict(stored)

    def commit(self) -> None:
        self.db.commit()


def request_store(request: Request) -> Iterator[ImmichStore]:
    """The dependency of the module's routes: a store over a session of its own."""
    from ..db import SessionLocal

    with SessionLocal() as db:
        yield ImmichStore(db)


def viewer_of(account: Account, *, operator: bool = True) -> neximmich.Viewer:
    """Who asks. ``operator`` False keeps an operator out of the operator's card where nexcanvas keeps its settings
    closed (outside ``NEXCANVAS_OPERATOR_NETWORKS``), as ``deps.require_operator`` does."""
    return neximmich.Viewer(id=account.id, operator=operator and account.role == OPERATOR,
                            language=account.language or "")
