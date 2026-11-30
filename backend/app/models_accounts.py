"""Tables the shared account module (``vendor/nexkonten``, ``vendor/nexpost``) needs beyond the accounts of 0.10.0.

Everything here is new and starts empty on a database of 0.10.0; nothing of before is renamed or dropped
(``services/konten_wanderung.py``).
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import ForeignKey, Index, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class FormerName(Base):
    """A username an account had before (or one of an account deleted for good, ``account_id`` None): nobody else
    takes it, and calendar or other background programs may still sign in with it (``login.background_account``)."""

    __tablename__ = "former_names"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class SetupClaim(Base):
    """The setup, once per database: one row with id 1; a second setup fails at the primary key, also from another
    process."""

    __tablename__ = "setup_claims"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class EmailChange(Base):
    """An address waiting for its confirmation link (one per account); only the hash of the token is kept."""

    __tablename__ = "email_changes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), unique=True)
    address: Mapped[str] = mapped_column(String(255))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(UtcDateTime)


class Passkey(Base):
    """A passkey (WebAuthn) of an account, as nexdiary and nexpaper keep them: the credential's id and public key,
    the counter that only goes forward, the name the person gave."""

    __tablename__ = "passkeys"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    credential_id: Mapped[bytes] = mapped_column(LargeBinary, unique=True)
    public_key: Mapped[bytes] = mapped_column(LargeBinary)
    sign_count: Mapped[int] = mapped_column(Integer, default=0)
    name: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    last_used_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)


class FailedUnknown(Base):
    """Wrong sign-ins that named no account, one counter row: the store writes it as costly as a failure at an
    account, so that the time of an answer tells nobody which names exist."""

    __tablename__ = "failed_unknown"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    count: Mapped[int] = mapped_column(Integer, default=0)


class MailOutbox(Base):
    """System mail waiting to go out (``vendor/nexpost``): the letter as JSON, tries and the next one, the last
    error. A mail that went out or was given up stays for the operator's page a while (``services/post_store``)."""

    __tablename__ = "mail_outbox"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    letter: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    next_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True, index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    sent_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    error: Mapped[str] = mapped_column(String(500), default="")
    #: A letter the outbox takes once (post 1.1.0, ``Letter.key``); None for every other (many may be None).
    letter_key: Mapped[str | None] = mapped_column(String(200), nullable=True)

    __table_args__ = (Index("ux_mail_outbox_letter_key", "letter_key", unique=True),)
