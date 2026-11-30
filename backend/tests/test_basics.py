"""Health, about, the security headers, the error shape, and the built frontend with its path guard."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import __version__
from app.main import FRESH, _mount_frontend


def test_health_and_about(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok", "version": __version__}
    about = client.get("/api/about").json()
    assert about["version"] == __version__ and about["license"] == "AGPL-3.0"


def test_the_clock_tells_the_server_time_in_milliseconds(client: TestClient) -> None:
    import time

    before = int(time.time() * 1000)
    now = client.get("/api/health/clock").json()["now"]
    assert isinstance(now, int) and before <= now <= int(time.time() * 1000)


def test_every_answer_carries_the_security_headers(client: TestClient) -> None:
    for response in (client.get("/api/health"), client.get("/api/nothing-here")):
        headers = response.headers
        csp = headers["content-security-policy"]
        assert "script-src" not in csp or "'unsafe-inline'" not in csp.split("script-src", 1)[1].split(";", 1)[0]
        assert "default-src 'self'" in csp and "frame-ancestors 'none'" in csp and "object-src 'none'" in csp
        assert headers["x-content-type-options"] == "nosniff"
        assert headers["x-frame-options"] == "DENY"
        assert headers["referrer-policy"] == "same-origin"


def test_invalid_input_names_the_field_with_a_code(client: TestClient, operator: str) -> None:
    response = client.put("/api/logs/level", json={"mode": "loud"})
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "invalid_input"
    assert response.json()["detail"]["fields"] == ["mode"]


def test_api_docs_are_off_by_default(client: TestClient) -> None:
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/openapi.json").status_code == 404


def _built(tmp_path: Path) -> TestClient:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_bytes(b"<!doctype html><title>nexcanvas</title>")
    (dist / "assets" / "app.js").write_bytes(b"console.log(1)")
    (dist / "favicon.svg").write_bytes(b"<svg/>")
    (tmp_path / "secret.txt").write_bytes(b"outside")
    app = FastAPI()
    _mount_frontend(app, dist)
    return TestClient(app)


def test_the_frontend_serves_files_and_falls_back_to_the_start_page(tmp_path: Path) -> None:
    client = _built(tmp_path)
    assert client.get("/assets/app.js").text == "console.log(1)"
    assert client.get("/favicon.svg").text == "<svg/>"
    start = client.get("/notes/some/deep/link")
    assert "<title>nexcanvas</title>" in start.text and start.headers["cache-control"] == "no-cache"


def test_the_frontend_never_serves_outside_its_directory(tmp_path: Path) -> None:
    client = _built(tmp_path)
    for path in ("/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt", "/..%2fsecret.txt"):
        assert "outside" not in client.get(path).text, path


def test_unknown_api_paths_are_404_not_the_start_page(tmp_path: Path) -> None:
    client = _built(tmp_path)
    for path in ("/api", "/api/", "/api/nothing"):
        response = client.get(path)
        assert response.status_code == 404, path
        assert response.json()["detail"]["code"] == "not_found"


def test_a_cookie_suffix_keeps_two_instances_on_one_host_apart(monkeypatch) -> None:
    from app.config import Settings

    assert Settings(cookie_suffix="_suite").cookie_name_suffix() == "_suite"
    assert Settings(cookie_suffix="a;b=c d").cookie_name_suffix() == "abcd"
    assert Settings().cookie_name_suffix() == ""


def test_the_mark_and_the_theme_script_are_asked_for_again(tmp_path: Path) -> None:
    """A kept old favicon stayed in the tab after a sister app's new mark; the address carries ?v=2 as well."""
    client = _built(tmp_path)
    dist = tmp_path / "dist"
    (dist / "logo.svg").write_bytes(b"<svg>made up</svg>")
    (dist / "theme.js").write_bytes(b"// made up")
    for address, body in (("/logo.svg?v=2", "<svg>made up</svg>"), ("/theme.js", "// made up")):
        answer = client.get(address)
        assert answer.status_code == 200 and answer.text == body, address
        assert answer.headers["cache-control"] == "no-cache", address
    # Only the listed files: the header is no blanket over everything the build writes.
    assert "cache-control" not in client.get("/favicon.svg").headers


def test_the_service_worker_and_the_manifest_come_with_their_types_and_are_asked_for_again(tmp_path: Path) -> None:
    """The installable web app: a browser takes a worker only as JavaScript and a manifest best as its own type, and a
    kept old worker would hold every tab to an old build. Only the start page carries the mark the worker keeps."""
    client = _built(tmp_path)
    dist = tmp_path / "dist"
    (dist / "sw.js").write_bytes(b"// made up worker")
    (dist / "manifest.webmanifest").write_bytes(b'{"name": "nexcanvas"}')
    worker = client.get("/sw.js")
    assert worker.status_code == 200 and worker.text == "// made up worker"
    assert worker.headers["content-type"].startswith("text/javascript")
    assert worker.headers["cache-control"] == "no-cache"
    assert "x-nexcanvas-shell" not in worker.headers
    manifest = client.get("/manifest.webmanifest")
    assert manifest.status_code == 200 and manifest.json() == {"name": "nexcanvas"}
    assert manifest.headers["content-type"].startswith("application/manifest+json")
    assert manifest.headers["cache-control"] == "no-cache"
    # The start page, under any address of the app, is the one answer marked for the worker; a built file is not.
    for address in ("/", "/b/12", "/settings/connections"):
        page = client.get(address)
        assert page.headers["x-nexcanvas-shell"] == "1" and page.headers["cache-control"] == "no-cache", address
    assert "x-nexcanvas-shell" not in client.get("/assets/app.js").headers
    assert "x-nexcanvas-shell" not in client.get("/api/nothing").headers


def test_every_file_at_the_top_of_public_is_asked_for_again() -> None:
    frontend = Path(__file__).resolve().parents[2] / "frontend"
    files = {path.name for path in (frontend / "public").iterdir() if path.is_file()}
    assert files and files <= FRESH, sorted(files - FRESH)
    index = (frontend / "index.html").read_text(encoding="utf-8")
    assert '<link rel="icon" type="image/svg+xml" href="/logo.svg?v=2" />' in index
