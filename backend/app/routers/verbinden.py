"""Connecting nexcanvas with the other nex apps (module verbinden 0.4.0, plan "Entwurf Apps verbinden", V65 and V66):
the module's fixed places, ``/.well-known/nex-app``, ``/api/connect/…`` (the account's card, the consent, the return,
the operator's switch and addresses, and the token, revoke and retire routes between the apps), over nexcanvas' tables
(``services/verbinden_store.py``). What a connection opens here stands in ``routers/v1.py`` (``boards.read``); what
nexcanvas asks of its partners in ``routers/partners.py``.
"""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException, Request

from ..db import SessionLocal
from ..deps import DbSession, require_account, require_operator
from ..errors import detail
from ..services import settings_service, verbinden_store
from ..services.verbinden_store import CONFIG, VerbindenStore
from ..vendor.nexverbinden import Refused
from ..vendor.nexverbinden import api as verbinden_api


def store(db: DbSession) -> VerbindenStore:
    return VerbindenStore(db)


def _address(request: Request) -> str:
    """Where the other apps and the browser reach nexcanvas: the public address, else the one of this request."""
    with SessionLocal() as db:
        return settings_service.public_url(db) or str(request.base_url).rstrip("/")


def _error(refusal: Refused) -> Exception:
    values = {name: value for name, value in refusal.as_dict().items() if name not in ("code", "message")}
    return HTTPException(status_code=refusal.status, detail=detail(refusal.code, refusal.message, **values))


def _disconnected(data: VerbindenStore, account_id: Any, partner: str) -> None:
    # Looked up on each call, so the contract's adapter can listen in (``disconnected()``, verbinden 0.1.4).
    verbinden_store.disconnected(data, account_id, partner)


router = verbinden_api.router(config=CONFIG, store=store, account=require_account, operator=require_operator,
                              address=_address, error=_error, on_disconnected=_disconnected, tags=["connect"])
