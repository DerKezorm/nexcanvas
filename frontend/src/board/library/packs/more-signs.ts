/**
 * More signs and arrows: arrows bent along arcs and circles, block arrows that turn, swap, cross and split, check mark
 * variants, ratings (stars, hearts, thumbs down), number badges 1 to 9, round and angle brackets, notice signs.
 */
import { BELOW, BLUE, circle, mark, outline, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'signs', more: true }

type Pt = [number, number]

const ARROW = BLUE
const GREEN = '#4ade80'
const RED = '#f87171'

const r1 = (n: number) => Math.round(n * 10) / 10
const xy = ([x, y]: Pt) => `${r1(x)} ${r1(y)}`
const rad = (deg: number) => (deg * Math.PI) / 180
const onEllipse = (cx: number, cy: number, rx: number, ry: number, deg: number): Pt => [cx + Math.cos(rad(deg)) * rx, cy + Math.sin(rad(deg)) * ry]

/** A sign of fixed proportions, quiet unless it has words below. */
const sign = (id: string, de: string, en: string, vw: number, vh: number, elements: ShapeElement[], words: string[], fill: string, below = true): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  keep: true,
  elements,
  ...(below ? { text: BELOW } : { quiet: true }),
  fill,
})

const onPaper = (d: string, w: number): ShapeElement => path(d, { f: 'none', s: 'paper', w })

/** Moves points so the drawing starts 2 units from the top left; gives the box it needs. */
function fit(groups: Pt[][]): { groups: Pt[][]; vw: number; vh: number } {
  const all = groups.flat()
  const minX = Math.min(...all.map((p) => p[0]))
  const minY = Math.min(...all.map((p) => p[1]))
  const moved = groups.map((g) => g.map(([x, y]) => [r1(x - minX + 2), r1(y - minY + 2)] as Pt))
  const flat = moved.flat()
  return { groups: moved, vw: Math.ceil(Math.max(...flat.map((p) => p[0])) + 2), vh: Math.ceil(Math.max(...flat.map((p) => p[1])) + 2) }
}

/**
 * The outline of a block arrow along a line through `spine`: a band `band` wide, its head `head` to each side and
 * `reach` long, the tip at the spine's last point. Corners are mitred.
 */
function bandArrow(spine: Pt[], band: number, head: number, reach: number): Pt[] {
  const tip = spine[spine.length - 1]
  const prev = spine[spine.length - 2]
  const len = Math.hypot(tip[0] - prev[0], tip[1] - prev[1])
  const ux = (tip[0] - prev[0]) / len
  const uy = (tip[1] - prev[1]) / len
  const base: Pt = [tip[0] - ux * reach, tip[1] - uy * reach]
  const body = [...spine.slice(0, -1), base]
  const normal = (a: Pt, b: Pt): Pt => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  }
  const side = (off: number) =>
    body.map((p, i): Pt => {
      const a = i > 0 ? normal(body[i - 1], p) : null
      const b = i < body.length - 1 ? normal(p, body[i + 1]) : null
      if (a && b) {
        let nx = a[0] + b[0]
        let ny = a[1] + b[1]
        const l = Math.hypot(nx, ny)
        nx /= l
        ny /= l
        const k = 1 / (nx * a[0] + ny * a[1])
        return [p[0] + nx * off * k, p[1] + ny * off * k]
      }
      const n = (a ?? b) as Pt
      return [p[0] + n[0] * off, p[1] + n[1] * off]
    })
  const [nx, ny] = [-uy, ux]
  return [...side(band / 2), [base[0] + nx * head, base[1] + ny * head], tip, [base[0] - nx * head, base[1] - ny * head], ...side(-band / 2).reverse()]
}

/** Points along a circle arc, for spines that bend. */
const arcPoints = (cx: number, cy: number, r: number, from: number, to: number, steps: number): Pt[] =>
  Array.from({ length: steps + 1 }, (_, i) => onEllipse(cx, cy, r, r, from + ((to - from) * i) / steps))

/** A block arrow from points: placed at the top left, its outline for lines to meet. */
function blockArrow(id: string, de: string, en: string, shapes: Pt[][], words: string[], text?: ShapeDef['text']): ShapeDef {
  const { groups, vw, vh } = fit(shapes)
  return {
    id,
    name: { de, en },
    words: ['pfeil', 'arrow', ...words],
    vw,
    vh,
    elements: groups.map((g) => path(through(g))),
    ...(groups.length === 1 ? { outline: outline(vw, vh, groups[0]) } : {}),
    ...(text ? { text } : { quiet: true }),
    fill: ARROW,
  }
}

/**
 * A block arrow bent along an ellipse around cx, cy from `from` to `to` degrees (clockwise when `to` is larger), its
 * head at `to`: the path drawn with arcs and its outline sampled from them.
 */
function arcArrow(cx: number, cy: number, rx: number, ry: number, band: number, from: number, to: number, head: number, reach: number) {
  const dir = Math.sign(to - from)
  const half = band / 2
  const tipAt = to + (dir * (reach / ((rx + ry) / 2)) * 180) / Math.PI
  const at = (grow: number, deg: number) => onEllipse(cx, cy, rx + grow, ry + grow, deg)
  const large = Math.abs(to - from) > 180 ? 1 : 0
  const sweep = dir > 0 ? 1 : 0
  const headPoints: Pt[] = [at(head, to), at(0, tipAt), at(-head, to)]
  const d =
    `M${xy(at(half, from))}A${r1(rx + half)} ${r1(ry + half)} 0 ${large} ${sweep} ${xy(at(half, to))}` +
    headPoints.map((p) => `L${xy(p)}`).join('') +
    `L${xy(at(-half, to))}A${r1(rx - half)} ${r1(ry - half)} 0 ${large} ${1 - sweep} ${xy(at(-half, from))}Z`
  const steps = Math.max(2, Math.round(Math.abs(to - from) / 15))
  const along = (grow: number) => Array.from({ length: steps + 1 }, (_, i) => at(grow, from + ((to - from) * i) / steps))
  const points = [...along(half), ...headPoints, ...along(-half).reverse()].map(([x, y]) => [r1(x), r1(y)] as Pt)
  return { d, points }
}

/** A curved block arrow in a box of its own. */
function curvedArrow(id: string, de: string, en: string, vw: number, vh: number, arcs: { d: string; points: Pt[] }[], words: string[]): ShapeDef {
  return {
    id,
    name: { de, en },
    words: ['pfeil', 'arrow', ...words],
    vw,
    vh,
    keep: true,
    quiet: true,
    elements: arcs.map((a) => path(a.d)),
    ...(arcs.length === 1 ? { outline: outline(vw, vh, arcs[0].points) } : {}),
    fill: ARROW,
  }
}

/** A path of absolute M, L, H, V, C and Q commands, scaled by k and moved by dx, dy. */
function moved(d: string, k: number, dx = 0, dy = 0): string {
  let command = 'M'
  let axis = 0
  return d.replace(/[MLHVCQZ]|-?\d*\.?\d+/g, (token) => {
    if (/[A-Z]/.test(token)) {
      command = token
      axis = 0
      return token
    }
    const isY = command === 'V' || (command !== 'H' && axis % 2 === 1)
    axis++
    return `${r1(Number(token) * k + (isY ? dy : dx))}`
  })
}

/** Digits 1 to 9 as single strokes in a 48 box, about 14 wide and 23 high around its middle. */
const DIGITS = [
  'M19.5 17.5L25.5 12.5V35.5',
  'M18 18.5C18.5 11 30.5 11 30.5 18.5C30.5 25 18 28.5 18 35.5H31',
  'M18 16.5C20 11 30 11.5 30 17.5C30 22 26 23.5 22 23.5C27 23.5 31 25.5 31 29.5C31 36.5 20.5 37 17.5 32.5',
  'M28 35.5V12.5L16.5 29H32',
  'M30 12.5H19.5L18.5 23C24 20 31 22 31 28.5C31 36 21 37 17.5 32.5',
  'M29 14.5C21 11.5 17 18.5 17 26C17 32 20 35.5 24 35.5C28 35.5 31 32.5 31 28.5C31 24.5 28 21.5 24 21.5C20.5 21.5 17.5 24 17 27',
  'M17.5 12.5H31L22 35.5',
  'M24 23.5C19.5 23.5 18.5 20.5 18.5 18C18.5 14.5 21 12.5 24 12.5C27 12.5 29.5 14.5 29.5 18C29.5 20.5 28.5 23.5 24 23.5C19 23.5 17.5 26.5 17.5 29.5C17.5 33.5 20.5 35.5 24 35.5C27.5 35.5 30.5 33.5 30.5 29.5C30.5 26.5 29 23.5 24 23.5',
  'M19 33.5C27 36.5 31 29.5 31 22C31 16 28 12.5 24 12.5C20 12.5 17 15.5 17 19.5C17 23.5 20 26.5 24 26.5C27.5 26.5 30.5 24 31 21',
]
const DIGIT_NAMES = ['eins', 'zwei', 'drei', 'vier', 'fuenf', 'sechs', 'sieben', 'acht', 'neun']

/** A round badge with a digit, words below (step 1, step 2 …). */
const numberBadge = (n: number): ShapeDef =>
  sign(`number-${n}`, `Plakette ${n}`, `Badge ${n}`, 60, 60, [circle(30, 30, 30), circle(30, 30, 25.5, { f: 'none', s: 'ink', w: 1.5 }), onPaper(moved(DIGITS[n - 1], 1.25), 5.5)], ['nummer', 'number', 'schritt', 'step', DIGIT_NAMES[n - 1], `${n}`], '#ff8a70')

/** A five-pointed rating star around cx, cy. */
const STAR = starPoints(5, 30, 31, 30, 13)
const starAt = (dx: number, k: number, dy: number): Pt[] => STAR.map(([x, y]) => [r1(x * k + dx), r1(y * k + dy)] as Pt)

const HEART_LEFT = 'M50 14C46 6 38 0 28 0C12 0 0 12 0 28C0 52 20 70 50 92L44 66L56 50L42 34Z'
const HEART_RIGHT = 'M58 14C62 6 70 0 80 0C96 0 108 12 108 28C108 52 88 70 58 92L52 66L64 50L50 34Z'
const BULB = 'M23 0C36 0 46 10 46 23C46 33 39 38 36 44H10C7 38 0 33 0 23C0 10 10 0 23 0Z'
const SPARKLE = 'M30 0C32 20 40 28 60 30C40 32 32 40 30 60C28 40 20 32 0 30C20 28 28 20 30 0Z'
const TRIANGLE = 'M28 3Q32 -3 36 3L63 51Q66 57 59 57H5Q-2 57 1 51Z'
const HEART = 'M50 92C20 70 0 52 0 28C0 12 12 0 28 0C38 0 46 6 50 14C54 6 62 0 72 0C88 0 100 12 100 28C100 52 80 70 50 92Z'

const CHECK: Pt[] = [[0, 30], [11, 19], [26, 34], [59, 0], [70, 11], [26, 56]]

export const SHAPES: ShapeDef[] = [
  // Arrows along arcs and circles
  curvedArrow('arrow-ring', 'Kreispfeil im Uhrzeigersinn', 'Clockwise arrow', 100, 100, [arcArrow(50, 50, 33, 33, 14, -60, 240, 16, 20)], ['kreis', 'uhrzeigersinn', 'clockwise', 'drehen', 'rotate']),
  curvedArrow('arrow-sync', 'Zwei Kreispfeile', 'Sync arrows', 100, 100, [arcArrow(50, 50, 33, 33, 13, 195, 320, 15, 18), arcArrow(50, 50, 33, 33, 13, 15, 140, 15, 18)], ['abgleich', 'sync', 'aktualisieren', 'austausch', 'kreislauf']),
  curvedArrow('arrow-undo', 'Rückgängig', 'Undo arrow', 80, 59, [arcArrow(47, 39, 30, 30, 13, 30, -180, 15, 18)], ['rueckgaengig', 'undo', 'zurueck', 'rueckwaerts', 'back']),
  curvedArrow('arrow-redo', 'Wiederholen', 'Redo arrow', 80, 59, [arcArrow(33, 39, 30, 30, 13, 150, 360, 15, 18)], ['wiederholen', 'redo', 'vor', 'vorwaerts', 'forward']),
  curvedArrow('arrow-jump', 'Sprungpfeil', 'Jump arrow', 127, 56, [arcArrow(60, 46, 52, 38, 14, 170, 345, 16, 20)], ['sprung', 'jump', 'ueberspringen', 'skip', 'bogen', 'teilkreis']),
  blockArrow('arrow-zigzag', 'Zickzackpfeil', 'Zigzag arrow', [bandArrow([[6, 60], [36, 26], [64, 54], [102, 12]], 14, 17, 22)], ['zickzack', 'zigzag', 'umweg', 'detour']),
  blockArrow('arrow-turn', 'Abbiegepfeil', 'Turn arrow', [bandArrow([[22, 100], ...arcPoints(52, 52, 30, 180, 270, 6), [106, 22]], 16, 19, 24)], ['abbiegen', 'turn', 'kurve', 'gebogen', 'richtung']),
  {
    id: 'arrow-swap', name: { de: 'Pfeilpaar', en: 'Swap arrows' }, words: ['pfeil', 'arrow', 'tauschen', 'swap', 'hin und her', 'austausch'], vw: 110, vh: 74, quiet: true,
    elements: [path(through([[2, 10], [80, 10], [80, 1], [109, 17], [80, 33], [80, 24], [2, 24]])), path(through([[108, 50], [30, 50], [30, 41], [1, 57], [30, 73], [30, 64], [108, 64]]))], fill: ARROW,
  },
  blockArrow('arrow-cross', 'Kreuzungspfeile', 'Crossing arrows', [bandArrow([[4, 84], [98, 12]], 14, 17, 22), bandArrow([[4, 12], [98, 84]], 14, 17, 22)], ['kreuzung', 'mischen', 'shuffle', 'zufall', 'cross']),
  blockArrow('arrow-split', 'Verzweigung', 'Split arrow', [[[0, 43], [30, 43], [30, 13], [80, 13], [80, 2], [110, 20], [80, 38], [80, 27], [44, 27], [44, 73], [80, 73], [80, 62], [110, 80], [80, 98], [80, 87], [30, 87], [30, 57], [0, 57]]], ['verzweigung', 'split', 'aufteilen', 'gabelung', 'branch']),
  sign('arrow-circle-right', 'Pfeil im Kreis', 'Arrow in circle', 60, 60, [circle(30, 30, 30), onPaper('M15 30H43M32 19L43 30L32 41', 5)], ['pfeil', 'arrow', 'weiter', 'next', 'los'], ARROW),

  // Check marks
  sign('check-double', 'Doppelhaken', 'Double check', 100, 58, [path(through(CHECK.map(([x, y]) => [x + 29, y + 1] as Pt))), path(through(CHECK.map(([x, y]) => [x + 1, y + 1] as Pt)))], ['doppelt', 'gelesen', 'read', 'bestaetigt', 'ok'], GREEN, false),
  sign('check-badge', 'Geprüft', 'Verified', 60, 60, [path(through(starPoints(12, 30, 30, 30, 26))), onPaper('M17 31L26 40L44 21', 5)], ['geprueft', 'verifiziert', 'verified', 'echt', 'freigabe'], GREEN),
  sign('check-swoosh', 'Geschwungener Haken', 'Swoosh check', 98, 70, [path('M2 38C8 33 14 33 19 38L31 50C48 28 68 10 96 2C76 18 56 40 38 66C35 70 30 70 27 66Z')], ['haken', 'check', 'erledigt', 'done', 'geschwungen'], GREEN, false),
  sign('checkbox-x', 'Kästchen mit Kreuz', 'Crossed box', 40, 40, [rect(0, 0, 40, 40, { rx: 6, w: 2.5 }), mark('M12 12L28 28M28 12L12 28', 4)], ['kaestchen', 'checkbox', 'nein', 'abgelehnt', 'kreuz'], RED),
  // Ratings
  sign('star-half', 'Halber Stern', 'Half star', 60, 56, [path(through(STAR), { f: 'paper' }), path(through([5, 6, 7, 8, 9, 0].map((i) => STAR[i])), { s: 'none' }), path(through(STAR), { f: 'none' })], ['stern', 'star', 'halb', 'bewertung', 'rating'], '#fbbf24'),
  sign('star-empty', 'Leerer Stern', 'Empty star', 60, 56, [path(through(STAR), { f: 'paper', w: 2.5 })], ['stern', 'star', 'leer', 'bewertung', 'rating'], 'none'),
  sign('stars-three', 'Drei Sterne', 'Three stars', 100, 46, [path(through(starAt(0.5, 0.55, 13))), path(through(starAt(66.5, 0.55, 13))), path(through(starAt(26, 0.8, 0.2)))], ['sterne', 'stars', 'bewertung', 'rating', 'spitze', 'top'], '#fbbf24'),
  sign('heart-outline', 'Leeres Herz', 'Empty heart', 100, 92, [path(HEART, { f: 'paper', w: 3 })], ['herz', 'heart', 'leer', 'merken', 'favorit'], 'none'),
  sign('heart-broken', 'Gebrochenes Herz', 'Broken heart', 108, 92, [path(HEART_LEFT), path(HEART_RIGHT)], ['herz', 'heart', 'gebrochen', 'broken', 'trauer', 'trennung'], '#f472b6'),
  sign('thumbs-down', 'Daumen runter', 'Thumbs down', 60, 60, [rect(2, 2, 14, 32, { rx: 2 }), path('M20 32L30 56C36 56 40 52 38 44L36 36H54C58 36 60 32 59 28L54 8C53 4 50 2 46 2H20Z')], ['daumen', 'schlecht', 'dislike', 'nein', 'ablehnung'], RED),

  // Number badges
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(numberBadge),
  // Brackets
  { id: 'parenthesis', name: { de: 'Runde Klammer', en: 'Parenthesis' }, words: ['klammer', 'rund', 'parenthesis', 'einschub'], vw: 24, vh: 100, quiet: true, elements: [stroke('M22 1C4 22 4 78 22 99', 2.5)], fill: 'none' },
  { id: 'angle-bracket', name: { de: 'Spitze Klammer', en: 'Angle bracket' }, words: ['klammer', 'spitz', 'angle', 'bracket', 'kleiner als'], vw: 26, vh: 100, quiet: true, elements: [stroke('M24 1L2 50L24 99', 2.5)], fill: 'none' },
  {
    id: 'brace-horizontal', name: { de: 'Liegende Klammer', en: 'Horizontal brace' }, words: ['klammer', 'brace', 'zusammenfassen', 'summe', 'gruppe'], vw: 100, vh: 30,
    elements: [stroke('M1 1C1 15 10 13 30 13C44 13 50 15 50 29C50 15 56 13 70 13C90 13 99 15 99 1', 2.5)], text: { x: 0, y: 1.05, w: 1, h: 1.2 }, fill: 'none',
  },

  // Notice signs
  sign('attention', 'Achtung', 'Attention', 60, 60, [path('M26 3Q30 -1 34 3L57 26Q61 30 57 34L34 57Q30 61 26 57L3 34Q-1 30 3 26Z'), onPaper('M30 16V34', 5), circle(30, 43.5, 3.2, { f: 'paper', s: 'none' })], ['achtung', 'attention', 'hinweis', 'beachten', 'raute'], '#fbbf24'),
  sign('tip', 'Tipp', 'Tip', 60, 60, [circle(30, 30, 30), path(moved(BULB, 0.54, 17.6, 9), { f: 'paper', s: 'none' }), rect(23.5, 36, 13, 4, { rx: 2, f: 'paper', s: 'none' }), rect(25.5, 42, 9, 4, { rx: 2, f: 'paper', s: 'none' })], ['tipp', 'tip', 'idee', 'gluehbirne', 'rat', 'hinweis'], '#2dd4bf'),
  sign('timer', 'Timer', 'Timer', 60, 62, [rect(24, 1, 12, 7, { rx: 2 }), circle(30, 36, 25, { f: 'paper' }), path('M30 36V15A21 21 0 0 1 48.2 46.5Z', { s: 'none' }), circle(30, 36, 3, { f: 'line', s: 'none' })], ['timer', 'zeit', 'time', 'countdown', 'restzeit', 'stoppuhr'], '#fb923c'),
  sign('finish-flag', 'Zielflagge', 'Finish flag', 60, 80, [rect(6, 4, 50, 33, { f: 'paper', s: 'none' }), ...[0, 1, 2].flatMap((row) => [0, 1, 2, 3, 4].filter((col) => (row + col) % 2 === 0).map((col) => rect(6 + col * 10, 4 + row * 11, 10, 11, { s: 'none' }))), rect(6, 4, 50, 33, { f: 'none' }), stroke('M6 2V78', 3.5)], ['ziel', 'fertig', 'finish', 'geschafft', 'flagge', 'done'], '#3f3f46'),
  {
    id: 'label-new', name: { de: 'Neu-Etikett', en: 'New label' }, words: ['neu', 'new', 'etikett', 'label', 'neuheit'], vw: 120, vh: 48,
    elements: [rect(0, 0, 120, 48, { rx: 24 }), path(moved(SPARKLE, 0.53, 8, 8), { f: 'paper', s: 'none' })], text: { x: 0.36, y: 0, w: 0.58, h: 1 }, fill: '#f472b6',
  },
  sign('danger-voltage', 'Stromgefahr', 'Electrical hazard', 64, 58, [path(TRIANGLE), path('M36 15L24 36H32L28 51L41 29H33Z', { f: 'ink', s: 'none' })], ['gefahr', 'danger', 'strom', 'hochspannung', 'voltage', 'warnung'], '#fbbf24'),
  sign('bell', 'Glocke', 'Bell', 60, 60, [circle(30, 5, 3.5), circle(30, 51, 6.5), path('M30 4C19 4 12 13 12 25V37L5 47H55L48 37V25C48 13 41 4 30 4Z')], ['glocke', 'bell', 'erinnerung', 'reminder', 'benachrichtigung', 'alarm'], '#fbbf24'),
]
