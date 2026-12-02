"""The looks of a shape (smooth, sketch, line): worked out as the interface does, kept on a board, drawn in its picture,
and chosen per account for the own library."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app.models import Account
from app.services import boards, looks, picture

#: The cases the interface is held to as well (``frontend/src/board/library/looks.test.ts`` writes them).
CASES: dict[str, dict[str, Any]] = json.loads((Path(__file__).parent / "looks_cases.json").read_text(encoding="utf-8"))
NUMBER = re.compile(r"-?\d*\.?\d+(?:e-?\d+)?")


def _close(ours: list[dict[str, Any]], theirs: list[dict[str, Any]], key: str) -> None:
    """The same elements, numbers within a rounding step (sine and cosine may differ in their last digit)."""
    assert len(ours) == len(theirs), key
    for a, b in zip(ours, theirs, strict=True):
        assert set(a) == set(b), key
        for name, value in a.items():
            other = b[name]
            if name == "d":
                assert re.sub(NUMBER, "#", value) == re.sub(NUMBER, "#", other), key
                pairs = zip(map(float, NUMBER.findall(value)), map(float, NUMBER.findall(other)), strict=True)
                assert all(abs(x - y) <= 0.15 for x, y in pairs), key
            elif isinstance(value, (int, float)) and not isinstance(value, bool):
                assert abs(value - other) <= 0.15, (key, name)
            else:
                assert value == other, (key, name)


def test_the_server_works_the_looks_out_as_the_interface_does() -> None:
    assert len(CASES) >= 10
    for key, case in CASES.items():
        _close(looks.styled(case["shape"], key, "sketch")["elements"], case["sketch"], f"{key} sketch")
        _close(looks.styled(case["shape"], key, "line")["elements"], case["line"], f"{key} line")


def test_a_sketch_is_the_same_every_time_and_smooth_is_the_drawing_itself() -> None:
    shape = CASES["animals/cat"]["shape"]
    assert looks.sketch_shape(shape, "animals/cat") == looks.sketch_shape(shape, "animals/cat")
    assert looks.sketch_shape(shape, "animals/cat") != looks.sketch_shape(shape, "animals/dog")
    assert looks.styled(shape, "animals/cat", "smooth") is shape


def test_only_the_known_looks_count() -> None:
    assert looks.look_of("sketch") == "sketch" and looks.look_of("line") == "line"
    for odd in (None, "", "Sketch", 3, {"a": 1}, "smooth"):
        assert looks.look_of(odd) == "smooth"


def test_a_board_keeps_the_look_of_its_shapes() -> None:
    # What a page writes is kept as it is: an older page ignores the field and draws the shape smooth.
    shape = {"id": "shape1", "kind": "shape", "x": 0, "y": 0, "w": 100, "h": 80, "shape": "rect", "fill": "#60a5fa", "stroke": "none", "look": "sketch"}
    kept = boards.snapshot_of(boards.doc_from_json({"items": [shape], "lines": []}))
    assert kept["items"][0]["look"] == "sketch"


def _paths(drawn: str) -> list[str]:
    return re.findall(r'<path d="([^"]+)"', drawn)


def test_the_picture_draws_a_shape_in_its_look() -> None:
    base = {"id": "s", "kind": "shape", "x": 0, "y": 0, "w": 160, "h": 120, "fill": "#60a5fa", "stroke": "none"}
    for shape in ({**base, "shape": "rect", "lib": "network/router"}, {**base, "shape": "round"}):
        smooth = picture.svg({"items": [shape], "lines": []}, "Board")
        sketch = picture.svg({"items": [{**shape, "look": "sketch"}], "lines": []}, "Board")
        line = picture.svg({"items": [{**shape, "look": "line"}], "lines": []}, "Board")
        assert len({smooth, sketch, line}) == 3
        # Hand-drawn lines are curves; the line drawing lays the fill as a moved patch.
        assert any("Q" in d for d in _paths(sketch)) and not any("Q" in d for d in _paths(smooth))
        assert "translate(" in line.split("<g", 2)[-1]
        # A look nobody knows draws as before.
        assert picture.svg({"items": [{**shape, "look": "neon"}], "lines": []}, "Board") == smooth


def test_each_account_chooses_the_look_of_its_library(client: TestClient, operator: Account) -> None:
    assert client.get("/api/auth/me").json()["preferences"]["library_look"] == "smooth"
    assert client.put("/api/me/preferences", json={"library_look": "sketch"}).json()["library_look"] == "sketch"
    assert client.get("/api/auth/me").json()["preferences"]["library_look"] == "sketch"
    for bad in ("neon", "", None, 1, ["line"]):
        assert client.put("/api/me/preferences", json={"library_look": bad}).status_code == 422
    assert client.get("/api/auth/me").json()["preferences"]["library_look"] == "sketch"
