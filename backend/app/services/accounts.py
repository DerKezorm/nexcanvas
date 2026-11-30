"""Accounts: the first is the operator, the others come by invitation or through OIDC.

An invitation is a link with an end date. It may name a space and a right in it: whoever follows it gets an account
(when they have none yet) and that right. Signed in already, following it only adds the right. Every account may
invite into the spaces it manages; the operator also invites into nexcanvas without a space.

Setting up, signing in, the profile, a forgotten password and the operator's account functions run through the shared
account module (``vendor/nexkonten``, store ``services/konten_store.py``). What stays here is nexcanvas' own: the
invitations and the rights they bring into a space, the lock of an account, the own password changed under Security.
"""

from __future__ import annotations

import logging
import re
import secrets
from datetime import timedelta
from functools import lru_cache
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from ..models import (
    MANAGE,
    MEMBER,
    ROLES,
    SIGN_IN_PASSWORD,
    SPACE_ROLES,
    Account,
    Invite,
    Membership,
    utcnow,
)
from ..security import LOCK_MINUTES, MAX_FAILURES, MIN_PASSWORD, hash_password, hash_token, verify_password
from ..vendor import nexwasneu

logger = logging.getLogger("nexcanvas.auth")

NAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9._-]{1,63}$")
#: Enough to catch a typo, not a validation of the address: the mail server has the last word.
#: No control character (NUL, ESC, DEL and C1 went through into the mail before), and ``\Z``: ``$`` lets a
#: closing line break pass.
_PART = r"[^@\s<>,;\x00-\x1f\x7f-\x9f]+"
EMAIL_PATTERN = re.compile(rf"^{_PART}@{_PART}\.{_PART}\Z")
#: How long an invitation may run, in days; the one who invites picks within this.
INVITE_DAYS = (1, 7, 30)


class AccountError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, **extra: Any) -> None:
        super().__init__(message)
        self.code, self.message, self.status = code, message, status
        #: Values the answer carries next to the code (``minimum`` of a password), as the shared module's errors.
        self.extra = extra


def count(db: Session) -> int:
    return int(db.scalar(select(func.count()).select_from(Account)) or 0)


def by_name(db: Session, name: str) -> Account | None:
    return db.scalar(select(Account).where(Account.name == name.strip().lower()))


def check_name(db: Session, name: str) -> str:
    cleaned = name.strip().lower()
    if not NAME_PATTERN.match(cleaned):
        raise AccountError("invalid_account_name", "Use 2 to 64 letters, digits, dots, dashes or underscores.", 422)
    if by_name(db, cleaned) is not None:
        raise AccountError("name_taken", "This name is already taken.", 409)
    return cleaned


def create_with_password(db: Session, name: str, password: str, role: str = MEMBER, *, commit: bool = True) -> Account:
    if role not in ROLES:
        raise ValueError("unknown role")
    account = Account(
        name=check_name(db, name),
        role=role,
        sign_in=SIGN_IN_PASSWORD,
        password_hash=hash_password(password),
        whats_new_seen=nexwasneu.seen_for_new_account(),
    )
    db.add(account)
    if commit:
        db.commit()
    else:
        db.flush()
    logger.info("Account created name=%s role=%s sign_in=password", account.name, role)
    return account


def setup_code() -> str:
    """What the first account must bring: ``NEXCANVAS_SETUP_TOKEN`` (16 characters or more), else a code made at start
    and written to the log (the shared account module, ``setup.setup_code``)."""
    from ..vendor.nexkonten import setup

    return setup.setup_code()


def announce_setup_code(db: Session) -> None:
    """At start, while nobody has set nexcanvas up: the code in the log (the shared account module)."""
    from ..vendor.nexkonten import setup
    from .konten_store import KontenStore

    setup.announce_setup(KontenStore(db))


def check_password_rule(password: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise AccountError("password_too_short", f"Use at least {MIN_PASSWORD} characters.", 422,
                           minimum=MIN_PASSWORD)


@lru_cache(maxsize=1)
def _dummy_hash() -> str:
    """A hash to verify against for an unknown name: the answer takes as long as for a wrong password."""
    return hash_password(secrets.token_urlsafe(24))


def is_locked(account: Account) -> bool:
    return account.locked_until is not None and account.locked_until > utcnow()


def note_failure(db: Session, account: Account) -> None:
    """A wrong password: counted per account, locked after too many, whoever the sender is."""
    account.failed_logins += 1
    if account.failed_logins >= MAX_FAILURES:
        account.locked_until = utcnow() + timedelta(minutes=LOCK_MINUTES)
        account.failed_logins = 0
        logger.warning("Account locked after %s failures name=%s minutes=%s", MAX_FAILURES, account.name, LOCK_MINUTES)
    else:
        logger.warning(
            "Check failed name=%s (%s of %s before lockout)", account.name, account.failed_logins, MAX_FAILURES
        )
    db.commit()


def note_success(db: Session, account: Account) -> None:
    account.failed_logins = 0
    account.locked_until = None
    account.last_seen_at = utcnow()
    db.commit()


def check_password(account: Account, password: str) -> bool:
    return account.sign_in == SIGN_IN_PASSWORD and verify_password(password, account.password_hash)


def change_password(db: Session, account: Account, current: str, new: str) -> None:
    if not verify_password(current, account.password_hash):
        raise AccountError("wrong_password", "The current password is wrong.", 401)
    if new == current:
        # Taken before, and it ended the other sessions as if something had changed.
        raise AccountError("password_unchanged", "The new password is the same as the current one.", 422)
    account.password_hash = hash_password(new)
    account.password_changed_at = utcnow()
    db.commit()
    logger.info("Password changed name=%s", account.name)


# --- Invitations ---------------------------------------------------------------------------------------------------


def create_invite(
    db: Session, by: Account, *, space_id: int | None, space_role: str, days: int, email: str = "",
    display_name: str = "",
) -> tuple[Invite, str]:
    if days not in INVITE_DAYS:
        raise AccountError("invalid_days", "Choose 1, 7 or 30 days.", 422)
    if space_id is None and space_role:
        raise AccountError("invalid_role", "A right needs a space.", 422)
    if space_id is not None and space_role not in SPACE_ROLES:
        raise AccountError("invalid_role", "Unknown right.", 422)
    token = secrets.token_urlsafe(24)
    invite = Invite(
        token_hash=hash_token(token), space_id=space_id, space_role=space_role, email=email.strip()[:255],
        display_name=display_name[:80], created_by=by.id, expires_at=utcnow() + timedelta(days=days),
    )
    db.add(invite)
    db.commit()
    logger.info("Invite created by=%s space_id=%s role=%s", by.name, space_id, space_role or "-")
    return invite, token


def expired(invite: Invite) -> bool:
    return invite.expires_at <= utcnow()


def still_valid(db: Session, invite: Invite) -> bool:
    """An invitation into a space counts only while the one who made it still manages the space (a manager who lost
    the right must not keep bringing people in with an old link), and while that one is neither blocked nor deleted.
    Whether it ran out is the caller's question."""
    from . import rights

    if invite.space_id is None:
        return True
    creator = db.get(Account, invite.created_by) if invite.created_by else None
    if creator is None or creator.blocked_at is not None or creator.deleted_at is not None:
        return False
    return rights.at_least(rights.role_in(db, creator, invite.space_id), MANAGE)


def find_invite(db: Session, token: str) -> Invite | None:
    """A usable invitation: not run out, and still valid (``still_valid``)."""
    invite = db.scalar(select(Invite).where(Invite.token_hash == hash_token(token)))
    if invite is None or invite.expires_at <= utcnow() or not still_valid(db, invite):
        return None
    return invite


def invite_expired(db: Session, token: str) -> bool:
    """Whether the link's invitation is still there and only expired (to say so instead of "not valid any more")."""
    invite = db.scalar(select(Invite).where(Invite.token_hash == hash_token(token)))
    return invite is not None and invite.expires_at <= utcnow()


def consume(db: Session, invite: Invite) -> bool:
    """Takes the invitation away, in the open transaction; False when another request took it first. Of two requests
    at the same moment the database lets exactly one delete the row, so a link is used once whatever the timing."""
    try:
        return int(db.execute(delete(Invite).where(Invite.id == invite.id)).rowcount or 0) == 1
    except OperationalError:
        db.rollback()
        return False


def grant(db: Session, account: Account, space_id: int, role: str) -> None:
    """Gives an account a right in a space; a right it has already is only ever raised, never lowered, this way."""
    membership = db.get(Membership, (space_id, account.id))
    if membership is None:
        db.add(Membership(space_id=space_id, account_id=account.id, role=role))
    elif SPACE_ROLES.index(role) > SPACE_ROLES.index(membership.role):
        membership.role = role


def redeem(db: Session, invite: Invite, account: Account, *, consumed: bool = False, commit: bool = True) -> None:
    """The invitation is used: it goes first (``consume``), then its right goes to the account. Into a space without
    members and teams (the operator's) the one who invited comes along as manager: with a first member the
    space would otherwise stop being theirs at the very moment they share it. ``commit`` False leaves the
    transaction open (a new account through a provider is committed together with its link)."""
    if not consumed and not consume(db, invite):
        db.rollback()
        raise AccountError("invite_invalid", "This invitation is not valid any more.", 404)
    if invite.space_id is not None and invite.space_role:
        from . import rights

        inviter = db.get(Account, invite.created_by) if invite.created_by else None
        if not rights.owned(db, invite.space_id) and inviter is not None and inviter.id != account.id:
            grant(db, inviter, invite.space_id, MANAGE)
        grant(db, account, invite.space_id, invite.space_role)
    if commit:
        db.commit()
    else:
        db.flush()
    logger.info("Invite used name=%s space_id=%s", account.name, invite.space_id)


def invites_of(db: Session, *, space_id: int | None, all_spaces: bool = False, expired_too: bool = False
               ) -> list[Invite]:
    """Open invitations; ``expired_too``: also those that ran out, until withdrawn (the operator's list, konten
    0.3.10)."""
    query = select(Invite) if expired_too else select(Invite).where(Invite.expires_at > utcnow())
    if not all_spaces:
        query = query.where(Invite.space_id.is_(None) if space_id is None else Invite.space_id == space_id)
    return list(db.scalars(query.order_by(Invite.created_at)))


def color_keys(db: Session, accounts: list[Account]) -> dict[int, str]:
    """What the colour of a person comes from (its letter, its pointer on a board): the first username the account
    ever had (its oldest former name), else the one of now. So every colour of before stays, and a new username does
    not change it (the colour follows the account, not its name)."""
    from ..models_accounts import FormerName

    ids = [account.id for account in accounts]
    first: dict[int, str] = {}
    if ids:
        for account_id, name in db.execute(
            select(FormerName.account_id, FormerName.name).where(FormerName.account_id.in_(ids)).order_by(FormerName.id)
        ):
            first.setdefault(int(account_id), name)
    return {account.id: first.get(account.id, account.name) for account in accounts}


def color_key(db: Session, account: Account) -> str:
    return color_keys(db, [account])[account.id]
