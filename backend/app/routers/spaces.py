"""Spaces: the list with their members (for avatars and the sidebar), making, renaming, colouring, the bin.

Members and invitations are in ``routers/members.py``, sharing in the dialog of the module teilen
(``routers/sharing.py``). The rights of teams (``PUT/DELETE /api/spaces/{id}/teams/{team}``) are gone since 0.12.0:
there are no teams any more, their rights are shares of each member (``db.move_team_rights``).
"""

from __future__ import annotations

import logging
from typing import Annotated, Any

from fastapi import APIRouter
from fastapi import Path as PathParam
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from ..deps import Account, DbSession
from ..errors import error
from ..models import MANAGE, OPERATOR, Board, Membership, Space
from ..models import Account as AccountRow
from ..services import accounts, rights, spaces

logger = logging.getLogger("nexcanvas.spaces")

router = APIRouter(prefix="/api/spaces", tags=["spaces"])

SpaceId = Annotated[int, PathParam(ge=1)]


class SpaceIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    color: str | None = Field(default=None, max_length=16)
    #: A lucide name of the kit's catalogue, "" for none (since 0.13.0).
    icon: str | None = Field(default=None, max_length=80)


class SpaceChange(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    color: str | None = Field(default=None, max_length=16)
    icon: str | None = Field(default=None, max_length=80)


def _fail(exc: spaces.SpaceError | rights.RightsError) -> Exception:
    return error(exc.code, exc.text, exc.status)


def _view(db: DbSession, account: AccountRow, space: Space) -> dict[str, Any]:
    rows = db.execute(
        select(Membership, AccountRow)
        .join(AccountRow, AccountRow.id == Membership.account_id)
        # A deleted account keeps its rights for the 30 days it may come back, unseen (Bauplan E33).
        .where(Membership.space_id == space.id, AccountRow.deleted_at.is_(None))
        .order_by(AccountRow.name)
    ).all()
    keys = accounts.color_keys(db, [person for _membership, person in rows])
    count = db.scalar(
        select(func.count()).select_from(Board).where(Board.space_id == space.id, Board.deleted_at.is_(None))
    )
    return {
        "id": space.id,
        "name": space.name,
        "color": space.color,
        "icon": space.icon,
        "role": rights.role_in(db, account, space.id),
        # The right the dialog "Share" knows the account by: ``manage`` opens it; the operator managing a space of
        # others only through its powers has less here and changes the rights in its own dialog.
        "own_role": rights.sharing_role_in(db, account, space.id),
        "boards": int(count or 0),
        # Everybody who has access (since 0.12.0 the same as the members: no teams any more).
        "people": len(rows),
        "members": [
            {
                "id": person.id,
                "name": person.name,
                "color_key": keys[person.id],
                "display_name": person.display_name,
                "role": membership.role,
                "avatar": person.avatar_at.isoformat() if person.avatar_at else None,
            }
            for membership, person in rows
        ],
    }


@router.get("", summary="The spaces the own account may read")
def listing(account: Account, db: DbSession) -> list[dict[str, Any]]:
    ids = rights.readable_ids(db, account)
    rows = db.scalars(select(Space).where(Space.id.in_(ids)).order_by(Space.created_at)) if ids else []
    return [_view(db, account, space) for space in rows]


@router.post("", status_code=201, summary="Make a space; the own account manages it")
def create(payload: SpaceIn, account: Account, db: DbSession) -> dict[str, Any]:
    try:
        space = spaces.create(db, account, payload.name, payload.color, payload.icon)
    except spaces.SpaceError as exc:
        raise _fail(exc) from exc
    return _view(db, account, space)


@router.patch("/{space_id}", summary="Rename a space, or give it another colour or symbol (managers)")
def change(space_id: SpaceId, payload: SpaceChange, account: Account, db: DbSession) -> dict[str, Any]:
    try:
        space = rights.check(db, account, space_id, MANAGE)
        spaces.change(db, space, payload.name, payload.color, payload.icon)
    except (spaces.SpaceError, rights.RightsError) as exc:
        raise _fail(exc) from exc
    return _view(db, account, space)


@router.delete("/{space_id}", status_code=204, summary="Move a space with its boards to the trash (managers)")
def trash(space_id: SpaceId, account: Account, db: DbSession) -> None:
    try:
        space = rights.check(db, account, space_id, MANAGE)
    except rights.RightsError as exc:
        raise _fail(exc) from exc
    spaces.trash(db, space)
    logger.info("Space in the trash id=%s by=%s", space.id, account.name)


@router.get("/bin", summary="Spaces in the trash the own account managed")
def bin_listing(account: Account, db: DbSession) -> list[dict[str, Any]]:
    query = select(Space).where(Space.deleted_at.is_not(None))
    if account.role != OPERATOR:
        query = query.join(Membership, Membership.space_id == Space.id).where(
            Membership.account_id == account.id, Membership.role == MANAGE)
    # The operator sees every space in the bin.
    return [
        {"id": space.id, "name": space.name, "color": space.color, "icon": space.icon,
         "deleted_at": space.deleted_at.isoformat()}
        for space in db.scalars(query.order_by(Space.deleted_at.desc()))
    ]


@router.post("/{space_id}/restore", summary="Bring a space back from the trash (its managers)")
def restore(space_id: SpaceId, account: Account, db: DbSession) -> dict[str, Any]:
    space = db.get(Space, space_id)
    membership = db.get(Membership, (space_id, account.id)) if space is not None else None
    allowed = account.role == OPERATOR or (membership is not None and membership.role == MANAGE)
    if space is None or space.deleted_at is None or not allowed:
        raise error("not_found", "Not found.", 404)
    space.deleted_at = None
    db.commit()
    return _view(db, account, space)
