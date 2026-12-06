"""The space of a sign-in provider: whoever signs in through it for the first time has a right there at once, so nobody
has to be let in by hand.

The right is an ordinary share (``memberships``): given once, when an identity at the provider is bound to an account
(a new account, or one that links itself), and to the accounts bound already when the operator chooses the space.
Whoever is taken out of the space afterwards stays out (``ProviderWelcome``). Only ever raised, never lowered
(``accounts.grant``), and never ``manage``.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import EDIT, MANAGE, READ, Account, Membership, OidcLink, ProviderSpace, ProviderWelcome, Space
from . import accounts, rights

ROLES = (READ, EDIT)


def choices(db: Session, operator: Account) -> list[Space]:
    """The spaces the operator may choose: those it may share itself. Not the spaces of others it only manages through
    its powers; there the members would have to be told of everybody who comes."""
    rows = db.scalars(select(Space).where(Space.deleted_at.is_(None)).order_by(Space.name))
    return [space for space in rows if rights.sharing_role_in(db, operator, space.id) == MANAGE]


def chosen(db: Session, provider_id: int) -> ProviderSpace | None:
    """The provider's space; none while the space is in the trash."""
    entry = db.get(ProviderSpace, provider_id)
    if entry is None:
        return None
    space = db.get(Space, entry.space_id)
    return entry if space is not None and space.deleted_at is None else None


def choose(db: Session, operator: Account, provider_id: int, space_id: int | None, role: str) -> None:
    """Sets the provider's space, or none, and lets in the accounts bound to the provider already. Who has a right in
    the space of before keeps it. The caller checked the provider and commits."""
    entry = db.get(ProviderSpace, provider_id)
    if space_id is None:
        if entry is not None:
            db.delete(entry)
        return
    if role not in ROLES:
        raise rights.RightsError("invalid_role", "Unknown right.", 422)
    if space_id not in {space.id for space in choices(db, operator)}:
        raise rights.RightsError("not_found", "Not found.", 404)
    if entry is None:
        db.add(ProviderSpace(provider_id=provider_id, space_id=space_id, role=role))
    else:
        entry.space_id, entry.role = space_id, role
    # A space nobody has is the operator's; with a first member it would stop being theirs (``accounts.redeem``).
    if not rights.owned(db, space_id):
        accounts.grant(db, operator, space_id, MANAGE)
    db.flush()
    for account_id in db.scalars(select(OidcLink.account_id).where(OidcLink.provider_id == provider_id)).all():
        welcome(db, provider_id, account_id)


def welcome(db: Session, provider_id: int, account_id: int) -> None:
    """Gives an account bound to the provider its right in the provider's space, if there is one. A space in the trash
    counts too: the right shows when the space comes back. An account let in before that has no right any more was taken
    out or left."""
    entry = db.get(ProviderSpace, provider_id)
    account = db.get(Account, account_id)
    if entry is None or account is None:
        return
    key = (entry.space_id, account_id)
    if db.get(ProviderWelcome, key) is None:
        db.add(ProviderWelcome(space_id=entry.space_id, account_id=account_id))
    elif db.get(Membership, key) is None:
        return
    accounts.grant(db, account, entry.space_id, entry.role)
    db.flush()
