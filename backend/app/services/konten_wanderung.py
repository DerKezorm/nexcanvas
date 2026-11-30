"""What a database of 0.10.0 needs for the shared account module beyond new columns and tables, at every start after
``db.init_db`` made those (with a backup before, ``db._add_missing_columns``). Only adding, never renaming or deleting;
a second start finds nothing to do.

- Every session of 0.10.0 gets the id the list "Signed-in devices" names it by.
- Usernames are unique without regard to case in the database too, as the module asks (two changes at the same moment
  never both get through). 0.10.0 always wrote them in lower case, so the index fits every database it made; should a
  database hold two names that differ only in case anyway, the index is left out with a warning and the start goes on.
- Addresses get an index without regard to case, **not** a unique one: 0.10.0 could leave one address at two accounts
  (two invitations to one address), and such a pair signs in by name only (the module, rule 3 of the draft).
- E23: at the start that adds the column ``accounts.theme`` (exactly once), every address that counts becomes proven,
  so the box "Address not confirmed yet" shows only for an address entered from now on.
- Names that 0.10.0 stored as text get the account they meant, once, at the start that adds the column: who changed a
  board last (``boards.updated_by_id``), who changed it between two versions (``board_versions.authors_by_id``), whom an
  operator's notice is about (``space_notices.subject_id``; ``actor_id`` was there before). A username can change now;
  the pages show these by the account's name of today. The text columns stay as they were (for an account that is
  gone); a name nobody has any more finds no account and stays text only.
"""

from __future__ import annotations

import json
import logging
import secrets

from sqlalchemy import text
from sqlalchemy.engine import Connection, Engine

logger = logging.getLogger("nexcanvas.db")


def run(engine: Engine, *, added: list[str] | tuple[str, ...] = ()) -> None:
    with engine.begin() as connection:
        if "accounts.theme" in added:
            proven = connection.execute(
                text("UPDATE accounts SET email_proven = 1 WHERE email != '' AND email_confirmed = 1 "
                     "AND email_proven = 0")
            ).rowcount
            logger.info("Addresses of before the module pass count as proven count=%s", proven or 0)
        bind_names(connection, added)
        missing = [row[0] for row in connection.execute(text("SELECT id FROM auth_sessions WHERE uid IS NULL"))]
        for session_id in missing:
            connection.execute(text("UPDATE auth_sessions SET uid = :uid WHERE id = :id"),
                               {"uid": secrets.token_hex(12), "id": session_id})
        if missing:
            logger.info("Sessions of an older version named for the session list count=%s", len(missing))

        doubles = connection.execute(
            text("SELECT lower(name) FROM accounts GROUP BY lower(name) HAVING count(*) > 1")
        ).first()
        if doubles is None:
            connection.execute(
                text("CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_name_lower ON accounts (lower(name))")
            )
        else:
            logger.warning("Two accounts have names that differ only in case; the unique index waits until one is "
                           "renamed")
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_accounts_email_lower ON accounts (lower(email))"))
        # Expression indexes here, not in the model: SQLAlchemy cannot read them back and would make them twice.
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_former_names_lower ON former_names (lower(name))"))


def _ids_by_name(connection: Connection) -> dict[str, int]:
    return {str(name).lower(): int(account_id)
            for account_id, name in connection.execute(text("SELECT id, name FROM accounts"))}


def bind_names(connection: Connection, added: list[str] | tuple[str, ...]) -> None:
    """The stored names of 0.10.0 bound to the accounts they meant, once per column (see the module comment)."""
    if not any(column in added for column in
               ("boards.updated_by_id", "board_versions.authors_by_id", "space_notices.subject_id")):
        return
    ids = _ids_by_name(connection)
    if "boards.updated_by_id" in added:
        bound = 0
        for board_id, name in connection.execute(text("SELECT id, updated_by FROM boards WHERE updated_by != ''")):
            account_id = ids.get(str(name).lower())
            if account_id is not None:
                connection.execute(text("UPDATE boards SET updated_by_id = :a WHERE id = :b"),
                                   {"a": account_id, "b": board_id})
                bound += 1
        logger.info("Boards of before bound to who changed them last count=%s", bound)
    if "board_versions.authors_by_id" in added:
        bound = 0
        for version_id, names in connection.execute(
            text("SELECT id, authors FROM board_versions WHERE authors != ''")
        ).all():
            found = sorted({(ids[name.strip().lower()], name.strip()) for name in str(names).split(",")
                            if name.strip().lower() in ids})
            if found:
                connection.execute(text("UPDATE board_versions SET authors_by_id = :a WHERE id = :v"),
                                   {"a": json.dumps([{"id": key, "name": name} for key, name in found]),
                                    "v": version_id})
                bound += 1
        logger.info("Versions of before bound to their authors count=%s", bound)
    if "space_notices.subject_id" in added:
        bound = 0
        for notice_id, name in connection.execute(
            text("SELECT id, subject FROM space_notices WHERE subject != '' AND kind LIKE 'operator_%' "
                 "AND kind != 'operator_unlinked'")
        ).all():
            account_id = ids.get(str(name).lower())
            if account_id is not None:
                connection.execute(text("UPDATE space_notices SET subject_id = :a WHERE id = :n"),
                                   {"a": account_id, "n": notice_id})
                bound += 1
        logger.info("Notices of before bound to the account they are about count=%s", bound)
