"""The shared module teilen (``vendor/nexteilen``, since 0.11.0) over nexcanvas' own tables: a space is the thing,
``memberships`` holds which person has it at which right, the accounts are the people.

A space has **no owner** (``Thing.owner`` None): its managers share it, and the last of them stays while anybody else
is in it (the module refuses to lower, remove or let go the last one, ``share_last_manager``). The only person in a
space may leave it (``Kind.alone_may_leave``): without anybody in it, it is the operator's again (``rights.role_in``),
as until 0.10.0. The rights are the module's names ``read``, ``edit``, ``manage``; ``edit`` was ``write`` until 0.10.0
(``db.rename_rights`` turns the rows of before).

A space **without members** is the operator's (``rights.role_in``): every operator then counts as one with ``manage``
(``shares``), so the operator shares it; giving it to somebody keeps the operator in it as a manager, as until 0.10.0.
**The operator in a space of others**, where it has no share of its own to manage, does not open this dialog: it is
nobody the space was shared with. It changes the rights there in its own small dialog over the routes by name
(``routers/members.py``, as nexlore does), and every member of the space and the person concerned are told under
"New" (``notices.tell``). Until 0.11.0 it stood in here at ``manage`` without being listed, as did whoever managed
through a team; teams are gone since 0.12.0 (their rights are shares of each member, ``db.move_team_rights``), so
"Has access" lists everybody who has access.

Sharing is **direct**, as in every nex app: the person has the space at once and finds a notice under "New" with
"Leave" beside it (``notices.SHARED``), and the module's mail "X shared Y with you" goes out when a mail server is set
up, unless the person switched it off under My account › Notifications (``share_mail``, since teilen 0.1.3). Until
0.10.0 a manager only invited by name and the person accepted under "New"; open invitations of before can still be
accepted.

No link for guests over the module: nexcanvas' public pages of a board (``routers/shares.py``: expiry, password) stay
its own tool and would do the same twice.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, tzinfo
from typing import Any
from urllib.parse import quote

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import EDIT, MANAGE, OPERATOR, READ, Account, Membership, Space
from ..security import decrypt_secret, encrypt_secret
from ..vendor import nexpost, nexteilen
from . import kontenpost, rights, settings_service
from .post_store import PostStore

KIND = "space"
LEVELS = (READ, EDIT, MANAGE)
#: Where the button of the mail leads: the space's boards.
LINK = "/?space={id}"
#: The context of the sealing; unused while nexcanvas offers no guest link, kept for the module's ``Store``.
TOKEN_CONTEXT = "teilen-guest-link"


def configure() -> None:
    nexteilen.configure(nexteilen.AppConfig(
        app_name="nexcanvas",
        kinds=(nexteilen.Kind(
            KIND,
            levels=LEVELS,
            guest=False,
            # Alone in a space, one may leave it: it falls to the operator, as until 0.10.0 (``rights.role_in``).
            alone_may_leave=True,
            phrase={"de": "den Bereich „{name}“", "en": "the space “{name}”", "fr": "l’espace « {name} »"},
        ),),
    ))


def picture_of(row: Account) -> str:
    """The address of the account's own picture with its stamp (as the page builds it, ``avatarUrl``), "" without
    one."""
    if row.avatar_at is None:
        return ""
    return f"/api/avatars/{row.id}?v={quote(row.avatar_at.isoformat(), safe='')}"


class TeilenStore:
    """``nexteilen.Store`` inside one session."""

    def __init__(self, db: Session, *, base: str = "") -> None:
        self.db = db
        self.base = base.rstrip("/")
        self._post: PostStore | None = None

    # --- Things and shares --------------------------------------------------------------------------------------

    def space(self, thing_id: Any) -> Space | None:
        try:
            space = self.db.get(Space, int(thing_id))
        except (TypeError, ValueError, OverflowError):
            return None
        # A space in the bin keeps its members for the way back; it is not there for anybody.
        if space is None or space.deleted_at is not None:
            return None
        return space

    def thing(self, kind: str, thing_id: Any) -> nexteilen.Thing | None:
        if kind != KIND:
            return None
        space = self.space(thing_id)
        if space is None:
            return None
        return nexteilen.Thing(kind=KIND, id=space.id, name=space.name, owner=None, guest=False,
                               link=LINK.format(id=space.id))

    def _members(self, space_id: int) -> list[Membership]:
        return list(self.db.scalars(
            select(Membership).join(Account, Account.id == Membership.account_id)
            # A deleted account keeps its right for the 30 days it may come back, unseen (Bauplan E33).
            .where(Membership.space_id == space_id, Account.deleted_at.is_(None))
            .order_by(Membership.created_at, Membership.account_id)
        ))

    def _operators(self) -> list[Account]:
        return list(self.db.scalars(select(Account).where(
            Account.role == OPERATOR, Account.deleted_at.is_(None), Account.blocked_at.is_(None)
        ).order_by(Account.id)))

    def shares(self, kind: str, thing_id: Any) -> list[nexteilen.Share]:
        if kind != KIND or self.space(thing_id) is None:
            # A space in the bin keeps its members for its way back: none of them leaves it on the module's way for
            # things in the trash (teilen 0.1.1), and no operator counts as its manager.
            return []
        space_id = int(thing_id)
        if not rights.owned(self.db, space_id):
            # Nobody has the space: it is the operator's, every operator manages it (as in nexlore).
            return [nexteilen.Share(account=row.id, level=MANAGE) for row in self._operators()]
        return [nexteilen.Share(account=row.account_id, level=rights.normal_role(row.role) or READ,
                                since=row.created_at) for row in self._members(space_id)]

    def set_share(self, kind: str, thing_id: Any, account: Any, level: str, change: nexteilen.Change) -> None:
        from . import notices

        space_id, person = int(thing_id), int(account)
        membership = self.db.get(Membership, (space_id, person))
        if membership is not None:
            membership.role = level
            return
        actor = self.db.get(Account, int(change.by))
        if not rights.owned(self.db, space_id) and actor is not None and actor.role == OPERATOR \
                and actor.id != person:
            # The operator's space given to somebody: the operator stays in it as a manager (as until 0.10.0).
            self.db.add(Membership(space_id=space_id, account_id=actor.id, role=MANAGE))
        self.db.add(Membership(space_id=space_id, account_id=person, role=level))
        space = self.db.get(Space, space_id)
        target = self.db.get(Account, person)
        if space is not None and target is not None and actor is not None:
            notices.shared(self.db, space, target, level, actor)

    def remove_share(self, kind: str, thing_id: Any, account: Any, change: nexteilen.Change) -> None:
        from . import notices

        space_id, person = int(thing_id), int(account)
        membership = self.db.get(Membership, (space_id, person))
        if membership is not None:
            self.db.delete(membership)
        # A notice "shared with you" not seen yet goes with the share.
        notices.forget_shared(self.db, space_id, person)

    # --- People -----------------------------------------------------------------------------------------------

    def _person(self, row: Account) -> nexteilen.Person:
        gone = row.deleted_at is not None or row.blocked_at is not None
        return nexteilen.Person(id=row.id, name=row.shown_name, picture="" if gone else picture_of(row), blocked=gone)

    def people(self) -> list[nexteilen.Person]:
        rows = self.db.scalars(select(Account).where(Account.deleted_at.is_(None), Account.blocked_at.is_(None)))
        return [nexteilen.Person(id=row.id, name=row.shown_name, picture=picture_of(row)) for row in rows]

    def person(self, account: Any) -> nexteilen.Person | None:
        row = self.db.get(Account, int(account)) if str(account).isdigit() else None
        return self._person(row) if row is not None else None

    def person_by_address(self, address: str) -> nexteilen.Person | None:
        """The account whose address counts is exactly this one (one waiting for its confirmation counts for
        nothing)."""
        rows = self.db.scalars(select(Account).where(
            func.lower(Account.email) == address.strip().lower(), Account.email != "",
            Account.email_confirmed.is_(True), Account.deleted_at.is_(None),
        )).all()
        return self._person(rows[0]) if len(rows) == 1 else None

    # --- Guest links (none in nexcanvas: the public pages of a board are its own tool) ---------------------------

    def guest_link(self, kind: str, thing_id: Any) -> nexteilen.GuestLink | None:
        return None

    def save_guest_link(self, kind: str, thing_id: Any, link: nexteilen.GuestLink) -> None:
        raise RuntimeError("nexcanvas offers no guest link through the module")

    def remove_guest_link(self, kind: str, thing_id: Any) -> None:
        return None

    def guest_link_by_hash(self, token_hash: str) -> tuple[str, Any, nexteilen.GuestLink] | None:
        return None

    def guest_links_allowed(self) -> bool:
        return False

    def seal(self, text: str) -> str:
        return encrypt_secret(text, TOKEN_CONTEXT)

    def unseal(self, sealed: str) -> str:
        try:
            return decrypt_secret(sealed, TOKEN_CONTEXT)
        except Exception:  # noqa: BLE001 (another key: unreadable is "")
            return ""

    def time_zone(self, account: Any) -> tzinfo:
        return UTC

    def base_url(self) -> str:
        return self.base or settings_service.public_url(self.db)

    # --- Mail ---------------------------------------------------------------------------------------------------

    def share_mail(self, account: Any) -> bool:
        """Whether the person wants the mail "X shared Y with you" (teilen 0.1.3, decision 8): on from the start, off
        only where it switched it off under My account › Notifications (``preferences["share_mail"]``, kept with the
        account's other preferences, ``PUT /api/me/preferences``)."""
        row = self.db.get(Account, int(account)) if str(account).isdigit() else None
        chosen = row.preferences if row is not None and isinstance(row.preferences, dict) else {}
        return chosen.get("share_mail") is not False

    def notify(self, account: Any) -> Any:
        """Where the module's mail "X shared Y with you" goes, in the person's language (the post module's chain),
        when a mail server and the public address are set up (a link in a mail never points anywhere a request made
        up). Whether the person wants it at all is ``share_mail``'s."""
        row = self.db.get(Account, int(account))
        if row is None or row.deleted_at is not None or row.blocked_at is not None or not row.email:
            return None
        if not kontenpost.can_mail(self.db):
            return None
        self._post = self._post or PostStore(self.db)
        return nexpost.app_letters.recipient(self._post, row.id)

    def send(self, letter: Any) -> None:
        self._post = self._post or PostStore(self.db)
        nexpost.outbox.queue(self._post, letter)

    def commit(self) -> None:
        self.db.commit()


def request_store(request: Request) -> Iterator[TeilenStore]:
    """The dependency of the module's routes: a store over a session of its own, with the server's address as the
    request reached it (the public address first)."""
    from ..db import SessionLocal

    with SessionLocal() as db:
        base = settings_service.public_url(db) or str(request.base_url).rstrip("/")
        yield TeilenStore(db, base=base)


def viewer_of(account: Account) -> nexteilen.Viewer:
    return nexteilen.Viewer(id=account.id, operator=account.role == OPERATOR, language=account.language or "")


def space_store(db: Session, base: str = "") -> TeilenStore:
    """A store over an open session, for nexcanvas' own routes that share through the module (the members routes of
    before, "Leave" beside a notice)."""
    return TeilenStore(db, base=base)
