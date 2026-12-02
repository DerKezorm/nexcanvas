/**
 * People and roles: friendly pictogram people standing, walking and sitting, groups, jobs shown by clothes and tools,
 * hands and gestures, and families. Every head is a circle of the same size; limbs are rounded bars.
 */
import { BELOW, BLUE, circle, line, mark, path, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'people', name: { de: 'Menschen und Rollen', en: 'People and roles' } }

const GROUP = '#a78bfa'
const FAMILY = '#2dd4bf'
const HAND = '#93c5fd'

/** The head radius, the same in every shape of the package. */
const R = 10

type Pt = [number, number]
const r1 = (n: number) => Math.round(n * 10) / 10
const p = ([x, y]: Pt) => `${r1(x)} ${r1(y)}`

/** A rounded bar through two or three points (an arm, a leg), bent at the middle point. */
function bar(points: Pt[], r: number, look: { f?: 'fill' | 'paper' | 'soft' | 'line' } = {}): ShapeElement {
  const segs = points.slice(1).map((b, i) => {
    const a = points[i]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    return { a, b, u, n: [-u[1], u[0]] as Pt }
  })
  const off = (q: Pt, n: Pt, k: number): Pt => [q[0] + n[0] * r * k, q[1] + n[1] * r * k]
  const meet = (a: Pt, u0: Pt, b: Pt, u1: Pt): Pt => {
    const c = u0[0] * u1[1] - u0[1] * u1[0]
    const t = ((b[0] - a[0]) * u1[1] - (b[1] - a[1]) * u1[0]) / c
    return [a[0] + u0[0] * t, a[1] + u0[1] * t]
  }
  const arc = (q: Pt) => `A${r} ${r} 0 0 0 ${p(q)}`
  const first = segs[0]
  const last = segs[segs.length - 1]
  let left = `M${p(off(first.a, first.n, 1))}`
  let right = ''
  for (let i = 1; i < segs.length; i++) {
    const s0 = segs[i - 1]
    const s1 = segs[i]
    const turn = s0.u[0] * s1.u[1] - s0.u[1] * s1.u[0]
    if (Math.abs(turn) < 1e-6) continue
    if (turn > 0) {
      left += `L${p(meet(off(s0.a, s0.n, 1), s0.u, off(s1.a, s1.n, 1), s1.u))}`
      right = `L${p(off(s1.a, s1.n, -1))}${arc(off(s0.b, s0.n, -1))}` + right
    } else {
      left += `L${p(off(s0.b, s0.n, 1))}${arc(off(s1.a, s1.n, 1))}`
      right = `L${p(meet(off(s1.a, s1.n, -1), s1.u, off(s0.a, s0.n, -1), s0.u))}` + right
    }
  }
  const d = `${left}L${p(off(last.b, last.n, 1))}${arc(off(last.b, last.n, -1))}${right}L${p(off(first.a, first.n, -1))}${arc(off(first.a, first.n, 1))}Z`
  return path(d, { f: look.f ?? 'fill' })
}

const head = (x: number, y: number) => circle(x, y, R)

/** The upper body seen from the front: shoulders at `top`, half as wide as `hw`, `h` tall. */
const chest = (x: number, top: number, hw = 16, h = 41) => {
  const b = hw - 3
  const c = hw - 7
  return path(`M${x - b} ${top + h - 2}L${x - hw} ${top + 9}Q${x - hw} ${top} ${x - c} ${top}H${x + c}Q${x + hw} ${top} ${x + hw} ${top + 9}L${x + b} ${top + h - 2}Q${x + b} ${top + h} ${x + b - 2} ${top + h}H${x - b + 2}Q${x - b} ${top + h} ${x - b} ${top + h - 2}Z`)
}

type Limbs = { left?: Pt[]; right?: Pt[]; legs?: [Pt[], Pt[]]; front?: ShapeElement[] }

/** A person seen from the front, the head centred on x with its top at y; arms and legs relative to x, y. */
function standing(x: number, y: number, o: Limbs = {}): ShapeElement[] {
  const at = (q: Pt[]): Pt[] => q.map(([a, b]) => [x + a, y + b])
  const left = o.left ?? [[-14, 36], [-21, 64]]
  const right = o.right ?? [[14, 36], [21, 64]]
  const legs = o.legs ?? [[[-7, 58], [-8, 104]], [[7, 58], [8, 104]]]
  return [bar(at(legs[0]), 6), bar(at(legs[1]), 6), bar(at(left), 5), bar(at(right), 5), chest(x, y + 25), head(x, y + 12), ...(o.front ?? [])]
}

/** A child seen from the front: the same head on a smaller body, feet at y + 77. */
function kid(x: number, y: number, o: Limbs = {}): ShapeElement[] {
  const at = (q: Pt[]): Pt[] => q.map(([a, b]) => [x + a, y + b])
  const left = o.left ?? [[-10, 32], [-15, 50]]
  const right = o.right ?? [[10, 32], [15, 50]]
  return [bar(at([[-5, 46], [-6, 72]]), 5), bar(at([[5, 46], [6, 72]]), 5), bar(at(left), 4), bar(at(right), 4), chest(x, y + 24, 12, 27), head(x, y + 12), ...(o.front ?? [])]
}

/** A person seen from the side, facing right (d = 1) or left (d = -1); limbs relative to x, y, x mirrored by d. */
function side(x: number, y: number, d: 1 | -1, o: { back?: Pt[]; arm?: Pt[]; legs: [Pt[], Pt[]]; lean?: number; under?: ShapeElement[]; mid?: ShapeElement[] }): ShapeElement[] {
  const at = (q: Pt[]): Pt[] => q.map(([a, b]) => [x + a * d, y + b])
  const lean = o.lean ?? 0
  return [
    ...(o.back ? [bar(at(o.back), 5)] : []),
    bar(at(o.legs[0]), 6),
    ...(o.under ?? []),
    bar(at(o.legs[1]), 6),
    bar(at([[-lean, 56], [lean, 35]]), 10),
    head(x + (2 + lean * 1.6) * d, y + 12),
    ...(o.mid ?? []),
    ...(o.arm ? [bar(at(o.arm), 5)] : []),
  ]
}

/** Head and shoulders, as the person of the project shapes; the head's top at y. */
const bust = (x: number, y: number, f: 'fill' | 'paper' = 'fill'): ShapeElement[] => [
  head(x, y + 10),
  path(`M${x - 19} ${y + 56}C${x - 19} ${y + 34} ${x - 10} ${y + 24} ${x} ${y + 24}C${x + 10} ${y + 24} ${x + 19} ${y + 34} ${x + 19} ${y + 56}Z`, { f }),
]

/** Half the width of the bust's shoulders `dy` below the head's top (24 to 56). */
function shoulder(dy: number): number {
  let lo = 0
  let hi = 1
  const at = (t: number, a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
  for (let i = 0; i < 30; i++) {
    const t = (lo + hi) / 2
    if (at(t, 56, 34, 24, 24) > dy) lo = t
    else hi = t
  }
  return -at(lo, -19, -19, -10, 0)
}

/** A band across the bust at dy, h high: a stripe on a jacket. */
const band = (x: number, y: number, dy: number, h: number, f: 'paper' | 'soft' | 'line' = 'paper') => {
  const a = shoulder(dy) - 1.2
  const b = shoulder(dy + h) - 1.2
  return path(through([[x - a, y + dy], [x + a, y + dy], [x + b, y + dy + h], [x - b, y + dy + h]]), { f, s: 'none' })
}
const bustLine = (x: number, y: number) => path(`M${x - 19} ${y + 56}C${x - 19} ${y + 34} ${x - 10} ${y + 24} ${x} ${y + 24}C${x + 10} ${y + 24} ${x + 19} ${y + 34} ${x + 19} ${y + 56}Z`, { f: 'none' })

const figure = (id: string, de: string, en: string, vw: number, vh: number, elements: ShapeElement[], words: string[], fill = BLUE): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  keep: true,
  elements,
  text: BELOW,
  fill,
})

/** A chair seen from the side, its seat at y, facing d. */
const chair = (x: number, y: number, d: 1 | -1): ShapeElement[] => [
  path(through([[x - 16 * d, y - 40], [x - 10 * d, y - 40], [x - 10 * d, y], [x - 16 * d, y]].map(([a, b]) => [a, b] as Pt)), { f: 'paper' }),
  stroke(`M${x - 13 * d} ${y}V${y + 34}M${x + 22 * d} ${y}V${y + 34}`, 2.5),
  rect(Math.min(x - 16 * d, x + 26 * d), y, 42, 6, { rx: 2, f: 'paper' }),
]

/** A table seen from the side, its top at y, reaching right from x. */
const desk = (x: number, y: number): ShapeElement[] => [stroke(`M${x + 44} ${y + 6}V${y + 50}`, 3), rect(x, y, 54, 6, { rx: 2, f: 'paper' })]

/** Sitting legs and the arm, facing d. */
const sitLegs: [Pt[], Pt[]] = [[[0, 58], [26, 60], [26, 96]], [[0, 58], [28, 58], [30, 96]]]

const people: ShapeDef[] = [
  figure('standing', 'Person stehend', 'Standing person', 56, 112, standing(28, 2), ['mensch', 'person', 'stehen', 'standing', 'figur']),
  figure(
    'walking', 'Person gehend', 'Walking person', 52, 112,
    side(24, 2, 1, { back: [[0, 34], [-10, 52], [-12, 58]], arm: [[0, 34], [10, 50], [16, 56]], legs: [[[0, 58], [-12, 82], [-16, 104]], [[0, 58], [8, 80], [16, 102]]] }),
    ['gehen', 'walking', 'fussgaenger', 'unterwegs', 'person'],
  ),
  figure(
    'running', 'Person laufend', 'Running person', 70, 112,
    side(30, 2, 1, { lean: 5, back: [[2, 34], [-12, 42], [-18, 54]], arm: [[4, 34], [16, 46], [26, 36]], legs: [[[-2, 58], [-14, 76], [-28, 88]], [[-2, 58], [18, 64], [14, 92]]] }),
    ['laufen', 'rennen', 'running', 'joggen', 'eilig', 'sport'],
  ),
  figure(
    'sitting', 'Person sitzend', 'Sitting person', 64, 104,
    side(22, 2, 1, { arm: [[0, 34], [6, 52], [22, 54]], legs: sitLegs, under: chair(22, 66, 1) }),
    ['sitzen', 'sitting', 'stuhl', 'chair', 'warten'],
  ),
  figure(
    'at-desk', 'Person am Tisch', 'Person at a desk', 96, 104,
    side(22, 2, 1, { arm: [[0, 34], [8, 48], [30, 45]], legs: sitLegs, under: chair(22, 66, 1), mid: desk(40, 50) }),
    ['tisch', 'schreibtisch', 'desk', 'arbeiten', 'arbeitsplatz'],
  ),
  figure(
    'with-laptop', 'Person mit Laptop', 'Person with laptop', 96, 104,
    side(22, 2, 1, { arm: [[0, 34], [8, 48], [34, 44]], legs: sitLegs, under: chair(22, 66, 1), mid: [...desk(40, 50), rect(40, 45, 30, 5, { rx: 1.5, f: 'line' }), bar([[69, 47], [76, 24]], 2.5, { f: 'line' })] }),
    ['laptop', 'computer', 'homeoffice', 'arbeiten', 'online'],
  ),
  figure(
    'speaking', 'Person spricht', 'Person speaking', 70, 70,
    [...bust(22, 14), path('M44 2H64Q68 2 68 6V20Q68 24 64 24H50L42 31L44 24Q40 24 40 20V6Q40 2 44 2Z', { f: 'paper' }), circle(48, 13, 2.2, { f: 'line', s: 'none' }), circle(54, 13, 2.2, { f: 'line', s: 'none' }), circle(60, 13, 2.2, { f: 'line', s: 'none' })],
    ['sprechen', 'reden', 'speaking', 'talk', 'sagen', 'meinung'],
  ),
  figure(
    'waving', 'Person winkt', 'Waving person', 80, 126,
    [...standing(30, 14, { right: [[14, 36], [28, 26], [30, 4]] }), stroke('M66 6Q71 13 68 22M73 1Q80 13 75 27', 2.5)],
    ['winken', 'hallo', 'hello', 'waving', 'gruss', 'tschuess'],
  ),
  figure(
    'raising-hand', 'Person meldet sich', 'Person raising a hand', 56, 134,
    standing(28, 22, { right: [[14, 38], [18, -14]] }),
    ['melden', 'frage', 'question', 'abstimmen', 'vote', 'hand heben'],
  ),
  figure(
    'presenting', 'Person präsentiert', 'Person presenting', 108, 112,
    [rect(50, 4, 56, 46, { rx: 3, f: 'paper' }), stroke('M64 50L58 110M92 50L98 110', 2.5), rect(60, 30, 9, 14, { f: 'fill' }), rect(74, 22, 9, 22), rect(88, 13, 9, 31), ...standing(26, 2, { right: [[14, 36], [30, 26], [46, 16]] })],
    ['praesentieren', 'vortrag', 'presentation', 'zeigen', 'schulung', 'pitch'],
  ),
  figure(
    'phone-call', 'Person telefoniert', 'Person on the phone', 56, 62,
    [...bust(24, 4), rect(35, 6, 8, 20, { rx: 2.5, f: 'line' }), bar([[36, 52], [46, 38], [40, 24]], 5)],
    ['telefon', 'anruf', 'phone', 'call', 'handy', 'telefonieren'],
  ),
  figure(
    'idea', 'Person mit Idee', 'Person with an idea', 70, 84,
    [...bust(24, 26), circle(52, 16, 9, { f: 'paper' }), rect(47.5, 24, 9, 6, { rx: 1.5, f: 'soft' }), stroke('M52 1V3M64 6L62.5 7.5M40 6L41.5 7.5M67 16H65M37 16H39', 2)],
    ['idee', 'idea', 'einfall', 'gluehbirne', 'kreativ', 'loesung'],
  ),
  figure(
    'reading', 'Person liest', 'Person reading', 56, 66,
    [...bust(28, 4), path('M28 40L7 34V56L28 62Z', { f: 'paper' }), path('M28 40L49 34V56L28 62Z', { f: 'paper' }), stroke('M12 41L23 44M12 47L23 50M33 44L44 41M33 50L44 47', 1.4)],
    ['lesen', 'buch', 'book', 'reading', 'lernen'],
  ),
]

/** A bubble with its tail down at tx, from x, y, w wide, 20 high. */
const bubble = (x: number, y: number, w: number, tx: number, f: 'paper' | 'soft' = 'paper') =>
  path(`M${x + 4} ${y}H${x + w - 4}Q${x + w} ${y} ${x + w} ${y + 4}V${y + 16}Q${x + w} ${y + 20} ${x + w - 4} ${y + 20}H${tx + 6}L${tx} ${y + 27}L${tx - 1} ${y + 20}H${x + 4}Q${x} ${y + 20} ${x} ${y + 16}V${y + 4}Q${x} ${y} ${x + 4} ${y}Z`, { f })

const groups: ShapeDef[] = [
  figure('pair', 'Zwei Personen', 'Two people', 110, 112, [...standing(28, 2), ...standing(82, 2)], ['zwei', 'paar', 'pair', 'duo', 'partner'], GROUP),
  figure('trio', 'Drei Personen', 'Three people', 124, 118, [...standing(28, 2), ...standing(96, 2), ...standing(62, 8)], ['drei', 'gruppe', 'group', 'trio', 'leute'], GROUP),
  figure('crowd', 'Menschenmenge', 'Crowd', 104, 74, [...bust(22, 0), ...bust(82, 0), ...bust(52, 0), ...bust(36, 16), ...bust(68, 16)], ['menge', 'publikum', 'crowd', 'audience', 'viele', 'community'], GROUP),
  figure(
    'meeting', 'Besprechung', 'Meeting', 140, 104,
    [
      ...side(22, 2, 1, { legs: sitLegs, under: chair(22, 66, 1) }),
      ...side(118, 2, -1, { legs: sitLegs, under: chair(118, 66, -1) }),
      stroke('M70 56V100M58 100H82', 3),
      rect(42, 50, 56, 6, { rx: 2, f: 'paper' }),
      bar([[22, 36], [30, 50], [50, 47]], 5),
      bar([[118, 36], [110, 50], [90, 47]], 5),
    ],
    ['besprechung', 'meeting', 'treffen', 'gespraech', 'termin'],
    GROUP,
  ),
  figure(
    'conversation', 'Gespräch', 'Conversation', 98, 84,
    [...bust(22, 28), ...bust(76, 28), bubble(2, 0, 40, 18), bubble(56, 4, 40, 80, 'soft')],
    ['gespraech', 'unterhaltung', 'conversation', 'chat', 'austausch', 'dialog'],
    GROUP,
  ),
]

const family: ShapeDef[] = [
  figure(
    'parents-child', 'Eltern mit Kind', 'Parents with child', 140, 112,
    [...kid(70, 35, { left: [[-10, 32], [-17, 40]], right: [[10, 32], [17, 40]] }), ...standing(26, 2, { right: [[14, 36], [26, 72]] }), ...standing(114, 2, { left: [[-14, 36], [-26, 72]] })],
    ['familie', 'family', 'eltern', 'parents', 'kind', 'child'],
    FAMILY,
  ),
  figure(
    'parent-child', 'Elternteil mit Kind', 'Parent with child', 92, 112,
    [...kid(70, 35, { left: [[-10, 32], [-17, 40]] }), ...standing(26, 2, { right: [[14, 36], [26, 72]] })],
    ['familie', 'family', 'mutter', 'vater', 'kind', 'hand'],
    FAMILY,
  ),
  figure(
    'child', 'Kind', 'Child', 64, 116,
    [stroke('M38 72Q44 56 44 34', 1.5), path('M44 6C52 6 57 12 57 19C57 28 50 33 44 34C38 33 31 28 31 19C31 12 36 6 44 6Z', { f: 'paper' }), ...kid(22, 38, { right: [[10, 32], [16, 34]] })],
    ['kind', 'child', 'kinder', 'ballon', 'spielen'],
    FAMILY,
  ),
  figure(
    'baby', 'Baby', 'Baby', 84, 66,
    [bar([[26, 40], [32, 58], [12, 60]], 6), bar([[28, 34], [54, 34]], 12), bar([[56, 38], [60, 58]], 5), head(68, 22), stroke('M66 12Q70 6 74 10', 2)],
    ['baby', 'saeugling', 'krabbeln', 'nachwuchs', 'geburt'],
    FAMILY,
  ),
  figure(
    'senior', 'Ältere Person mit Stock', 'Older person with cane', 62, 112,
    [...side(24, 4, 1, { lean: 5, arm: [[4, 34], [12, 48], [26, 58]], legs: [[[-2, 58], [-6, 82], [-6, 102]], [[-2, 58], [6, 80], [8, 102]]] }), stroke('M50 62V112M50 62Q50 56 44 56', 3)],
    ['senior', 'alt', 'oma', 'opa', 'stock', 'cane'],
    FAMILY,
  ),
  figure(
    'grandparents', 'Großeltern', 'Grandparents', 104, 112,
    [
      ...side(66, 4, 1, { lean: 5, arm: [[4, 34], [12, 48], [26, 58]], legs: [[[-2, 58], [-6, 82], [-6, 102]], [[-2, 58], [6, 80], [8, 102]]] }),
      stroke('M92 62V112M92 62Q92 56 86 56', 3),
      ...side(24, 4, 1, { lean: 4, arm: [[4, 34], [8, 48], [10, 58]], legs: [[[-2, 58], [-6, 82], [-6, 102]], [[-2, 58], [6, 80], [8, 102]]] }),
    ],
    ['grosseltern', 'grandparents', 'oma', 'opa', 'senioren', 'alt'],
    FAMILY,
  ),
  figure(
    'stroller', 'Person mit Kinderwagen', 'Person with stroller', 112, 112,
    [
      ...side(22, 2, 1, { back: [[0, 34], [10, 46], [30, 48]], arm: [[0, 34], [14, 46], [34, 46]], legs: [[[0, 58], [-10, 82], [-14, 104]], [[0, 58], [8, 80], [14, 102]]] }),
      stroke('M54 46Q58 46 59 51L61 60', 3),
      circle(64, 100, 8, { f: 'paper' }),
      circle(98, 100, 8, { f: 'paper' }),
      path('M54 60H110Q110 88 86 88H74Q54 88 54 60Z'),
      path('M54 60A26 26 0 0 1 80 34V60Z', { f: 'paper' }),
    ],
    ['kinderwagen', 'stroller', 'baby', 'spaziergang', 'eltern'],
    FAMILY,
  ),
]

const dot = (x: number, y: number, r = 1.8) => circle(x, y, r, { f: 'line', s: 'none' })

const jobs: ShapeDef[] = [
  figure(
    'teacher', 'Lehrkraft', 'Teacher', 80, 66,
    [rect(32, 2, 46, 36, { rx: 3, f: 'paper' }), stroke('M40 13H48M44 9V17M54 13H62M40 27H70', 2.2), ...bust(22, 8), stroke('M34 52L54 22', 2.5)],
    ['lehrer', 'lehrerin', 'teacher', 'schule', 'unterricht', 'tafel'],
  ),
  figure(
    'doctor', 'Ärztin oder Arzt', 'Doctor', 48, 62,
    [...bust(24, 4, 'paper'), path('M17 28L24 42L31 28Q27 27.5 24 27.5Q21 27.5 17 28Z', { f: 'fill' }), stroke('M15 29C13 46 35 46 33 29M30 40V50', 2), circle(30, 52, 3.4, { f: 'line', s: 'none' })],
    ['arzt', 'aerztin', 'doctor', 'medizin', 'praxis', 'krankenhaus'],
    '#60a5fa',
  ),
  figure(
    'nurse', 'Pflegekraft', 'Nurse', 48, 62,
    [...bust(24, 4), path('M17 28L24 38L31 28', { f: 'none', s: 'ink', w: 1.8 }), path('M13 14Q13 1 24 1Q35 1 35 14Q30 10 24 10Q18 10 13 14Z', { f: 'paper' }), rect(28, 44, 9, 9, { rx: 1.5, f: 'paper', w: 1.5 }), stroke('M32.5 46V51M30 48.5H35', 1.6)],
    ['pflege', 'nurse', 'krankenpflege', 'altenpflege', 'station'],
    '#2dd4bf',
  ),
  figure(
    'craftsperson', 'Handwerk', 'Craftsperson', 66, 62,
    [...bust(24, 4), path('M16 42H32V60H16Z', { f: 'soft', s: 'none' }), bustLine(24, 4), mark('M16 60V42H32V60M16 42L12 30M32 42L36 30', 2), rect(20, 47, 8, 5, { rx: 1, f: 'paper', w: 1.2 }), stroke('M50 22V60', 3.5), path('M42 13H54Q58 13 61 9L63 13Q61 21 54 21H42Q40 21 40 19V15Q40 13 42 13Z', { f: 'line' })],
    ['handwerk', 'handwerker', 'craft', 'werkstatt', 'reparatur', 'latzhose'],
    '#fb923c',
  ),
  figure(
    'chef', 'Koch oder Köchin', 'Chef', 48, 76,
    [...bust(24, 18, 'paper'), path('M17 42L24 49L31 42Z', { f: 'fill', w: 1.5 }), dot(19, 52), dot(29, 52), dot(19, 59), dot(29, 59), rect(15, 14, 18, 7, { rx: 1.5, f: 'paper' }), path('M15 15C6 14 7 0 16 3C18 -2 30 -2 32 3C41 0 42 14 33 15Z', { f: 'paper' })],
    ['koch', 'koechin', 'chef', 'kueche', 'kochen', 'restaurant'],
    '#fb923c',
  ),
  figure(
    'police', 'Polizei', 'Police officer', 48, 68,
    [...bust(24, 10), path('M13 12Q11 0 24 -0.5Q37 0 35 12Z'), rect(13, 10, 22, 4, { f: 'line' }), path('M16 14Q24 19 32 14Z', { f: 'line' }), circle(24, 6, 2.6, { f: 'paper', w: 1.2 }), path('M28 46H38V53Q38 58 33 60Q28 58 28 53Z', { f: 'paper', w: 1.5 })],
    ['polizei', 'police', 'sicherheit', 'streife', 'ordnung'],
    '#60a5fa',
  ),
  figure(
    'firefighter', 'Feuerwehr', 'Firefighter', 52, 62,
    [...bust(26, 4), band(26, 4, 42, 4), band(26, 4, 50, 4), bustLine(26, 4), path('M10 17Q10 0 26 -1Q42 0 42 17Q34 13 26 13Q18 13 10 17Z'), path('M24 -1H28V13H24Z', { f: 'line', s: 'none' })],
    ['feuerwehr', 'firefighter', 'brand', 'rettung', 'helm'],
    '#f87171',
  ),
  figure(
    'construction', 'Bau', 'Construction worker', 48, 62,
    [...bust(24, 4), path('M17 28L24 37L31 28Z', { f: 'soft', w: 1.5 }), band(24, 4, 44, 4), bustLine(24, 4), path('M13 9Q13 -2 24 -2Q35 -2 35 9Z'), rect(9, 8, 30, 4, { rx: 2 }), mark('M24 -1V8', 2)],
    ['bau', 'baustelle', 'construction', 'bauarbeiter', 'helm', 'sicherheit'],
    '#fbbf24',
  ),
  figure(
    'scientist', 'Forschung', 'Scientist', 56, 62,
    [...bust(24, 4, 'paper'), path('M17 28L24 40L31 28Q27 27.5 24 27.5Q21 27.5 17 28Z', { f: 'fill' }), rect(13, 9, 22, 8, { rx: 3, f: 'line' }), rect(15.5, 10.5, 7.5, 5, { rx: 2, f: 'paper', s: 'none' }), rect(25, 10.5, 7.5, 5, { rx: 2, f: 'paper', s: 'none' }), path('M36 32V40L28 56Q27 60 31 60H49Q53 60 52 56L44 40V32Z', { f: 'paper' }), path('M32 48H48L52 56Q53 60 49 60H31Q27 60 28 56Z', { f: 'fill', w: 1.5 }), line(34, 32, 46, 32, 2.5)],
    ['forschung', 'wissenschaft', 'science', 'labor', 'lab', 'chemie'],
    '#a78bfa',
  ),
  figure(
    'office-worker', 'Büro', 'Office worker', 48, 62,
    [...bust(24, 4), path('M16 28.5L24 46L32 28.5Q28 27.5 24 27.5Q20 27.5 16 28.5Z', { f: 'paper' }), path('M22 30H26L27.5 44L24 49L20.5 44Z', { f: 'line', s: 'none' }), mark('M16 29L21 44M32 29L27 44', 1.8)],
    ['buero', 'office', 'angestellte', 'business', 'krawatte', 'verwaltung'],
    '#60a5fa',
  ),
  figure(
    'support', 'Kundendienst', 'Customer support', 52, 62,
    [...bust(26, 4), stroke('M14 14A12 12 0 0 1 38 14', 3), rect(11, 10, 6, 11, { rx: 2.5, f: 'line' }), rect(35, 10, 6, 11, { rx: 2.5, f: 'line' }), stroke('M38 20Q38 26 31 26', 2), circle(30, 26, 2.4, { f: 'line', s: 'none' })],
    ['kundendienst', 'support', 'hotline', 'headset', 'service', 'callcenter'],
    '#2dd4bf',
  ),
  figure(
    'delivery', 'Zustellung', 'Delivery person', 52, 64,
    [...bust(24, 6), path('M13 15Q13 2 24 2Q35 2 35 15Z', { f: 'line' }), path('M33 13H45Q47 15 44 16H33Z', { f: 'line' }), rect(10, 38, 28, 22, { rx: 2, f: 'paper' }), rect(20, 38, 8, 9, { f: 'soft', w: 1.2 })],
    ['zustellung', 'paket', 'delivery', 'bote', 'lieferung', 'post'],
    '#fdba74',
  ),
  figure(
    'waiter', 'Service', 'Waiter', 72, 64,
    [...bust(24, 8), path('M17 32.5L24 44L31 32.5Q27 31.5 24 31.5Q21 31.5 17 32.5Z', { f: 'paper' }), path('M24 35L17 31V39Z', { f: 'line', s: 'none' }), path('M24 35L31 31V39Z', { f: 'line', s: 'none' }), bar([[38, 50], [52, 44], [56, 28]], 5), path('M44 24A12 12 0 0 1 68 24Z', { f: 'paper' }), dot(56, 9.5, 2.2), stroke('M40 25H72', 3)],
    ['service', 'kellner', 'kellnerin', 'waiter', 'gastronomie', 'restaurant'],
    '#a1a1aa',
  ),
  figure(
    'farmer', 'Landwirtschaft', 'Farmer', 66, 62,
    [stroke('M52 22V62', 3), stroke('M46 6V18Q46 22 52 22Q58 22 58 18V6M52 6V22', 2.5), ...bust(24, 6), path('M15 10Q15 0 24 0Q33 0 33 10Z', { f: 'paper' }), path('M5 11Q24 4 43 11Q24 16 5 11Z', { f: 'paper' }), mark('M15 9H33', 1.5)],
    ['landwirt', 'bauer', 'baeuerin', 'farmer', 'landwirtschaft', 'garten'],
    '#4ade80',
  ),
]

type Turn = (q: Pt) => Pt
const still: Turn = (q) => q
/** Turns points by `deg` degrees around cx, cy. */
const turned = (deg: number, cx: number, cy: number): Turn => (q) => {
  const a = (deg * Math.PI) / 180
  const dx = q[0] - cx
  const dy = q[1] - cy
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]
}
/** A closed shape through corners, each corner rounded by r. */
function rounded(points: Pt[], r: number): string {
  const n = points.length
  const toward = (a: Pt, b: Pt, k: number): Pt => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [a[0] + ((b[0] - a[0]) * k) / len, a[1] + ((b[1] - a[1]) * k) / len]
  }
  let d = ''
  points.forEach((q, i) => {
    const prev = points[(i + n - 1) % n]
    const next = points[(i + 1) % n]
    d += `${i === 0 ? 'M' : 'L'}${p(toward(q, prev, r))}Q${p(q)} ${p(toward(q, next, r))}`
  })
  return d + 'Z'
}

/** Hand parts, the palm towards us, fingers up; t turns them. */
const finger = (t: Turn, x: number, base: number, tip: number) => bar([t([x, base]), t([x, tip])], 4.4)
const palm = (t: Turn, top = 34) => path(rounded([t([13, top]), t([49, top]), t([47, 70]), t([15, 70])], 7))
const cuff = (t: Turn) => path(rounded([t([16, 66]), t([46, 66]), t([46, 80]), t([16, 80])], 2.5), { f: 'paper' })
const thumbOut = (t: Turn) => bar([t([18, 62]), t([8, 50]), t([6, 38])], 5)
/** A finger folded down: its knuckle seen from the front. */
const folded = (t: Turn, x: number, top: number) => path(rounded([t([x - 4.6, top]), t([x + 4.6, top]), t([x + 4.6, top + 16]), t([x - 4.6, top + 16])], 4.4))
const thumbAcross = (t: Turn) => bar([t([12, 58]), t([20, 48]), t([34, 48])], 5)
const XS = [19, 28, 37, 45]

const hand = (id: string, de: string, en: string, elements: ShapeElement[], words: string[], vw = 60, vh = 82): ShapeDef => figure(id, de, en, vw, vh, elements, words, HAND)

const hands: ShapeDef[] = [
  hand('hand-open', 'Offene Hand', 'Open hand', [finger(still, XS[0], 40, 10), finger(still, XS[1], 40, 5), finger(still, XS[2], 40, 8), finger(still, XS[3], 40, 17), thumbOut(still), cuff(still), palm(still)], ['hand', 'halt', 'stop', 'stopp', 'offen', 'fuenf']),
  (() => {
    const t = turned(16, 31, 74)
    return hand('hand-wave', 'Winkende Hand', 'Waving hand', [finger(t, XS[0], 40, 10), finger(t, XS[1], 40, 5), finger(t, XS[2], 40, 8), finger(t, XS[3], 40, 17), thumbOut(t), cuff(t), palm(t), stroke('M8 14Q3 22 6 30M2 6Q-5 20 0 34', 2.5)], ['winken', 'hallo', 'hi', 'wave', 'gruss'], 74, 84)
  })(),
  hand('fist', 'Faust', 'Fist', [cuff(still), palm(still, 30), ...XS.map((x) => folded(still, x, 24)), thumbAcross(still)], ['faust', 'fist', 'kraft', 'staerke', 'power', 'gemeinsam'], 60, 82),
  hand('hand-point', 'Zeigefinger', 'Pointing finger', [finger(still, XS[0], 34, 4), cuff(still), palm(still, 30), ...XS.slice(1).map((x) => folded(still, x, 24)), thumbAcross(still)], ['zeigen', 'point', 'hinweis', 'hier', 'eins', 'finger'], 60, 82),
  hand('victory', 'Victory-Zeichen', 'Victory sign', [bar([[20, 40], [13, 6]], 4.4), bar([[30, 40], [37, 4]], 4.4), cuff(still), palm(still, 30), folded(still, XS[2], 24), folded(still, XS[3], 24), thumbAcross(still)], ['victory', 'frieden', 'peace', 'sieg', 'zwei', 'zwei finger'], 60, 82),
  hand('hand-ok', 'OK-Zeichen', 'OK sign', [finger(still, XS[1], 40, 6), finger(still, XS[2], 40, 9), finger(still, XS[3], 40, 17), cuff(still), palm(still), circle(19, 33, 11), circle(19, 33, 4.5, { f: 'paper' })], ['ok', 'okay', 'gut', 'passt', 'perfekt']),
]

export const SHAPES: ShapeDef[] = [...people, ...groups, ...jobs, ...hands, ...family]
