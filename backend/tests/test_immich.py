"""nexcanvas' side of the shared module immich beyond the contract (``tests/neximmich``): a file taken from Immich goes
the way of an upload onto a board (the board's space, the right to edit there, the limit, place and device out, the
smaller copy of a large photo, the same bytes kept once), the operator's card only from the operator's networks, and a
database of 0.10.0 starts with the right on for every account."""

from __future__ import annotations

import io
import sqlite3
from typing import Any

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from app.config import get_settings
from app.db import SessionLocal
from app.models import Account
from app.services import immich_store, media_store, settings_service
from app.services.konten_store import KontenStore
from app.vendor import neximmich

from . import test_bestand as bestand_tests
from .conftest import join, make_account, new_client
from .test_media import LATITUDE, exif_bytes

#: The database of 0.10.0 started by the running version (``tests/test_bestand.py``).
bestand = bestand_tests.bestand


def _png(width: int, height: int) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (200, 120, 40)).save(out, "PNG")
    return out.getvalue()


def _jpeg_with_place() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (10, 90, 160)).save(out, "JPEG", exif=exif_bytes())
    return out.getvalue()


def _fetched(data: bytes, name: str = "IMG_0001.PNG") -> neximmich.Fetched:
    return neximmich.Fetched(asset="0b7d7c84-4c4e-4f3c-9a0e-8d0f7b1c2a3e", name=name, mime="image/png", size=len(data),
                             kind="image", form="original", file=io.BytesIO(data))


def _board(client: TestClient, space: int) -> str:
    made = client.post("/api/boards", json={"space_id": space, "title": "Mood"})
    assert made.status_code == 201, made.text
    return str(made.json()["id"])


def _take(account: Account, board: str, data: bytes, name: str = "IMG_0001.PNG") -> dict[str, Any]:
    immich_store.configure()
    viewer = immich_store.viewer_of(account)
    with SessionLocal() as db:
        return immich_store.ImmichStore(db).take(viewer, _fetched(data, name), {"board_id": board})


def _refusal(act: Any) -> HTTPException:
    with pytest.raises(HTTPException) as caught:
        act()
    return caught.value


def test_a_photo_lands_in_the_board_s_space_under_its_name_with_a_smaller_copy(client: TestClient, space: int,
                                                                               operator: Account) -> None:
    board = _board(client, space)
    kept = _take(operator, board, _png(2400, 1200))
    assert kept["name"] == "IMG_0001.PNG" and kept["kind"] == "png"
    assert (kept["width"], kept["height"]) == (2400, 1200)
    assert media_store.preview_of(kept["id"]).is_file()
    shown = client.get(f"/api/media/{kept['id']}")
    assert shown.status_code == 200 and shown.content == _png(2400, 1200)
    # The same bytes in the same space are the same file, as for an upload.
    assert _take(operator, board, _png(2400, 1200))["id"] == kept["id"]


def test_place_and_device_go_out_of_a_photo_as_on_upload(client: TestClient, space: int, operator: Account) -> None:
    kept = _take(operator, _board(client, space), _jpeg_with_place(), "IMG_0002.JPG")
    assert "location" in kept["removed"]
    stored = media_store.path_of(kept["id"]).read_bytes()
    assert not any(latitude in stored for latitude in LATITUDE)


def test_who_only_reads_the_space_takes_nothing_onto_its_boards(client: TestClient, space: int) -> None:
    board = _board(client, space)
    reader = make_account("reader")
    join(client, space, "reader", "read")
    outsider = make_account("outsider")
    immich_store.configure()
    with SessionLocal() as db:
        store = immich_store.ImmichStore(db)
        refused = _refusal(lambda: store.admit(immich_store.viewer_of(reader), {"board_id": board}, "a.png", 10))
        assert refused.status_code == 403
        unseen = _refusal(lambda: store.admit(immich_store.viewer_of(outsider), {"board_id": board}, "a.png", 10))
        assert unseen.status_code == 404
        missing = _refusal(lambda: store.admit(immich_store.viewer_of(reader), {}, "a.png", 10))
        assert missing.status_code == 404
    assert _refusal(lambda: _take(reader, board, _png(10, 10))).status_code == 403


def test_larger_than_the_limit_or_empty_is_refused_and_nothing_stays(client: TestClient, space: int,
                                                                     operator: Account) -> None:
    board = _board(client, space)
    with SessionLocal() as db:
        settings_service.save(db, {"upload_max_mb": 1})
        assert media_store.max_bytes(db) == 1024 * 1024
        store = immich_store.ImmichStore(db)
        early = _refusal(lambda: store.admit(immich_store.viewer_of(operator), {"board_id": board}, "a.png",
                                             2 * 1024 * 1024))
    assert early.status_code == 413
    assert _refusal(lambda: _take(operator, board, b"\x00" * (1024 * 1024 + 1))).status_code == 413
    assert _refusal(lambda: _take(operator, board, b"")).status_code == 400
    assert not [path for path in media_store.root().iterdir() if path.name.startswith(".upload-")]


def test_the_operator_s_card_only_from_the_operator_s_networks(client: TestClient, operator: Account,
                                                                monkeypatch: pytest.MonkeyPatch) -> None:
    assert client.get("/api/immich/admin").status_code == 200
    monkeypatch.setattr(get_settings(), "operator_networks", "192.168.0.0/16")
    assert client.get("/api/immich/admin").status_code == 403
    assert client.put("/api/immich/admin", json={"allowed": True}).status_code == 403
    # The own card stays open there.
    assert client.get("/api/immich").status_code == 200


def test_a_new_server_has_immich_off_and_every_account_the_right(client: TestClient, operator: Account) -> None:
    assert client.get("/api/immich/admin").json()["allowed"] is False
    member = make_account("member")
    with SessionLocal() as db:
        store = KontenStore(db)
        assert "immich" in store.get_account(member.id).rights
        store.set_right(member.id, "immich", False)
        db.commit()
        assert "immich" not in KontenStore(db).get_account(member.id).rights
    with new_client(member) as browser:
        assert browser.get("/api/immich").json()["reason"] in ("server", "account")


def test_a_database_of_0_10_0_starts_with_the_right_on_for_every_account(bestand: Any) -> None:
    connection = sqlite3.connect(str(get_settings().database_path))
    try:
        rights = [row[0] for row in connection.execute("SELECT immich_allowed FROM accounts")]
        links = connection.execute("SELECT count(*) FROM immich_links").fetchone()[0]
    finally:
        connection.close()
    assert rights and all(value == 1 for value in rights)
    assert links == 0
