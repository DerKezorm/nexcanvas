"""Logging, from the shared module ``log`` (``app/vendor/nexlog``, bauplaene/log 1.0.0).

nexcanvas writes its log to ``data/logs/nexcanvas.log``. The file rolls over at a size limit, three older files are
kept, and files older than 14 days are deleted. Four levels (``quiet``, ``normal``, ``detailed``, ``trace``); the two
deep ones switch themselves off; ``NEXCANVAS_LOG_LEVEL`` overrides the stored level. All of it lives in the module now;
this file only tells it what is nexcanvas' own and keeps the names every caller used (``from app.services import
logs``).

Messages are English on purpose: log lines end up in bug reports and web searches. ``tests/test_log_language.py``
keeps that rule.

⚠️ What never goes into the log, at any level: the content of a board, a picture or a PDF, search terms, passwords,
tokens, keys, session identifiers. Paths, sizes, counts, accounts and results do. ``tests/test_log_secrets.py`` scans
the code for the obvious mistakes; the module's blacking out is the net below that rule.
"""

from __future__ import annotations

from pathlib import Path

from .. import private
from ..config import get_settings
from ..vendor import nexlog

# The names of the module, as nexcanvas' callers know them.
from ..vendor.nexlog import *

#: The prefixes of nexcanvas' own keys (the API tokens, and the calendar-like keys of 0.10.0 the log blacked out as
#: ``nx[aclr]_``), the MCP keys, refresh tokens and codes of the module mcp (``nxm_``, ``nxmr_``, ``nxmc_``), and the
#: tokens of a connection with another nex app (module verbinden: ``ncv_``, ``ncvr_``, ``ncvc_``): what follows them
#: never reaches the log.
KEY_PREFIXES = ("nxa_", "nxc_", "nxl_", "nxr_", "nxm_", "nxmr_", "nxmc_", "ncv_", "ncvr_", "ncvc_")
#: Tokens that stand in an address without a prefix of their own, besides the module's (``/invite/``, ``/public/``,
#: ``/s/``, ``/oauth/authorize/`` …): as 0.10.0 blacked them out.
TOKEN_PATHS = ("invite", "public", "s", "oauth/authorize")
#: Values of the address nexcanvas 0.10.0 blacked out, besides the module's.
QUERY_KEYS = ("access_token", "token", "key", "code", "state", "code_challenge", "code_verifier")
#: Libraries that would otherwise log every request (0.10.0's list; the module adds its own).
NOISY = ("watchfiles", "multipart")


def configure(log_dir: Path | None = None) -> None:
    """What the module needs of nexcanvas: its name, folder, environment variable and rules. Done once on import, so
    every caller (the start, the tests) finds it configured. ``log_dir``: another folder (the contract tests)."""
    nexlog.configure(
        nexlog.AppConfig(
            app_name="nexcanvas",
            log_dir=log_dir if log_dir is not None else (lambda: get_settings().data_dir / "logs"),
            env_level=lambda: get_settings().log_level or "",
            key_prefixes=KEY_PREFIXES,
            token_paths=TOKEN_PATHS,
            query_keys=QUERY_KEYS,
            noisy_loggers=NOISY,
            tighten=private.tighten,
        )
    )


configure()
