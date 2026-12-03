"""SQLite connection and the addition of new columns at start.

There is no Alembic. New tables come from ``create_all``, new columns from ``_add_missing_columns``.
Renaming or dropping never happens automatically.
"""

from __future__ import annotations

import json
import logging
import re
import unicodedata
from collections.abc import Iterator
from enum import Enum
from typing import Any

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from . import (  # noqa: F401  (their tables belong to the schema of every start)
    models_accounts,
    models_immich,
    models_mcp,
    models_verbinden,
)
from .config import get_settings
from .models import Base

logger = logging.getLogger("nexcanvas.db")

_settings = get_settings()
_settings.data_dir.mkdir(parents=True, exist_ok=True)

#: How long a write waits for another one to finish. Every writer keeps its transactions short; this is the margin
#: for a slow disk, not a wait anybody should see.
BUSY_SECONDS = 15

# No pool with an upper bound: with the default pool the sixteenth concurrent request would block the event
# loop waiting for a connection. Opening a SQLite connection costs a fraction of a millisecond.
engine = create_engine(
    f"sqlite:///{_settings.database_path}",
    connect_args={"check_same_thread": False, "timeout": BUSY_SECONDS},
    poolclass=NullPool,
    # A failed statement names its values in the exception, and exceptions reach the log: never note texts or hashes.
    hide_parameters=True,
)


@event.listens_for(engine, "connect")
def _pragmas(dbapi_connection: Any, _record: Any) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute(f"PRAGMA busy_timeout={BUSY_SECONDS * 1000}")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.close()
    # SQLite's own lower() and LIKE fold only ASCII: "Ä" never met "ä". This folds like ``paths.fold``.
    dbapi_connection.create_function("nx_fold", 1, _fold, deterministic=True)
    dbapi_connection.create_function("nx_sort", 1, _sort, deterministic=True)


def _fold(value: Any) -> str | None:
    return None if value is None else unicodedata.normalize("NFC", str(value)).casefold()


#: A run of digits, compared by its value.
_DIGITS = re.compile(r"\d+")


def sort_key(value: str) -> str:
    """A text as a reader sorts it: case and accents only break ties (`Ärger` with the A, not after `Zodiac`), and
    numbers as numbers (`Topic 2` before `Topic 10`, review P4.15)."""
    folded = unicodedata.normalize("NFKD", value.casefold())
    plain = "".join(char for char in folded if not unicodedata.combining(char)).replace("ß", "ss")
    natural = _DIGITS.sub(lambda found: found.group().zfill(20), plain)
    return f"{natural}\x00{value.casefold()}"


def _sort(value: Any) -> str | None:
    return None if value is None else sort_key(str(value))


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

# Every commit that can take a session or a right makes the open board connections look again (``services/live.py``).
from .services import live as _live  # noqa: E402

_live.watch(SessionLocal)


def get_db() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session


def init_db() -> None:
    Base.metadata.create_all(engine)
    added = _add_missing_columns()
    # create_all makes the indexes of new tables only; one added to an existing table comes here.
    for table in Base.metadata.sorted_tables:
        for table_index in table.indexes:
            table_index.create(engine, checkfirst=True)
    # The columns added at this start, and those of a start that stopped before their migrations ran (``OWED``).
    owed = sorted(set(added) | set(_owed()))
    # What the shared account module needs of a database of an older version (only adding).
    from .services import konten_wanderung

    konten_wanderung.run(engine, added=owed)
    if owed:
        with engine.begin() as connection:
            connection.execute(text("DELETE FROM settings WHERE key = :key"), {"key": OWED})
    # The rights by the names of the shared module teilen (0.11.0): ``write`` is ``edit``.
    rename_rights(engine, backup=True)
    # No teams since 0.12.0: whoever had a right through a team has it as a share of its own.
    move_team_rights(engine, backup=True)
    # Their tables go since 0.13.0, right after the move (decided 02.12.2026).
    drop_team_tables(engine, backup=True)


#: Where a right in a space is kept, as (table, column): the people's rights, the teams' rights (unread since 0.12.0,
#: gone since 0.13.0, still there in a database of before), the invitations into a space, the notices under "New" that
#: name a right.
RIGHT_COLUMNS = (("memberships", "role"), ("team_grants", "role"), ("invites", "space_role"), ("space_notices", "role"))


def rename_rights(target: Any, *, backup: bool = False) -> int:
    """The middle right of a space is ``edit`` since 0.11.0 (the names of the shared module teilen), ``write`` before.
    Turns every row of before, once; a second start finds none. Returns how many rows changed.

    With ``backup`` (the start) a backup comes first when there is something to turn and this start made none yet
    (``main._backup_before_update`` makes one when the version changes): the way back to 0.10.0, which knows only
    ``write``. Team rights are turned too, so no right of a team is lost or read as an unknown one."""
    if backup:
        with target.connect() as connection:
            known = set(inspect(connection).get_table_names())
            waiting = sum(
                int(connection.execute(text(f'SELECT COUNT(*) FROM "{table}" WHERE "{column}" = :old'),  # noqa: S608
                                       {"old": "write"}).scalar() or 0)
                for table, column in RIGHT_COLUMNS if table in known
            )
        from .services import backups

        if waiting and not backups.made_before_update:
            backups.create(kind=backups.UPDATE, note="before renaming the right write to edit")
            backups.made_before_update = True
    changed = 0
    with target.begin() as connection:
        known = set(inspect(connection).get_table_names())
        for table, column in RIGHT_COLUMNS:
            if table in known:
                # Table and column from RIGHT_COLUMNS above, never from outside.
                done = connection.execute(text(f'UPDATE "{table}" SET "{column}" = :new WHERE "{column}" = :old'),  # noqa: S608
                                          {"new": "edit", "old": "write"})
                changed += int(done.rowcount or 0)
    if changed:
        logger.info("Rights renamed write to edit rows=%s", changed)
    return changed


def move_team_rights(target: Any, *, backup: bool = False) -> int:
    """No teams since 0.12.0, as in every nex app: the right a person had through a team in a space becomes a share of
    its own (``memberships``), the higher of both as until 0.11.0. Nobody loses access, a manager through a team
    manages on as a person, and the dialog "Share" lists everybody who has access. Returns how many people got a share
    or a higher one.

    The tables of the teams stayed as they were in 0.12.0, never read again; since 0.13.0 ``drop_team_tables`` deletes
    them right after this. What was moved is written to ``moved_team_rights`` (the team's right and the own right
    before), so a later start moves nothing twice: a share the managers took back since stays taken back. Accounts
    that are blocked or deleted (30 days to come back) and spaces in the bin keep their rights as well, for their way
    back.

    With ``backup`` (the start) a backup comes first when there is something to move and this start made none yet:
    the way back to the database exactly as 0.11.0 left it."""
    from .models import SPACE_ROLES, Membership, MovedTeamRight, utcnow

    def rank(role: str | None) -> int:
        role = "edit" if role == "write" else role
        return SPACE_ROLES.index(role) if role in SPACE_ROLES else -1

    with target.connect() as connection:
        known = set(inspect(connection).get_table_names())
        if not {"team_grants", "team_members", "moved_team_rights"} <= known:
            return 0
        wanted: dict[tuple[int, int], str] = {}
        for space_id, account_id, role in connection.execute(text(
            "SELECT g.space_id, m.account_id, g.role FROM team_grants g "
            "JOIN team_members m ON m.team_id = g.team_id "
            "JOIN spaces s ON s.id = g.space_id JOIN accounts a ON a.id = m.account_id"
        )):
            if rank(role) < 0:
                continue
            key = (int(space_id), int(account_id))
            if rank(role) > rank(wanted.get(key)):
                wanted[key] = SPACE_ROLES[rank(role)]
        moved = {(int(space_id), int(account_id)): role for space_id, account_id, role in connection.execute(text(
            "SELECT space_id, account_id, role FROM moved_team_rights"))}
    todo = {key: role for key, role in wanted.items() if rank(role) > rank(moved.get(key))}
    if not todo:
        return 0
    if backup:
        from .services import backups

        if not backups.made_before_update:
            backups.create(kind=backups.UPDATE, note="before moving the rights of teams to people")
            backups.made_before_update = True
    given = 0
    with Session(target) as db:
        for (space_id, account_id), role in sorted(todo.items()):
            membership = db.get(Membership, (space_id, account_id))
            before = membership.role if membership is not None else None
            if membership is None:
                db.add(Membership(space_id=space_id, account_id=account_id, role=role))
                given += 1
            elif rank(role) > rank(membership.role):
                membership.role = role
                given += 1
            record = db.get(MovedTeamRight, (space_id, account_id))
            if record is None:
                db.add(MovedTeamRight(space_id=space_id, account_id=account_id, role=role, before=before))
            else:
                # Moved before at a lower right: the right before the first move stays the one written.
                record.role = role
                record.moved_at = utcnow()
        db.commit()
    logger.info("Team rights moved to people pairs=%s given=%s", len(todo), given)
    return given


#: The tables of the teams, in the order they can go (the rights and members point at the teams).
TEAM_TABLES = ("team_grants", "team_members", "teams")


def drop_team_tables(target: Any, *, backup: bool = False) -> list[str]:
    """The tables of the teams go for good since 0.13.0 (decided 02.12.2026). 0.12.0 kept them unread as the way back
    to 0.11.0, which was never released; 0.12.0 itself never reads them, so it starts on the database without them.
    The start calls this right after ``move_team_rights``: whatever a team gave is a person's share by then, also for a
    database that comes straight from 0.10.0 or 0.11.0. ``moved_team_rights`` stays, it says what happened.

    With ``backup`` (the start) a backup comes first when there is a table to drop and this start made none yet: the
    way back to the teams. Returns the tables dropped; a second start finds none."""
    with target.connect() as connection:
        known = set(inspect(connection).get_table_names())
    there = [table for table in TEAM_TABLES if table in known]
    if not there:
        return []
    if backup:
        from .services import backups

        if not backups.made_before_update:
            backups.create(kind=backups.UPDATE, note="before deleting the tables of the teams")
            backups.made_before_update = True
    with target.begin() as connection:
        for table in there:
            # Table names from TEAM_TABLES above, never from outside.
            connection.exec_driver_sql(f'DROP TABLE "{table}"')
    logger.info("Tables of the teams deleted tables=%s", ",".join(there))
    return there


#: The setting that names the columns (``table.column``) whose one-time migrations have not run yet: written in one
#: transaction with the columns, removed once the migrations ran. A start that stops in between (a failed index, a
#: container stopped) runs them at the next start, whose ``added`` is empty by then.
OWED = "migrations_owed"


def _owed() -> list[str]:
    if not inspect(engine).has_table("settings"):
        return []
    with engine.connect() as connection:
        raw = connection.execute(text("SELECT value FROM settings WHERE key = :key"), {"key": OWED}).scalar()
    try:
        found = json.loads(raw) if isinstance(raw, str) else raw
    except ValueError:
        return []
    return [str(name) for name in found] if isinstance(found, list) else []


def _sql_literal(value: Any) -> str:
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, int | float):
        return str(value)
    if isinstance(value, Enum):
        value = value.value
    return "'" + str(value).replace("'", "''") + "'"


def _add_missing_columns() -> list[str]:
    """Adds the columns a newer version brings, with their defaults; answers which (``table.column``), so that a
    migration that belongs to a column runs exactly once, at the start that made it."""
    inspector = inspect(engine)
    missing = [
        column
        for table in Base.metadata.sorted_tables
        if inspector.has_table(table.name)
        for column in table.columns
        if column.name not in {existing["name"] for existing in inspector.get_columns(table.name)}
    ]
    if missing:
        # A schema change is the moment a backup is worth most: the way back if the new version goes wrong. A new
        # version made one already at this start (``main._backup_before_update``).
        from .services import backups

        if not backups.made_before_update:
            backups.create(kind=backups.UPDATE, note="before adding columns")
    added: list[str] = []
    with engine.begin() as connection:
        if missing and inspector.has_table("settings"):
            # First, so the transaction starts here (pysqlite opens it before a write, not before ALTER TABLE): the
            # columns and the note of their migrations owed are kept together or not at all.
            owed = sorted({f"{column.table.name}.{column.name}" for column in missing} | set(_owed()))
            connection.execute(text("DELETE FROM settings WHERE key = :key"), {"key": OWED})
            connection.execute(text("INSERT INTO settings (key, value) VALUES (:key, :value)"),
                               {"key": OWED, "value": json.dumps(owed)})
        for table in Base.metadata.sorted_tables:
            existing = {column["name"] for column in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing:
                    continue
                default = None
                if column.default is not None and not callable(column.default.arg):
                    default = column.default.arg
                if not column.nullable and default is None:
                    raise RuntimeError(
                        f"Column {table.name}.{column.name} is required but has no default. "
                        "Give it a default before starting."
                    )
                column_type = column.type.compile(dialect=engine.dialect)
                statement = f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {column_type}'
                if default is not None:
                    statement += f" DEFAULT {_sql_literal(default)}"
                connection.execute(text(statement))
                logger.info("Added column name=%s", f"{table.name}.{column.name}")
                added.append(f"{table.name}.{column.name}")
    return added
