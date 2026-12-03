"""The routes of the shared module immich: ``/api/immich`` for the page (the person's card, the dialog "Aus Immich",
taking a file onto a board, the operator's card). nexcanvas has no iPhone app, so there is no second mount under
``/api/app/1``.

What they do is the module's (``vendor/neximmich/api.py``); the store over nexcanvas' tables is
``services/immich_store.py``. Who asks comes from the browser's session (``deps.require_account``); an operator counts
as one for the operator's card only from where nexcanvas opens its settings (``NEXCANVAS_OPERATOR_NETWORKS``). A
refusal has nexcanvas' form (``{"detail": {"code", "message", …}}``) with the module's codes.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request

from ..deps import Account, in_operator_network
from ..errors import error
from ..services.immich_store import request_store, viewer_of
from ..vendor.neximmich import api as immich_api

#: The module's bodies under names of their own in the description, beside nexcanvas' own schemas.
SCHEMA_NAMES = {"KeyIn": "ImmichKeyIn", "SearchIn": "ImmichSearchIn", "TakeIn": "ImmichTakeIn",
                "AdminIn": "ImmichAdminIn"}


def _viewer(request: Request, account: Account) -> Any:
    return viewer_of(account, operator=in_operator_network(request))


def _refusal(code: str, message: str, status: int, values: dict[str, Any]) -> Exception:
    return error(code, message, status, **values)


def router() -> APIRouter:
    return immich_api.router(viewer=_viewer, store=request_store, prefix="/api/immich", setup=True, error=_refusal,
                             tags=["immich"], schema_names=SCHEMA_NAMES)
