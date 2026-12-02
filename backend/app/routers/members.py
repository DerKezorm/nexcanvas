"""Who is in which space, and the invitations that bring new people in.

A manager of a space shares it, gives and takes rights there. Since 0.11.0 that goes through the shared module teilen
(``services/teilen_store.py``, the dialog "Share" under ``/api/sharing``); the routes below by account name stay for
the programs of before and do the same. Until 0.10.0 naming an account only invited it; open invitations of before
are still answered under "New". Teams are gone since 0.12.0 (their rights are shares of each member).

The operator may reset the rights of any space (a manager left, an account was deleted) in its own small dialog over
these routes (Settings › Server › All spaces, and wherever it manages a space of others only through its powers), as
in nexlore: it cannot give itself a right in a space that has members, but it can give one to another account, or take
the last member out and so make the space its own. That is never hidden: every member and the account concerned get a
notice (``services/notices``). Sharing a space one has ``manage`` in is the module's dialog.
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi import Path as PathParam
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from ..deps import Account, DbSession, OperatorAccount, client_ip
from ..errors import detail, error
from ..models import (
    MANAGE,
    SPACE_ROLES,
    Invite,
    Membership,
    Space,
    SpaceNotice,
)
from ..models import Account as AccountRow
from ..security import MIN_PASSWORD, SESSION_COOKIE, brake, hash_token, session_account
from ..services import accounts, kontenpost, mailer, notices, rights, settings_service, teilen_store
from ..services.accounts import AccountError
from ..services.konten_store import KontenStore
from ..services.post_store import PostStore
from ..vendor import nexkonten, nexpost, nexteilen
from ..vendor.nexkonten import invites as konten_invites
from .auth import check_confirm, check_password, fail, sign_in

logger = logging.getLogger("nexcanvas.auth")

router = APIRouter(prefix="/api", tags=["members"])

SpaceId = Annotated[int, PathParam(ge=1)]
AccountName = Annotated[str, PathParam(min_length=1, max_length=64)]
Token = Annotated[str, PathParam(min_length=20, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")]


def _space(db: DbSession, account: AccountRow, space_id: int, *, operator_may: bool = False) -> Space:
    """The space, when the account manages it (or, with ``operator_may``, is the operator). Not readable: 404."""
    space = db.get(Space, space_id)
    if space is None or space.deleted_at is not None:
        raise error("not_found", "No such space.", 404)
    role = rights.role_in(db, account, space.id)
    if operator_may and rights.operator_powers(account):
        return space
    if not rights.at_least(role, rights.READ):
        raise error("not_found", "No such space.", 404)
    if not rights.at_least(role, MANAGE):
        raise error("forbidden", "Only a manager of this space may do this.", 403)
    return space


def _members(db: DbSession, space_id: int) -> list[Any]:
    return list(
        db.execute(
            select(Membership, AccountRow)
            .join(AccountRow, AccountRow.id == Membership.account_id)
            .where(Membership.space_id == space_id)
            .order_by(AccountRow.name)
        ).all()
    )


def _managers_left(db: DbSession, space_id: int, without: int) -> int:
    return int(db.scalar(
        select(func.count()).select_from(Membership)
        .where(Membership.space_id == space_id, Membership.role == MANAGE, Membership.account_id != without)
    ) or 0)


def _others(db: DbSession, space_id: int, without: int) -> int:
    return int(db.scalar(
        select(func.count()).select_from(Membership)
        .where(Membership.space_id == space_id, Membership.account_id != without)
    ) or 0)


def _beyond(db: DbSession, account: AccountRow, space_id: int) -> bool:
    """The operator acting in a space it has no share of its own to manage (the module's dialog knows it as nobody
    there): allowed in the interface, but every member is told."""
    return rights.operator_powers(account) and not rights.at_least(rights.sharing_role_in(db, account, space_id),
                                                                    MANAGE)


def _invite_view(invite: Invite, db: DbSession) -> dict[str, Any]:
    by = db.get(AccountRow, invite.created_by) if invite.created_by else None
    return {
        "id": invite.id,
        "role": invite.space_role,
        "email": invite.email,
        "display_name": invite.display_name or "",
        "by": by.name if by else None,
        "created_at": invite.created_at.isoformat(),
        "expires_at": invite.expires_at.isoformat(),
        # Since the shared account module: an expired invitation stays in the operator's list, marked, until withdrawn.
        "expired": accounts.expired(invite),
    }


def _link(db: DbSession, request: Request, token: str) -> str:
    """The public address, else the one the inviter opened nexcanvas under (``invites.invite_link``)."""
    return konten_invites.invite_link(settings_service.public_url(db), "/invite/", token,
                                      request_base=str(request.base_url))


# --- Members of a space ---------------------------------------------------------------------------------------------


class MemberIn(BaseModel):
    role: str = Field(max_length=16)


@router.get("/spaces/{space_id}/members", summary="Who is in the space, and the open invitations")
def members(space_id: SpaceId, account: Account, db: DbSession) -> dict[str, Any]:
    # Everybody in the space sees who else is (all see all); changing it and the open invitations are the managers'
    # (readers and writers saw a form that only failed).
    space = db.get(Space, space_id)
    if space is None or space.deleted_at is not None:
        raise error("not_found", "No such space.", 404)
    role = rights.role_in(db, account, space.id)
    if not rights.at_least(role, rights.READ) and not rights.operator_powers(account):
        raise error("not_found", "No such space.", 404)
    managing = rights.at_least(role, MANAGE) or rights.operator_powers(account)
    rows = _members(db, space.id)
    invites = list(db.scalars(select(Invite).where(Invite.space_id == space.id).order_by(Invite.created_at)))
    shown = [(membership, person) for membership, person in rows if person.deleted_at is None]
    return {
        "space": space.name,
        "space_id": space.id,
        "members": [
            {"id": person.id, "name": person.name, "display_name": person.display_name or person.name,
             "role": rights.normal_role(membership.role), "you": person.id == account.id,
             "blocked": person.blocked_at is not None}
            # A deleted account keeps its right for the 30 days it may come back, unseen (Bauplan E33).
            for membership, person in shown
        ],
        "count": len(shown),
        "invites": [_invite_view(invite, db) for invite in invites if not accounts.expired(invite)] if managing else [],
        # Invitations by name not answered yet: seen and withdrawn by the managers.
        "asked": [{"id": notice.id, "name": person.name, "role": notice.role, "at": notice.created_at.isoformat()}
                  for notice, person in db.execute(
                      select(SpaceNotice, AccountRow).join(AccountRow, AccountRow.id == SpaceNotice.account_id)
                      .where(SpaceNotice.space_id == space.id, SpaceNotice.kind == notices.INVITE,
                             SpaceNotice.done_at.is_(None)).order_by(AccountRow.name))] if managing else [],
        "role": rights.role_in(db, account, space.id),
        # Whether the asking operator acts here only through its powers: then every change is told to the members.
        "beyond": _beyond(db, account, space.id),
    }


@router.delete("/spaces/{space_id}/asked/{notice_id}", status_code=204, summary="Withdraw an invitation by name")
def withdraw_asked(space_id: SpaceId, notice_id: Annotated[int, PathParam(ge=1)], account: Account,
                   db: DbSession) -> None:
    space = _space(db, account, space_id, operator_may=True)
    notice = db.get(SpaceNotice, notice_id)
    if notice is None or notice.space_id != space.id or notice.kind != notices.INVITE or notice.done_at is not None:
        raise error("not_found", "No such invitation.", 404)
    db.delete(notice)
    db.commit()
    logger.info("Invitation by name withdrawn space_id=%s by=%s", space.id, account.name)


def _shared(problem: nexteilen.ShareError) -> Exception:
    """A refusal of the module in the form of these routes: the codes they had where there was one."""
    former = {"share_last_manager": "last_manager", "share_level_invalid": "invalid_role",
              "share_person_not_found": "no_such_account", "share_not_allowed": "forbidden",
              "share_not_found": "not_found", "share_self": "forbidden"}
    return error(former.get(problem.code, problem.code), problem.message, problem.status)


@router.put("/spaces/{space_id}/members/{person}", summary="Share the space with an account by name, or change its "
            "right")
def set_member(space_id: SpaceId, person: AccountName, payload: MemberIn, account: Account, db: DbSession) -> dict:
    """A manager shares through the shared module teilen, as the dialog "Share" does (``/api/sharing``): the account
    has the space at once, finds a notice under "New" and the mail "X shared Y with you". Until 0.10.0 a name only
    brought an invitation (202 ``invited``). The operator acting in a space it does not manage sets rights directly,
    as before, and every member is told (``notices.tell``)."""
    role = rights.normal_role(payload.role) or ""
    if role not in SPACE_ROLES:
        raise error("invalid_role", "Unknown right.", 422)
    space = _space(db, account, space_id, operator_may=True)
    target = accounts.by_name(db, person)
    if target is not None and (target.deleted_at is not None or target.blocked_at is not None):
        # Deleted (30 days to bring back) or blocked: gone for everybody, like an unknown name.
        target = None
    if target is None:
        raise error("no_such_account", "There is no account of that name.", 404)
    if not _beyond(db, account, space.id):
        store = teilen_store.space_store(db)
        try:
            nexteilen.share(store, teilen_store.viewer_of(account), teilen_store.KIND, space.id, target.id, role)
        except nexteilen.ShareError as exc:
            raise _shared(exc) from exc
        store.commit()
        logger.info("Shared space_id=%s name=%s role=%s by=%s", space.id, target.name, role, account.name)
        return {"name": target.name, "role": role}
    if target.id == account.id:
        # The operator resets rights, it does not take them.
        raise error("forbidden", "You cannot give yourself a right in this space.", 403)
    membership = db.get(Membership, (space.id, target.id))
    if (
        membership is not None
        and rights.normal_role(membership.role) == MANAGE
        and role != MANAGE
        and _managers_left(db, space.id, target.id) == 0
        and _others(db, space.id, target.id) > 0
    ):
        raise error("last_manager", "The space needs another manager first.", 409)
    if membership is None:
        db.add(Membership(space_id=space.id, account_id=target.id, role=role))
    else:
        membership.role = role
    kind = notices.OPERATOR_ADDED if membership is None else notices.OPERATOR_ROLE
    db.flush()
    notices.tell(db, space, kind, account, target.name, role, also=(target.id,), subject_id=target.id)
    db.commit()
    logger.info("Right set space_id=%s name=%s role=%s by=%s", space.id, target.name, role, account.name)
    return {"name": target.name, "role": role}


@router.delete("/spaces/{space_id}/members/{person}", status_code=204, summary="Take an account out of the space, or "
               "leave it")
def remove_member(space_id: SpaceId, person: AccountName, account: Account, db: DbSession) -> None:
    """Leaving and a manager taking somebody out go through the shared module teilen (the last manager stays while
    others are in it); the operator acting in a space it does not manage takes members out as before, and they are
    told."""
    target = accounts.by_name(db, person)
    leaving = target is not None and target.id == account.id
    if leaving:
        space = db.get(Space, space_id)
        if space is None or db.get(Membership, (space.id, account.id)) is None:
            raise error("not_found", "No such space.", 404)
    else:
        space = _space(db, account, space_id, operator_may=True)
    membership = db.get(Membership, (space.id, target.id)) if target is not None else None
    if target is None or membership is None:
        # Unknown and not a member answer alike: a manager learns nothing about names outside the space.
        raise error("not_a_member", "This account is not in the space.", 404)
    viewer = teilen_store.viewer_of(account)
    if leaving or not _beyond(db, account, space.id):
        try:
            if leaving:
                nexteilen.leave(teilen_store.space_store(db), viewer, teilen_store.KIND, space.id)
            else:
                nexteilen.unshare(teilen_store.space_store(db), viewer, teilen_store.KIND, space.id, target.id)
        except nexteilen.ShareError as exc:
            raise _shared(exc) from exc
        db.commit()
        logger.info("Right taken space_id=%s name=%s by=%s", space.id, target.name, account.name)
        return
    if rights.normal_role(membership.role) == MANAGE and _managers_left(db, space.id, target.id) == 0 \
            and _others(db, space.id, target.id):
        raise error("last_manager", "The space needs another manager first.", 409)
    db.delete(membership)
    notices.forget_shared(db, space.id, target.id)
    # Taking the last member out makes the space the operator's: the one taken out is told as well.
    db.flush()
    notices.tell(db, space, notices.OPERATOR_REMOVED, account, target.name, also=(target.id,), subject_id=target.id)
    db.commit()
    logger.info("Right taken space_id=%s name=%s by=%s", space.id, target.name, account.name)


class NoticeOut(BaseModel):
    id: int
    kind: str
    space: str
    role: str
    actor: str
    subject: str
    created_at: datetime
    #: Since the module pass: the accounts behind ``actor`` and ``subject`` (their names are those of now).
    actor_id: int | None = None
    subject_id: int | None = None


@router.get("/notices", response_model=list[NoticeOut], summary="Open invitations and what the operator changed")
def open_notices(account: Account, db: DbSession) -> list[NoticeOut]:
    return [NoticeOut(**vars(item)) for item in notices.open_for(db, account.id)]


@router.post("/notices/{notice_id}/accept", summary="Accept an invitation into a space")
def accept_notice(notice_id: Annotated[int, PathParam(ge=1)], account: Account, db: DbSession) -> dict[str, str]:
    try:
        space = notices.answer(db, account, notice_id, accept=True)
    except notices.NoticeError as exc:
        raise error(exc.code, "No such invitation.", exc.status) from exc
    logger.info("Invitation accepted notice=%s name=%s", notice_id, account.name)
    return {"space": space or ""}


@router.post("/notices/{notice_id}/leave", summary="Leave a space shared with you, from its notice under New")
def leave_from_notice(notice_id: Annotated[int, PathParam(ge=1)], account: Account, db: DbSession) -> dict[str, str]:
    try:
        space = notices.leave(db, account, notice_id)
    except notices.NoticeError as exc:
        if exc.code == "share_last_manager":
            raise error("last_manager", "The space needs another manager first.", 409) from exc
        raise error(exc.code, "No such notice.", exc.status) from exc
    logger.info("Left from a notice notice=%s name=%s", notice_id, account.name)
    return {"space": space}


@router.post("/notices/{notice_id}/decline", status_code=204, summary="Decline an invitation, or mark a notice seen")
def decline_notice(notice_id: Annotated[int, PathParam(ge=1)], account: Account, db: DbSession) -> None:
    try:
        notices.answer(db, account, notice_id, accept=False)
    except notices.NoticeError as exc:
        raise error(exc.code, "No such notice.", exc.status) from exc


@router.get("/admin/spaces", summary="Every space with its members, for the operator (no contents)")
def all_spaces(operator: OperatorAccount, db: DbSession) -> list[dict[str, Any]]:
    result = []
    for space in db.scalars(select(Space).where(Space.deleted_at.is_(None)).order_by(Space.name)):
        rows = _members(db, space.id)
        result.append(
            {
                "id": space.id,
                "name": space.name,
                "color": space.color,
                "icon": space.icon,
                "members": len(rows),
                "managers": [person.name for membership, person in rows if membership.role == MANAGE],
                "role": rights.role_in(db, operator, space.id),
                # ``manage`` opens the dialog "Share"; less: the operator's own dialog for the rights of others.
                "own_role": rights.sharing_role_in(db, operator, space.id),
            }
        )
    return result


# --- Invitations ----------------------------------------------------------------------------------------------------


class InviteIn(BaseModel):
    role: str = Field(default="", max_length=16)
    days: int = 7
    email: str = Field(default="", max_length=255)
    #: What the one who invites gives as the display name (optional; the form of the invited shows it).
    display_name: str = Field(default="", max_length=200)
    send: bool = False
    #: The language the inviter's page shows: the mail's, when neither the receiver nor the inviter has one.
    language: str = Field(default="", max_length=16)
    #: Into nexcanvas and straight into this space with ``role`` (operator); left out: into nexcanvas only.
    space: int | None = Field(default=None, ge=1)


class AcceptIn(BaseModel):
    #: The username (0.10.0 asked for it alone); left out, the suggestion from the display name.
    name: str | None = Field(default=None, max_length=64)
    password: str = Field(max_length=200)
    #: Since the shared account module: what others see, and the address (optional). A request of 0.10.0 sends
    #: neither: the username stands in for the display name (``older_request``), the invitation's address is taken.
    display_name: str | None = Field(default=None, max_length=200)
    email: str | None = Field(default=None, max_length=255)
    #: The password typed a second time; checked when given.
    password_confirm: str | None = Field(default=None, max_length=200)


#: Invitation mails one account may send in an hour.
MAILS_PER_HOUR = 20


def _create(db: DbSession, request: Request, by: AccountRow, space: Space | None, payload: InviteIn) -> dict:
    email = payload.email.strip()
    if email and not accounts.EMAIL_PATTERN.match(email):
        raise error("invalid_email", "This is not a mail address.", 422)
    if payload.send and not email:
        raise error("invalid_email", "Sending needs a mail address.", 422)
    if payload.send:
        if not mailer.configured(db):
            # No mail server is a setting, not a failing server: said before anything is made or counted.
            raise error("mail_off", "No mail server is set up.", 409)
        # A mail goes out under the operator's mail server: never with a link to an address the request made up
        # (the Host header), and not without end.
        if not settings_service.public_url(db):
            raise error("public_url_missing", "Mail needs the public address of nexcanvas; the operator sets it.", 409)
        key = f"invite-mail:{by.id}"
        if brake.wait_seconds(key, MAILS_PER_HOUR):
            raise error("too_many_attempts", "Too many invitation mails. Try again later.", 429)
        brake.failed(key)
    try:
        # An invitation into a space may go to somebody who has an account already (they join with it).
        email, shown = konten_invites.invite_values(
            KontenStore(db), email=email, display_name=payload.display_name, existing_ok=space is not None,
            public_url=settings_service.public_url(db), request_base=str(request.base_url),
        )
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    if email:
        # One open invitation per address and place: a second one replaces the first, so no old link
        # stays valid beside the new one.
        place = Invite.space_id == space.id if space else Invite.space_id.is_(None)
        for old in db.scalars(select(Invite).where(func.lower(Invite.email) == email.lower(), place)):
            db.delete(old)
    try:
        invite, token = accounts.create_invite(
            db, by, space_id=space.id if space else None, space_role=payload.role if space else "",
            days=payload.days, email=email, display_name=shown,
        )
    except AccountError as exc:
        raise fail(exc) from exc
    link = _link(db, request, token)
    sent = False
    if payload.send:
        # At once, through the shared post module (``outbox.deliver_now``): the one who invites sees the server's
        # answer. Named as others see the inviter, with the space; in the language of whoever receives it: an account
        # that has the address already, else the inviter's own, the inviter's page, the rest of the inviter's chain
        # (konten 1.2.0: browser's, the operator's own and browser's).
        known = db.scalar(select(AccountRow).where(func.lower(AccountRow.email) == email.lower()).limit(1))
        language = mailer.invite_language(db, by, payload.language, known)
        try:
            letter = nexpost.letters.compose(
                "invite", email, language=language,
                values={"by": mailer.one_line(by.shown_name),
                        "valid": nexpost.letters.validity(language, days=payload.days) if payload.days else "",
                        "space": mailer.one_line(space.name) if space else "",
                        "member": "yes" if space is not None and known is not None else ""},
                link=link,
            )
            nexpost.outbox.deliver_now(PostStore(db), letter)
            sent = True
            # Whoever comes through this link proved the address.
            invite.mailed = True
            db.commit()
        except nexpost.MailError as exc:
            # The link was to go by mail only: kept, the invitation would stand without anybody holding its link.
            logger.warning("Mail not sent kind=invite code=%s", exc.code)
            db.delete(invite)
            db.commit()
            code = mailer.old_code(exc.code)
            raise error(code, str(exc), 409 if code == "mail_off" else 502, mail_code=exc.code) from exc
    return {**_invite_view(invite, db), "link": link, "sent": sent}


@router.post("/spaces/{space_id}/invites", status_code=201, summary="Invite into the space; the link is shown once")
def invite_to_space(space_id: SpaceId, payload: InviteIn, request: Request, account: Account, db: DbSession) -> dict:
    space = _space(db, account, space_id)
    payload.role = rights.normal_role(payload.role) or ""
    if payload.role not in SPACE_ROLES:
        raise error("invalid_role", "Unknown right.", 422)
    return _create(db, request, account, space, payload)


@router.get("/invites", summary="Open invitations, with the space they bring into if any (operator)")
def list_invites(_operator: OperatorAccount, db: DbSession) -> list[dict[str, Any]]:
    # Those into a space are listed too, with its name: the operator makes them here as well. One into a space
    # in the trash is no way in any more and is left out.
    names = {row[0]: row[1] for row in db.execute(select(Space.id, Space.name).where(Space.deleted_at.is_(None)))}
    return [{**_invite_view(invite, db), "space": names.get(invite.space_id) if invite.space_id else None}
            for invite in accounts.invites_of(db, space_id=None, all_spaces=True, expired_too=True)
            if invite.space_id is None or invite.space_id in names]


@router.post("/invites", status_code=201, summary="Invite into nexcanvas, and straight into a space if one is named "
             "(operator)")
def invite(payload: InviteIn, request: Request, operator: OperatorAccount, db: DbSession) -> dict[str, Any]:
    if payload.space is None:
        if payload.role:
            raise error("invalid_role", "A right needs a space.", 422)
        return _create(db, request, operator, None, payload)
    # Straight into a space as well: the same checks as an invitation from the space's members dialog.
    space = _space(db, operator, payload.space)
    payload.role = rights.normal_role(payload.role) or ""
    if payload.role not in SPACE_ROLES:
        raise error("invalid_role", "Unknown right.", 422)
    return _create(db, request, operator, space, payload)


@router.delete("/invites/{invite_id}", status_code=204, summary="Withdraw an invitation")
def withdraw(invite_id: int, account: Account, db: DbSession) -> None:
    row = db.get(Invite, invite_id)
    allowed = row is not None and (
        rights.operator_powers(account)
        or row.created_by == account.id
        or (row.space_id is not None and rights.at_least(rights.role_in(db, account, row.space_id), MANAGE))
    )
    if row is None or not allowed:
        raise error("not_found", "No such invitation.", 404)
    db.delete(row)
    db.commit()


def _valid(db: DbSession, token: str) -> Invite:
    row = accounts.find_invite(db, token)
    if row is None:
        # A link that expired says so; everything else (used, withdrawn, replaced by a newer one, or its sender no
        # longer manages the space) gets the one answer naming them.
        if accounts.invite_expired(db, token):
            raise error("invite_expired", "This invitation has expired.", 404)
        raise error("invite_invalid", "This invitation is not valid any more.", 404)
    return row


@router.get("/invite/{token}", summary="What an invitation offers (no sign-in needed)")
def invite_state(token: Token, request: Request, db: DbSession) -> dict[str, Any]:
    row = _valid(db, token)
    try:
        form = konten_invites.invite_form(KontenStore(db), token)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    space = db.get(Space, row.space_id) if row.space_id else None
    signed_in = session_account(db, request.cookies.get(SESSION_COOKIE))
    by = db.get(AccountRow, row.created_by) if row.created_by else None
    return {
        "space": space.name if space else None,
        "role": row.space_role or None,
        # Who invites, as others see them: a link from nobody one knows is easily taken for spam.
        "by": by.shown_name if by else None,
        "min_password": MIN_PASSWORD,
        "signed_in_as": signed_in.name if signed_in else None,
        # Since the shared account module: the fields as the page fills them (the display name of the invitation, a
        # username suggested from it, the invitation's address), and whether a password may be chosen at all.
        "display_name": form.display_name,
        "name": form.username,
        "email": form.email,
        "password": bool(settings_service.get(db, "password_login")),
    }


#: Taken names one sender may try when accepting invitations before it waits.
NAME_TRIES = 8


@router.post("/invite/{token}", summary="Accept an invitation with a new account")
def accept(token: Token, payload: AcceptIn, request: Request, response: Response, db: DbSession) -> dict[str, Any]:
    # A name that is taken must be said, so the person can pick another; the brake keeps it from being a way to try
    # names one after another (one link took 60 tries without a pause).
    key = "invite-name:" + client_ip(request)
    wait = brake.wait_seconds(key, NAME_TRIES)
    if wait:
        raise HTTPException(
            status_code=429,
            detail=detail("too_many_attempts", "Too many attempts. Try again later.", retry_after=wait),
            headers={"Retry-After": str(wait)},
        )
    check_password(payload.password)
    check_confirm(payload.password, payload.password_confirm)
    if not settings_service.get(db, "password_login"):
        raise error("password_login_off", "Sign-in with a password is turned off.", 403)
    store = KontenStore(db)
    invitation = db.scalar(select(Invite).where(Invite.token_hash == hash_token(token)))
    mailed_to = invitation.email if invitation is not None and invitation.mailed else ""
    older = payload.display_name is None
    try:
        name = payload.name
        if name is None:
            # No username: the suggestion from the display name typed now, numbered when taken (else the one of the
            # form, from the invitation).
            base = nexkonten.names.suggest_username(payload.display_name or "")
            name = nexkonten.names.free_username(store, base) if base else konten_invites.invite_form(
                store, token).username
        email = (payload.email or "").strip() or (invitation.email if invitation is not None else "")
        accepted = konten_invites.accept_invite(
            store, token, display_name=payload.display_name or "", username=name, email=email,
            password=payload.password, language="", mail=kontenpost.can_mail(db), older_request=older,
            browser=request.headers.get("accept-language", ""),
            proven=bool(mailed_to and email.lower() == mailed_to.lower()),
        )
    except nexkonten.AccountError as exc:
        if exc.code in ("email_taken", "invite_invalid", "username_taken", "display_name_taken"):
            brake.failed(key)
        raise fail(exc) from exc
    kontenpost.queue(db, accepted.mail)
    account = db.get(AccountRow, int(accepted.account.id))
    assert account is not None
    return sign_in(db, request, response, account)


@router.post("/invite/{token}/join", summary="Accept an invitation with the signed-in account")
def join(token: Token, account: Account, db: DbSession) -> dict[str, Any]:
    row = _valid(db, token)
    if row.space_id is None:
        raise error("already_member", "You have an account already.", 409)
    space = db.get(Space, row.space_id)
    try:
        konten_invites.join_invite(KontenStore(db), token, account.id)
    except nexkonten.AccountError as exc:
        raise fail(exc) from exc
    return {"space": space.name if space else None}
