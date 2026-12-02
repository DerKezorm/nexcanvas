/**
 * Tools and crafts: hand tools (most drawn at a slant, handles in the fill, metal pale), power tools, measuring,
 * fasteners, painting and decorating, the building site, sewing and soldering.
 */
import { BELOW, circle, ellipse, mark, path, polygonPoints, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'tools', name: { de: 'Werkzeug und Handwerk', en: 'Tools and crafts' } }

const RED = '#f87171'
const ORANGE = '#fb923c'
const WOOD = '#fdba74'
const GOLD = '#fbbf24'
const YELLOW = '#fde047'
const GREEN = '#4ade80'
const BLUE = '#60a5fa'
const GREY = '#a1a1aa'

type Pt = [number, number]
const r1 = (n: number) => Math.round(n * 10) / 10
const tokens = (d: string) => d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? []

/** Moves the points of a path of absolute M, L, Q, C, A and Z; `turn` turns the arcs along, `scale` sizes their radii. */
function mapPath(d: string, f: (p: Pt) => Pt, scale: number, turn: number): string {
  const t = tokens(d)
  const num = () => Number(t[i++])
  const pt = () => f([num(), num()]).map(r1).join(' ')
  let out = ''
  let cmd = ''
  let i = 0
  while (i < t.length) {
    if (/[A-Za-z]/.test(t[i])) {
      cmd = t[i++]
      out += cmd
      if (cmd === 'Z') continue
    }
    if (cmd === 'M' || cmd === 'L') out += pt()
    else if (cmd === 'Q') out += `${pt()} ${pt()}`
    else if (cmd === 'C') out += `${pt()} ${pt()} ${pt()}`
    else if (cmd === 'A') {
      const rx = num() * scale
      const ry = num() * scale
      const rot = num() + turn
      const large = num()
      const sweep = num()
      out += `${r1(rx)} ${r1(ry)} ${r1(rot)} ${large} ${sweep} ${pt()}`
    } else throw new Error(`tools: ${cmd} in ${d}`)
  }
  return out
}

/** Points along an SVG arc, for the bounds. */
function arcPoints([x1, y1]: Pt, rx: number, ry: number, deg: number, fa: number, fs: number, [x2, y2]: Pt): Pt[] {
  const phi = (deg * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const xp = cos * dx + sin * dy
  const yp = -sin * dx + cos * dy
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry)
  if (lam > 1) {
    rx *= Math.sqrt(lam)
    ry *= Math.sqrt(lam)
  }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp
  let co = Math.sqrt(Math.max(0, num / (rx * rx * yp * yp + ry * ry * xp * xp)))
  if (fa === fs) co = -co
  const cxp = (co * rx * yp) / ry
  const cyp = (-co * ry * xp) / rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry)
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry)
  if (!fs && dt > 0) dt -= 2 * Math.PI
  else if (fs && dt < 0) dt += 2 * Math.PI
  return Array.from({ length: 25 }, (_, k) => {
    const a = t1 + (dt * k) / 24
    return [cx + rx * Math.cos(a) * cos - ry * Math.sin(a) * sin, cy + rx * Math.cos(a) * sin + ry * Math.sin(a) * cos] as Pt
  })
}

/** Points along a path, curves sampled, for the bounds. */
function pathPoints(d: string): Pt[] {
  const t = tokens(d)
  const num = () => Number(t[i++])
  const pair = (): Pt => [num(), num()]
  const pts: Pt[] = []
  let cur: Pt = [0, 0]
  let start: Pt = [0, 0]
  let cmd = ''
  let i = 0
  while (i < t.length) {
    if (/[A-Za-z]/.test(t[i])) {
      cmd = t[i++]
      if (cmd === 'Z') {
        cur = start
        continue
      }
    }
    if (cmd === 'M' || cmd === 'L') {
      cur = pair()
      if (cmd === 'M') start = cur
      pts.push(cur)
    } else if (cmd === 'Q' || cmd === 'C') {
      const c = cmd === 'Q' ? [pair()] : [pair(), pair()]
      const e = pair()
      const ctrl = [cur, ...c, e]
      for (let k = 1; k <= 10; k++) {
        const s = k / 10
        let p = ctrl
        while (p.length > 1) p = p.slice(1).map((q, j) => [p[j][0] + (q[0] - p[j][0]) * s, p[j][1] + (q[1] - p[j][1]) * s] as Pt)
        pts.push(p[0])
      }
      cur = e
    } else if (cmd === 'A') {
      const rx = num()
      const ry = num()
      const rot = num()
      const fa = num()
      const fs = num()
      const e = pair()
      pts.push(...arcPoints(cur, rx, ry, rot, fa, fs, e))
      cur = e
    } else throw new Error(`tools: ${cmd} in ${d}`)
  }
  return pts
}

const rectPath = (x: number, y: number, w: number, h: number, r = 0) =>
  r
    ? `M${x + r} ${y}L${x + w - r} ${y}A${r} ${r} 0 0 1 ${x + w} ${y + r}L${x + w} ${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}L${x + r} ${y + h}A${r} ${r} 0 0 1 ${x} ${y + h - r}L${x} ${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
    : `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`

const look = (el: ShapeElement) => ({ f: 'f' in el ? el.f : undefined, s: el.s, w: el.w, dash: el.dash })

/** One element moved by f (a turn by `turn` degrees, a scale by `scale`, a shift). */
function moveEl(el: ShapeElement, f: (p: Pt) => Pt, scale: number, turn: number): ShapeElement {
  const asPath = (d: string): ShapeElement => {
    const { f: fill, s, w, dash } = look(el)
    return { t: 'path', d: mapPath(d, f, scale, turn), ...(fill ? { f: fill } : {}), ...(s ? { s } : {}), ...(w ? { w } : {}), ...(dash ? { dash } : {}) }
  }
  if (el.t === 'path') return { ...el, d: mapPath(el.d, f, scale, turn) }
  if (el.t === 'circle') {
    const [cx, cy] = f([el.cx, el.cy])
    return { ...el, cx: r1(cx), cy: r1(cy), r: r1(el.r * scale) }
  }
  if (el.t === 'line') {
    const [x1, y1] = f([el.x1, el.y1])
    const [x2, y2] = f([el.x2, el.y2])
    return { ...el, x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2) }
  }
  if (el.t === 'rect') {
    if (turn % 360 !== 0) return asPath(rectPath(el.x, el.y, el.width, el.height, el.rx))
    const [x, y] = f([el.x, el.y])
    return { ...el, x: r1(x), y: r1(y), width: r1(el.width * scale), height: r1(el.height * scale), ...(el.rx ? { rx: r1(el.rx * scale) } : {}) }
  }
  if (turn % 360 !== 0) return asPath(`M${el.cx - el.rx} ${el.cy}A${el.rx} ${el.ry} 0 1 0 ${el.cx + el.rx} ${el.cy}A${el.rx} ${el.ry} 0 1 0 ${el.cx - el.rx} ${el.cy}Z`)
  const [cx, cy] = f([el.cx, el.cy])
  return { ...el, cx: r1(cx), cy: r1(cy), rx: r1(el.rx * scale), ry: r1(el.ry * scale) }
}

/** Elements turned by `deg` degrees (clockwise) around 0, 0, then shifted by dx, dy. */
const tilt = (deg: number, elements: ShapeElement[], dx = 0, dy = 0): ShapeElement[] => {
  const a = (deg * Math.PI) / 180
  const f = ([x, y]: Pt): Pt => [x * Math.cos(a) - y * Math.sin(a) + dx, x * Math.sin(a) + y * Math.cos(a) + dy]
  return elements.map((el) => moveEl(el, f, 1, deg))
}

/** Where an element reaches. */
function extent(el: ShapeElement): Pt[] {
  if (el.t === 'path') return pathPoints(el.d)
  if (el.t === 'rect') return [[el.x, el.y], [el.x + el.width, el.y + el.height]]
  if (el.t === 'circle') return [[el.cx - el.r, el.cy - el.r], [el.cx + el.r, el.cy + el.r]]
  if (el.t === 'ellipse') return [[el.cx - el.rx, el.cy - el.ry], [el.cx + el.rx, el.cy + el.ry]]
  return [[el.x1, el.y1], [el.x2, el.y2]]
}

/** Scales the drawing so its long side is about `size`, and moves it into its box: the box fits the strokes too. */
function fit(elements: ShapeElement[], size: number) {
  const parts = elements.map((el) => ({ pts: extent(el), m: el.s === 'none' ? 0 : (el.w ?? 2) / 2 }))
  const all = parts.flatMap((p) => p.pts)
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  const s = (size - 4) / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  const lo: Pt = [Infinity, Infinity]
  const hi: Pt = [-Infinity, -Infinity]
  for (const { pts, m } of parts)
    for (const [x, y] of pts) {
      lo[0] = Math.min(lo[0], x * s - m)
      lo[1] = Math.min(lo[1], y * s - m)
      hi[0] = Math.max(hi[0], x * s + m)
      hi[1] = Math.max(hi[1], y * s + m)
    }
  const vw = Math.ceil(hi[0] - lo[0] + 2)
  const vh = Math.ceil(hi[1] - lo[1] + 2)
  const dx = (vw - (hi[0] - lo[0])) / 2 - lo[0]
  const dy = (vh - (hi[1] - lo[1])) / 2 - lo[1]
  return { vw, vh, elements: elements.map((el) => moveEl(el, ([x, y]) => [x * s + dx, y * s + dy], s, 0)) }
}

/** A thing of fixed proportions, words below; drawn anywhere, then fitted to a box of about `size`. */
const item = (id: string, de: string, en: string, fill: string, words: string[], elements: ShapeElement[], size = 100): ShapeDef => {
  const box = fit(elements, size)
  return { id, name: { de, en }, words, vw: box.vw, vh: box.vh, keep: true, elements: box.elements, text: BELOW, fill }
}

/** A tool drawn upright (its head at the top), turned to lie slanted. */
const slanted = (id: string, de: string, en: string, fill: string, words: string[], elements: ShapeElement[], deg = 45, size = 100) =>
  item(id, de, en, fill, words, tilt(deg, elements), size)

const dark = { f: 'line', s: 'none' } as const
const metal = { f: 'soft' } as const
const shiny = { f: 'paper' } as const

/** A coloured thread or cable: the dark line with the fill inside. */
const thread = (d: string): ShapeElement[] => [path(d, { f: 'none', s: 'line', w: 5 }), path(d, { f: 'none', s: 'fill', w: 2.4 })]

/** A saw blade: `n` slanted teeth between radius `inner` and `outer`. */
const sawTeeth = (n: number, cx: number, cy: number, outer: number, inner: number) => {
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n
    const b = ((i + 0.8) * 2 * Math.PI) / n
    pts.push([cx + Math.cos(a) * inner, cy + Math.sin(a) * inner], [cx + Math.cos(b) * outer, cy + Math.sin(b) * outer])
  }
  return through(pts)
}

/** A bar of width `w` from one point to another (a limb of the folding rule). */
const bar = ([x1, y1]: Pt, [x2, y2]: Pt, w: number) => {
  const len = Math.hypot(x2 - x1, y2 - y1)
  const nx = (-(y2 - y1) / len) * (w / 2)
  const ny = ((x2 - x1) / len) * (w / 2)
  return through([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]])
}

/** Ticks along a bar's edge, every `step` units, every other one longer. */
const ticks = ([x1, y1]: Pt, [x2, y2]: Pt, w: number, step: number) => {
  const len = Math.hypot(x2 - x1, y2 - y1)
  const ux = (x2 - x1) / len
  const uy = (y2 - y1) / len
  const nx = -uy
  const ny = ux
  let d = ''
  for (let k = 1, at = step; at < len - step / 2; k++, at += step) {
    const x = x1 + ux * at + nx * (w / 2)
    const y = y1 + uy * at + ny * (w / 2)
    const l = k % 2 ? w * 0.3 : w * 0.5
    d += `M${r1(x)} ${r1(y)}L${r1(x - nx * l)} ${r1(y - ny * l)}`
  }
  return mark(d, 1.3)
}

const hand: ShapeDef[] = [
  slanted('hammer', 'Hammer', 'Hammer', WOOD, ['hammer', 'nagel', 'werkzeug', 'tool', 'handwerk'], [
    rect(-7, 18, 14, 88, { rx: 6 }),
    mark('M-7 84L7 84M-7 91L7 91', 1.5),
    path('M-32 -3L-21 -3L-21 3L8 3Q30 3 42 22L34 28Q27 17 8 21L-21 21L-21 27L-32 27Z', metal),
  ]),
  slanted('wrench', 'Schraubenschlüssel', 'Wrench', BLUE, ['schraubenschluessel', 'maulschluessel', 'schluessel', 'wrench', 'spanner', 'reparatur'], [
    rect(-7, 8, 14, 76, { rx: 3 }),
    path('M-6.5 -16.7A18 18 0 1 0 6.5 -16.7L6.5 -3L-6.5 -3Z'),
    circle(0, 92, 15),
    circle(0, 92, 7, shiny),
  ]),
  slanted('screwdriver', 'Schraubendreher', 'Screwdriver', RED, ['schraubendreher', 'schraubenzieher', 'schrauben', 'screwdriver', 'werkzeug'], [
    path('M-2.5 -4L2.5 -4L4 6L4 50L-4 50L-4 6Z', metal),
    rect(-8, 46, 16, 9, { rx: 2, ...metal }),
    path('M-10 54L10 54Q14 54 14 60L14 100Q14 112 0 112Q-14 112 -14 100L-14 60Q-14 54 -10 54Z'),
    mark('M-6 64L-6 100M0 64L0 102M6 64L6 100', 1.6),
  ]),
  slanted('pliers', 'Zange', 'Pliers', RED, ['zange', 'kombizange', 'greifen', 'pliers', 'werkzeug'], [
    path('M-2 0L2 0Q12 24 12 46L-12 46Q-12 24 -2 0Z', metal),
    stroke('M0 6L0 38', 1.5),
    path('M-11 48Q-15 80 -26 112Q-21 118 -15 114Q-4 84 -1 52Z'),
    path('M11 48Q15 80 26 112Q21 118 15 114Q4 84 1 52Z'),
    circle(0, 48, 9, metal),
    circle(0, 48, 3, dark),
  ], 0),
  item('drill', 'Akkuschrauber', 'Cordless drill', ORANGE, ['bohrmaschine', 'akkuschrauber', 'bohren', 'drill', 'werkzeug', 'heimwerken'], [
    rect(80, 24, 30, 6, { rx: 2, ...shiny }),
    path('M64 15L84 19L84 35L64 39Z', metal),
    stroke('M71 17L71 37M77 18L77 36', 1.3),
    rect(44, 48, 12, 10, { rx: 2, ...dark }),
    path('M24 40L16 84L44 84L52 40Z'),
    rect(8, 82, 46, 16, { rx: 3 }),
    mark('M8 89L54 89', 1.4),
    rect(4, 8, 64, 38, { rx: 12 }),
    mark('M16 18L16 36M23 18L23 36', 1.6),
  ]),
  item('handsaw', 'Säge', 'Handsaw', WOOD, ['saege', 'fuchsschwanz', 'saegen', 'saw', 'holz'], tilt(-12, [
    path(`M30 8L126 22L126 33${Array.from({ length: 16 }, (_, k) => `L${r1(123 - k * 6)} ${r1(36 + k * 0.85)}L${r1(120 - k * 6)} ${r1(33 + k * 0.85)}`).join('')}L30 50Z`, shiny),
    path('M8 2L30 2Q44 2 44 14L44 48Q44 60 32 60L12 60Q2 60 2 50L2 10Q2 2 8 2Z'),
    path('M14 16Q14 12 18 12L26 12Q32 12 32 18L32 42Q32 48 26 48L18 48Q14 48 14 44Z', shiny),
  ])),
  item('saw-blade', 'Sägeblatt', 'Saw blade', GREY, ['kreissaege', 'saegeblatt', 'saege', 'circular saw', 'blade'], [
    path(sawTeeth(20, 50, 50, 48, 40)),
    circle(50, 50, 28, { f: 'none', s: 'ink', w: 1.5 }),
    circle(50, 50, 9, shiny),
  ], 90),
  slanted('axe', 'Axt', 'Axe', WOOD, ['axt', 'beil', 'holz', 'hacken', 'axe'], [
    path('M-6 14L6 14Q4 60 8 108Q8 114 1 114Q-5 114 -5 108Q-8 60 -6 14Z'),
    path('M-10 2L8 2Q22 -2 34 -12Q44 12 34 40Q22 30 8 28L-10 28Z', metal),
  ]),
  item('spirit-level', 'Wasserwaage', 'Spirit level', GREEN, ['wasserwaage', 'waage', 'gerade', 'level', 'messen'], [
    rect(2, 2, 136, 28, { rx: 4 }),
    rect(2, 2, 10, 28, { rx: 4, ...dark }),
    rect(128, 2, 10, 28, { rx: 4, ...dark }),
    rect(52, 7, 36, 18, { rx: 9, ...shiny }),
    circle(70, 16, 5, { f: 'soft', w: 1.2 }),
    stroke('M62 7L62 25M78 7L78 25', 1.4),
    rect(24, 10, 18, 12, { rx: 6, ...shiny }),
    rect(98, 10, 18, 12, { rx: 6, ...shiny }),
  ], 120),
  item('folding-rule', 'Zollstock', 'Folding rule', YELLOW, ['zollstock', 'meterstab', 'messen', 'folding rule', 'massstab'], (() => {
    const p: Pt[] = [[6, 78], [50, 84], [64, 42], [106, 48], [118, 8]]
    return p.slice(1).flatMap((q, k) => [path(bar(p[k], q, 13)), ticks(p[k], q, 13, 6)]).concat(p.slice(1, -1).map(([x, y]) => circle(x, y, 2.6, dark)))
  })(), 110),
  item('tape-measure', 'Maßband', 'Tape measure', GOLD, ['massband', 'bandmass', 'messen', 'tape measure', 'laenge'], [
    rect(50, 64, 54, 14, shiny),
    stroke('M60 64L60 69M68 64L68 71M76 64L76 69M84 64L84 71M92 64L92 69', 1.3),
    rect(100, 58, 6, 22, { rx: 1.5, ...dark }),
    rect(40, 2, 20, 10, { rx: 3, ...dark }),
    path('M16 8L62 8Q76 8 76 22L76 78L16 78Q2 78 2 64L2 22Q2 8 16 8Z'),
    circle(39, 43, 23, { f: 'none', s: 'ink', w: 1.6 }),
    circle(39, 43, 7, shiny),
  ]),
]

const fasteners: ShapeDef[] = [
  item('screw', 'Schraube', 'Screw', GREY, ['schraube', 'gewinde', 'befestigen', 'screw', 'schrauben'], [
    path(through([
      ...Array.from({ length: 8 }, (_, k): Pt[] => [[5, 12 + k * 8], [9.5, 16 + k * 8]]).flat(),
      [5, 76], [0, 94], [-5, 76],
      ...Array.from({ length: 8 }, (_, k): Pt[] => [[-9.5, 72 - k * 8], [-5, 68 - k * 8]]).flat(),
    ])),
    mark(Array.from({ length: 7 }, (_, k) => `M-9.5 ${24 + k * 8}L9.5 ${16 + k * 8}`).join(''), 1.3),
    path('M-17 0L17 0L15 4L5 13L-5 13L-15 4Z'),
    rect(-2.5, -1, 5, 6, { rx: 1, ...dark }),
  ], 80),
  item('nut', 'Mutter', 'Nut', GREY, ['mutter', 'schraubenmutter', 'sechskant', 'nut', 'bolt'], [
    path(through(polygonPoints(6, 40, 40, 38).map(([x, y]) => [y, x] as Pt))),
    circle(40, 40, 22, { f: 'none', s: 'ink', w: 1.5 }),
    circle(40, 40, 15, shiny),
  ], 70),
  item('nail', 'Nagel', 'Nail', GREY, ['nagel', 'naegel', 'nageln', 'nail', 'befestigen'], [
    path('M-4.5 5L4.5 5L4.5 76L0 96L-4.5 76Z'),
    rect(-15, 0, 30, 7, { rx: 2.5 }),
  ], 84),
]

const paint: ShapeDef[] = [
  item('toolbox', 'Werkzeugkasten', 'Toolbox', RED, ['werkzeugkasten', 'werkzeugkiste', 'werkzeug', 'toolbox', 'kasten'], [
    path('M30 22L30 8Q30 2 36 2L64 2Q70 2 70 8L70 22L62 22L62 10L38 10L38 22Z'),
    path('M12 18L88 18L96 38L4 38Z'),
    rect(4, 36, 92, 46, { rx: 4 }),
    rect(18, 30, 12, 14, { rx: 2, ...shiny }),
    rect(70, 30, 12, 14, { rx: 2, ...shiny }),
  ]),
  slanted('paintbrush', 'Pinsel', 'Paintbrush', BLUE, ['pinsel', 'malerpinsel', 'streichen', 'malen', 'paintbrush', 'renovieren'], [
    rect(-9, 0, 18, 48, { rx: 8 }),
    circle(0, 10, 3, shiny),
    path('M-7 46L7 46L12 60L-12 60Z'),
    rect(-17, 58, 34, 18, { rx: 2, ...metal }),
    path('M-17 76L17 76L17 100Q17 106 11 106L-11 106Q-17 106 -17 100Z', shiny),
    path('M-17 90Q-11 96 -5 90Q1 84 7 90Q12 95 17 90L17 100Q17 106 11 106L-11 106Q-17 106 -17 100Z'),
  ], -135),
  item('paint-roller', 'Farbrolle', 'Paint roller', '#2dd4bf', ['farbrolle', 'roller', 'streichen', 'wand', 'paint roller', 'renovieren'], [
    stroke('M88 17L96 17L96 44L50 44L50 56', 3.5),
    rect(4, 4, 86, 26, { rx: 7 }),
    mark('M18 4L18 30', 1.4),
    rect(45, 52, 10, 8, { rx: 2, ...metal }),
    rect(42, 58, 16, 44, { rx: 7 }),
  ]),
  item('paint-bucket', 'Farbeimer', 'Paint bucket', BLUE, ['farbeimer', 'eimer', 'farbe', 'streichen', 'paint', 'bucket'], [
    stroke('M8 32C8 2 92 2 92 32', 2.5),
    path('M6 30L14 94Q14 98 18 98L82 98Q86 98 86 94L94 30Z', shiny),
    path('M6 30L94 30L92.4 44Q90 50 84 48Q79 46 78 54L78 64Q78 70 72 70Q66 70 66 64L66 52Q65 46 58 48Q48 51 40 47Q34 44 30 50L30 56Q30 62 24 62Q18 62 18 56L18 50Q17 44 7.6 44Z'),
    ellipse(50, 30, 46, 9, shiny),
    ellipse(50, 30, 39, 5.5),
  ]),
  slanted('putty-knife', 'Spachtel', 'Putty knife', ORANGE, ['spachtel', 'spachteln', 'kratzen', 'putty knife', 'renovieren'], [
    path('M-26 0L26 0L12 42L-12 42Z', shiny),
    rect(-12, 40, 24, 10, { rx: 2, ...metal }),
    path('M-10 50L10 50Q13 72 12 94Q12 102 0 102Q-12 102 -12 94Q-13 72 -10 50Z'),
    circle(0, 92, 3.5, shiny),
  ]),
]

const site: ShapeDef[] = [
  item('ladder', 'Leiter', 'Ladder', ORANGE, ['leiter', 'steigen', 'hoch', 'ladder', 'sprossen'], [
    ...[16, 40, 64, 88].map((y) => rect(10, y, 50, 8, { rx: 2 })),
    rect(2, 2, 12, 116, { rx: 4 }),
    rect(56, 2, 12, 116, { rx: 4 }),
  ], 110),
  item('hard-hat', 'Schutzhelm', 'Hard hat', YELLOW, ['helm', 'schutzhelm', 'bauhelm', 'baustelle', 'hard hat', 'sicherheit'], [
    path('M12 60Q12 12 50 10Q88 12 88 60Z'),
    path('M40 11Q50 6 60 11L62 58L38 58Z'),
    rect(2, 54, 96, 12, { rx: 6 }),
  ], 96),
  item('work-glove', 'Arbeitshandschuh', 'Work glove', GOLD, ['handschuh', 'arbeitshandschuh', 'schutz', 'glove', 'garten'], [
    path('M22 78L22 56Q10 50 6 40Q4 30 14 30Q20 30 26 42L26 14Q26 6 33 6Q40 6 40 14L40 36L41 8Q41 0 48 0Q55 0 55 8L55 36L56 12Q56 4 62 4Q69 4 69 12L69 40L70 24Q70 18 75 18Q81 18 81 24L81 56Q81 70 66 78Z'),
    mark('M27 50Q50 56 80 50', 1.5),
    rect(18, 74, 52, 24, { rx: 4 }),
    mark('M18 82L70 82M18 90L70 90', 1.4),
  ]),
  item('wheelbarrow', 'Schubkarre', 'Wheelbarrow', GREEN, ['schubkarre', 'karre', 'garten', 'baustelle', 'wheelbarrow'], [
    stroke('M34 54L30 86L22 86', 4),
    stroke('M2 36L92 74', 4),
    path('M10 28L110 28L88 62L30 64Z'),
    rect(6, 22, 108, 10, { rx: 4 }),
    circle(92, 76, 15, dark),
    circle(92, 76, 6, shiny),
  ], 110),
  slanted('shovel', 'Schaufel', 'Shovel', WOOD, ['schaufel', 'spaten', 'graben', 'garten', 'shovel'], [
    rect(-15, -4, 30, 24, { rx: 7 }),
    rect(-8, 2, 16, 10, { rx: 4, ...shiny }),
    rect(-5, 18, 10, 72),
    path('M-7 84L7 84L11 96L-11 96Z', metal),
    path('M-22 94L22 94L22 124Q22 138 0 148Q-22 138 -22 124Z', metal),
  ], -45),
  slanted('trowel', 'Maurerkelle', 'Trowel', ORANGE, ['kelle', 'maurerkelle', 'mauern', 'baustelle', 'trowel'], [
    rect(-3, 50, 6, 20, metal),
    path('M0 0Q14 22 26 54Q13 60 0 60Q-13 60 -26 54Q-14 22 0 0Z', metal),
    rect(-8, 66, 16, 8, { rx: 2, ...metal }),
    path('M-7 72L7 72Q10 88 8 102Q8 108 0 108Q-8 108 -8 102Q-10 88 -7 72Z'),
  ]),
  item('bricks', 'Ziegelsteine', 'Bricks', '#ff8a70', ['ziegel', 'ziegelsteine', 'mauer', 'bauen', 'bricks', 'stein'], [
    rect(2, 50, 36, 20, { rx: 2 }),
    rect(40, 50, 36, 20, { rx: 2 }),
    rect(78, 50, 36, 20, { rx: 2 }),
    rect(21, 28, 36, 20, { rx: 2 }),
    rect(59, 28, 36, 20, { rx: 2 }),
    rect(40, 6, 36, 20, { rx: 2 }),
  ], 110),
]

const craft: ShapeDef[] = [
  item('tape-roll', 'Klebeband', 'Tape roll', '#fde68a', ['klebeband', 'kreppband', 'abkleben', 'tape', 'kleben'], [
    path('M44 68L102 68L106 72L102 76L106 80L103 84L44 84Z'),
    circle(44, 44, 40),
    circle(44, 44, 31, { f: 'none', s: 'ink', w: 1.4 }),
    circle(44, 44, 22, metal),
    circle(44, 44, 16, shiny),
  ]),
  item('needle-thread', 'Nadel und Faden', 'Needle and thread', '#f472b6', ['nadel', 'faden', 'naehen', 'garn', 'needle', 'sewing'], [
    rect(10, 2, 56, 12, { rx: 3, ...shiny }),
    rect(16, 12, 44, 58),
    mark('M16 26L60 20M16 38L60 32M16 50L60 44M16 62L60 56', 1.4),
    rect(10, 68, 56, 12, { rx: 3, ...shiny }),
    ...thread('M60 52Q86 62 100 52Q110 42 98 30'),
    ...tilt(45, [
      path('M0 -52Q3.5 -46 3.5 -38L3.5 42L0 56L-3.5 42L-3.5 -38Q-3.5 -46 0 -52Z', shiny),
      rect(-1.3, -46, 2.6, 11, { rx: 1.3, ...dark }),
    ], 70, 58),
    ...thread('M98 30Q90 22 82 24'),
  ]),
  slanted('soldering-iron', 'Lötkolben', 'Soldering iron', RED, ['loetkolben', 'loeten', 'elektronik', 'soldering iron', 'basteln'], [
    stroke('M0 100Q2 116 -12 120Q-26 124 -26 112', 3),
    path('M0 -6L4 18L-4 18Z', metal),
    rect(-6, 16, 12, 26, { rx: 2, ...metal }),
    rect(-12, 38, 24, 10, { rx: 3, ...metal }),
    path('M-11 46L11 46Q15 62 15 78L15 94Q15 102 7 102L-7 102Q-15 102 -15 94L-15 78Q-15 62 -11 46Z'),
    mark('M-15 76L15 76M-15 84L15 84M-15 92L15 92', 1.5),
  ]),
  item('clamp', 'Schraubzwinge', 'Clamp', BLUE, ['zwinge', 'schraubzwinge', 'klemme', 'clamp', 'holz'], [
    rect(4, 2, 12, 108, { rx: 2, ...metal }),
    rect(2, 2, 66, 16, { rx: 4 }),
    rect(48, 16, 18, 7, { rx: 2, ...metal }),
    rect(55, 38, 6, 34, metal),
    rect(48, 33, 20, 7, { rx: 2, ...metal }),
    rect(0, 60, 22, 24, { rx: 4 }),
    rect(2, 66, 66, 14, { rx: 4 }),
    rect(50, 78, 16, 30, { rx: 7 }),
  ], 100),
]

export const SHAPES: ShapeDef[] = [...hand, ...fasteners, ...paint, ...site, ...craft]
