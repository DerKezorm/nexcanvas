"""The AI tools (MCP): the routes of the shared module ``nexmcp`` (mcp 1.1.5), new in nexcanvas.

* ``POST /api/mcp``: JSON-RPC for programs with an MCP key or a program's access token in ``Authorization: Bearer``;
  refused with an ``Origin`` (no web page), while the operator has MCP off (404, the default of a new app), and for
  anything that is no valid key (401 ``key_invalid``, naming where programs sign in).
* OAuth for programs that connect themselves, under the paths of nexnotes (``/api/oauth/register``, ``/token``,
  ``/revoke``, ``/authorize``, the metadata under ``/.well-known/``); the account agrees on the page
  ``/oauth/authorize``.
* My account › Connections: the tools and the rights per tool of an own key, the requests that wait
  (``/api/connections/mcp``, browser session only); the operator's settings under ``/api/connections/mcp/admin``
  (Server › Verbindungen › Schnittstellen).

MCP keys are made, listed and revoked through the key module (``/api/connections/keys``, ``routers/connections.py``).
Programs send no ``X-Nexcanvas-Client``: their routes are exempt from that wall (``middleware.PROGRAM_PATHS``).
"""

from __future__ import annotations

from collections.abc import Iterator

from fastapi import HTTPException, Request

from ..db import SessionLocal
from ..deps import client_ip, require_account, require_operator
from ..errors import detail
from ..services import mcp, settings_service
from ..services.mcp_store import McpStore
from ..vendor.nexmcp import api
from ..vendor.nexmcp.errors import McpRefused


def _store() -> Iterator[McpStore]:
    with SessionLocal() as db:
        yield McpStore(db)


def _address(request: Request) -> str:
    """Where programs reach nexcanvas: the public address, else the one of this request."""
    with SessionLocal() as db:
        return settings_service.public_url(db) or str(request.base_url).rstrip("/")


def _error(refusal: McpRefused) -> HTTPException:
    values = {name: value for name, value in refusal.as_dict().items() if name not in ("code", "message")}
    return HTTPException(status_code=refusal.status, detail=detail(refusal.code, refusal.message, **values))


router = api.router(
    config=mcp.CONFIG,
    store=_store,
    account=require_account,
    operator=require_operator,
    address=_address,
    sender=client_ip,
    error=_error,
    prefix="/api/connections/mcp",
    # Looked up at each call, so a test can listen (``tests/nexmcp_adapter.py``).
    notify=lambda event, request: mcp.notify(event, request),
    tags=["mcp"],
)
