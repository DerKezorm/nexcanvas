"""The icons of the installable web app, rendered from public/logo.svg as it is (its light version):

    python3 frontend/scripts/app-icons.py

Needs rsvg-convert (librsvg). Nothing is drawn anew; the logo is only placed:

* icon-192/512: the logo itself, the white tile on a clear ground.
* maskable-192/512: Android cuts the icon to its own shape, so the logo sits smaller on a full square of its own
  ground (white), inside the safe circle. The tile's thin rim is left out there: on a white square it would only show
  as a faint frame.
* apple-touch-icon (180): full bleed on white, the tile's square (2 to 62) filling it; iOS rounds the corners itself.
"""

from __future__ import annotations

import re
import subprocess
import tempfile
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / "public"
LOGO = (PUBLIC / "logo.svg").read_text(encoding="utf-8")
#: The logo's ground, the colour of its tile in the light version.
GROUND = "#fff"
#: How large the logo stands on a maskable icon: its mark stays inside the safe circle (80 % of the side).
MASKABLE_SCALE = 0.8


def nested(x: float, y: float, side: float) -> str:
    """The logo as an element of another picture, at (x, y) and `side` units wide, on the 64-unit grid."""
    return re.sub(r"<svg\b[^>]*>", f'<svg x="{x}" y="{y}" width="{side}" height="{side}" viewBox="0 0 64 64">', LOGO, count=1)


def on_ground(view_box: str, x: float, y: float, side: float) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view_box}"><style>.rim {{ display: none }}</style>'
        f'<rect x="-8" y="-8" width="80" height="80" fill="{GROUND}"/>{nested(x, y, side)}</svg>'
    )


def render(svg: str, size: int, name: str) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".svg", encoding="utf-8", delete=False) as source:
        source.write(svg)
    try:
        subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size), "-o", str(PUBLIC / "icons" / name), source.name], check=True)
    finally:
        Path(source.name).unlink()


def main() -> None:
    (PUBLIC / "icons").mkdir(exist_ok=True)
    side = 64 * MASKABLE_SCALE
    for size in (192, 512):
        render(LOGO, size, f"icon-{size}.png")
        render(on_ground("0 0 64 64", (64 - side) / 2, (64 - side) / 2, side), size, f"maskable-{size}.png")
    render(on_ground("2 2 60 60", 0, 0, 64), 180, "apple-touch-icon.png")


if __name__ == "__main__":
    main()
