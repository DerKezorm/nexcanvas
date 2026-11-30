"""The MCP tools' own work (``services/mcp_tools.py``): rights as in the interface, hidden frames, writing through the
live room, limits, and "not found" for what the account may not see."""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pycrdt import Map, Text, create_update_message

from app.db import SessionLocal
from app.models import Account, Board, BoardTemplate, Media, Visit
from app.services import boards, mcp_tools

from .conftest import join, make_account, new_client
from .test_live import Browser, cookie_of, make_board, wait_for

SECRET = "Antwort zweiundvierzig"


def me(name: str, **marks: Any) -> Account:
    """The account as the module will hand it over: loaded, detached, with a token's marks when given."""
    with SessionLocal() as db:
        row = db.query(Account).filter_by(name=name).one()
        db.expunge(row)
    for key, value in marks.items():
        setattr(row, key, value)
    return row


def call(name: str, account: Account, **args: Any) -> Any:
    with SessionLocal() as db:
        return mcp_tools.TOOL_FUNCTIONS[name](db, account, **args)


def call_async(client: TestClient, name: str, account: Account, **args: Any) -> Any:
    """A coroutine tool on the event loop of the app, where its live rooms are."""

    async def run() -> Any:
        with SessionLocal() as db:
            return await mcp_tools.TOOL_FUNCTIONS[name](db, account, **args)

    return client.portal.call(run)


def lesson(hider: int) -> dict[str, Any]:
    return {"items": [
        {"id": "frame001", "kind": "frame", "x": 0, "y": 0, "w": 400, "h": 300, "title": "Lösung", "color": "#ff8a70",
         "hidden": True, "hiddenBy": hider},
        {"id": "answer01", "kind": "note", "x": 50, "y": 50, "w": 100, "h": 100, "color": "yellow", "text": SECRET},
        {"id": "question", "kind": "note", "x": 600, "y": 50, "w": 100, "h": 100, "color": "pink", "text": "Frage"},
    ], "lines": [
        {"id": "line0001", "kind": "line", "a": {"item": "question", "x": 0, "y": 0},
         "b": {"item": "answer01", "x": 0, "y": 0}, "color": "auto", "width": 2, "arrow": "end", "curve": True},
    ]}


def note(item_id: str, x: float, y: float, text: str = "", w: float = 180, h: float = 180) -> dict[str, Any]:
    return {"id": item_id, "kind": "note", "x": x, "y": y, "w": w, "h": h, "color": "yellow", "text": text}


def overlaps(a: dict[str, Any], b: dict[str, Any]) -> bool:
    return a["x"] < b["x"] + b["w"] and b["x"] < a["x"] + a["w"] and a["y"] < b["y"] + b["h"] and b["y"] < a["y"] + a["h"]


# --- Rights -----------------------------------------------------------------------------------------------------------


def test_nothing_outside_the_accounts_spaces_is_listed_read_or_found(client: TestClient, operator: Account,
                                                                     space: int) -> None:
    mine = make_board(client, space, "Wochenplan", {"items": [note("note0001", 0, 0, "Einkauf")], "lines": []})
    anna = make_account("anna")
    with new_client(anna) as other:
        foreign_space = other.post("/api/spaces", json={"name": "Annas"}).json()["id"]
        foreign = make_board(other, foreign_space, "Geheimplan", {"items": [note("note0002", 0, 0, "Einkauf")],
                                                                  "lines": []})
    make_account("bob")
    join(client, space, "bob", "read")
    bob = me("bob")

    spaces = call("list_spaces", bob)["spaces"]
    assert [(entry["id"], entry["role"], entry["boards"]) for entry in spaces] == [(space, "read", 1)]
    assert [board["id"] for board in call("list_boards", bob)["boards"]] == [mine]
    assert [board["id"] for board in call("search_boards", bob, query="einkauf")["boards"]] == [mine]
    for name, args in (("list_boards", {"space_id": foreign_space}), ("read_board", {"board_id": foreign}),
                       ("search_boards", {"query": "einkauf", "space_id": foreign_space}),
                       ("rename_board", {"board_id": foreign, "title": "X"}),
                       ("create_board", {"space_id": foreign_space, "title": "X"})):
        with pytest.raises(LookupError):
            call(name, bob, **args)
    with pytest.raises(LookupError):
        call_async(client, "add_note", bob, board_id=foreign, text="Hallo")
    with pytest.raises(LookupError):
        call_async(client, "trash_board", bob, board_id=foreign)
    # The operator sees every space in the interface; acting through a key it has its own rights only (/api/v1).
    assert {entry["id"] for entry in call("list_spaces", me("tester"))["spaces"]} == {space, foreign_space}
    keyed = me("tester", via_key=True)
    assert {entry["id"] for entry in call("list_spaces", keyed)["spaces"]} == {space}
    with pytest.raises(LookupError):
        call("read_board", keyed, board_id=foreign)
    # A key limited to some spaces sees no other.
    limited = me("tester", via_key=True, key_spaces=frozenset({foreign_space}))
    assert call("list_spaces", limited)["spaces"] == []
    with pytest.raises(LookupError):
        call("read_board", limited, board_id=mine)


def test_who_may_only_read_changes_nothing(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Plan")
    make_account("rita")
    join(client, space, "rita", "read")
    rita = me("rita")
    with pytest.raises(mcp_tools.Refused):
        call("create_board", rita, space_id=space, title="Neu")
    with pytest.raises(mcp_tools.Refused):
        call("rename_board", rita, board_id=board_id, title="Anders")
    with pytest.raises(mcp_tools.Refused):
        call_async(client, "add_note", rita, board_id=board_id, text="Hallo")
    with pytest.raises(mcp_tools.Refused):
        call_async(client, "trash_board", rita, board_id=board_id)
    with SessionLocal() as db:
        board = db.get(Board, board_id)
        assert board is not None and board.title == "Plan" and board.deleted_at is None and board.item_count == 0
        assert db.query(Board).count() == 1


def test_a_board_in_the_trash_is_not_found(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Alt")
    assert client.delete(f"/api/boards/{board_id}").status_code == 204
    tester = me("tester")
    assert call("list_boards", tester)["boards"] == []
    for name, args in (("read_board", {"board_id": board_id}), ("rename_board", {"board_id": board_id, "title": "X"})):
        with pytest.raises(LookupError):
            call(name, tester, **args)
    with pytest.raises(LookupError):
        call_async(client, "trash_board", tester, board_id=board_id)
    with pytest.raises(LookupError):
        call("read_board", tester, board_id="nothere1")


# --- Hidden frames ----------------------------------------------------------------------------------------------------


def test_hidden_frames_show_their_content_only_where_the_interface_would(client: TestClient, operator: Account,
                                                                         space: int) -> None:
    hilde = make_account("hilde")
    board_id = make_board(client, space, "Unterricht", lesson(hilde.id))
    join(client, space, "hilde", "write")
    make_account("willi")
    join(client, space, "willi", "write")
    make_account("rita")
    join(client, space, "rita", "read")

    def seen(name: str) -> dict[str, Any]:
        return call("read_board", me(name), board_id=board_id)

    for name in ("tester", "hilde"):
        board = seen(name)
        assert {item["id"] for item in board["items"]} == {"frame001", "answer01", "question"}, name
        assert SECRET in json.dumps(board)
        assert len(board["lines"]) == 1
        assert next(item for item in board["items"] if item["id"] == "answer01")["frame"] == "frame001"
    for name in ("willi", "rita"):
        board = seen(name)
        assert {item["id"] for item in board["items"]} == {"frame001", "question"}, name
        assert SECRET not in json.dumps(board) and board["lines"] == []
        assert next(item for item in board["items"] if item["id"] == "frame001")["content_hidden"] is True
    # Whoever hid it and may now only read sees nothing of it, as a reader.
    join(client, space, "hilde", "read")
    assert SECRET not in json.dumps(seen("hilde"))
    # The search finds hidden words for nobody, the manager neither, as the search of the interface.
    for name in ("tester", "willi", "rita"):
        assert call("search_boards", me(name), query="zweiundvierzig")["boards"] == []
    found = call("search_boards", me("tester"), query="frage")["boards"]
    assert [hit["id"] for hit in found[0]["hits"]] == ["question"]


def test_hidden_content_of_an_open_board_stays_hidden(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Unterricht", lesson(operator.id))
    make_account("willi")
    join(client, space, "willi", "write")
    with client.websocket_connect(f"/api/boards/{board_id}/live", headers={"cookie": cookie_of(operator)}) as socket:
        Browser(socket).sync()
        board = call("read_board", me("willi"), board_id=board_id)
        assert SECRET not in json.dumps(board)
        assert call("search_boards", me("willi"), query="zweiundvierzig")["boards"] == []


# --- Reading ----------------------------------------------------------------------------------------------------------


def test_read_board_gives_plain_text_and_names_of_files_never_their_content(client: TestClient, operator: Account,
                                                                            space: int) -> None:
    with SessionLocal() as db:
        db.add(Media(id="m" * 32, space_id=space, name="urlaub.jpg", kind="jpeg", mime="image/jpeg", size=10,
                     sha256="0" * 64, width=10, height=10))
        db.commit()
    board_id = make_board(client, space, "Mappe", {"items": [
        {**note("note0001", 0, 0, "Fett\nzweite Zeile"),
         "rich": [{"insert": "Fett", "attributes": {"bold": True}}, {"insert": "\nzweite Zeile"}]},
        {"id": "image001", "kind": "image", "x": 300, "y": 0, "w": 100, "h": 100, "media": "m" * 32},
        {"id": "file0001", "kind": "file", "x": 500, "y": 0, "w": 100, "h": 140, "media": "f" * 32,
         "name": "skript.pdf", "ext": "pdf", "sizeLabel": "1 MB", "pages": 3, "page": 1},
    ], "lines": []})
    board = call("read_board", me("tester"), board_id=board_id)
    items = {item["id"]: item for item in board["items"]}
    assert items["note0001"]["text"] == "Fett\nzweite Zeile" and items["note0001"]["color"] == "yellow"
    assert items["image001"]["name"] == "urlaub.jpg" and "media" not in items["image001"]
    assert items["file0001"]["name"] == "skript.pdf" and items["file0001"]["pages"] == 3
    assert "media" not in items["file0001"] and "rich" not in items["note0001"]


def test_read_board_pages_through_many_items(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Viel", {"items": [note(f"note{n:04}", n * 200, 0) for n in range(60)],
                                                  "lines": []})
    tester = me("tester")
    first = call("read_board", tester, board_id=board_id)
    assert len(first["items"]) == 50 and first["next_offset"] == 50 and first["total_items"] == 60
    rest = call("read_board", tester, board_id=board_id, offset=50)
    assert len(rest["items"]) == 10 and "next_offset" not in rest


def test_lists_have_a_limit(client: TestClient, operator: Account, space: int) -> None:
    tester = me("tester")
    with SessionLocal() as db:
        for number in range(55):
            boards.create(db, tester, space, f"Board {number}")
    assert len(call("list_boards", tester)["boards"]) == 50 and call("list_boards", tester)["more"] is True
    everything = call("list_boards", tester, limit=200)
    assert len(everything["boards"]) == 55 and everything["more"] is False
    assert [board["title"] for board in call("list_boards", tester, query="board 54")["boards"]] == ["Board 54"]
    assert len(call("search_boards", tester, query="board", limit=3)["boards"]) == 3
    for bad in (0, 201, True):
        with pytest.raises(mcp_tools.Refused):
            call("list_boards", tester, limit=bad)
    with pytest.raises(mcp_tools.Refused):
        call("search_boards", tester, query=" a ")


def test_reading_an_open_board_gives_what_is_on_it_now(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Offen")
    with client.websocket_connect(f"/api/boards/{board_id}/live", headers={"cookie": cookie_of(operator)}) as socket:
        browser = Browser(socket)
        browser.sync()
        before = browser.doc.get_state()
        with browser.doc.transaction():
            browser.items["typed001"] = {"kind": "note", "x": 0, "y": 0, "w": 180, "h": 180, "color": "blue", "z": 0}
            browser.texts["typed001"] = Text("Gerade getippt")
        socket.send_bytes(create_update_message(browser.doc.get_update(before)))
        tester = me("tester")
        wait_for(lambda: len(call("read_board", tester, board_id=board_id)["items"]) == 1)
        assert call("read_board", tester, board_id=board_id)["items"][0]["text"] == "Gerade getippt"
        assert [board["id"] for board in call("search_boards", tester, query="getippt")["boards"]] == [board_id]


# --- Writing ----------------------------------------------------------------------------------------------------------


def test_add_note_reaches_an_open_board_at_once_and_keeps_what_was_typed(client: TestClient, operator: Account,
                                                                        space: int) -> None:
    board_id = make_board(client, space, "Live", {"items": [note("note0001", 0, 0, "Da")], "lines": []})
    with client.websocket_connect(f"/api/boards/{board_id}/live", headers={"cookie": cookie_of(operator)}) as socket:
        browser = Browser(socket)
        browser.sync()
        browser.change("typed001", {"kind": "note", "x": 0, "y": 400, "w": 180, "h": 180, "color": "pink", "z": 5})
        made = call_async(client, "add_note", me("tester"), board_id=board_id, text="Erste Zeile\nZweite",
                          color="green")
        browser.receive_update()
        items = browser.items.to_py()
        assert items[made["id"]] == {"kind": "note", "color": "green", "x": made["x"], "y": made["y"], "w": 180.0,
                                     "h": 180.0, "z": 6.0}
        assert isinstance(browser.texts[made["id"]], Text)
        assert str(browser.texts[made["id"]]) == "Erste Zeile\nZweite"
        assert {"note0001", "typed001", made["id"]} <= set(items)
    with SessionLocal() as db:
        board = db.get(Board, board_id)
        assert board is not None and board.updated_by == "tester" and board.updated_by_id == operator.id
        stored = boards.snapshot_of(boards.load(db, board))
    texts = {item["id"]: item.get("text") for item in stored["items"]}
    assert texts[made["id"]] == "Erste Zeile\nZweite" and "typed001" in texts


def test_add_note_finds_a_free_place_beside_what_is_there(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Voll", {"items": [note("note0001", 0, 0), note("note0002", 220, 0),
                                                            note("note0003", 0, 220)], "lines": []})
    tester = me("tester")
    placed = [call_async(client, "add_note", tester, board_id=board_id, text=f"Neu {n}") for n in range(4)]
    board = call("read_board", tester, board_id=board_id)
    items = board["items"]
    assert len(items) == 7
    for index, one in enumerate(items):
        for other in items[index + 1:]:
            assert not overlaps(one, other), (one["id"], other["id"])
    # Beside what was there: right of its left edge, within reach.
    assert all(spot["x"] >= 180 and spot["x"] < 2000 for spot in placed)
    text = call_async(client, "add_note", tester, board_id=board_id, text="Nur Text", kind="text")
    assert (text["w"], text["h"]) == (280.0, 30.0)
    with SessionLocal() as db:
        board_row = db.get(Board, board_id)
        assert board_row is not None
        value = boards.load(db, board_row).get("items", type=Map).to_py()[text["id"]]
    assert value["kind"] == "text" and value["size"] == "m" and value["color"] == "auto"


def test_add_note_into_a_frame(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Rahmen", {"items": [
        {"id": "frame001", "kind": "frame", "x": 1000, "y": 0, "w": 500, "h": 260, "title": "Ideen", "color": "#ff8a70"},
        note("inside01", 1020, 20),
        {"id": "small001", "kind": "frame", "x": 0, "y": 0, "w": 100, "h": 100, "title": "Eng", "color": "#ff8a70"},
    ], "lines": []})
    tester = me("tester")
    made = call_async(client, "add_note", tester, board_id=board_id, text="Hinein", frame_id="frame001")
    board = call("read_board", tester, board_id=board_id)
    items = {item["id"]: item for item in board["items"]}
    assert items[made["id"]]["frame"] == "frame001"
    assert not overlaps(items[made["id"]], items["inside01"])
    frame = items["frame001"]
    assert frame["x"] <= made["x"] and made["x"] + 180 <= frame["x"] + frame["w"]
    assert frame["y"] <= made["y"] and made["y"] + 180 <= frame["y"] + frame["h"]
    with pytest.raises(mcp_tools.Refused):
        call_async(client, "add_note", tester, board_id=board_id, text="Zu groß", frame_id="small001")
    with pytest.raises(LookupError):
        call_async(client, "add_note", tester, board_id=board_id, text="Kein Rahmen", frame_id="inside01")


def test_add_note_refuses_what_is_too_long_empty_or_unseen(client: TestClient, operator: Account, space: int) -> None:
    board_id = make_board(client, space, "Grenzen")
    tester = me("tester")
    for args in ({"text": "x" * 10_001}, {"text": "  \n "}, {"text": "a\x1bb"}, {"text": "a", "color": "red"},
                 {"text": "a", "kind": "shape"}, {"text": "a", "kind": "text", "color": "blue"}):
        with pytest.raises(mcp_tools.Refused):
            call_async(client, "add_note", tester, board_id=board_id, **args)
    assert call("read_board", tester, board_id=board_id)["items"] == []
    made = call_async(client, "add_note", tester, board_id=board_id, text="y" * 10_000)
    assert made["kind"] == "note"


def test_a_board_starts_from_a_template_nexcanvas_comes_with(client: TestClient, operator: Account,
                                                             space: int) -> None:
    """FRAGEN M1: the shipped templates (built in the browser, copied for the server) by their name in German or
    English or by their id; the space's own of the same name still comes first."""
    tester = me("tester")
    with SessionLocal() as db:
        row = db.get(Account, tester.id)
        assert row is not None
        row.language = "de"
        db.commit()
    names = call("list_spaces", tester)["shipped_templates"]
    assert len(names) == len(mcp_tools._shipped()) and {"Ablaufdiagramm", "Wochenplan", "Leer"} <= set(names)

    def texts(made: dict[str, Any]) -> set[str]:
        return {item.get("text") for item in call("read_board", tester, board_id=made["id"])["items"]} - {None, ""}

    german = call("create_board", tester, space_id=space, title="Woche", template="  wochenplan ")
    english = call("create_board", tester, space_id=space, title="Week", template="Week plan")
    by_id = call("create_board", tester, space_id=space, title="Ablauf", template="flowchart")
    both = call("create_board", tester, space_id=space, title="Retro", template="Retro")
    assert {"Diese Woche", "Mo", "So"} <= texts(german) and {"This week", "Mon", "Sun"} <= texts(english)
    assert {"Ablauf", "Ja", "Nein"} <= texts(by_id), "by its id: in the account's language"
    assert "Lief gut" in texts(both), "the same name in both languages: the account's"
    with SessionLocal() as db:
        db.add(BoardTemplate(space_id=space, name="Wochenplan", content={"items": [note("tmpl0001", 0, 0, "Eigen")],
                                                                          "lines": []}))
        db.commit()
    assert texts(call("create_board", tester, space_id=space, title="Eigen", template="Wochenplan")) == {"Eigen"}
    with pytest.raises(LookupError):
        call("create_board", tester, space_id=space, title="X", template="templates")


def test_every_shipped_template_makes_a_board_in_both_languages(client: TestClient, operator: Account,
                                                               space: int) -> None:
    """The copy is what the browser builds; the server takes each of them as it takes a new board."""
    tester = me("tester")
    for key, entry in mcp_tools._shipped().items():
        for language in mcp_tools.SHIPPED_LANGUAGES:
            made = call("create_board", tester, space_id=space, title=key, template=entry["name"][language])
            assert made["items"] == len(entry["content"][language]["items"]), (key, language)


def test_create_rename_and_trash_like_the_interface(client: TestClient, operator: Account, space: int) -> None:
    tester = me("tester")
    with SessionLocal() as db:
        db.add(BoardTemplate(space_id=None, name="Retro", content={"items": [note("tmpl0001", 0, 0, "Gut")],
                                                                   "lines": []}))
        other = client.post("/api/spaces", json={"name": "Andere"}).json()["id"]
        db.add(BoardTemplate(space_id=other, name="Fremd", content={"items": [], "lines": []}))
        db.commit()
    assert call("list_spaces", tester)["server_templates"] == ["Retro"]
    made = call("create_board", tester, space_id=space, title="Rückblick", template="retro")
    assert made["items"] == 1 and made["space_id"] == space
    with pytest.raises(LookupError):
        call("create_board", tester, space_id=space, title="X", template="Fremd")
    with pytest.raises(mcp_tools.Refused):
        call("create_board", tester, space_id=space, title="   ")
    with SessionLocal() as db:
        assert db.get(Visit, (tester.id, made["id"])) is not None

    renamed = call("rename_board", tester, board_id=made["id"], title="  Neuer   Name ")
    assert renamed["title"] == "Neuer Name"
    with pytest.raises(mcp_tools.Refused):
        call("rename_board", tester, board_id=made["id"], title="x" * 201)

    with client.websocket_connect(f"/api/boards/{made['id']}/live", headers={"cookie": cookie_of(operator)}) as socket:
        Browser(socket).sync()
        gone = call_async(client, "trash_board", tester, board_id=made["id"])
        assert gone["trashed"] is True
        with pytest.raises(Exception):  # noqa: B017 - the room closed the connection
            socket.receive_bytes()
    assert [board["id"] for board in client.get("/api/boards", params={"deleted": True}).json()] == [made["id"]]
    assert client.post(f"/api/boards/{made['id']}/restore").status_code == 200
    assert call("read_board", tester, board_id=made["id"])["title"] == "Neuer Name"


# --- What the module gets ---------------------------------------------------------------------------------------------


def test_every_tool_has_a_closed_schema_with_bounds() -> None:
    assert set(mcp_tools.TOOL_SCHEMAS) == set(mcp_tools.TOOL_FUNCTIONS) == set(mcp_tools.TOOL_DESCRIPTIONS) \
        == set(mcp_tools.TOOL_GROUPS)
    for name, schema in mcp_tools.TOOL_SCHEMAS.items():
        assert schema["type"] == "object" and schema["additionalProperties"] is False, name
        for key, field in schema["properties"].items():
            if field["type"] == "string":
                assert "maxLength" in field or "enum" in field, (name, key)
            if field["type"] == "integer":
                assert "minimum" in field and "maximum" in field, (name, key)
        assert set(schema["required"]) <= set(schema["properties"])
        assert mcp_tools.TOOL_DESCRIPTIONS[name].isascii()
    assert mcp_tools.TOOL_SCHEMAS["add_note"]["properties"]["text"]["maxLength"] == 10_000
    assert mcp_tools.TOOL_SCHEMAS["search_boards"]["properties"]["query"]["minLength"] == 2
    assert mcp_tools.TOOL_SCHEMAS["list_boards"]["properties"]["limit"]["maximum"] == 200
    assert mcp_tools.TOOL_GROUPS["trash_board"] == "risky" and mcp_tools.DANGEROUS == {"trash_board"}
