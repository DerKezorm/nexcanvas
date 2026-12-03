"""Entry point: the FastAPI app, routers, background tasks, the built frontend."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import __version__, private
from .config import get_settings
from .db import SessionLocal, init_db
from .deps import require_operator, whats_new_viewer
from .errors import detail
from .middleware import ForwardedProtoMiddleware, GuardMiddleware, RequestContextMiddleware, unhandled_error
from .routers import (
    about,
    accounts,
    apitokens,
    auth,
    boards,
    connections,
    health,
    media,
    members,
    oidc,
    passkeys,
    resets,
    server_mail,
    server_signin,
    shapes,
    shares,
    spaces,
    templates,
    verbinden,
)
from .routers import avatars as avatars_router
from .routers import backups as backups_router
from .routers import immich as immich_router
from .routers import logs as logs_router
from .routers import mcp as mcp_router
from .routers import partners as partners_router
from .routers import settings as settings_router
from .routers import sharing as sharing_router
from .routers import totp as totp_router
from .routers import v1 as v1_router
from .security import HashingBusy, purge_sessions
from .services import (
    backups,
    cleanup,
    immich_store,
    locales,
    logs,
    oidc_store,
    post_store,
    settings_service,
    teilen_store,
    totp,
    updates,
)
from .services import boards as boards_service
from .services.konten_store import KontenStore
from .vendor import nexkonten, nexoidc, nexwasneu
from .vendor.nexkonten import factor as konten_factor
from .vendor.nexkonten import setup as konten_setup
from .vendor.nexsprachen import api as nexsprachen_api
from .vendor.nexwasneu import api as wasneu_api

logger = logging.getLogger("nexcanvas")

#: The operationIds of /api/locales in /api/openapi.json from before the module sprachen (E53); they stay.
LOCALES_OPERATION_IDS = {
    "list": "list_locales_api_locales_get",
    "read": "read_locale_api_locales__code__get",
    "upload": "upload_locale_api_locales__code__put",
    "remove": "delete_locale_api_locales__code__delete",
}

ROUTERS = [
    health, about, logs_router, auth, accounts, resets, passkeys, totp_router, oidc, members,
    settings_router, server_signin, server_mail, backups_router, avatars_router, spaces, boards,
    media, shares, shapes, templates, apitokens, connections, mcp_router, v1_router, verbinden, partners_router,
]


def _read_log_mode() -> tuple[str, datetime | None]:
    with SessionLocal() as db:
        mode = settings_service.get(db, "log_mode")
        raw = settings_service.get(db, "log_mode_until")
    until = datetime.fromisoformat(raw).astimezone(UTC) if raw else None
    return str(mode or logs.DEFAULT_MODE), until


def _write_log_mode(mode: str, until: datetime | None) -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"log_mode": mode, "log_mode_until": until.isoformat() if until else None})


async def _sweep_forever(stop: asyncio.Event) -> None:
    """Enrolments and sign-ins waiting for their second factor run out; what ran out goes from memory, ended
    sessions from the database once an hour (they stayed until someone showed them again)."""
    rounds = 0
    while not stop.is_set():
        totp.sweep()
        # System mail waiting in the outbox goes out (the shared post module), in a thread: SMTP blocks.
        try:
            await asyncio.to_thread(post_store.run_due)
        except Exception:
            logger.exception("Outbox round failed")
        if rounds % 5 == 0:
            # Revocations another nex app has not heard yet, tried again (module verbinden), in a thread: it asks out.
            try:
                await asyncio.to_thread(_retry_revocations)
            except Exception:
                logger.exception("Retrying revocations failed")
        if rounds % 60 == 0:
            with SessionLocal() as db:
                purge_sessions(db)
                # Accounts deleted more than 30 days ago go for good (the shared account module); names stay reserved.
                try:
                    nexkonten.manage.purge_due(KontenStore(db))
                except Exception:
                    logger.exception("Purging deleted accounts failed")
        rounds += 1
        try:
            await asyncio.wait_for(stop.wait(), 60)
        except TimeoutError:
            continue


def _retry_revocations() -> None:
    from .services.verbinden_store import CONFIG, VerbindenStore
    from .vendor import nexverbinden

    with SessionLocal() as db:
        nexverbinden.retry_waiting(VerbindenStore(db), CONFIG, datetime.now(UTC))


def _backup_before_update() -> None:
    """A new version starting on data of an older one: a backup first, the way back if the new version goes wrong
    (FRAGEN B9, as nexnotes). Data from before 0.11.0 knows no version yet and gets one too; a fresh data folder has
    nothing to keep."""
    from sqlalchemy import inspect

    from .db import engine

    if not inspect(engine).has_table("settings"):
        return
    with SessionLocal() as db:
        known = str(settings_service.get(db, "running_version") or "")
    if known == __version__:
        return
    before = known or "a version before 0.11.0"
    logger.info("nexcanvas %s starts on data of %s; a backup comes first", __version__, before)
    backups.create(kind=backups.UPDATE, note=f"before {__version__}")
    backups.made_before_update = True


def _remember_version() -> None:
    with SessionLocal() as db:
        if settings_service.get(db, "running_version") != __version__:
            settings_service.save(db, {"running_version": __version__})


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    logs.setup()
    # The shared backup module on this data folder (a test may have moved it since the import); what a stopped backup
    # left behind goes at once, a staged restore is swapped in before anything opens the database (sicherung 1.0.5).
    backups.configure()
    backups.tidy_at_start()
    backups.warn_at_start()
    backups.apply_pending()
    _backup_before_update()
    init_db()
    # A restore that failed at this start: the operator hears of it on the page (the old data runs on).
    backups.report_failed_restore()
    _remember_version()
    # The single sign-in provider of the settings becomes the entry "oidc" of the list, once (backup first).
    oidc_store.migrate_settings()
    # The TLS context of the calls to providers and authentik, read once here outside the event loop (vendor/nexoidc).
    await nexoidc.warm()
    private.tighten_all()
    logs.attach_store(_read_log_mode, _write_log_mode)
    logs.apply_stored_mode()
    settings = get_settings()
    for directory in (settings.media_dir, settings.locales_dir):
        if directory is not None:
            directory.mkdir(parents=True, exist_ok=True)
    # What a stopped upload of a language left behind goes (module sprachen, E52).
    locales.tidy_at_start()
    # The update check on this data (module updates); no bell, no devices: no look in the background (U19).
    updates.configure()
    with SessionLocal() as db:
        folded = boards_service.fold_leftovers(db)
    if folded:
        logger.info("Boards folded after the last stop count=%s", folded)
    added = locales.available()
    if added:
        logger.info("Languages added by the operator: %s", ", ".join(locale.code for locale in added))
    stop = asyncio.Event()
    tasks: list[asyncio.Task[None]] = []
    settings.resolved_secret_key()
    if not settings.disable_background:
        tasks.append(asyncio.create_task(logs.run_forever(stop)))
        tasks.append(asyncio.create_task(backups.run_forever(stop)))
        tasks.append(asyncio.create_task(cleanup.run_forever(stop)))
        tasks.append(asyncio.create_task(_sweep_forever(stop)))
    logger.info("nexcanvas %s started", __version__)
    with SessionLocal() as db:
        konten_setup.announce_setup(KontenStore(db))
    # NEXCANVAS_SECOND_FACTOR_OFF: a warning in the log while the emergency hammer holds.
    konten_factor.announce_switched_off()
    try:
        yield
    finally:
        stop.set()
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        logger.info("nexcanvas stopped")


app = FastAPI(
    title="nexcanvas",
    version=__version__,
    lifespan=lifespan,
    docs_url="/api/docs" if get_settings().api_docs else None,
    openapi_url="/api/openapi.json" if get_settings().api_docs else None,
    redoc_url=None,
)
# Added last, runs first: the request id and headers wrap everything, the guard sits inside it.
app.add_middleware(GuardMiddleware)
app.add_middleware(RequestContextMiddleware)
# Outermost: the scheme a trusted proxy reports is known before anything looks at the request.
app.add_middleware(ForwardedProtoMiddleware)


@app.exception_handler(RequestValidationError)
async def _validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    fields = [".".join(str(part) for part in error.get("loc", ()) if part != "body") for error in exc.errors()]
    return JSONResponse(
        status_code=422, content={"detail": detail("invalid_input", "The input is not valid.", fields=fields)}
    )


@app.exception_handler(OverflowError)
async def _too_large_a_number(_request: Request, _exc: OverflowError) -> JSONResponse:
    # A number past what SQLite holds (an id like 99999999999999999999 in the address): not a fault of the server.
    return JSONResponse(status_code=422, content={"detail": detail("invalid_input", "The input is not valid.")})


@app.exception_handler(HashingBusy)
async def _hashing_busy(_request: Request, _exc: HashingBusy) -> JSONResponse:
    # Every slot for checking a password stayed taken for 15 s: many sign-ins at once, as in a flood of guesses.
    return JSONResponse(status_code=503, headers={"Retry-After": "5"},
                        content={"detail": detail("busy", "The server is busy. Try again in a moment.")})


@app.exception_handler(UnicodeEncodeError)
async def _not_unicode(_request: Request, _exc: UnicodeEncodeError) -> JSONResponse:
    # JSON may carry a lone surrogate ("\ud800"); no file name, path or database text can hold it.
    return JSONResponse(status_code=422, content={"detail": detail("invalid_input", "The input is not valid.")})


@app.exception_handler(StarletteHTTPException)
async def _plain_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    # FastAPI's own 400 for a body that is not JSON carries only a text; give it a code like every other answer.
    if exc.status_code == 400 and isinstance(exc.detail, str):
        return JSONResponse(status_code=400, content={"detail": detail("invalid_input", "The input is not valid.")})
    # A file under /assets/ that is not there (an old page after an update), or a path no route knows: the same
    # answer as every other "not found", not Starlette's bare text.
    if exc.status_code == 404 and isinstance(exc.detail, str):
        return JSONResponse(status_code=404, content={"detail": detail("not_found", "Not found.")})
    return await http_exception_handler(request, exc)


app.add_exception_handler(Exception, unhandled_error)

for module in ROUTERS:
    app.include_router(module.router)
# The operator's own languages (module sprachen 1.0.2): /api/locales as before, read without signing in.
app.include_router(nexsprachen_api.router(
    operator=require_operator,
    # The names these routes had in /api/openapi.json before the module (FastAPI's, from nexcanvas' own router).
    operation_ids=LOCALES_OPERATION_IDS,
    schema_names={"LanguageEntry": "LocaleEntry"},
))
# "What's new" from the shared module (vendor/nexwasneu): the texts of every version in the package (whatsnew/), so the
# image carries them; the banner after an update, the row on "About" and the history ask these routes.
nexwasneu.configure(nexwasneu.AppConfig(app_name="nexcanvas", version=lambda: __version__,
                                        folder=Path(__file__).parent / "whatsnew", languages=("de", "en")))
app.include_router(wasneu_api.router(viewer=whats_new_viewer))

# The shared module teilen (0.1.1, nexcanvas 0.11.0): the dialog "Share" of a space under ``/api/sharing``.
teilen_store.configure()
app.include_router(sharing_router.router())

# The shared module immich: "Aus Immich" beside uploading onto a board, the cards under My account › Connections and
# Server › Connections. Only the browser's mount: nexcanvas has no iPhone app.
immich_store.configure()
app.include_router(immich_router.router())

# The shared sign-in module learns who it runs in before the first request (vendor/nexoidc).
oidc_store.configure()


#: Files at the top of ``frontend/public`` that a browser asks the server about again before each use: the mark, the
#: theme script, the service worker and the manifest. ``no-cache`` does not mean "do not keep", it means "ask first";
#: an unchanged file comes back as 304.
#: ⚠️ The mark belongs here: without a header the browser guesses how long it may keep it, and after a sister app's new
#: mark the tab kept the old one. test_basics.py checks that every file at the top of public/ is listed.
FRESH = frozenset({"logo.svg", "theme.js", "sw.js", "manifest.webmanifest"})
#: The installable web app: the service worker and the manifest with their own types, not left to the guess of the
#: system's type table (older ones know no ``.webmanifest``); a new build is a new worker, so both are in FRESH.
TYPES = {"sw.js": "text/javascript", "manifest.webmanifest": "application/manifest+json"}
#: The mark of the start page: the one answer to a page the service worker may keep (``public/sw.js``).
SHELL_HEADER = "X-Nexcanvas-Shell"


def _mount_frontend(target: FastAPI, dist: Path) -> None:
    index = dist / "index.html"
    if not index.exists():
        return
    if (dist / "assets").is_dir():
        target.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")
    root = dist.resolve()
    start_page = index.resolve()

    @target.get("/{path:path}", include_in_schema=False, response_model=None)
    def spa(path: str) -> FileResponse | JSONResponse:
        if path == "api" or path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": detail("not_found", "Not found.")})
        candidate = (dist / path).resolve()
        if path and candidate.is_file() and root in candidate.parents and candidate != start_page:
            return FileResponse(candidate, media_type=TYPES.get(path),
                                headers={"Cache-Control": "no-cache"} if path in FRESH else None)
        return FileResponse(index, headers={"Cache-Control": "no-cache", SHELL_HEADER: "1"})


_mount_frontend(app, get_settings().frontend_dist)
