"""Links for a new password: whom one is for, and setting the new password with it (no sign-in needed).

The link comes from "Forgot your password?" by mail, from the operator under Accounts, or from the emergency command
(``python -m app.emergency reset-link``). Only the hash of a token is stored; used once, then gone. An expired link
says so; a used or withdrawn one says it is not valid any more. Everything runs through the shared account module
(``vendor/nexkonten``, ``resets``); the person sets the password, the operator never knows it.
"""

from __future__ import annotations

import logging
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Request
from fastapi import Path as PathParam
from pydantic import BaseModel, Field

from ..deps import DbSession, client_ip
from ..errors import detail
from ..security import MIN_PASSWORD, brake, sessions_ended
from ..services import settings_service
from ..services.konten_store import KontenStore
from ..vendor import nexkonten
from ..vendor.nexkonten import resets
from .auth import check_confirm, check_password, fail

logger = logging.getLogger("nexcanvas.auth")

router = APIRouter(prefix="/api", tags=["auth"])

Token = Annotated[str, PathParam(min_length=20, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")]
#: Wrong links one sender may try before it waits.
LINK_TRIES = 8


class ResetIn(BaseModel):
    password: str = Field(max_length=200)
    password_confirm: str | None = Field(default=None, max_length=200)


@router.get("/reset/{token}", summary="Whom a reset link is for (no sign-in needed)")
def reset_state(token: Token, db: DbSession) -> dict[str, Any]:
    store = KontenStore(db)
    try:
        account = resets.reset_state(store, token, password_login=bool(settings_service.get(db, "password_login")))
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    found = store.find_reset(token)
    return {
        "name": account.display_name or account.username,
        "username": account.username,
        "min_password": MIN_PASSWORD,
        "expires_at": found.expires_at.isoformat() if found else None,
    }


@router.post("/reset/{token}", status_code=204, summary="Set a new password with a reset link; signs in nowhere")
def reset_password(token: Token, payload: ResetIn, request: Request, db: DbSession) -> None:
    key = "reset:" + client_ip(request)
    wait = brake.wait_seconds(key, LINK_TRIES)
    if wait:
        raise HTTPException(
            status_code=429,
            detail=detail("too_many_attempts", "Too many attempts. Try again later.", retry_after=wait),
            headers={"Retry-After": str(wait)},
        )
    check_password(payload.password)
    check_confirm(payload.password, payload.password_confirm)
    try:
        resets.use_reset(KontenStore(db), token, payload.password,
                         password_login=bool(settings_service.get(db, "password_login")))
    except nexkonten.AccountError as exc:
        if exc.code in ("reset_invalid", "reset_expired"):
            brake.failed(key)
        raise fail(exc) from exc
    # Every browser session ended: open boards hear it at once.
    sessions_ended()
