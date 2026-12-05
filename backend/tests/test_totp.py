"""The second factor (taken over from nextrmnl): RFC vectors, enrolment, the two-step sign-in, replay, recovery codes,
limits, the lockout that the password step does not undo, the operator's reset, the required mode, MCP keys. Nothing
secret reaches the log."""

from __future__ import annotations

import logging
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import SessionLocal
from app.main import app
from app.models import SIGN_IN_OIDC, Account
from app.security import MAX_FAILURES, SESSION_COOKIE, brake, start_session
from app.services import totp
from app.vendor.nexkonten import factor

from .conftest import PASSWORD, make_account, sign_in

#: RFC 6238, appendix B: the ASCII seed "12345678901234567890", HMAC-SHA1, eight digits; the last six taken.
RFC_SEED = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
RFC_VECTORS = {59: "287082", 1111111109: "081804", 1234567890: "005924", 2000000000: "279037"}


class Clock:
    """The clock the second factor sees. Advancing it is how a test reaches the next code; the pending store keeps
    its own monotonic clock and is not touched."""

    def __init__(self) -> None:
        self.offset = 0.0

    def time(self) -> float:
        return time.time() + self.offset

    def monotonic(self) -> float:
        return time.monotonic()

    def advance(self, seconds: float) -> None:
        self.offset += seconds


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    fake = Clock()
    monkeypatch.setattr(totp, "time", fake)
    # The code step checks through the shared account module, which reads the same clock.
    from app.vendor.nexkonten import factor

    monkeypatch.setattr(factor, "time", fake)
    return fake


def person(name: str) -> TestClient:
    client = TestClient(app, base_url="http://testserver", headers={"X-Nexcanvas-Client": f"tab-{name:0<8}"})
    sign_in(client, make_account(name))
    return client


def current_code(secret: str) -> str:
    return totp.code_at(secret, totp.time.time())


def fresh_code(secret: str, clock: Clock) -> str:
    """The code of the next time step: the one used before counts as spent."""
    clock.advance(totp.STEP_SECONDS)
    return current_code(secret)


def enrol(client: TestClient) -> tuple[str, list[str]]:
    """Enrols the signed-in account; returns the seed and the recovery codes."""
    begun = client.post("/api/auth/totp/begin")
    assert begun.status_code == 200, begun.text
    secret = begun.json()["secret"]
    assert begun.json()["uri"].startswith("otpauth://totp/nexcanvas:")
    # Shown as a data: image, and a browser draws an SVG there only with its namespace.
    assert begun.json()["qr_svg"].startswith('<svg xmlns="http://www.w3.org/2000/svg"')
    confirmed = client.post("/api/auth/totp/confirm", json={"code": current_code(secret), "password": PASSWORD})
    assert confirmed.status_code == 200, confirmed.text
    codes = confirmed.json()["recovery_codes"]
    assert len(codes) == factor.RECOVERY_CODES and confirmed.json()["account"]["two_factor"] is True
    return secret, codes


def password_step(client: TestClient, name: str = "tester") -> None:
    response = client.post("/api/auth/login", json={"name": name, "password": PASSWORD})
    assert response.status_code == 200, response.text
    assert response.json() == {"second_factor": True}
    cookie = response.headers.get("set-cookie", "")
    assert "nexcanvas_2fa=" in cookie and "HttpOnly" in cookie and "Path=/api/auth" in cookie
    assert f"{SESSION_COOKIE}=" not in cookie


def code_step(client: TestClient, code: str):
    return client.post("/api/auth/login/totp", json={"code": code})


def sign_out(client: TestClient) -> None:
    client.post("/api/auth/logout")
    client.cookies.clear()


# --- The algorithm ----------------------------------------------------------------------------------------------------


def test_codes_match_the_rfc_vectors() -> None:
    for moment, expected in RFC_VECTORS.items():
        assert totp.code_at(RFC_SEED, moment) == expected


def test_a_code_is_accepted_in_the_window_and_only_after_the_last_used_step() -> None:
    now = 1234567890
    step = now // totp.STEP_SECONDS
    assert totp.verify_code(RFC_SEED, "005924", now=now) == step
    # A step earlier and a step later still pass; two steps do not.
    assert totp.verify_code(RFC_SEED, totp.code_at(RFC_SEED, now - 30), now=now) == step - 1
    assert totp.verify_code(RFC_SEED, totp.code_at(RFC_SEED, now + 30), now=now) == step + 1
    assert totp.verify_code(RFC_SEED, totp.code_at(RFC_SEED, now + 60), now=now) is None
    assert totp.verify_code(RFC_SEED, totp.code_at(RFC_SEED, now - 60), now=now) is None
    # Replay: at or before the last accepted step is refused.
    assert totp.verify_code(RFC_SEED, "005924", after_step=step, now=now) is None
    assert totp.verify_code(RFC_SEED, "005924", after_step=step - 1, now=now) == step
    assert totp.verify_code(RFC_SEED, "00592", now=now) is None
    assert totp.verify_code(RFC_SEED, "abcdef", now=now) is None
    # An empty seed verifies nothing, not even the code everybody could work out from it.
    with pytest.raises(totp.SeedUnreadable):
        totp.verify_code("", "123456", now=now)


def test_recovery_codes_are_typed_from_paper() -> None:
    codes = totp.generate_recovery_codes()
    assert len(codes) == 8 and len(set(codes)) == 8
    for code in codes:
        head, tail = code.split("-")
        assert len(head) == 5 and len(tail) == 5
        assert not set(code.replace("-", "")) & set("0o1liO")
    stored = totp.recovery_hashes(codes)
    assert codes[0] not in stored
    remaining = totp.use_recovery(stored, codes[2].upper().replace("-", " "))
    assert remaining is not None and len(totp.load_recovery(remaining)) == 7
    assert totp.use_recovery(remaining, codes[2]) is None


# --- Enrolment --------------------------------------------------------------------------------------------------------


def test_enrolment_needs_the_password_and_a_matching_code(client: TestClient, operator: Account, clock: Clock) -> None:
    secret = client.post("/api/auth/totp/begin").json()["secret"]
    wrong_password = client.post("/api/auth/totp/confirm", json={"code": current_code(secret), "password": "not it"})
    assert wrong_password.status_code == 401 and wrong_password.json()["detail"]["code"] == "wrong_password"
    wrong_code = client.post("/api/auth/totp/confirm", json={"code": "000000", "password": PASSWORD})
    assert wrong_code.status_code == 422 and wrong_code.json()["detail"]["code"] == "totp_code_wrong"
    assert client.get("/api/auth/me").json()["two_factor"] is False

    confirmed = client.post("/api/auth/totp/confirm", json={"code": current_code(secret), "password": PASSWORD})
    assert confirmed.status_code == 200, confirmed.text
    me = client.get("/api/auth/me").json()
    assert me["two_factor"] is True and me["two_factor_recovery_left"] == factor.RECOVERY_CODES
    # On already: a second enrolment is refused until it is turned off.
    assert client.post("/api/auth/totp/begin").status_code == 409
    # The seed is stored sealed, not in the clear.
    with SessionLocal() as db:
        row = db.get(Account, operator.id)
        assert row is not None and row.totp_secret_enc and secret not in row.totp_secret_enc
        assert totp.open_seed(row.totp_secret_enc) == secret


def test_an_enrolment_runs_out(client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch) -> None:
    secret = client.post("/api/auth/totp/begin").json()["secret"]
    monkeypatch.setattr(factor, "ENROLMENT_SECONDS", 0)
    client.post("/api/auth/totp/begin")
    late = client.post("/api/auth/totp/confirm", json={"code": current_code(secret), "password": PASSWORD})
    assert late.status_code == 410 and late.json()["detail"]["code"] == "totp_enrolment_expired"


def test_nothing_secret_reaches_the_log(
    client: TestClient, operator: Account, clock: Clock, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.DEBUG):
        secret, codes = enrol(client)
        sign_out(client)
        password_step(client)
        assert code_step(client, fresh_code(secret, clock)).status_code == 200
    assert secret not in caplog.text
    for code in codes:
        assert code not in caplog.text and code.replace("-", "") not in caplog.text
    assert "Second factor turned on name=tester" in caplog.text


# --- Signing in -------------------------------------------------------------------------------------------------------


def test_sign_in_takes_two_steps(client: TestClient, operator: Account, clock: Clock) -> None:
    secret, _codes = enrol(client)
    sign_out(client)
    password_step(client)
    # The password alone signs nobody in.
    assert client.get("/api/auth/me").status_code == 401
    wrong = code_step(client, "000000")
    assert wrong.status_code == 401 and wrong.json()["detail"]["code"] == "totp_code_wrong"
    code = fresh_code(secret, clock)
    right = code_step(client, code)
    assert right.status_code == 200, right.text
    assert right.json()["name"] == "tester"
    assert client.get("/api/auth/me").status_code == 200
    # The pending cookie is gone; the code step cannot be repeated.
    assert code_step(client, code).status_code == 401


def test_the_enrolment_code_is_spent_and_a_code_works_once(client: TestClient, operator: Account, clock: Clock) -> None:
    secret, _codes = enrol(client)
    sign_out(client)
    password_step(client)
    # The code that confirmed the enrolment belongs to a step used already.
    spent = code_step(client, current_code(secret))
    assert spent.status_code == 401 and spent.json()["detail"]["code"] == "totp_code_wrong"
    code = fresh_code(secret, clock)
    assert code_step(client, code).status_code == 200
    sign_out(client)
    password_step(client)
    replayed = code_step(client, code)
    assert replayed.status_code == 401 and replayed.json()["detail"]["code"] == "totp_code_wrong"
    assert code_step(client, fresh_code(secret, clock)).status_code == 200


def test_five_wrong_codes_end_the_pending_sign_in(client: TestClient, operator: Account, clock: Clock) -> None:
    secret, _codes = enrol(client)
    sign_out(client)
    password_step(client)
    for _ in range(totp.MAX_ATTEMPTS - 1):
        assert code_step(client, "000000").json()["detail"]["code"] == "totp_code_wrong"
    last = code_step(client, "000000")
    assert last.status_code == 401 and last.json()["detail"]["code"] == "second_factor_expired"
    # Even the right code is refused now: the password has to be given again.
    code = fresh_code(secret, clock)
    again = code_step(client, code)
    assert again.status_code == 401 and again.json()["detail"]["code"] == "second_factor_expired"
    # The sender's brake is a guard of its own; lifted here to see the rest.
    brake.forget()
    password_step(client)
    assert code_step(client, code).status_code == 200


def test_the_brake_slows_a_guessing_sender(client: TestClient, operator: Account, clock: Clock) -> None:
    enrol(client)
    sign_out(client)
    password_step(client)
    for _ in range(totp.MAX_ATTEMPTS):
        code_step(client, "000000")
    password_step(client)
    # The shared module counts every code of the account (``code:<account>``, konten 0.3.10): five free, the fifth
    # starts the wait, so the next code waits.
    braked = code_step(client, "000000")
    assert braked.status_code == 429 and braked.json()["detail"]["code"] == "too_many_attempts"
    assert "retry-after" in braked.headers


def test_knowing_the_password_is_no_way_around_the_lockout(client: TestClient, operator: Account, clock: Clock) -> None:
    """A password step before every few wrong codes must not reset the count: the account locks after as many wrong
    codes as it would after wrong passwords, and then even the right code is refused."""
    secret, _codes = enrol(client)
    sign_out(client)
    wrong = 0
    while wrong < MAX_FAILURES:
        brake.forget()  # a guesser with many addresses: the brake per sender does not hold them
        password_step(client)
        for _ in range(min(totp.MAX_ATTEMPTS - 1, MAX_FAILURES - wrong)):
            code_step(client, "000000")
            wrong += 1
    brake.forget()
    locked = client.post("/api/auth/login", json={"name": "tester", "password": PASSWORD})
    # Locked, and saying no more than a wrong password does (review before 1.0.0).
    assert locked.status_code == 401 and locked.json()["detail"]["code"] == "wrong_credentials"
    with SessionLocal() as db:
        row = db.get(Account, operator.id)
        assert row is not None and row.locked_until is not None
    # A passed code is what resets the count.
    with SessionLocal() as db:
        row = db.get(Account, operator.id)
        assert row is not None
        row.locked_until = None
        row.failed_logins = 3
        db.commit()
    password_step(client)
    with SessionLocal() as db:
        row = db.get(Account, operator.id)
        assert row is not None and row.failed_logins == 3
    assert code_step(client, fresh_code(secret, clock)).status_code == 200
    with SessionLocal() as db:
        row = db.get(Account, operator.id)
        assert row is not None and row.failed_logins == 0


def test_a_recovery_code_signs_in_once(client: TestClient, operator: Account, clock: Clock) -> None:
    _secret, codes = enrol(client)
    sign_out(client)
    password_step(client)
    used = code_step(client, codes[0])
    assert used.status_code == 200, used.text
    assert used.json()["two_factor_recovery_left"] == factor.RECOVERY_CODES - 1
    sign_out(client)
    password_step(client)
    assert code_step(client, codes[0]).status_code == 401
    assert code_step(client, codes[1]).status_code == 200


def test_new_recovery_codes_replace_the_old_ones(client: TestClient, operator: Account, clock: Clock) -> None:
    _secret, old = enrol(client)
    assert client.post("/api/auth/totp/recovery", json={"password": "wrong one"}).status_code == 401
    renewed = client.post("/api/auth/totp/recovery", json={"password": PASSWORD})
    assert renewed.status_code == 200
    new = renewed.json()["recovery_codes"]
    assert len(new) == factor.RECOVERY_CODES and not set(new) & set(old)
    sign_out(client)
    password_step(client)
    assert code_step(client, old[0]).status_code == 401
    assert code_step(client, new[0]).status_code == 200


def test_turning_it_off_needs_the_password(client: TestClient, operator: Account, clock: Clock) -> None:
    enrol(client)
    assert client.post("/api/auth/totp/disable", json={"password": "wrong one"}).status_code == 401
    off = client.post("/api/auth/totp/disable", json={"password": PASSWORD})
    assert off.status_code == 200 and off.json()["two_factor"] is False
    sign_out(client)
    # One step again.
    one = client.post("/api/auth/login", json={"name": "tester", "password": PASSWORD})
    assert one.status_code == 200 and one.json()["name"] == "tester"


def test_a_seed_sealed_with_another_secret_fails_closed(
    client: TestClient, operator: Account, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    secret, _codes = enrol(client)
    sign_out(client)
    password_step(client)
    monkeypatch.setattr(totp, "decrypt_secret", lambda _stored: "")
    refused = code_step(client, fresh_code(secret, clock))
    assert refused.status_code == 401 and refused.json()["detail"]["code"] == "second_factor_unavailable"
    assert client.get("/api/auth/me").status_code == 401


def test_an_account_deleted_between_password_and_code_gets_no_session(
    client: TestClient, operator: Account, clock: Clock
) -> None:
    from app.models import AuthSession
    from app.services.konten_store import KontenStore
    from app.vendor import nexkonten

    anna = person("anna")
    secret, _codes = enrol(anna)
    sign_out(anna)
    password_step(anna, "anna")
    with SessionLocal() as db:
        row = db.scalar(select(Account).where(Account.name == "anna"))
        assert row is not None
        anna_id = row.id
    with SessionLocal() as db:
        nexkonten.manage.remove(KontenStore(db), anna_id, actor_id=operator.id, actor_confirmed=True)
    refused = code_step(anna, fresh_code(secret, clock))
    assert refused.status_code == 403 and refused.json()["detail"]["code"] == "account_blocked"
    with SessionLocal() as db:
        assert db.scalars(select(AuthSession).where(AuthSession.account_id == anna_id)).all() == []


def test_the_operator_resets_a_member_but_not_the_other_way_round(
    client: TestClient, operator: Account, clock: Clock
) -> None:
    anna = person("anna")
    enrol(anna)
    anna_id = anna.get("/api/auth/me").json()["id"]
    assert anna.post(f"/api/accounts/{operator.id}/totp/reset").status_code == 403
    # The operator turns their own off on the account page, not here.
    assert client.post(f"/api/accounts/{operator.id}/totp/reset", json={"current_password": PASSWORD}).status_code == 409
    reset = client.post(f"/api/accounts/{anna_id}/totp/reset", json={"current_password": PASSWORD})
    assert reset.status_code == 200 and reset.json()["two_factor"] is False
    assert client.post(f"/api/accounts/{anna_id}/totp/reset", json={"current_password": PASSWORD}).status_code == 409
    # Every session of the account ended with it.
    assert anna.get("/api/auth/me").status_code == 401
    listed = {row["name"]: row["two_factor"] for row in client.get("/api/accounts").json()}
    assert listed["anna"] is False


# --- Required by the operator ----------------------------------------------------------------------------------------


def test_required_mode_lets_an_account_without_a_second_factor_only_enrol(
    client: TestClient, operator: Account, clock: Clock
) -> None:
    anna = person("anna")
    assert anna.get("/api/spaces").status_code == 200
    # The operator switches it on only with a factor of their own: else they would lock themselves out first.
    refused = client.put("/api/settings", json={"two_factor_required": True})
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "own_second_factor_first"
    enrol(client)
    assert client.put("/api/settings", json={"two_factor_required": True}).json()["two_factor_required"] is True
    me = anna.get("/api/auth/me")
    assert me.status_code == 200 and me.json()["second_factor_setup_required"] is True
    for method, path in (("GET", "/api/spaces"), ("GET", "/api/boards"), ("PUT", "/api/me/language")):
        blocked = anna.request(method, path, json={"language": ""})
        assert blocked.status_code == 403 and blocked.json()["detail"]["code"] == "second_factor_setup_required", path
    enrol(anna)
    assert anna.get("/api/auth/me").json()["second_factor_setup_required"] is False
    assert anna.get("/api/spaces").status_code == 200


def test_an_account_from_a_provider_sets_up_no_app_and_without_an_address_is_not_locked_out(
        client: TestClient, operator: Account) -> None:
    """No authenticator app for an account through a provider; where no passkey can be added here (no public https
    address), "second factor for everybody" does not lock it out either (konten 1.4.0, ``common.factor_spared``)."""
    with SessionLocal() as db:
        row = Account(name="idp-user", role="member", sign_in=SIGN_IN_OIDC, email="u@example.com")
        db.add(row)
        db.commit()
        token = start_session(db, row, "127.0.0.1", "tests")
    other = TestClient(app, base_url="http://testserver", headers={"X-Nexcanvas-Client": "tab-idpuser0"})
    other.cookies.set(SESSION_COOKIE, token)
    refused = other.post("/api/auth/totp/begin")
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "oidc_account"
    enrol(client)
    assert client.put("/api/settings", json={"two_factor_required": True}).status_code == 200
    assert other.get("/api/spaces").status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(Account.totp_secret_enc).where(Account.name == "idp-user")) == ""


def test_a_waiting_setup_shows_the_same_qr_code_again(client: TestClient, operator: Account) -> None:
    """konten 0.3.4 (``factor.pending_setup``): after a reload the page gets the same secret and QR code back, until
    a code confirms it; nothing waits before ``begin`` and after the confirmation."""
    assert client.get("/api/auth/totp/setup").json() == {"waiting": False}
    begun = client.post("/api/auth/totp/begin").json()
    again = client.get("/api/auth/totp/setup").json()
    assert again["waiting"] is True
    assert (again["secret"], again["uri"], again["qr_svg"]) == (begun["secret"], begun["uri"], begun["qr_svg"])
    assert again["expires_at"] == begun["expires_at"] and begun["expires_at"]
    confirmed = client.post("/api/auth/totp/confirm", json={"code": current_code(begun["secret"]), "password": PASSWORD})
    assert confirmed.status_code == 200, confirmed.text
    assert client.get("/api/auth/totp/setup").json() == {"waiting": False}


def test_turning_it_off_goes_through_the_module_with_its_brake(client: TestClient, operator: Account) -> None:
    """konten 0.3.5 (``factor.disable_totp``): a wrong password counts at the module's brake, the right one turns
    the factor off and the next sign-in asks no code."""
    enrol(client)
    wrong = client.post("/api/auth/totp/disable", json={"password": "not the password at all"})
    assert wrong.status_code == 401 and wrong.json()["detail"]["code"] == "wrong_password"
    done = client.post("/api/auth/totp/disable", json={"password": PASSWORD})
    assert done.status_code == 200 and done.json()["two_factor"] is False
    sign_out(client)
    answer = client.post("/api/auth/login", json={"name": "tester", "password": PASSWORD})
    assert answer.status_code == 200 and "second_factor" not in answer.json()


# --- Every second factor alike (konten 1.4.0, the same in every app) -------------------------------------------------

#: Passkeys need the page on localhost without a public address (``passkeys.can_add``).
PAGE = "http://localhost:5173"


def add_passkey(client: TestClient, password: str = PASSWORD) -> dict:
    """Adds a passkey in software to the signed-in account; returns the answer of ``finish``."""
    from .nexkonten.webauthn_device import Device

    begun = client.post("/api/auth/passkeys/begin", json={"password": password}, headers={"origin": PAGE})
    assert begun.status_code == 200, begun.text
    credential = Device(PAGE, "localhost").create(begun.json()["options"])
    finished = client.post("/api/auth/passkeys/finish", headers={"origin": PAGE},
                           json={"token": begun.json()["token"], "credential": credential, "name": "Phone"})
    assert finished.status_code == 200, finished.text
    return finished.json()


def provider_account(
    name: str = "idp-user", *, with_app: bool = False, signed_in_ago: int = 0
) -> tuple[TestClient, str]:
    """An account without a password (only at its provider), signed in ``signed_in_ago`` minutes ago; with an
    authenticator from before where asked. Returns its browser and the seed."""
    from datetime import timedelta

    from app.models import AuthSession
    from app.security import hash_token
    from app.services.konten_store import KontenStore
    from app.vendor.nexkonten.common import utcnow

    seed = factor.new_seed()
    with SessionLocal() as db:
        row = Account(name=name, role="member", sign_in=SIGN_IN_OIDC, email=f"{name}@example.com")
        db.add(row)
        db.commit()
        if with_app:
            KontenStore(db).set_totp(row.id, seed)
            db.commit()
        token = start_session(db, row, "127.0.0.1", "tests")
        if signed_in_ago:
            session = db.scalar(select(AuthSession).where(AuthSession.token_hash == hash_token(token)))
            session.created_at = utcnow() - timedelta(minutes=signed_in_ago)
            db.commit()
    other = TestClient(app, base_url="http://testserver", headers={"X-Nexcanvas-Client": f"tab-{name:0<8}"})
    other.cookies.set(SESSION_COOKIE, token)
    return other, seed


def test_an_account_without_a_password_sets_up_no_app_but_turns_off_one_from_before(
    client: TestClient, operator: Account
) -> None:
    other, _seed = provider_account(with_app=True)
    for path, body in (("/api/auth/totp/begin", None), ("/api/auth/totp/confirm", {"code": "123456", "password": ""})):
        refused = other.post(path, json=body)
        assert refused.status_code == 409 and refused.json()["detail"]["code"] == "oidc_account", path
    # Confirmed by the fresh sign-in at the provider (the module sends an empty password).
    off = other.post("/api/auth/totp/disable", json={"password": ""})
    assert off.status_code == 200, off.text
    assert off.json()["two_factor"] is False


def test_turning_off_an_app_from_before_needs_a_fresh_sign_in_at_the_provider(
    client: TestClient, operator: Account
) -> None:
    other, _seed = provider_account(with_app=True, signed_in_ago=24 * 60)
    stale = other.post("/api/auth/totp/disable", json={"password": ""})
    assert stale.status_code == 403 and stale.json()["detail"]["code"] == "fresh_sign_in_required"
    assert other.get("/api/auth/me").json()["two_factor"] is True


def test_the_first_passkey_brings_recovery_codes_the_second_none(client: TestClient, operator: Account) -> None:
    first = add_passkey(client)
    assert len(first["recovery_codes"]) == factor.RECOVERY_CODES and first["uid"]
    me = client.get("/api/auth/me").json()
    assert me["passkeys"] == 1 and me["two_factor"] is False
    assert me["two_factor_recovery_left"] == factor.RECOVERY_CODES
    second = add_passkey(client)
    assert second["recovery_codes"] is None
    assert client.get("/api/auth/me").json()["passkeys"] == 2


def test_an_authenticator_keeps_the_codes_a_passkey_brought(client: TestClient, operator: Account) -> None:
    """The codes came with the passkey; a passkey added after the app brings no new ones."""
    _secret, codes = enrol(client)
    assert add_passkey(client)["recovery_codes"] is None
    assert client.get("/api/auth/me").json()["two_factor_recovery_left"] == len(codes)


def test_new_codes_with_a_passkey_alone_confirmed_with_the_password(client: TestClient, operator: Account) -> None:
    old = add_passkey(client)["recovery_codes"]
    wrong = client.post("/api/auth/totp/recovery", json={"password": "not the password at all"})
    assert wrong.status_code == 401 and wrong.json()["detail"]["code"] == "wrong_password"
    renewed = client.post("/api/auth/totp/recovery", json={"password": PASSWORD})
    assert renewed.status_code == 200, renewed.text
    new = renewed.json()["recovery_codes"]
    assert len(new) == factor.RECOVERY_CODES and not set(new) & set(old)
    assert renewed.json()["account"]["two_factor_recovery_left"] == factor.RECOVERY_CODES


def test_new_codes_need_a_second_factor(client: TestClient, operator: Account) -> None:
    refused = client.post("/api/auth/totp/recovery", json={"password": PASSWORD})
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "factor_missing"
    assert client.get("/api/auth/me").json()["passkeys"] == 0


def test_an_account_without_a_password_gets_new_codes_with_a_fresh_sign_in(
    client: TestClient, operator: Account
) -> None:
    other, _seed = provider_account(with_app=True)
    renewed = other.post("/api/auth/totp/recovery", json={"password": ""})
    assert renewed.status_code == 200 and len(renewed.json()["recovery_codes"]) == factor.RECOVERY_CODES
    stale, _seed = provider_account("idp-late", with_app=True, signed_in_ago=24 * 60)
    refused = stale.post("/api/auth/totp/recovery", json={"password": ""})
    assert refused.status_code == 403 and refused.json()["detail"]["code"] == "fresh_sign_in_required"


def test_an_account_whose_second_step_is_a_passkey_signs_in_with_a_recovery_code(
    client: TestClient, operator: Account
) -> None:
    codes = add_passkey(client)["recovery_codes"]
    assert client.put("/api/settings", json={"two_factor_required": True}).status_code == 200
    sign_out(client)
    answer = client.post("/api/auth/login", json={"name": "tester", "password": PASSWORD})
    # Codes left: the code field, and "Use a passkey" beside it.
    assert answer.status_code == 200 and answer.json() == {"second_factor": True, "passkey": True}
    used = code_step(client, codes[0])
    assert used.status_code == 200, used.text
    assert used.json()["two_factor_recovery_left"] == factor.RECOVERY_CODES - 1


def test_no_code_field_once_no_recovery_code_is_left(client: TestClient, operator: Account) -> None:
    add_passkey(client)
    assert client.put("/api/settings", json={"two_factor_required": True}).status_code == 200
    with SessionLocal() as db:
        row = db.get(Account, operator.id)
        row.totp_recovery = ""
        db.commit()
    sign_out(client)
    answer = client.post("/api/auth/login", json={"name": "tester", "password": PASSWORD})
    assert answer.json() == {"second_factor": True, "passkey": True, "code": False}
    refused = code_step(client, "ABCD-EFGH")
    assert refused.status_code == 401 and refused.json()["detail"]["code"] == "second_factor_expired"


def test_the_required_page_takes_a_passkey_and_frees_the_account(client: TestClient, operator: Account) -> None:
    """Where the operator requires a second factor, a passkey is the way on the page that asks for it (konten 1.4.0):
    an account owing its factor reaches the passkey routes, the first passkey brings its codes and frees it. An account
    without a password owes one too where a passkey can be added here (the tests below)."""
    add_passkey(client)
    assert client.put("/api/settings", json={"two_factor_required": True}).status_code == 200

    anna = person("anna")
    me = anna.get("/api/auth/me").json()
    assert me["second_factor_setup_required"] is True and me["factor_state"] == "required"
    assert anna.get("/api/spaces").json()["detail"]["code"] == "second_factor_setup_required"
    assert anna.get("/api/auth/passkeys").json() == []
    codes = add_passkey(anna)["recovery_codes"]
    assert len(codes) == factor.RECOVERY_CODES
    me = anna.get("/api/auth/me").json()
    assert me["second_factor_setup_required"] is False and me["factor_state"] == "passkey" and me["passkeys"] == 1
    assert anna.get("/api/spaces").status_code == 200


# --- An account without a password, where the operator requires a factor (konten 1.4.0, E70) --------------------------

PUBLIC_HTTPS = "https://canvas.example.com"


def require_factor_for_everybody(client: TestClient, *, public_url: str = PUBLIC_HTTPS, passkeys: bool = True) -> None:
    """The operator (with a passkey of their own) asks a second factor of everybody; ``public_url``/``passkeys``: whether
    a passkey can be added here (``passkeys.can_add`` with the address entered, and the switch)."""
    from app.services import settings_service

    add_passkey(client)
    assert client.put("/api/settings", json={"two_factor_required": True}).status_code == 200
    with SessionLocal() as db:
        settings_service.save(db, {"public_url": public_url, "passkeys_allowed": passkeys})


def api_token_of(name: str) -> str:
    """An API key of the account, made in the database (the way the page makes one)."""
    from app.services import apitokens

    with SessionLocal() as db:
        row = db.scalar(select(Account).where(Account.name == name))
        assert row is not None
        _, token = apitokens.make(db, row, "Phone", "read")
    return token


def token_works(token: str) -> bool:
    from app.services import apitokens

    with SessionLocal() as db:
        return apitokens.authenticate(db, token) is not None


def test_an_account_without_a_password_is_locked_until_its_passkey_where_one_can_be_added(
        client: TestClient, operator: Account) -> None:
    """(a) Factor for everybody, the provider not trusted with it, a public https address and passkeys allowed: the
    account without a password lands on the required page like a password account (``me`` and the lock say the same),
    its API keys rest; the first passkey frees it."""
    other, _seed = provider_account()
    token = api_token_of("idp-user")
    assert token_works(token)
    require_factor_for_everybody(client)
    me = other.get("/api/auth/me").json()
    assert me["second_factor_setup_required"] is True and me["factor_state"] == "required"
    assert other.get("/api/spaces").json()["detail"]["code"] == "second_factor_setup_required"
    assert not token_works(token)
    assert len(add_passkey(other, password="")["recovery_codes"]) == factor.RECOVERY_CODES
    me = other.get("/api/auth/me").json()
    assert me["second_factor_setup_required"] is False and me["factor_state"] == "passkey"
    assert other.get("/api/spaces").status_code == 200
    assert token_works(token)


@pytest.mark.parametrize(("public_url", "passkeys"), [("", True), ("http://canvas.example.com", True),
                                                      (PUBLIC_HTTPS, False)])
def test_an_account_without_a_password_is_spared_where_no_passkey_can_be_added(
        client: TestClient, operator: Account, public_url: str, passkeys: bool) -> None:
    """(b) Without a public https address, or with passkeys switched off, no passkey can be added here: the account
    without a password is not locked out (nobody shut out without a way in); ``me`` says ``none`` alike. A password
    account is asked all the same."""
    other, _seed = provider_account()
    token = api_token_of("idp-user")
    require_factor_for_everybody(client, public_url=public_url, passkeys=passkeys)
    me = other.get("/api/auth/me").json()
    assert me["second_factor_setup_required"] is False and me["factor_state"] == "none"
    assert other.get("/api/spaces").status_code == 200
    assert token_works(token)
    anna = person("anna")
    assert anna.get("/api/auth/me").json()["second_factor_setup_required"] is True


def test_a_sign_in_at_a_trusted_provider_is_not_locked(client: TestClient, operator: Account) -> None:
    """(c) The same account without a password, a passkey possible: its sign-in at a provider the operator trusts with
    the second factor (``provider_checked``) is not locked and ``me`` says ``none``; a sign-in at one that is not
    trusted is."""
    require_factor_for_everybody(client)
    with SessionLocal() as db:
        row = Account(name="idp-trusted", role="member", sign_in=SIGN_IN_OIDC, email="t@example.com")
        db.add(row)
        db.commit()
        trusted_token = start_session(db, row, "127.0.0.1", "tests", provider_checked=True)
        untrusted_token = start_session(db, row, "127.0.0.1", "tests")
    trusted = TestClient(app, base_url="http://testserver", headers={"X-Nexcanvas-Client": "tab-trusted0"})
    trusted.cookies.set(SESSION_COOKIE, trusted_token)
    me = trusted.get("/api/auth/me").json()
    assert me["second_factor_setup_required"] is False and me["factor_state"] == "none"
    assert trusted.get("/api/spaces").status_code == 200
    untrusted = TestClient(app, base_url="http://testserver", headers={"X-Nexcanvas-Client": "tab-untrust0"})
    untrusted.cookies.set(SESSION_COOKIE, untrusted_token)
    assert untrusted.get("/api/auth/me").json()["second_factor_setup_required"] is True
