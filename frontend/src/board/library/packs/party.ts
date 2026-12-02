/** Celebrations: gifts, balloons, cake, candles, party things, fireworks, Christmas, Easter, Halloween and weddings. */
import { BELOW, circle, ellipse, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'party', name: { de: 'Feiern', en: 'Celebrations' } }

const RED = '#f87171'
const CORAL = '#ff8a70'
const PINK = '#f472b6'
const VIOLET = '#a78bfa'
const BLUE = '#60a5fa'
const SKY = '#93c5fd'
const YELLOW = '#fde047'
const GOLD = '#fbbf24'
const ORANGE = '#fb923c'
const PEACH = '#fdba74'
const GREEN = '#4ade80'
const TEAL = '#2dd4bf'
const GREY = '#a1a1aa'

/** A thing of fixed proportions with its words below. */
const item = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[]): ShapeDef => ({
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

const r1 = (n: number) => Math.round(n * 10) / 10

/** A balloon hanging from its knot: centre x, top, half width, height of the body. */
function balloon(cx: number, top: number, rx: number, h: number): ShapeElement[] {
  const s = rx / 22
  const k = h / 56
  const b = top + h
  const at = (dx: number, y: number) => `${r1(cx + dx * s)} ${r1(y)}`
  return [
    path(`M${r1(cx - 4)} ${r1(b + 4)}L${r1(cx)} ${r1(b - 1)}L${r1(cx + 4)} ${r1(b + 4)}Z`),
    path(
      `M${at(0, b)}C${at(-15, b)} ${at(-22, top + 40 * k)} ${at(-22, top + 26 * k)}C${at(-22, top + 11 * k)} ${at(-12, top)} ${at(0, top)}` +
        `C${at(12, top)} ${at(22, top + 11 * k)} ${at(22, top + 26 * k)}C${at(22, top + 40 * k)} ${at(15, b)} ${at(0, b)}Z`,
    ),
    mark(`M${at(-13, top + 24 * k)}Q${at(-12, top + 13 * k)} ${at(-5, top + 8 * k)}`, 2.5),
  ]
}

/** A flame drawn in paper with its line, its foot at x, y. */
const flame = (x: number, y: number, size = 1): ShapeElement =>
  path(`M${x} ${y}C${r1(x - 5 * size)} ${r1(y)} ${r1(x - 6 * size)} ${r1(y - 7 * size)} ${x} ${r1(y - 15 * size)}C${r1(x + 6 * size)} ${r1(y - 7 * size)} ${r1(x + 5 * size)} ${y} ${x} ${y}Z`, { f: 'paper', w: 1.6 })

/** A spiral around cx, cy out to r, as an open line. */
function spiral(cx: number, cy: number, r: number, turns: number): string {
  const steps = Math.round(turns * 16)
  const points: string[] = []
  for (let i = 0; i <= steps; i++) {
    const a = (i / 16) * 2 * Math.PI
    const rr = (r * i) / steps
    points.push(`${r1(cx + Math.cos(a) * rr)} ${r1(cy + Math.sin(a) * rr)}`)
  }
  return 'M' + points.join('L')
}

/** Points turned by deg around the origin, then moved to ox, oy. */
function placed(points: [number, number][], ox: number, oy: number, deg: number): [number, number][] {
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return points.map(([x, y]) => [ox + x * c - y * s, oy + x * s + y * c])
}

/** A sparkling wine glass, its rim's middle at ox, oy, leaning by deg. */
function flute(ox: number, oy: number, deg: number): ShapeElement[] {
  const bowl: [number, number][] = [[-9, 0], [9, 0], [8, 28], [5, 36], [0, 38], [-5, 36], [-8, 28]]
  const wine: [number, number][] = [[-8.6, 11], [8.6, 11], [8, 28], [5, 36], [0, 38], [-5, 36], [-8, 28]]
  const at = (pts: [number, number][]) => through(placed(pts, ox, oy, deg))
  return [
    path(at([[-11, 60], [11, 60], [11, 64], [-11, 64]]), { f: 'paper' }),
    path(at([[-1.6, 37], [1.6, 37], [1.6, 60], [-1.6, 60]]), { f: 'paper' }),
    path(at(bowl), { f: 'paper' }),
    path(at(wine), { s: 'none' }),
    path(at(bowl), { f: 'none' }),
  ]
}

/** Rays around cx, cy from r to R, `count` of them, the first at deg. */
function rays(cx: number, cy: number, r: number, R: number, count: number, deg: number): string {
  return Array.from({ length: count }, (_, i) => {
    const a = ((deg + (i * 360) / count) * Math.PI) / 180
    return `M${r1(cx + Math.cos(a) * r)} ${r1(cy + Math.sin(a) * r)}L${r1(cx + Math.cos(a) * R)} ${r1(cy + Math.sin(a) * R)}`
  }).join('')
}

/** A path of M, L, C, Q and Z only, turned by deg around its origin and moved to ox, oy. */
function turned(d: string, ox: number, oy: number, deg: number): string {
  const tokens = d.match(/[MLCQZ]|-?[\d.]+/g) ?? []
  let out = ''
  let pending: number | null = null
  for (const t of tokens) {
    if (/[MLCQZ]/.test(t)) out += t
    else if (pending === null) pending = Number(t)
    else {
      const [[x, y]] = placed([[pending, Number(t)]], ox, oy, deg)
      out += `${/\d$/.test(out) ? ' ' : ''}${r1(x)} ${r1(y)}`
      pending = null
    }
  }
  return out
}

/** An egg around cx, cy as a closed path, narrower at the top. */
function eggPoints(cx: number, cy: number, rx: number, ry: number): [number, number][] {
  return Array.from({ length: 40 }, (_, i) => {
    const t = (i / 40) * 2 * Math.PI
    return [cx + rx * Math.sin(t) * (1 - 0.15 * Math.cos(t)), cy - ry * Math.cos(t)] as [number, number]
  })
}

/** Half the width of that egg at height y. */
function eggHalf(cy: number, rx: number, ry: number, y: number): number {
  const c = (cy - y) / ry
  return rx * Math.sqrt(Math.max(0, 1 - c * c)) * (1 - 0.15 * c)
}

/** A band of a ring around cx, cy between radii r and R, from angle a1 to a2 (degrees, clockwise). */
function band(cx: number, cy: number, r: number, R: number, a1: number, a2: number): string {
  const at = (rr: number, d: number) => `${r1(cx + Math.cos((d * Math.PI) / 180) * rr)} ${r1(cy + Math.sin((d * Math.PI) / 180) * rr)}`
  return `M${at(R, a1)}A${R} ${R} 0 0 1 ${at(R, a2)}L${at(r, a2)}A${r} ${r} 0 0 0 ${at(r, a1)}Z`
}

/** A quad turned around its centre: a piece of confetti. */
function piece(cx: number, cy: number, w: number, h: number, deg: number): string {
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const corners: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  return through(corners.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]))
}

// ---------- Birthday and party ----------

const party: ShapeDef[] = [
  item('gift', 'Geschenk', 'Gift', 80, 82, RED, [
    path('M40 24C30 6 14 8 20 18C24 24 34 24 40 24Z', { f: 'paper' }),
    path('M40 24C50 6 66 8 60 18C56 24 46 24 40 24Z', { f: 'paper' }),
    rect(10, 40, 60, 40, { rx: 2 }),
    rect(4, 24, 72, 16, { rx: 2 }),
    rect(34, 24, 12, 56, { f: 'paper' }),
    rect(34, 18, 12, 8, { rx: 3, f: 'paper' }),
  ], ['geschenk', 'gift', 'geburtstag', 'ueberraschung', 'present']),
  item('balloon', 'Luftballon', 'Balloon', 50, 92, PINK, [
    stroke('M25 64Q18 74 26 80Q32 86 24 91', 1.5),
    ...balloon(25, 2, 22, 58),
  ], ['ballon', 'luftballon', 'balloon', 'party', 'feier']),
  item('balloon-bunch', 'Ballon-Traube', 'Balloon bunch', 90, 100, VIOLET, [
    stroke('M24 56Q30 78 45 96M66 56Q60 78 45 96M45 72Q41 84 45 96', 1.5),
    ...balloon(24, 2, 21, 49),
    ...balloon(66, 2, 21, 49),
    ...balloon(45, 16, 21, 51),
  ], ['ballons', 'luftballons', 'balloons', 'party', 'geburtstag']),
  item('heart-balloon', 'Herz-Ballon', 'Heart balloon', 70, 96, RED, [
    stroke('M35 66Q28 76 36 82Q42 88 34 94', 1.5),
    path('M31 66L35 61L39 66Z'),
    path('M35 62C28 54 3 42 3 22C3 10 11 3 20 3C27 3 32 8 35 13C38 8 43 3 50 3C59 3 67 10 67 22C67 42 42 54 35 62Z'),
    mark('M12 24Q11 15 18 11', 2.5),
  ], ['herz', 'heart', 'ballon', 'valentinstag', 'liebe', 'love']),
  item('cake', 'Torte', 'Cake', 90, 92, PINK, [
    rect(2, 84, 86, 6, { rx: 3, f: 'paper' }),
    rect(8, 56, 74, 28, { rx: 4 }),
    rect(18, 34, 54, 22, { rx: 4 }),
    path('M8 62V60Q8 56 12 56H78Q82 56 82 60V62Q76 70 70 62Q64 70 58 62Q52 70 45 62Q38 70 32 62Q26 70 20 62Q14 70 8 62Z', { f: 'paper' }),
    path('M18 40V38Q18 34 22 34H68Q72 34 72 38V40Q66 47 60 40Q54 47 48 40Q42 47 36 40Q30 47 24 40Q21 44 18 40Z', { f: 'paper' }),
    rect(29, 18, 6, 16, { rx: 1, f: 'paper' }),
    rect(42, 18, 6, 16, { rx: 1, f: 'paper' }),
    rect(55, 18, 6, 16, { rx: 1, f: 'paper' }),
    flame(32, 16, 0.8),
    flame(45, 16, 0.8),
    flame(58, 16, 0.8),
  ], ['torte', 'kuchen', 'cake', 'geburtstag', 'birthday', 'feier']),
  item('birthday-candles', 'Geburtstagskerzen', 'Birthday candles', 70, 92, SKY, [
    ...[[15, 40], [35, 30], [55, 44]].flatMap(([x, top]) => [
      stroke(`M${x} ${top}V${top - 5}`, 2),
      rect(x - 7, top, 14, 88 - top, { rx: 2 }),
      mark(Array.from({ length: Math.floor((88 - top - 6) / 10) }, (_, i) => `M${x - 7} ${top + 12 + i * 10}L${x + 7} ${top + 5 + i * 10}`).join(''), 2),
      flame(x, top - 4, 1),
    ]),
  ], ['kerzen', 'kerze', 'candles', 'geburtstag', 'birthday']),
  item('party-hat', 'Partyhut', 'Party hat', 70, 90, VIOLET, [
    path('M35 14L62 80Q35 90 8 80Z'),
    ...[[35, 34], [28, 52], [43, 62], [22, 72], [48, 78]].map(([x, y]) => circle(x, y, 4, { f: 'paper', w: 1.2 })),
    path('M35 2L38 7L44 5L42 11L48 14L42 17L44 23L38 21L35 26L32 21L26 23L28 17L22 14L28 11L26 5L32 7Z', { f: 'paper' }),
  ], ['partyhut', 'hut', 'party hat', 'geburtstag', 'karneval']),
  item('party-horn', 'Tröte', 'Party horn', 100, 64, YELLOW, [
    rect(2, 27, 14, 12, { rx: 3, f: 'line' }),
    path('M14 28L66 20V46L14 38Z'),
    mark('M28 26V40M42 24V42M56 22V44', 1.8),
    circle(78, 33, 20),
    mark(spiral(78, 33, 17, 2.75), 1.8),
  ], ['troete', 'party horn', 'blower', 'party', 'karneval', 'silvester']),
  item('confetti', 'Konfetti', 'Confetti', 90, 90, PINK, [
    path(through([[8.5, 76.5], [30.1, 42.1], [49.9, 61.9], [15.5, 83.5]])),
    mark('M17 60L27 70M23 51L37 65', 2),
    path(piece(52, 28, 12, 7, 30)),
    path(piece(73, 16, 11, 7, -20)),
    path(piece(78, 50, 12, 7, 60)),
    path(piece(28, 10, 10, 7, -40)),
    circle(57, 7, 4.5),
    circle(84, 32, 4.5),
    circle(62, 42, 4.5),
    stroke('M42 36C42 26 34 24 38 16C41 10 48 12 48 6', 2.5),
    stroke('M56 56C64 54 66 64 74 64C80 64 80 72 86 72', 2.5),
  ], ['konfetti', 'confetti', 'luftschlange', 'party', 'silvester', 'feier']),
  {
    id: 'bunting',
    name: { de: 'Wimpelkette', en: 'Bunting' },
    words: ['wimpel', 'girlande', 'bunting', 'garland', 'party', 'deko'],
    vw: 120,
    vh: 50,
    quiet: true,
    fill: CORAL,
    elements: [
      stroke('M2 4Q60 28 118 4', 2),
      ...[0.06, 0.24, 0.42, 0.6, 0.78].map((t, i) => {
        const at = (u: number): [number, number] => [(1 - u) * (1 - u) * 2 + 2 * u * (1 - u) * 60 + u * u * 118, (1 - u) * (1 - u) * 4 + 2 * u * (1 - u) * 28 + u * u * 4]
        const a = at(t)
        const b = at(t + 0.16)
        return path(through([a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 30]]), { f: i % 2 === 0 ? 'fill' : 'paper' })
      }),
    ],
  },
]

// ---------- Celebrating ----------

const SPARK = 'M45 1V7M37 4L40 9M53 4L50 9'

const celebrating: ShapeDef[] = [
  item('invitation', 'Einladung', 'Invitation', 90, 78, BLUE, [
    path('M4 36L45 6L86 36Z'),
    rect(16, 12, 58, 46, { rx: 2, f: 'paper' }),
    path(through(starPoints(5, 45, 29, 10, 4.2))),
    stroke('M33 44H57', 2),
    path('M4 36L45 60L86 36V74Q86 76 84 76H6Q4 76 4 74Z'),
    mark('M4 74L36 54M86 74L54 54', 1.6),
  ], ['einladung', 'invitation', 'karte', 'party', 'geburtstag', 'hochzeit']),
  item('toast', 'Anstoßen', 'Toast', 90, 84, GOLD, [
    ...flute(35, 14, 18),
    ...flute(55, 14, -18),
    stroke(SPARK, 2),
  ], ['anstossen', 'sekt', 'prost', 'cheers', 'toast', 'silvester']),
  item('party-cracker', 'Knallbonbon', 'Party cracker', 100, 50, RED, [
    path(through([[30, 14], [21, 21], [6, 5], [9, 13], [2, 18], [8, 25], [2, 32], [9, 37], [6, 45], [21, 29], [30, 36]])),
    path(through([[70, 14], [79, 21], [94, 5], [91, 13], [98, 18], [92, 25], [98, 32], [91, 37], [94, 45], [79, 29], [70, 36]])),
    rect(28, 12, 44, 26, { rx: 4 }),
    mark('M28 25L36 17L44 25L52 17L60 25L68 17M32 33L40 25L48 33L56 25L64 33L72 25', 1.8),
    rect(20, 19, 5, 12, { rx: 1.5, f: 'line', s: 'none' }),
    rect(75, 19, 5, 12, { rx: 1.5, f: 'line', s: 'none' }),
  ], ['knallbonbon', 'cracker', 'party', 'silvester', 'weihnachten']),
  item('firework-rocket', 'Feuerwerksrakete', 'Firework rocket', 60, 100, RED, [
    stroke('M47 40V98', 3),
    stroke('M30 70Q26 76 30 80', 2),
    path(through(starPoints(6, 30, 88, 9, 3.5)), { f: 'paper', w: 1.4 }),
    path('M15 30L30 3L45 30Z', { f: 'paper' }),
    rect(15, 28, 30, 42, { rx: 2 }),
    mark('M15 40H45M15 58H45', 2),
  ], ['rakete', 'feuerwerk', 'silvester', 'firework', 'rocket', 'neujahr']),
  item('fireworks', 'Feuerwerk', 'Fireworks', 100, 100, VIOLET, [
    stroke(rays(40, 40, 9, 30, 12, -90), 3),
    ...Array.from({ length: 12 }, (_, i) => circle(40 + Math.cos(((i * 30 - 90) * Math.PI) / 180) * 36, 40 + Math.sin(((i * 30 - 90) * Math.PI) / 180) * 36, 4.5)),
    circle(40, 40, 5),
    stroke(rays(80, 80, 5, 14, 8, -90), 2.5),
    ...Array.from({ length: 8 }, (_, i) => circle(80 + Math.cos(((i * 45 - 90) * Math.PI) / 180) * 17, 80 + Math.sin(((i * 45 - 90) * Math.PI) / 180) * 17, 2.6)),
  ], ['feuerwerk', 'fireworks', 'silvester', 'neujahr', 'sternregen']),
  item('sparkler', 'Wunderkerze', 'Sparkler', 64, 100, GOLD, [
    stroke('M14 98L28 60', 2.5),
    path(piece(33, 45, 7, 34, 20), { f: 'soft' }),
    stroke(rays(42, 22, 13, 21, 8, -67.5), 2),
    path(through(starPoints(8, 42, 22, 14, 5.5))),
    path(through(starPoints(4, 10, 12, 8, 2.8))),
    path(through(starPoints(4, 58, 50, 7, 2.4))),
  ], ['wunderkerze', 'sparkler', 'silvester', 'funken', 'feier']),
  item('lantern', 'Laterne', 'Lantern', 70, 100, ORANGE, [
    stroke('M2 6Q34 -2 68 8', 3),
    stroke('M35 6L20 30M35 6L50 30', 1.5),
    path('M19 32Q6 60 19 88H51Q64 60 51 32Z'),
    rect(14, 28, 42, 7, { rx: 2, f: 'paper' }),
    rect(14, 85, 42, 7, { rx: 2, f: 'paper' }),
    path('M36 49A10 10 0 1 0 36 67A9 9 0 0 1 36 49Z', { f: 'paper', w: 1.4 }),
    path(through(starPoints(5, 46, 50, 6, 2.6)), { f: 'paper', w: 1.2 }),
    stroke('M35 92V98', 2),
  ], ['laterne', 'lantern', 'sankt martin', 'laternenumzug', 'herbst']),
  item('disco-ball', 'Discokugel', 'Disco ball', 80, 94, GREY, [
    stroke('M40 2V20', 2),
    rect(34, 18, 12, 8, { rx: 2, f: 'line' }),
    circle(40, 58, 32),
    mark([-20, -10, 10, 20].map((dy) => `M${r1(40 - Math.sqrt(32 * 32 - dy * dy))} ${58 + dy}H${r1(40 + Math.sqrt(32 * 32 - dy * dy))}`).join('') + [-20, -10, 0, 10, 20].map((a) => `M40 26Q${40 + 2 * a} 58 40 90`).join(''), 1.4),
    path(through(starPoints(4, 70, 14, 9, 2.5))),
    path(through(starPoints(4, 10, 24, 7, 2))),
  ], ['disco', 'discokugel', 'disco ball', 'party', 'tanzen', 'spiegelkugel']),
  item('wedding-rings', 'Eheringe', 'Wedding rings', 90, 80, GOLD, [
    circle(33, 52, 25),
    circle(33, 52, 18, { f: 'paper' }),
    circle(57, 52, 25),
    circle(57, 52, 18, { f: 'paper' }),
    path(band(33, 52, 18, 25, -55, 5)),
    path('M47 18L51 10H63L67 18L57 30Z', { f: 'paper' }),
    stroke('M47 18H67M53 18L57 30L61 18', 1.2),
  ], ['ringe', 'eheringe', 'hochzeit', 'wedding', 'rings', 'verlobung']),
  item('pumpkin', 'Halloween-Kürbis', 'Jack-o\'-lantern', 90, 84, ORANGE, [
    path('M42 22Q41 10 48 4L54 8Q48 12 49 22Z', { f: 'line' }),
    ellipse(27, 52, 23, 30),
    ellipse(63, 52, 23, 30),
    ellipse(45, 52, 24, 32),
    path('M30 48L36 37L42 48Z', { f: 'line' }),
    path('M48 48L54 37L60 48Z', { f: 'line' }),
    path('M28 58Q45 78 62 58Q56 62 52 62L50 67L46 63Q36 64 28 58Z', { f: 'line' }),
  ], ['kuerbis', 'halloween', 'pumpkin', 'herbst', 'gruselig']),
]

// ---------- Christmas and Easter ----------

const BELL = 'M0 0C-9 0 -13 9 -13 20C-13 29 -16 33 -20 37L20 37C16 33 13 29 13 20C13 9 9 0 0 0Z'

/** A bell hanging at ox, oy, swung by deg. */
function bell(ox: number, oy: number, deg: number): ShapeElement[] {
  const [[kx, ky]] = placed([[0, 38]], ox, oy, deg)
  return [circle(r1(kx), r1(ky), 4.5, { f: 'line' }), path(turned(BELL, ox, oy, deg)), mark(turned('M-15 31L15 31', ox, oy, deg), 2)]
}

/** A zigzag between x1 and x2, its points alternating between y1 and y2. */
function zigzag(x1: number, x2: number, y1: number, y2: number, count: number): string {
  const step = (x2 - x1) / count
  return 'M' + Array.from({ length: count + 1 }, (_, i) => `${r1(x1 + i * step)} ${i % 2 === 0 ? y2 : y1}`).join('L')
}

const seasons: ShapeDef[] = [
  item('christmas-tree', 'Weihnachtsbaum', 'Christmas tree', 80, 100, GREEN, [
    rect(33, 84, 14, 14, { rx: 1, f: 'paper' }),
    path('M40 44L76 84Q40 90 4 84Z'),
    path('M40 26L64 60Q40 65 16 60Z'),
    path('M40 12L54 38Q40 42 26 38Z'),
    ...[[33, 34], [48, 53], [26, 56], [56, 78], [38, 74], [18, 80]].map(([x, y]) => circle(x, y, 4, { f: 'paper', w: 1.4 })),
    path(through(starPoints(5, 40, 11, 11, 4.6)), { f: 'paper' }),
  ], ['weihnachtsbaum', 'christbaum', 'christmas tree', 'weihnachten', 'tannenbaum']),
  item('bauble', 'Christbaumkugel', 'Bauble', 70, 88, RED, [
    stroke('M35 18V12M35 12C29 12 29 3 35 3C41 3 41 12 35 12', 1.8),
    circle(35, 55, 31),
    path('M4.6 49H65.4A31 31 0 0 1 65.4 61H4.6A31 31 0 0 1 4.6 49Z', { f: 'paper' }),
    stroke(zigzag(6, 64, 51.5, 58.5, 10), 1.6),
    rect(27, 17, 16, 9, { rx: 2, f: 'paper' }),
    mark('M14 40Q17 31 25 27', 2.5),
  ], ['kugel', 'christbaumkugel', 'bauble', 'weihnachten', 'ornament']),
  item('christmas-star', 'Strohstern', 'Straw star', 80, 98, GOLD, [
    stroke('M40 2V22', 1.6),
    path(through(starPoints(8, 40, 60, 37, 18))),
    path(through(starPoints(8, 40, 60, 15, 7.5)), { f: 'paper', w: 1.4 }),
    circle(40, 60, 4.5),
  ], ['stern', 'strohstern', 'weihnachtsstern', 'christmas star', 'weihnachten', 'advent']),
  item('advent-wreath', 'Adventskranz', 'Advent wreath', 100, 84, GREEN, [
    ellipse(50, 64, 46, 18),
    ellipse(50, 62, 27, 7, { f: 'soft' }),
    ...[[40, 22, 52], [60, 22, 52], [20, 34, 70], [80, 34, 70]].flatMap(([x, top, bottom]) => [
      rect(x - 5, top, 10, bottom - top, { rx: 1.5, f: 'paper' }),
      stroke(`M${x} ${top}V${top - 3}`, 1.6),
      flame(x, top - 3, 0.75),
    ]),
    path('M4 64A46 18 0 0 0 96 64Q50 80 4 64Z'),
    mark('M12 58L17 61M26 52L31 56M70 52L74 56M84 57L89 60M30 72L36 74M48 76L54 76M64 73L70 71', 1.6),
  ], ['adventskranz', 'advent', 'kerzen', 'advent wreath', 'weihnachten']),
  item('stocking', 'Nikolausstiefel', 'Christmas stocking', 72, 92, RED, [
    stroke('M18 12C10 12 8 2 16 2', 1.8),
    path('M17 18H49V52L62 61Q71 68 66 79Q60 89 48 84L23 73Q12 68 15 58Z'),
    mark('M17 60Q22 68 30 70M55 64Q62 70 60 80', 1.8),
    rect(13, 6, 40, 14, { rx: 4, f: 'paper' }),
  ], ['strumpf', 'nikolaus', 'stiefel', 'stocking', 'weihnachten']),
  item('gingerbread-man', 'Lebkuchenmann', 'Gingerbread man', 76, 92, PEACH, [
    path('M32 31L14 33Q4 34 4 41Q4 48 14 48L26 47L24 60L14 78Q10 86 18 88Q24 90 28 84L38 68L48 84Q52 90 58 88Q66 86 62 78L52 60L50 47L62 48Q72 48 72 41Q72 34 62 33L44 31Z'),
    circle(38, 18, 15),
    path('M10 37Q13 41 10 45M66 37Q63 41 66 45M17 80Q22 79 23 84M59 80Q54 79 53 84', { f: 'none', s: 'paper', w: 2.2 }),
    circle(33, 15, 2.2, { f: 'line', s: 'none' }),
    circle(43, 15, 2.2, { f: 'line', s: 'none' }),
    mark('M32 22Q38 27 44 22', 2),
    circle(38, 42, 3.4, { f: 'paper', w: 1.2 }),
    circle(38, 54, 3.4, { f: 'paper', w: 1.2 }),
  ], ['lebkuchen', 'lebkuchenmann', 'gingerbread', 'weihnachten', 'backen', 'plaetzchen']),
  item('christmas-bells', 'Weihnachtsglocken', 'Christmas bells', 90, 72, GOLD, [
    stroke('M45 12L34 22M45 12L56 22', 2),
    ...bell(34, 22, 15),
    ...bell(56, 22, -15),
    path('M45 12C38 2 27 4 31 11C33 15 40 15 45 12Z', { f: 'paper' }),
    path('M45 12C52 2 63 4 59 11C57 15 50 15 45 12Z', { f: 'paper' }),
    circle(45, 12, 3.6, { f: 'paper' }),
  ], ['glocken', 'glocke', 'bells', 'weihnachten', 'laeuten']),
  item('easter-egg', 'Osterei', 'Easter egg', 64, 86, TEAL, [
    path(through(eggPoints(32, 44, 29, 41))),
    path(through([[32 - eggHalf(44, 29, 41, 40), 40], [32 + eggHalf(44, 29, 41, 40), 40], [32 + eggHalf(44, 29, 41, 56), 56], [32 - eggHalf(44, 29, 41, 56), 56]]), { f: 'paper' }),
    stroke(zigzag(32 - eggHalf(44, 29, 41, 48) + 1, 32 + eggHalf(44, 29, 41, 48) - 1, 43.5, 52.5, 8), 1.6),
    ...[20, 32, 44].map((x) => circle(x, 27, 3.4, { f: 'paper', w: 1.2 })),
    mark(`M${r1(32 - eggHalf(44, 29, 41, 68))} 68Q20 62 32 68T${r1(32 + eggHalf(44, 29, 41, 68))} 68`, 2),
  ], ['osterei', 'ei', 'ostern', 'easter egg', 'fruehling']),
  item('easter-bunny', 'Osterhase', 'Easter bunny', 80, 98, PINK, [
    path('M33 28C25 22 20 6 25 2C31 -1 37 12 38 26Z', { f: 'paper' }),
    path('M47 28C55 22 60 6 55 2C49 -1 43 12 42 26Z', { f: 'paper' }),
    path('M32 21C28 15 27 9 28 6C31 7 34 14 35 21Z', { s: 'none' }),
    path('M48 21C52 15 53 9 52 6C49 7 46 14 45 21Z', { s: 'none' }),
    ellipse(40, 74, 25, 21, { f: 'paper' }),
    ellipse(25, 93, 10, 4.5, { f: 'paper' }),
    ellipse(55, 93, 10, 4.5, { f: 'paper' }),
    circle(40, 40, 18, { f: 'paper' }),
    circle(33, 37, 2.3, { f: 'line', s: 'none' }),
    circle(47, 37, 2.3, { f: 'line', s: 'none' }),
    ellipse(40, 44, 3, 2.2, { w: 1.2 }),
    stroke('M35 49Q40 53 40 47Q40 53 45 49', 1.4),
    path(through(eggPoints(40, 76, 12, 15))),
    mark(zigzag(29, 51, 72, 78, 6), 1.6),
    ellipse(28, 72, 5.5, 4.5, { f: 'paper' }),
    ellipse(52, 72, 5.5, 4.5, { f: 'paper' }),
  ], ['osterhase', 'hase', 'ostern', 'easter bunny', 'osterei', 'fruehling']),
  item('easter-basket', 'Osterkorb', 'Easter basket', 90, 86, PEACH, [
    path(band(45, 48, 34, 40, 182, 358)),
    path(through(eggPoints(27, 42, 10, 13)), { f: 'paper' }),
    path(through(eggPoints(63, 42, 10, 13)), { f: 'paper' }),
    path(through(eggPoints(45, 36, 11, 15)), { f: 'paper' }),
    stroke(zigzag(36, 54, 33, 38, 5), 1.4),
    stroke('M19 40H35M55 44Q59 40 63 44T71 44', 1.4),
    path('M10 52H80L73 80Q72 84 68 84H22Q18 84 17 80Z'),
    mark('M14 64H76M17 74H73M30 56V84M45 56V84M60 56V84', 1.5),
    rect(5, 46, 80, 10, { rx: 4 }),
  ], ['osterkorb', 'korb', 'ostereier', 'ostern', 'easter basket']),
]

export const SHAPES: ShapeDef[] = [...party, ...celebrating, ...seasons]
