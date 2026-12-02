"""The symbol and the colour of a space or a board (since 0.13.0), as the shared kit stores them in every nex app.

* **Symbol:** a lucide name in kebab case (``list-checks``, ``book-open``), as the kit's catalogue names it, at most
  40 characters; "" for none. The server checks the form only: the page draws a name it does not know as the kit's
  stand-in (``SymbolMark``), never as it came.
* **Colour:** ``#rrggbb`` in lower case; "" for none where the thing may have none (a board; a space always has one).
"""

from __future__ import annotations

import re

ICON = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
ICON_MAX = 40
COLOR = re.compile(r"^#[0-9a-f]{6}$")


class LookError(Exception):
    def __init__(self, code: str, text: str, status: int = 422) -> None:
        super().__init__(text)
        self.code = code
        self.text = text
        self.status = status


def clean_icon(value: str) -> str:
    text = value.strip()
    if text and (len(text) > ICON_MAX or not ICON.match(text)):
        raise LookError("invalid_icon", "Not a symbol: a lucide name like book-open, or none.")
    return text


def clean_color(value: str, *, none: bool) -> str:
    text = value.strip().lower()
    if not text and none:
        return ""
    if not COLOR.match(text):
        raise LookError("invalid_color", "Give the colour as #rrggbb." + (" or none." if none else ""))
    return text
