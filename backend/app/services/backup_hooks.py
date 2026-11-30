"""What goes into a backup of nexcanvas and how it comes back: the hooks of the shared module ``sicherung``
(``app/vendor/nexsicherung``, bauplaene/sicherung 1.0.5). The module runs everything around them (names, list,
schedule, keeping, upload, download, the copy before a restore, staging and the start).

The archive keeps nexcanvas' format of 0.10.0, so every backup made before the module stays readable and restorable:

* ``nexcanvas-backup.json`` (the manifest, written last), ``database/nexcanvas.db`` (through SQLite's backup API, never
  as a file: it runs in WAL mode), ``secret.key``, and every photo and file of the boards under ``media/``;
* the live documents are in the database: every change of an open board is stored at once (``board_updates``) and
  folded into the board at the next start after a restore (``boards.fold_leftovers``), so a backup holds what an open
  board shows at that moment;
* the manifest lists every media file with its size and sha256, so the check before a restore tells a damaged archive
  from a good one and says what a restore would change in the media folder;
* a restore swaps the media folder as a whole, then the database and the key, and ends every session.

The archive is not encrypted: it lies in the data folder next to the database it copies. Downloading it asks for the
operator's password once more (the module).
"""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import sqlite3
import time
import zipfile
from pathlib import Path
from typing import Any

from .. import private
from ..config import get_settings
from ..vendor import nexsicherung
from ..vendor.nexsicherung import Checked, Described, Part, Schedule, tools
from ..vendor.nexsicherung.errors import BackupError
from . import settings_service

logger = logging.getLogger("nexcanvas.backups")

MANIFEST = "nexcanvas-backup.json"
DATABASE_ENTRY = "database/nexcanvas.db"
MEDIA_PREFIX = "media/"
#: The key the server encrypts its own secrets with (OIDC client secret, mail password, second factors): without it a
#: restore on another machine would bring those back unreadable.
SECRET_ENTRY = "secret.key"
#: Media files are named by their id, a smaller copy of a photo by its id and ``.p`` (``services/media_store.py``).
#: Nothing else is packed or unpacked.
MEDIA_NAME = re.compile(r"^[A-Za-z0-9_-]{8,40}(\.p)?$")
MEDIA = "media"
#: Limits of what a check or a restore unpacks: the database and each media file (the size in an archive may lie).
DATABASE_MAX = 64 * 1024**3
MEMBER_MAX = 64 * 1024**3

#: The schedule as nexcanvas kept it before the module (``backup_schedule``, ``backup_keep``; their defaults in
#: ``settings_service.DEFAULTS``), with the time of day the module adds (``backup_time``): the night's hours nexcanvas
#: used before (3 to 6) begin at 03:00.
DEFAULT_EVERY = "daily"
DEFAULT_TIME = "03:00"
DEFAULT_KEEP = 7

#: What a damaged member raises while it unpacks: the module's list (with zlib's own error).
DAMAGE = tools.DAMAGE


def media_root() -> Path:
    path = get_settings().media_dir
    assert path is not None
    return path


def media_files(root: Path) -> list[tuple[str, Path]]:
    """Every media file, by name; nothing else that may lie there (temporary files of an upload, links)."""
    if not root.is_dir():
        return []
    return sorted(
        (entry.name, entry) for entry in root.iterdir()
        if MEDIA_NAME.match(entry.name) and entry.is_file() and not entry.is_symlink()
    )


def _manifest(archive: zipfile.ZipFile) -> dict[str, Any]:
    try:
        raw = json.loads(tools.read_small(archive, MANIFEST, limit=64 * 1024 * 1024).decode("utf-8"))
    except (KeyError, ValueError, *DAMAGE) as exc:
        raise BackupError("backup_invalid", "the archive has no readable manifest") from exc
    if not isinstance(raw, dict) or not isinstance(raw.get("media", {}), dict):
        raise BackupError("backup_invalid", "the manifest has the wrong shape")
    return raw


def _boards_in(database: Path) -> int:
    connection = sqlite3.connect(database)
    try:
        return int(connection.execute("SELECT count(*) FROM boards WHERE deleted_at IS NULL").fetchone()[0])
    except sqlite3.DatabaseError:
        return 0
    finally:
        connection.close()


def write_archive(target: Path, manifest: dict[str, Any]) -> dict[str, Any]:
    """The archive as nexcanvas 0.10.0 made it and as ``pack`` makes it now: the database through the backup API (its
    stored live changes with it), the key, every media file with its size and hash, the manifest last (an archive
    without it is recognisably incomplete). Returns the manifest written."""
    settings = get_settings()
    database = target.with_name(target.name + ".db")
    try:
        private.new_file(database)
        tools.copy_database(settings.database_path, database)
        manifest = {**manifest, "boards": _boards_in(database), "files": 0, "bytes": 0, "media": {}}
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
            archive.write(database, DATABASE_ENTRY)
            key = settings.data_dir / "secret.key"
            if key.is_file():
                archive.write(key, SECRET_ENTRY)
            for rel, full in media_files(media_root()):
                try:
                    size = full.stat().st_size
                    # Photos and PDFs are packed already; deflating them again only costs time.
                    archive.write(full, MEDIA_PREFIX + rel, compress_type=zipfile.ZIP_STORED)
                    manifest["media"][rel] = [size, tools.sha256_file(full)]
                except OSError as exc:
                    logger.warning("A file could not be backed up and was left out: %s", exc.strerror)
                    continue
                manifest["files"] += 1
                manifest["bytes"] += size
            archive.writestr(MANIFEST, json.dumps(manifest, ensure_ascii=False))
    finally:
        database.unlink(missing_ok=True)
    logger.info("Backup written kind=%s boards=%s files=%s bytes=%s", manifest.get("kind"), manifest["boards"],
                manifest["files"], manifest["bytes"])
    return manifest


def _end_restored_sessions(database: Path) -> None:
    """Sign-ins stored in the backup would come back to life, even ones ended since: everybody signs in anew."""
    connection = sqlite3.connect(database)
    try:
        if connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='auth_sessions'").fetchone():
            connection.execute("DELETE FROM auth_sessions")
            connection.commit()
    finally:
        connection.close()


def _size_of(root: Path, deadline: float) -> tuple[int, bool]:
    """The bytes under ``root`` (links not followed), and whether counting finished before ``deadline``."""
    total = 0
    for directory, subdirs, files in os.walk(root, followlinks=False):
        if time.monotonic() > deadline:
            return total, False
        subdirs[:] = [name for name in subdirs if not os.path.islink(os.path.join(directory, name))]
        for name in files:
            try:
                total += os.lstat(os.path.join(directory, name)).st_size
            except OSError:
                continue
    return total, True


class NexcanvasHooks(nexsicherung.AppHooks):
    # --- What goes in

    def pack(self, target: Path, *, kind: str, note: str, created: str) -> None:
        from .. import __version__

        write_archive(target, {"version": __version__, "created": created, "kind": kind, "note": note})

    def describe(self, path: Path) -> Described:
        try:
            with zipfile.ZipFile(path) as archive:
                manifest = _manifest(archive)
                if DATABASE_ENTRY not in archive.namelist():
                    raise BackupError("backup_invalid", "the archive holds no database")
        except zipfile.BadZipFile as exc:
            raise BackupError("backup_invalid", "not a ZIP archive") from exc
        return Described(
            created=str(manifest.get("created") or "") or None, kind=str(manifest.get("kind") or "manual"),
            note=str(manifest.get("note") or ""), version=str(manifest.get("version") or ""),
            facts={"boards": int(manifest.get("boards") or 0), "files": int(manifest.get("files") or 0)},
        )

    def check(self, path: Path, *, viewer: Any = None, archive_password: str | None = None) -> Checked:
        """The trial run: is the archive whole, and what would a restore change in the media folder?"""
        scratch = nexsicherung.archives.scratch("check")
        try:
            with zipfile.ZipFile(path) as archive:
                manifest = _manifest(archive)
                media: dict[str, list[Any]] = manifest.get("media", {})
                members = {info.filename: info for info in archive.infolist()}
                try:
                    database_ok = DATABASE_ENTRY in members and tools.read_database(
                        archive, DATABASE_ENTRY, scratch, limit=DATABASE_MAX)
                except (BackupError, *DAMAGE):
                    database_ok = False
                if not database_ok:
                    logger.warning("The database in the backup is damaged or could not be read name=%s", path.name)
                damaged: list[str] = []
                for rel, value in media.items():
                    member = members.get(MEDIA_PREFIX + rel)
                    if member is None or tools.safe_member(member.filename, MEDIA_PREFIX, MEDIA_NAME) != rel \
                            or member.file_size != value[0]:
                        damaged.append(rel)
                        continue
                    try:
                        if tools.sha256_member(archive, member, limit=MEMBER_MAX) != (value[0], value[1]):
                            damaged.append(rel)
                    except (BackupError, *DAMAGE):
                        damaged.append(rel)
                damaged += [name for name, info in members.items() if not info.is_dir()
                            and name not in (MANIFEST, DATABASE_ENTRY, SECRET_ENTRY)
                            and tools.safe_member(name, MEDIA_PREFIX, MEDIA_NAME) not in media]
        except zipfile.BadZipFile as exc:
            raise BackupError("backup_invalid", "not a ZIP archive") from exc
        finally:
            try:
                scratch.unlink(missing_ok=True)
            except OSError:
                # Still held for a moment: a hidden name the module tidies away later.
                pass
        current = dict(media_files(media_root()))
        details = {
            "would_add": sum(1 for rel in media if rel not in current),
            "would_change": sum(1 for rel, full in current.items() if rel in media
                                and (full.stat().st_size != media[rel][0]
                                     or tools.sha256_file(full) != media[rel][1])),
            "would_remove": sum(1 for rel in current if rel not in media),
        }
        return Checked(database_ok=database_ok, files_ok=not damaged, damaged=sorted(damaged)[:20], details=details)

    # --- How it comes back, at the next start

    def unpack(self, path: Path, pending: Path, *, archive_password: str | None = None) -> None:
        with zipfile.ZipFile(path) as archive:
            manifest = _manifest(archive)
            tools.extract(archive, DATABASE_ENTRY, pending / "nexcanvas.db", limit=DATABASE_MAX)
            if SECRET_ENTRY in archive.namelist():
                (pending / "secret.key").write_bytes(tools.read_small(archive, SECRET_ENTRY, limit=4096))
            (pending / MEDIA).mkdir()
            for rel in manifest.get("media", {}):
                if not MEDIA_NAME.fullmatch(rel):
                    raise BackupError("backup_damaged", "a file name leaves its folder")
                tools.extract(archive, MEDIA_PREFIX + rel, pending / MEDIA / rel, limit=MEMBER_MAX)

    def tidy(self) -> None:
        """At every start: what an earlier restore set aside (as 0.10.0's ``apply_pending`` did first). What a
        stopped backup left behind the module clears itself (``archives.tidy_at_start``)."""
        root = media_root()
        if not root.parent.is_dir():
            return
        for leftover in root.parent.glob(f"{root.name}.replaced-*"):
            if leftover.is_dir() and not leftover.is_symlink() and not tools.remove_tree(leftover):
                logger.warning("A folder set aside by a restore could not be removed yet name=%s", leftover.name)

    def apply(self, pending: Path) -> None:
        """The media folder belongs to nexcanvas alone: it is swapped as a whole, the old one set aside until the end;
        then the database (its WAL left behind would be read into the restored one) and the key. All or nothing: on a
        failure the media, the database and the key from before are put back."""
        settings = get_settings()
        root = media_root()
        target = settings.database_path
        key = settings.data_dir / "secret.key"
        stamp = time.time_ns()
        aside = root.with_name(f"{root.name}.replaced-{stamp}")
        database_aside = target.with_name(f"{target.name}.replaced-{stamp}")
        key_aside = key.with_name(f"{key.name}.replaced-{stamp}")
        moved = database_moved = key_moved = False
        try:
            if root.exists():
                os.rename(root, aside)
                moved = True
            incoming = pending / MEDIA
            if incoming.is_dir():
                shutil.move(str(incoming), str(root))
            else:
                root.mkdir(parents=True)
            for suffix in ("-wal", "-shm", "-journal"):
                target.with_name(target.name + suffix).unlink(missing_ok=True)
            if target.exists():
                os.replace(target, database_aside)
                database_moved = True
            shutil.copyfile(pending / "nexcanvas.db", target)
            _end_restored_sessions(target)
            if (pending / "secret.key").is_file():
                if key.exists():
                    os.replace(key, key_aside)
                    key_moved = True
                shutil.copyfile(pending / "secret.key", key)
                private.tighten(key)
        except Exception:
            logger.exception("Restoring the backup failed, the previous state is put back")
            if moved:
                if root.exists():
                    tools.remove_tree(root)
                os.rename(aside, root)
            if database_moved:
                os.replace(database_aside, target)
            if key_moved:
                os.replace(key_aside, key)
            raise
        if database_moved:
            database_aside.unlink(missing_ok=True)
        if key_moved:
            key_aside.unlink(missing_ok=True)
        if moved:
            tools.remove_tree(aside)
        logger.info("Backup restored")

    # --- The schedule, under nexcanvas' own keys

    def load_schedule(self) -> Schedule:
        from ..db import SessionLocal

        with SessionLocal() as db:
            every = settings_service.get(db, "backup_schedule")
            at = settings_service.get(db, "backup_time")
            keep = settings_service.get(db, "backup_keep")
        return Schedule(
            every=every if every in nexsicherung.EVERY else DEFAULT_EVERY,
            time=at if isinstance(at, str) and nexsicherung.model.TIME.match(at) else DEFAULT_TIME,
            keep=keep if isinstance(keep, int) and nexsicherung.model.KEEP_MIN <= keep <= nexsicherung.model.KEEP_MAX
            else DEFAULT_KEEP,
        )

    def save_schedule(self, schedule: Schedule) -> None:
        from ..db import SessionLocal

        with SessionLocal() as db:
            settings_service.save(db, {"backup_schedule": schedule.every, "backup_time": schedule.time,
                                       "backup_keep": schedule.keep})

    # --- The storage card: the media folder may lie outside the data folder (NEXCANVAS_MEDIA_DIR)

    def parts(self) -> list[Part] | None:
        config = nexsicherung.current()
        root = media_root()
        found = nexsicherung.space.measure(config.data_dir, config.parts, config.database_names(), config.backups)
        if root.parent == config.data_dir:
            return found
        size, whole = _size_of(root, time.monotonic() + nexsicherung.space.COUNT_SECONDS)
        return [*found[:1], Part(MEDIA, size, "", whole), *found[1:]]

    def places(self) -> dict[str, Path]:
        return {MEDIA: media_root()}


def configure() -> NexcanvasHooks:
    """The module set up for nexcanvas: its folders, version and hooks. At the start, before ``apply_pending``; done on
    import too, so the tests find it configured."""
    from .. import __version__

    settings = get_settings()
    root = settings.media_dir
    hooks = NexcanvasHooks()
    nexsicherung.configure(nexsicherung.AppConfig(
        app_name="nexcanvas", data_dir=settings.data_dir, version=__version__, hooks=hooks,
        database_path=settings.database_path,
        # The media folder is a part of its own; outside the data folder ``parts`` measures it there.
        parts={MEDIA: (root.name,) if root is not None and root.parent == settings.data_dir else ()},
    ))
    return hooks
