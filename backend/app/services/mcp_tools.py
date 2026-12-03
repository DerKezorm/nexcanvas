"""What the MCP tools of nexcanvas do, without the MCP module around them.

Every tool is a function ``fn(db, account, **args) -> dict`` (``add_note`` and ``trash_board`` are coroutines: they
reach the live rooms). ``account`` is the account the program acts for, with the marks a token puts on it
(``Account.via_key``, ``Account.key_spaces``); every right is checked through ``services/rights.py`` exactly as the
interface and ``/api/v1`` check it, so no tool shows or changes more than the account could in the interface:

* A space or board the account may not read, a board in the bin, a frame or template it cannot see: ``LookupError``
  (the module answers "Not found."). A right that is too small, or arguments the app refuses: ``Refused`` with an
  English sentence (the module's ``ToolError``).
* **Hidden frames stay hidden** (``services/hiding.py``). The content of a hidden frame is given only where the
  interface would show it to this account: to those who manage the space, and to whoever hid the frame while they may
  still write (``mayShow`` in ``frontend/src/board/hiding.ts``). Everybody else gets the frame itself, marked
  ``content_hidden``. The search never finds hidden words, for nobody, as the search of the interface.
* Content is read as it is now: the live room's document when the board is open, else the stored one.
* ``add_note`` writes through the live room (``live.push``): stored first, then passed to everybody who has the board
  open; it only adds, so nothing anybody typed meanwhile is overwritten. The note looks as the interface makes one
  (180 by 180, a paper colour; a text 280 wide in the board's own colour), its words a shared rich text.
* Pictures and files give their name (and a PDF its number of pages), never their content.

``TOOL_SCHEMAS`` holds the arguments of each tool as JSON Schema (``additionalProperties: false``, with lengths and
bounds), ``TOOL_DESCRIPTIONS`` a short English sentence each, ``TOOL_GROUPS`` the group of the MCP module, and
``TOOL_FUNCTIONS`` the functions. The functions check the bounds again themselves.
"""

from __future__ import annotations

import functools
import json
import logging
import math
import unicodedata
from collections.abc import Callable
from pathlib import Path
from typing import Any

from pycrdt import Map
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import MANAGE, READ, WRITE, Account, Board, BoardTemplate, Media, Space, Visit, utcnow
from . import boards, hiding, live, mailer, rich, rights
from .names import CONTROL_TEXT, has_control

logger = logging.getLogger("nexcanvas.mcp")

#: The most words a note or text takes from a program, and the most of an item's words ``read_board`` gives.
MAX_TEXT = 10_000
#: Lists: as many when nothing is asked, at most this many.
DEFAULT_LIMIT = 50
MAX_LIMIT = 200
MAX_OFFSET = 1_000_000
#: A search needs this many characters; it takes at most ``MAX_QUERY`` and its first ``MAX_WORDS`` words.
MIN_QUERY = 2
MAX_QUERY = 200
MAX_WORDS = 8
#: Items of a board named in one hit of the search, and how much of their words around the match.
HITS_PER_BOARD = 5
EXCERPT = 160
MAX_TEMPLATE_NAME = 120

#: The paper colours of notes (``NoteColor`` in ``frontend/src/board/types.ts``); yellow is the interface's first.
NOTE_COLORS = ("yellow", "orange", "pink", "violet", "blue", "green", "gray")
#: A note as the interface draws one (``BoardPage.tsx``), a text likewise (size ``m``, the board's own colour).
NOTE_SIZE = (180.0, 180.0)
TEXT_WIDTH = 280.0
TEXT_LINE = 30.0
TEXT_EXTRA_LINE = 24.0
#: Room between a new item and what is there, and between a frame's edge and its content.
GAP = 40.0
PADDING = 20.0
#: Above this many items a new note simply goes to the right of everything.
PLACE_SEARCH_ITEMS = 1500

ITEM_ID = r"^[A-Za-z0-9_-]{6,40}$"


class Refused(Exception):
    """The tool refuses: an English sentence for the program (``nexmcp.ToolError`` once the module calls it)."""

    def __init__(self, text: str) -> None:
        super().__init__(text)
        self.text = text


# --- Arguments --------------------------------------------------------------------------------------------------------


def _limit(value: Any) -> int:
    if value is None:
        return DEFAULT_LIMIT
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= MAX_LIMIT:
        raise Refused(f"'limit' must be a whole number from 1 to {MAX_LIMIT}.")
    return value


def _offset(value: Any) -> int:
    if value is None:
        return 0
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= MAX_OFFSET:
        raise Refused("'offset' must be a whole number from 0.")
    return value


def _id(value: Any, what: str) -> str:
    if not isinstance(value, str) or not 6 <= len(value) <= 40:
        raise LookupError(what)
    return value


def _space_id(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= 2**31:
        raise LookupError("space")
    return value


def _words(query: Any) -> list[str]:
    if not isinstance(query, str):
        raise Refused(f"Give at least {MIN_QUERY} characters to search for.")
    if len(query) > MAX_QUERY:
        raise Refused(f"A search takes at most {MAX_QUERY} characters.")
    folded = unicodedata.normalize("NFC", query).casefold()
    if len(folded.strip()) < MIN_QUERY:
        raise Refused(f"Give at least {MIN_QUERY} characters to search for.")
    return folded.split()[:MAX_WORDS]


def _fold(text: str) -> str:
    return unicodedata.normalize("NFC", text).casefold()


# --- Rights -----------------------------------------------------------------------------------------------------------


def _board(db: Session, account: Account, board_id: Any, need: str) -> Board:
    try:
        return rights.board_for(db, account, _id(board_id, "board"), need)
    except rights.RightsError as exc:
        if exc.code == "not_found":
            raise LookupError("board") from exc
        raise Refused(exc.text) from exc


def _space(db: Session, account: Account, space_id: Any, need: str) -> Space:
    try:
        return rights.check(db, account, _space_id(space_id), need)
    except rights.RightsError as exc:
        if exc.code == "not_found":
            raise LookupError("space") from exc
        raise Refused(exc.text) from exc


def _readable(db: Session, account: Account) -> dict[int, str]:
    ids = rights.readable_ids(db, account)
    if not ids:
        return {}
    return dict(db.execute(select(Space.id, Space.name).where(Space.id.in_(ids))).all())


def _is_account(value: Any, account: Account) -> bool:
    """``hiddenBy`` as the document keeps it: Yjs numbers come back as floats."""
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == account.id


def may_open(frame: dict[str, Any], account: Account, role: str | None) -> bool:
    """Whether the account sees inside this hidden frame in the interface: it manages the space, or it hid the frame
    and may still write (who may only read never has hidden content)."""
    if role == MANAGE:
        return True
    return rights.at_least(role, WRITE) and _is_account(frame.get("hiddenBy"), account)


def shown(picture: dict[str, Any], account: Account, role: str | None) -> dict[str, Any]:
    """The picture as the interface shows it to this account: the content of a hidden frame only to those who manage
    the space, and to whoever hid it while they may write. Who may only read never has it (``hiding.for_role``)."""
    if role == MANAGE:
        return picture
    items = [item for item in picture.get("items", []) if isinstance(item, dict)]
    frames = hiding.hiding_frames(items)
    if not frames:
        return picture
    opened = {str(frame.get("id")) for frame in frames if may_open(frame, account, role)}
    probe = [{**item, "hidden": False} if str(item.get("id")) in opened else item for item in items]
    lines = [line for line in picture.get("lines", []) if isinstance(line, dict)]
    visible = hiding.visible({"items": probe, "lines": lines})
    kept = {str(item.get("id")) for item in visible["items"]}
    kept_lines = {str(line.get("id")) for line in visible["lines"]}
    out = dict(picture)
    out["items"] = [item for item in items if str(item.get("id")) in kept]
    out["lines"] = [line for line in lines if str(line.get("id")) in kept_lines]
    return out


def _picture(db: Session, board: Board) -> dict[str, Any]:
    """The board as it is now: the live room's document when it is open, else the stored one."""
    return live.picture(board.id) or boards.snapshot_of(boards.load(db, board))


# --- Shapes of the answers --------------------------------------------------------------------------------------------


def _summary(db: Session, board: Board, spaces: dict[int, str], role: str | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": board.id,
        "title": board.title,
        # Its symbol (a lucide name) and colour (#rrggbb), "" for none (since 0.13.0).
        "icon": board.icon,
        "color": board.color,
        "space_id": board.space_id,
        "space": spaces.get(board.space_id, ""),
        "updated_at": board.updated_at.isoformat(),
        # The name of now of whoever changed it last (bound to the account since the module pass).
        "updated_by": boards.updated_by_now(db, board),
        "items": board.item_count,
    }
    if role is not None:
        out["role"] = role
    return out


def _num(value: Any) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0.0
    return number if math.isfinite(number) else 0.0


def _box(item: dict[str, Any]) -> tuple[float, float, float, float]:
    return _num(item.get("x")), _num(item.get("y")), _num(item.get("w")), _num(item.get("h"))


def _frame_of(item: dict[str, Any], frames: list[dict[str, Any]]) -> str | None:
    """The smallest frame the item lies in (its middle inside, the rule by which frames take content along)."""
    x, y, w, h = _box(item)
    mx, my = x + w / 2, y + h / 2
    best: tuple[float, str] | None = None
    for frame in frames:
        if frame.get("id") == item.get("id"):
            continue
        fx, fy, fw, fh = _box(frame)
        if item.get("kind") == "frame" and w * h >= fw * fh:
            continue
        if fx <= mx <= fx + fw and fy <= my <= fy + fh and (best is None or fw * fh < best[0]):
            best = (fw * fh, str(frame.get("id")))
    return best[1] if best else None


def _text(value: Any) -> tuple[str, bool]:
    text = value if isinstance(value, str) else ""
    return (text[:MAX_TEXT], True) if len(text) > MAX_TEXT else (text, False)


def _item_view(item: dict[str, Any], frames: list[dict[str, Any]], media: dict[str, Media],
               covered: set[str]) -> dict[str, Any]:
    kind = str(item.get("kind", ""))
    x, y, w, h = _box(item)
    out: dict[str, Any] = {"id": str(item.get("id")), "kind": kind, "x": round(x, 1), "y": round(y, 1),
                           "w": round(w, 1), "h": round(h, 1)}
    if kind in ("note", "text", "shape"):
        out["text"], cut = _text(item.get("text"))
        if cut:
            out["text_truncated"] = True
    if kind == "note":
        out["color"] = item.get("color", "")
    elif kind == "text":
        out["color"] = item.get("color", "")
        out["size"] = item.get("size", "")
    elif kind == "shape":
        out["shape"] = item.get("lib") or item.get("shape", "")
        out["fill"] = item.get("fill", "")
        out["stroke"] = item.get("stroke", "")
    elif kind == "frame":
        out["title"] = item.get("title", "")
        out["color"] = item.get("color", "")
        if item.get("hidden") is True:
            out["hidden"] = True
            if str(item.get("id")) in covered:
                out["content_hidden"] = True
    elif kind == "link":
        out["title"] = item.get("title", "")
        out["url"] = item.get("url", "")
    elif kind == "image":
        found = media.get(str(item.get("media", "")))
        out["name"] = found.name if found is not None else ""
        if isinstance(item.get("caption"), str) and item["caption"]:
            out["caption"] = item["caption"]
    elif kind == "file":
        out["name"] = item.get("name", "")
        out["type"] = item.get("ext", "")
        if item.get("pages"):
            out["pages"] = int(_num(item.get("pages")))
    elif kind == "contact":
        out["name"] = item.get("name", "")
        out["from"] = "nexfolk"
    elif kind == "notecard":
        out["title"] = item.get("title", "")
        out["text"], cut = _text(item.get("body"))
        if cut:
            out["text_truncated"] = True
        out["from"] = "nexnotes"
    elif kind == "timer":
        out["title"] = item.get("title", "")
        out["duration"] = int(_num(item.get("duration")))
    elif kind == "ink":
        out["color"] = item.get("color", "")
    frame = _frame_of(item, frames)
    if frame is not None:
        out["frame"] = frame
    return out


# --- Reading ----------------------------------------------------------------------------------------------------------


def list_spaces(db: Session, account: Account) -> dict[str, Any]:
    """The spaces the account may read, with its right, the number of boards and the names of the templates a new
    board there may start from: the space's own, the server's and the ones that come with nexcanvas (in the account's
    language)."""
    names = _readable(db, account)
    counts: dict[int, int] = {}
    own: dict[int, list[str]] = {}
    if names:
        for space_id in db.scalars(select(Board.space_id).where(Board.space_id.in_(names),
                                                                Board.deleted_at.is_(None))):
            counts[space_id] = counts.get(space_id, 0) + 1
        for space_id, name in db.execute(select(BoardTemplate.space_id, BoardTemplate.name)
                                         .where(BoardTemplate.space_id.in_(names))
                                         .order_by(BoardTemplate.name, BoardTemplate.id)):
            own.setdefault(space_id, []).append(name)
    server = list(db.scalars(select(BoardTemplate.name).where(BoardTemplate.space_id.is_(None))
                             .order_by(BoardTemplate.name, BoardTemplate.id)))
    looks = {row.id: row for row in db.execute(select(Space.id, Space.color, Space.icon)
                                               .where(Space.id.in_(names)))} if names else {}
    spaces = [
        {"id": space_id, "name": name, "role": rights.role_in(db, account, space_id),
         "boards": counts.get(space_id, 0), "templates": own.get(space_id, []),
         # Its colour (#rrggbb) and symbol (a lucide name, "" for none), since 0.13.0.
         "color": looks[space_id].color if space_id in looks else "",
         "icon": looks[space_id].icon if space_id in looks else ""}
        for space_id, name in sorted(names.items(), key=lambda pair: pair[1].casefold())
    ]
    language = _language(db, account)
    shipped = [entry["name"][language] for entry in _shipped().values()]
    return {"spaces": spaces, "server_templates": server, "shipped_templates": shipped}


def list_boards(db: Session, account: Account, space_id: int | None = None, query: str | None = None,
                limit: int | None = None) -> dict[str, Any]:
    """Boards the account may read, the ones changed last first; in one space, or with these words in the name."""
    count = _limit(limit)
    names = _readable(db, account)
    wanted = set(names)
    if space_id is not None:
        if _space_id(space_id) not in names:
            raise LookupError("space")
        wanted = {space_id}
    words: list[str] = []
    if query is not None:
        if not isinstance(query, str) or len(query) > MAX_QUERY:
            raise Refused(f"'query' takes at most {MAX_QUERY} characters.")
        words = _fold(query).split()[:MAX_WORDS]
    if not wanted:
        return {"boards": [], "more": False}
    rows = db.scalars(select(Board).where(Board.space_id.in_(wanted), Board.deleted_at.is_(None))
                      .order_by(Board.updated_at.desc(), Board.id))
    found: list[dict[str, Any]] = []
    more = False
    for board in rows:
        title = _fold(board.title)
        if not all(word in title for word in words):
            continue
        if len(found) == count:
            more = True
            break
        found.append(_summary(db, board, names))
    return {"boards": found, "more": more}


def read_board(db: Session, account: Account, board_id: str, limit: int | None = None,
               offset: int | None = None) -> dict[str, Any]:
    """A board's name, space and state, and the things on it as the interface shows them to the account."""
    count, start = _limit(limit), _offset(offset)
    board = _board(db, account, board_id, READ)
    role = rights.role_in(db, account, board.space_id)
    picture = shown(_picture(db, board), account, role)
    items = picture.get("items", [])
    frames = [item for item in items if item.get("kind") == "frame"]
    # A hidden frame whose content this account does not get says so; whether anything lies in it, it does not.
    covered = {str(frame.get("id")) for frame in hiding.hiding_frames(items) if not may_open(frame, account, role)}
    page = items[start:start + count]
    media_ids = {str(item.get("media")) for item in page if item.get("kind") == "image" and item.get("media")}
    media = {row.id: row for row in db.scalars(select(Media).where(Media.id.in_(media_ids),
                                                                   Media.space_id == board.space_id))} \
        if media_ids else {}
    lines = []
    for line in picture.get("lines", [])[:MAX_LIMIT]:
        ends = [line.get(end) if isinstance(line.get(end), dict) else {} for end in ("a", "b")]
        lines.append({"id": str(line.get("id")), "from": ends[0].get("item") or None,
                      "to": ends[1].get("item") or None, "arrow": line.get("arrow", "end")})
    space = db.get(Space, board.space_id)
    out: dict[str, Any] = {
        "id": board.id,
        "title": board.title,
        "icon": board.icon,
        "color": board.color,
        "space_id": board.space_id,
        "space": space.name if space is not None else "",
        "role": role,
        "updated_at": board.updated_at.isoformat(),
        "updated_by": boards.updated_by_now(db, board),
        "total_items": len(items),
        "offset": start,
        "items": [_item_view(item, frames, media, covered) for item in page],
        "lines": lines,
    }
    if start + count < len(items):
        out["next_offset"] = start + count
    if len(picture.get("lines", [])) > MAX_LIMIT:
        out["more_lines"] = True
    return out


_SEARCHED = ("text", "title", "name", "caption", "site", "label")


def _excerpt(text: str, words: list[str]) -> str:
    folded = _fold(text)
    at = min((folded.find(word) for word in words if word in folded), default=0)
    start = max(0, at - EXCERPT // 3)
    piece = " ".join(text[start:start + EXCERPT].split())
    return ("…" if start > 0 else "") + piece + ("…" if start + EXCERPT < len(text) else "")


def search_boards(db: Session, account: Account, query: str, space_id: int | None = None,
                  limit: int | None = None) -> dict[str, Any]:
    """Boards whose name and words hold all the words asked for, as the search of the interface finds them (never
    words hidden in a frame), with the things on them that hold one of the words."""
    words = _words(query)
    count = _limit(limit)
    names = _readable(db, account)
    wanted = set(names)
    if space_id is not None:
        if _space_id(space_id) not in names:
            raise LookupError("space")
        wanted = {space_id}
    if not wanted:
        return {"boards": [], "more": False}
    base = select(Board).where(Board.space_id.in_(wanted), Board.deleted_at.is_(None))
    open_ids = {board_id for board_id in db.scalars(select(Board.id).where(Board.space_id.in_(wanted),
                                                                           Board.deleted_at.is_(None)))
                if live.room_of(board_id) is not None}
    stored = base
    for word in words:
        escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        stored = stored.where(Board.words.like(f"%{escaped}%", escape="\\"))
    candidates = {board.id: board for board in db.scalars(stored) if board.id not in open_ids}
    pictures: dict[str, dict[str, Any]] = {}
    for board in db.scalars(base.where(Board.id.in_(open_ids))) if open_ids else []:
        picture = live.picture(board.id)
        if picture is None:
            continue
        if all(word in boards.words_of(board.title, picture) for word in words):
            candidates[board.id] = board
            pictures[board.id] = picture
    ordered = sorted(candidates.values(), key=lambda board: (board.updated_at, board.id), reverse=True)
    found: list[dict[str, Any]] = []
    for board in ordered[:count]:
        picture = hiding.visible(pictures.get(board.id) or _picture(db, board))
        hits = []
        for item in picture.get("items", []):
            for key in _SEARCHED:
                value = item.get(key)
                if isinstance(value, str) and any(word in _fold(value) for word in words):
                    hits.append({"id": str(item.get("id")), "kind": item.get("kind", ""),
                                 "excerpt": _excerpt(value, words)})
                    break
            if len(hits) == HITS_PER_BOARD:
                break
        title = _fold(board.title)
        found.append({**_summary(db, board, names), "title_match": any(word in title for word in words),
                      "hits": hits})
    return {"boards": found, "more": len(ordered) > count}


# --- Writing ----------------------------------------------------------------------------------------------------------


def _clean_text(value: Any) -> str:
    if not isinstance(value, str):
        raise Refused("Give the note a text.")
    text = value.replace("\r\n", "\n").replace("\r", "\n")
    if len(text) > MAX_TEXT:
        raise Refused(f"A note takes at most {MAX_TEXT:,} characters.")
    if has_control(text, keep="\n\t"):
        raise Refused(CONTROL_TEXT)
    text = text.strip()
    if not text:
        raise Refused("Give the note a text.")
    return text


def _overlaps(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> bool:
    return a[0] < b[0] + b[2] and b[0] < a[0] + a[2] and a[1] < b[1] + b[3] and b[1] < a[1] + a[3]


def _free(at: tuple[float, float], size: tuple[float, float], boxes: list[tuple[float, float, float, float]]) -> bool:
    # The gap on every side, so nothing touches.
    probe = (at[0] - GAP / 2, at[1] - GAP / 2, size[0] + GAP, size[1] + GAP)
    return not any(_overlaps(probe, box) for box in boxes)


def place_free(items: list[dict[str, Any]], size: tuple[float, float]) -> tuple[float, float]:
    """A place beside what is on the board: in the band of rows the board's content spans, the first free one right
    of something, column by column from the left; nothing there overlaps anything. An empty board starts at 0, 0."""
    boxes = [_box(item) for item in items if item.get("kind") != "line"]
    if not boxes:
        return 0.0, 0.0
    top = min(box[1] for box in boxes)
    bottom = max(box[1] + box[3] for box in boxes)
    right = max(box[0] + box[2] for box in boxes)
    if len(boxes) <= PLACE_SEARCH_ITEMS:
        lowest = max(bottom, top + size[1])
        xs = sorted({box[0] + box[2] + GAP for box in boxes})
        ys = sorted({top} | {box[1] + box[3] + GAP for box in boxes})
        for x in xs:
            column = [box for box in boxes if box[0] < x + size[0] + GAP and x - GAP < box[0] + box[2]]
            for y in ys:
                if y + size[1] > lowest:
                    break
                if _free((x, y), size, column):
                    return round(x, 1), round(y, 1)
    return round(right + GAP, 1), round(top, 1)


def place_in_frame(frame: dict[str, Any], items: list[dict[str, Any]],
                   size: tuple[float, float]) -> tuple[float, float] | None:
    """The first free place inside the frame, row by row from the top left; None when there is no room."""
    fx, fy, fw, fh = _box(frame)
    outer = (fx, fy, fw, fh)
    boxes = []
    for item in items:
        if item.get("id") == frame.get("id") or item.get("kind") == "line":
            continue
        box = _box(item)
        # What lies across the frame counts; what lies around it whole (a big shape behind) does not.
        whole = box[0] <= fx and box[1] <= fy and box[0] + box[2] >= fx + fw and box[1] + box[3] >= fy + fh
        if _overlaps(box, outer) and not whole:
            boxes.append(box)
    left, top = fx + PADDING, fy + PADDING
    right, bottom = fx + fw - PADDING, fy + fh - PADDING
    xs = sorted({left} | {box[0] + box[2] + GAP for box in boxes})
    ys = sorted({top} | {box[1] + box[3] + GAP for box in boxes})
    for y in ys:
        if y + size[1] > bottom:
            break
        for x in xs:
            if x + size[0] > right:
                break
            if _free((x, y), size, boxes):
                return round(x, 1), round(y, 1)
    return None


async def add_note(db: Session, account: Account, board_id: str, text: str, kind: str = "note",
                   color: str | None = None, frame_id: str | None = None) -> dict[str, Any]:
    """A note (or a text) on the board, into a frame or at a free place beside what is there. Written like a change
    from a browser: stored, then passed to everybody who has the board open."""
    board = _board(db, account, board_id, WRITE)
    words = _clean_text(text)
    if kind not in ("note", "text"):
        raise Refused("'kind' is either note or text.")
    if kind == "note":
        if color is not None and color not in NOTE_COLORS:
            raise Refused("A note's colour is one of " + ", ".join(NOTE_COLORS) + ".")
        size = NOTE_SIZE
        value: dict[str, Any] = {"kind": "note", "color": color or NOTE_COLORS[0]}
    else:
        if color is not None:
            raise Refused("A text has the board's own colour; colours are for notes.")
        rows = words.count("\n") + 1
        size = (TEXT_WIDTH, TEXT_LINE + TEXT_EXTRA_LINE * (rows - 1))
        value = {"kind": "text", "size": "m", "color": "auto"}
    role = rights.role_in(db, account, board.space_id)
    doc = boards.load(db, board)
    whole = boards.snapshot_of(doc)
    if frame_id is not None:
        frame = next((item for item in shown(whole, account, role)["items"]
                      if item.get("id") == _id(frame_id, "frame") and item.get("kind") == "frame"), None)
        if frame is None:
            raise LookupError("frame")
        at = place_in_frame(frame, whole["items"], size)
        if at is None:
            raise Refused("The frame has no free room for this. Make it larger or leave out frame_id.")
    else:
        at = place_free(whole["items"], size)
    present = doc.get("items", type=Map)
    z = max((_num(item.get("z")) for item in whole["items"]), default=-1.0) + 1
    item_id = boards.new_id()
    value.update({"x": at[0], "y": at[1], "w": size[0], "h": size[1], "z": z})
    before = doc.get_state()
    with doc.transaction():
        present[item_id] = value
        rich.put(doc.get("texts", type=Map), item_id, words, None)
    if len(doc.get_update()) > boards.MAX_STATE:
        raise Refused("This board is too large.")
    # The history names the account by its id (its name of now), as for a change in the browser.
    await live.push(board.id, doc.get_update(before), account.name, account.id)
    logger.info("Note added by a program board=%s item=%s kind=%s by=%s", board.id, item_id, kind, account.name)
    out = {"board_id": board.id, "id": item_id, "kind": kind, "x": at[0], "y": at[1], "w": size[0], "h": size[1]}
    if kind == "note":
        out["color"] = value["color"]
    if frame_id is not None:
        out["frame"] = frame_id
    return out


#: The templates that come with nexcanvas, built in the browser; a copy per language for programs (FRAGEN M1), kept
#: current by ``frontend/src/board/serverTemplates.test.ts``.
SHIPPED_TEMPLATES = Path(__file__).resolve().parent.parent / "data" / "shipped_templates.json"
SHIPPED_LANGUAGES = ("de", "en")


@functools.cache
def _shipped() -> dict[str, dict[str, Any]]:
    return json.loads(SHIPPED_TEMPLATES.read_text("utf-8"))


def _language(db: Session, account: Account) -> str:
    """The language the account reads, as its mails speak it; English where nexcanvas ships no template words."""
    chosen = mailer.mail_language(db, account.id)
    return chosen if chosen in SHIPPED_LANGUAGES else "en"


def _template(db: Session, account: Account, space_id: int, name: Any) -> dict[str, Any]:
    """The content of a template by its name: the space's own first, then the server's (as the space's list shows
    them), then one that comes with nexcanvas, by its name in German or English or by its id. A shipped template is
    built in the language its name was given in, or the account's when it was named by its id or by a name that is
    the same in both."""
    if not isinstance(name, str) or not name.strip() or len(name) > MAX_TEMPLATE_NAME:
        raise LookupError("template")
    wanted = " ".join(name.split()).casefold()
    rows = db.scalars(select(BoardTemplate).where((BoardTemplate.space_id.is_(None))
                                                  | (BoardTemplate.space_id == space_id))
                      .order_by(BoardTemplate.id))
    matches = sorted((row for row in rows if row.name.casefold() == wanted), key=lambda row: row.space_id is None)
    if matches:
        return matches[0].content
    for key, entry in _shipped().items():
        named = [code for code in SHIPPED_LANGUAGES if entry["name"][code].casefold() == wanted]
        if not named and key.casefold() != wanted:
            continue
        # By its id (often the English name too) or a name both languages share: the account's language.
        by_id = key.casefold() == wanted
        language = named[0] if len(named) == 1 and not by_id else _language(db, account)
        return json.loads(json.dumps(entry["content"][language]))
    raise LookupError("template")


def create_board(db: Session, account: Account, space_id: int, title: str,
                 template: str | None = None) -> dict[str, Any]:
    """A new board in a space where the account may write, empty or from a template of that space, the server or
    nexcanvas itself (by name, as ``list_spaces`` names them)."""
    space = _space(db, account, space_id, WRITE)
    content = _template(db, account, space.id, template) if template is not None else None
    if not isinstance(title, str):
        raise Refused("A board needs a name of 1 to 200 characters.")
    try:
        board = boards.create(db, account, space.id, title, content)
    except boards.BoardError as exc:
        raise Refused(exc.text) from exc
    db.add(Visit(account_id=account.id, board_id=board.id, opened_at=utcnow()))
    db.commit()
    return _summary(db, board, {space.id: space.name}, rights.role_in(db, account, space.id))


def rename_board(db: Session, account: Account, board_id: str, title: str) -> dict[str, Any]:
    """A new name for a board the account may change."""
    board = _board(db, account, board_id, WRITE)
    if not isinstance(title, str):
        raise Refused("A board needs a name of 1 to 200 characters.")
    try:
        board.title = boards.clean_title(title)
    except boards.BoardError as exc:
        raise Refused(exc.text) from exc
    board.words = boards.words_of(board.title, board.snapshot or {})
    db.commit()
    space = db.get(Space, board.space_id)
    return _summary(db, board, {board.space_id: space.name if space is not None else ""})


async def trash_board(db: Session, account: Account, board_id: str) -> dict[str, Any]:
    """The board into the bin, as the interface puts it there: whoever may write in the space brings it back."""
    board = _board(db, account, board_id, WRITE)
    board.deleted_at = utcnow()
    db.commit()
    await live.close_board(board.id)
    logger.info("Board in the trash id=%s by=%s", board.id, account.name)
    return {"id": board.id, "title": board.title, "trashed": True,
            "note": "It lies in the trash of its space; whoever may write there can bring it back."}


# --- What the module gets ---------------------------------------------------------------------------------------------


def _schema(properties: dict[str, Any], required: list[str] | None = None) -> dict[str, Any]:
    return {"type": "object", "properties": properties, "required": required or [], "additionalProperties": False}


_BOARD = {"type": "string", "pattern": ITEM_ID, "minLength": 6, "maxLength": 40,
          "description": "The id of a board, as list_boards or search_boards gave it."}
_SPACE = {"type": "integer", "minimum": 1, "maximum": 2**31, "description": "The id of a space, from list_spaces."}
_LIMIT = {"type": "integer", "minimum": 1, "maximum": MAX_LIMIT, "description": f"At most this many (default "
                                                                             f"{DEFAULT_LIMIT})."}
_TITLE = {"type": "string", "minLength": 1, "maxLength": boards.MAX_TITLE}

TOOL_SCHEMAS: dict[str, dict[str, Any]] = {
    "list_spaces": _schema({}),
    "list_boards": _schema({"space_id": _SPACE,
                            "query": {"type": "string", "maxLength": MAX_QUERY,
                                      "description": "Only boards with all these words in their name."},
                            "limit": _LIMIT}),
    "read_board": _schema({"board_id": _BOARD, "limit": _LIMIT,
                           "offset": {"type": "integer", "minimum": 0, "maximum": MAX_OFFSET,
                                      "description": "Skip this many items, to read on where next_offset says."}},
                          ["board_id"]),
    "search_boards": _schema({"query": {"type": "string", "minLength": MIN_QUERY, "maxLength": MAX_QUERY},
                              "space_id": _SPACE, "limit": _LIMIT}, ["query"]),
    "add_note": _schema({"board_id": _BOARD,
                         "text": {"type": "string", "minLength": 1, "maxLength": MAX_TEXT,
                                  "description": "Plain text; line breaks are kept."},
                         "kind": {"type": "string", "enum": ["note", "text"],
                                  "description": "A sticky note (default) or a text on the board."},
                         "color": {"type": "string", "enum": list(NOTE_COLORS),
                                   "description": "The colour of a note (default yellow)."},
                         "frame_id": {"type": "string", "pattern": ITEM_ID, "minLength": 6, "maxLength": 40,
                                      "description": "Put it into this frame, as read_board named it."}},
                        ["board_id", "text"]),
    "create_board": _schema({"space_id": _SPACE, "title": _TITLE,
                             "template": {"type": "string", "minLength": 1, "maxLength": MAX_TEMPLATE_NAME,
                                          "description": "Start from this template, by the name list_spaces gave."}},
                            ["space_id", "title"]),
    "rename_board": _schema({"board_id": _BOARD, "title": _TITLE}, ["board_id", "title"]),
    "trash_board": _schema({"board_id": _BOARD}, ["board_id"]),
}

TOOL_DESCRIPTIONS: dict[str, str] = {
    "list_spaces": "The spaces you may read, with your right in each, how many boards they hold and the templates a "
                   "new board there can start from: the space's own, the server's and the ones nexcanvas comes "
                   "with (shipped_templates).",
    "list_boards": "Boards you may read, the ones changed last first; in one space or with words in their name.",
    "read_board": "A board with the things on it: kind, text, colour, place and size, the frame each lies in. Pictures "
                  "and files give their name only. Content of hidden frames you may not open is left out.",
    "search_boards": "Find words in the names of boards and in the texts on them; each hit names the board and the "
                     "things that hold the words.",
    "add_note": "Put a sticky note (or a text) on a board: into a frame, or at a free place beside what is there. "
                "Whoever has the board open sees it at once.",
    "create_board": "Make a board in a space where you may write, empty or from a template.",
    "rename_board": "Give a board a new name.",
    "trash_board": "Put a board into the trash of its space. Whoever may write there can bring it back.",
}

#: The groups of the MCP module (``nexmcp.Tool.group``); ``trash_board`` is the dangerous one (asked with confirm).
TOOL_GROUPS: dict[str, str] = {
    "list_spaces": "read",
    "list_boards": "read",
    "read_board": "read",
    "search_boards": "read",
    "add_note": "draft",
    "create_board": "change",
    "rename_board": "change",
    "trash_board": "risky",
}
DANGEROUS = frozenset({"trash_board"})

TOOL_FUNCTIONS: dict[str, Callable[..., Any]] = {
    "list_spaces": list_spaces,
    "list_boards": list_boards,
    "read_board": read_board,
    "search_boards": search_boards,
    "add_note": add_note,
    "create_board": create_board,
    "rename_board": rename_board,
    "trash_board": trash_board,
}
