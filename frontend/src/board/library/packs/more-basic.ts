/**
 * More basic shapes: arc band, archway, U, T, Z and step shapes, spiral, prism, torus, pipe, quarter circle, circle
 * segment and ring segment, square speech bubbles and a shout bubble, frame variants, curved and notched bands, rounded
 * diamond, eight-point star and an upright pill.
 */
import { BLUE, ellipse, LIGHT, outline, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef } from '../types'

export const PACK = { id: 'basic', more: true }

type Pt = [number, number]
type Text = ShapeDef['text']

const r1 = (n: number) => Math.round(n * 10) / 10
const xy = ([x, y]: Pt) => `${r1(x)} ${r1(y)}`
const rad = (deg: number) => (deg * Math.PI) / 180
const polar = (cx: number, cy: number, r: number, deg: number): Pt => [cx + Math.cos(rad(deg)) * r, cy + Math.sin(rad(deg)) * r]

/** A shape from straight corners, with its outline for lines to meet. */
const poly = (id: string, de: string, en: string, words: string[], vw: number, vh: number, points: Pt[], text: Text, fill = BLUE): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  elements: [path(through(points))],
  outline: outline(vw, vh, points),
  text,
  fill,
})

/** A part of a ring between two angles (0 = right, clockwise in the drawing), as one closed path. */
function ringPart(cx: number, cy: number, outer: number, inner: number, from: number, to: number): string {
  const big = to - from > 180 ? 1 : 0
  return `M${xy(polar(cx, cy, outer, from))}A${outer} ${outer} 0 ${big} 1 ${xy(polar(cx, cy, outer, to))}L${xy(polar(cx, cy, inner, to))}A${inner} ${inner} 0 ${big} 0 ${xy(polar(cx, cy, inner, from))}Z`
}

/** A band wound as a spiral from the middle out, with round ends; fitted into a box from 0, 0. */
function spiral(turns: number, pitch: number, width: number, start: number): { d: string; vw: number; vh: number } {
  const k = pitch / (2 * Math.PI)
  const r0 = width * 0.6
  const end = turns * 2 * Math.PI
  const at = (t: number, off: number): Pt => {
    const r = r0 + k * t + off
    return [Math.cos(t + start) * r, Math.sin(t + start) * r]
  }
  const along = (t: number, off: number): Pt => {
    const r = r0 + k * t + off
    const a = t + start
    return [k * Math.cos(a) - r * Math.sin(a), k * Math.sin(a) + r * Math.cos(a)]
  }
  // Bounds from many points of the outer edge and the end cap.
  const xs: number[] = []
  const ys: number[] = []
  for (let t = 0; t <= end; t += 0.02) {
    const [x, y] = at(t, width / 2)
    xs.push(x)
    ys.push(y)
  }
  const tip = at(end, 0)
  const dir = along(end, 0)
  const len = Math.hypot(dir[0], dir[1])
  xs.push(tip[0] + (dir[0] / len) * (width / 2))
  ys.push(tip[1] + (dir[1] / len) * (width / 2))
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const shift = ([x, y]: Pt): Pt => [x - minX, y - minY]
  const step = Math.PI / 6
  const count = Math.ceil(end / step)
  const h = end / count
  const edge = (off: number, back: boolean) => {
    let d = ''
    for (let i = 0; i < count; i++) {
      const a = back ? end - i * h : i * h
      const b = back ? a - h : a + h
      const s = back ? -1 : 1
      const pa = at(a, off)
      const pb = at(b, off)
      const da = along(a, off)
      const db = along(b, off)
      const c1: Pt = [pa[0] + (s * da[0] * h) / 3, pa[1] + (s * da[1] * h) / 3]
      const c2: Pt = [pb[0] - (s * db[0] * h) / 3, pb[1] - (s * db[1] * h) / 3]
      d += `C${xy(shift(c1))} ${xy(shift(c2))} ${xy(shift(pb))}`
    }
    return d
  }
  const half = width / 2
  const d =
    `M${xy(shift(at(0, half)))}` +
    edge(half, false) +
    `A${half} ${half} 0 0 1 ${xy(shift(at(end, -half)))}` +
    edge(-half, true) +
    `A${half} ${half} 0 0 1 ${xy(shift(at(0, half)))}Z`
  return { d, vw: Math.ceil(Math.max(...xs) - minX), vh: Math.ceil(Math.max(...ys) - minY) }
}

const SPIRAL = spiral(2, 19, 10, rad(180))

// Ring segment: a quarter of a ring, the opening upwards like a fan.
const SEG = { R: 99, r: 50 }
const SEG_CX = SEG.R * Math.SQRT1_2
const SEG_CY = SEG.R

// Shout bubble: a jagged oval, the tips a little uneven, one tip drawn out as the tail to the lower left.
const SHOUT_TIPS = [1, 0.9, 0.96, 0.88, 1, 0.91, 0.97, 0.89, 1, 0, 0.94, 0.88, 1, 0.92, 0.97, 0.9]
const SHOUT_DENTS = [0.78, 0.74, 0.79, 0.75, 0.77, 0.74, 0.79, 0.76, 0.78, 0.76, 0.75, 0.79, 0.74, 0.78, 0.75, 0.77]
const SHOUT: Pt[] = SHOUT_TIPS.flatMap((tip, i): Pt[] => {
  const deg = -90 + i * 22.5
  const at = (f: number, d: number): Pt => [72 + Math.cos(rad(d)) * 68 * f, 42 + Math.sin(rad(d)) * 42 * f]
  return [tip ? at(tip, deg) : [24, 100], at(SHOUT_DENTS[i], deg + 11.25)]
})

/** A diamond with rounded corners that still reach the edges of the box. */
function roundDiamond(vw: number, vh: number, f: number): string {
  const a = vw / 2 / (1 - f / 2)
  const b = vh / 2 / (1 - f / 2)
  const c: Pt[] = [[vw / 2, vh / 2 - b], [vw / 2 + a, vh / 2], [vw / 2, vh / 2 + b], [vw / 2 - a, vh / 2]]
  const towards = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
  let d = `M${xy(towards(c[0], c[1], f))}`
  for (let i = 1; i <= 4; i++) {
    const v = c[i % 4]
    d += `L${xy(towards(v, c[i - 1], f))}Q${xy(v)} ${xy(towards(v, c[(i + 1) % 4], f))}`
  }
  return d + 'Z'
}

/** One corner of the corner frame: an L of arm `arm` and width `w`, its corner at x, y, the arms going dx, dy. */
const corner = (x: number, y: number, dx: number, dy: number, arm: number, w: number): string =>
  through([[x, y], [x + dx * arm, y], [x + dx * arm, y + dy * w], [x + dx * w, y + dy * w], [x + dx * w, y + dy * arm], [x, y + dy * arm]])

export const SHAPES: ShapeDef[] = [
  // ---------- Bends and letters ----------
  {
    id: 'arc-band', name: { de: 'Bogen', en: 'Arc band' }, words: ['kreisbogen', 'regenbogen', 'halbring', 'arc', 'rainbow'], vw: 120, vh: 60,
    elements: [path('M0 60A60 60 0 0 1 120 60H92A32 32 0 0 0 28 60Z')], text: { x: 0.32, y: 0.62, w: 0.36, h: 0.38 }, fill: BLUE,
  },
  {
    id: 'archway', name: { de: 'Torbogen', en: 'Archway' }, words: ['tor', 'durchgang', 'portal', 'arch', 'gate'], vw: 100, vh: 120,
    elements: [path('M0 120V50A50 50 0 0 1 100 50V120H74V50A24 24 0 0 0 26 50V120Z')], text: { x: 0.28, y: 0.5, w: 0.44, h: 0.48 }, fill: BLUE,
  },
  poly('u-shape', 'U-Form', 'U-shape', ['u', 'rinne', 'buegel', 'halter'], 100, 100, [[0, 0], [32, 0], [32, 66], [68, 66], [68, 0], [100, 0], [100, 100], [0, 100]], { x: 0.02, y: 0.68, w: 0.96, h: 0.3 }),
  poly('t-shape', 'T-Form', 'T-shape', ['t', 'traeger', 'balken', 'beam'], 100, 100, [[0, 0], [100, 0], [100, 34], [67, 34], [67, 100], [33, 100], [33, 34], [0, 34]], { x: 0.02, y: 0.02, w: 0.96, h: 0.3 }),
  poly('z-shape', 'Z-Form', 'Z-shape', ['z', 'versatz', 'stufe', 'offset'], 120, 80, [[0, 0], [80, 0], [80, 40], [120, 40], [120, 80], [40, 80], [40, 40], [0, 40]], { x: 0.02, y: 0.03, w: 0.63, h: 0.44 }),
  poly('steps', 'Stufenform', 'Steps', ['treppe', 'stufen', 'stairs', 'aufstieg'], 120, 90, [[0, 90], [0, 60], [40, 60], [40, 30], [80, 30], [80, 0], [120, 0], [120, 90]], { x: 0.02, y: 0.69, w: 0.96, h: 0.29 }),
  { id: 'spiral', name: { de: 'Spirale', en: 'Spiral' }, words: ['schnecke', 'wirbel', 'drehung', 'swirl'], vw: SPIRAL.vw, vh: SPIRAL.vh, keep: true, quiet: true, elements: [path(SPIRAL.d)], fill: BLUE },

  // ---------- Bodies ----------
  {
    id: 'prism', name: { de: 'Prisma', en: 'Prism' }, words: ['3d', 'dreiseitig', 'keil', 'koerper'], vw: 130, vh: 90,
    elements: [path(through([[0, 90], [30, 38], [100, 14], [130, 66], [60, 90]])), stroke('M30 38L60 90')],
    outline: outline(130, 90, [[0, 90], [30, 38], [100, 14], [130, 66], [60, 90]]), text: { x: 0.48, y: 0.44, w: 0.35, h: 0.27 }, fill: BLUE,
  },
  {
    id: 'torus', name: { de: 'Torus', en: 'Torus' }, words: ['3d', 'donut', 'ring', 'reifen'], vw: 140, vh: 80,
    elements: [ellipse(70, 40, 70, 40), path('M49.6 42.9Q70 26 90.4 42.9Q70 55.1 49.6 42.9Z', { f: 'paper' }), stroke('M36 32Q70 66 104 32')],
    text: { x: 0.25, y: 0.7, w: 0.5, h: 0.22 }, fill: BLUE,
  },
  {
    id: 'pipe', name: { de: 'Rohr', en: 'Pipe' }, words: ['liegender zylinder', 'roehre', 'leitung', 'tube', '3d'], vw: 140, vh: 70,
    elements: [path('M16 0H124A16 35 0 0 1 124 70H16A16 35 0 0 1 16 0Z'), ellipse(124, 35, 16, 35), ellipse(124, 35, 9, 25, { f: 'paper' })],
    text: { x: 0.08, y: 0.08, w: 0.7, h: 0.84 }, fill: BLUE,
  },

  // ---------- Circle parts ----------
  { id: 'quarter-circle', name: { de: 'Viertelkreis', en: 'Quarter circle' }, words: ['viertel', 'quarter', 'ecke', 'kreis'], vw: 100, vh: 100, elements: [path('M0 100V0A100 100 0 0 1 100 100Z')], text: { x: 0.05, y: 0.42, w: 0.6, h: 0.54 }, fill: BLUE },
  { id: 'circle-segment', name: { de: 'Kreissegment', en: 'Circle segment' }, words: ['segment', 'kuppel', 'dome', 'abschnitt'], vw: 120, vh: 40, elements: [path('M0 40A65 65 0 0 1 120 40Z')], text: { x: 0.16, y: 0.3, w: 0.68, h: 0.66 }, fill: BLUE },
  {
    id: 'ring-segment', name: { de: 'Kreisring-Ausschnitt', en: 'Ring segment' }, words: ['ringstueck', 'faecher', 'fan', 'bogen', 'segment'], vw: 140, vh: 65,
    elements: [path(ringPart(SEG_CX, SEG_CY, SEG.R, SEG.r, 225, 315))], text: { x: 0.3, y: 0.12, w: 0.4, h: 0.54 }, fill: BLUE,
  },
  // ---------- Bubbles ----------
  poly('speech-left', 'Eckige Sprechblase links', 'Square speech bubble left', ['sprechblase', 'sagen', 'speech', 'zitat', 'links'], 140, 90, [[20, 0], [140, 0], [140, 90], [20, 90], [20, 60], [0, 68], [20, 38]], { x: 0.19, y: 0.04, w: 0.78, h: 0.92 }, LIGHT),
  poly('speech-right', 'Eckige Sprechblase rechts', 'Square speech bubble right', ['sprechblase', 'sagen', 'speech', 'zitat', 'rechts'], 140, 90, [[0, 0], [120, 0], [120, 38], [140, 68], [120, 60], [120, 90], [0, 90]], { x: 0.03, y: 0.04, w: 0.78, h: 0.92 }, LIGHT),
  poly('speech-down', 'Eckige Sprechblase unten', 'Square speech bubble below', ['sprechblase', 'sagen', 'speech', 'zitat', 'kommentar'], 140, 90, [[0, 0], [140, 0], [140, 68], [84, 68], [56, 90], [60, 68], [0, 68]], { x: 0.03, y: 0.04, w: 0.94, h: 0.68 }, LIGHT),
  {
    id: 'shout', name: { de: 'Rufblase', en: 'Shout bubble' }, words: ['sprechblase', 'rufen', 'schreien', 'comic', 'shout', 'knall'], vw: 140, vh: 100,
    elements: [path(through(SHOUT))], outline: outline(140, 100, SHOUT), text: { x: 0.24, y: 0.24, w: 0.52, h: 0.46 }, fill: '#fde047',
  },

  // ---------- Frames ----------
  {
    id: 'double-frame', name: { de: 'Doppelrahmen', en: 'Double frame' }, words: ['rahmen', 'urkunde', 'border', 'zierrahmen'], vw: 140, vh: 100,
    elements: [rect(0, 0, 140, 100), rect(9, 9, 122, 82, { f: 'paper' }), rect(15, 15, 110, 70, { f: 'none', w: 1.5 })], text: { x: 0.14, y: 0.18, w: 0.72, h: 0.64 }, fill: BLUE,
  },
  {
    id: 'corner-frame', hollow: true, name: { de: 'Eckenrahmen', en: 'Corner frame' }, words: ['ecken', 'sucher', 'fokus', 'auswahl', 'corners'], vw: 140, vh: 100,
    elements: [path(corner(0, 0, 1, 1, 30, 9)), path(corner(140, 0, -1, 1, 30, 9)), path(corner(140, 100, -1, -1, 30, 9)), path(corner(0, 100, 1, -1, 30, 9))],
    text: { x: 0.1, y: 0.12, w: 0.8, h: 0.76 }, fill: BLUE,
  },
  {
    id: 'dashed-frame', hollow: true, name: { de: 'Gestrichelter Bereich', en: 'Dashed area' }, words: ['bereich', 'container', 'gruppe', 'gestrichelt', 'area'], vw: 200, vh: 140,
    elements: [rect(0, 0, 200, 140, { rx: 6, dash: true })], text: { x: 0.04, y: 0.03, w: 0.92, h: 0.16 }, fill: LIGHT,
  },

  // ---------- Bands ----------
  {
    id: 'curved-band', name: { de: 'Gebogenes Band', en: 'Curved band' }, words: ['banner', 'band', 'titel', 'bogen', 'ueberschrift'], vw: 160, vh: 60,
    elements: [path('M0 20Q80 -20 160 20L148 40L160 60Q80 20 0 60L12 40Z')], text: { x: 0.12, y: 0.2, w: 0.76, h: 0.46 }, fill: BLUE,
  },
  poly('swallowtail', 'Schwalbenschwanz', 'Swallowtail band', ['banner', 'band', 'wimpel', 'kerbe', 'titel'], 150, 50, [[0, 0], [150, 0], [130, 25], [150, 50], [0, 50]], { x: 0.04, y: 0, w: 0.78, h: 1 }),

  // ---------- More ----------
  {
    id: 'rounded-diamond', name: { de: 'Abgerundete Raute', en: 'Rounded diamond' }, words: ['raute', 'diamond', 'entscheidung', 'rund'], vw: 140, vh: 90,
    elements: [path(roundDiamond(140, 90, 0.16))], outline: outline(140, 90, [[70, 0], [140, 45], [70, 90], [0, 45]]), text: { x: 0.22, y: 0.22, w: 0.56, h: 0.56 }, fill: BLUE,
  },
  { id: 'star-eight', name: { de: 'Achtzackstern', en: 'Eight-point star' }, words: ['stern', 'star', 'kompass', 'oktagramm'], vw: 100, vh: 100, keep: true, elements: [path(through(starPoints(8, 50, 50, 50, 27)))], outline: outline(100, 100, starPoints(8, 50, 50, 50, 27)), text: { x: 0.3, y: 0.3, w: 0.4, h: 0.4 }, fill: '#fbbf24' },
  { id: 'pill-vertical', name: { de: 'Stehende Pille', en: 'Upright pill' }, words: ['stadion', 'kapsel', 'tablette', 'senkrecht', 'stadium'], vw: 56, vh: 140, elements: [rect(0, 0, 56, 140, { rx: 28 })], text: { x: 0.08, y: 0.2, w: 0.84, h: 0.6 }, fill: BLUE },
]
