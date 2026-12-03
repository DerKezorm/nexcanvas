"""Cards from the other nex apps on a board, over HTTP (``services/partners.py``, module verbinden 0.4.0, V65 and V66):
whether nexfolk and nexnotes are connected, the searches of the dialogs "Kontakt …" and "Aus nexnotes", taking a
contact or notes for a board, and "Auffrischen". Browser sessions only; every route only reads at the partner (N1).
"""

from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Path, Query
from pydantic import BaseModel, Field

from ..deps import Account, DbSession
from ..services import partners
from ..services.partners import PartnerError

router = APIRouter(prefix="/api/partners", tags=["partners"])

BoardId = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{6,40}$")]
ThingId = Annotated[str, Field(min_length=1, max_length=64)]
Fields = list[Literal["photo", "name", "company", "phones", "emails"]]


class TakeCardIn(BaseModel):
    board_id: BoardId
    #: The fields of the contact that go on the board; photo, name and company unless chosen otherwise.
    fields: Fields | None = Field(default=None, max_length=5)


class TakeNotesIn(BaseModel):
    board_id: BoardId
    ids: list[ThingId] = Field(min_length=1, max_length=partners.MAX_IDS)


class Wanted(BaseModel):
    id: ThingId
    fields: Fields | None = Field(default=None, max_length=5)
    #: The tag of the photo the card shows (nexfolk): read again only when nexfolk names another.
    tag: str | None = Field(default=None, max_length=100)


class RefreshIn(BaseModel):
    board_id: BoardId
    cards: list[Wanted] = Field(min_length=1, max_length=200)


def _run(work: Any) -> Any:
    try:
        return work()
    except PartnerError as exc:
        raise exc.http() from exc


@router.get("", summary="Which other nex apps the account is connected with, for the cards on a board")
def connected(account: Account, db: DbSession) -> dict[str, bool]:
    return partners.status(db, account)


@router.get("/nexfolk/cards", summary="The account's contacts in nexfolk that hold the words")
def search_cards(account: Account, db: DbSession, q: Annotated[str, Query(max_length=200)] = "") -> dict[str, Any]:
    return _run(lambda: partners.search_cards(db, account, q))


@router.post("/nexfolk/cards/{contact_id}/take", summary="A contact from nexfolk for a board, with the fields chosen")
def take_card(contact_id: Annotated[str, Path(min_length=1, max_length=64)], body: TakeCardIn, account: Account,
              db: DbSession) -> dict[str, Any]:
    return _run(lambda: partners.take_card(db, account, body.board_id, contact_id, list(body.fields or []) or None))


@router.get("/nexnotes/notes", summary="The account's notes in nexnotes that hold the words, the last changed first")
def search_notes(account: Account, db: DbSession, q: Annotated[str, Query(max_length=200)] = "") -> dict[str, Any]:
    return _run(lambda: partners.search_notes(db, account, q))


@router.post("/nexnotes/notes/take", summary="Notes from nexnotes for a board, as they are now")
def take_notes(body: TakeNotesIn, account: Account, db: DbSession) -> dict[str, Any]:
    return _run(lambda: partners.take_notes(db, account, body.board_id, list(body.ids)))


@router.post("/{partner}/refresh", summary="Cards on a board read again over the connection of the one who clicks")
def refresh(partner: Literal["nexfolk", "nexnotes"], body: RefreshIn, account: Account,
            db: DbSession) -> dict[str, Any]:
    wanted = [{"id": one.id, "fields": list(one.fields) if one.fields else None, "tag": one.tag} for one in body.cards]
    return _run(lambda: partners.refresh(db, account, body.board_id, partner, wanted))
