"""Hardening regressions: accounts and sessions, spaces in the bin, members and invitations."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.models import Account, utcnow
from app.services import settings_service

from .conftest import PASSWORD, join, make_account, new_client, sign_in


def _board(client: TestClient, space: int, title: str = "Plan") -> str:
    made = client.post("/api/boards", json={"space_id": space, "title": title})
    assert made.status_code == 201, made.text
    return str(made.json()["id"])


def test_a8_a_public_page_of_a_space_in_the_bin_is_gone(client: TestClient, operator: Account, space: int) -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"shares_allowed": True})
        db.commit()
    board = _board(client, space)
    token = client.put(f"/api/boards/{board}/share", json={"days": 7}).json()["link"].rsplit("/", 1)[1]
    with new_client() as visitor:
        assert visitor.get(f"/api/public/{token}").status_code == 200
        assert client.delete(f"/api/spaces/{space}").status_code == 204
        assert visitor.get(f"/api/public/{token}").status_code == 404


def test_d9_for_good_takes_the_right_to_manage(client: TestClient, operator: Account, space: int) -> None:
    board = _board(client, space)
    make_account("wim")
    join(client, space, "wim", "write")
    with new_client() as wim:
        sign_in(wim, Account(id=_id("wim"), name="wim"))
        assert wim.delete(f"/api/boards/{board}").status_code == 204, "into the bin, as before"
        assert wim.delete(f"/api/boards/{board}/purge").status_code in (403, 404)
    assert client.delete(f"/api/boards/{board}/purge").status_code == 204


def _id(name: str) -> int:
    with SessionLocal() as db:
        return db.query(Account).filter_by(name=name).one().id


def test_d4_the_operator_sees_and_brings_back_every_space_in_the_bin(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    with new_client(anna) as browser:
        own = browser.post("/api/spaces", json={"name": "Annas"}).json()["id"]
        assert browser.delete(f"/api/spaces/{own}").status_code == 204
    assert [s["id"] for s in client.get("/api/spaces/bin").json()] == [own]
    assert client.post(f"/api/spaces/{own}/restore").status_code == 200


def test_d6_a_blocked_person_is_no_colleague_to_pick(client: TestClient, operator: Account) -> None:
    gone = make_account("gone")
    make_account("mia")
    with SessionLocal() as db:
        db.get(Account, gone.id).blocked_at = utcnow()  # type: ignore[union-attr]
        db.commit()
    with new_client() as mia:
        sign_in(mia, Account(id=_id("mia"), name="mia"))
        # The people of the dialog "Share" (the directory of before went with the teams in 0.12.0).
        listed = mia.get("/api/sharing/people")
        assert listed.status_code == 200 and "mia" not in listed.text
        assert "gone" not in [p["name"] for p in listed.json()["people"]]
    seen = {p["name"]: p for p in client.get("/api/accounts").json()}
    assert seen["gone"]["blocked_at"], "the operator still sees it, marked"


def test_f5_the_operator_blocks_an_account_alone_too(client: TestClient, operator: Account, space: int) -> None:
    rita = make_account("rita")
    assert client.post(f"/api/accounts/{rita.id}/block", json={"current_password": "wrong"}).status_code == 401
    assert client.post(f"/api/accounts/{operator.id}/block", json={"current_password": PASSWORD}).status_code == 409
    assert client.post(f"/api/accounts/{rita.id}/block", json={"current_password": PASSWORD}).status_code == 204
    with new_client() as stranger:
        # The right password hears that the account is blocked.
        refused = stranger.post("/api/auth/login", json={"name": "rita", "password": PASSWORD})
        assert refused.status_code == 403 and refused.json()["detail"]["code"] == "account_blocked"
    assert client.post(f"/api/accounts/{rita.id}/unblock", json={"current_password": PASSWORD}).status_code == 204
    with SessionLocal() as db:
        assert db.get(Account, rita.id).blocked_at is None  # type: ignore[union-attr]


def test_d3_who_is_in_a_space_is_readable_for_its_members(client: TestClient, operator: Account,
                                                           space: int) -> None:
    anna = make_account("anna")
    make_account("ben")
    join(client, space, "anna", "write")
    join(client, space, "ben", "read")
    client.post(f"/api/spaces/{space}/invites", json={"role": "write", "days": 7})
    with new_client(anna) as browser:
        seen = browser.get(f"/api/spaces/{space}/members")
        assert seen.status_code == 200, seen.text
        body = seen.json()
        assert body["role"] == "edit" and body["invites"] == [], "invitations stay with the managers"
        assert "teams" not in body, "no teams since 0.12.0"
        assert body["count"] == 3, "tester, anna and ben"
        listed = {row["id"]: row for row in browser.get("/api/spaces").json()}
        assert listed[space]["people"] == 3
    assert len(client.get(f"/api/spaces/{space}/members").json()["invites"]) == 1
    with new_client(make_account("cleo")) as stranger:
        assert stranger.get(f"/api/spaces/{space}/members").status_code == 404


def test_f2_one_link_per_address_and_invitations_by_name_can_be_withdrawn(client: TestClient, operator: Account,
                                                                          space: int) -> None:
    first = client.post(f"/api/spaces/{space}/invites", json={"role": "write", "days": 7, "email": "a@example.com"})
    second = client.post(f"/api/spaces/{space}/invites", json={"role": "read", "days": 7, "email": "A@example.com"})
    assert first.status_code == second.status_code == 201
    listed = client.get(f"/api/spaces/{space}/members").json()
    assert [i["role"] for i in listed["invites"]] == ["read"], "the second replaced the first"
    with new_client() as visitor:
        assert visitor.get(f"/api/invite/{first.json()['link'].rsplit('/', 1)[1]}").status_code == 404
    make_account("dora")
    # Since 0.11.0 a name shares at once (module teilen); an invitation by name of 0.10.0 still open stays
    # withdrawable.
    with SessionLocal() as db:
        from app.models import Space
        from app.services import notices

        notices.invite(db, db.get(Space, space), db.query(Account).filter_by(name="dora").one(), "edit",
                       db.query(Account).filter_by(name="tester").one())
        db.commit()
    asked = client.get(f"/api/spaces/{space}/members").json()["asked"]
    assert [(a["name"], a["role"]) for a in asked] == [("dora", "edit")]
    assert client.delete(f"/api/spaces/{space}/asked/{asked[0]['id']}").status_code == 204
    assert client.get(f"/api/spaces/{space}/members").json()["asked"] == []
    with new_client(Account(id=_id("dora"), name="dora")) as dora:
        open_ = dora.get("/api/notices")
        assert open_.status_code == 200 and open_.json() == [], "the withdrawn invitation is gone for dora too"

