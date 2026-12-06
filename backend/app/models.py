"""The data model.

Everything lives in SQLite, except the photos and files put on boards: those lie as plain files in the media folder
(``services/media_store.py``), named by their id.

A board is a Yjs document (``services/boards.py``): what people change travels as small Yjs updates, which are kept
in ``board_updates`` until they are folded into the board's state. Next to the state the board keeps a plain JSON
picture of its items (``snapshot``), for the overview, the search, exports and the public page; the server writes it
from the state, the browser never sends it.
"""

from __future__ import annotations

import secrets
from datetime import UTC, datetime
from typing import Any, ClassVar

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    event,
    false,
    true,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import TypeDecorator


def utcnow() -> datetime:
    return datetime.now(UTC)


class UtcDateTime(TypeDecorator[datetime]):
    """SQLite forgets the time zone. Stored as UTC, read back as UTC with the zone attached."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Any) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("naive datetime")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect: Any) -> datetime | None:
        return None if value is None else value.replace(tzinfo=UTC)


class Base(DeclarativeBase):
    pass


class Setting(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[Any] = mapped_column(JSON, nullable=True)


OPERATOR = "operator"
MEMBER = "member"
ROLES = (OPERATOR, MEMBER)
#: Days a deleted account can be brought back (the shared account module, ``manage.DELETE_DAYS``).
DELETE_GRACE_DAYS = 30

SIGN_IN_PASSWORD = "password"
SIGN_IN_OIDC = "oidc"

#: Rights in a space, each one including the ones before it: reading; editing (boards, the trash); managing
#: (sharing, public pages, renaming or deleting the space). The names of the shared
#: module teilen (since 0.11.0): ``edit`` was ``write`` before; ``db.rename_rights`` turns the rows of before,
#: ``rights.normal_role`` a ``write`` that still arrives (a program of before, a backup of before). ``WRITE`` stays the
#: name in the code for the middle right.
READ = "read"
EDIT = "edit"
WRITE = EDIT
MANAGE = "manage"
SPACE_ROLES = (READ, EDIT, MANAGE)
#: The middle right as 0.10.0 named it: still said where a program of before reads it (``/api/v1``).
FORMER_EDIT = "write"


class Space(Base):
    """A place for boards, as in nexlore: its members and their rights decide who sees the boards in it."""

    __tablename__ = "spaces"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    color: Mapped[str] = mapped_column(String(16), default="#ff8a70")
    #: Its symbol (since 0.13.0): a lucide name of the kit's catalogue (``services/marks.py``), "" for none (a dot in
    #: its colour then).
    icon: Mapped[str] = mapped_column(String(40), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    #: Left from the coupling to the directory service (gone since the module pass): kept as it was, never read.
    external_id: Mapped[str] = mapped_column(String(40), default="")
    #: Set when a manager deleted the space; it lies in the bin with its boards for 30 days.
    deleted_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: Left from the coupling to the directory service: kept, never read.
    suite_dropped_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)


class Account(Base):
    """A person. The first account is the operator; the others come by invitation or through OIDC."""

    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    #: Lower case, the name people sign in with. What people see is the display name, when there is one.
    name: Mapped[str] = mapped_column(String(64), unique=True)
    display_name: Mapped[str] = mapped_column(String(80), default="")
    #: The version whose "What's new" the account has read or put away.
    whats_new_seen: Mapped[str] = mapped_column(String(32), default="")
    role: Mapped[str] = mapped_column(String(16), default=MEMBER)
    sign_in: Mapped[str] = mapped_column(String(16), default=SIGN_IN_PASSWORD)
    #: Argon2id. Empty for accounts that sign in through OIDC only.
    password_hash: Mapped[str] = mapped_column(String(255), default="")
    #: When the password was set last (the box Password, the shared account module); None: before this was kept.
    password_changed_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    email: Mapped[str] = mapped_column(String(255), default="")
    #: The address **counts** (signing in, a forgotten password, notices; the shared account module). Every address
    #: of 0.10.0 counts, also one taken over from a provider.
    email_confirmed: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    #: Somebody opened a link mailed to the address (a confirmation link). 0.10.0 mailed none; the first start of the
    #: module pass marks every address that counts (E23, ``services/konten_wanderung``).
    email_proven: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    #: Where ``email`` came from: "" (an invitation, typed by hand, or from before this was kept) or
    #: ``provider`` (a sign-in provider's address). An address from a provider goes with the account's last link (the
    #: shared sign-in module). ``server_default`` on this and the next two: 0.3 does not know the columns and still
    #: writes accounts on a database this version made.
    email_source: Mapped[str] = mapped_column(String(16), default="", server_default="")
    #: The address a provider knows the account by, offered on the account page to an account with a password (it
    #: takes it only when it says so); empty when there is nothing to offer. ``provider_email_off``: the address the
    #: account said "don't ask again" to.
    provider_email: Mapped[str] = mapped_column(String(255), default="", server_default="")
    provider_email_off: Mapped[str] = mapped_column(String(255), default="", server_default="")
    #: The name of the provider whose address is offered, as on its button (``offered_email_provider``).
    provider_email_from: Mapped[str] = mapped_column(String(80), default="", server_default="")
    #: Before the sign-in provider list: the subject of the one provider of the settings, which became a link of the
    #: entry ``oidc`` (``oidc_links``) and stays readable as the way back.
    oidc_subject: Mapped[str] = mapped_column(String(255), default="")
    #: The interface language chosen in the account menu; empty: the browser's.
    language: Mapped[str] = mapped_column(String(16), default="")
    #: Left from the coupling to the directory service: kept, never read.
    suite_person: Mapped[str] = mapped_column(String(64), default="")
    #: Left from the coupling to the directory service: kept, never read.
    oidc_subject_local: Mapped[str] = mapped_column(String(255), default="")
    #: The browser's language at the last sign-in (``de``, ``en``): what a mail to the account is written in while
    #: ``language`` is empty.
    browser_language: Mapped[str] = mapped_column(String(16), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    last_seen_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: Set when the operator blocked the account: no sign-in, sessions end at once.
    blocked_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: Set when the operator deleted the account. It counts as blocked; for 30 days the operator can bring it back,
    #: then it goes for good (the shared account module, ``manage``).
    deleted_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: The password was set through a reset link of the operator: the account hears so at its next sign-in.
    password_reset_notice: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    #: The second factor (``services/totp.py``): the seed encrypted with the server secret, empty while off; the
    #: recovery codes as a JSON list of SHA-256 hashes; the time step of the last code taken (no replay).
    totp_secret_enc: Mapped[str] = mapped_column(Text, default="")
    totp_recovery: Mapped[str] = mapped_column(Text, default="")
    totp_last_step: Mapped[int] = mapped_column(Integer, default=0)
    #: An authenticator being set up (the shared account module): its seed sealed in a context of its own, waiting
    #: ten minutes for its first code; it survives a restart. Never a factor while it waits.
    totp_pending: Mapped[str] = mapped_column(Text, default="", server_default="")
    totp_pending_until: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: The profile picture (``services/avatars.py``): a square WebP drawn anew, loaded only when asked for.
    avatar: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)
    avatar_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: "" for a picture the person set (and every picture of 0.10.0), ``provider`` for one taken from a provider.
    avatar_source: Mapped[str] = mapped_column(String(16), default="", server_default="")
    #: The random user handle of the account's passkeys (WebAuthn), made with the first passkey and kept.
    passkey_handle: Mapped[str] = mapped_column(String(64), default="", server_default="")
    #: "A mail at a new sign-in" (on from the start): a browser that never signed in as the account before.
    new_sign_in_mail: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    #: The password was set through a link: where it came from (``self``, ``operator``, ``server``), "" for none.
    new_password_origin: Mapped[str] = mapped_column(String(16), default="", server_default="")
    #: Light, dark or as the system (``light``, ``dark``, ``system``; "" chose nothing yet), kept at the account on
    #: every device; the first load takes the browser's value of before once (``profiles.adopt_theme``).
    theme: Mapped[str] = mapped_column(String(16), default="", server_default="")
    #: The account's own preferences (snapping, dots on the board, start page); only what it chose.
    preferences: Mapped[Any] = mapped_column(JSON, nullable=True)
    #: The right "Immich erlaubt" (konten 1.3.0, module immich): on until the operator takes it; the operator's switch
    #: for the whole server (``immich_allowed`` in the settings) stays above it. An account of before gets it on with
    #: the column (``db._add_missing_columns``).
    immich_allowed: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    #: What the device cookies of this account are signed with (``security.device_token``): random per account, so
    #: an account made later under the id of a deleted one knows none of its browsers, and drawn anew on a new
    #: password, a block or unblock, "sign out everywhere" and a reset second factor, so no browser from before counts
    #: as known any more. Empty (accounts from before it existed): no device is known until the next sign-in.
    device_key: Mapped[str] = mapped_column(String(64), default="")
    #: Left from the coupling to the directory service: kept, never read.
    suite_signed_out: Mapped[str] = mapped_column(String(64), default="")
    #: Not stored. Set on the account an API token acts as when the token may see only some spaces.
    key_spaces: ClassVar[frozenset[int] | None] = None
    #: Not stored. True on the account a token acts as: a program never has the operator's powers over other
    #: people's spaces, even when its account is the operator's.
    via_key: ClassVar[bool] = False
    #: Not stored. True on the account of a session that came through a provider which checks the second factor.
    provider_checked: ClassVar[bool] = False

    @property
    def shown_name(self) -> str:
        return self.display_name or self.name


def new_device_key() -> str:
    return secrets.token_urlsafe(24)


@event.listens_for(Account, "before_insert")
def _first_device_key(_mapper: Any, _connection: Any, target: Account) -> None:
    if not target.device_key:
        target.device_key = new_device_key()


@event.listens_for(Account.password_hash, "set")
@event.listens_for(Account.blocked_at, "set")
@event.listens_for(Account.deleted_at, "set")
def _forget_devices(target: Account, value: Any, old: Any, _initiator: Any) -> None:
    """A new password, a block or an unblock: the browsers known before are not known any more, whatever the way it
    happens (here or by the operator)."""
    if value != old:
        target.device_key = new_device_key()


class AuthSession(Base):
    """A browser session. Only the hash of the token is stored; the token itself lives in the cookie."""

    __tablename__ = "auth_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UtcDateTime)
    last_seen_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    ip: Mapped[str] = mapped_column(String(64), default="")
    user_agent: Mapped[str] = mapped_column(String(255), default="")
    #: This sign-in came through a provider that checks the second factor itself (the entry's switch was on): the
    #: operator's "second factor required" does not force a setup for this session, whatever the account is.
    provider_checked: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    #: The id the list "Signed-in devices" names the session by (the token's hash never leaves the server). Sessions of
    #: 0.10.0 get one at the first start (``services/konten_wanderung``).
    uid: Mapped[str | None] = mapped_column(String(32), nullable=True, unique=True, index=True)
    #: "Stay signed in": 30 days from the last use, sliding; without it the session ends with the browser and lives
    #: at most 12 hours. Sessions of 0.10.0 were all remembered (30 days).
    remember: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    #: ``full``, or ``setup``: the session may only set up the second factor the operator requires (15 minutes).
    stage: Mapped[str] = mapped_column(String(8), default="full", server_default="full")
    #: ``browser``; ``waiting`` a sign-in that waits for its second factor (the shared account module's kinds).
    kind: Mapped[str] = mapped_column(String(8), default="browser", server_default="browser")


class OidcProvider(Base):
    """A sign-in provider (OpenID Connect), one row each; the columns as the shared sign-in blueprint names them. Read
    and written only through ``services/oidc_store.py`` for the shared module ``vendor/nexoidc``."""

    __tablename__ = "oidc_providers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    #: Part of the callback address ``/api/oidc/<slug>/callback``; fixed once made.
    slug: Mapped[str] = mapped_column(String(40), unique=True)
    #: The name on the sign-in button.
    label: Mapped[str] = mapped_column(String(64))
    #: Stored without blanks and without a slash at the end.
    issuer: Mapped[str] = mapped_column(String(500))
    client_id: Mapped[str] = mapped_column(String(255))
    #: Encrypted with the server secret under the context ``oidc-provider:<id>``; empty for a public client.
    client_secret_enc: Mapped[str] = mapped_column(Text, default="")
    scopes: Mapped[str] = mapped_column(String(500), default="openid profile email")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    #: "New people get an account": off from the start.
    auto_create: Mapped[bool] = mapped_column(Boolean, default=False)
    #: "The provider checks the second factor itself": on from the start.
    trusts_second_factor: Mapped[bool] = mapped_column(Boolean, default=True)
    #: "" by hand, "authentik" made by the authentik button; an older coupled value counts as by hand (oidc 1.3.0).
    managed: Mapped[str] = mapped_column(String(20), default="")
    position: Mapped[int] = mapped_column(Integer, default=0)
    #: A callback path the provider knew before (a migration sets it); "" is the standard one.
    redirect_path: Mapped[str] = mapped_column(String(300), default="")
    #: The redirect address the authentik button registered at authentik the last time ("" for none; an entry of
    #: before 1.0.10 has none). The card reports ``stale`` when today's address is another.
    registered_redirect: Mapped[str] = mapped_column(String(500), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class ProviderSpace(Base):
    """The space whoever signs in through a provider for the first time has a right in (``services/provider_spaces``).
    At most one per provider."""

    __tablename__ = "provider_spaces"

    provider_id: Mapped[int] = mapped_column(ForeignKey("oidc_providers.id", ondelete="CASCADE"), primary_key=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(16), default=EDIT)


class ProviderWelcome(Base):
    """An account that was let into a space by its provider once. Taken out of the space, it is not let in again by
    linking itself anew or by the space being chosen again."""

    __tablename__ = "provider_welcomes"

    space_id: Mapped[int] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True, index=True)


class OidcLink(Base):
    """One identity at one provider, bound to one account. Found only by ``(provider_id, subject)``, never by an
    address: ``email`` is for display."""

    __tablename__ = "oidc_links"
    __table_args__ = (
        UniqueConstraint("provider_id", "subject"),
        UniqueConstraint("provider_id", "account_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("oidc_providers.id", ondelete="CASCADE"), index=True)
    subject: Mapped[str] = mapped_column(String(255))
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    #: The ``iss`` of the token that made the link (with Entra ``common`` the real tenant).
    issuer: Mapped[str] = mapped_column(String(500))
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    last_used_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)


class Membership(Base):
    """An account's right in a space. A space without any member belongs to the operator."""

    __tablename__ = "memberships"

    space_id: Mapped[int] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(16), default=READ)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class MovedTeamRight(Base):
    """A right a person got from a team, moved to a share of its own when teams went (0.12.0, ``db.move_team_rights``).

    Until 0.11.0 a space could give a team a right, and everybody in the team had it (the higher of own and team right
    counted). 0.12.0 knows people only, as every nex app: at the first start each person in a team got a share of its
    own with the team's right, unless it had the same or a higher one already. This row says what happened: the right
    taken from the team (``role``) and the own right before (``before``, None when the person had none). The tables of
    the teams (``teams``, ``team_members``, ``team_grants``) stayed untouched and unread in 0.12.0 and are deleted since
    0.13.0 (``db.drop_team_tables``), right after the move. A row here keeps a later start from moving the same right
    again (a share the managers took back since stays taken back)."""

    __tablename__ = "moved_team_rights"

    space_id: Mapped[int] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(16))
    before: Mapped[str | None] = mapped_column(String(16), nullable=True)
    moved_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class Invite(Base):
    """A link that lets somebody in: into nexcanvas (a new account) and, when it names a space, into that space with a
    right. Only the hash of the token is stored; used once, then gone."""

    __tablename__ = "invites"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    space_id: Mapped[int | None] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True)
    #: The right in the space; empty for an invitation into nexcanvas only.
    space_role: Mapped[str] = mapped_column(String(16), default="")
    email: Mapped[str] = mapped_column(String(255), default="")
    #: What the one who invited gave as the display name (the form shows it); invitations of 0.10.0 have none.
    display_name: Mapped[str] = mapped_column(String(80), default="", server_default="")
    #: The link went by mail to ``email``: whoever comes through it proved the address.
    mailed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    created_by: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UtcDateTime)


class PasswordReset(Base):
    """A link for a new password: "Forgot your password?" by mail, the operator's link under Accounts, or the
    emergency command. The person sets the new password themselves. Only the hash of the token is stored; used once,
    then gone; one per account."""

    __tablename__ = "password_resets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UtcDateTime)
    #: ``self`` ("Forgot your password?"), ``operator`` (under Accounts) or ``server`` (the emergency command).
    origin: Mapped[str] = mapped_column(String(16), default="operator", server_default="operator")


class SpaceNotice(Base):
    """Something about a space an account should know or answer: an invitation by name (accepted or declined; nobody
    becomes a member without saying yes), or a change the operator made in a space it does not manage."""

    __tablename__ = "space_notices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    space_id: Mapped[int | None] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True)
    space_name: Mapped[str] = mapped_column(String(255), default="")
    #: ``invite``, or what the operator did: ``operator_added``, ``operator_role``, ``operator_removed``; and, without
    #: a space, ``operator_unlinked`` (it took the account's link to the provider named in ``subject``, routers/oidc).
    kind: Mapped[str] = mapped_column(String(24))
    role: Mapped[str] = mapped_column(String(16), default="")
    #: Who did it: the account (``actor_id``), shown by its name of now; ``actor`` is the name it had then, shown only
    #: when the account is gone.
    actor: Mapped[str] = mapped_column(String(64), default="")
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    #: Whom it concerns (``operator_*``): the account (``subject_id``) by its name of now, ``subject`` the name it had
    #: then; for ``operator_unlinked`` ``subject`` is the provider's name and ``subject_id`` stays empty.
    subject: Mapped[str] = mapped_column(String(64), default="")
    subject_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    done_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)


class Board(Base):
    """A board in a space. Its content is a Yjs document: ``state`` holds it folded up to ``folded_seq``, the
    updates after that wait in ``board_updates``."""

    __tablename__ = "boards"

    #: Short and random, so addresses do not reveal how many boards there are.
    id: Mapped[str] = mapped_column(String(24), primary_key=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    #: Its symbol and colour (since 0.13.0): a lucide name of the kit's catalogue and ``#rrggbb``, "" for none (the
    #: board's own layout mark in the colour of the text then).
    icon: Mapped[str] = mapped_column(String(40), default="")
    color: Mapped[str] = mapped_column(String(16), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    #: Who changed it last: the account (``updated_by_id``), shown by its name of now; ``updated_by`` is the name it
    #: had then, kept for an account that is gone.
    updated_by: Mapped[str] = mapped_column(String(64), default="")
    updated_by_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    state: Mapped[bytes] = mapped_column(LargeBinary, default=b"", deferred=True)
    folded_seq: Mapped[int] = mapped_column(Integer, default=0)
    #: The items and lines as plain JSON, written by the server from the state (see the module comment).
    snapshot: Mapped[Any] = mapped_column(JSON, nullable=True, deferred=True)
    item_count: Mapped[int] = mapped_column(Integer, default=0)
    #: Every word on the board, folded, for the search.
    words: Mapped[str] = mapped_column(Text, default="", deferred=True)


class BoardUpdate(Base):
    """One Yjs update, kept until it is folded into the board's state."""

    __tablename__ = "board_updates"

    seq: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    board_id: Mapped[str] = mapped_column(ForeignKey("boards.id", ondelete="CASCADE"), index=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class BoardVersion(Base):
    """A board as it was, kept now and then while people work on it, to go back to."""

    __tablename__ = "board_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    board_id: Mapped[str] = mapped_column(ForeignKey("boards.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    #: Who changed the board since the version before: the accounts (``authors_by_id``, a JSON list of
    #: ``{"id", "name"}`` with the name they had then), shown by their names of now; ``authors`` the names as text, as
    #: 0.10.0 kept them (versions of before that name nobody here any more stay text only).
    authors: Mapped[str] = mapped_column(String(500), default="")
    authors_by_id: Mapped[Any] = mapped_column(JSON, nullable=True)
    state: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    item_count: Mapped[int] = mapped_column(Integer, default=0)


class Media(Base):
    """A photo or file put on a board. The bytes lie in the media folder under the id; the space's rights apply."""

    __tablename__ = "media"
    __table_args__ = (Index("media_space_hash", "space_id", "sha256"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    name: Mapped[str] = mapped_column(String(255))
    #: What the content is, found from the bytes, never from the name.
    kind: Mapped[str] = mapped_column(String(16))
    mime: Mapped[str] = mapped_column(String(100))
    size: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    width: Mapped[int] = mapped_column(Integer, default=0)
    height: Mapped[int] = mapped_column(Integer, default=0)
    pages: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class Favorite(Base):
    """A board an account starred."""

    __tablename__ = "favorites"

    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True)
    board_id: Mapped[str] = mapped_column(ForeignKey("boards.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class Visit(Base):
    """When an account last opened a board, for "Recent"."""

    __tablename__ = "visits"

    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True)
    board_id: Mapped[str] = mapped_column(ForeignKey("boards.id", ondelete="CASCADE"), primary_key=True)
    opened_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class Share(Base):
    """A public read-only page of a board: anybody with the link looks, nobody changes anything."""

    __tablename__ = "shares"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    #: The secret part of the address. Kept, so the link can be copied again; it only ever opens this one board.
    token: Mapped[str] = mapped_column(String(64), unique=True)
    board_id: Mapped[str] = mapped_column(ForeignKey("boards.id", ondelete="CASCADE"), unique=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    expires_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: Argon2id; empty: no password.
    password_hash: Mapped[str] = mapped_column(String(255), default="")


class ShapePackage(Base):
    """A package of shapes, installed for one space or, without a space, for the whole server. ``data`` is
    the package as ``services/shapepacks`` checked it; nothing else is ever kept."""

    __tablename__ = "shape_packages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    space_id: Mapped[int | None] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True, index=True)
    data: Mapped[Any] = mapped_column(JSON)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class BoardTemplate(Base):
    """A board kept as a starting point, for one space or, without a space, for the whole server. ``content``
    is the picture as ``services/boards`` checks a new board's content: items, lines, background, shapes."""

    __tablename__ = "board_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    space_id: Mapped[int | None] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    content: Mapped[Any] = mapped_column(JSON)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class ApiToken(Base):
    """A token an account made for programs (``/api/v1``). Only the SHA-256 is stored."""

    __tablename__ = "api_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    #: ``read`` or ``write``.
    level: Mapped[str] = mapped_column(String(8))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    prefix: Mapped[str] = mapped_column(String(16))
    #: The ids of the spaces the token may see, of those its account may read; empty (None): all of them.
    spaces: Mapped[Any] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    last_used_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    blocked_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    warned_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)


__all__ = [
    "EDIT",
    "FORMER_EDIT",
    "MANAGE",
    "MEMBER",
    "OPERATOR",
    "READ",
    "ROLES",
    "SIGN_IN_OIDC",
    "SIGN_IN_PASSWORD",
    "SPACE_ROLES",
    "WRITE",
    "Account",
    "ApiToken",
    "AuthSession",
    "Base",
    "Board",
    "BoardTemplate",
    "BoardUpdate",
    "BoardVersion",
    "Favorite",
    "Invite",
    "Media",
    "Membership",
    "MovedTeamRight",
    "PasswordReset",
    "Setting",
    "ShapePackage",
    "Share",
    "Space",
    "SpaceNotice",
    "Visit",
    "utcnow",
]
