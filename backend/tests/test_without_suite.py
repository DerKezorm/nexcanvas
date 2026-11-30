"""The coupling to the directory service (nexsuite) is gone (module pass, plan "nexcanvas auf die Module").

nexsuite was given up and never published; its routes under ``/api/suite`` are gone, nothing reads what a coupling
left in the database (settings ``suite_*``, ``accounts.suite_person``, ``spaces.external_id``, an entry with
``managed = "nexsuite"``), and the data stays where it is. A start with such a database runs, and everything that a
coupling kept shut is open as for any installation.
"""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import SessionLocal, engine
from app.main import app
from app.models import Account, OidcProvider, Space
from app.security import brake

from .conftest import PASSWORD, TAB, make_account

SUITE_ROUTES = (
    ("GET", "/api/suite"),
    ("POST", "/api/suite/start"),
    ("GET", "/api/suite/proposal"),
    ("PUT", "/api/suite/choices"),
    ("POST", "/api/suite/finish"),
    ("POST", "/api/suite/abort"),
    ("POST", "/api/suite/sync"),
    ("POST", "/api/suite/disconnect"),
    ("POST", "/api/suite/emergency"),
    ("POST", "/api/suite/event"),
)


def _left_by_a_coupling() -> None:
    """What a coupled installation of 0.10.0 left: the settings, the marks at accounts and spaces, the coupled entry."""
    with engine.begin() as connection:
        for key, value in (("suite_state", '"connected"'), ("suite_url", '"https://suite.example.com"'),
                           ("suite_mail", "true"), ("suite_emergency_account", "1")):
            connection.execute(text("INSERT INTO settings (key, value) VALUES (:k, :v)"), {"k": key, "v": value})
    with SessionLocal() as db:
        for row in db.query(Account).all():
            row.suite_person = f"person-{row.id}"
        db.add(Space(name="Aus nexsuite", external_id="suite-space-1"))
        db.add(OidcProvider(slug="nexsuite", label="nexsuite", issuer="https://suite.example.com", client_id="nc",
                            managed="nexsuite", enabled=True))
        db.commit()


def test_the_routes_of_the_coupling_are_gone(client: TestClient, operator: Account) -> None:
    _left_by_a_coupling()
    for method, path in SUITE_ROUTES:
        answer = client.request(method, path, json={})
        assert answer.status_code == 404, (method, path, answer.status_code)
    assert "suite" not in client.get("/api/auth/methods").json()
    assert not [key for key in client.get("/api/auth/me").json() if key.startswith("suite")]


def test_a_start_with_what_a_coupling_left_runs_and_nothing_stays_shut(client: TestClient, operator: Account) -> None:
    _left_by_a_coupling()
    anna = make_account("anna")
    # A new start of the app over this database (the lifespan: tables, columns, migrations).
    with TestClient(app, base_url="http://testserver", headers=TAB) as fresh:
        brake.forget()
        signed = fresh.post("/api/auth/login", json={"name": "anna", "password": PASSWORD})
        assert signed.status_code == 200, signed.text
    # What the coupling kept: settings, profile, invitations, the coupled entry are the operator's again.
    # The public address: the entry of the coupling counts as one made by hand, so the module asks first (its
    # return address hangs on the address), and saves once confirmed; never ``managed_by_suite`` any more.
    asked = client.put("/api/settings", json={"public_url": "https://canvas.example.com"})
    assert asked.status_code == 409 and asked.json()["detail"]["code"] == "public_url_change", asked.text
    assert client.put("/api/settings", json={"public_url": "https://canvas.example.com",
                                             "confirm_address": True}).status_code == 200
    assert client.put("/api/me/profile", json={"display_name": "Tess Ter"}).status_code == 200
    assert client.post("/api/invites", json={}).status_code == 201
    entry = next(row for row in client.get("/api/oidc/admin/providers").json() if row["slug"] == "nexsuite")
    assert entry["editable"] is True
    with SessionLocal() as db:
        assert db.get(Account, operator.id).suite_person == f"person-{operator.id}", "the data stays where it is"
        assert db.get(Account, anna.id) is not None
