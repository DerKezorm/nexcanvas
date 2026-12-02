"""The colour of a person follows the account, not its username (module pass, plan "nexcanvas auf die Module").

0.10.0 made the colour of a letter and of a pointer on a board from the username. Since the account module, a username
can change; ``color_key`` carries the first username the account ever had, so every colour stays what it was. A
deleted account (30 days to bring it back) is no member anybody sees.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.models import Account

from .conftest import PASSWORD, join, make_account, new_client


def _members(client: TestClient, space: int) -> list[dict]:
    """The members of a space as the overview lists them (``GET /api/spaces``)."""
    return next(row for row in client.get("/api/spaces").json() if row["id"] == space)["members"]


def _rename(client: TestClient, account_id: int, name: str) -> None:
    answer = client.put(f"/api/accounts/{account_id}/name", json={"name": name, "current_password": PASSWORD})
    assert answer.status_code == 200, answer.text


def test_the_colour_key_stays_the_first_username_through_every_new_one(client: TestClient, operator: Account,
                                                                         space: int) -> None:
    kim_id = make_account("kim").id
    join(client, space, "kim", "write")
    assert next(m for m in _members(client, space) if m["id"] == kim_id)["color_key"] == "kim"
    _rename(client, kim_id, "kimberly")
    _rename(client, kim_id, "kiki")
    member = next(m for m in _members(client, space) if m["id"] == kim_id)
    assert (member["name"], member["color_key"]) == ("kiki", "kim")
    with new_client() as kim:
        signed = kim.post("/api/auth/login", json={"name": "kiki", "password": PASSWORD})
        assert signed.status_code == 200, signed.text
        me = kim.get("/api/auth/me").json()
        assert (me["name"], me["color_key"]) == ("kiki", "kim")


def test_an_account_never_renamed_keeps_its_username_as_colour_key(client: TestClient, operator: Account) -> None:
    me = client.get("/api/auth/me").json()
    assert me["color_key"] == me["name"] == "tester"


def test_a_deleted_account_is_no_member_and_no_colleague_while_it_may_come_back(client: TestClient,
                                                                                 operator: Account, space: int) -> None:
    lou_id = make_account("lou").id
    join(client, space, "lou", "read")
    assert client.request("DELETE", f"/api/accounts/{lou_id}", json={"current_password": PASSWORD}).status_code == 204
    # No colleague to pick in the dialog "Share" either (the directory of before went with the teams in 0.12.0).
    assert lou_id not in [p["id"] for p in client.get("/api/sharing/people").json()["people"]]
    assert lou_id not in [m["id"] for m in _members(client, space)]
    assert "lou" not in [m["name"] for m in client.get(f"/api/spaces/{space}/members").json()["members"]]
    # Brought back, it is there again with its right.
    assert client.post(f"/api/accounts/{lou_id}/restore", json={"current_password": PASSWORD}).status_code == 200
    member = next(m for m in _members(client, space) if m["id"] == lou_id)
    assert member["role"] == "read"
