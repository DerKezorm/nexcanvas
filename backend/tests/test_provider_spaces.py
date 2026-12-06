"""The space of a sign-in provider: people who come through it have a right there at once (``services/provider_spaces``)."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db import SessionLocal
from app.models import EDIT, MANAGE, OPERATOR, READ, Account, Membership, OidcLink, ProviderSpace, Space
from app.services.oidc_store import SqlStore

from . import oidc_helpers
from .conftest import PASSWORD, make_account, sign_in
from .oidc_helpers import FakeProvider, configure, fresh_browser, link, sign_in_via_oidc

provider = oidc_helpers.provider


def _right(space_id: int, name: str) -> str | None:
    with SessionLocal() as db:
        return db.scalar(select(Membership.role).join(Account, Account.id == Membership.account_id)
                         .where(Membership.space_id == space_id, Account.name == name))


def _choose(client: TestClient, entry: dict, space_id: int | None, role: str = EDIT) -> int:
    body = {"space_id": space_id, "role": role}
    return client.put(f"/api/oidc/admin/providers/{entry['id']}/space", json=body).status_code


def _come(fake: FakeProvider, name: str) -> TestClient:
    browser = fresh_browser()
    sign_in_via_oidc(browser, fake, sub=name, preferred_username=name)
    assert browser.get("/api/auth/me").json()["name"] == name
    return browser


def test_whoever_comes_through_the_provider_has_the_space_at_once(client: TestClient, space: int,
                                                                  provider: FakeProvider) -> None:
    entry = configure(client, provider)
    before = _come(provider, "anna")
    assert before.get("/api/spaces").json() == []
    assert _choose(client, entry, space) == 204
    assert _right(space, "anna") == EDIT, "who came before is let in when the space is chosen"
    dora = _come(provider, "dora")
    assert [(entry["id"], entry["role"]) for entry in dora.get("/api/spaces").json()] == [(space, EDIT)]


def test_an_account_that_links_itself_gets_the_space_too(client: TestClient, space: int,
                                                        provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space, READ) == 204
    member = fresh_browser()
    sign_in(member, make_account("ben"))
    assert _right(space, "ben") is None
    link(member, provider, PASSWORD, sub="ben")
    assert _right(space, "ben") == READ


def test_who_was_taken_out_stays_out_and_a_higher_right_stays(client: TestClient, space: int,
                                                             provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space) == 204
    _come(provider, "dora")
    assert client.delete(f"/api/spaces/{space}/members/dora").status_code == 204
    _come(provider, "dora")
    assert _right(space, "dora") is None
    assert _choose(client, entry, space, READ) == 204, "chosen again"
    assert _choose(client, entry, space) == 204
    assert _right(space, "dora") is None
    _come(provider, "anna")
    assert client.put(f"/api/spaces/{space}/members/anna", json={"role": MANAGE}).status_code == 200
    assert _choose(client, entry, space, READ) == 204
    assert _right(space, "anna") == MANAGE


def test_another_provider_and_no_provider_at_all_bring_nobody_in(client: TestClient, space: int,
                                                                provider: FakeProvider) -> None:
    entry = configure(client, provider)
    second = provider.network.add(FakeProvider("https://second.example.com"))  # type: ignore[attr-defined]
    oidc_helpers.add_provider(client, second, slug="second", label="Second", auto_create=True)
    make_account("ben")
    assert _choose(client, entry, space) == 204
    sign_in_via_oidc(fresh_browser(), second, slug="second", sub="eva", preferred_username="eva")
    assert _right(space, "eva") is None and _right(space, "ben") is None


def test_none_again_stops_it_and_takes_nothing_away(client: TestClient, space: int, provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space) == 204
    _come(provider, "dora")
    assert _choose(client, entry, None) == 204
    _come(provider, "eva")
    assert _right(space, "dora") == EDIT and _right(space, "eva") is None


def test_who_links_anew_after_being_taken_out_stays_out(client: TestClient, space: int,
                                                        provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space) == 204
    member = fresh_browser()
    sign_in(member, make_account("ben"))
    link(member, provider, PASSWORD, sub="ben")
    assert client.delete(f"/api/spaces/{space}/members/ben").status_code == 204
    with SessionLocal() as db:
        db.execute(delete(OidcLink))
        db.commit()
    link(member, provider, PASSWORD, sub="ben")
    assert _right(space, "ben") is None


def test_a_higher_right_reaches_who_is_still_in(client: TestClient, space: int, provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space, READ) == 204
    _come(provider, "dora")
    assert _choose(client, entry, space, EDIT) == 204
    assert _right(space, "dora") == EDIT


def test_people_of_another_issuer_are_not_let_into_the_space(client: TestClient, space: int,
                                                            provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space) == 204
    _come(provider, "dora")
    with SessionLocal() as db:
        SqlStore(db).drop_links(entry["id"])
        db.commit()
        assert db.scalar(select(ProviderSpace)) is None
    assert _right(space, "dora") == EDIT


def test_a_space_in_the_trash_shows_nothing_and_one_gone_for_good_takes_the_choice_along(
    client: TestClient, space: int, provider: FakeProvider
) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space) == 204
    assert client.delete(f"/api/spaces/{space}").status_code == 204
    dora = _come(provider, "dora")
    assert dora.get("/api/spaces").json() == []
    assert _right(space, "dora") == EDIT, "for when it comes back"
    assert client.get("/api/oidc/admin/spaces").json()["providers"][0]["space_id"] is None
    with SessionLocal() as db:
        db.execute(delete(Space).where(Space.id == space))
        db.commit()
        # SQLite gives the number of a row that is gone to the next one: it must not inherit the choice.
        assert db.scalar(select(ProviderSpace)) is None


def test_removing_the_provider_takes_the_choice_along(client: TestClient, space: int, provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert _choose(client, entry, space) == 204
    assert client.delete(f"/api/oidc/admin/providers/{entry['id']}").status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(ProviderSpace)) is None


def test_the_operator_stays_in_a_space_nobody_had(client: TestClient, operator: Account, provider: FakeProvider) -> None:
    entry = configure(client, provider)
    with SessionLocal() as db:
        row = Space(name="Studio")
        db.add(row)
        db.commit()
        space_id = row.id
    _come(provider, "dora")
    assert _choose(client, entry, space_id) == 204
    assert _right(space_id, "dora") == EDIT and _right(space_id, operator.name) == MANAGE


def test_only_a_space_of_the_operators_own_and_never_the_right_to_manage(client: TestClient, space: int,
                                                                        provider: FakeProvider) -> None:
    entry = configure(client, provider)
    member = fresh_browser()
    sign_in(member, make_account("ben"))
    others = member.post("/api/spaces", json={"name": "Ben's"}).json()["id"]
    assert [entry["id"] for entry in client.get("/api/oidc/admin/spaces").json()["spaces"]] == [space]
    assert _choose(client, entry, others) == 404
    assert _choose(client, entry, 4711) == 404
    assert _choose(client, entry, space, MANAGE) == 422
    assert _choose(client, {"id": 4711}, space) == 404
    with SessionLocal() as db:
        assert db.scalar(select(ProviderSpace)) is None


def test_only_the_operator_sees_and_chooses(client: TestClient, space: int, provider: FakeProvider) -> None:
    entry = configure(client, provider)
    member = fresh_browser()
    sign_in(member, make_account("ben"))
    assert member.get("/api/oidc/admin/spaces").status_code == 403
    assert _choose(member, entry, space) == 403
    with SessionLocal() as db:
        assert db.scalar(select(Account).where(Account.name == "ben")).role != OPERATOR
        assert db.scalar(select(ProviderSpace)) is None


def test_what_is_set_is_shown(client: TestClient, space: int, provider: FakeProvider) -> None:
    entry = configure(client, provider)
    assert client.get("/api/oidc/admin/spaces").json() == {
        "providers": [{"id": entry["id"], "label": "Test SSO", "space_id": None, "role": EDIT}],
        "spaces": [{"id": space, "name": "Home"}],
    }
    assert _choose(client, entry, space, READ) == 204
    assert client.get("/api/oidc/admin/spaces").json()["providers"] == [
        {"id": entry["id"], "label": "Test SSO", "space_id": space, "role": READ}
    ]
