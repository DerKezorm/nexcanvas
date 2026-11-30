"""nexcanvas' side of the shared key module ``vendor/nexschluessel`` (plan "Einstellungen", Verbindungen 5 and 6,
Server › Verbindungen › Schnittstellen, Konten › API-Schlüssel aller Konten): its ``AppConfig`` and the ``Store`` over
the table ``api_tokens``, as nexcanvas 0.10.0 wrote it (``services/apitokens``), and over ``mcp_keys`` (``models_mcp``,
new with the module mcp).

⚠️ **No row moves, no key is hashed anew.** Every token nexcanvas ever handed out stays valid with its prefix
(``nxa_``), hash, level (``read``), spaces and end, and keeps its number as its id. The check of a token on use stays
nexcanvas' own (``apitokens.authenticate``: the spaces of the token, the blocked or deleted account, the second factor
the operator requires, the brake per minute), and ``/api/v1`` with it.

**MCP keys** (``nxm_``, the kind ``mcp``, module mcp 1.1.5) stand in ``mcp_keys``: made by hand under My account ›
Connections › KI-Werkzeuge (MCP), or a program's after the account's consent (OAuth). Their ids are ``mcp-<number>``,
so the module's routes tell the two tables apart (as nextasks). An API token never opens ``/api/mcp`` (nexcanvas never
had the extra ``mcp``). The switch "MCP-Zugang" is ``mcp_enabled``, off on every installation (MCP decision 5:
nexcanvas had no MCP before). The module mcp's own methods of the store are in ``services/mcp_store.py``.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..models import Account, ApiToken, Space
from ..models_mcp import McpKey, McpSpent, McpToolRight
from ..security import account_out
from ..vendor.nexschluessel import ALL_AREAS, AppConfig, Area, Holder, Key, KeyChange, KeyKind, NewKey
from . import rights, settings_service

logger = logging.getLogger("nexcanvas.api")

#: nexcanvas' API tokens as the module knows them (checked against ``services/apitokens``: prefix ``nxa_`` with four
#: characters shown, reading only, the lifetimes 30/90/365/never with never at the start, 20 per account, limited to
#: spaces or all, the switch ``api_tokens_allowed``, the old code ``too_many_tokens``).
#: An MCP key made by hand, and a program's access token: the same prefix, so one check knows both.
MCP_PREFIX = "nxm_"
#: A program's refresh token and the code of a consent.
REFRESH_PREFIX = "nxmr_"
CODE_PREFIX = "nxmc_"
#: The id of an MCP key in the module's routes: ``mcp-12``.
MCP_ID = "mcp-"

CONFIG = AppConfig(
    app_name="nexcanvas",
    kinds=(
        KeyKind(id="api", prefix="nxa_", rights=("read",), default_right="read", areas=True, default_days=None),
        # Made by hand (MCP decision 6) or by a program's consent: read or write (the levels of nexnotes), spaces as
        # API tokens; connected programs count toward the 20 keys of the kind.
        KeyKind(id="mcp", prefix=MCP_PREFIX, areas=True, switch="mcp", programs_count=True),
    ),
    switches=("api", "mcp"),
    programs=True,
    mcp_path="/api/mcp",
    # API tokens keep their numbers, MCP keys are "mcp-<number>".
    key_id=str,
    error_codes={"too_many_keys": "too_many_tokens"},
    # "API-Schlüssel aller Konten" names how many spaces a key is limited to, never which (as 0.10.0's table, E36).
    admin_extra=lambda _store, key: {"spaces": len(key.areas) if key.areas is not None else 0},
)

#: The operator's switches under nexcanvas' names (``api`` off on a new installation, as in 0.10.0; ``mcp`` off on
#: every installation, MCP decision 5).
SWITCHES = {"api": "api_tokens_allowed", "mcp": "mcp_enabled"}


def split(key_id: Any) -> tuple[str, int] | None:
    """``12`` or ``"12"``: the API token 12; ``"mcp-12"``: the MCP key 12; anything else: none."""
    if isinstance(key_id, int) and not isinstance(key_id, bool):
        return "api", key_id
    text = str(key_id)
    if text.isdigit() and len(text) <= 18:
        return "api", int(text)
    number = text[len(MCP_ID):]
    if text.startswith(MCP_ID) and number.isdigit() and len(number) <= 18:
        return "mcp", int(number)
    return None


def mcp_id(number: int) -> str:
    return f"{MCP_ID}{number}"


def _aware(moment: datetime | None) -> datetime | None:
    if moment is None:
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


class KeyStore:
    """``nexschluessel.Store`` over ``api_tokens`` and ``mcp_keys``, inside one session (one request)."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # --- reading -------------------------------------------------------------------------------------------------
    @staticmethod
    def _key(row: ApiToken) -> Key:
        return Key(
            id=row.id,
            account_id=row.account_id,
            kind="api",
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

    @staticmethod
    def _mcp(row: McpKey) -> Key:
        return Key(
            id=mcp_id(row.id),
            account_id=row.account_id,
            kind="mcp",
            name=row.name,
            right=row.level,
            prefix=row.prefix,
            created_at=_aware(row.created_at),
            last_used_at=_aware(row.last_used_at),
            expires_at=_aware(row.expires_at),
            blocked_at=_aware(row.blocked_at),
            areas=[int(space) for space in row.spaces] if row.spaces is not None else None,
            options={},
            legacy=None,
            program=row.client_id is not None,
        )

    def _as_key(self, row: ApiToken | McpKey) -> Key:
        return self._key(row) if isinstance(row, ApiToken) else self._mcp(row)

    def keys_of(self, account_id: int | str) -> list[Key]:
        """The account's API tokens (newest first, as before), then its MCP keys and programs (newest first)."""
        tokens = self.db.scalars(
            select(ApiToken).where(ApiToken.account_id == int(account_id)).order_by(ApiToken.id.desc())
        )
        mcp = self.db.scalars(select(McpKey).where(McpKey.account_id == int(account_id)).order_by(McpKey.id.desc()))
        return [self._key(row) for row in tokens] + [self._mcp(row) for row in mcp]

    def all_keys(self) -> list[Key]:
        rows = self.db.scalars(select(ApiToken).order_by(ApiToken.account_id, ApiToken.id))
        mcp = self.db.scalars(select(McpKey).order_by(McpKey.account_id, McpKey.id))
        return [self._key(row) for row in rows] + [self._mcp(row) for row in mcp]

    def _row(self, key_id: Any) -> ApiToken | McpKey | None:
        found = split(key_id)
        if found is None:
            return None
        kind, number = found
        return self.db.get(ApiToken if kind == "api" else McpKey, number)

    def key(self, key_id: Any) -> Key | None:
        row = self._row(key_id)
        return self._as_key(row) if row is not None else None

    def key_by_hash(self, token_hash: str) -> Key | None:
        row = self.db.scalar(select(ApiToken).where(ApiToken.token_hash == token_hash))
        if row is not None:
            return self._key(row)
        other = self.db.scalar(select(McpKey).where(McpKey.token_hash == token_hash))
        return self._mcp(other) if other is not None else None

    # --- writing -------------------------------------------------------------------------------------------------
    def add_key(self, new: NewKey) -> Key:
        """As ``apitokens.make`` wrote a token: the same columns, the spaces sorted; an MCP key into ``mcp_keys``."""
        if new.kind == "mcp":
            made = McpKey(
                account_id=int(new.account_id),
                name=new.name,
                level=new.right,
                token_hash=new.token_hash,
                prefix=new.prefix,
                created_at=new.created_at,
                expires_at=new.expires_at,
                spaces=sorted({int(area) for area in new.areas}) if new.areas is not None else None,
            )
            self.db.add(made)
            self.db.flush()
            logger.info("MCP key made key_id=%s spaces=%s", made.id, "all" if made.spaces is None else len(made.spaces))
            return self._mcp(made)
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

    def change_key(self, key_id: Any, change: KeyChange) -> Key:
        row = self._row(key_id)
        if row is None:
            raise LookupError(key_id)
        if change.name is not None:
            row.name = change.name
        if change.right is not None and isinstance(row, McpKey):
            row.level = change.right
        if change.areas is not None:
            row.spaces = None if change.areas == ALL_AREAS else sorted({int(area) for area in change.areas})
        self.db.flush()
        return self._as_key(row)

    def remove_key(self, key_id: Any) -> None:
        row = self._row(key_id)
        if isinstance(row, McpKey):
            self.end_mcp_key(row.id)
            logger.info("MCP key deleted key_id=%s", row.id)
        elif row is not None:
            self.db.delete(row)
            self.db.flush()
            logger.info("API token deleted token_id=%s", row.id)

    def end_mcp_key(self, number: int) -> None:
        """An MCP key or a program's key is gone with what it spent and its rights per tool; what it wrote stays, and
        so do its requests (they tell what was asked)."""
        self.db.execute(delete(McpSpent).where(McpSpent.key_id == number))
        self.db.execute(delete(McpToolRight).where(McpToolRight.key_id == number))
        self.db.execute(delete(McpKey).where(McpKey.id == number))
        self.db.flush()

    def end_programs_of(self, account_id: int | str) -> int:
        """Blocking or deleting an account disconnects its programs, as its sessions (E42); its MCP keys made by hand
        rest instead, like its API tokens (E41: they work again after unblocking)."""
        numbers = list(self.db.scalars(select(McpKey.id).where(McpKey.account_id == int(account_id),
                                                               McpKey.client_id.is_not(None))))
        for number in numbers:
            self.end_mcp_key(number)
        return len(numbers)

    def end_mcp_keys_of(self, account_id: int | str) -> int:
        """Every MCP key and program of the account (removing every access, deleting the account for good)."""
        numbers = list(self.db.scalars(select(McpKey.id).where(McpKey.account_id == int(account_id))))
        for number in numbers:
            self.end_mcp_key(number)
        return len(numbers)

    def count_mcp_keys(self, account_id: int | str) -> int:
        return int(self.db.scalar(select(func.count()).select_from(McpKey)
                                  .where(McpKey.account_id == int(account_id))) or 0)

    def set_blocked(self, key_id: Any, when: datetime | None) -> None:
        row = self._row(key_id)
        if row is not None:
            row.blocked_at = when
            self.db.flush()
            what = "MCP key" if isinstance(row, McpKey) else "API token"
            logger.info("%s %s by the operator token_id=%s", what, "blocked" if when else "unblocked", row.id)

    def touch(self, key_id: Any, when: datetime) -> None:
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
        """The spaces a key of this account may be limited to, by name, for both kinds alike: never by the operator's
        powers, since a key sees only what its account sees as a member (FRAGEN M5, C6; as nexlore and nextasks). The
        old way of 0.10.0 (``/api/api-tokens``) keeps its own check."""
        account = self.db.get(Account, int(account_id))
        if account is None or kind not in ("api", "mcp"):
            return []
        self.db.expunge(account)
        account.via_key = True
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
