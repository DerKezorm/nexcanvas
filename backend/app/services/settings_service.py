"""Operator settings in the database, with defaults."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import Setting
from ..vendor.nexoidc import flow

DEFAULTS: dict[str, Any] = {
    "log_mode": "normal",
    "log_mode_until": None,
    #: off | daily | weekly. Daily in the night unless the operator decides otherwise.
    "backup_schedule": "daily",
    "backup_keep": 7,
    #: The time of day of a scheduled backup (module sicherung); the night's hours of before began at 03:00.
    "backup_time": "03:00",
    #: Largest single photo or file on a board, in MB; never above ``NEXCANVAS_UPLOAD_MAX_MB``.
    "upload_max_mb": 50,
    #: Remove the place and the device from photos and videos on upload.
    "strip_location": True,
    #: The address people use to reach nexcanvas: invitation and share links, the OIDC redirect. Empty means
    #: ``NEXCANVAS_PUBLIC_URL``, and without that the request's own.
    "public_url": "",
    #: Members may sign in with a password. The operator always may: the emergency exit when OIDC fails.
    "password_login": True,
    #: Every account needs a second factor; until it has one, it reaches only its account page. An account without a
    #: password adds a passkey; spared are a sign-in at a provider trusted with the second factor and an account
    #: without a password where no passkey can be added here (konten 1.4.0, ``common.factor_spared``).
    "two_factor_required": False,
    #: The single OIDC provider before the provider list (``oidc_providers``): read once by the migration
    #: (``services/oidc_store.migrate_settings``) and left for one version as the way back, then gone.
    "oidc_issuer": "",
    "oidc_client_id": "",
    "oidc_client_secret_enc": "",
    "oidc_provider_name": "",
    "oidc_auto_create": False,
    #: What the way back to 0.3 said when this version last wrote it (``services/oidc_store.mirror_way_back``): sums
    #: only. At the next start the difference to what stands there now is what 0.3 changed.
    "oidc_legacy_fingerprint": None,
    #: The issuer 0.3 knows, or "-" (closed): with the entry ``oidc`` it decides what the way back shows (module
    #: ``migrate.way_back``, ``services/oidc_store.ANCHOR``).
    "oidc_legacy_anchor": None,
    #: The settings above were looked at once and, where there was a provider, became the entry ``oidc``.
    "oidc_list_migrated": False,
    #: Public read-only pages of boards: a way out, closed until the operator opens it.
    "shares_allowed": False,
    #: Tokens for programs such as n8n or nexdeck (``/api/v1``): closed until the operator opens it.
    "api_tokens_allowed": False,
    #: AI programs over MCP (``/api/mcp``, module mcp): off on every installation until the operator opens it (MCP
    #: decision 5; nexcanvas had no MCP before). The module's settings beside it: whether programs may connect by
    #: OAuth, the highest level and the blocked tools (``None``: the module's defaults).
    "mcp_enabled": False,
    "mcp_programs": None,
    "mcp_max_level": None,
    "mcp_blocked_tools": None,
    #: "Aus Immich" (module immich): off on a new server, and the one address of the Immich every account connects to
    #: ("" while none is named).
    "immich_allowed": False,
    "immich_address": "",
    #: The other nex apps of the own network (``10.…``, ``192.168.…``) may be asked over a connection (module
    #: verbinden, the tick in "Andere nex-Apps"); off on every server until the operator ticks it.
    "connections_local_network": False,
    #: Ask GitHub once a day whether a newer nexcanvas is out (services/updates). Only the question goes out, so on.
    "update_check": True,
    #: Invitation mail: without a host nothing is sent, the link to copy is enough.
    "smtp_host": "",
    "smtp_port": 587,
    #: starttls | tls | none
    "smtp_security": "starttls",
    "smtp_user": "",
    "smtp_password_enc": "",
    "smtp_from": "",
    #: The name the system mail goes out under; empty: "nexcanvas" (the shared post module).
    "smtp_sender_name": "",
    #: The last mail that went out, the last error and when (the operator's mail card; the shared post module).
    "mail_last_ok_at": "",
    "mail_last_error": "",
    "mail_last_error_at": "",
    #: "Passkeys allowed" (the shared account module): sign in with a fingerprint, face or the device's PIN.
    "passkeys_allowed": True,
    #: The version that last started on this data (``main._remember_version``); empty on data from before 0.11.0. A
    #: start of another version makes a backup first (``main._backup_before_update``, FRAGEN B9, as nexnotes).
    "running_version": "",
}


def get(db: Session, key: str) -> Any:
    row = db.get(Setting, key)
    if row is None:
        return DEFAULTS.get(key)
    return row.value


def get_all(db: Session) -> dict[str, Any]:
    values = dict(DEFAULTS)
    for row in db.scalars(select(Setting)):
        values[row.key] = row.value
    return values


def save(db: Session, changes: dict[str, Any], *, commit: bool = True) -> None:
    for key, value in changes.items():
        if key not in DEFAULTS:
            raise KeyError(key)
        row = db.get(Setting, key)
        if row is None:
            db.add(Setting(key=key, value=value))
        else:
            row.value = value
    if commit:
        db.commit()
    else:
        db.flush()


def normalize_public_url(value: str) -> str:
    """``scheme://host[:port]`` and nothing else, or empty. ``ValueError`` for anything people could not type into
    a browser: no other schemes, no credentials, no path, no query, nothing the shared sign-in module refuses."""
    text = value.strip()
    if not text:
        return ""
    parts = urlsplit(text)
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        raise ValueError("scheme or host")
    if parts.username or parts.password or parts.query or parts.fragment or parts.path not in ("", "/"):
        raise ValueError("path, query or credentials")
    try:
        parts.port  # noqa: B018 - raises ValueError when the port is not a number
    except ValueError as exc:
        raise ValueError("port") from exc
    # Never more than the sign-in module takes (the host's letters, at most 199 characters): what it refuses is no
    # address here either, or the authentik card and the sign-in would disagree about it.
    return flow.clean_public_url(f"{parts.scheme.lower()}://{parts.netloc}")


def public_url(db: Session) -> str:
    """The public address without a trailing slash: the setting, otherwise the environment, otherwise empty."""
    stored = str(get(db, "public_url") or "").strip().rstrip("/")
    return stored or get_settings().public_url.strip().rstrip("/")


def upload_max_mb(db: Session) -> int:
    """The largest upload in MB: the operator's setting, never above what the environment allows."""
    return max(1, min(int(get(db, "upload_max_mb") or 1), get_settings().upload_max_mb))
