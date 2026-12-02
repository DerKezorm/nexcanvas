"""The symbol and colour of spaces and boards (since 0.13.0): stored as the shared kit has them (a lucide name, ``#rrggbb``,
"" for none), checked by the server, set with the rights of renaming, and named wherever a space or board goes out:
the browser's lists and the board itself, ``/api/v1`` and the MCP tools. A database of 0.10.0 gets the new columns
empty at its start."""

from __future__ import annotations

import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import SessionLocal
from app.models import Account
from app.services import apitokens, mcp_tools

from . import test_bestand
from .conftest import join, make_account, new_client

#: The marks of pytest under a short name.
parametrize = pytest.mark.parametrize

#: The database of 0.10.0 started by the running version (the fixture of ``test_bestand.py``).
bestand = test_bestand.bestand


def board(client: TestClient, space: int, title: str = "Plan") -> dict:
    answer = client.post("/api/boards", json={"space_id": space, "title": title})
    assert answer.status_code == 201, answer.text
    return answer.json()


def code(answer) -> str:
    return answer.json()["detail"]["code"]


# --- Boards -----------------------------------------------------------------------------------------------------------


def test_a_new_board_has_no_symbol_and_no_colour(client: TestClient, operator: Account, space: int) -> None:
    made = board(client, space)
    assert (made["icon"], made["color"]) == ("", "")


def test_a_board_takes_a_symbol_and_a_colour_and_shows_them_everywhere(client: TestClient, operator: Account,
                                                                        space: int) -> None:
    made = board(client, space)
    answer = client.patch(f"/api/boards/{made['id']}", json={"icon": "book-open", "color": "#60A5FA"})
    assert answer.status_code == 200, answer.text
    # The colour is kept in lower case, as the kit writes it.
    assert (answer.json()["icon"], answer.json()["color"]) == ("book-open", "#60a5fa")
    assert answer.json()["title"] == "Plan"
    shown = client.get(f"/api/boards/{made['id']}").json()
    assert (shown["icon"], shown["color"]) == ("book-open", "#60a5fa")
    listed = next(b for b in client.get("/api/boards").json() if b["id"] == made["id"])
    assert (listed["icon"], listed["color"]) == ("book-open", "#60a5fa")
    # "" takes them away again; what is not named stays.
    cleared = client.patch(f"/api/boards/{made['id']}", json={"color": ""}).json()
    assert (cleared["icon"], cleared["color"]) == ("book-open", "")
    assert client.patch(f"/api/boards/{made['id']}", json={"icon": ""}).json()["icon"] == ""


@parametrize("icon", ["Book", "book_open", "book--open", "-book", "book-", "a" * 41, "<svg>", "book open"])
def test_a_board_refuses_what_is_no_symbol(client: TestClient, operator: Account, space: int, icon: str) -> None:
    made = board(client, space)
    answer = client.patch(f"/api/boards/{made['id']}", json={"icon": icon})
    assert answer.status_code == 422 and code(answer) == "invalid_icon", answer.text
    assert client.get(f"/api/boards/{made['id']}").json()["icon"] == ""


@parametrize("color", ["red", "#fff", "#12345g", "#1234567", "url(x)", "#12 456"])
def test_a_board_refuses_what_is_no_colour(client: TestClient, operator: Account, space: int, color: str) -> None:
    made = board(client, space)
    answer = client.patch(f"/api/boards/{made['id']}", json={"color": color})
    assert answer.status_code == 422 and code(answer) == "invalid_color", answer.text
    assert client.get(f"/api/boards/{made['id']}").json()["color"] == ""


def test_the_longest_symbol_name_is_taken(client: TestClient, operator: Account, space: int) -> None:
    made = board(client, space)
    name = "-".join(["abcdefg"] * 5)  # 39 characters
    assert client.patch(f"/api/boards/{made['id']}", json={"icon": name}).json()["icon"] == name


def test_who_may_rename_a_board_gives_it_its_look_and_readers_do_not(client: TestClient, operator: Account,
                                                                     space: int) -> None:
    rita, will = make_account("rita"), make_account("will")
    join(client, space, "rita", "read")
    join(client, space, "will", "edit")
    made = board(client, space)
    with new_client(rita) as reader, new_client(will) as writer:
        refused = reader.patch(f"/api/boards/{made['id']}", json={"icon": "star", "color": "#ff0000"})
        assert refused.status_code == 403
        taken = writer.patch(f"/api/boards/{made['id']}", json={"icon": "star", "color": "#ff0000"})
        assert taken.status_code == 200 and taken.json()["icon"] == "star"
        # The reader sees it as it is now.
        assert reader.get(f"/api/boards/{made['id']}").json()["color"] == "#ff0000"


def test_a_copy_looks_like_its_board(client: TestClient, operator: Account, space: int) -> None:
    made = board(client, space)
    client.patch(f"/api/boards/{made['id']}", json={"icon": "rocket", "color": "#a78bfa"})
    copied = client.post(f"/api/boards/{made['id']}/copy", json={"title": "Plan 2"})
    assert copied.status_code == 201, copied.text
    assert (copied.json()["icon"], copied.json()["color"]) == ("rocket", "#a78bfa")


# --- Spaces -----------------------------------------------------------------------------------------------------------


def test_a_space_takes_a_symbol_on_making_and_after(client: TestClient, operator: Account) -> None:
    made = client.post("/api/spaces", json={"name": "Garten", "color": "#4ade80", "icon": "flower"})
    assert made.status_code == 201, made.text
    assert (made.json()["icon"], made.json()["color"]) == ("flower", "#4ade80")
    plain = client.post("/api/spaces", json={"name": "Ohne"}).json()
    assert plain["icon"] == ""
    changed = client.patch(f"/api/spaces/{plain['id']}", json={"icon": "house", "color": "#F472B6"})
    assert changed.status_code == 200, changed.text
    assert (changed.json()["icon"], changed.json()["color"]) == ("house", "#f472b6")
    listed = next(s for s in client.get("/api/spaces").json() if s["id"] == plain["id"])
    assert (listed["icon"], listed["color"]) == ("house", "#f472b6")
    assert listed["name"] == "Ohne"


def test_a_space_refuses_a_wrong_symbol_and_keeps_needing_a_colour(client: TestClient, operator: Account,
                                                                    space: int) -> None:
    assert code(client.patch(f"/api/spaces/{space}", json={"icon": "Haus"})) == "invalid_icon"
    assert code(client.post("/api/spaces", json={"name": "X", "icon": "a b"})) == "invalid_icon"
    # A space always has a colour (a dot in it when it has no symbol): "" is no colour it takes.
    assert code(client.patch(f"/api/spaces/{space}", json={"color": ""})) == "invalid_color"
    assert client.patch(f"/api/spaces/{space}", json={"icon": ""}).json()["icon"] == ""


def test_only_managers_give_a_space_its_look(client: TestClient, operator: Account, space: int) -> None:
    will = make_account("will")
    join(client, space, "will", "edit")
    with new_client(will) as writer:
        assert writer.patch(f"/api/spaces/{space}", json={"icon": "star"}).status_code == 403
        assert writer.get("/api/spaces").json()[0]["icon"] == ""


def test_the_look_of_a_space_shows_in_the_bin_and_for_the_operator(client: TestClient, operator: Account,
                                                                   space: int) -> None:
    client.patch(f"/api/spaces/{space}", json={"icon": "briefcase"})
    other = client.post("/api/spaces", json={"name": "Alt", "icon": "archive"}).json()
    assert client.get("/api/admin/spaces").json()[0]["icon"] in {"briefcase", "archive"}
    everyone = {s["id"]: s for s in client.get("/api/admin/spaces").json()}
    assert everyone[space]["icon"] == "briefcase" and everyone[space]["color"].startswith("#")
    assert client.delete(f"/api/spaces/{other['id']}").status_code == 204
    binned = client.get("/api/spaces/bin").json()
    assert [(s["id"], s["icon"]) for s in binned] == [(other["id"], "archive")]


# --- Programs ---------------------------------------------------------------------------------------------------------


def test_api_v1_names_the_look_of_spaces_and_boards(client: TestClient, operator: Account, space: int) -> None:
    apitokens.forget()
    assert client.put("/api/settings", json={"api_tokens_allowed": True}).status_code == 200
    secret = client.post("/api/api-tokens", json={"name": "nexdeck"}).json()["secret"]
    made = board(client, space)
    client.patch(f"/api/boards/{made['id']}", json={"icon": "map", "color": "#2dd4bf"})
    client.patch(f"/api/spaces/{space}", json={"icon": "house"})
    with new_client() as program:
        headers = {"Authorization": f"Bearer {secret}"}
        spaces = program.get("/api/v1/spaces", headers=headers).json()
        assert (spaces[0]["icon"], spaces[0]["role"], spaces[0]["level"]) == ("house", "manage", "manage")
        listed = program.get("/api/v1/boards", headers=headers).json()
        assert (listed[0]["icon"], listed[0]["color"], listed[0]["title"]) == ("map", "#2dd4bf", "Plan")
        one = program.get(f"/api/v1/boards/{made['id']}", headers=headers).json()
        assert (one["icon"], one["color"]) == ("map", "#2dd4bf")
        recent = program.get("/api/v1/dashboard", headers=headers).json()["recent"]
        assert recent[0]["icon"] == "map"
    apitokens.forget()


def test_the_mcp_tools_name_the_look_of_spaces_and_boards(client: TestClient, operator: Account, space: int) -> None:
    made = board(client, space)
    client.patch(f"/api/boards/{made['id']}", json={"icon": "map", "color": "#2dd4bf"})
    client.patch(f"/api/spaces/{space}", json={"icon": "house", "color": "#60a5fa"})
    with SessionLocal() as db:
        me = db.query(Account).filter_by(name="tester").one()
        spaces = mcp_tools.TOOL_FUNCTIONS["list_spaces"](db, me)["spaces"]
        assert (spaces[0]["icon"], spaces[0]["color"], spaces[0]["name"]) == ("house", "#60a5fa", "Home")
        found = mcp_tools.TOOL_FUNCTIONS["list_boards"](db, me)
    listed = found["boards"] if isinstance(found, dict) else found
    assert (listed[0]["icon"], listed[0]["color"]) == ("map", "#2dd4bf")


# --- A database of before ---------------------------------------------------------------------------------------------


def test_spaces_and_boards_of_0_10_0_get_the_new_columns_empty(bestand) -> None:
    columns_before, _ = bestand
    assert "icon" not in columns_before["spaces"] and "icon" not in columns_before["boards"]
    connection = sqlite3.connect(str(get_settings().database_path))
    try:
        spaces = connection.execute("SELECT icon, color FROM spaces").fetchall()
        boards = connection.execute("SELECT icon, color FROM boards").fetchall()
    finally:
        connection.close()
    assert spaces and all(icon == "" and color.startswith("#") for icon, color in spaces)
    assert boards and all((icon, color) == ("", "") for icon, color in boards)
