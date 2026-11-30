"""The operator's list of accounts: roles, blocking, deleting and bringing back, reset links, names.

The operator sees name, address, way of signing in, role, the number of spaces and last use; never a board of somebody
else's spaces, and never sets somebody else's password (a reset link lets the person set their own). Every account
function runs through the shared account module (``vendor/nexkonten``, ``manage``, ``profiles``, ``resets``).
Every act that a stolen session must not be enough for asks for the operator's own password once more
(``confirm_operator``).
"""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field
from sqlalchemy import select

from ..deps import DbSession, OperatorAccount, confirm_operator
from ..errors import error
from ..models import DELETE_GRACE_DAYS, MEMBER, OPERATOR, Membership
from ..models import Account as AccountRow
from ..security import end_all_sessions
from ..services import accounts, kontenpost, settings_service, totp
from ..services.konten_store import KontenStore
from ..services.oidc_store import linked_providers
from ..vendor import nexkonten
from ..vendor.nexkonten import invites, manage, profiles, resets
from ..vendor.nexkonten import login as konten_login
from .auth import account_view, fail

logger = logging.getLogger("nexcanvas.auth")

router = APIRouter(prefix="/api/accounts", tags=["accounts"])

class RoleIn(BaseModel):
    role: str = Field(max_length=16)
    #: The operator's own password once more; empty for an operator from a provider.
    current_password: str = Field(default="", max_length=200)


class ResetLinkIn(BaseModel):
    #: How long the link is valid: 1, 7 or 30 days (the shared module's ``OPERATOR_DAYS``, one from the start).
    days: int = 1
    current_password: str = Field(default="", max_length=200)


class NameIn(BaseModel):
    name: str = Field(max_length=64)
    current_password: str = Field(default="", max_length=200)


class DisplayNameIn(BaseModel):
    display_name: str = Field(max_length=200)
    current_password: str = Field(default="", max_length=200)


class OperatorConfirmIn(BaseModel):
    current_password: str = Field(default="", max_length=200)


def _row(db: DbSession, account_id: int) -> AccountRow:
    row = db.get(AccountRow, account_id)
    if row is None:
        raise error("not_found", "No such account.", 404)
    return row


def _spaces_of(db: DbSession, account_id: int) -> int:
    return len(list(db.scalars(select(Membership.space_id).where(Membership.account_id == account_id))))


def _listed(db: DbSession, row: AccountRow, linked: dict[int, list[dict[str, object]]]) -> dict[str, Any]:
    view = account_view(row, db)
    view.pop("two_factor_recovery_left", None)
    for private in ("new_password_origin", "new_sign_in_mail", "former_name", "password_reset_notice",
                    "second_factor_off", "mail_server", "theme"):
        view.pop(private, None)
    store = KontenStore(db)
    konto = store.get_account(row.id)
    return {
        **view,
        # The fields of 0.10.0 first: spaces the account is a member of, locked by the brake, blocked, a password.
        "spaces": _spaces_of(db, row.id),
        # The address is held by another account too (left by 0.10.0): it signs nobody in, the list says so.
        "email_duplicate": bool(konto and konten_login.duplicate_email(store, konto)),
        # A passkey is a second factor too: the operator can reset an account that has only passkeys.
        "passkeys": len(store.passkeys_of(row.id)),
        "locked": accounts.is_locked(row),
        "blocked": row.blocked_at is not None,
        "blocked_at": row.blocked_at.isoformat() if row.blocked_at else None,
        "deleted_at": row.deleted_at.isoformat() if row.deleted_at else None,
        "purge_at": (row.deleted_at + timedelta(days=DELETE_GRACE_DAYS)).isoformat() if row.deleted_at else None,
        "has_password": bool(row.password_hash),
        "providers": linked.get(row.id, []),
    }


@router.get("", summary="All accounts")
def list_accounts(_operator: OperatorAccount, db: DbSession) -> list[dict[str, Any]]:
    linked = linked_providers(db)
    return [_listed(db, row, linked) for row in db.scalars(select(AccountRow).order_by(AccountRow.created_at))]


@router.get("/{account_id}/impact", summary="What deleting the account takes away: numbers only")
def delete_impact(account_id: int, _operator: OperatorAccount, db: DbSession) -> dict[str, int]:
    row = _row(db, account_id)
    return {"spaces": _spaces_of(db, row.id), "days": DELETE_GRACE_DAYS}


@router.delete("/{account_id}", status_code=204, summary="Delete an account (brought back within 30 days)")
def delete_account(
    account_id: int, payload: OperatorConfirmIn, request: Request, operator: OperatorAccount, db: DbSession,
) -> None:
    confirm_operator(request, db, operator, payload.current_password)
    if account_id == operator.id:
        raise error("cannot_delete_self", "You cannot delete your own account.", 409)
    row = _row(db, account_id)
    try:
        manage.remove(KontenStore(db), row.id, actor_id=operator.id, actor_confirmed=True)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    totp.forget_account(account_id)
    logger.warning("Account deleted name=%s by=%s", row.name, operator.name)


@router.post("/{account_id}/restore", summary="Bring a deleted account back")
def restore_account(
    account_id: int, payload: OperatorConfirmIn, request: Request, operator: OperatorAccount, db: DbSession,
) -> dict[str, Any]:
    confirm_operator(request, db, operator, payload.current_password)
    row = _row(db, account_id)
    try:
        manage.restore(KontenStore(db), row.id, actor_id=operator.id, actor_confirmed=True)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    db.refresh(row)
    return _listed(db, row, linked_providers(db))


@router.post("/{account_id}/sign-out", status_code=204, summary="End every session of an account")
def sign_out_account(account_id: int, operator: OperatorAccount, db: DbSession) -> None:
    row = _row(db, account_id)
    end_all_sessions(db, row.id)
    logger.warning("All sessions ended name=%s by=%s", row.name, operator.name)


@router.post("/{account_id}/block", status_code=204, summary="Block an account (out on every device at once)")
def block_account(
    account_id: int, payload: OperatorConfirmIn, request: Request, operator: OperatorAccount, db: DbSession,
) -> None:
    confirm_operator(request, db, operator, payload.current_password)
    if account_id == operator.id:
        raise error("cannot_block_self", "You cannot block yourself.", 409)
    row = _row(db, account_id)
    try:
        manage.block(KontenStore(db), row.id, actor_id=operator.id, actor_confirmed=True)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    logger.warning("Account blocked name=%s by=%s", row.name, operator.name)


@router.post("/{account_id}/unblock", status_code=204, summary="Let a blocked account in again")
def unblock_account(
    account_id: int, payload: OperatorConfirmIn, request: Request, operator: OperatorAccount, db: DbSession,
) -> None:
    confirm_operator(request, db, operator, payload.current_password)
    row = _row(db, account_id)
    try:
        manage.unblock(KontenStore(db), row.id, actor_id=operator.id, actor_confirmed=True)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    logger.warning("Account unblocked name=%s by=%s", row.name, operator.name)


@router.put("/{account_id}/role", summary="Make an account operator or member")
def set_role(
    account_id: int, payload: RoleIn, request: Request, operator: OperatorAccount, db: DbSession,
) -> dict[str, Any]:
    confirm_operator(request, db, operator, payload.current_password)
    row = _row(db, account_id)
    if row.id == operator.id and payload.role != OPERATOR:
        raise error("cannot_demote_self", "You cannot take the operator role from yourself.", 409)
    if payload.role not in (OPERATOR, MEMBER):
        raise error("invalid_role", "Unknown role.", 422)
    if row.id != operator.id:
        try:
            manage.set_role(KontenStore(db), row.id, payload.role == OPERATOR, actor_id=operator.id,
                            actor_confirmed=True)
        except nexkonten.AccountError as exc:
            raise fail(exc) from exc
        db.refresh(row)
    logger.warning("Role changed name=%s role=%s by=%s", row.name, payload.role, operator.name)
    return _listed(db, row, linked_providers(db))


@router.post("/{account_id}/reset-link", status_code=201,
             summary="A link with which the person sets a new password themselves (mailed, or shown once)")
def reset_link(
    account_id: int, payload: ResetLinkIn, request: Request, operator: OperatorAccount, db: DbSession,
) -> dict[str, Any]:
    """Through the shared account module (``resets.reset_link``), after the operator's own confirmation: with a mail
    server and an address that counts it goes there (``sent``), otherwise the page shows it once. Also for a blocked
    account (the block stays), never for the operator's own; an account through a provider only gets its first
    password this way, while signing in by password is on."""
    confirm_operator(request, db, operator, payload.current_password)
    row = _row(db, account_id)
    if row.deleted_at is not None:
        raise error("not_found", "No such account.", 404)
    try:
        made = resets.reset_link(
            KontenStore(db), row.id, actor_id=operator.id, actor_confirmed=True, mail=kontenpost.can_mail(db),
            password_login=bool(settings_service.get(db, "password_login")), days=payload.days,
        )
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    logger.warning("Password reset link made name=%s by=%s", row.name, operator.name)
    if made.mail is not None:
        sent = kontenpost.queue(db, made.mail, days=payload.days)
        if not sent:
            resets.reset_mail_failed(KontenStore(db), row.id)
            raise error("mail_failed", "The mail server did not take the mail.", 502)
        return {"link": None, "sent": True, "expires_at": made.expires_at.isoformat()}
    link = invites.invite_link(settings_service.public_url(db), "/reset/", made.token,
                               request_base=str(request.base_url))
    return {"link": link, "sent": False, "expires_at": made.expires_at.isoformat()}


@router.put("/{account_id}/password", status_code=410, summary="Gone: the operator makes a reset link instead")
def set_password(account_id: int, _operator: OperatorAccount) -> None:
    """0.10.0 let the operator set another account's password. Since the shared account module the person sets it
    with a link (``POST /api/accounts/{id}/reset-link``); this answers 410 for one version, so that scripts learn
    why (the draft "Konten, Einrichtung und Anmeldung": routes that fall away)."""
    del account_id
    raise error("use_reset_link", "The operator no longer sets passwords. Make a reset link: "
                "POST /api/accounts/{id}/reset-link.", 410)


@router.put("/{account_id}/name", summary="Give an account another username")
def set_name(account_id: int, payload: NameIn, request: Request, operator: OperatorAccount,
             db: DbSession) -> dict[str, Any]:
    confirm_operator(request, db, operator, payload.current_password)
    row = _row(db, account_id)
    try:
        notice = profiles.change_username(KontenStore(db), row.id, payload.name, actor_id=operator.id,
                                          actor_confirmed=True)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    kontenpost.queue(db, notice)
    db.refresh(row)
    logger.warning("Username changed account_id=%s by=%s", row.id, operator.name)
    return _listed(db, row, linked_providers(db))


@router.put("/{account_id}/display-name", summary="Give an account another display name")
def set_display_name(account_id: int, payload: DisplayNameIn, request: Request, operator: OperatorAccount,
                     db: DbSession) -> dict[str, Any]:
    confirm_operator(request, db, operator, payload.current_password)
    row = _row(db, account_id)
    try:
        profiles.change_display_name(KontenStore(db), row.id, payload.display_name, actor_id=operator.id,
                                     actor_confirmed=True)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    db.refresh(row)
    return _listed(db, row, linked_providers(db))


@router.delete("/{account_id}/email", summary="Take an account's address away (never set one)")
def remove_email(account_id: int, payload: OperatorConfirmIn, request: Request, operator: OperatorAccount,
                 db: DbSession) -> dict[str, Any]:
    confirm_operator(request, db, operator, payload.current_password)
    row = _row(db, account_id)
    try:
        changed = profiles.remove_email(KontenStore(db), row.id, actor_id=operator.id, actor_confirmed=True,
                                        mail=kontenpost.can_mail(db))
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    kontenpost.queue(db, changed.notice)
    db.refresh(row)
    logger.warning("Address removed account_id=%s by=%s", row.id, operator.name)
    return _listed(db, row, linked_providers(db))
