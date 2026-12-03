"""What nexcanvas reads of its partners over the module verbinden (0.4.0, V65 and V66): contacts from nexfolk
(``cards.read``) and notes from nexnotes (``notes.read``) as cards on a board. Plan "Entwurf nexcanvas und nexnotes
verbinden" (03.12.2026), rules N1 to N5 and the answers to F1 to F4 as proposed there:

* **N1, one way per thing:** a card on a board is a copy with its origin (partner, id, the path that opens it there).
  Every question to a partner goes through ``_get`` and is a ``GET``: nothing here can write to nexfolk or nexnotes.
* **N2, nothing by itself:** a card is read when it is put on the board and when somebody clicks "Auffrischen", never
  in the background. A contact or note gone there comes back as ``None`` (the card says so and keeps what it showed).
* **F1:** "Auffrischen" asks over the connection of the person who clicks; whoever has none does not see it.
* **N3:** a card from nexnotes cannot be written on the board; "Lösen" (in the page) makes it a note of the board
  without origin. The server keeps no row per card: the card lives in the board's document like every item.
* A contact's photo is read once over the connection, drawn anew and kept as a file of the board's space (as an upload
  or a file from Immich), so readers and guests of the board see it without a connection of their own.

The routes are ``routers/partners.py``; the page puts what they answer on the board.
"""

from __future__ import annotations

import base64
import binascii
import io
import logging
import threading
import time
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from ..errors import error
from ..models import WRITE, Account, Board
from . import media_store, rights

logger = logging.getLogger("nexcanvas.partners")

NEXFOLK = "nexfolk"
NEXNOTES = "nexnotes"
#: The purpose nexcanvas uses at each partner (catalog of the module, V65 and V66).
PURPOSES = {NEXFOLK: "cards.read", NEXNOTES: "notes.read"}
#: Where each partner answers (nexfolk since verbinden 0.3.0; nexnotes' routes for ``notes.read`` come in its own
#: round, by the fields of V66: ``{"notes": [...], "more": bool}`` with ``q`` or a repeated ``id``).
CARDS_PATH = "/api/v1/cards"
NOTES_PATH = "/api/v1/note-cards"

#: Lengths kept of what a partner says.
MAX_NAME = 200
MAX_VALUE = 200
MAX_ITEMS = 10
MAX_TITLE = 200
MAX_TEXT = 4000
MAX_CHECKS = 50
#: Cards one question names at most (nexfolk's limit for ``?id=``).
MAX_IDS = 50
#: Searches one account may start per minute (typing in the dialog asks as it goes).
SEARCHES_PER_MINUTE = 60
#: A photo larger than this (base64 as nexfolk sends it) is left out; its sides when kept.
MAX_PHOTO = 2 * 1024 * 1024
PHOTO_SIDE = 512
#: The fields of a contact one may put on a board; photo, name and company unless chosen otherwise (the board is shared
#: and may have a link for guests: telephone and mail only when asked for).
CONTACT_FIELDS = ("photo", "name", "company", "phones", "emails")
DEFAULT_CONTACT_FIELDS = ("photo", "name", "company")


class PartnerError(Exception):
    def __init__(self, code: str, message: str, status: int, partner: str | None = None) -> None:
        super().__init__(message)
        self.code, self.message, self.status, self.partner = code, message, status, partner

    def http(self) -> Exception:
        # The page names the app in its sentence (``errors.partner_…``).
        return error(self.code, self.message, self.status, **({"partner": self.partner} if self.partner else {}))


def _refused(partner: str, code: str) -> PartnerError:
    """What a refusal of the module means for the person in the page."""
    if code == "not_connected":
        return PartnerError("partner_not_connected", f"{partner} is not connected.", 409, partner)
    if code == "unreachable":
        return PartnerError("partner_unreachable", f"{partner} cannot be reached right now.", 502, partner)
    return PartnerError("partner_refused", f"{partner} does not take the connection any more.", 409, partner)


def _get(account_id: int, partner: str, path: str, params: dict[str, Any] | None = None) -> Any:
    """``GET <partner><path>`` over the account's connection, in a session of its own (the module keeps the
    connection's state). The one way nexcanvas asks a partner, and it only reads (N1). The JSON of a 200; ``None`` for
    a 404; ``PartnerError`` for everything else."""
    from ..db import SessionLocal
    from ..vendor import nexverbinden
    from .verbinden_store import CONFIG, VerbindenStore

    with SessionLocal() as db:
        try:
            answer = nexverbinden.call(VerbindenStore(db), CONFIG, account_id, partner, "GET", path,
                                       datetime.now(UTC), params=params)
        except nexverbinden.Refused as refusal:
            raise _refused(partner, refusal.code) from None
    if answer.status == 404:
        return None
    if answer.status == 403:
        # A connection made without the purpose (a partner that does not grant it yet, or the areas taken away).
        raise PartnerError("partner_purpose_missing", f"{partner} does not let nexcanvas read this.", 409, partner)
    if answer.status != 200 or not isinstance(answer.data, dict):
        raise PartnerError("partner_unreachable", f"{partner} cannot be reached right now.", 502, partner)
    return answer.data


def connection(db: Session, account_id: int, partner: str) -> Any:
    from .verbinden_store import VerbindenStore

    return VerbindenStore(db).connection(account_id, partner)


def status(db: Session, account: Account) -> dict[str, bool]:
    """Which partners the account is connected with: "Kontakt …" and "Aus nexnotes" show only then, and so does
    "Auffrischen" (F1)."""
    return {partner: connection(db, account.id, partner) is not None for partner in PURPOSES}


# --- Cleaning what a partner says ---------------------------------------------------------------------------------


def _text(value: Any, limit: int = MAX_VALUE) -> str:
    return " ".join(str(value).split())[:limit] if isinstance(value, str) else ""


def _lines(value: Any, limit: int) -> str:
    """A text with its lines kept (a note), cut to ``limit``; control characters out."""
    if not isinstance(value, str):
        return ""
    kept = "".join(char for char in value.replace("\r\n", "\n") if char == "\n" or char == "\t" or char >= " ")
    return kept[:limit]


def _values(value: Any) -> list[str]:
    found: list[str] = []
    for item in value if isinstance(value, list) else []:
        text = _text(item.get("value")) if isinstance(item, dict) else _text(item)
        if text and text not in found:
            found.append(text)
    return found[:MAX_ITEMS]


def _id(value: Any) -> str | None:
    if isinstance(value, int) and not isinstance(value, bool):
        value = str(value)
    return value if isinstance(value, str) and 0 < len(value) <= 64 else None


def _open(base: str | None, path: Any) -> str | None:
    """The address that opens the thing in the partner: only a path there, put behind the connection's address."""
    if not base or not isinstance(path, str) or not path.startswith("/") or path.startswith("//") or len(path) > 300:
        return None
    return base.rstrip("/") + path


def _place(value: Any) -> dict[str, str] | None:
    if not isinstance(value, dict):
        return None
    color = _text(value.get("color"), 16)
    return {"name": _text(value.get("name"), 80), "symbol": _text(value.get("symbol"), 40),
            "color": color if color.startswith("#") else ""}


def _moment(value: Any) -> int | None:
    """An ISO time as milliseconds, or ``None``."""
    if not isinstance(value, str):
        return None
    try:
        found = datetime.fromisoformat(value)
    except ValueError:
        return None
    if found.tzinfo is None:
        found = found.replace(tzinfo=UTC)
    return int(found.timestamp() * 1000)


def card_of(raw: Any, base: str | None) -> dict[str, Any] | None:
    """V64: a business card from nexfolk, cut to what a card on a board shows; ``None`` for anything else."""
    if not isinstance(raw, dict) or (found := _id(raw.get("id"))) is None:
        return None
    tag = raw.get("photo")
    return {
        "id": found,
        "name": _text(raw.get("name"), MAX_NAME),
        "company": _text(raw.get("company")),
        "phones": _values(raw.get("phones")),
        "emails": _values(raw.get("emails")),
        "photo": _text(tag, 100) if isinstance(tag, str) and tag else None,
        "open": _open(base, raw.get("open")),
    }


def note_of(raw: Any, base: str | None) -> dict[str, Any] | None:
    """V66: a note from nexnotes, cut to what a card on a board shows; ``None`` for anything else."""
    if not isinstance(raw, dict) or (found := _id(raw.get("id"))) is None:
        return None
    checks = []
    for entry in raw.get("checklist") if isinstance(raw.get("checklist"), list) else []:
        if isinstance(entry, dict) and (words := _text(entry.get("text"), 300)):
            checks.append({"text": words, "checked": entry.get("checked") is True})
    return {
        "id": found,
        "title": _text(raw.get("title"), MAX_TITLE),
        "text": _lines(raw.get("text"), MAX_TEXT),
        "checklist": checks[:MAX_CHECKS],
        "folder": _place(raw.get("folder")),
        "updated": _moment(raw.get("updated")),
        "open": _open(base, raw.get("open")),
    }


# --- The account's brake ------------------------------------------------------------------------------------------

_searches: dict[int, list[float]] = {}
_brake_lock = threading.Lock()


def _search_allowed(account_id: int, now: float) -> bool:
    with _brake_lock:
        recent = [moment for moment in _searches.get(account_id, []) if now - moment < 60]
        if len(recent) >= SEARCHES_PER_MINUTE:
            _searches[account_id] = recent
            return False
        recent.append(now)
        _searches[account_id] = recent
        return True


def forget() -> None:
    with _brake_lock:
        _searches.clear()


def _base(db: Session, account: Account, partner: str) -> str:
    found = connection(db, account.id, partner)
    if found is None:
        raise _refused(partner, "not_connected")
    return str(found.partner_base)


def _searching(db: Session, account: Account, partner: str) -> str:
    base = _base(db, account, partner)
    if not _search_allowed(account.id, time.monotonic()):
        raise PartnerError("partner_slow_down", "Too many searches; wait a moment.", 429)
    return base


# --- Searching ------------------------------------------------------------------------------------------------------


def search_cards(db: Session, account: Account, words: str) -> dict[str, Any]:
    """The account's contacts in nexfolk that hold the words (only the address books given to nexcanvas)."""
    base = _searching(db, account, NEXFOLK)
    words = " ".join(words.split())[:200]
    if not words:
        return {"cards": [], "more": False}
    answer = _get(account.id, NEXFOLK, CARDS_PATH, {"q": words, "limit": "20"}) or {}
    cards = [card for card in (card_of(raw, base) for raw in answer.get("cards") or []) if card]
    return {"cards": cards, "more": bool(answer.get("more"))}


def search_notes(db: Session, account: Account, words: str) -> dict[str, Any]:
    """The account's notes in nexnotes that hold the words, the ones changed last first without words (only the
    folders given to nexcanvas)."""
    base = _searching(db, account, NEXNOTES)
    words = " ".join(words.split())[:200]
    answer = _get(account.id, NEXNOTES, NOTES_PATH, {"q": words, "limit": "20"}) or {}
    notes = [note for note in (note_of(raw, base) for raw in answer.get("notes") or []) if note]
    return {"notes": notes, "more": bool(answer.get("more"))}


# --- Putting on a board and reading again --------------------------------------------------------------------------


def _board(db: Session, account: Account, board_id: str) -> Board:
    """The board the account may change: a card goes on it, or is read again on it."""
    try:
        return rights.board_for(db, account, board_id, WRITE)
    except rights.RightsError as exc:
        raise PartnerError(exc.code, exc.text, exc.status) from exc


def _by_ids(account: Account, partner: str, base: str, ids: list[str]) -> dict[str, dict[str, Any] | None]:
    """The current cards or notes by id; ``None`` for one the partner does not give (gone, in its trash, not given)."""
    path, key, clean = (CARDS_PATH, "cards", card_of) if partner == NEXFOLK else (NOTES_PATH, "notes", note_of)
    found: dict[str, dict[str, Any] | None] = {}
    for start in range(0, len(ids), MAX_IDS):
        part = ids[start:start + MAX_IDS]
        answer = _get(account.id, partner, path, {"id": part}) or {}
        given = {one["id"]: one for one in (clean(raw, base) for raw in answer.get(key) or []) if one}
        for wanted in part:
            found[wanted] = given.get(wanted)
    return found


def _photo(db: Session, account: Account, board: Board, card: dict[str, Any]) -> dict[str, Any] | None:
    """The contact's photo from nexfolk, drawn anew (nothing of the file but its pixels) and kept as a file of the
    board's space: what the card shows, for readers and guests too. ``None`` without one."""
    from PIL import Image, UnidentifiedImageError

    answer = _get(account.id, NEXFOLK, f"{CARDS_PATH}/{card['id']}/photo")
    data = answer.get("data") if isinstance(answer, dict) else None
    if not isinstance(data, str) or len(data) > MAX_PHOTO * 4 // 3 + 4:
        return None
    try:
        raw = base64.b64decode(data, validate=True)
        with Image.open(io.BytesIO(raw)) as picture:
            if picture.width * picture.height > media_store.MAX_PIXELS:
                return None
            picture.thumbnail((PHOTO_SIDE, PHOTO_SIDE))
            drawn = io.BytesIO()
            picture.convert("RGB").save(drawn, "JPEG", quality=88)
    except (binascii.Error, ValueError, OSError, UnidentifiedImageError, Image.DecompressionBombError):
        return None
    space_id = board.space_id
    # The read transaction ends before the file is written and kept (``finish`` commits in this session).
    db.rollback()
    received = media_store.temporary()
    try:
        received.write_bytes(drawn.getvalue())
        stored = media_store.finish(db, account, space_id, received, (card["name"] or "contact")[:80] + ".jpg")
    except media_store.MediaError:
        return None
    finally:
        received.unlink(missing_ok=True)
    return {"id": stored.id, "width": stored.width, "height": stored.height}


def _chosen(fields: list[str] | None) -> list[str]:
    wanted = [field for field in CONTACT_FIELDS if field in (fields or DEFAULT_CONTACT_FIELDS)]
    return wanted or ["name"]


def _shown(card: dict[str, Any], fields: list[str]) -> dict[str, Any]:
    """Only the fields chosen go on the board (the board is shared, maybe with guests)."""
    return {
        "id": card["id"],
        "name": card["name"] if "name" in fields else "",
        "company": card["company"] if "company" in fields else "",
        "phones": card["phones"] if "phones" in fields else [],
        "emails": card["emails"] if "emails" in fields else [],
        "tag": card["photo"] if "photo" in fields else None,
        "open": card["open"],
        "fields": fields,
    }


def take_card(db: Session, account: Account, board_id: str, contact_id: str,
              fields: list[str] | None) -> dict[str, Any]:
    """A contact of the account's nexfolk for a board it may change, with the fields chosen; the photo kept as a file
    of the space. The page puts it on the board."""
    board = _board(db, account, board_id)
    base = _base(db, account, NEXFOLK)
    chosen = _chosen(fields)
    card = _by_ids(account, NEXFOLK, base, [contact_id]).get(contact_id)
    if card is None:
        raise PartnerError("partner_gone", "nexfolk has no such contact for nexcanvas.", 404, NEXFOLK)
    photo = _photo(db, account, board, card) if "photo" in chosen and card["photo"] else None
    logger.info("A contact from nexfolk went onto a board fields=%s", ",".join(chosen))
    return {**_shown(card, chosen), "photo": photo}


def take_notes(db: Session, account: Account, board_id: str, note_ids: list[str]) -> dict[str, Any]:
    """Notes of the account's nexnotes for a board it may change, as they are now; one gone in between is left out."""
    _board(db, account, board_id)
    base = _base(db, account, NEXNOTES)
    found = _by_ids(account, NEXNOTES, base, list(dict.fromkeys(note_ids)))
    notes = [note for note in found.values() if note is not None]
    logger.info("Notes from nexnotes went onto a board count=%s", len(notes))
    return {"notes": notes}


def refresh(db: Session, account: Account, board_id: str, partner: str,
            wanted: list[dict[str, Any]]) -> dict[str, Any]:
    """F1, N2: "Auffrischen" over the connection of the one who clicks. For each card (``{"id", "fields", "tag"}``)
    the current state, or ``None`` when the partner no longer gives it (the page keeps what the card showed and says
    so). A contact's photo is read again only when nexfolk names a new tag for it."""
    board = _board(db, account, board_id)
    base = _base(db, account, partner)
    ids = list(dict.fromkeys(str(one["id"]) for one in wanted))
    found = _by_ids(account, partner, base, ids)
    out: dict[str, Any] = {}
    if partner == NEXNOTES:
        return {"found": found}
    for one in wanted:
        card = found.get(str(one["id"]))
        if card is None:
            out[str(one["id"])] = None
            continue
        chosen = _chosen(one.get("fields"))
        shown = _shown(card, chosen)
        photo = None
        if "photo" in chosen and card["photo"] and card["photo"] != one.get("tag"):
            photo = _photo(db, account, board, card)
        changed = "photo" in chosen and card["photo"] != one.get("tag")
        out[str(one["id"])] = {**shown, "photo": photo, "photo_changed": changed}
    return {"found": out}


# --- Guests ---------------------------------------------------------------------------------------------------------


def for_guests(picture: dict[str, Any]) -> dict[str, Any]:
    """F4: a board's page for guests shows a card from nexfolk or nexnotes as it was read, but never the link into the
    partner (the address of the own server stays hidden); its origin goes without ``open``."""
    items = picture.get("items") or []
    if not any(isinstance(item, dict) and isinstance(item.get("origin"), dict) for item in items):
        return picture
    out = dict(picture)
    out["items"] = [
        {**item, "origin": {key: value for key, value in item["origin"].items() if key != "open"}}
        if isinstance(item, dict) and isinstance(item.get("origin"), dict) else item
        for item in items
    ]
    return out
