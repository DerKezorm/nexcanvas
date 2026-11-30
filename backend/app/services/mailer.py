"""Who reads system mail in which language, and whether a mail server is set up. Every mail itself is the shared
post module's (``vendor/nexpost`` 1.1.0, since then without a mailer of nexcanvas' own): written there, sent at once
(``outbox.deliver_now``: the invitation, "Forgot your password?"; the test mail ``outbox.test_mail``) or through
the outbox (``services/kontenpost``, ``services/post_store``).

Off until the operator enters a server: the link to copy is always enough. All go out in the language of whoever
receives it, as the account module says since konten 1.2.0 (``mail_language``): the receiver's own language, else
their browser's; for a mail somebody sends off, else theirs (their account, their page, their browser); else the
server's, which is its oldest active operator's (own, then browser's); else English.
"""

from __future__ import annotations

import logging
import unicodedata

from sqlalchemy.orm import Session

from ..models import Account
from ..vendor import nexkonten, nexpost
from . import settings_service
from .konten_store import KontenStore

logger = logging.getLogger("nexcanvas.mail")

TIMEOUT = 15
SECURITY = ("starttls", "tls", "none")


def configured(db: Session) -> bool:
    values = settings_service.get_all(db)
    return bool(values["smtp_host"] and values["smtp_from"])


def mail_language(db: Session, account_id: int | str | None) -> str:
    """The language of a mail of the account module to ``account_id`` (None: somebody without an account), the same
    in every nex app since konten 1.2.0 and post 1.2.0: the account's own language, its browser's, the operator's own,
    the operator's browser's (``Store.first_operator``: the oldest still active), the first the post module has texts
    for, else English."""
    store = KontenStore(db)
    account = store.get_account(account_id) if account_id is not None else None
    return nexpost.letters.language_for(*nexkonten.profiles.mail_languages(store, account))


def invite_language(db: Session, inviter: Account, page: str = "", receiver: Account | None = None) -> str:
    """The language of an invitation (konten 1.2.0, as nexnotes): an account that has the address already reads its
    own (own, then browser's); else the inviter's own language, the page it is sent from, then the rest of the
    inviter's chain (``mail_languages`` of the inviting account: browser's, the operator's own and browser's), else
    English."""
    store = KontenStore(db)
    known = store.get_account(receiver.id) if receiver is not None else None
    chosen = (known.language, known.browser_language) if known is not None else ()
    account = store.get_account(inviter.id)
    own = account.language if account is not None else ""
    return nexpost.letters.language_for(*chosen, own, page, *nexkonten.profiles.mail_languages(store, account))


def sender_languages(sender: Account, page: str = "") -> tuple[str, ...]:
    """What whoever sends a mail off reads, best first: their account's language, the page they are on, their
    browser's."""
    return sender.language or "", page, sender.browser_language or ""


def language_for(db: Session, receiver: Account | None, *sender: str) -> str:
    """The language of a mail somebody sends off (the test mail): the receiver's own and browser's language, else
    ``sender`` (``sender_languages``), else the server's (the account module's chain without an account), else
    English. Without ``sender`` the same as ``mail_language``."""
    store = KontenStore(db)
    own = store.get_account(receiver.id) if receiver is not None else None
    chosen = (own.language, own.browser_language) if own is not None else ()
    return nexpost.letters.language_for(*chosen, *sender, *nexkonten.profiles.mail_languages(store, None))


def one_line(text: str) -> str:
    """A name in a mail: one line, no control characters (C0, DEL, C1, line and paragraph separators)."""
    return " ".join("".join(" " if unicodedata.category(char) in {"Cc", "Zl", "Zp"} else char for char in text).split())


def old_code(code: str) -> str:
    """The code nexcanvas answered a failed mail with before post 1.1.0 (``mail_off`` or ``mail_failed``); the post
    module's own reason goes with it as ``mail_code``."""
    return "mail_off" if code == "mail_off" else "invalid_email" if code == "mail_address_invalid" else "mail_failed"
