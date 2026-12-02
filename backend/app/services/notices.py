"""Spaces shared with an account, invitations of before, and what the operator did in spaces it does not manage
(``SpaceNotice``).

Since 0.11.0 a manager shares a space directly through the shared module teilen (``services/teilen_store.py``), as in
every nex app: the person has it at once and finds the notice ``shared`` under "New", with "Leave" beside it, so a
space nobody wanted goes again in one click. Until 0.10.0 naming an account only invited it (``invite``) and it
answered under "New"; such invitations still open can still be accepted or declined until they run out.

The operator may still set rights in any space (a manager left, an account was deleted). It never happens unseen:
every member of the space, and the account concerned, gets a notice.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import MANAGE, OPERATOR, Account, Membership, Space, SpaceNotice
from . import rights

INVITE = "invite"
SHARED = "shared"
OPERATOR_ADDED = "operator_added"
OPERATOR_ROLE = "operator_role"
OPERATOR_REMOVED = "operator_removed"
#: An invitation nobody answered goes after this long.
INVITE_DAYS = 30


class NoticeError(Exception):
    def __init__(self, code: str, status: int = 404) -> None:
        super().__init__(code)
        self.code = code
        self.status = status


@dataclass
class NoticeView:
    id: int
    kind: str
    space: str
    role: str
    actor: str
    subject: str
    created_at: datetime
    #: The accounts behind ``actor`` and ``subject`` (the names are theirs of now): a username can change.
    actor_id: int | None = None
    subject_id: int | None = None


def invite(db: Session, space: Space, target: Account | None, role: str, by: Account) -> None:
    """An invitation for ``target``; one more for the same space replaces the open one (with the newer right).

    ``target`` None (an unknown name) asks the same question of the database and changes nothing, so that the answer
    takes about as long either way. Only a new invitation, or a new right in it, sends a notification.
    """
    open_ = db.scalar(
        select(SpaceNotice).where(
            SpaceNotice.account_id == (target.id if target is not None else -1), SpaceNotice.space_id == space.id,
            SpaceNotice.kind == INVITE, SpaceNotice.done_at.is_(None),
        )
    )
    if target is None:
        return
    if open_ is None:
        open_ = SpaceNotice(account_id=target.id, space_id=space.id, kind=INVITE)
        db.add(open_)
    open_.space_name = space.name
    open_.role = role
    open_.actor = by.name
    open_.actor_id = by.id
    open_.created_at = datetime.now(UTC)


def shared(db: Session, space: Space, target: Account, role: str, by: Account) -> None:
    """``target`` has the space now (shared by ``by``): a notice under "New" with "Leave" (the mail comes from the
    module, ``TeilenStore.notify``). An invitation of before into the same space still open is answered by it."""
    for row in db.scalars(select(SpaceNotice).where(
        SpaceNotice.account_id == target.id, SpaceNotice.space_id == space.id, SpaceNotice.kind == INVITE,
        SpaceNotice.done_at.is_(None),
    )):
        row.done_at = datetime.now(UTC)
    db.add(SpaceNotice(account_id=target.id, space_id=space.id, space_name=space.name, kind=SHARED, role=role,
                       actor=by.name, actor_id=by.id))


def forget_shared(db: Session, space_id: int, account_id: int) -> None:
    """The share ended before the notice was seen: the notice goes with it."""
    for row in db.scalars(select(SpaceNotice).where(
        SpaceNotice.account_id == account_id, SpaceNotice.space_id == space_id, SpaceNotice.kind == SHARED,
        SpaceNotice.done_at.is_(None),
    )):
        row.done_at = datetime.now(UTC)


def leave(db: Session, account: Account, notice_id: int) -> str:
    """"Leave" beside the notice ``shared``: the account leaves the space by the module's rules (the last manager
    stays while others are in it, ``share_last_manager``). The space's name; ``NoticeError`` for another notice."""
    from ..vendor import nexteilen
    from .teilen_store import KIND, space_store, viewer_of

    row = _own(db, account, notice_id)
    if row.kind != SHARED or row.space_id is None:
        raise NoticeError("not_found")
    # Without standing in (``TeilenStore``): "Leave" here ends the share of its own, whatever a team gives besides.
    store = space_store(db)
    try:
        nexteilen.leave(store, viewer_of(account), KIND, row.space_id)
    except nexteilen.ShareError as exc:
        if exc.code != "share_not_found":
            raise NoticeError(exc.code, exc.status) from exc
    row.done_at = datetime.now(UTC)
    db.commit()
    return row.space_name


def tell(db: Session, space: Space, kind: str, actor: Account, subject: str, role: str = "",
         also: tuple[int, ...] = (), *, subject_id: int | None = None) -> None:
    """A notice about what the operator did, for every member of the space and for ``also`` (the account concerned,
    ``subject_id``; ``subject`` its name now, kept as text for when it is gone)."""
    members = set(db.scalars(select(Membership.account_id).where(Membership.space_id == space.id)))
    members |= rights.team_members_of(db, space.id)
    for account_id in (members | set(also)) - {actor.id}:
        db.add(SpaceNotice(account_id=account_id, space_id=space.id, space_name=space.name, kind=kind, role=role,
                           actor=actor.name, actor_id=actor.id, subject=subject, subject_id=subject_id))


def open_for(db: Session, account_id: int) -> list[NoticeView]:
    since = datetime.now(UTC) - timedelta(days=INVITE_DAYS)
    rows = db.scalars(
        select(SpaceNotice)
        .where(SpaceNotice.account_id == account_id, SpaceNotice.done_at.is_(None), SpaceNotice.created_at > since)
        .order_by(SpaceNotice.created_at.desc(), SpaceNotice.id.desc())
    )
    rows = list(rows)
    names = _names_now(db, {row.actor_id for row in rows} | {row.subject_id for row in rows})
    return [
        NoticeView(id=row.id, kind=row.kind, space=row.space_name, role=row.role,
                   actor=names.get(row.actor_id, row.actor) if row.actor_id else row.actor,
                   subject=names.get(row.subject_id, row.subject) if row.subject_id else row.subject,
                   created_at=row.created_at, actor_id=row.actor_id, subject_id=row.subject_id)
        for row in rows
    ]


def _names_now(db: Session, ids: set[int | None]) -> dict[int | None, str]:
    """The usernames of now of the accounts a notice names: a notice from before a rename shows the new name. An
    account gone for good is not found, and the notice keeps the name it stored."""
    wanted = [account_id for account_id in ids if account_id is not None]
    if not wanted:
        return {}
    return {row.id: row.name for row in db.scalars(select(Account).where(Account.id.in_(wanted)))}


def _own(db: Session, account: Account, notice_id: int) -> SpaceNotice:
    row = db.get(SpaceNotice, notice_id)
    if row is None or row.account_id != account.id or row.done_at is not None:
        raise NoticeError("not_found")
    return row


def _may_invite(db: Session, inviter: Account | None, space: Space) -> bool:
    """Whether whoever sent the invitation may still invite into the space: manages it, or is the operator."""
    if inviter is None:
        return False
    if inviter.role == OPERATOR:
        return True
    return rights.at_least(rights.role_in(db, inviter, space.id), MANAGE)


def answer(db: Session, account: Account, notice_id: int, *, accept: bool) -> str | None:
    """Accept or decline an invitation; the space's name when accepted. Anything else: seen."""
    row = _own(db, account, notice_id)
    row.done_at = datetime.now(UTC)
    if row.kind != INVITE or not accept:
        db.commit()
        return None
    space = db.get(Space, row.space_id) if row.space_id is not None else None
    inviter = db.get(Account, row.actor_id) if row.actor_id is not None else None
    created = row.created_at if row.created_at.tzinfo else row.created_at.replace(tzinfo=UTC)
    # Still good only while it is not too old and its sender may still invite: a manager taken out or set down
    # could otherwise make an accomplice manager through an invitation sent before.
    too_old = created < datetime.now(UTC) - timedelta(days=INVITE_DAYS)
    if space is None or too_old or not _may_invite(db, inviter, space):
        db.commit()
        raise NoticeError("not_found")
    if db.get(Membership, (space.id, account.id)) is None:
        if not rights.owned(db, space.id) and inviter is not None and inviter.role == OPERATOR:
            # A space nobody has is the operator's; the operator who invited stays in it as manager.
            db.add(Membership(space_id=space.id, account_id=inviter.id, role=MANAGE))
        # An invitation of 0.10.0 may still name ``write``.
        db.add(Membership(space_id=space.id, account_id=account.id, role=rights.normal_role(row.role) or "read"))
    db.commit()
    return space.name
