/**
 * The three looks of a shape: smooth (as drawn), sketch (drawn by hand) and line (an even line drawing with the fill
 * colour as a shifted patch). The sketch and the line are worked out from the one smooth drawing, so every shape has
 * all three: the shipped ones, the ones somebody saved or installed, and the toolbar's own shapes.
 *
 * Both looks stay plain shapes of the package format (paths with colour roles), drawn by `LibShape` like any other, and
 * they read the same settings of the item: fill, line colour, line thickness. The sketch is the same every time it is
 * drawn: its wobbles come from a random sequence started from the shape's key. The server works the looks out the same
 * way for its pictures (`backend/app/services/looks.py`); a test holds both to the same results.
 */
import { shapePath } from '../geometry'
import type { ShapeKind } from '../types'
import type { Matrix, Paint, ShapeDef, ShapeElement } from './types'

export type Look = 'smooth' | 'sketch' | 'line'
export const LOOKS: Look[] = ['smooth', 'sketch', 'line']

/** The look an item or a preference asks for; anything else, and nothing, is smooth. */
export function lookOf(value: unknown): Look {
  return value === 'sketch' || value === 'line' ? value : 'smooth'
}

/** Packages whose shapes hold words (diagrams, a floor plan): their sketch wobbles less and has no hatching. */
const CALM = new Set(['flow', 'bpmn', 'uml', 'room'])

type Pt = [number, number]
type Sub = { pts: Pt[]; closed: boolean; corners: Set<number> }
type Mark = { p: Pt; corner: boolean }

// ---------- numbers, the same on the server ----------

/** Rounded to `places` decimals, halves up, as the server does (`looks._round`). */
const round = (v: number, places: number) => {
  const f = 10 ** places
  return Math.floor(v * f + 0.5) / f
}
/** A number for a path: one decimal, no trailing zero. */
export function fmt(v: number): string {
  const n = round(v, 1)
  return n === 0 ? '0' : String(n)
}
const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay))

/** FNV-1a over the key: where the random sequence of a shape starts. */
export function seedOf(key: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

/** A small random sequence (mulberry32) that starts where it is told, so a sketch is the same every time. */
export function sequence(seed: number): (low: number, high: number) => number {
  let a = seed >>> 0
  return (low, high) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0
    t = (((t + (Math.imul(t ^ (t >>> 7), 61 | t) >>> 0)) >>> 0) ^ t) >>> 0
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296
    return low + (high - low) * r
  }
}

// ---------- drawings as points ----------

function arcPoints(x1: number, y1: number, rxIn: number, ryIn: number, phi: number, fa: number, fs: number, x2: number, y2: number): Pt[] {
  if (rxIn === 0 || ryIn === 0) return [[x2, y2]]
  let rx = Math.abs(rxIn)
  let ry = Math.abs(ryIn)
  const p = (phi * Math.PI) / 180
  const cp = Math.cos(p)
  const sp = Math.sin(p)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cp * dx + sp * dy
  const y1p = -sp * dx + cp * dy
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
  if (lam > 1) {
    rx *= Math.sqrt(lam)
    ry *= Math.sqrt(lam)
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
  let c = den ? Math.sqrt(Math.max(0, num / den)) : 0
  if (fa === fs) c = -c
  const cxp = (c * rx * y1p) / ry
  const cyp = (-c * ry * x1p) / rx
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2
  const cy = sp * cxp + cp * cyp + (y1 + y2) / 2
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
  if (!fs && dt > 0) dt -= 2 * Math.PI
  else if (fs && dt < 0) dt += 2 * Math.PI
  const n = Math.max(4, Math.trunc(Math.abs(dt) / (Math.PI / 16)))
  const out: Pt[] = []
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n
    out.push([cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp])
  }
  return out
}

function bezier(pts: Pt[], n = 12): Pt[] {
  const out: Pt[] = []
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    if (pts.length === 3) {
      const [[a, b], [c, d], [e, f]] = pts
      out.push([u * u * a + 2 * u * t * c + t * t * e, u * u * b + 2 * u * t * d + t * t * f])
    } else {
      const [[a, b], [c, d], [e, f], [g, h]] = pts
      out.push([u * u * u * a + 3 * u * u * t * c + 3 * u * t * t * e + t * t * t * g, u * u * u * b + 3 * u * u * t * d + 3 * u * t * t * f + t * t * t * h])
    }
  }
  return out
}

/** A path as its parts (subpaths): points, closed or open, and the points where it turns sharply. */
export function flatten(d: string): Sub[] {
  let i = 0
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++
  }
  const num = (): number => {
    skip()
    const m = /^[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/.exec(d.slice(i))
    if (!m) throw new Error('number')
    i += m[0].length
    return Number(m[0])
  }
  // An arc's flags may be written together ("a10 10 0 0110 20"): one digit each.
  const flag = (): number => {
    skip()
    const c = d[i]
    if (c !== '0' && c !== '1') throw new Error('flag')
    i++
    return Number(c)
  }
  const subs: Sub[] = []
  let cmd: string | null = null
  let x = 0
  let y = 0
  let sx = 0
  let sy = 0
  let cur: Sub | null = null
  let lastc: Pt | null = null
  let lastq: Pt | null = null
  const start = (px: number, py: number) => {
    cur = { pts: [[px, py]], closed: false, corners: new Set([0]) }
    subs.push(cur)
  }
  try {
    for (;;) {
      skip()
      if (i >= d.length) break
      if (/[A-Za-z]/.test(d[i])) cmd = d[i++]
      else if (cmd === null) break
      const now: string = cmd
      const rel = now === now.toLowerCase()
      const C = now.toUpperCase()
      const ox = rel ? x : 0
      const oy = rel ? y : 0
      if (C === 'Z') {
        if (cur) (cur as Sub).closed = true
        x = sx
        y = sy
        lastc = lastq = null
        cmd = null
        continue
      }
      if (C === 'M') {
        x = num() + ox
        y = num() + oy
        sx = x
        sy = y
        start(x, y)
        cmd = rel ? 'l' : 'L'
        lastc = lastq = null
        continue
      }
      if (cur === null || (cur as Sub).closed) start(x, y)
      const sub = cur as unknown as Sub
      const pts = sub.pts
      if (C === 'L' || C === 'H' || C === 'V') {
        if (C === 'L') {
          x = num() + ox
          y = num() + oy
        } else if (C === 'H') x = num() + ox
        else y = num() + oy
        sub.corners.add(pts.length - 1)
        pts.push([x, y])
        sub.corners.add(pts.length - 1)
        lastc = lastq = null
      } else if (C === 'C' || C === 'S') {
        const c1: Pt = C === 'C' ? [num() + ox, num() + oy] : lastc ? [2 * x - lastc[0], 2 * y - lastc[1]] : [x, y]
        const c2: Pt = [num() + ox, num() + oy]
        const e: Pt = [num() + ox, num() + oy]
        pts.push(...bezier([[x, y], c1, c2, e]))
        ;[x, y] = e
        lastc = c2
        lastq = null
        sub.corners.add(pts.length - 1)
      } else if (C === 'Q' || C === 'T') {
        const c1: Pt = C === 'Q' ? [num() + ox, num() + oy] : lastq ? [2 * x - lastq[0], 2 * y - lastq[1]] : [x, y]
        const e: Pt = [num() + ox, num() + oy]
        pts.push(...bezier([[x, y], c1, e]))
        ;[x, y] = e
        lastq = c1
        lastc = null
        sub.corners.add(pts.length - 1)
      } else if (C === 'A') {
        const rx = num()
        const ry = num()
        const phi = num()
        const fa = flag()
        const fs = flag()
        const e: Pt = [num() + ox, num() + oy]
        pts.push(...arcPoints(x, y, rx, ry, phi, fa, fs, e[0], e[1]))
        ;[x, y] = e
        lastc = lastq = null
        sub.corners.add(pts.length - 1)
      } else break
    }
  } catch {
    // A broken path is drawn as far as it could be read.
  }
  return subs.filter((s) => s.pts.length > 1)
}

const ring = (cx: number, cy: number, rx: number, ry: number, n = 48): Pt[] => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((2 * Math.PI * i) / n), cy + ry * Math.sin((2 * Math.PI * i) / n)])

function roundedRect(x: number, y: number, w: number, h: number, rIn: number): string {
  const r = Math.min(rIn, w / 2, h / 2)
  if (r <= 0) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
}

/** An element's parts as points, where they are drawn (a path moved into place is moved here too). */
function subpathsOf(el: ShapeElement): Sub[] {
  switch (el.t) {
    case 'path': {
      const subs = flatten(el.d)
      // A turned part (since 0.13.0, a part saved turned from the board) has its whole placement as a matrix.
      const m = matrixNumbers(el.m)
      if (m) return subs.map((s) => ({ ...s, pts: s.pts.map(([px, py]) => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]] as Pt) }))
      const tx = el.tx ?? 0
      const ty = el.ty ?? 0
      const sx = el.sx ?? 1
      const sy = el.sy ?? 1
      if (tx === 0 && ty === 0 && sx === 1 && sy === 1) return subs
      return subs.map((s) => ({ ...s, pts: s.pts.map(([px, py]) => [tx + sx * px, ty + sy * py] as Pt) }))
    }
    case 'rect':
      return flatten(roundedRect(el.x, el.y, el.width, el.height, el.rx ?? 0))
    case 'circle':
      return [{ pts: ring(el.cx, el.cy, el.r, el.r), closed: true, corners: new Set() }]
    case 'ellipse':
      return [{ pts: ring(el.cx, el.cy, el.rx, el.ry), closed: true, corners: new Set() }]
    case 'line':
      return [{ pts: [[el.x1, el.y1], [el.x2, el.y2]], closed: false, corners: new Set([0, 1]) }]
    default:
      return []
  }
}

/** Points every `step` along the line, keeping the corners. */
function resample({ pts, closed, corners }: Sub, step: number): Mark[] {
  const seq = closed ? [...pts, pts[0]] : pts
  const out: Mark[] = [{ p: seq[0], corner: true }]
  for (let a = 0; a < seq.length - 1; a++) {
    const [x1, y1] = seq[a]
    const [x2, y2] = seq[a + 1]
    const L = dist(x1, y1, x2, y2)
    const k = Math.max(1, Math.trunc(L / step))
    for (let j = 1; j <= k; j++) {
      const t = j / k
      out.push({ p: [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], corner: j === k && (corners.has(a + 1) || a + 1 === seq.length - 1) })
    }
  }
  // Points closer than half a step that are no corner go.
  const kept: Mark[] = [out[0]]
  for (const m of out.slice(1)) {
    const last = kept[kept.length - 1].p
    if (m.corner || dist(m.p[0], m.p[1], last[0], last[1]) >= step * 0.6) kept.push(m)
  }
  if (closed && kept.length > 1) {
    const [a, b] = [kept[kept.length - 1].p, kept[0].p]
    if (dist(a[0], a[1], b[0], b[1]) < 1e-6) kept.pop()
  }
  return kept
}

/** Moves every point sideways along a smooth random wave. */
function wobble(points: Mark[], closed: boolean, amp: number, rnd: (a: number, b: number) => number, size: number): Mark[] {
  const n = points.length
  if (n < 2) return points
  const lens = [0]
  for (let i = 1; i < n; i++) lens.push(lens[i - 1] + dist(points[i - 1].p[0], points[i - 1].p[1], points[i].p[0], points[i].p[1]))
  const total = lens[n - 1] + (closed ? dist(points[n - 1].p[0], points[n - 1].p[1], points[0].p[0], points[0].p[1]) : 0)
  let l1 = size * rnd(0.3, 0.5)
  let l2 = size * rnd(0.1, 0.16)
  if (closed && total > 0) {
    // Waves that fit the loop, so start and end meet smoothly.
    l1 = total / Math.max(1, Math.floor(total / l1 + 0.5))
    l2 = total / Math.max(1, Math.floor(total / l2 + 0.5))
  }
  const f1 = rnd(0, 6.3)
  const f2 = rnd(0, 6.3)
  return points.map(({ p: [x, y], corner }, i) => {
    const a = closed ? points[(i - 1 + n) % n].p : points[Math.max(0, i - 1)].p
    const b = closed ? points[(i + 1) % n].p : points[Math.min(n - 1, i + 1)].p
    const tx = b[0] - a[0]
    const ty = b[1] - a[1]
    const L = Math.sqrt(tx * tx + ty * ty) || 1
    const s = lens[i]
    const o = amp * (0.65 * Math.sin((2 * Math.PI * s) / l1 + f1) + 0.35 * Math.sin((2 * Math.PI * s) / l2 + f2))
    return { p: [x + (-ty / L) * o, y + (tx / L) * o], corner }
  })
}

/** A smooth path through the points: curves between, sharp at corners. */
function toD(points: Mark[], closed: boolean): string {
  const n = points.length
  let d = `M${fmt(points[0].p[0])} ${fmt(points[0].p[1])}`
  const last = closed ? n : n - 1
  for (let i = 1; i <= last; i++) {
    const { p, corner } = points[i % n]
    if (corner || (!closed && i === n - 1)) d += `L${fmt(p[0])} ${fmt(p[1])}`
    else {
      const q = closed || i + 1 < n ? points[(i + 1) % n].p : p
      d += `Q${fmt(p[0])} ${fmt(p[1])} ${fmt((p[0] + q[0]) / 2)} ${fmt((p[1] + q[1]) / 2)}`
    }
  }
  return d + (closed ? 'Z' : '')
}

function area(P: Pt[]): number {
  let a = 0
  for (let i = 0; i < P.length; i++) {
    const [x1, y1] = P[i]
    const [x2, y2] = P[(i + 1) % P.length]
    a += x1 * y2 - x2 * y1
  }
  return 0.5 * a
}

function inside(P: Pt[], x: number, y: number): boolean {
  let c = false
  for (let i = 0; i < P.length; i++) {
    const [x1, y1] = P[i]
    const [x2, y2] = P[(i + 1) % P.length]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) c = !c
  }
  return c
}

/** The longer side of an element's box. */
function extent(el: ShapeElement): number {
  const pts = subpathsOf(el).flatMap((s) => s.pts)
  if (!pts.length) return 0
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
}

// ---------- the sketch ----------

const pathOf = (d: string, f: Paint, s: Paint, w: number, dash?: boolean): ShapeElement => ({ t: 'path', d, f, s, w, ...(dash ? { dash: true } : {}) })

/** Short strokes just inside the edges that face away from the light (down and right). */
function hatches(P: Pt[], base: number, rnd: (a: number, b: number) => number, w: number): ShapeElement[] {
  const n = P.length
  const ccw = area(P) > 0
  const gap = base * 0.05
  const length = base * 0.065
  let d = ''
  let acc = 0
  for (let i = 0; i < n; i++) {
    const [x1, y1] = P[i]
    const [x2, y2] = P[(i + 1) % n]
    const L = dist(x1, y1, x2, y2)
    if (L === 0) continue
    const tx = (x2 - x1) / L
    const ty = (y2 - y1) / L
    // The outward normal, y pointing down.
    const nx = ccw ? ty : -ty
    const ny = ccw ? -tx : tx
    const facing = nx * 0.6 + ny * 0.8
    let pos = 0
    while (pos < L) {
      const take = Math.min(L - pos, gap - acc)
      pos += take
      acc += take
      if (acc >= gap - 1e-9) {
        acc = 0
        if (facing > 0.55) {
          const px = x1 + tx * pos
          const py = y1 + ty * pos
          const ln = length * rnd(0.7, 1.0) * Math.min(1, (facing - 0.3) * 2)
          const ix = px - nx * base * 0.012
          const iy = py - ny * base * 0.012
          // Inward, leaning a little along the edge.
          const ex = ix - nx * ln + tx * ln * 0.35
          const ey = iy - ny * ln + ty * ln * 0.35
          if (inside(P, ex, ey)) d += `M${fmt(ix)} ${fmt(iy)}L${fmt(ex)} ${fmt(ey)}`
        }
      }
    }
  }
  return d ? [pathOf(d, 'none', 'ink', round(w * 0.55, 2))] : []
}

/** A few specks on a large area. */
function speckle(P: Pt[], base: number, rnd: (a: number, b: number) => number): ShapeElement[] {
  const xs = P.map((p) => p[0])
  const ys = P.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const out: ShapeElement[] = []
  let tries = 0
  while (out.length < 3 && tries < 60) {
    tries++
    const x = rnd(x0, x1)
    const y = rnd(y0, y1)
    const r = base * 0.06
    if ([[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dy]) => inside(P, x + dx, y + dy))) out.push({ t: 'circle', cx: round(x, 1), cy: round(y, 1), r: round(base * 0.009, 2), f: 'ink', s: 'none' })
  }
  return out
}

/**
 * The hand-drawn look: wobbly outlines that run on a little where they close, short hatching on the shaded side and a
 * few specks; `calm` (diagrams, a floor plan) wobbles less and leaves hatching and specks out. `key` starts the
 * random sequence, so the same shape looks the same every time.
 */
export function sketchShape(def: ShapeDef, key: string, calm = false, weight = 1.5): ShapeDef {
  const wobbleAmp = calm ? 0.009 : 0.013
  const rnd = sequence(seedOf(key))
  const size = Math.max(def.vw, def.vh)
  const small = Math.min(def.vw, def.vh)
  // Very long, thin things (a wall, a bar) wobble by their short side, so they stay straight.
  const base = Math.min(size, small * 3)
  const step = base * 0.035
  const out: ShapeElement[] = []
  for (const el of def.elements) {
    let f: Paint = el.t !== 'line' ? (el.f ?? 'fill') : 'none'
    let s: Paint = el.s ?? 'line'
    // Details drawn in paper (a slit, a dot, a highlight) turn to ink, so they read as pen marks; a larger white area
    // (a screen, a page) stays paper.
    if (s === 'paper') s = 'ink'
    if (f === 'paper' && s === 'none' && extent(el) < size * 0.2) f = 'ink'
    const w = round((el.w || 2) * weight, 2)
    for (const sub of subpathsOf(el)) {
      const rs = resample(sub, step)
      if (rs.length < 2) continue
      const xs = rs.map((m) => m.p[0])
      const ys = rs.map((m) => m.p[1])
      const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
      const amp = base * wobbleAmp * Math.min(1, 0.35 + span / base)
      const wv = wobble(rs, sub.closed, amp, rnd, base)
      if (sub.closed && wv.length > 3) {
        const P = wv.map((m) => m.p)
        // The area, filled, with its outline.
        out.push(pathOf(toD(wv, true), f, s, w, el.dash))
        if (s !== 'none' && !el.dash) {
          // The pen runs on a little past where it started.
          const k = Math.max(2, Math.floor(wv.length / 10))
          const nx = rnd(-1, 1) * amp * 1.5
          const ny = rnd(-1, 1) * amp * 1.5
          const tail = wv.slice(0, k + 1).map((m, i) => ({ p: [m.p[0] + nx * (i / k), m.p[1] + ny * (i / k)] as Pt, corner: false }))
          out.push(pathOf(toD(tail, false), 'none', s, w))
        }
        const A = Math.abs(area(P))
        const filled = f !== 'none' && f !== 'line'
        if (!calm && filled && s !== 'none' && A > def.vw * def.vh * 0.05) out.push(...hatches(P, base, rnd, w))
        if (!calm && filled && A > def.vw * def.vh * 0.18) out.push(...speckle(P, base, rnd))
      } else out.push(pathOf(toD(wv, false), 'none', s, w, el.dash))
    }
  }
  const { native: _native, ...rest } = def
  void _native
  return { ...rest, elements: out }
}

// ---------- the line drawing ----------

function asPathD(el: ShapeElement): string | null {
  switch (el.t) {
    case 'path':
      return el.d
    case 'rect':
      return roundedRect(el.x, el.y, el.width, el.height, el.rx ?? 0)
    case 'circle':
    case 'ellipse': {
      const rx = el.t === 'circle' ? el.r : el.rx
      const ry = el.t === 'circle' ? el.r : el.ry
      const { cx, cy } = el
      return `M${fmt(cx - rx)} ${fmt(cy)}A${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + rx)} ${fmt(cy)}A${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx - rx)} ${fmt(cy)}Z`
    }
    default:
      return null
  }
}

type Move = { tx: number; ty: number; sx?: number; sy?: number }

/** The six numbers of a placement matrix, when that is what it is; null otherwise. */
function matrixNumbers(m: unknown): Matrix | null {
  return Array.isArray(m) && m.length === 6 && m.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (m as Matrix) : null
}

/** A part's own colour (`#rrggbb`, since 0.13.0): it keeps it in every look. */
const own = (paint: Paint | undefined): boolean => typeof paint === 'string' && /^#[0-9a-f]{6}$/i.test(paint)

/**
 * How a part's colour patch is moved: shifted down and right by `off`, unless the part of it that sticks out would lie
 * over a line drawn before (it would hide that line); then it stays inside the part's box, shrunk by `off`.
 */
function patchMove(el: ShapeElement, off: number, drawn: ShapeElement[]): Move {
  const areas = subpathsOf(el)
    .filter((s) => s.closed || s.pts.length > 2)
    .map((s) => s.pts)
  const moved = areas.map((pts) => pts.map(([x, y]) => [x + off, y + off] as Pt))
  const all = areas.flat()
  if (!all.length) return { tx: off, ty: off }
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const step = Math.max(1, off / 2)
  for (const other of drawn) {
    for (const sub of subpathsOf(other)) {
      for (const { p } of resample(sub, step)) {
        const [x, y] = p
        // Only points in the shifted box can lie under the patch.
        if (x < x0 + off || x > x1 + off || y < y0 + off || y > y1 + off) continue
        if (moved.some((m) => inside(m, x, y)) && !areas.some((a) => inside(a, x, y))) {
          const sx = x1 > x0 ? Math.max(0.05, (x1 - x0 - off) / (x1 - x0)) : 1
          const sy = y1 > y0 ? Math.max(0.05, (y1 - y0 - off) / (y1 - y0)) : 1
          return { tx: round(x0 + off - sx * x0, 2), ty: round(y0 + off - sy * y0, 2), sx: round(sx, 4), sy: round(sy, 4) }
        }
      }
    }
  }
  return { tx: off, ty: off }
}

/** A path's own move followed by `then`, as one move of the path's numbers (a turned part: as its matrix). */
function composed(el: ShapeElement, then: Move): Move | { m: Matrix } {
  if (el.t !== 'path') return then
  const m = matrixNumbers(el.m)
  if (m) {
    const sx = then.sx ?? 1
    const sy = then.sy ?? 1
    return { m: [sx * m[0], sy * m[1], sx * m[2], sy * m[3], round(sx * m[4] + then.tx, 2), round(sy * m[5] + then.ty, 2)] }
  }
  const t1x = el.tx ?? 0
  const t1y = el.ty ?? 0
  const s1x = el.sx ?? 1
  const s1y = el.sy ?? 1
  const s2x = then.sx ?? 1
  const s2y = then.sy ?? 1
  const out: Move = { tx: round(then.tx + s2x * t1x, 2), ty: round(then.ty + s2y * t1y, 2) }
  if (s1x * s2x !== 1) out.sx = round(s1x * s2x, 4)
  if (s1y * s2y !== 1) out.sy = round(s1y * s2y, 4)
  return out
}

/**
 * The line look: every part as an even line in the line colour; the fill colour lies behind each filled part as a
 * shifted patch (nothing when the item has no fill). Parts are drawn back to front as in the smooth shape: an area
 * covers what lies behind it in the board's colour, so hidden lines stay hidden.
 */
export function lineShape(def: ShapeDef, offset = 0.06): ShapeDef {
  const size = Math.max(def.vw, def.vh)
  const small = Math.min(def.vw, def.vh)
  const off = round(Math.min(size * offset, small * 0.12), 1)
  const out: ShapeElement[] = []
  const drawn: ShapeElement[] = []
  for (const el of def.elements) {
    const f: Paint = el.t !== 'line' ? (el.f ?? 'fill') : 'none'
    const s: Paint = el.s ?? 'line'
    const w = round(Math.max(1.6, Math.min(2.4, el.w || 2)), 2)
    const d = asPathD(el)
    if (own(f)) {
      // A part in its own colour stays as drawn: a patch or a stroke of that colour, its line evened out.
      out.push(s === 'none' ? { ...el } : ({ ...el, s: own(s) ? s : 'line', w } as ShapeElement))
      drawn.push(el)
      continue
    }
    if (f === 'line') {
      // A dark part stays dark (a tyre, a pupil), with an even line when it has one.
      out.push(s === 'none' ? { ...el } : ({ ...el, s: 'line', w } as ShapeElement))
      continue
    }
    if (s === 'none' && (f === 'paper' || f === 'ink') && el.t === 'circle' && el.r < size * 0.05) {
      out.push({ ...el, f: 'line' }) // a small dot stays a dot
      continue
    }
    if (f === 'fill' && d) {
      out.push({ ...el, f: 'paper', s: 'none' } as ShapeElement) // covers what lies behind
      out.push({ t: 'path', d, f: 'fill', s: 'none', ...composed(el, patchMove(el, off, drawn)) })
      out.push({ ...el, f: 'none', s: 'line', w } as ShapeElement)
      drawn.push(el)
      continue
    }
    if (s === 'none' && (f === 'none' || f === 'soft')) {
      // An unseen area (a hit area) stays unseen; a faint one only covers what lies behind.
      out.push(f === 'none' ? { ...el } : ({ ...el, f: 'paper' } as ShapeElement))
      continue
    }
    const next = { ...el, s: s === 'line' || s === 'ink' || s === 'paper' || s === 'none' ? 'line' : s, w } as ShapeElement
    if (next.t !== 'line') next.f = f === 'paper' || f === 'soft' || f === 'ink' ? 'paper' : 'none'
    out.push(next)
    drawn.push(el)
  }
  const { native: _native, ...rest } = def
  void _native
  return { ...rest, elements: out }
}

// ---------- shapes on the board ----------

const done = new WeakMap<ShapeDef, Map<Look, ShapeDef>>()

/** A shape in a look, worked out once per drawing and kept. `key` is its key (`package/shape`). */
export function styled(def: ShapeDef, key: string, look: Look): ShapeDef {
  if (look === 'smooth') return def
  let looks = done.get(def)
  if (!looks) {
    looks = new Map()
    done.set(def, looks)
  }
  let out = looks.get(look)
  if (!out) {
    out = look === 'sketch' ? sketchShape(def, key, CALM.has(key.split('/')[0])) : lineShape(def)
    looks.set(look, out)
  }
  return out
}

const natives = new Map<string, ShapeDef>()

/**
 * One of the board's own shapes as a drawing of the package format, at its size (its corners do not stretch), for the
 * sketch and the line look. Its line is as thick as the smooth one's (`LibShape` draws 2 as 0.8 of the item's weight).
 */
export function nativeDef(kind: ShapeKind, w: number, h: number): ShapeDef {
  const W = Math.max(1, Math.round(w))
  const H = Math.max(1, Math.round(h))
  const key = `${kind}|${W}|${H}`
  let def = natives.get(key)
  if (!def) {
    if (natives.size > 400) natives.clear()
    def = { id: kind, name: { en: kind }, vw: W, vh: H, elements: [{ t: 'path', d: shapePath(kind, W, H), f: 'fill', s: 'line', w: 2.5 }] }
    natives.set(key, def)
  }
  return def
}
