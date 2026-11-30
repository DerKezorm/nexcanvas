"""The mails of the shared account module, through the shared post module: the account module says what to send
(``nexkonten.Mail``), this builds the link from the public address and the token and puts the letter into the outbox
(``services/post_store.py``). The language is the account module's chain (konten 1.2.0, ``mailer.mail_language``):
the account's own, its browser's, the operator's own, the operator's browser's, else English.
"""

from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from ..vendor import nexkonten, nexpost
from . import mailer, settings_service
from .post_store import PostStore

logger = logging.getLogger("nexcanvas.mail")

#: Where each link leads in the interface.
PAGES = {
    nexkonten.MAIL_RESET: "/reset/",
    nexkonten.MAIL_CONFIRM_EMAIL: "/email/",
}
#: The page Security, where the mail "New sign-in" leads (its button "See signed-in devices", post 1.0.0); a mail of
#: 0.10.0 with "/account?tab=security" still lands there (the page leads the old address on).
SECURITY_PAGE = "/settings/security"


def link_for(db: Session, mail: nexkonten.Mail) -> str:
    if mail.kind == nexkonten.MAIL_NEW_SIGN_IN:
        base = settings_service.public_url(db)
        return f"{base}{SECURITY_PAGE}" if base else ""
    page = PAGES.get(mail.kind)
    if not page or not mail.token:
        return ""
    return f"{settings_service.public_url(db)}{page}{mail.token}"


def _account_id(mail: nexkonten.Mail) -> int | None:
    """The account a mail of the module goes to; None for nobody's (the chain then starts at the operator)."""
    return int(mail.account_id) if str(mail.account_id).isdigit() else None


def can_mail(db: Session) -> bool:
    """A mail server and the public address (a link in a mail never points anywhere a request made up)."""
    return mailer.configured(db) and bool(settings_service.public_url(db))


def deliver_now(db: Session, mail: nexkonten.Mail) -> None:
    """At once through the mail server, never through the outbox ("Forgot your password?", konten 0.3.10): raises
    when the mail did not go out (``nexpost.MailError``), and the module then takes the link
    back, so that no link stays behind that nobody got."""
    if not mailer.configured(db):
        raise nexpost.MailError("mail_off", "No mail server is set up.")
    letter = nexpost.letters.from_account_mail(mail, language=mailer.mail_language(db, _account_id(mail)),
                                               link=link_for(db, mail))
    try:
        nexpost.outbox.deliver_now(PostStore(db), letter)
    except nexpost.MailError as exc:
        # The server's answer can quote addresses; only its kind goes to the log.
        logger.warning("Mail not sent kind=%s code=%s", mail.kind, exc.code)
        raise


def queue(db: Session, mail: nexkonten.Mail | None, *, by: str = "", where: str = "", days: int = 0) -> bool:
    """Into the outbox (committed here); False when nothing went in (no mail, no server, an address the post module
    refuses)."""
    if mail is None or not mailer.configured(db):
        return False
    language = mailer.mail_language(db, _account_id(mail))
    try:
        letter = nexpost.letters.from_account_mail(mail, language=language, link=link_for(db, mail), by=by,
                                                   where=where, days=days)
    except (nexpost.MailError, ValueError) as exc:
        logger.warning("Mail not queued kind=%s reason=%s", mail.kind, type(exc).__name__)
        return False
    nexpost.outbox.queue(PostStore(db), letter)
    db.commit()
    return True
