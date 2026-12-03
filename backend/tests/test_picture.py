"""The board's picture for programs draws in the order the board does (``board/order.ts``), and with its words."""

from __future__ import annotations

from typing import Any

from app.services import picture


def _order(items: list[dict[str, Any]]) -> list[str]:
    boxes = [(float(i["x"]), float(i["y"]), float(i["w"]), float(i["h"])) for i in items]
    return [str(items[n]["id"]) for n in picture.draw_order(items, boxes)]


def _item(id: str, kind: str, x: float, y: float, w: float, h: float, z: int = 0) -> dict[str, Any]:
    return {"id": id, "kind": kind, "x": x, "y": y, "w": w, "h": h, "z": z}


PDF = _item("pdf", "file", 0, 0, 300, 400, 1)


def test_a_frame_drawn_onto_a_part_of_a_pdf_lies_over_it_and_what_comes_later_over_the_frame() -> None:
    items = [_item("a", "note", 500, 0, 50, 50, 0), _item("f", "frame", 20, 300, 200, 80), PDF,
             _item("n", "note", 40, 320, 60, 40, 2)]
    assert _order(items) == ["a", "pdf", "f", "n"]


def test_a_frame_around_a_whole_pdf_or_only_touching_it_lies_under_everything() -> None:
    assert _order([PDF, _item("g", "frame", -20, -20, 340, 440)]) == ["g", "pdf"]
    assert _order([PDF, _item("c", "frame", 250, 350, 300, 300)]) == ["c", "pdf"]


def test_the_smaller_of_two_frames_lies_over_the_larger() -> None:
    small = _item("small", "frame", 10, 10, 50, 50)
    big = _item("big", "frame", 0, 0, 500, 500)
    assert _order([small, big]) == ["big", "small"]


def test_a_shape_keeps_its_outline_width_in_the_picture() -> None:
    shape = {**_item("s", "shape", 0, 0, 100, 80), "shape": "rect", "fill": "none", "stroke": "#ff0000", "weight": 5}
    drawn = picture.svg({"items": [shape], "lines": []}, "Board")
    assert 'stroke-width="6"' in drawn
    for odd in (None, "thick", -1, 1e9):
        plain = picture.svg({"items": [{**shape, "weight": odd}], "lines": []}, "Board")
        assert 'stroke-width="3"' in plain


def test_a_frame_without_fill_shows_only_its_edge_in_the_picture() -> None:
    frame = {**_item("f", "frame", 0, 0, 200, 100), "title": "Answers", "color": "#ff0000"}
    filled = picture.svg({"items": [frame], "lines": []}, "Board")
    clear = picture.svg({"items": [{**frame, "clear": True}], "lines": []}, "Board")
    assert 'rx="14" fill="none"' not in filled
    assert 'rx="14" fill="none"' in clear
    # Only a real yes clears it.
    assert 'rx="14" fill="none"' not in picture.svg({"items": [{**frame, "clear": "yes"}], "lines": []}, "Board")


def test_a_part_with_a_colour_of_its_own_and_a_turned_placement_shows_so_in_the_picture() -> None:
    """A shape saved from the board since 0.13.0: the part in a second colour keeps it, the turned one its matrix."""
    drawing = {"vw": 10, "vh": 10, "elements": [
        {"t": "path", "d": "M0 0H10V10Z", "f": "#60a5fa", "s": "none", "m": [0, 1, -1, 0, 10, 0]},
        {"t": "path", "d": "M0 0H10", "f": "fill", "s": "line"},
    ]}
    shape = {**_item("s", "shape", 0, 0, 100, 100), "shape": "rect", "lib": "p1/own", "fill": "#4ade80", "stroke": "none"}
    drawn = picture.svg({"items": [shape], "lines": [], "defs": {"p1/own": drawing}}, "Board")
    assert 'transform="matrix(0 1 -1 0 10 0)"' in drawn
    assert 'fill="#60a5fa"' in drawn and 'fill="#4ade80"' in drawn
    # Anything else stays out, whatever reached a board.
    odd = {"vw": 10, "vh": 10, "elements": [{"t": "path", "d": "M0 0H10", "f": "#60a5fa\" onload=\"x", "m": [1, 0, 0, 1, "0", 0]}]}
    drawn = picture.svg({"items": [shape], "lines": [], "defs": {"p1/own": odd}}, "Board")
    assert "onload" not in drawn and "matrix(" not in drawn


# --- Words in the picture (Befund Live-Test 3: the board in nexnotes looked like an empty box) ------------------------

def _svg(items: list[dict[str, Any]], look: str = "dark", background: str | None = None) -> str:
    board: dict[str, Any] = {"items": items, "lines": []}
    if background:
        board["background"] = {"color": background}
    return picture.svg(board, "Board", look, 800)


NOTE = {**_item("n", "note", 0, 0, 240, 240), "color": "yellow", "text": "Umzug planen\nKisten besorgen"}
CARD = {**_item("c", "notecard", 400, 0, 280, 320), "title": "Brainstorming Umzug",
        "body": "Wohnung kündigen\nÜbergangsphase: Keller",
        "checklist": [{"text": "Kartons", "checked": True}, {"text": "Transporter", "checked": False}],
        "origin": {"partner": "nexnotes", "id": "n1", "read": 1}}


def test_the_words_of_a_note_a_card_a_text_and_a_shape_are_in_the_picture() -> None:
    contact = {**_item("p", "contact", 0, 400, 260, 120), "name": "Robin Example", "company": "Example Ltd",
               "phones": ["+49 30 1234"], "fields": ["photo", "name", "company", "phone"], "media": "photo0001",
               "origin": {"partner": "nexfolk", "id": "c1", "read": 1}}
    text = {**_item("t", "text", 400, 400, 300, 30), "text": "Zeitplan", "size": "m", "color": "auto"}
    shape = {**_item("s", "shape", 0, 600, 200, 120), "shape": "ellipse", "fill": "#3b82f6", "stroke": "none",
             "text": "Start"}
    drawn = _svg([NOTE, CARD, contact, text, shape])
    for words in ("Umzug planen", "Kisten", "Brainstorming Umzug", "Wohnung kündigen", "Übergangsphase:",
                  "☑ Kartons", "☐ Transporter", "nexnotes", "Robin Example", "Example Ltd", "Zeitplan",
                  "Start"):
        assert f">{words}" in drawn, words
    # The note's words dark on its paper, the shape's light on its dark fill; the card bold in its title.
    assert 'fill="#1c1917"' in drawn and 'fill="#fafafa"' in drawn and 'font-weight="700"' in drawn
    # A contact shows name and company only, and never its photo (N5): no picture in the picture.
    assert "+49 30" not in drawn and "<image" not in drawn and "photo0001" not in drawn


def test_words_are_escaped_and_hold_nothing_that_runs() -> None:
    odd = {**NOTE, "text": 'a < b & c > "d" </text><script>alert(1)</script>\x00\x07'}
    card = {**CARD, "title": "<b>Bold</b> & co", "body": "]]><svg onload=alert(1)>"}
    drawn = _svg([odd, card])
    assert "a &lt; b &amp; c &gt;" in drawn and "&lt;b&gt;Bold&lt;/b&gt; &amp; co" in drawn
    assert "<script" not in drawn and "<b>" not in drawn and "<svg onload" not in drawn
    assert "\x00" not in drawn and "\x07" not in drawn
    from xml.etree import ElementTree

    ElementTree.fromstring(drawn)  # still well-formed XML


def test_a_long_text_is_cut_short_with_an_ellipsis() -> None:
    long = {**NOTE, "text": " ".join(f"word{n}" for n in range(500))}
    drawn = _svg([long])
    assert "word0" in drawn and "…" in drawn
    assert "word199" not in drawn and "word499" not in drawn
    # No more words than the picture can hold: the 200 at most and only the lines that fit.
    assert drawn.count("<tspan") <= 240 / (_note_size(long) * 1.375) + 1
    # However large the item, at most the first 200 words of it.
    first = picture._plain(" ".join(f"word{n}" for n in range(500)))
    assert first.endswith("word199 …") and "word200" not in first
    long_card = {**CARD, "body": "\n".join(f"Zeile {n}" for n in range(300)), "checklist": []}
    drawn = _svg([long_card])
    assert "Zeile 0" in drawn and "Zeile 299" not in drawn and "…" in drawn


def _note_size(note: dict[str, Any]) -> float:
    return picture._note_font(str(note["text"]), float(note["w"]))


def test_what_lies_in_a_hidden_frame_shows_no_words_even_to_a_writer() -> None:
    frame = {**_item("f", "frame", -50, -50, 400, 400), "title": "Antworten", "color": "#ff8a70", "hidden": True}
    drawn = _svg([frame, NOTE, CARD])
    assert "Umzug planen" not in drawn
    # The frame's name stays, as on the board, and a card outside it keeps its words.
    assert ">Antworten" in drawn and ">Brainstorming Umzug" in drawn


def test_an_svg_full_of_words_stays_small() -> None:
    many = [{**_item(f"n{n}", "note", (n % 32) * 260, (n // 32) * 260, 240, 240), "color": "blue", "fontSize": 30,
             "text": " ".join(["Wort"] * 400)} for n in range(1000)]
    drawn = picture.svg({"items": many, "lines": []}, "Board", "dark", 1600)
    assert len(drawn) < 1_000_000
    assert drawn.count("<text") == picture.MAX_WORDED
    # Words of one letter a line are the most lines for the fewest words: still far under the 2 MB of nexnotes.
    tall = [{**_item(f"n{n}", "note", n * 25, 0, 24, 5000), "color": "blue", "fontSize": 14,
             "text": "\n".join(["a"] * 400)} for n in range(300)]
    drawn = picture.svg({"items": tall, "lines": []}, "Board", "dark", 1600)
    assert 0 < drawn.count("<tspan") <= picture.MAX_LINES and len(drawn) < 1_000_000


def test_the_background_follows_the_look_unless_the_board_has_a_colour_of_its_own() -> None:
    assert 'fill="#111117"' in _svg([NOTE], "dark") and 'fill="#fbfbfc"' in _svg([NOTE], "light")
    assert 'fill="#fbfbfc"' not in _svg([NOTE], "dark")
    for look in ("dark", "light"):
        assert 'fill="#1f3b30"' in _svg([NOTE], look, "chalk")
    # The card follows the look too, as the app draws it.
    assert picture.LOOKS["light"]["box"] in _svg([CARD], "light")
    assert picture.LOOKS["dark"]["box"] in _svg([CARD], "dark")
