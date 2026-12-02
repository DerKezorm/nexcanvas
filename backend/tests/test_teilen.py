"""Sharing a space through the shared module teilen (0.11.0), beyond its contract (``tests/nexteilen``): the right
``write`` of before becomes ``edit`` without losing a row, teams keep their rights and count as before, the operator
and managers through a team open the dialog without standing in its list, the operator acting in other people's
spaces is told to everybody, sharing is direct with a notice and "Leave" under "New", and whoever loses the space
loses its open boards at once.
"""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import SessionLocal, engine, rename_rights
from app.models import Account, Membership, SpaceNotice, TeamGrant
from app.services import backups
from app.vendor.nexpost import testing as post_testing

from .conftest import join, make_account, new_client
from .test_live import Browser, cookie_of, make_board, stored_updates


def _team(client: TestClient, members: list[int], name: str = "Design") -> dict[str, Any]:
    made = client.post("/api/teams", json={"name": name, "members": members})
    assert made.status_code in (200, 201), made.text
    return made.json()


def _sharing(browser: TestClient, space: int) -> Any:
    return browser.get(f"/api/sharing/space/{space}")


def _people(answer: Any) -> dict[str, str]:
    return {row["person"]["name"]: row["level"] for row in answer.json()["people"]}


# --- The rights of before -----------------------------------------------------------------------------------------


def _write_as_0_10(space: int, account_id: int, team_id: int | None) -> None:
    """Rows as nexcanvas 0.10.0 wrote them: ``write`` in every place a right of a space is kept."""
    with engine.begin() as connection:
        connection.execute(text("UPDATE memberships SET role = 'write' WHERE space_id = :s AND account_id = :a"),
                           {"s": space, "a": account_id})
        if team_id is not None:
            connection.execute(text("UPDATE team_grants SET role = 'write' WHERE space_id = :s AND team_id = :t"),
                               {"s": space, "t": team_id})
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
    anna, ben = make_account("anna"), make_account("ben")
    join(client, space, "anna", "edit")
    team = _team(client, [ben.id])
    assert client.put(f"/api/spaces/{space}/teams/{team['id']}", json={"role": "edit"}).status_code == 200
    _write_as_0_10(space, anna.id, team["id"])
    made: list[str] = []
    monkeypatch.setattr(backups, "create", lambda **kwargs: made.append(kwargs["note"]))
    monkeypatch.setattr(backups, "made_before_update", False)
    # Four rows of 0.10.0: a backup first (the way back to 0.10.0), then every row by the new name.
    assert rename_rights(engine, backup=True) == 4
    assert made == ["before renaming the right write to edit"]
    with SessionLocal() as db:
        assert db.get(Membership, (space, anna.id)).role == "edit"
        assert db.get(TeamGrant, (space, team["id"])).role == "edit"
        assert {row.role for row in db.query(SpaceNotice).all()} == {"edit"}
        assert db.execute(text("SELECT space_role FROM invites")).scalar() == "edit"
    # A second start finds nothing and makes no backup.
    assert rename_rights(engine, backup=True) == 0
    assert made == ["before renaming the right write to edit"]
    # Nothing was lost: anna edits as before, ben through his team, and the team's right is listed.
    with new_client(anna) as browser:
        assert browser.get("/api/spaces").json()[0]["role"] == "edit"
    with new_client(ben) as browser:
        assert browser.get("/api/spaces").json()[0]["role"] == "edit"
    assert [grant["role"] for grant in client.get("/api/spaces").json()[0]["teams"]] == ["edit"]


def test_a_backup_made_at_this_start_already_is_enough(client: TestClient, operator: Account, space: int,
                                                       monkeypatch: pytest.MonkeyPatch) -> None:
    anna = make_account("anna")
    join(client, space, "anna", "read")
    _write_as_0_10(space, anna.id, None)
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
    _write_as_0_10(space, anna.id, None)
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


# --- Teams ------------------------------------------------------------------------------------------------------------


def test_teams_keep_their_rights_beside_the_people_of_the_dialog(client: TestClient, operator: Account,
                                                                space: int) -> None:
    anna, ben = make_account("anna"), make_account("ben")
    team = _team(client, [ben.id])
    client.put(f"/api/spaces/{space}/teams/{team['id']}", json={"role": "edit"})
    assert client.put(f"/api/sharing/space/{space}/people/{anna.id}", json={"level": "read"}).status_code == 200
    seen = _sharing(client, space)
    # The dialog lists people with a right of their own; ben is in through his team, which keeps its right.
    assert _people(seen) == {"tester": "manage", "anna": "read"}
    with new_client(ben) as browser:
        assert browser.get("/api/spaces").json()[0]["role"] == "edit"
        # Who only edits through a team does not see who else is in it (T4); the module knows no share of his.
        assert _sharing(browser, space).status_code == 404


def test_a_manager_through_a_team_shares_without_standing_in_the_list(client: TestClient, operator: Account,
                                                                     space: int) -> None:
    anna, ben = make_account("anna"), make_account("ben")
    team = _team(client, [anna.id])
    client.put(f"/api/spaces/{space}/teams/{team['id']}", json={"role": "manage"})
    with new_client(anna) as browser:
        seen = _sharing(browser, space)
        assert seen.status_code == 200, seen.text
        assert seen.json()["me"]["level"] == "manage" and "anna" not in _people(seen)
        shared = browser.put(f"/api/sharing/space/{space}/people/{ben.id}", json={"level": "edit"})
        assert shared.status_code == 200 and _people(shared) == {"tester": "manage", "ben": "edit"}
        # The last person who manages of its own stays, as for anybody else.
        kept = browser.delete(f"/api/sharing/space/{space}/people/{operator.id}")
        assert kept.status_code == 409 and kept.json()["detail"]["code"] == "share_last_manager"
    with new_client(ben) as browser:
        assert browser.get("/api/spaces").json()[0]["role"] == "edit"


def test_the_only_person_stays_while_a_team_that_only_edits_is_in_it(client: TestClient, operator: Account) -> None:
    anna, ben = make_account("anna"), make_account("ben")
    team = _team(client, [anna.id, ben.id])
    with new_client(anna) as browser:
        other = browser.post("/api/spaces", json={"name": "Workshop"}).json()["id"]
        browser.put(f"/api/spaces/{other}/teams/{team['id']}", json={"role": "edit"})
        left = browser.delete(f"/api/sharing/space/{other}/people/{anna.id}")
        assert left.status_code == 409 and left.json()["detail"]["code"] == "share_last_manager"
        lowered = client.put(f"/api/sharing/space/{other}/people/{anna.id}", json={"level": "edit"})
        assert lowered.status_code == 409 and lowered.json()["detail"]["code"] == "share_last_manager"
        # Once the team manages, anna may go: the space stays the team's.
        browser.put(f"/api/spaces/{other}/teams/{team['id']}", json={"role": "manage"})
        assert browser.delete(f"/api/sharing/space/{other}/people/{anna.id}").status_code == 204
        assert browser.get("/api/spaces").json()[0]["role"] == "manage"


def test_alone_without_a_team_one_leaves_and_the_space_is_the_operators(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    with new_client(anna) as browser:
        other = browser.post("/api/spaces", json={"name": "Corner"}).json()["id"]
        assert _sharing(browser, other).json()["me"]["may_leave"] is True
        assert browser.delete(f"/api/sharing/space/{other}/people/{anna.id}").status_code == 204
        assert browser.get("/api/spaces").json() == []
    assert other in [row["id"] for row in client.get("/api/spaces").json()]


# --- The operator -----------------------------------------------------------------------------------------------------


def test_the_operator_shares_a_space_of_others_and_everybody_is_told(client: TestClient, operator: Account) -> None:
    anna, ben = make_account("anna"), make_account("ben")
    with new_client(anna) as browser:
        other = browser.post("/api/spaces", json={"name": "Attic"}).json()["id"]
    seen = _sharing(client, other)
    assert seen.status_code == 200 and seen.json()["me"]["operator"] is True
    # The operator manages every space in the interface, but has no share of its own here: not in the list.
    assert _people(seen) == {"anna": "manage"} and seen.json()["me"]["may_leave"] is True
    shared = client.put(f"/api/sharing/space/{other}/people/{ben.id}", json={"level": "read"})
    assert shared.status_code == 200 and _people(shared) == {"anna": "manage", "ben": "read"}
    with SessionLocal() as db:
        told = {(row.account_id, row.kind) for row in db.query(SpaceNotice).filter_by(space_id=other).all()}
    assert told == {(anna.id, "operator_added"), (ben.id, "operator_added")}
    # It cannot take the last manager out while others are in it, nor give itself a right.
    kept = client.delete(f"/api/sharing/space/{other}/people/{anna.id}")
    assert kept.status_code == 409 and kept.json()["detail"]["code"] == "share_last_manager"
    assert client.put(f"/api/sharing/space/{other}/people/{operator.id}", json={"level": "read"}).status_code == 422
    with SessionLocal() as db:
        assert db.get(Membership, (other, operator.id)) is None


def test_the_operators_own_space_keeps_it_in_as_manager_when_shared(client: TestClient, operator: Account,
                                                                   space: int) -> None:
    anna = make_account("anna")
    with SessionLocal() as db:
        db.query(Membership).filter_by(space_id=space).delete()
        db.commit()
    seen = _sharing(client, space)
    assert seen.status_code == 200 and _people(seen) == {}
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
