"""nexcanvas' side of the shared module mcp (``vendor/nexmcp`` 1.1.5): its ``Store`` over the tables of
``models_mcp`` (``mcp_keys`` for MCP keys and connected programs, ``mcp_clients``, ``mcp_codes``, ``mcp_spent``,
``mcp_tool_rights``, ``mcp_requests``). One class for both modules: it is the ``KeyStore`` of ``schluessel`` too
(``services/schluessel_store.py``), so the card "KI-Werkzeuge (MCP)" and ``/api/mcp`` see the same keys.

A key is checked by the key module (``nexschluessel.authenticate`` with the kind ``mcp``: prefix ``nxm_``, hash,
blocked, run out, the account blocked or deleted, the second factor the operator requires). An API token (``nxa_``)
never opens ``/api/mcp``. nexcanvas has no "KI erlaubt" per account (MCP decision 10 names four other apps): every
account may.

Tables, names and logic follow the module's template (``tests-fuer-apps/reference``) as nextasks has them.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, func, select, update

from ..models import OPERATOR, Account
from ..models_mcp import McpClient, McpCode, McpKey, McpRequest, McpSpent, McpToolRight
from ..security import account_out
from ..vendor import nexschluessel
from ..vendor.nexmcp import Caller, Client, Code, Grant, Program
from ..vendor.nexmcp import Request as McpCall
from ..vendor.nexschluessel import Holder, Key
from . import settings_service
from .schluessel_store import CONFIG, KeyStore, mcp_id, split

#: The settings of nexmcp under nexcanvas' names (``programs``, ``max_level``, ``blocked_tools``).
MCP_SETTINGS = {"programs": "mcp_programs", "max_level": "mcp_max_level", "blocked_tools": "mcp_blocked_tools"}


def _aware(moment: datetime | None) -> datetime | None:
    if moment is None:
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


class McpStore(KeyStore):
    """``nexmcp.Store`` (and ``nexschluessel.Store``) inside one session (one request)."""

    # --- who calls /api/mcp ---------------------------------------------------------------------------------------

    def _caller(self, key: Key, holder: Holder) -> Caller:
        row = self.db.get(Account, int(key.account_id))
        return Caller(
            key_id=key.id,
            key_name=key.name or "",
            account_id=key.account_id,
            account_name=holder.name,
            level=key.right,
            areas=key.areas,
            options={},
            rights=self.key_rights(key.id),
            program=key.program,
            admin=row is not None and row.role == OPERATOR,
            ai_allowed=True,
        )

    def caller(self, token: str) -> Caller | None:
        """An MCP key or a program's access token, by the key module's check."""
        try:
            found = nexschluessel.authenticate(self, CONFIG, token, ("mcp",))
        except nexschluessel.KeyRefused:
            return None
        return self._caller(found.key, found.holder)

    def caller_of_key(self, key_id: Any) -> Caller | None:
        key = self.key(key_id)
        if key is None or key.kind != "mcp" or key.blocked_at is not None:
            return None
        if not key.program and nexschluessel.keys.expired(key, datetime.now(UTC)):
            return None
        holder = self.holder(key.account_id)
        if holder is None or holder.out or not self.account_may(key.account_id):
            return None
        return self._caller(key, holder)

    def count_keys(self, account_id: Any) -> int:
        return self.count_mcp_keys(account_id)

    def account_may(self, account_id: Any) -> bool:
        row = self.db.get(Account, int(account_id))
        return row is not None and not account_out(row) and not self.keys_wait(account_id)

    def ai_allowed(self, account_id: Any) -> bool:
        """nexcanvas has no "KI erlaubt" per account (as nexnotes)."""
        return True

    def key_areas(self, account_id: Any) -> list[dict[str, Any]]:
        return [{"id": area.id, "name": area.name} for area in self.areas_of(int(account_id), "mcp")]

    # --- settings -------------------------------------------------------------------------------------------------

    def mcp_on(self) -> bool:
        return self.switch("mcp")

    def setting(self, name: str) -> Any:
        return settings_service.get(self.db, MCP_SETTINGS[name])

    def set_setting(self, name: str, value: Any) -> None:
        settings_service.save(self.db, {MCP_SETTINGS[name]: value}, commit=False)

    def key_rights(self, key_id: Any) -> dict[str, str]:
        found = split(key_id)
        if found is None or found[0] != "mcp":
            return {}
        rows = self.db.scalars(select(McpToolRight).where(McpToolRight.key_id == found[1]))
        return {row.tool: row.value for row in rows}

    def set_key_rights(self, key_id: Any, rights: dict[str, str]) -> None:
        found = split(key_id)
        if found is None or found[0] != "mcp":
            return
        self.db.execute(delete(McpToolRight).where(McpToolRight.key_id == found[1]))
        for tool, value in rights.items():
            self.db.add(McpToolRight(key_id=found[1], tool=tool, value=value))
        self.db.flush()

    # --- programs (OAuth) -----------------------------------------------------------------------------------------

    def _client(self, row: McpClient) -> Client:
        in_use = self.db.scalar(select(McpKey.id).where(McpKey.client_id == row.id).limit(1)) is not None
        return Client(id=row.id, name=row.name, redirect_uris=tuple(row.redirect_uris or ()),
                      created_at=_aware(row.created_at) or datetime.now(UTC), last_used_at=_aware(row.last_used_at),
                      in_use=in_use)

    def add_client(self, client: Client) -> None:
        self.db.add(McpClient(id=client.id, name=client.name, redirect_uris=list(client.redirect_uris),
                              created_at=client.created_at))
        self.db.flush()

    def client(self, client_id: str) -> Client | None:
        row = self.db.get(McpClient, client_id) if client_id and len(client_id) <= 64 else None
        return self._client(row) if row is not None else None

    def clients(self) -> list[Client]:
        return [self._client(row) for row in self.db.scalars(select(McpClient))]

    def remove_client(self, client_id: str) -> None:
        self.db.execute(delete(McpClient).where(McpClient.id == client_id))
        self.db.flush()

    def touch_client(self, client_id: str, when: datetime) -> None:
        self.db.execute(update(McpClient).where(McpClient.id == client_id).values(last_used_at=when))

    def add_code(self, code: Code) -> None:
        self.db.add(McpCode(code_hash=code.code_hash, client_id=code.client_id, account_id=int(code.account_id),
                            redirect_uri=code.redirect_uri, challenge=code.challenge, level=code.level,
                            spaces=[int(area) for area in code.areas] if code.areas is not None else None,
                            extras=dict(code.options), expires_at=code.expires_at, resource=code.resource))
        # Codes nobody traded go with time.
        self.db.execute(delete(McpCode).where(McpCode.expires_at <= datetime.now(UTC)))
        self.db.flush()

    def take_code(self, code_hash: str) -> Code | None:
        row = self.db.get(McpCode, code_hash)
        if row is None:
            return None
        found = Code(code_hash=row.code_hash, client_id=row.client_id, account_id=row.account_id,
                     redirect_uri=row.redirect_uri, challenge=row.challenge, level=row.level, areas=row.spaces,
                     options=dict(row.extras or {}), expires_at=_aware(row.expires_at) or datetime.now(UTC),
                     resource=row.resource or "")
        # Taken away first: a code is traded once, even when two requests bring it at the same moment.
        gone = self.db.execute(delete(McpCode).where(McpCode.code_hash == code_hash)).rowcount
        self.db.commit()
        return found if gone == 1 else None

    def has_program(self, account_id: Any, client_id: str) -> bool:
        return self.db.scalar(select(McpKey.id).where(McpKey.account_id == int(account_id),
                                                       McpKey.client_id == client_id).limit(1)) is not None

    def program_signed_in(self, account_id: Any, client: Client, *, level: str, areas: Any, options: dict,
                          grant: Grant, now: datetime) -> Any:
        row = self.db.scalar(select(McpKey).where(McpKey.account_id == int(account_id),
                                                  McpKey.client_id == client.id))
        if row is None:
            row = McpKey(account_id=int(account_id), name=client.name[:200], client_id=client.id, created_at=now,
                         level=level, token_hash=grant.access_hash, prefix=grant.access_prefix)
            self.db.add(row)
        row.level = level
        row.spaces = None if areas is None else sorted({int(area) for area in areas})
        row.token_hash = grant.access_hash
        row.prefix = grant.access_prefix
        row.expires_at = grant.access_expires
        row.refresh_hash = grant.refresh_hash
        row.signed_in_at = now
        row.refreshed_at = now
        self.db.flush()
        return mcp_id(row.id)

    @staticmethod
    def _program(row: McpKey | None) -> Program | None:
        if row is None or row.client_id is None:
            return None
        signed = _aware(row.signed_in_at) or _aware(row.created_at) or datetime.now(UTC)
        return Program(key_id=mcp_id(row.id), account_id=row.account_id, client_id=row.client_id,
                       signed_in_at=signed, refreshed_at=_aware(row.refreshed_at) or signed)

    def program_by_refresh(self, refresh_hash: str) -> Program | None:
        return self._program(self.db.scalar(select(McpKey).where(McpKey.refresh_hash == refresh_hash,
                                                                  McpKey.client_id.is_not(None),
                                                                  McpKey.blocked_at.is_(None))))

    def program_of_token(self, token_hash: str) -> Program | None:
        return self._program(self.db.scalar(select(McpKey).where(
            McpKey.client_id.is_not(None), (McpKey.refresh_hash == token_hash) | (McpKey.token_hash == token_hash))))

    def program_refreshed(self, key_id: Any, grant: Grant, now: datetime) -> None:
        row = self._row(key_id)
        if isinstance(row, McpKey):
            row.token_hash = grant.access_hash
            row.prefix = grant.access_prefix
            row.expires_at = grant.access_expires
            row.refresh_hash = grant.refresh_hash
            row.refreshed_at = now
            self.db.flush()

    def spend(self, key_id: Any, token_hash: str, keep: int) -> None:
        found = split(key_id)
        if found is None or found[0] != "mcp":
            return
        number = found[1]
        self.db.merge(McpSpent(token_hash=token_hash, key_id=number, spent_at=datetime.now(UTC)))
        self.db.flush()
        kept = self.db.scalars(select(McpSpent.token_hash).where(McpSpent.key_id == number)
                               .order_by(McpSpent.spent_at.desc(), McpSpent.token_hash).limit(keep)).all()
        self.db.execute(delete(McpSpent).where(McpSpent.key_id == number, McpSpent.token_hash.not_in(kept)))

    def spent_by(self, token_hash: str) -> Any:
        row = self.db.get(McpSpent, token_hash)
        return None if row is None else mcp_id(row.key_id)

    def end_program(self, key_id: Any) -> None:
        found = split(key_id)
        if found is None or found[0] != "mcp":
            return
        self.end_mcp_key(found[1])

    # --- requests -------------------------------------------------------------------------------------------------

    @staticmethod
    def _request(row: McpRequest | None) -> McpCall | None:
        if row is None:
            return None
        return McpCall(
            id=row.id, account_id=row.account_id, key_id=row.key_id, key_name=row.key_name, tool=row.tool,
            arguments=row.arguments, digest=row.digest, status=row.status,
            created_at=_aware(row.created_at) or datetime.now(UTC),
            expires_at=_aware(row.expires_at) or datetime.now(UTC), decided_at=_aware(row.decided_at),
            decided_by=row.decided_by or "", result=row.result, summary=row.summary or "",
            dangerous=bool(row.dangerous),
        )

    def add_request(self, request: McpCall) -> McpCall:
        row = McpRequest(account_id=int(request.account_id), key_id=str(request.key_id),
                         key_name=(request.key_name or "")[:200], tool=request.tool, arguments=request.arguments,
                         digest=request.digest, status=request.status, created_at=request.created_at,
                         expires_at=request.expires_at, summary=(request.summary or "")[:500],
                         dangerous=request.dangerous)
        self.db.add(row)
        self.db.flush()
        made = self._request(row)
        assert made is not None
        return made

    def request(self, request_id: Any) -> McpCall | None:
        try:
            number = int(request_id)
        except (TypeError, ValueError):
            return None
        return self._request(self.db.get(McpRequest, number))

    def requests_of(self, account_id: Any) -> list[McpCall]:
        rows = self.db.scalars(select(McpRequest).where(McpRequest.account_id == int(account_id))
                               .order_by(McpRequest.id.desc()))
        return [found for row in rows if (found := self._request(row)) is not None]

    def count_waiting(self, account_id: Any, key_id: Any = None) -> int:
        query = select(func.count()).select_from(McpRequest).where(McpRequest.account_id == int(account_id),
                                                                    McpRequest.status == "waiting")
        if key_id is not None:
            query = query.where(McpRequest.key_id == str(key_id))
        return int(self.db.scalar(query) or 0)

    def claim(self, request_id: Any, status: str, *, now: datetime, by: str = "") -> bool:
        changed = self.db.execute(update(McpRequest).where(McpRequest.id == int(request_id),
                                                           McpRequest.status == "waiting")
                                  .values(status=status, decided_at=now, decided_by=by[:200]))
        return int(changed.rowcount or 0) == 1

    def finish(self, request_id: Any, status: str, result: str | None, now: datetime) -> None:
        self.db.execute(update(McpRequest).where(McpRequest.id == int(request_id))
                        .values(status=status, result=result, decided_at=now))

    def expire(self, now: datetime) -> int:
        changed = self.db.execute(update(McpRequest).where(McpRequest.status == "waiting",
                                                           McpRequest.expires_at <= now)
                                  .values(status="expired", decided_at=now))
        return int(changed.rowcount or 0)
