"""Backups of the whole of nexcanvas, from the shared module ``sicherung`` (``app/vendor/nexsicherung``,
bauplaene/sicherung 1.0.5). What goes into an archive and how it comes back is nexcanvas' own
(``services/backup_hooks.py``: the database with the live changes of open boards, the media files, the key); the module
runs the rest: names, list, schedule (off, every night, every week, every month at a time of day), keeping the newest
automatic copies, upload, download, the check before a restore, the copy of the current state before it, staging and
the swap at the next start.

This file keeps the names the rest of nexcanvas calls (``from app.services import backups``).
"""

from __future__ import annotations

import re

from ..vendor.nexsicherung import AUTOMATIC_KINDS, MANUAL, SCHEDULED, UPDATE, archives, plan, restore, space
from ..vendor.nexsicherung.errors import BackupError
from . import backup_hooks
from .backup_hooks import DATABASE_ENTRY, MANIFEST, MEDIA_NAME, MEDIA_PREFIX, SECRET_ENTRY, media_root

__all__ = [
    "AUTOMATIC_KINDS", "DATABASE_ENTRY", "MANIFEST", "MANUAL", "MEDIA_NAME", "MEDIA_PREFIX", "NAME", "SCHEDULED",
    "SECRET_ENTRY", "UPDATE", "BackupError", "apply_pending", "check", "configure", "create", "entries", "folder",
    "media_root", "path_of", "pending_folder", "prune", "receive", "remove", "report_failed_restore", "restart_soon",
    "run_forever", "stage_restore", "temporary_upload", "tidy_at_start", "warn_at_start",
]

#: The names of nexcanvas' archives as 0.10.0 knew them: the module makes the same (``nexcanvas-<UTC stamp>.zip``,
#: ``-2`` …, ``-upload``), so every archive of before is one of its own.
NAME = re.compile(r"^nexcanvas-\d{4}-\d{2}-\d{2}-\d{6}(-\d+)?(-upload)?\.zip$")

configure = backup_hooks.configure
create = archives.create
entries = archives.entries
folder = archives.folder
path_of = archives.path_of
prune = archives.prune
receive = archives.receive
temporary_upload = archives.temporary_upload
tidy_at_start = archives.tidy_at_start
remove = archives.remove
check = restore.check
stage_restore = restore.stage_restore
restart_soon = restore.restart_soon
apply_pending = restore.apply_pending
pending_folder = restore.pending_folder
report_failed_restore = restore.report_failed_restore
run_forever = plan.run_forever
warn_at_start = space.warn_at_start

#: A backup "before an update" was made at this start (``main._backup_before_update``): the schema change that follows
#: needs no second one (``db._add_missing_columns``).
made_before_update = False

configure()
