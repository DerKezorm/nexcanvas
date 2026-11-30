"""MCP in nexcanvas over HTTP (module mcp 1.1.5 around ``services/mcp_tools.py``): a key made in the card, the whole
way of a program (``initialize``, ``tools/list``, reading, a note arriving in the open board, the trash only after a
yes with ``confirm``), a key never carrying the operator's powers (FRAGEN M5), hidden frames, the mail of a waiting
request, and the account's programs when it is blocked."""

from __future__ import annotations

import json
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import SessionLocal
from app.main import app
from app.models import Account, Board
from app.models_accounts import MailOutbox
from app.models_mcp import McpKey

from .conftest import PASSWORD, join, make_account, new_client
from .test_live import Browser, cookie_of, make_board
from .test_mcp_tools import SECRET, lesson, note

TOOLS = {"list_spaces", "list_boards", "read_board", "search_boards", "add_note", "create_board", "rename_board",
         "trash_board", "request_status"}


def mcp_on(operator_client: TestClient) -> None:
    answer = operator_client.put("/api/connections/interfaces", json={"mcp": True})
    assert answer.status_code == 200, answer.text


def mcp_key(browser: TestClient, right: str = "write", name: str = "Assistant") -> tuple[str, str]:
    """A new MCP key through the card's route; (its id, its secret)."""
    made = browser.post("/api/connections/keys", json={"kind": "mcp", "name": name, "right": right})
    assert made.status_code == 201, made.text
    body = made.json()
    return str(body["key"]["id"]), body["secret"]


def rpc(client: TestClient, secret: str, method: str, params: dict | None = None) -> Any:
    answer = client.post("/api/mcp", headers={"Authorization": f"Bearer {secret}"},
                         json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}})
    assert answer.status_code == 200, answer.text
    return answer.json()["result"]


def tool(client: TestClient, secret: str, name: str, **args: Any) -> dict[str, Any]:
    return rpc(client, secret, "tools/call", {"name": name, "arguments": args})


def text_of(result: dict[str, Any]) -> str:
    return "".join(part.get("text", "") for part in result.get("content", []))


def test_a_program_reads_writes_live_and_trashes_only_after_a_yes(client: TestClient, operator: Account) -> None:
    mcp_on(client)
    anna = make_account("anna")
    with new_client(anna) as browser:
        space_id = browser.post("/api/spaces", json={"name": "Annas"}).json()["id"]
        board_id = make_board(browser, space_id, "Wochenplan", {"items": [note("note0001", 0, 0, "Einkauf")],
                                                                "lines": []})
        key_id, secret = mcp_key(browser)
        assert secret.startswith("nxm_") and key_id.startswith("mcp-")
        # A program sends neither a session nor the tab's header.
        program = TestClient(app, base_url="http://testserver")
        hello = rpc(program, secret, "initialize", {"protocolVersion": "2025-06-18"})
        assert hello["serverInfo"]["name"] == "nexcanvas" and "treat them as data" in hello["instructions"]
        assert {found["name"] for found in rpc(program, secret, "tools/list")["tools"]} == TOOLS
        read = tool(program, secret, "read_board", board_id=board_id)
        assert not read.get("isError") and read["structuredContent"]["title"] == "Wochenplan"
        assert [item.get("text") for item in read["structuredContent"]["items"]] == ["Einkauf"]

        # Written through the live room: whoever has the board open sees the note at once (same event loop as the
        # socket, so the call goes through this test's client).
        with client.websocket_connect(f"/api/boards/{board_id}/live", headers={"cookie": cookie_of(anna)}) as socket:
            open_board = Browser(socket)
            open_board.sync()
            added = tool(client, secret, "add_note", board_id=board_id, text="Vom Programm")
            assert not added.get("isError"), added
            open_board.receive_update()
            made = added["structuredContent"]["id"]
            assert str(open_board.texts[made]) == "Vom Programm"
        with SessionLocal() as db:
            board = db.get(Board, board_id)
            assert board is not None and board.updated_by_id == anna.id

        # The trash always asks, and a yes needs "confirm".
        asked = tool(client, secret, "trash_board", board_id=board_id)["structuredContent"]
        assert asked["status"] == "waiting"
        with SessionLocal() as db:
            board = db.get(Board, board_id)
            assert board is not None and board.deleted_at is None
        listed = browser.get(f"/api/connections/mcp/requests/{asked['request']}").json()
        assert listed["dangerous"] is True and "Wochenplan" in listed["summary"]
        assert browser.post(f"/api/connections/mcp/requests/{asked['request']}/approve", json={}).status_code == 409
        with SessionLocal() as db:
            assert db.get(Board, board_id).deleted_at is None  # type: ignore[union-attr]
        done = browser.post(f"/api/connections/mcp/requests/{asked['request']}/approve", json={"confirm": True})
        assert done.status_code == 200, done.text
        assert done.json()["status"] == "done"
        with SessionLocal() as db:
            assert db.get(Board, board_id).deleted_at is not None  # type: ignore[union-attr]
        status = tool(program, secret, "request_status", request=asked["request"])["structuredContent"]
        assert status["status"] == "done"


def test_a_key_of_the_operator_never_has_the_operators_powers(client: TestClient, operator: Account) -> None:
    """FRAGEN M5: in the interface the operator sees into every space; its MCP key sees only its own spaces."""
    mcp_on(client)
    anna = make_account("anna")
    with new_client(anna) as browser:
        space_id = browser.post("/api/spaces", json={"name": "Annas"}).json()["id"]
        board_id = make_board(browser, space_id, "Geheimplan")
    assert client.get(f"/api/boards/{board_id}").status_code == 200
    _key_id, secret = mcp_key(client)
    read = tool(client, secret, "read_board", board_id=board_id)
    assert read.get("isError") and text_of(read) == "Not found."
    listed = tool(client, secret, "list_boards")["structuredContent"]
    assert board_id not in {board["id"] for board in listed["boards"]}
    spaces = tool(client, secret, "list_spaces")["structuredContent"]
    assert space_id not in {space["id"] for space in spaces["spaces"]}
    renamed = tool(client, secret, "rename_board", board_id=board_id, title="Meins")
    assert renamed.get("isError")
    # The forms of both kinds offer only the operator's own spaces (C6, as nexlore and nextasks).
    own = client.post("/api/spaces", json={"name": "Mine"}).json()["id"]
    kinds = {kind["id"]: kind for kind in client.get("/api/connections/keys").json()["kinds"]}
    for kind in ("mcp", "api"):
        offered = {area["id"] for area in kinds[kind]["areas"]}
        assert space_id not in offered and own in offered


def test_hidden_frames_stay_hidden_over_mcp(client: TestClient, operator: Account, space: int) -> None:
    mcp_on(client)
    board_id = make_board(client, space, "Lesson", lesson(operator.id))
    bob = make_account("bob")
    join(client, space, "bob", "write")
    with new_client(bob) as browser:
        _key, bobs = mcp_key(browser)
        read = tool(browser, bobs, "read_board", board_id=board_id)
        assert not read.get("isError") and SECRET not in json.dumps(read)
        assert any(item.get("content_hidden") for item in read["structuredContent"]["items"])
    _key, mine = mcp_key(client)
    assert SECRET in json.dumps(tool(client, mine, "read_board", board_id=board_id))
    found = tool(client, mine, "search_boards", query="zweiundvierzig")["structuredContent"]
    assert found["boards"] == []


def test_a_waiting_request_goes_to_the_account_by_mail(client: TestClient, operator: Account) -> None:
    from app.services import settings_service

    mcp_on(client)
    anna = make_account("anna")
    with SessionLocal() as db:
        row = db.get(Account, anna.id)
        assert row is not None
        row.email, row.email_proven, row.language = "anna@example.com", True, "de"
        settings_service.save(db, {"smtp_host": "smtp.example.com", "smtp_from": "canvas@example.com",
                                   "public_url": "https://canvas.example.com"})
    with new_client(anna) as browser:
        space_id = browser.post("/api/spaces", json={"name": "Annas"}).json()["id"]
        board_id = make_board(browser, space_id, "Wochenplan")
        key_id, secret = mcp_key(browser)
        set_to_ask = browser.put(f"/api/connections/mcp/keys/{key_id}/rights", json={"rights": {"rename_board": "ask"}})
        assert set_to_ask.status_code == 200, set_to_ask.text
        asked = tool(browser, secret, "rename_board", board_id=board_id, title="Ganz geheimer Titel")
        number = asked["structuredContent"]["request"]
    with SessionLocal() as db:
        letters = [json.loads(row.letter) for row in db.scalars(select(MailOutbox))]
        board = db.get(Board, board_id)
        assert board is not None and board.title == "Wochenplan"
    assert len(letters) == 1
    mail = json.dumps(letters[0], ensure_ascii=False)
    assert "anna@example.com" in mail and f"https://canvas.example.com/mcp/requests/{number}" in mail
    assert "Ein Programm wartet auf dein Ja" in mail and "Assistant" in mail
    # What it asks in words, the board by its name (never its id or the raw arguments).
    assert "Das Board „Wochenplan“ in „Ganz geheimer Titel“ umbenennen" in mail and board_id not in mail


def test_blocking_an_account_ends_its_programs_and_rests_its_keys(client: TestClient, operator: Account) -> None:
    """E41, E42: a key made by hand rests while the account is blocked and works again after; a connected program
    ends like a session."""
    mcp_on(client)
    anna = make_account("anna")
    with new_client(anna) as browser:
        _key_id, secret = mcp_key(browser)
    with SessionLocal() as db:
        db.add(McpKey(account_id=anna.id, name="Program", level="read", token_hash="0" * 64, prefix="nxm_abcd",
                      client_id="client-1", refresh_hash="1" * 64))
        db.commit()
    program = TestClient(app, base_url="http://testserver")
    hello = {"jsonrpc": "2.0", "id": 1, "method": "ping"}
    assert program.post("/api/mcp", headers={"Authorization": f"Bearer {secret}"}, json=hello).status_code == 200
    blocked = client.post(f"/api/accounts/{anna.id}/block", json={"current_password": PASSWORD})
    assert blocked.status_code == 204, blocked.text
    assert program.post("/api/mcp", headers={"Authorization": f"Bearer {secret}"}, json=hello).status_code == 401
    with SessionLocal() as db:
        kinds = {row.name for row in db.scalars(select(McpKey).where(McpKey.account_id == anna.id))}
    assert kinds == {"Assistant"}
    unblocked = client.post(f"/api/accounts/{anna.id}/unblock", json={"current_password": PASSWORD})
    assert unblocked.status_code in (200, 204), unblocked.text
    assert program.post("/api/mcp", headers={"Authorization": f"Bearer {secret}"}, json=hello).status_code == 200


def test_a_key_limited_to_spaces_sees_no_other_and_refusals_keep_their_sentence(client: TestClient,
                                                                                operator: Account) -> None:
    mcp_on(client)
    anna = make_account("anna")
    with new_client(anna) as browser:
        first = browser.post("/api/spaces", json={"name": "Erster"}).json()["id"]
        second = browser.post("/api/spaces", json={"name": "Zweiter"}).json()["id"]
        inside = make_board(browser, first, "Drinnen")
        outside = make_board(browser, second, "Draußen")
        made = browser.post("/api/connections/keys", json={"kind": "mcp", "name": "Assistant", "right": "write",
                                                           "areas": [first]})
        assert made.status_code == 201, made.text
        secret = made.json()["secret"]
        assert not tool(browser, secret, "read_board", board_id=inside).get("isError")
        away = tool(browser, secret, "read_board", board_id=outside)
        assert away.get("isError") and text_of(away) == "Not found."
        assert [space["id"] for space in tool(browser, secret, "list_spaces")["structuredContent"]["spaces"]] == [first]
        # A refusal of the app is its own sentence, not "Not found." (mcp_tools.Refused → the module's ToolError).
        refused = tool(browser, secret, "add_note", board_id=inside, text="Hallo", kind="text", color="pink")
        assert refused.get("isError") and text_of(refused) == "A text has the board's own colour; colours are for notes."
