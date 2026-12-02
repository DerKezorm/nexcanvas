"""The routes of the shared module teilen (nexcanvas 0.11.0): the dialog "Share" of a space under ``/api/sharing``,
with the browser's session (``deps.require_account``). nexcanvas has no iPhone app, so there is no second mount under
``/api/app/1``.

What they do is the module's (``vendor/nexteilen/api.py``); the store over nexcanvas' tables is
``services/teilen_store.py``. A refusal has nexcanvas' form (``{"detail": {"code", "message", …}}``) with the module's
codes. The guest-link routes stay out of the description: nexcanvas offers no guest link through the module (the
public page of a board is its own tool), every such route answers ``share_guest_not_offered``.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends

from ..deps import require_account
from ..errors import error
from ..models import Account
from ..services.teilen_store import request_store, viewer_of
from ..vendor.nexteilen import api as teilen_api


def _browser(account: Annotated[Account, Depends(require_account)]) -> Any:
    return viewer_of(account)


def _refusal(code: str, message: str, status: int, field: str | None = None) -> Exception:
    return error(code, message, status, **({"field": field} if field else {}))


def router() -> APIRouter:
    made = teilen_api.router(viewer=_browser, store=request_store, prefix="/api/sharing", error=_refusal)
    out = APIRouter()
    for route in made.routes:
        out.add_api_route(route.path, route.endpoint, methods=sorted(route.methods),  # type: ignore[attr-defined]
                          response_model=None, status_code=route.status_code,  # type: ignore[attr-defined]
                          summary=route.summary,  # type: ignore[attr-defined]
                          include_in_schema="/guest-link" not in route.path,  # type: ignore[attr-defined]
                          tags=["sharing"])
    return out
