"""The three looks of a shape for the server's pictures: smooth, sketch (drawn by hand) and line (an even line drawing
with the fill colour as a shifted patch).

The same reckoning as the interface's ``frontend/src/board/library/looks.ts``, step by step: the same random sequence
(mulberry32, started from the shape's key by FNV-1a), the same rounding, square roots instead of ``hypot``. A test holds
both to the same results (``tests/data/looks.json``). The output stays plain drawing elements with colour roles, which
``picture`` draws like any other.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from typing import Any

Point = tuple[float, float]
Sub = tuple[list[Point], bool, set[int]]
Mark = tuple[Point, bool]
Random = Callable[[float, float], float]

LOOKS = ("smooth", "sketch", "line")
#: Packages whose shapes hold words: their sketch wobbles less and has no hatching.
CALM = {"flow", "bpmn", "uml", "room"}
NUMBER = re.compile(r"[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?")
MASK = 0xFFFFFFFF


def look_of(value: Any) -> str:
    return value if value in ("sketch", "line") else "smooth"


def _round(value: float, places: int) -> float:
    f = 10 ** places
    return math.floor(value * f + 0.5) / f


def fmt(value: float) -> str:
    n = _round(value, 1)
    if n == 0:
        return "0"
    text = repr(n)
    return text.removesuffix(".0")


def _dist(ax: float, ay: float, bx: float, by: float) -> float:
    return math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay))


def seed_of(key: str) -> int:
    h = 0x811C9DC5
    for ch in key:
        h ^= ord(ch)
        h = (h * 0x01000193) & MASK
    return h


def sequence(seed: int) -> Random:
    state = seed & MASK

    def draw(low: float, high: float) -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & MASK
        t = ((state ^ (state >> 15)) * (1 | state)) & MASK
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & MASK)) & MASK) ^ t
        r = ((t ^ (t >> 14)) & MASK) / 4294967296
        return low + (high - low) * r

    return draw


# ---------- drawings as points ----------

def _arc(x1: float, y1: float, rx: float, ry: float, phi: float, fa: int, fs: int, x2: float, y2: float) -> list[Point]:
    if rx == 0 or ry == 0:
        return [(x2, y2)]
    rx, ry = abs(rx), abs(ry)
    p = phi * math.pi / 180
    cp, sp = math.cos(p), math.sin(p)
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    x1p, y1p = cp * dx + sp * dy, -sp * dx + cp * dy
    lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry)
    if lam > 1:
        rx *= math.sqrt(lam)
        ry *= math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
    den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
    c = math.sqrt(max(0.0, num / den)) if den else 0.0
    if fa == fs:
        c = -c
    cxp, cyp = c * rx * y1p / ry, -c * ry * x1p / rx
    cx, cy = cp * cxp - sp * cyp + (x1 + x2) / 2, sp * cxp + cp * cyp + (y1 + y2) / 2

    def ang(ux: float, uy: float, vx: float, vy: float) -> float:
        return math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)

    t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if not fs and dt > 0:
        dt -= 2 * math.pi
    elif fs and dt < 0:
        dt += 2 * math.pi
    n = max(4, int(abs(dt) / (math.pi / 16)))
    out = []
    for i in range(1, n + 1):
        t = t1 + dt * i / n
        out.append((cx + rx * math.cos(t) * cp - ry * math.sin(t) * sp,
                    cy + rx * math.cos(t) * sp + ry * math.sin(t) * cp))
    return out


def _bezier(pts: list[Point], n: int = 12) -> list[Point]:
    out = []
    for i in range(1, n + 1):
        t = i / n
        u = 1 - t
        if len(pts) == 3:
            (a, b), (c, d), (e, f) = pts
            out.append((u * u * a + 2 * u * t * c + t * t * e, u * u * b + 2 * u * t * d + t * t * f))
        else:
            (a, b), (c, d), (e, f), (g, h) = pts
            out.append((u * u * u * a + 3 * u * u * t * c + 3 * u * t * t * e + t * t * t * g,
                        u * u * u * b + 3 * u * u * t * d + 3 * u * t * t * f + t * t * t * h))
    return out


def flatten(d: str) -> list[Sub]:
    """A path as its parts: points, closed or open, and the points where it turns sharply."""
    i = 0
    subs: list[Sub] = []

    def skip() -> None:
        nonlocal i
        while i < len(d) and d[i] in " \t\r\n,":
            i += 1

    def num() -> float:
        nonlocal i
        skip()
        m = NUMBER.match(d, i)
        if not m:
            raise ValueError("number")
        i = m.end()
        return float(m.group())

    def flag() -> int:
        nonlocal i
        skip()
        if i >= len(d) or d[i] not in "01":
            raise ValueError("flag")
        i += 1
        return int(d[i - 1])

    cmd: str | None = None
    x = y = sx = sy = 0.0
    cur: Sub | None = None
    lastc: Point | None = None
    lastq: Point | None = None

    def start(px: float, py: float) -> Sub:
        sub: Sub = ([(px, py)], False, {0})
        subs.append(sub)
        return sub

    try:
        while True:
            skip()
            if i >= len(d):
                break
            if d[i].isalpha():
                cmd = d[i]
                i += 1
            elif cmd is None:
                break
            rel = cmd.islower()
            C = cmd.upper()
            ox, oy = (x, y) if rel else (0.0, 0.0)
            if C == "Z":
                if cur is not None:
                    cur = (cur[0], True, cur[2])
                    subs[-1] = cur
                x, y = sx, sy
                lastc = lastq = None
                cmd = None
                continue
            if C == "M":
                x, y = num() + ox, num() + oy
                sx, sy = x, y
                cur = start(x, y)
                cmd = "l" if rel else "L"
                lastc = lastq = None
                continue
            if cur is None or cur[1]:
                cur = start(x, y)
            pts, corners = cur[0], cur[2]
            if C in "LHV":
                if C == "L":
                    x, y = num() + ox, num() + oy
                elif C == "H":
                    x = num() + ox
                else:
                    y = num() + oy
                corners.add(len(pts) - 1)
                pts.append((x, y))
                corners.add(len(pts) - 1)
                lastc = lastq = None
            elif C in "CS":
                if C == "C":
                    c1 = (num() + ox, num() + oy)
                else:
                    c1 = (2 * x - lastc[0], 2 * y - lastc[1]) if lastc else (x, y)
                c2 = (num() + ox, num() + oy)
                e = (num() + ox, num() + oy)
                pts.extend(_bezier([(x, y), c1, c2, e]))
                x, y = e
                lastc, lastq = c2, None
                corners.add(len(pts) - 1)
            elif C in "QT":
                if C == "Q":
                    c1 = (num() + ox, num() + oy)
                else:
                    c1 = (2 * x - lastq[0], 2 * y - lastq[1]) if lastq else (x, y)
                e = (num() + ox, num() + oy)
                pts.extend(_bezier([(x, y), c1, e]))
                x, y = e
                lastq, lastc = c1, None
                corners.add(len(pts) - 1)
            elif C == "A":
                rx, ry, phi = num(), num(), num()
                fa, fs = flag(), flag()
                e = (num() + ox, num() + oy)
                pts.extend(_arc(x, y, rx, ry, phi, fa, fs, e[0], e[1]))
                x, y = e
                lastc = lastq = None
                corners.add(len(pts) - 1)
            else:
                break
    except ValueError:
        pass  # a broken path is drawn as far as it could be read
    return [s for s in subs if len(s[0]) > 1]


def _ring(cx: float, cy: float, rx: float, ry: float, n: int = 48) -> list[Point]:
    return [(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)) for i in range(n)]


def _js(value: float) -> str:
    """A number as the interface writes it into a path (no ``.0`` on whole numbers)."""
    text = repr(float(value))
    return text.removesuffix(".0")


def _rounded_rect(x: float, y: float, w: float, h: float, r: float) -> str:
    r = min(r, w / 2, h / 2)
    j = _js
    if r <= 0:
        return f"M{j(x)} {j(y)}H{j(x + w)}V{j(y + h)}H{j(x)}Z"
    return (f"M{j(x + r)} {j(y)}H{j(x + w - r)}A{j(r)} {j(r)} 0 0 1 {j(x + w)} {j(y + r)}V{j(y + h - r)}"
            f"A{j(r)} {j(r)} 0 0 1 {j(x + w - r)} {j(y + h)}H{j(x + r)}A{j(r)} {j(r)} 0 0 1 {j(x)} {j(y + h - r)}"
            f"V{j(y + r)}A{j(r)} {j(r)} 0 0 1 {j(x + r)} {j(y)}Z")


def _n(el: dict[str, Any], key: str, default: float = 0.0) -> float:
    value = el.get(key)
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else default


def subpaths_of(el: dict[str, Any]) -> list[Sub]:
    t = el.get("t")
    if t == "path":
        subs = flatten(str(el.get("d", "")))
        m = _matrix(el.get("m"))
        if m is not None:
            # A turned part (since 0.13.0, saved turned from the board) has its whole placement as a matrix.
            return [([(m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]) for px, py in pts], closed, corners)
                    for pts, closed, corners in subs]
        tx, ty, sx, sy = _n(el, "tx"), _n(el, "ty"), _n(el, "sx", 1), _n(el, "sy", 1)
        if (tx, ty, sx, sy) == (0, 0, 1, 1):
            return subs
        return [([(tx + sx * px, ty + sy * py) for px, py in pts], closed, corners) for pts, closed, corners in subs]
    if t == "rect":
        return flatten(_rounded_rect(_n(el, "x"), _n(el, "y"), _n(el, "width"), _n(el, "height"), _n(el, "rx")))
    if t == "circle":
        return [(_ring(_n(el, "cx"), _n(el, "cy"), _n(el, "r"), _n(el, "r")), True, set())]
    if t == "ellipse":
        return [(_ring(_n(el, "cx"), _n(el, "cy"), _n(el, "rx"), _n(el, "ry")), True, set())]
    if t == "line":
        return [([(_n(el, "x1"), _n(el, "y1")), (_n(el, "x2"), _n(el, "y2"))], False, {0, 1})]
    return []


def _resample(sub: Sub, step: float) -> list[Mark]:
    pts, closed, corners = sub
    seq = list(pts) + ([pts[0]] if closed else [])
    out: list[Mark] = [(seq[0], True)]
    for a in range(len(seq) - 1):
        (x1, y1), (x2, y2) = seq[a], seq[a + 1]
        length = _dist(x1, y1, x2, y2)
        k = max(1, int(length / step))
        for j in range(1, k + 1):
            t = j / k
            corner = j == k and ((a + 1) in corners or a + 1 == len(seq) - 1)
            out.append(((x1 + (x2 - x1) * t, y1 + (y2 - y1) * t), corner))
    kept = [out[0]]
    for p, corner in out[1:]:
        last = kept[-1][0]
        if corner or _dist(p[0], p[1], last[0], last[1]) >= step * 0.6:
            kept.append((p, corner))
    if closed and len(kept) > 1 and _dist(kept[-1][0][0], kept[-1][0][1], kept[0][0][0], kept[0][0][1]) < 1e-6:
        kept.pop()
    return kept


def _wobble(points: list[Mark], closed: bool, amp: float, rnd: Random, size: float) -> list[Mark]:
    n = len(points)
    if n < 2:
        return points
    lens = [0.0]
    for i in range(1, n):
        lens.append(lens[-1] + _dist(points[i - 1][0][0], points[i - 1][0][1], points[i][0][0], points[i][0][1]))
    total = lens[-1] + (_dist(points[-1][0][0], points[-1][0][1], points[0][0][0], points[0][0][1]) if closed else 0)
    l1 = size * rnd(0.3, 0.5)
    l2 = size * rnd(0.1, 0.16)
    if closed and total > 0:
        l1 = total / max(1, math.floor(total / l1 + 0.5))
        l2 = total / max(1, math.floor(total / l2 + 0.5))
    f1, f2 = rnd(0, 6.3), rnd(0, 6.3)
    out = []
    for i, ((x, y), corner) in enumerate(points):
        if closed:
            a, b = points[(i - 1) % n][0], points[(i + 1) % n][0]
        else:
            a, b = points[max(0, i - 1)][0], points[min(n - 1, i + 1)][0]
        tx, ty = b[0] - a[0], b[1] - a[1]
        length = math.sqrt(tx * tx + ty * ty) or 1
        s = lens[i]
        o = amp * (0.65 * math.sin(2 * math.pi * s / l1 + f1) + 0.35 * math.sin(2 * math.pi * s / l2 + f2))
        out.append(((x + (-ty / length) * o, y + (tx / length) * o), corner))
    return out


def _to_d(points: list[Mark], closed: bool) -> str:
    n = len(points)
    d = f"M{fmt(points[0][0][0])} {fmt(points[0][0][1])}"
    last = n if closed else n - 1
    for i in range(1, last + 1):
        p, corner = points[i % n]
        if corner or (not closed and i == n - 1):
            d += f"L{fmt(p[0])} {fmt(p[1])}"
        else:
            q = points[(i + 1) % n][0] if (closed or i + 1 < n) else p
            d += f"Q{fmt(p[0])} {fmt(p[1])} {fmt((p[0] + q[0]) / 2)} {fmt((p[1] + q[1]) / 2)}"
    return d + ("Z" if closed else "")


def _area(P: list[Point]) -> float:
    a = 0.0
    for i in range(len(P)):
        (x1, y1), (x2, y2) = P[i], P[(i + 1) % len(P)]
        a += x1 * y2 - x2 * y1
    return 0.5 * a


def _inside(P: list[Point], x: float, y: float) -> bool:
    c = False
    for i in range(len(P)):
        (x1, y1), (x2, y2) = P[i], P[(i + 1) % len(P)]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def _extent(el: dict[str, Any]) -> float:
    pts = [p for sub in subpaths_of(el) for p in sub[0]]
    if not pts:
        return 0.0
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return max(max(xs) - min(xs), max(ys) - min(ys))


# ---------- the sketch ----------

def _path(d: str, f: str, s: str, w: float, dash: Any = False) -> dict[str, Any]:
    out: dict[str, Any] = {"t": "path", "d": d, "f": f, "s": s, "w": w}
    if dash:
        out["dash"] = True
    return out


def _hatches(P: list[Point], base: float, rnd: Random, w: float) -> list[dict[str, Any]]:
    n = len(P)
    ccw = _area(P) > 0
    gap, length = base * 0.05, base * 0.065
    d = ""
    acc = 0.0
    for i in range(n):
        (x1, y1), (x2, y2) = P[i], P[(i + 1) % n]
        L = _dist(x1, y1, x2, y2)
        if L == 0:
            continue
        tx, ty = (x2 - x1) / L, (y2 - y1) / L
        nx, ny = (ty, -tx) if ccw else (-ty, tx)
        facing = nx * 0.6 + ny * 0.8
        pos = 0.0
        while pos < L:
            take = min(L - pos, gap - acc)
            pos += take
            acc += take
            if acc >= gap - 1e-9:
                acc = 0.0
                if facing > 0.55:
                    px, py = x1 + tx * pos, y1 + ty * pos
                    ln = length * rnd(0.7, 1.0) * min(1, (facing - 0.3) * 2)
                    ix, iy = px - nx * base * 0.012, py - ny * base * 0.012
                    ex, ey = ix - nx * ln + tx * ln * 0.35, iy - ny * ln + ty * ln * 0.35
                    if _inside(P, ex, ey):
                        d += f"M{fmt(ix)} {fmt(iy)}L{fmt(ex)} {fmt(ey)}"
    return [_path(d, "none", "ink", _round(w * 0.55, 2))] if d else []


def _speckle(P: list[Point], base: float, rnd: Random) -> list[dict[str, Any]]:
    xs, ys = [p[0] for p in P], [p[1] for p in P]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    out: list[dict[str, Any]] = []
    tries = 0
    while len(out) < 3 and tries < 60:
        tries += 1
        x = rnd(x0, x1)
        y = rnd(y0, y1)
        r = base * 0.06
        if all(_inside(P, x + dx, y + dy) for dx, dy in ((r, 0), (-r, 0), (0, r), (0, -r))):
            out.append({"t": "circle", "cx": _round(x, 1), "cy": _round(y, 1), "r": _round(base * 0.009, 2),
                        "f": "ink", "s": "none"})
    return out


def sketch_shape(shape: dict[str, Any], key: str, calm: bool = False, weight: float = 1.5) -> dict[str, Any]:
    wobble_amp = 0.009 if calm else 0.013
    rnd = sequence(seed_of(key))
    vw, vh = float(shape["vw"]), float(shape["vh"])
    size, small = max(vw, vh), min(vw, vh)
    base = min(size, small * 3)
    step = base * 0.035
    out: list[dict[str, Any]] = []
    for el in shape.get("elements", []):
        f = el.get("f") or "fill" if el.get("t") != "line" else "none"
        s = el.get("s") or "line"
        if s == "paper":
            s = "ink"
        if f == "paper" and s == "none" and _extent(el) < size * 0.2:
            f = "ink"
        w = _round((_n(el, "w") or 2) * weight, 2)
        for sub in subpaths_of(el):
            rs = _resample(sub, step)
            if len(rs) < 2:
                continue
            xs, ys = [m[0][0] for m in rs], [m[0][1] for m in rs]
            span = max(max(xs) - min(xs), max(ys) - min(ys))
            amp = base * wobble_amp * min(1, 0.35 + span / base)
            wv = _wobble(rs, sub[1], amp, rnd, base)
            if sub[1] and len(wv) > 3:
                P = [m[0] for m in wv]
                out.append(_path(_to_d(wv, True), f, s, w, el.get("dash")))
                if s != "none" and not el.get("dash"):
                    k = max(2, len(wv) // 10)
                    nx = rnd(-1, 1) * amp * 1.5
                    ny = rnd(-1, 1) * amp * 1.5
                    tail = [((m[0][0] + nx * (i / k), m[0][1] + ny * (i / k)), False) for i, m in enumerate(wv[:k + 1])]
                    out.append(_path(_to_d(tail, False), "none", s, w))
                A = abs(_area(P))
                filled = f not in ("none", "line")
                if not calm and filled and s != "none" and A > vw * vh * 0.05:
                    out.extend(_hatches(P, base, rnd, w))
                if not calm and filled and A > vw * vh * 0.18:
                    out.extend(_speckle(P, base, rnd))
            else:
                out.append(_path(_to_d(wv, False), "none", s, w, el.get("dash")))
    return {**{k: v for k, v in shape.items() if k != "native"}, "elements": out}


# ---------- the line drawing ----------

def _as_path_d(el: dict[str, Any]) -> str | None:
    t = el.get("t")
    if t == "path":
        return str(el.get("d", ""))
    if t == "rect":
        return _rounded_rect(_n(el, "x"), _n(el, "y"), _n(el, "width"), _n(el, "height"), _n(el, "rx"))
    if t in ("circle", "ellipse"):
        rx = _n(el, "r") if t == "circle" else _n(el, "rx")
        ry = _n(el, "r") if t == "circle" else _n(el, "ry")
        cx, cy = _n(el, "cx"), _n(el, "cy")
        return (f"M{fmt(cx - rx)} {fmt(cy)}A{fmt(rx)} {fmt(ry)} 0 1 0 {fmt(cx + rx)} {fmt(cy)}"
                f"A{fmt(rx)} {fmt(ry)} 0 1 0 {fmt(cx - rx)} {fmt(cy)}Z")
    return None


def _patch_move(el: dict[str, Any], off: float, drawn: list[dict[str, Any]]) -> dict[str, float]:
    areas = [pts for pts, closed, _ in subpaths_of(el) if closed or len(pts) > 2]
    moved = [[(x + off, y + off) for x, y in pts] for pts in areas]
    every = [p for a in areas for p in a]
    if not every:
        return {"tx": off, "ty": off}
    xs, ys = [p[0] for p in every], [p[1] for p in every]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    step = max(1.0, off / 2)
    for other in drawn:
        for sub in subpaths_of(other):
            for (x, y), _ in _resample(sub, step):
                if x < x0 + off or x > x1 + off or y < y0 + off or y > y1 + off:
                    continue
                if any(_inside(m, x, y) for m in moved) and not any(_inside(a, x, y) for a in areas):
                    sx = max(0.05, (x1 - x0 - off) / (x1 - x0)) if x1 > x0 else 1
                    sy = max(0.05, (y1 - y0 - off) / (y1 - y0)) if y1 > y0 else 1
                    return {"tx": _round(x0 + off - sx * x0, 2), "ty": _round(y0 + off - sy * y0, 2),
                            "sx": _round(sx, 4), "sy": _round(sy, 4)}
    return {"tx": off, "ty": off}


def _matrix(value: Any) -> list[float] | None:
    """The six numbers of a placement matrix, when that is what it is."""
    if isinstance(value, list) and len(value) == 6 and all(
        isinstance(n, (int, float)) and not isinstance(n, bool) and math.isfinite(n) for n in value
    ):
        return [float(n) for n in value]
    return None


OWN_COLOUR = re.compile(r"^#[0-9a-fA-F]{6}$")


def _own(paint: Any) -> bool:
    """A part's own colour (``#rrggbb``, since 0.13.0): it keeps it in every look."""
    return isinstance(paint, str) and OWN_COLOUR.match(paint) is not None


def _composed(el: dict[str, Any], then: dict[str, float]) -> dict[str, Any]:
    if el.get("t") != "path":
        return then
    m = _matrix(el.get("m"))
    if m is not None:
        sx, sy = then.get("sx", 1), then.get("sy", 1)
        return {"m": [sx * m[0], sy * m[1], sx * m[2], sy * m[3], _round(sx * m[4] + then["tx"], 2),
                      _round(sy * m[5] + then["ty"], 2)]}
    t1x, t1y, s1x, s1y = _n(el, "tx"), _n(el, "ty"), _n(el, "sx", 1), _n(el, "sy", 1)
    s2x, s2y = then.get("sx", 1), then.get("sy", 1)
    out = {"tx": _round(then["tx"] + s2x * t1x, 2), "ty": _round(then["ty"] + s2y * t1y, 2)}
    if s1x * s2x != 1:
        out["sx"] = _round(s1x * s2x, 4)
    if s1y * s2y != 1:
        out["sy"] = _round(s1y * s2y, 4)
    return out


def line_shape(shape: dict[str, Any], offset: float = 0.06) -> dict[str, Any]:
    vw, vh = float(shape["vw"]), float(shape["vh"])
    size, small = max(vw, vh), min(vw, vh)
    off = _round(min(size * offset, small * 0.12), 1)
    out: list[dict[str, Any]] = []
    drawn: list[dict[str, Any]] = []
    for el in shape.get("elements", []):
        f = el.get("f") or "fill" if el.get("t") != "line" else "none"
        s = el.get("s") or "line"
        w = _round(max(1.6, min(2.4, _n(el, "w") or 2)), 2)
        d = _as_path_d(el)
        if _own(f):
            # A part in its own colour stays as drawn: a patch or a stroke of that colour, its line evened out.
            out.append(dict(el) if s == "none" else {**el, "s": s if _own(s) else "line", "w": w})
            drawn.append(el)
            continue
        if f == "line":
            out.append(dict(el) if s == "none" else {**el, "s": "line", "w": w})
            continue
        if s == "none" and f in ("paper", "ink") and el.get("t") == "circle" and _n(el, "r") < size * 0.05:
            out.append({**el, "f": "line"})
            continue
        if f == "fill" and d:
            out.append({**el, "f": "paper", "s": "none"})
            out.append({"t": "path", "d": d, "f": "fill", "s": "none", **_composed(el, _patch_move(el, off, drawn))})
            out.append({**el, "f": "none", "s": "line", "w": w})
            drawn.append(el)
            continue
        if s == "none" and f in ("none", "soft"):
            out.append(dict(el) if f == "none" else {**el, "f": "paper"})
            continue
        nxt = {**el, "s": "line" if s in ("line", "ink", "paper", "none") else s, "w": w}
        if el.get("t") != "line":
            nxt["f"] = "paper" if f in ("paper", "soft", "ink") else "none"
        out.append(nxt)
        drawn.append(el)
    return {**{k: v for k, v in shape.items() if k != "native"}, "elements": out}


def styled(shape: dict[str, Any], key: str, look: str) -> dict[str, Any]:
    """A shape in a look (``key`` is ``package/shape``); smooth is the shape itself."""
    if look == "sketch":
        return sketch_shape(shape, key, key.split("/")[0] in CALM)
    if look == "line":
        return line_shape(shape)
    return shape
