"""Sharing a space through the shared module teilen (since 0.11.0), beyond its contract (``tests/nexteilen``): the
right ``write`` of before becomes ``edit`` without losing a row, sharing is direct with a notice and "Leave" under
"New", the operator shares a space nobody has in the dialog and resets the rights of a space of others in its own
small dialog (everybody is told, as in nexlore), and whoever loses the space loses its open boards at once. Teams are
gone since 0.12.0: their rights moved to people (``test_bestand_teams.py``), and "Has access" lists everybody.
"""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import SessionLocal, engine, rename_rights
from app.models import Account, Membership, SpaceNotice
from app.services import backups
from app.vendor.nexpost import testing as post_testing

from .conftest import join, make_account, new_client
from .test_live import Browser, cookie_of, make_board, stored_updates


def _sharing(browser: TestClient, space: int) -> Any:
    return browser.get(f"/api/sharing/space/{space}")


def _people(answer: Any) -> dict[str, str]:
    return {row["person"]["name"]: row["level"] for row in answer.json()["people"]}


# --- The rights of before -----------------------------------------------------------------------------------------


def _write_as_0_10(space: int, account_id: int) -> None:
    """Rows as nexcanvas 0.10.0 wrote them: ``write`` in every place a right of a space is kept (the teams' rights of
    0.10.0 are turned as well, ``test_bestand.py``; the tables of teams exist only in a database of before)."""
    with engine.begin() as connection:
        connection.execute(text("UPDATE memberships SET role = 'write' WHERE space_id = :s AND account_id = :a"),
                           {"s": space, "a": account_id})
        connection.execute(text(
            "INSERT INTO invites (token_hash, space_id, space_role, email, display_name, mailed, created_at, "
            "expires_at) VALUES ('h0', :s, 'write', '', '', 0, '2026-11-01 00:00:00', '2099-01-01 00:00:00')"),
            {"s": space})
        connection.execute(text(
            "INSERT INTO space_notices (account_id, space_id, space_name, kind, role, actor, subject, created_at) "
            "VALUES (:a, :s, 'Home', 'invite', 'write', 'tester', '', '2026-11-01 00:00:00')"),
            {"s": space, "a": account_id})


def test_the_right_write_of_before_becomes_edit_everywhere_once(client: TestClient, operator: Account,
                                                                space: int, monkeypatch: pytest.MonkeyPatch) -> None:
    anna = make_account("anna")
    join(client, space, "anna", "edit")
    _write_as_0_10(space, anna.id)
    made: list[str] = []
    monkeypatch.setattr(backups, "create", lambda **kwargs: made.append(kwargs["note"]))
    monkeypatch.setattr(backups, "made_before_update", False)
    # Three rows of 0.10.0: a backup first (the way back to 0.10.0), then every row by the new name.
    assert rename_rights(engine, backup=True) == 3
    assert made == ["before renaming the right write to edit"]
    with SessionLocal() as db:
        assert db.get(Membership, (space, anna.id)).role == "edit"
        assert {row.role for row in db.query(SpaceNotice).all()} == {"edit"}
        assert db.execute(text("SELECT space_role FROM invites")).scalar() == "edit"
    # A second start finds nothing and makes no backup.
    assert rename_rights(engine, backup=True) == 0
    assert made == ["before renaming the right write to edit"]
    # Nothing was lost: anna edits as before.
    with new_client(anna) as browser:
        assert browser.get("/api/spaces").json()[0]["role"] == "edit"


def test_a_backup_made_at_this_start_already_is_enough(client: TestClient, operator: Account, space: int,
                                                       monkeypatch: pytest.MonkeyPatch) -> None:
    anna = make_account("anna")
    join(client, space, "anna", "read")
    _write_as_0_10(space, anna.id)
    made: list[str] = []
    monkeypatch.setattr(backups, "create", lambda **kwargs: made.append(kwargs["note"]))
    monkeypatch.setattr(backups, "made_before_update", True)
    assert rename_rights(engine, backup=True) == 3
    assert made == []


def test_rows_of_before_still_count_where_they_arrive_unturned(client: TestClient, operator: Account,
                                                               space: int) -> None:
    """A row that slips past the start (a backup put back by hand) is read as ``edit``, never as no right."""
    anna = make_account("anna")
    join(client, space, "anna", "read")
    _write_as_0_10(space, anna.id)
    # Not as a context manager: that would start the app again, and the start turns the rows.
    browser = new_client(anna)
    try:
        assert browser.get("/api/spaces").json()[0]["role"] == "edit"
        board = make_board(client, space)
        assert browser.patch(f"/api/boards/{board}", json={"title": "Mine"}).status_code == 200
    finally:
        browser.close()
    assert _people(_sharing(client, space))["anna"] == "edit"
    with SessionLocal() as db:
        assert db.get(Membership, (space, anna.id)).role == "write", "the row stayed as it was"


def test_a_program_of_before_reads_write_and_the_new_level_beside_it(client: TestClient, operator: Account,
                                                                    space: int) -> None:
    anna = make_account("anna")
    join(client, space, "anna", "edit")
    assert client.put("/api/settings", json={"api_tokens_allowed": True}).status_code == 200
    with new_client(anna) as browser:
        made = browser.post("/api/api-tokens", json={"name": "nexdeck"})
        assert made.status_code == 201, made.text
        key = made.json()["secret"]
    with TestClient(client.app, base_url="http://testserver") as program:
        listed = program.get("/api/v1/spaces", headers={"Authorization": f"Bearer {key}"})
        assert listed.status_code == 200, listed.text
        assert [(row["role"], row["level"]) for row in listed.json()] == [("write", "edit")]


# --- Sharing is direct ----------------------------------------------------------------------------------------------


def test_sharing_by_name_is_direct_with_a_notice_and_leave_under_new(client: TestClient, operator: Account,
                                                                    space: int) -> None:
    anna = make_account("anna")
    with post_testing.catch_mail():
        answer = client.put(f"/api/spaces/{space}/members/anna", json={"role": "write"})
    # No invitation to accept any more (202 until 0.10.0): anna has the space at once, with the right by its new name.
    assert answer.status_code == 200 and answer.json() == {"name": "anna", "role": "edit"}
    with new_client(anna) as browser:
        assert [row["id"] for row in browser.get("/api/spaces").json()] == [space]
        notices = browser.get("/api/notices").json()
        assert [(row["kind"], row["space"], row["role"]) for row in notices] == [("shared", "Home", "edit")]
        left = browser.post(f"/api/notices/{notices[0]['id']}/leave")
        assert left.status_code == 200 and left.json() == {"space": "Home"}
        assert browser.get("/api/spaces").json() == []
        assert browser.get("/api/notices").json() == []


def test_a_share_taken_back_takes_its_unseen_notice_along(client: TestClient, operator: Account, space: int) -> None:
    anna = make_account("anna")
    assert client.put(f"/api/sharing/space/{space}/people/{anna.id}", json={"level": "read"}).status_code == 200
    assert client.delete(f"/api/sharing/space/{space}/people/{anna.id}").status_code == 200
    with new_client(anna) as browser:
        assert browser.get("/api/notices").json() == []


def test_the_mail_goes_once_with_a_mail_server_and_the_public_address(client: TestClient, operator: Account,
                                                                      space: int) -> None:
    from app.services import settings_service

    anna = make_account("anna")
    with SessionLocal() as db:
        db.get(Account, anna.id).email = "anna@example.com"
        db.commit()
        settings_service.save(db, {"smtp_host": "smtp.example.com", "smtp_from": "canvas@example.com",
                                   "public_url": "https://canvas.example.com"})
    with post_testing.catch_mail() as caught:
        assert client.put(f"/api/sharing/space/{space}/people/{anna.id}", json={"level": "read"}).status_code == 200
        assert client.put(f"/api/sharing/space/{space}/people/{anna.id}", json={"level": "edit"}).status_code == 200
    assert [mail.to for mail in caught.letters] == ["anna@example.com"]
    assert "https://canvas.example.com/?space=" in caught.letters[0].text


# --- Who manages and leaves ---------------------------------------------------------------------------------------


def test_everybody_with_access_stands_in_has_access(client: TestClient, operator: Account, space: int) -> None:
    """No teams since 0.12.0: whoever has the space has a share of its own and stands in "Has access"."""
    anna, ben = make_account("anna"), make_account("ben")
    assert client.put(f"/api/sharing/space/{space}/people/{anna.id}", json={"level": "read"}).status_code == 200
    assert client.put(f"/api/sharing/space/{space}/people/{ben.id}", json={"level": "manage"}).status_code == 200
    assert _people(_sharing(client, space)) == {"tester": "manage", "anna": "read", "ben": "manage"}
    with new_client(anna) as browser:
        # Who only reads does not see who else is in it (T4).
        assert _sharing(browser, space).status_code == 403
    listed = {row["id"]: row for row in client.get("/api/spaces").json()}
    assert listed[space]["people"] == 3 and listed[space]["own_role"] == "manage"


def test_alone_one_leaves_and_the_space_is_the_operators(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    with new_client(anna) as browser:
        other = browser.post("/api/spaces", json={"name": "Corner"}).json()["id"]
        assert _sharing(browser, other).json()["me"]["may_leave"] is True
        assert browser.delete(f"/api/sharing/space/{other}/people/{anna.id}").status_code == 204
        assert browser.get("/api/spaces").json() == []
    assert other in [row["id"] for row in client.get("/api/spaces").json()]


# --- The operator -----------------------------------------------------------------------------------------------------


def test_the_operator_resets_rights_in_a_space_of_others_in_its_own_dialog(client: TestClient,
                                                                        operator: Account) -> None:
    """As in nexlore: a space the operator only manages through its powers is not shared with it, the module's dialog
    does not know it there (404 as for any stranger). It changes the rights over the routes by name, and every member
    and the person concerned are told under "New"."""
    anna, ben = make_account("anna"), make_account("ben")
    with new_client(anna) as browser:
        other = browser.post("/api/spaces", json={"name": "Attic"}).json()["id"]
    listed = {row["id"]: row for row in client.get("/api/spaces").json()}
    assert (listed[other]["role"], listed[other]["own_role"]) == ("manage", None)
    assert _sharing(client, other).status_code == 404
    assert client.put(f"/api/sharing/space/{other}/people/{ben.id}", json={"level": "read"}).status_code == 404
    seen = client.get(f"/api/spaces/{other}/members").json()
    assert seen["beyond"] is True and [row["name"] for row in seen["members"]] == ["anna"]
    added = client.put(f"/api/spaces/{other}/members/ben", json={"role": "read"})
    assert added.status_code == 200 and added.json() == {"name": "ben", "role": "read"}
    with SessionLocal() as db:
        told = {(row.account_id, row.kind) for row in db.query(SpaceNotice).filter_by(space_id=other).all()}
    assert told == {(anna.id, "operator_added"), (ben.id, "operator_added")}
    # It cannot take the last manager out while others are in it, nor give itself a right.
    kept = client.delete(f"/api/spaces/{other}/members/anna")
    assert kept.status_code == 409 and kept.json()["detail"]["code"] == "last_manager"
    assert client.put(f"/api/spaces/{other}/members/tester", json={"role": "read"}).status_code == 403
    assert client.delete(f"/api/spaces/{other}/members/ben").status_code == 204
    with SessionLocal() as db:
        assert db.get(Membership, (other, operator.id)) is None
        assert db.get(Membership, (other, ben.id)) is None
        kinds = sorted(row.kind for row in db.query(SpaceNotice).filter_by(space_id=other, account_id=ben.id))
    assert kinds == ["operator_added", "operator_removed"]
    # The others in the space see the operator in nothing: not in "Has access".
    with new_client(anna) as browser:
        assert "tester" not in _people(_sharing(browser, other))


def test_the_operators_own_space_keeps_it_in_as_manager_when_shared(client: TestClient, operator: Account,
                                                                   space: int) -> None:
    anna = make_account("anna")
    with SessionLocal() as db:
        db.query(Membership).filter_by(space_id=space).delete()
        db.commit()
    listed = {row["id"]: row for row in client.get("/api/spaces").json()}
    assert listed[space]["own_role"] == "manage", "a space nobody has is the operator's: the dialog is its own"
    seen = _sharing(client, space)
    assert seen.status_code == 200 and _people(seen) == {"tester": "manage"}
    shared = client.put(f"/api/sharing/space/{space}/people/{anna.id}", json={"level": "edit"})
    assert shared.status_code == 200 and _people(shared) == {"tester": "manage", "anna": "edit"}
    with SessionLocal() as db:
        kinds = [row.kind for row in db.query(SpaceNotice).filter_by(space_id=space).all()]
    assert kinds == ["shared"]


# --- Open boards ------------------------------------------------------------------------------------------------------


def test_taking_the_share_back_in_the_dialog_ends_the_open_board_at_once(client: TestClient, operator: Account,
                                                                        space: int) -> None:
    board_id = make_board(client, space)
    anna = make_account("anna")
    assert client.put(f"/api/sharing/space/{space}/people/{anna.id}", json={"level": "edit"}).status_code == 200
    with client.websocket_connect(f"/api/boards/{board_id}/live", headers={"cookie": cookie_of(anna)}) as two:
        browser = Browser(two)
        browser.sync()
        # No waiting for the timed check (5 s): the commit of the module's route nudges every open connection.
        assert client.delete(f"/api/sharing/space/{space}/people/{anna.id}").status_code == 200
        browser.change("after", {"kind": "note", "x": 0, "y": 0, "w": 1, "h": 1, "color": "gray", "text": "late"})
        with pytest.raises(Exception):  # noqa: B017
            two.receive_bytes()
    assert stored_updates(board_id) == 0
