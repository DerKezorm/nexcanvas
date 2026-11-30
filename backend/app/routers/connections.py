"""My account › Connections (API keys), Server › Connections › Interfaces and Server › Accounts › API keys of all
accounts (plan "Einstellungen"; module schluessel 1.2.0): the module's routes under ``/api/connections``, over
nexcanvas' table ``api_tokens`` (``services/schluessel_store.py``). Browser sessions only: a token never manages tokens
(``require_account`` reads the session cookie). The older ways (``/api/api-tokens``, ``/api/admin/api-tokens``) stay
in ``routers/apitokens.py`` in their old shapes, over the same rows.
"""

from __future__ import annotations

from fastapi import HTTPException, Request

from ..db import SessionLocal
from ..deps import DbSession, require_account, require_operator
from ..errors import detail
from ..services import settings_service
from ..services.schluessel_store import CONFIG, KeyStore
from ..vendor.nexschluessel import api as keys_api
from ..vendor.nexschluessel.errors import KeyRefused


def _store(db: DbSession) -> KeyStore:
    return KeyStore(db)


def _address(request: Request) -> str:
    """Where programs reach nexcanvas: the public address, else the one of this request."""
    with SessionLocal() as db:
        return settings_service.public_url(db) or str(request.base_url).rstrip("/")


def _error(refusal: KeyRefused) -> Exception:
    values = {name: value for name, value in refusal.as_dict().items() if name not in ("code", "message")}
    return HTTPException(status_code=refusal.status, detail=detail(refusal.public_code, refusal.message, **values))


router = keys_api.router(config=CONFIG, store=_store, account=require_account, operator=require_operator,
                         address=_address, error=_error, tags=["keys"])
