"""nexcanvas' side of the shared key module ``vendor/nexschluessel`` (plan "Einstellungen", Verbindungen 5 and 6,
Server › Verbindungen › Schnittstellen, Konten › API-Schlüssel aller Konten): its ``AppConfig`` and the ``Store`` over
the table ``api_tokens``, as nexcanvas 0.10.0 wrote it (``services/apitokens``).

⚠️ **No row moves, no key is hashed anew.** Every token nexcanvas ever handed out stays valid with its prefix
(``nxa_``), hash, level (``read``), spaces and end. The check of a token on use stays nexcanvas' own
(``apitokens.authenticate``: the spaces of the token, the blocked or deleted account, the second factor the operator
requires, the brake per minute), and ``/api/v1`` with it.

**Where MCP docks (phase C, module mcp):** a second ``KeyKind(id="mcp", prefix=…, areas=True, switch="mcp")`` in
``CONFIG.kinds``, the switch ``"mcp"`` in ``CONFIG.switches`` with its setting in ``SWITCHES``, ``programs=True`` and
``mcp_path`` once OAuth is there; ``KeyStore._kind_of`` and ``add_key`` then tell the kinds apart by a column of
``api_tokens`` (the table has none yet: every row is an API token). The cards ``ToolsCard`` and the MCP half of
``InterfacesCard`` follow from the config by themselves.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Account, ApiToken, Space
from ..security import account_out
from ..vendor.nexschluessel import ALL_AREAS, AppConfig, Area, Holder, Key, KeyChange, KeyKind, NewKey
from . import rights, settings_service

logger = logging.getLogger("nexcanvas.api")

#: nexcanvas' API tokens as the module knows them (checked against ``services/apitokens``: prefix ``nxa_`` with four
#: characters shown, reading only, the lifetimes 30/90/365/never with never at the start, 20 per account, limited to
#: spaces or all, the switch ``api_tokens_allowed``, the old code ``too_many_tokens``).
CONFIG = AppConfig(
    app_name="nexcanvas",
    kinds=(
        KeyKind(id="api", prefix="nxa_", rights=("read",), default_right="read", areas=True, default_days=None),
    ),
    switches=("api",),
    error_codes={"too_many_keys": "too_many_tokens"},
    # "API-Schlüssel aller Konten" names how many spaces a key is limited to, never which (as 0.10.0's table, E36).
    admin_extra=lambda _store, key: {"spaces": len(key.areas) if key.areas is not None else 0},
)

#: The operator's switches under nexcanvas' names (``api`` off on a new installation, as in 0.10.0).
SWITCHES = {"api": "api_tokens_allowed"}


def _aware(moment: datetime | None) -> datetime | None:
    if moment is None:
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def _kind_of(_row: ApiToken) -> str:
    """Every row is an API token; MCP keys come with phase C (see the module's docstring)."""
    return "api"


class KeyStore:
    """``nexschluessel.Store`` over ``api_tokens``, inside one session (one request)."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # --- reading -------------------------------------------------------------------------------------------------
    @staticmethod
    def _key(row: ApiToken) -> Key:
        return Key(
            id=row.id,
            account_id=row.account_id,
            kind=_kind_of(row),
            name=row.name,
            right="read",
            prefix=row.prefix,
            created_at=_aware(row.created_at),
            last_used_at=_aware(row.last_used_at),
            expires_at=_aware(row.expires_at),
            blocked_at=_aware(row.blocked_at),
            areas=[int(space) for space in row.spaces] if row.spaces is not None else None,
            options={},
            legacy=None,
            program=False,
        )

    def keys_of(self, account_id: int | str) -> list[Key]:
        rows = self.db.scalars(
            select(ApiToken).where(ApiToken.account_id == int(account_id)).order_by(ApiToken.id.desc())
        )
        return [self._key(row) for row in rows]

    def all_keys(self) -> list[Key]:
        rows = self.db.scalars(select(ApiToken).order_by(ApiToken.account_id, ApiToken.id))
        return [self._key(row) for row in rows]

    def _row(self, key_id: int | str) -> ApiToken | None:
        try:
            return self.db.get(ApiToken, int(key_id))
        except (TypeError, ValueError):
            return None

    def key(self, key_id: int | str) -> Key | None:
        row = self._row(key_id)
        return self._key(row) if row is not None else None

    def key_by_hash(self, token_hash: str) -> Key | None:
        row = self.db.scalar(select(ApiToken).where(ApiToken.token_hash == token_hash))
        return self._key(row) if row is not None else None

    # --- writing -------------------------------------------------------------------------------------------------
    def add_key(self, new: NewKey) -> Key:
        """As ``apitokens.make`` wrote a token: the same columns, the spaces sorted."""
        row = ApiToken(
            account_id=int(new.account_id),
            name=new.name,
            level="read",
            token_hash=new.token_hash,
            prefix=new.prefix,
            created_at=new.created_at,
            expires_at=new.expires_at,
            spaces=sorted({int(area) for area in new.areas}) if new.areas else None,
        )
        self.db.add(row)
        self.db.flush()
        # The token's number only: never a piece of the secret.
        logger.info("API token made token_id=%s spaces=%s", row.id, "all" if row.spaces is None else len(row.spaces))
        return self._key(row)

    def change_key(self, key_id: int | str, change: KeyChange) -> Key:
        row = self._row(key_id)
        if row is None:
            raise LookupError(key_id)
        if change.name is not None:
            row.name = change.name
        if change.areas is not None:
            row.spaces = None if change.areas == ALL_AREAS else sorted({int(area) for area in change.areas})
        self.db.flush()
        return self._key(row)

    def remove_key(self, key_id: int | str) -> None:
        row = self._row(key_id)
        if row is not None:
            self.db.delete(row)
            self.db.flush()
            logger.info("API token deleted token_id=%s", row.id)

    def set_blocked(self, key_id: int | str, when: datetime | None) -> None:
        row = self._row(key_id)
        if row is not None:
            row.blocked_at = when
            self.db.flush()
            logger.info("API token %s by the operator token_id=%s", "blocked" if when else "unblocked", row.id)

    def touch(self, key_id: int | str, when: datetime) -> None:
        row = self._row(key_id)
        if row is not None:
            row.last_used_at = when
            self.db.flush()

    # --- the account ---------------------------------------------------------------------------------------------
    def holder(self, account_id: int | str) -> Holder | None:
        row = self.db.get(Account, int(account_id))
        if row is None:
            return None
        return Holder(id=row.id, name=row.name, display_name=row.display_name or "", out=account_out(row))

    def areas_of(self, account_id: int | str, kind: str) -> list[Area]:
        """The spaces the account may read, by name: what a token may be limited to (as 0.10.0's ``make``)."""
        account = self.db.get(Account, int(account_id))
        if account is None or kind != "api":
            return []
        readable = rights.readable_ids(self.db, account)
        if not readable:
            return []
        rows = self.db.scalars(select(Space).where(Space.id.in_(readable)).order_by(Space.name, Space.id))
        return [Area(row.id, row.name) for row in rows]

    def keys_wait(self, account_id: int | str) -> bool:
        """nexcanvas' own rule (``totp.factor_missing``): the operator requires a second factor and this account has
        none of its own; a provider's check of a session does not count for a token."""
        from . import totp

        account = self.db.get(Account, int(account_id))
        return account is not None and totp.factor_missing(self.db, account)

    def switch(self, name: str) -> bool:
        return bool(settings_service.get(self.db, SWITCHES[name]))

    def set_switch(self, name: str, on: bool) -> None:
        settings_service.save(self.db, {SWITCHES[name]: bool(on)}, commit=False)

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()
