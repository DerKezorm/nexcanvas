"""The shared module teilen (``vendor/nexteilen``, nexcanvas 0.11.0) over nexcanvas' own tables: a space is the thing,
``memberships`` holds which person has it at which right, the accounts are the people.

A space has **no owner** (``Thing.owner`` None): its managers share it, and the last of them stays while anybody else
is in it (the module refuses to lower, remove or let go the last one, ``share_last_manager``). The only person in a
space may leave it (``Kind.alone_may_leave``): without anybody in it, it is the operator's again (``rights.role_in``),
as until 0.10.0. The rights are the module's names ``read``, ``edit``, ``manage``; ``edit`` was ``write`` until 0.10.0
(``db.rename_rights`` turns the rows of before).

**Teams are not people.** The module shares with people only; the rights of teams (``team_grants``) stay nexcanvas'
own, in their own dialog (Settings › My account › Spaces › Teams), and count for access as before (``rights``: the
higher right wins). The dialog "Share" lists the people with a right of their own, never the members of a team. Beside
the module's rule (the last person with ``manage`` stays while other people are in it) nexcanvas keeps its own of
0.10.0, counting teams: nobody lowers or takes out the last one who manages while a team that only reads or edits is
still in it (``_keep_a_manager``, refused with the module's ``share_last_manager``).

**Who opens the dialog.** The module lets those share who have ``manage`` among the shares. In nexcanvas a person also
manages a space through a team, and the operator manages every space in the interface (``rights.operator_powers``).
Such a viewer stands in the shares at ``manage`` for its own request (``TeilenStore(viewer=…)``), but as a person
the dialog does not list (``Person.blocked``): it is in the space through its team or its powers, not through a share
of its own, and has none to leave. The last person with ``manage`` of its own stays for it as for anybody.

**The operator acting where it does not manage** (no right of its own to manage, ``rights.operator_powers``): every
member of the space and the person concerned are told under "New" (``notices.tell``), as until 0.10.0. Giving a space
nobody has (the operator's) to somebody keeps the operator in it as a manager, as until 0.10.0.

Sharing is **direct**, as in every nex app: the person has the space at once and finds a notice under "New" with
"Leave" beside it (``notices.SHARED``), and the module's mail "X shared Y with you" goes out when a mail server is set
up. Until 0.10.0 a manager only invited by name and the person accepted under "New"; open invitations of before can
still be accepted.

No link for guests over the module: nexcanvas' public pages of a board (``routers/shares.py``: expiry, password) stay
its own tool and would do the same twice.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, tzinfo
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..deps import require_account
from ..models import EDIT, MANAGE, OPERATOR, READ, Account, Membership, Space, TeamGrant, TeamMember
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
    """``nexteilen.Store`` inside one session. ``viewer`` the account asking (the module's routes, nexcanvas' own
    routes): it may stand in at ``manage`` where it manages through a team or the operator's powers (above)."""

    def __init__(self, db: Session, *, base: str = "", viewer: int | None = None) -> None:
        self.db = db
        self.base = base.rstrip("/")
        self.viewer = viewer
        #: Accounts standing in at ``manage`` in this request: not listed as people (``person``).
        self._standing_in: set[int] = set()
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

    def _stands_in(self, space_id: int) -> bool:
        """Whether the viewer manages the space through a team or the operator's powers, without ``manage`` of its
        own."""
        if self.viewer is None:
            return False
        row = self.db.get(Account, self.viewer)
        if row is None or row.deleted_at is not None or row.blocked_at is not None:
            return False
        own = self.db.get(Membership, (space_id, row.id))
        if own is not None and rights.normal_role(own.role) == MANAGE:
            return False
        return rights.at_least(rights.role_in(self.db, row, space_id), MANAGE)

    def shares(self, kind: str, thing_id: Any) -> list[nexteilen.Share]:
        if kind != KIND or self.space(thing_id) is None:
            # A space in the bin keeps its members for its way back: none of them leaves it on the module's way for
            # things in the trash (teilen 0.1.1).
            return []
        space_id = int(thing_id)
        found = [nexteilen.Share(account=row.account_id, level=rights.normal_role(row.role) or READ,
                                 since=row.created_at) for row in self._members(space_id)]
        # Asked anew with every list: sharing the operator's own space puts the operator in it with a share of its own.
        self._standing_in = set()
        if self._stands_in(space_id):
            assert self.viewer is not None
            self._standing_in.add(self.viewer)
            found = [share for share in found if share.account != self.viewer]
            found.append(nexteilen.Share(account=self.viewer, level=MANAGE))
        return found

    def _beyond(self, by: Account, space_id: int) -> bool:
        """The operator acting in a space where it has no right of its own to manage (``routers/members.py`` until
        0.10.0): every member is told."""
        return rights.operator_powers(by) and not rights.at_least(rights.own_role_in(self.db, by, space_id), MANAGE)

    def _keep_a_manager(self, space_id: int, account: int) -> None:
        """nexcanvas' own rule beside the module's: the space keeps somebody who manages it while anybody else is in
        it, counting teams as until 0.10.0. The module counts people only; a space whose only person leaves while a
        team that only edits stays in it would be left without a manager (only the operator's powers), so that is
        refused with the module's code. A team with ``manage`` and somebody else in it counts as a manager."""
        people = self.db.scalar(select(func.count()).select_from(Membership).where(
            Membership.space_id == space_id, Membership.role == MANAGE, Membership.account_id != account)) or 0
        teams = self.db.scalar(
            select(func.count(func.distinct(TeamGrant.team_id)))
            .join(TeamMember, TeamMember.team_id == TeamGrant.team_id)
            .where(TeamGrant.space_id == space_id, TeamGrant.role == MANAGE, TeamMember.account_id != account)) or 0
        others = (self.db.scalar(select(func.count()).select_from(Membership).where(
            Membership.space_id == space_id, Membership.account_id != account)) or 0) + (self.db.scalar(
            select(func.count()).select_from(TeamGrant).where(TeamGrant.space_id == space_id)) or 0)
        if not people and not teams and others:
            raise nexteilen.ShareError("share_last_manager", "Somebody has to keep managing this.")

    def set_share(self, kind: str, thing_id: Any, account: Any, level: str, change: nexteilen.Change) -> None:
        from . import notices

        space_id, person = int(thing_id), int(account)
        space = self.db.get(Space, space_id)
        target = self.db.get(Account, person)
        actor = self.db.get(Account, int(change.by))
        assert space is not None and target is not None and actor is not None
        beyond = self._beyond(actor, space_id)
        membership = self.db.get(Membership, (space_id, person))
        if membership is not None:
            if rights.normal_role(membership.role) == MANAGE and level != MANAGE:
                self._keep_a_manager(space_id, person)
            membership.role = level
        else:
            if not rights.owned(self.db, space_id) and actor.role == OPERATOR and actor.id != person \
                    and self.db.get(Membership, (space_id, actor.id)) is None:
                # The operator's space given to somebody: the operator stays in it as a manager (as until 0.10.0).
                self.db.add(Membership(space_id=space_id, account_id=actor.id, role=MANAGE))
                beyond = False
            self.db.add(Membership(space_id=space_id, account_id=person, role=level))
        if beyond:
            self.db.flush()
            notices.tell(self.db, space, notices.OPERATOR_ADDED if membership is None else notices.OPERATOR_ROLE,
                         actor, target.name, level, also=(target.id,), subject_id=target.id)
        elif membership is None:
            notices.shared(self.db, space, target, level, actor)

    def remove_share(self, kind: str, thing_id: Any, account: Any, change: nexteilen.Change) -> None:
        from . import notices

        space_id, person = int(thing_id), int(account)
        membership = self.db.get(Membership, (space_id, person))
        if membership is None:
            # Standing in (a team, the operator's powers): there is no share of its own to end.
            return
        if rights.normal_role(membership.role) == MANAGE:
            self._keep_a_manager(space_id, person)
        self.db.delete(membership)
        # A notice "shared with you" not seen yet goes with the share.
        notices.forget_shared(self.db, space_id, person)
        actor = self.db.get(Account, int(change.by))
        space = self.db.get(Space, space_id)
        target = self.db.get(Account, person)
        told = actor is not None and space is not None and target is not None
        if told and not change.left and self._beyond(actor, space_id):
            # Taking the last member out makes the space the operator's: the one taken out is told as well.
            self.db.flush()
            notices.tell(self.db, space, notices.OPERATOR_REMOVED, actor, target.name, also=(target.id,),
                         subject_id=target.id)

    # --- People -----------------------------------------------------------------------------------------------

    def _person(self, row: Account) -> nexteilen.Person:
        gone = row.deleted_at is not None or row.blocked_at is not None
        return nexteilen.Person(id=row.id, name=row.shown_name, picture="" if gone else picture_of(row),
                                blocked=gone or row.id in self._standing_in)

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

    def notify(self, account: Any) -> Any:
        """The module's mail "X shared Y with you", in the person's language (the post module's chain), when a mail
        server and the public address are set up (a link in a mail never points anywhere a request made up)."""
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


def request_store(request: Request, account: Annotated[Account, Depends(require_account)]) -> Iterator[TeilenStore]:
    """The dependency of the module's routes: a store over a session of its own, for the asking account, with the
    server's address as the request reached it (the public address first)."""
    from ..db import SessionLocal

    with SessionLocal() as db:
        base = settings_service.public_url(db) or str(request.base_url).rstrip("/")
        yield TeilenStore(db, base=base, viewer=account.id)


def viewer_of(account: Account) -> nexteilen.Viewer:
    return nexteilen.Viewer(id=account.id, operator=account.role == OPERATOR, language=account.language or "")


def space_store(db: Session, base: str = "", viewer: int | None = None) -> TeilenStore:
    """A store over an open session, for nexcanvas' own routes that share through the module (the members routes of
    before, "Leave" beside a notice)."""
    return TeilenStore(db, base=base, viewer=viewer)
