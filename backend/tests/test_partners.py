"""Cards from nexfolk and nexnotes on a board (module verbinden 0.4.0, V65, V66; plan "Entwurf nexcanvas und nexnotes
verbinden", rules N1 to N5, F1 to F4): only reading at the partner, the fields of a contact chosen, the photo kept as a
file of the space, a page for guests without the way into the partner, boards for nexnotes as a picture in JSON.

The partners are played by a stand-in for ``nexverbinden.call`` that records every question."""

from __future__ import annotations

import ast
import base64
import io
import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.db import SessionLocal
from app.models import Account, Media
from app.services import partners, settings_service
from app.vendor import nexverbinden
from app.vendor.nexverbinden import reach

from .test_live import make_board

FOLK = "https://folk.example.com"
NOTES = "https://notes.example.com"


def _photo() -> str:
    picture = io.BytesIO()
    Image.new("RGB", (40, 40), (200, 80, 60)).save(picture, "PNG")
    return base64.b64encode(picture.getvalue()).decode("ascii")


CARD = {"id": "c1", "name": "Robin Example", "company": "Example Ltd",
        "phones": [{"kind": "cell", "value": "+49 30 000000"}], "emails": [{"kind": "work", "value": "robin@example.com"}],
        "photo": "tag-1", "open": "/?k=c1"}
NOTE = {"id": "n1", "title": "Shopping", "text": "Milk\nBread", "checklist": [{"text": "Eggs", "checked": True}],
        "folder": {"name": "Home", "symbol": "house", "color": "#d9a21b"}, "updated": "2026-12-03T10:00:00+00:00",
        "open": "/note/n1"}


class Partners:
    """The stand-in for both partners: what each has, and every question asked."""

    def __init__(self) -> None:
        self.asked: list[tuple[str, str, str, Any]] = []
        self.cards: dict[str, dict[str, Any]] = {"c1": dict(CARD)}
        self.notes: dict[str, dict[str, Any]] = {"n1": dict(NOTE)}
        self.connected = {"nexfolk", "nexnotes"}

    def call(self, store: Any, config: Any, account_id: Any, partner: str, method: str, path: str, now: Any, *,
             body: Any = None, params: Any = None) -> reach.Answer:
        self.asked.append((partner, method, path, params))
        if partner == "nexfolk" and path.endswith("/photo"):
            return reach.Answer(200, {"type": "image/jpeg", "data": _photo(), "tag": "tag-1"}, "")
        things = self.cards if partner == "nexfolk" else self.notes
        key = "cards" if partner == "nexfolk" else "notes"
        ids = (params or {}).get("id")
        found = [things[one] for one in ids if one in things] if ids else list(things.values())
        return reach.Answer(200, {key: found, "more": False}, "")


@pytest.fixture
def partner(monkeypatch: pytest.MonkeyPatch) -> Partners:
    stand_in = Partners()
    partners.forget()
    monkeypatch.setattr(nexverbinden, "call", stand_in.call)
    monkeypatch.setattr(partners, "connection", lambda db, account_id, name: SimpleNamespace(
        partner_base=FOLK if name == "nexfolk" else NOTES) if name in stand_in.connected else None)
    return stand_in


def test_nothing_on_a_board_ever_writes_to_nexfolk_or_nexnotes(client: TestClient, operator: Account, space: int,
                                                               partner: Partners) -> None:
    """N1: every question to a partner, for every route that asks one, is a GET; and the service asks the module in
    one place only, with a GET written into it."""
    board = make_board(client, space)
    assert client.get("/api/partners/nexfolk/cards", params={"q": "robin"}).status_code == 200
    assert client.post("/api/partners/nexfolk/cards/c1/take", json={"board_id": board}).status_code == 200
    assert client.get("/api/partners/nexnotes/notes", params={"q": ""}).status_code == 200
    assert client.post("/api/partners/nexnotes/notes/take", json={"board_id": board, "ids": ["n1"]}).status_code == 200
    for name, cards in (("nexfolk", [{"id": "c1", "tag": "old"}]), ("nexnotes", [{"id": "n1"}])):
        answer = client.post(f"/api/partners/{name}/refresh", json={"board_id": board, "cards": cards})
        assert answer.status_code == 200, answer.text
    assert partner.asked and {method for _, method, _, _ in partner.asked} == {"GET"}
    source = Path(partners.__file__).read_text(encoding="utf-8")
    calls = [node for node in ast.walk(ast.parse(source)) if isinstance(node, ast.Call)
             and isinstance(node.func, ast.Attribute) and node.func.attr in ("call", "access")]
    assert len(calls) == 1
    assert isinstance(calls[0].args[4], ast.Constant) and calls[0].args[4].value == "GET"


def test_a_contact_goes_on_a_board_with_the_fields_chosen(client: TestClient, operator: Account, space: int,
                                                          partner: Partners) -> None:
    """Photo, name and company unless chosen otherwise; telephone and mail only when asked for (the board is shared,
    maybe with guests). The photo is kept as a file of the board's space, so guests see it too."""
    board = make_board(client, space)
    plain = client.post("/api/partners/nexfolk/cards/c1/take", json={"board_id": board}).json()
    assert (plain["name"], plain["company"], plain["phones"], plain["emails"]) == ("Robin Example", "Example Ltd",
                                                                                  [], [])
    assert plain["fields"] == ["photo", "name", "company"] and plain["open"] == FOLK + "/?k=c1"
    with SessionLocal() as db:
        kept = db.get(Media, plain["photo"]["id"])
        assert kept is not None and kept.space_id == space and kept.kind == "jpeg"
    more = client.post("/api/partners/nexfolk/cards/c1/take",
                       json={"board_id": board, "fields": ["name", "phones", "emails"]}).json()
    assert more["phones"] == ["+49 30 000000"] and more["emails"] == ["robin@example.com"]
    assert more["company"] == "" and more["photo"] is None and more["tag"] is None
    assert not any(path.endswith("/photo") for _, _, path, _ in partner.asked[-1:])


def test_a_card_gone_at_the_partner_comes_back_as_gone_and_one_without_connection_is_refused(
        client: TestClient, operator: Account, space: int, partner: Partners) -> None:
    """N2: a contact or note gone there comes back as gone (the card keeps what it showed); F1: without an own
    connection nobody reads again."""
    board = make_board(client, space)
    del partner.notes["n1"]
    answer = client.post("/api/partners/nexnotes/refresh", json={"board_id": board, "cards": [{"id": "n1"}]})
    assert answer.status_code == 200 and answer.json() == {"found": {"n1": None}}
    partner.connected.discard("nexnotes")
    assert client.get("/api/partners").json() == {"nexfolk": True, "nexnotes": False}
    refused = client.post("/api/partners/nexnotes/refresh", json={"board_id": board, "cards": [{"id": "n1"}]})
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "partner_not_connected"


def test_who_may_only_read_takes_nothing_and_reads_nothing_again(client: TestClient, operator: Account, space: int,
                                                                partner: Partners) -> None:
    from .conftest import join, make_account, new_client

    board = make_board(client, space)
    reader = make_account("riley")
    join(client, space, "riley", "read")
    with new_client(reader) as browser:
        taken = browser.post("/api/partners/nexfolk/cards/c1/take", json={"board_id": board})
        again = browser.post("/api/partners/nexnotes/refresh", json={"board_id": board, "cards": [{"id": "n1"}]})
    assert taken.status_code in (403, 404) and again.status_code in (403, 404)
    assert partner.asked == []


def test_a_page_for_guests_shows_a_card_but_never_the_way_into_the_partner(client: TestClient, operator: Account,
                                                                          space: int) -> None:
    """F4: the page of a link for guests shows the card as it was read, without the link "In nexnotes öffnen"."""
    origin = {"partner": "nexnotes", "id": "n1", "open": NOTES + "/note/n1", "read": 1}
    content = {"items": [
        {"id": "card0001", "kind": "notecard", "x": 0, "y": 0, "w": 240, "h": 200, "title": "Shopping",
         "body": "Milk", "checklist": [], "origin": origin},
        {"id": "card0002", "kind": "contact", "x": 300, "y": 0, "w": 240, "h": 120, "name": "Robin",
         "origin": {**origin, "partner": "nexfolk", "open": FOLK + "/?k=c1"}},
    ]}
    board = make_board(client, space, content=content)
    inside = client.get(f"/api/boards/{board}").json()["picture"]["items"]
    assert {item["origin"]["open"] for item in inside} == {NOTES + "/note/n1", FOLK + "/?k=c1"}
    with SessionLocal() as db:
        settings_service.save(db, {"shares_allowed": True})
    token = client.put(f"/api/boards/{board}/share", json={}).json()["link"].rsplit("/", 1)[1]
    with TestClient(client.app, base_url="http://testserver") as stranger:
        page = stranger.get(f"/api/public/{token}").json()
    shown = page["picture"]["items"]
    assert [item["title" if item["kind"] == "notecard" else "name"] for item in shown] == ["Shopping", "Robin"]
    assert all("open" not in item["origin"] and item["origin"]["id"] for item in shown)
    assert "example.com" not in json.dumps(page)


def test_cards_from_partners_go_out_as_words_and_come_back_with_their_origin(client: TestClient, operator: Account,
                                                                             space: int) -> None:
    from app.services import canvas_file

    item = {"id": "card0001", "kind": "notecard", "x": 0, "y": 0, "w": 240, "h": 200, "title": "Shopping",
            "body": "Milk", "checklist": [{"text": "Eggs", "checked": True}],
            "origin": {"partner": "nexnotes", "id": "n1", "read": 1}}
    canvas, _ = canvas_file.to_canvas({"items": [item], "lines": []}, {})
    node = canvas["nodes"][0]
    assert node["type"] == "text" and node["text"] == "**Shopping**\nMilk\n- [x] Eggs"
    board = make_board(client, space)
    answer = client.post(f"/api/boards/{board}/import", content=canvas_file.write(canvas).encode())
    assert answer.status_code == 200, answer.text
    items = client.get(f"/api/boards/{board}").json()["picture"]["items"]
    assert [(one["kind"], one["origin"]["id"], "text" in one) for one in items] == [("notecard", "n1", False)]


def test_boards_for_nexnotes_hide_hidden_frames_as_for_readers(client: TestClient, operator: Account,
                                                               space: int) -> None:
    """V66: the picture of a board over a connection is JSON, and what a hidden frame holds is not in it."""
    from app.routers import v1
    from app.services import picture

    content = {"items": [
        {"id": "frame001", "kind": "frame", "x": 0, "y": 0, "w": 400, "h": 300, "title": "", "color": "#ff8a70",
         "hidden": True, "hiddenBy": operator.id},
        {"id": "secret01", "kind": "note", "x": 100, "y": 100, "w": 100, "h": 100, "color": "pink", "text": "x"},
        {"id": "outside1", "kind": "note", "x": 600, "y": 0, "w": 100, "h": 100, "color": "green", "text": "y"},
    ]}
    board = make_board(client, space, content=content)
    with SessionLocal() as db:
        row = db.get(Account, operator.id)
        assert row is not None
        db.expunge(row)
    row.via_key = True
    client.app.dependency_overrides[v1.connected] = lambda: row
    answer = client.get(f"/api/v1/board-cards/{board}/picture")
    assert answer.status_code == 200 and answer.json()["type"] == "image/svg+xml"
    svg = answer.json()["svg"]
    assert picture.NOTES["green"] in svg and picture.NOTES["pink"] not in svg
    listed = client.get("/api/v1/board-cards").json()["boards"]
    assert [set(one) for one in listed] == [{"id", "title", "space", "updated", "picture", "open"}]
    assert listed[0]["picture"] == f"/api/v1/board-cards/{board}/picture" and listed[0]["open"] == f"/b/{board}"


def test_an_api_token_opens_no_board_cards(client: TestClient, operator: Account, space: int) -> None:
    """Only a connection with ``boards.read`` opens them; an API token of nexcanvas does not."""
    from app.services import apitokens

    with SessionLocal() as db:
        settings_service.save(db, {"api_tokens_allowed": True})
        row = db.get(Account, operator.id)
        assert row is not None
        _token, key = apitokens.make(db, row, "n8n", "read")
    with TestClient(client.app, base_url="http://testserver") as program:
        assert program.get("/api/v1/me", headers={"Authorization": f"Bearer {key}"}).status_code == 200
        refused = program.get("/api/v1/board-cards", headers={"Authorization": f"Bearer {key}"})
    assert refused.status_code == 401
