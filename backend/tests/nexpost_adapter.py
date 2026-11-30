"""nexpost contract tests: nexcanvas' adapter (copied once from the module's template, now nexcanvas' file).

The contract tests in ``backend/tests/nexpost/`` run the module against nexcanvas' real store
(``app.services.post_store``) over the operator's settings and the table ``mail_outbox``. The database is the one of
the test session (``tests/conftest.py`` empties it before every test).
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from post_contract import Legacy, StandardAdapter, password


class Adapter(StandardAdapter):
    package = "app.vendor.nexpost"

    def start(self) -> None:
        from app.services import post_store

        post_store.configure()

    def stop(self) -> None:
        from app.vendor import nexpost

        nexpost.use_smtp(None)

    @contextmanager
    def store(self) -> Iterator[Any]:
        from app.db import SessionLocal
        from app.services.post_store import PostStore

        with SessionLocal() as db:
            yield PostStore(db)

    def raw_text(self) -> str:
        from sqlalchemy import text

        from app.db import engine

        parts: list[str] = []
        with engine.connect() as connection:
            for table in ("settings", "mail_outbox"):
                parts += [repr(tuple(row)) for row in connection.execute(text(f"SELECT * FROM {table}"))]  # noqa: S608
        return "\n".join(parts)

    def legacy(self) -> Legacy:
        """The mail server as the settings page of 0.10.0 saved it (``PUT /api/settings``: the keys ``smtp_*``, the
        password sealed with the server's key); 0.10.0 had no outbox."""
        from app.db import SessionLocal
        from app.security import encrypt_secret
        from app.services import settings_service
        from app.vendor.nexpost.model import MailSettings

        secret = password()
        with SessionLocal() as db:
            settings_service.save(db, {
                "smtp_host": "smtp.example.com",
                "smtp_port": 465,
                "smtp_security": "tls",
                "smtp_user": "canvas@example.com",
                "smtp_password_enc": encrypt_secret(secret),
                "smtp_from": "canvas@example.com",
            })
        return Legacy(
            settings=MailSettings(
                host="smtp.example.com",
                port=465,
                security="tls",
                user="canvas@example.com",
                password=secret,
                sender="canvas@example.com",
                sender_name="",
            ),
            queued=0,
        )

    def new_sign_in_letter(self, where: str, sender: str) -> Any:
        """A member with a confirmed address signs in through ``POST /api/auth/login`` from a browser it never used
        (User-Agent ``where``, address ``sender``); the letter caught on its way into the outbox."""
        from fastapi.testclient import TestClient

        from app.db import SessionLocal
        from app.main import app
        from app.models import MEMBER, Account
        from app.security import brake, hash_password
        from app.services import settings_service
        from app.vendor.nexpost import testing

        secret = password()
        with SessionLocal() as db:
            settings_service.save(db, {"smtp_host": "smtp.example.com", "smtp_from": "canvas@example.com",
                                       "public_url": "https://canvas.example.com"})
            db.add(Account(name="kim", display_name="Kim", email="kim@example.com", email_confirmed=True,
                           role=MEMBER, password_hash=hash_password(secret)))
            db.commit()
        brake.forget()
        browser = TestClient(app, base_url="https://canvas.example.com", client=(sender, 50000),
                             headers={"X-Nexcanvas-Client": "tab-contract", "User-Agent": where})
        with testing.catch_mail() as caught:
            answer = browser.post("/api/auth/login", json={"name": "kim", "password": secret})
        assert answer.status_code == 200, answer.text
        found = [letter for letter in caught.letters if letter.kind == "new_sign_in"]
        assert found, "no mail about a new sign-in"
        return found[0]

    # --- post 1.1.0 --------------------------------------------------------------------------------------------------

    def account(self, address: str, *, language: str, name: str, confirmed: bool) -> Any:
        """An account of nexcanvas with this address; its display name is the name its mail is written to."""
        from app.db import SessionLocal
        from app.models import Account

        with SessionLocal() as db:
            row = Account(name=f"contract-{len(address)}-{abs(hash(address)) % 100000}", display_name=name,
                          email=address, email_confirmed=confirmed, language=language)
            db.add(row)
            db.commit()
            return row.id

    def client(self, role: str) -> Any:
        """nexcanvas' app (``/api/server/mail`` mounted in ``main``), as nobody, a member or the operator."""
        from fastapi.testclient import TestClient

        from app.db import SessionLocal
        from app.main import app
        from app.models import MEMBER, OPERATOR, Account
        from app.security import SESSION_COOKIE, hash_password, start_session

        browser = TestClient(app, base_url="https://canvas.example.com", headers={"X-Nexcanvas-Client": "tab-contract"})
        if role == "anonymous":
            return browser
        with SessionLocal() as db:
            row = Account(name=f"contract-{role}", display_name=f"Contract {role}",
                          role=OPERATOR if role == "operator" else MEMBER, password_hash=hash_password(password()))
            db.add(row)
            db.commit()
            browser.cookies.set(SESSION_COOKIE, start_session(db, row, "127.0.0.1", "contract"))
        return browser
