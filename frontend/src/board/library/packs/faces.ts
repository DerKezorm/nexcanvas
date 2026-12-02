/**
 * Faces and feelings: round faces showing one feeling each by their eyes and mouth, feedback scales made of faces,
 * clapping hands, heart hands and a speech bubble with a face. Every head is a circle of the same size, and the eyes
 * of all faces sit at the same places and are built alike.
 */
import { BELOW, circle, ellipse, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'faces', name: { de: 'Gesichter und Gefühle', en: 'Faces and feelings' } }

const YELLOW = '#fde047'
const AMBER = '#fbbf24'
const BLUE = '#93c5fd'
const RED = '#f87171'
const GREEN = '#4ade80'
const PINK = '#f472b6'

/** The head radius, the same in every face of the package. */
const R = 30
/** The eyes: half the distance between them, and how far above the centre they sit. */
const EX = 10.5
const EY = -7

type Pt = [number, number]
const r1 = (n: number) => Math.round(n * 10) / 10
const p = (x: number, y: number) => `${r1(x)} ${r1(y)}`
const SIDES = [-1, 1]

const dark = { f: 'line', s: 'none' } as const

/** A heart around cx, cy, `s` its half width. */
function heart(cx: number, cy: number, s: number, look: { f?: 'fill' | 'paper' | 'line'; s?: 'line' | 'none'; w?: number } = {}): ShapeElement {
  const q = (x: number, y: number) => p(cx + x * s, cy + y * s)
  const d =
    `M${q(0, 0.9)}C${q(-0.35, 0.62)} ${q(-1, 0.25)} ${q(-1, -0.28)}C${q(-1, -0.72)} ${q(-0.62, -0.95)} ${q(-0.32, -0.95)}` +
    `C${q(-0.12, -0.95)} ${q(0, -0.8)} ${q(0, -0.58)}C${q(0, -0.8)} ${q(0.12, -0.95)} ${q(0.32, -0.95)}` +
    `C${q(0.62, -0.95)} ${q(1, -0.72)} ${q(1, -0.28)}C${q(1, 0.25)} ${q(0.35, 0.62)} ${q(0, 0.9)}Z`
  return path(d, { f: look.f ?? 'paper', s: look.s, w: look.w })
}

/** A drop, its tip at cx, top, `h` tall and `rr` wide at its round end (a tear, sweat). */
function drop(cx: number, top: number, h: number, rr: number): ShapeElement {
  const by = top + h - rr
  return path(
    `M${p(cx, top)}C${p(cx + rr * 0.25, top + h * 0.3)} ${p(cx + rr, by - rr * 0.6)} ${p(cx + rr, by)}` +
      `C${p(cx + rr, by + rr * 0.55)} ${p(cx + rr * 0.55, by + rr)} ${p(cx, by + rr)}` +
      `C${p(cx - rr * 0.55, by + rr)} ${p(cx - rr, by + rr * 0.55)} ${p(cx - rr, by)}` +
      `C${p(cx - rr, by - rr * 0.6)} ${p(cx - rr * 0.25, top + h * 0.3)} ${p(cx, top)}Z`,
    { f: 'paper', w: 1.8 },
  )
}

/** The parts of a face whose centre is x, y. */
function face(x: number, y: number) {
  const eye = (k: number): Pt => [x + k * EX, y + EY]
  return {
    head: () => circle(x, y, R),
    /** Open eyes: dark ovals, shifted a little to look somewhere. */
    dots: (dx = 0, dy = 0, ry = 4.8) => SIDES.map((k) => ellipse(eye(k)[0] + dx, eye(k)[1] + dy, 3.4, ry, dark)),
    /** Wide eyes: white with a dark pupil. */
    wide: (dx = 0, dy = 0, pupil = 2.8) =>
      SIDES.flatMap((k) => [ellipse(eye(k)[0], eye(k)[1], 5.6, 6.8, { f: 'paper', w: 1.8 }), circle(eye(k)[0] + dx, eye(k)[1] + dy, pupil, dark)]),
    /** Eyes shut with joy: arcs bending up. */
    joy: () => SIDES.map((k) => mark(`M${p(eye(k)[0] - 5, eye(k)[1] + 2)}Q${p(eye(k)[0], eye(k)[1] - 6)} ${p(eye(k)[0] + 5, eye(k)[1] + 2)}`, 3)),
    /** Eyes shut calmly: arcs bending down. */
    shut: () => SIDES.map((k) => mark(`M${p(eye(k)[0] - 5, eye(k)[1] - 1)}Q${p(eye(k)[0], eye(k)[1] + 5)} ${p(eye(k)[0] + 5, eye(k)[1] - 1)}`, 3)),
    /** Brows: raised inside (worried), lowered inside (angry) or arched (surprised). */
    brows: (kind: 'worried' | 'angry' | 'up') =>
      SIDES.map((k) => {
        const [ex, ey] = eye(k)
        if (kind === 'worried') return mark(`M${p(ex + k * 6, ey - 9)}L${p(ex - k * 5, ey - 13)}`, 3)
        if (kind === 'angry') return mark(`M${p(ex + k * 6, ey - 13)}L${p(ex - k * 5, ey - 7)}`, 3.5)
        return mark(`M${p(ex - 5, ey - 9)}Q${p(ex, ey - 14)} ${p(ex + 5, ey - 9)}`, 3)
      }),
    smile: (wide = 14) => mark(`M${p(x - wide, y + 7)}Q${p(x, y + 7 + wide * 1.05)} ${p(x + wide, y + 7)}`, 3),
    frown: () => mark(`M${p(x - 11, y + 18)}Q${p(x, y + 8)} ${p(x + 11, y + 18)}`, 3),
    flat: (dx = 0, half = 10) => mark(`M${p(x + dx - half, y + 14)}H${r1(x + dx + half)}`, 3),
    /** A laughing mouth, open wide. */
    open: () => path(`M${p(x - 15, y + 6)}H${r1(x + 15)}C${p(x + 15, y + 19)} ${p(x + 8, y + 25)} ${p(x, y + 25)}C${p(x - 8, y + 25)} ${p(x - 15, y + 19)} ${p(x - 15, y + 6)}Z`, { f: 'line' }),
    /** A round open mouth (oh). */
    oh: (rx = 5, ry = 7) => ellipse(x, y + 14, rx, ry, dark),
  }
}

/** A face of fixed proportions with its words below. */
const shape = (id: string, de: string, en: string, vw: number, vh: number, elements: ShapeElement[], words: string[], fill = YELLOW): ShapeDef => ({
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

const C = face(32, 32)
/** The head lower in a taller box, room above it. */
const L = face(32, 40)

const feelings: ShapeDef[] = [
  shape('happy', 'Froh', 'Happy', 64, 64, [C.head(), ...C.dots(), C.smile()], ['froh', 'happy', 'gut', 'freude', 'smiley']),
  shape('laughing', 'Lachend', 'Laughing', 64, 64, [C.head(), ...C.joy(), C.open()], ['lachen', 'laugh', 'sehr froh', 'super', 'begeistert']),
  shape('sad', 'Traurig', 'Sad', 64, 64, [C.head(), ...C.brows('worried'), ...C.dots(0, 1), C.frown()], ['traurig', 'sad', 'schlecht', 'unzufrieden']),
  shape(
    'crying', 'Weinend', 'Crying', 64, 64,
    [C.head(), ...C.brows('worried'), ...C.shut(), path('M22 52C22 43 42 43 42 52Z', { f: 'line' }), drop(32 - EX, 30, 14, 4), drop(32 + EX, 30, 14, 4)],
    ['weinen', 'cry', 'traenen', 'tears', 'traurig'],
    BLUE,
  ),
  shape('surprised', 'Überrascht', 'Surprised', 64, 64, [C.head(), ...C.brows('up'), ...C.wide(), C.oh()], ['ueberrascht', 'surprised', 'staunen', 'wow', 'oh']),
  shape('in-love', 'Verliebt', 'In love', 64, 64, [C.head(), heart(32 - EX, 25, 6.5), heart(32 + EX, 25, 6.5), C.smile(12)], ['verliebt', 'love', 'liebe', 'herz', 'schwaermen'], PINK),
  shape(
    'sleepy', 'Müde', 'Sleepy', 80, 72,
    [L.head(), ...L.shut(), ellipse(33, 54, 3.5, 4.5, dark), stroke('M59 10H69L59 20H69', 2.5), stroke('M71 1H78L71 8H78', 2.2)],
    ['muede', 'schlaefrig', 'sleepy', 'tired', 'schlafen', 'zzz'],
  ),
  shape('angry', 'Wütend', 'Angry', 64, 64, [C.head(), ...C.brows('angry'), ...C.dots(0, 1), C.frown()], ['wuetend', 'angry', 'sauer', 'aerger', 'boese'], RED),
  shape(
    'thinking', 'Nachdenklich', 'Thinking', 80, 72,
    [L.head(), mark('M38 19Q43 14 48 19', 3), mark('M16 22H26', 3), ...L.dots(2, -2), mark('M25 55L41 52', 3), circle(63, 15, 3.2, { f: 'paper' }), circle(72, 6, 4.5, { f: 'paper' })],
    ['nachdenklich', 'thinking', 'ueberlegen', 'hmm', 'idee'],
  ),
  shape(
    'confused', 'Verwirrt', 'Confused', 80, 72,
    [
      L.head(), mark('M16 20Q21 15 26 20', 3), mark('M37 23L48 21', 3), ellipse(21.5, 31, 3.4, 4.8, dark), ellipse(42.5, 32, 2.6, 3.4, dark),
      mark('M20 54Q26 48 32 54Q38 60 44 54', 3), stroke('M63 7Q63 1 69.5 1Q76 1 76 7Q76 11 70 13.5V17', 3), circle(70, 22.5, 2, dark),
    ],
    ['verwirrt', 'confused', 'unklar', 'frage', 'hae'],
  ),
  shape(
    'cool', 'Cool', 'Cool', 64, 64,
    [
      C.head(), stroke('M3 22L13 22M51 22L61 22', 2.5), path('M12 20H30Q30 33 21 33Q12 33 12 20Z', { f: 'line' }), path('M34 20H52Q52 33 43 33Q34 33 34 20Z', { f: 'line' }),
      stroke('M29 22H35', 2.5), path('M16 24L19 24', { f: 'none', s: 'soft', w: 2 }), path('M38 24L41 24', { f: 'none', s: 'soft', w: 2 }), mark('M24 47Q36 51 44 42', 3),
    ],
    ['cool', 'sonnenbrille', 'sunglasses', 'laessig', 'entspannt'],
    AMBER,
  ),
  shape('wink', 'Zwinkernd', 'Winking', 64, 64, [C.head(), ellipse(32 - EX, 25, 3.4, 4.8, dark), mark('M38 26Q42.5 20 47 26', 3), C.smile()], ['zwinkern', 'wink', 'witz', 'spass', 'augenzwinkern']),
  shape(
    'scared', 'Ängstlich', 'Scared', 64, 64,
    [C.head(), ...C.brows('worried'), ...C.wide(0, 0, 2), rect(19, 41, 26, 11, { rx: 4, f: 'paper', w: 1.8 }), stroke('M19 46.5H45M27.5 41V52M36.5 41V52', 1.5), drop(55, 8, 12, 3.6)],
    ['aengstlich', 'angst', 'scared', 'furcht', 'nervoes', 'sorge'],
  ),
  shape('neutral', 'Neutral', 'Neutral', 64, 64, [C.head(), ...C.dots(), C.flat()], ['neutral', 'egal', 'meh', 'mittel', 'okay']),
  shape('eye-roll', 'Augenrollen', 'Eye roll', 64, 64, [C.head(), ...C.wide(1, -3.4, 2.8), C.flat(3, 8)], ['augenrollen', 'genervt', 'eye roll', 'annoyed', 'oh mann']),
]

/** A rounded bar from a to b, r wide on each side (a thermometer, a wrist). */
function capsule(a: Pt, b: Pt, r: number, f: 'fill' | 'paper' = 'fill'): ShapeElement {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n: Pt = [((a[1] - b[1]) / len) * r, ((b[0] - a[0]) / len) * r]
  return path(`M${p(a[0] + n[0], a[1] + n[1])}L${p(b[0] + n[0], b[1] + n[1])}A${r} ${r} 0 0 0 ${p(b[0] - n[0], b[1] - n[1])}L${p(a[0] - n[0], a[1] - n[1])}A${r} ${r} 0 0 0 ${p(a[0] + n[0], a[1] + n[1])}Z`, { f })
}

/** A spiral eye around cx, cy, as a line. */
function spiral(cx: number, cy: number, r: number): ShapeElement {
  const pts: string[] = []
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * Math.PI * 3.6
    const rr = (r * i) / 40
    pts.push(p(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr))
  }
  return mark('M' + pts.join('L'), 2.2)
}

const P = face(32, 44)

const more: ShapeDef[] = [
  shape(
    'sick', 'Krank', 'Sick', 80, 64,
    [C.head(), ...C.brows('worried'), ...C.dots(0, 2, 3.4), ...SIDES.map((k) => mark(`M${p(32 + k * EX - 5, 23)}H${r1(32 + k * EX + 5)}`, 2.5)), mark('M21 47H30', 3), capsule([36, 46], [74, 30], 3.4, 'paper'), circle(36, 46, 5, dark)],
    ['krank', 'sick', 'fieber', 'erkaeltet', 'thermometer'],
    GREEN,
  ),
  shape(
    'proud', 'Stolz', 'Proud', 64, 90,
    [
      path(through([[21, 54], [29, 58], [34, 76], [26, 78]]), { f: 'paper' }), path(through([[43, 54], [35, 58], [30, 76], [38, 78]]), { f: 'paper' }),
      C.head(), ...C.shut(), mark('M20 42Q33 53 46 39', 3), circle(32, 79, 9.5), path(through(starPoints(5, 32, 79.5, 5.5, 2.4)), { f: 'paper', s: 'none' }),
    ],
    ['stolz', 'proud', 'medaille', 'geschafft', 'erfolg', 'gewonnen'],
  ),
  shape(
    'embarrassed', 'Verlegen', 'Embarrassed', 64, 64,
    [C.head(), ellipse(14, 39, 7.5, 4.5, { f: 'soft', s: 'none' }), ellipse(50, 39, 7.5, 4.5, { f: 'soft', s: 'none' }), ...C.brows('worried'), ...C.dots(-2, 2), mark('M25 46Q31 51 37 46', 3)],
    ['verlegen', 'peinlich', 'embarrassed', 'rot werden', 'schuechtern'],
  ),
  shape(
    'kiss', 'Kuss', 'Kiss', 76, 68,
    [face(32, 36).head(), ellipse(32 - EX, 29, 3.4, 4.8, dark), mark('M38 30Q42.5 24 47 30', 3), mark('M30 44Q39 45 35 49.5Q39 54 30 55', 3), heart(64, 13, 8, { f: 'paper' })],
    ['kuss', 'kiss', 'kuesschen', 'liebe', 'danke'],
  ),
  shape(
    'tongue-out', 'Zunge raus', 'Tongue out', 64, 64,
    [C.head(), ...C.dots(), path('M24 44Q32 49 40 44V50Q40 58 32 58Q24 58 24 50Z', { f: 'paper' }), stroke('M32 48V53', 1.8), C.smile()],
    ['zunge', 'tongue', 'frech', 'albern', 'spass', 'baeh'],
  ),
  shape('dizzy', 'Schwindelig', 'Dizzy', 64, 64, [C.head(), spiral(32 - EX, 25, 7.5), spiral(32 + EX, 25, 7.5), C.oh(4, 5)], ['schwindelig', 'dizzy', 'verwirrt', 'ueberfordert', 'k.o.']),
  shape(
    'star-struck', 'Begeistert', 'Star-struck', 64, 64,
    [C.head(), ...SIDES.map((k) => path(through(starPoints(5, 32 + k * EX, 25, 8, 3.6)), { f: 'paper', w: 1.8 })), C.open()],
    ['begeistert', 'star', 'sterne', 'toll', 'genial', 'fan'],
    AMBER,
  ),
  shape(
    'zipped', 'Schweigen', 'Zipped mouth', 64, 64,
    [C.head(), ...C.dots(), mark('M17 45H45', 3), mark('M22 41.5V48.5M28 41.5V48.5M34 41.5V48.5M40 41.5V48.5', 1.8), rect(44, 41, 6, 10, { rx: 1.5, f: 'paper', w: 1.5 })],
    ['schweigen', 'still', 'geheim', 'zipped', 'kein kommentar'],
  ),
  shape('angel', 'Unschuldig', 'Innocent', 64, 76, [ellipse(32, 7, 18, 4.5, { f: 'none', w: 3.5 }), P.head(), ...P.dots(), P.smile(12)], ['unschuldig', 'engel', 'angel', 'brav', 'heiligenschein']),
  shape(
    'pleading', 'Bittend', 'Pleading', 64, 64,
    [
      C.head(), ...C.brows('worried'),
      ...SIDES.flatMap((k) => [ellipse(32 + k * EX, 26, 6.4, 7.4, { f: 'paper', w: 1.8 }), circle(32 + k * EX, 27, 4.8, dark), circle(32 + k * EX - 1.6, 25, 1.6, { f: 'paper', s: 'none' })]),
      mark('M26 50Q32 45 38 50', 3),
    ],
    ['bitte', 'bittend', 'pleading', 'hundeblick', 'flehen'],
  ),
]

/** Faces in a row from bad to good, each centred `GAP` apart. */
const GAP = 66
const row = (mouths: ((f: ReturnType<typeof face>) => ShapeElement[])[]) =>
  mouths.flatMap((m, i) => {
    const f = face(32 + i * GAP, 32)
    return [f.head(), ...m(f)]
  })

const feedback: ShapeDef[] = [
  shape(
    'feedback-three', 'Feedback-Skala', 'Feedback scale', 196, 64,
    row([(f) => [...f.brows('worried'), ...f.dots(0, 1), f.frown()], (f) => [...f.dots(), f.flat()], (f) => [...f.dots(), f.smile()]]),
    ['feedback', 'skala', 'bewertung', 'retro', 'stimmung', 'rating'],
  ),
  shape(
    'feedback-five', 'Stimmungsskala', 'Mood scale', 328, 64,
    row([
      (f) => [...f.brows('angry'), ...f.dots(0, 1), f.frown()],
      (f) => [...f.dots(0, 1), f.frown()],
      (f) => [...f.dots(), f.flat()],
      (f) => [...f.dots(), f.smile()],
      (f) => [...f.joy(), f.open()],
    ]),
    ['stimmung', 'skala', 'mood', 'feedback', 'fuenf', 'retro'],
  ),
]

/** Turns local points (wrist at 0, 0, fingers up) by `deg` around the wrist placed at ox, oy; `flip` mirrors. */
const place = (ox: number, oy: number, deg: number, flip = false) => (q: Pt): Pt => {
  const a = (deg * Math.PI) / 180
  const x = flip ? -q[0] : q[0]
  return [ox + x * Math.cos(a) - q[1] * Math.sin(a), oy + x * Math.sin(a) + q[1] * Math.cos(a)]
}
/** A closed shape through corners, each rounded by its own radius. */
function rounded(points: Pt[], rs: number[]): string {
  const n = points.length
  const toward = (a: Pt, b: Pt, k: number): Pt => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [a[0] + ((b[0] - a[0]) * k) / len, a[1] + ((b[1] - a[1]) * k) / len]
  }
  let d = ''
  points.forEach((q, i) => {
    const prev = points[(i + n - 1) % n]
    const next = points[(i + 1) % n]
    d += `${i === 0 ? 'M' : 'L'}${p(...toward(q, prev, rs[i]))}Q${p(...q)} ${p(...toward(q, next, rs[i]))}`
  })
  return d + 'Z'
}
/** A flat hand of mitten shape, thumb out to the side; t places it. */
const mitten = (t: (q: Pt) => Pt): ShapeElement[] => [
  capsule(t([-10, -14]), t([-22, -30]), 5),
  path(rounded([t([-13, -6]), t([-13, -52]), t([13, -52]), t([13, -6])], [3, 11, 11, 3])),
  stroke(`M${p(...t([-4.5, -48]))}L${p(...t([-4.5, -34]))}M${p(...t([4.5, -48]))}L${p(...t([4.5, -34]))}`, 1.8),
  path(rounded([t([-12, -8]), t([12, -8]), t([12, 3]), t([-12, 3])], [2, 2, 2, 2]), { f: 'paper' }),
]

const HX = 44
const hands: ShapeDef[] = [
  shape(
    'applause', 'Applaus', 'Applause', 100, 92,
    [...mitten(place(66, 86, -14, true)), ...mitten(place(34, 86, 14)), stroke('M50 2V11M34 7L29 1M66 7L71 1', 2.5)],
    ['applaus', 'klatschen', 'applause', 'bravo', 'super', 'danke'],
    BLUE,
  ),
  shape(
    'heart-hands', 'Herz-Hände', 'Heart hands', 88, 92,
    [
      path(rounded([[16, 50], [36, 58], [34, 90], [16, 90]], [4, 4, 3, 3])), path(rounded([[72, 50], [52, 58], [54, 90], [72, 90]], [4, 4, 3, 3])),
      rect(15, 78, 20, 12, { rx: 2, f: 'paper' }), rect(53, 78, 20, 12, { rx: 2, f: 'paper' }),
      heart(HX, 40, 32, { f: 'fill' }), heart(HX, 43, 15, { f: 'paper' }),
      mark(`M${p(HX, 40 - 0.58 * 32)}L${p(HX, 43 - 0.58 * 15)}M${p(HX, 43 + 0.9 * 15)}L${p(HX, 40 + 0.9 * 32)}`, 2),
      mark(`M${p(HX - 32, 31)}L${p(HX - 15, 38.8)}M${p(HX + 32, 31)}L${p(HX + 15, 38.8)}`, 2),
      ...[[-0.32, -0.94], [-0.78, -0.8]].flatMap(([x, y]) => SIDES.map((k) => mark(`M${p(HX + k * x * 32, 40 + y * 32)}L${p(HX + k * x * 15, 43 + y * 15)}`, 1.8))),
    ],
    ['herz', 'haende', 'heart hands', 'liebe', 'danke', 'dankbar'],
    PINK,
  ),
]

const bubble: ShapeDef = shape(
  'speech-feeling', 'Sprechblase mit Gefühl', 'Speech bubble with feeling', 84, 76,
  [
    path('M12 2H72Q82 2 82 12V52Q82 62 72 62H32L14 74L18 62H12Q2 62 2 52V12Q2 2 12 2Z', { f: 'paper' }),
    circle(42, 32, 21), ellipse(35, 26, 2.6, 3.6, dark), ellipse(49, 26, 2.6, 3.6, dark), mark('M32 36Q42 46 52 36', 3),
  ],
  ['sprechblase', 'gefuehl', 'feeling', 'sagen', 'smiley', 'chat'],
)

export const SHAPES: ShapeDef[] = [...feelings, ...more, ...feedback, ...hands, bubble]
