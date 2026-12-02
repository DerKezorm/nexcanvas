/**
 * Sports and leisure: balls, rackets and sticks, fitness gear, medals and the podium, stopwatch and whistle, games
 * (dice, cards, chess, puzzle), outdoor and water fun, and winter and wheels.
 */
import { BELOW, circle, ellipse, mark, path, polygonPoints, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'sport', name: { de: 'Sport und Freizeit', en: 'Sports and leisure' } }

const BLUE = '#60a5fa'
const SKY = '#93c5fd'
const RED = '#f87171'
const ORANGE = '#fb923c'
const PEACH = '#fdba74'
const GOLD = '#fbbf24'
const YELLOW = '#fde047'
const GREEN = '#4ade80'
const TEAL = '#2dd4bf'
const VIOLET = '#a78bfa'
const PINK = '#f472b6'
const GREY = '#a1a1aa'
const DARK = '#3f3f46'

/** A thing of fixed proportions, its name below. */
const item = (id: string, de: string, en: string, vw: number, vh: number, fill: string, words: string[], elements: ShapeElement[]): ShapeDef => ({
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
/** The point at `deg` degrees (0 = right, clockwise) and radius r around cx, cy. */
const at = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const t = (deg * Math.PI) / 180
  return [r1(cx + Math.cos(t) * r), r1(cy + Math.sin(t) * r)]
}
const pt = ([x, y]: [number, number]) => `${x} ${y}`

/** Turns a path of absolute M, L, C, Q and Z (no H, V, A) by `deg` degrees around cx, cy. */
const turn = (d: string, deg: number, cx: number, cy: number): string => {
  const a = (deg * Math.PI) / 180
  const parts = d.match(/[MLCQZ]|-?[\d.]+/g) ?? []
  let out = ''
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (/[MLCQZ]/.test(p)) {
      out += p
      continue
    }
    const x = Number(p) - cx
    const y = Number(parts[++i]) - cy
    out += `${r1(cx + x * Math.cos(a) - y * Math.sin(a))} ${r1(cy + x * Math.sin(a) + y * Math.cos(a))} `
  }
  return out.replace(/ ([MLCQZ])/g, '$1').trim()
}

/** A rounded rectangle as a path of L and Q only, so it can be turned. */
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}L${x + w - r} ${y}Q${x + w} ${y} ${x + w} ${y + r}L${x + w} ${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}L${x + r} ${y + h}Q${x} ${y + h} ${x} ${y + h - r}L${x} ${y + r}Q${x} ${y} ${x + r} ${y}Z`

const onPaper = (d: string, w: number): ShapeElement => path(d, { f: 'none', s: 'paper', w })
const tint = (d: string, w = 2): ShapeElement => path(d, { f: 'none', s: 'fill', w })
const soft = (d: string, w = 1.2): ShapeElement => path(d, { f: 'none', s: 'soft', w })

/** Strings across an ellipse (a racket head), cut to its edge, `step` apart. */
const strings = (cx: number, cy: number, rx: number, ry: number, step: number, w = 1.2): ShapeElement => {
  let d = ''
  for (let x = -Math.floor(rx / step) * step; x <= rx - 1; x += step) {
    if (Math.abs(x) >= rx - 1) continue
    const h = ry * Math.sqrt(1 - (x / rx) ** 2)
    d += `M${r1(cx + x)} ${r1(cy - h)}V${r1(cy + h)}`
  }
  for (let y = -Math.floor(ry / step) * step; y <= ry - 1; y += step) {
    if (Math.abs(y) >= ry - 1) continue
    const h = rx * Math.sqrt(1 - (y / ry) ** 2)
    d += `M${r1(cx - h)} ${r1(cy + y)}H${r1(cx + h)}`
  }
  return path(d, { f: 'none', s: 'line', w })
}

/** The patches of a football seen on a pentagon: centre pentagon, five patches at the rim, the seams between. */
function footballPatches(cx: number, cy: number, r: number): ShapeElement[] {
  const out: ShapeElement[] = [path(through(polygonPoints(5, cx, cy, r * 0.33)), { f: 'fill' })]
  let seams = ''
  for (let k = 0; k < 5; k++) {
    const a = -90 + k * 72
    const tip = at(cx, cy, r * 0.58, a)
    const left = at(cx, cy, r * 0.76, a - 24)
    const right = at(cx, cy, r * 0.76, a + 24)
    const rimL = at(cx, cy, r, a - 19)
    const rimR = at(cx, cy, r, a + 19)
    out.push(path(`M${pt(tip)}L${pt(right)}L${pt(rimR)}A${r} ${r} 0 0 0 ${pt(rimL)}L${pt(left)}Z`))
    seams += `M${pt(at(cx, cy, r * 0.33, a))}L${pt(tip)}M${pt(right)}L${pt(at(cx, cy, r * 0.76, a + 48))}`
  }
  out.push(stroke(seams, 1.8))
  return out
}

/** Short stitches across a quadratic seam, as on a baseball. */
function stitches(p0: [number, number], c: [number, number], p2: [number, number], count: number, len: number): string {
  let d = ''
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1)
    const x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0]
    const y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1]
    const dx = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p2[0] - c[0])
    const dy = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p2[1] - c[1])
    const n = Math.hypot(dx, dy)
    const nx = (-dy / n) * len
    const ny = (dx / n) * len
    const tx = (dx / n) * 1.6
    const ty = (dy / n) * 1.6
    d += `M${r1(x - nx - tx)} ${r1(y - ny - ty)}L${r1(x)} ${r1(y)}L${r1(x + nx - tx)} ${r1(y + ny - ty)}`
  }
  return d
}

const balls: ShapeDef[] = [
  item('soccer-ball', 'Fußball', 'Football', 80, 80, DARK, ['fussball', 'ball', 'soccer', 'football', 'tor'], [
    circle(40, 40, 37, { f: 'paper' }),
    ...footballPatches(40, 40, 37),
    circle(40, 40, 37, { f: 'none' }),
  ]),
  item('basketball', 'Basketball', 'Basketball', 80, 80, ORANGE, ['basketball', 'ball', 'korb', 'hoop', 'sport'], [
    circle(40, 40, 37),
    mark('M3 40H77M40 3V77M15 13Q32 40 15 67M65 13Q48 40 65 67', 2),
  ]),
  item('volleyball', 'Volleyball', 'Volleyball', 80, 80, SKY, ['volleyball', 'ball', 'beach', 'netz', 'sport'], [
    circle(40, 40, 37),
    ...[0, 120, 240].map((deg) => mark(turn('M40 40Q48 22 40 3', deg, 40, 40) + turn(`M${pt(at(40, 40, 37, -75))}Q${pt(at(40, 40, 16, -30))} ${pt(at(40, 40, 37, 15))}`, deg, 40, 40), 2)),
  ]),
  item('tennis-ball', 'Tennisball', 'Tennis ball', 80, 80, YELLOW, ['tennis', 'ball', 'tennisball', 'filz', 'sport'], [
    circle(40, 40, 37),
    onPaper('M13.8 13.8Q36 40 13.8 66.2M66.2 13.8Q44 40 66.2 66.2', 3),
  ]),
  item('baseball', 'Baseball', 'Baseball', 80, 80, RED, ['baseball', 'ball', 'softball', 'werfen', 'sport'], [
    circle(40, 40, 37, { f: 'paper' }),
    soft('M13.8 13.8Q32 40 13.8 66.2M66.2 13.8Q48 40 66.2 66.2', 1.5),
    tint(stitches([13.8, 13.8], [32, 40], [13.8, 66.2], 6, 3.4) + stitches([66.2, 13.8], [48, 40], [66.2, 66.2], 6, -3.4), 1.8),
    circle(40, 40, 37, { f: 'none' }),
  ]),
  item('rugby-ball', 'Football-Ei', 'Rugby ball', 100, 64, PEACH, ['rugby', 'football', 'american football', 'ei', 'ball'], [
    path('M2 32C18 -8 82 -8 98 32C82 72 18 72 2 32Z'),
    mark('M22 10Q14 32 22 54M78 10Q86 32 78 54', 2.5),
    onPaper('M34 30H66', 3),
    onPaper('M38 25V35M45 25V35M52 25V35M59 25V35', 2.2),
  ]),
  item('bowling', 'Bowling', 'Bowling', 96, 100, VIOLET, ['bowling', 'kegeln', 'kegel', 'pin', 'strike'], [
    path('M30 2C38 2 41 9 40 18C39 26 35 30 35 36C35 44 50 52 50 68C50 82 44 90 42 98H18C16 90 10 82 10 68C10 52 25 44 25 36C25 30 21 26 20 18C19 9 22 2 30 2Z', { f: 'paper' }),
    path('M23.6 26H36.4Q35.4 29 35.1 32H24.9Q24.6 29 23.6 26Z', { s: 'none' }),
    path('M25 36.5H35Q35.2 39 36.2 41.5H23.8Q24.8 39 25 36.5Z', { s: 'none' }),
    circle(68, 70, 27),
    circle(60, 58, 3.5, { f: 'paper' }),
    circle(71, 55, 3.5, { f: 'paper' }),
    circle(66, 67, 3.5, { f: 'paper' }),
  ]),
]

const rackets: ShapeDef[] = [
  item('tennis-racket', 'Tennisschläger', 'Tennis racket', 70, 112, BLUE, ['tennis', 'schlaeger', 'racket', 'tennisschlaeger', 'match'], [
    path('M27 62L31 80H39L43 62Z'),
    path('M30 66L35 76L40 66', { f: 'paper', w: 1.5 }),
    ellipse(35, 36, 32, 34),
    ellipse(35, 36, 25, 27, { f: 'paper' }),
    strings(35, 36, 25, 27, 7),
    rect(29, 78, 12, 32, { rx: 4, f: 'line' }),
  ]),
  item('table-tennis', 'Tischtennis', 'Table tennis', 92, 92, RED, ['tischtennis', 'ping pong', 'kelle', 'schlaeger', 'table tennis'], [
    path(turn(box(31, 52, 12, 38, 5), -45, 37, 37), { f: 'paper' }),
    path(turn('M30 52L44 52L44 64L30 64Z', -45, 37, 37), { f: 'paper' }),
    circle(37, 37, 34),
    mark('M14 24Q20 14 30 10', 2.5),
    circle(79, 13, 10, { f: 'paper' }),
  ]),
  item('badminton', 'Badminton', 'Badminton', 104, 112, GREEN, ['badminton', 'federball', 'shuttlecock', 'schlaeger', 'federballspiel'], [
    stroke('M28 60V80', 4),
    ellipse(28, 32, 25, 30),
    ellipse(28, 32, 19, 24, { f: 'paper' }),
    strings(28, 32, 19, 24, 6.5, 1),
    rect(22, 78, 12, 32, { rx: 4, f: 'line' }),
    path('M64 82L52 36H98L86 82Z', { f: 'paper' }),
    stroke('M68 82L62 36M75 82V36M82 82L88 36', 1.5),
    path('M53.8 43H96.2L94.6 49H55.4Z', { s: 'none' }),
    stroke('M52 36H98', 2),
    path('M64 82H86V86A11 11 0 0 1 64 86Z'),
  ]),
  item('golf', 'Golf', 'Golf', 100, 100, GREEN, ['golf', 'fahne', 'loch', 'golfschlaeger', 'green'], [
    ellipse(48, 86, 46, 12),
    ellipse(36, 86, 8, 3, { f: 'line', s: 'none' }),
    path('M38 6L72 17L38 28Z', { f: 'paper' }),
    stroke('M36 86V4', 3),
    stroke('M94 6L78 80', 3.5),
    path('M78 80L82 76L82 84Q72 92 62 88Q60 84 64 82Z', { f: 'line' }),
    circle(56, 80, 5, { f: 'paper' }),
  ]),
  item('hockey', 'Eishockey', 'Ice hockey', 100, 96, BLUE, ['hockey', 'eishockey', 'schlaeger', 'puck', 'stick'], [
    path('M12 4L22 2L64 76H94Q98 76 98 82V86Q98 90 94 90H58Q54 90 52 86Z'),
    mark('M70 76V90M78 76V90M86 76V90', 1.5),
    path('M12 4L22 2L32 20L21.5 23.6Z', { f: 'line' }),
    path('M8 70V78Q22 86 36 78V70', { f: 'line' }),
    ellipse(22, 70, 14, 5, { f: 'soft' }),
  ]),
]

/** A coloured tube: dark line with the fill inside (a frame, a post). */
const tube = (d: string, outer = 7, inner = 3.8): ShapeElement[] => [path(d, { f: 'none', s: 'line', w: outer }), path(d, { f: 'none', s: 'fill', w: inner })]

/** A spiral from radius r0 out to r1 in `turns` turns, as one line. */
function spiral(cx: number, cy: number, r0: number, r1: number, turns: number, start = -90): string {
  const steps = Math.round(turns * 36)
  const points: string[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    points.push(pt(at(cx, cy, r0 + (r1 - r0) * t, start + t * turns * 360)))
  }
  return 'M' + points.join('L')
}

/** A pointed leaf from (x, y), `len` long, pointing to `deg` degrees. */
const leaf = (x: number, y: number, deg: number, len: number) =>
  turn(`M${x} ${y}Q${r1(x + len * 0.34)} ${r1(y - len / 2)} ${x} ${r1(y - len)}Q${r1(x - len * 0.34)} ${r1(y - len / 2)} ${x} ${y}Z`, deg + 90, x, y)

/** One branch of a wreath around cx, cy: leaves from angle a to b, alternating out and in; mirrored when flip. */
function branch(cx: number, cy: number, r: number, a: number, b: number, count: number, len: number, flip: boolean): ShapeElement[] {
  const fx = (x: number) => (flip ? r1(2 * cx - x) : x)
  let leaves = ''
  for (let i = 0; i < count; i++) {
    const th = a + ((b - a) * i) / (count - 1)
    const [x, y] = at(cx, cy, r, th)
    const dir = th + 90 + (i === count - 1 ? 0 : i % 2 === 0 ? -38 : 38)
    leaves += leaf(fx(x), y, flip ? 180 - dir : dir, len)
  }
  const [x0, y0] = at(cx, cy, r, a - 8)
  const [x1, y1] = at(cx, cy, r, b)
  return [stroke(`M${fx(x0)} ${y0}A${r} ${r} 0 0 ${flip ? 0 : 1} ${fx(x1)} ${y1}`, 2.5), path(leaves)]
}

const fitness: ShapeDef[] = [
  item('dumbbell', 'Hantel', 'Dumbbell', 110, 50, VIOLET, ['hantel', 'kurzhantel', 'fitness', 'training', 'dumbbell', 'gym'], [
    rect(20, 20, 70, 10, { rx: 2, f: 'paper' }),
    rect(2, 13, 11, 24, { rx: 3 }),
    rect(11, 4, 14, 42, { rx: 3 }),
    rect(97, 13, 11, 24, { rx: 3 }),
    rect(85, 4, 14, 42, { rx: 3 }),
  ]),
  item('kettlebell', 'Kettlebell', 'Kettlebell', 80, 92, DARK, ['kettlebell', 'kugelhantel', 'fitness', 'krafttraining', 'gym'], [
    path('M14 46C8 22 20 2 40 2C60 2 72 22 66 46H54C58 28 52 15 40 15C28 15 22 28 26 46Z'),
    path('M40 30C60 30 76 44 76 62C76 74 70 84 64 90H16C10 84 4 74 4 62C4 44 20 30 40 30Z'),
    mark('M15 60Q16 48 26 42', 2.5),
  ]),
  item('jump-rope', 'Springseil', 'Jump rope', 100, 96, PINK, ['springseil', 'seilspringen', 'seil', 'jump rope', 'fitness'], [
    stroke('M18 36V46C18 100 82 100 82 46V36', 3),
    rect(10, 2, 16, 32, { rx: 7 }),
    rect(74, 2, 16, 32, { rx: 7 }),
    rect(12, 32, 12, 6, { rx: 2, f: 'line' }),
    rect(76, 32, 12, 6, { rx: 2, f: 'line' }),
  ]),
  item('running-shoe', 'Laufschuh', 'Running shoe', 112, 64, TEAL, ['laufschuh', 'turnschuh', 'sneaker', 'joggen', 'laufen', 'running'], [
    path('M6 50V16Q6 8 14 8H24Q28 20 40 20Q50 20 52 12L62 16Q70 28 86 32L100 37Q108 40 108 50Z'),
    mark('M57 23L63 17M65 28L71 22M73 32L79 26', 2.2),
    mark('M90 34Q86 42 90 50', 1.5),
    path('M4 48H108Q110 54 106 58Q102 62 94 62H12Q4 62 4 54Z', { f: 'paper' }),
    soft('M18 58V62M32 58V62M46 58V62M60 58V62M74 58V62M88 58V62', 1.5),
  ]),
  item('yoga-mat', 'Yogamatte', 'Yoga mat', 112, 70, PINK, ['yoga', 'yogamatte', 'matte', 'gymnastik', 'fitness'], [
    rect(30, 56, 80, 12, { rx: 3 }),
    circle(30, 40, 28),
    mark(spiral(30, 40, 4, 22, 2.4, 90), 2),
  ]),
  item('exercise-bike', 'Heimtrainer', 'Exercise bike', 100, 100, BLUE, ['heimtrainer', 'ergometer', 'fahrrad', 'spinning', 'cardio', 'fitness'], [
    rect(6, 90, 88, 8, { rx: 4, f: 'line' }),
    circle(68, 66, 21),
    circle(68, 66, 7, { f: 'paper' }),
    ...tube('M24 92L34 44M30 64Q50 62 62 44L68 20M72 92L66 72'),
    stroke('M38 66L44 78', 3),
    rect(40, 76, 12, 5, { rx: 2, f: 'line' }),
    circle(38, 66, 5, { f: 'line' }),
    path('M22 38H46Q48 44 42 46H28Q20 44 22 38Z', { f: 'line' }),
    ...tube('M62 20H84'),
    rect(80, 15, 14, 10, { rx: 4, f: 'line' }),
  ]),
]

const awards: ShapeDef[] = [
  item('medal', 'Medaille', 'Medal', 64, 96, GOLD, ['medaille', 'sieger', 'gold', 'preis', 'medal', 'gewinner'], [
    path('M12 2H28L40 40L28 46Z', { f: 'paper' }),
    path('M52 2H36L24 40L36 46Z', { f: 'paper' }),
    circle(32, 68, 26),
    circle(32, 68, 18, { f: 'none', s: 'ink', w: 1.5 }),
    path(through(starPoints(5, 32, 69, 11, 4.6)), { f: 'paper', w: 1.5 }),
  ]),
  item('rosette', 'Siegerschleife', 'Prize rosette', 76, 100, BLUE, ['schleife', 'rosette', 'preis', 'erster platz', 'auszeichnung', 'turnier'], [
    path('M26 52L12 96L24 88L32 98L40 56Z'),
    path('M50 52L64 96L52 88L44 98L36 56Z'),
    path(through(starPoints(16, 38, 36, 34, 29))),
    circle(38, 36, 22, { f: 'paper' }),
    tint('M33 31L40 26V46M33 46H46', 3.5),
  ]),
  item('podium', 'Siegertreppchen', 'Podium', 120, 76, BLUE, ['podest', 'siegertreppchen', 'platz', 'ranking', 'podium', 'sieger'], [
    rect(2, 24, 38, 50),
    rect(80, 38, 38, 36),
    rect(40, 4, 40, 70),
    mark('M55 24L61 20V40', 3.5),
    mark('M15 41Q15 35 21 35Q27 35 27 40Q27 44 15 53H28', 3.5),
    mark('M93 49Q94 45 99 45Q105 45 105 49Q105 53 99 54Q105 55 105 59Q105 64 99 64Q94 64 93 60', 3.5),
  ]),
  item('laurel-wreath', 'Lorbeerkranz', 'Laurel wreath', 100, 92, GREEN, ['lorbeer', 'kranz', 'sieger', 'ehre', 'laurel', 'champion'], [
    ...branch(50, 44, 38, 100, 238, 9, 17, false),
    ...branch(50, 44, 38, 100, 238, 9, 17, true),
  ]),
]

const referee: ShapeDef[] = [
  item('stopwatch', 'Stoppuhr', 'Stopwatch', 84, 98, RED, ['stoppuhr', 'zeit', 'messen', 'rekord', 'stopwatch', 'lauf'], [
    rect(38, 8, 8, 10, { f: 'line' }),
    rect(32, 2, 20, 8, { rx: 3 }),
    path(turn(box(37, 10, 10, 10, 2), 45, 42, 58)),
    circle(42, 58, 38),
    circle(42, 58, 29, { f: 'paper' }),
    stroke('M42 33V38M67 58H62M42 83V78M17 58H22', 2.5),
    stroke('M42 58L56 42', 3),
    circle(42, 58, 4, { f: 'line', s: 'none' }),
  ]),
  item('whistle', 'Trillerpfeife', 'Whistle', 100, 72, GREY, ['pfeife', 'trillerpfeife', 'schiedsrichter', 'trainer', 'whistle', 'referee'], [
    circle(14, 25, 8, { f: 'none', w: 3 }),
    path('M30 22H94Q98 22 98 26V34Q98 38 94 38H52.6A24 24 0 1 1 30 22Z'),
    path('M40 22H54V28H46Z', { f: 'paper' }),
    circle(30, 46, 11, { f: 'soft', w: 1.5 }),
  ]),
  item('soccer-goal', 'Tor', 'Goal', 124, 84, GREEN, ['tor', 'fussballtor', 'netz', 'goal', 'treffer'], [
    soft('M22 12V72M32 12V72M42 12V72M52 12V72M62 12V72M72 12V72M82 12V72M92 12V72M102 12V72M12 22H112M12 32H112M12 42H112M12 52H112M12 62H112'),
    path('M4 74V4H120V74H112V12H12V74Z', { f: 'paper' }),
    rect(0, 72, 124, 10, { rx: 3 }),
  ]),
]

/** A point turned by `deg` degrees around cx, cy. */
const rot = (x: number, y: number, deg: number, cx: number, cy: number): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [r1(cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)), r1(cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a))]
}
/** A heart around cx, cy, `s` = 1 about 24 wide. */
const heart = (cx: number, cy: number, s: number) => {
  const p = (x: number, y: number) => `${r1(cx + x * s)} ${r1(cy + y * s)}`
  return `M${p(0, 10)}C${p(-14, 0)} ${p(-12, -12)} ${p(-5, -12)}C${p(-2, -12)} ${p(0, -10)} ${p(0, -7)}C${p(0, -10)} ${p(2, -12)} ${p(5, -12)}C${p(12, -12)} ${p(14, 0)} ${p(0, 10)}Z`
}

const games: ShapeDef[] = [
  item('dice', 'Würfel', 'Dice', 100, 84, RED, ['wuerfel', 'spiel', 'zufall', 'dice', 'brettspiel', 'gluecksspiel'], [
    path(turn(box(46, 8, 48, 48, 9), 15, 70, 32)),
    ...[[-12, -12], [0, 0], [12, 12]].map(([dx, dy]) => circle(...rot(70 + dx, 32 + dy, 15, 70, 32), 4, { f: 'paper', w: 1.2 })),
    rect(4, 32, 50, 50, { rx: 9 }),
    ...[[-13, -13], [13, -13], [0, 0], [-13, 13], [13, 13]].map(([dx, dy]) => circle(29 + dx, 57 + dy, 4, { f: 'paper', w: 1.2 })),
  ]),
  item('playing-cards', 'Spielkarten', 'Playing cards', 92, 100, RED, ['karten', 'spielkarten', 'kartenspiel', 'poker', 'cards', 'herz'], [
    path(turn(box(14, 10, 48, 70, 6), -14, 38, 45), { f: 'paper' }),
    path(turn(heart(23, 22, 0.32), -14, 38, 45), { s: 'none' }),
    path(turn(box(32, 20, 48, 70, 6), 10, 56, 55), { f: 'paper' }),
    path(turn(heart(56, 56, 0.95), 10, 56, 55)),
    path(turn(heart(41, 32, 0.32), 10, 56, 55), { s: 'none' }),
    path(turn(heart(71, 79, 0.32), 10, 56, 55), { s: 'none' }),
  ]),
  item('chess-knight', 'Springer', 'Chess knight', 72, 100, DARK, ['schach', 'springer', 'pferd', 'strategie', 'chess', 'knight'], [
    path('M18 80C18 64 30 58 33 50C26 52 20 54 14 52C8 50 4 44 8 38L28 16L30 4L40 13C56 16 66 32 64 52C63 64 58 72 58 80Z'),
    circle(29, 27, 2.8, { f: 'paper', s: 'none' }),
    mark('M44 20Q58 30 56 50', 2),
    rect(13, 78, 46, 10, { rx: 3 }),
    rect(5, 86, 62, 12, { rx: 4 }),
  ]),
  item('game-piece', 'Spielfigur', 'Game piece', 56, 86, GREEN, ['spielfigur', 'brettspiel', 'figur', 'pawn', 'spiel', 'game'], [
    path('M20 30C16 44 10 60 4 74Q2 82 10 82H46Q54 82 52 74C46 60 40 44 36 30Z'),
    rect(14, 27, 28, 7, { rx: 3.5 }),
    circle(28, 16, 14),
    mark('M20 12Q22 6 28 5', 2.5),
  ]),
  item('puzzle-piece', 'Puzzleteil', 'Puzzle piece', 92, 92, VIOLET, ['puzzle', 'puzzleteil', 'teil', 'loesung', 'passt', 'piece'], [
    path('M4 18H28C26 14 26 4 38 4C50 4 50 14 48 18H72V42C76 40 88 40 88 52C88 64 76 64 72 62V86H48C50 82 50 72 38 72C26 72 26 82 28 86H4V62C8 64 18 64 18 52C18 40 8 40 4 42Z'),
    mark('M12 34V26H20', 2.5),
  ]),
]

const outdoor: ShapeDef[] = [
  item('campfire', 'Lagerfeuer', 'Campfire', 90, 92, ORANGE, ['lagerfeuer', 'feuer', 'camping', 'zelten', 'campfire', 'grillen'], [
    path('M45 4C54 18 68 28 68 48C68 62 58 72 45 72C32 72 22 62 22 48C22 36 30 30 33 20C37 28 39 31 42 32C42 22 40 12 45 4Z'),
    path('M45 36C51 44 57 50 57 58C57 66 52 71 45 71C38 71 33 66 33 58C33 51 40 46 45 36Z', { f: 'paper' }),
    path(turn(box(6, 70, 78, 14, 7), 13, 45, 77), { f: 'paper' }),
    path(turn(box(6, 70, 78, 14, 7), -13, 45, 77), { f: 'paper' }),
    soft(turn('M20 77L36 77', -13, 45, 77) + turn('M54 77L70 77', -13, 45, 77), 1.5),
  ]),
  item('fishing-rod', 'Angel', 'Fishing rod', 100, 100, BLUE, ['angel', 'angeln', 'fisch', 'haken', 'fishing', 'see'], [
    stroke('M90 8V60', 1.2),
    stroke('M10 94L90 8', 3),
    stroke('M8 96L24 79', 8),
    circle(32, 78, 9),
    stroke('M32 78L40 86', 2.5),
    circle(32, 78, 2.5, { f: 'line', s: 'none' }),
    circle(90, 66, 8, { f: 'paper' }),
    path('M82 66A8 8 0 0 1 98 66Z'),
    stroke('M90 74V86Q90 94 84 94Q79 94 79 89', 2),
  ]),
  item('kite', 'Drachen', 'Kite', 84, 112, RED, ['drachen', 'wind', 'herbst', 'steigen lassen', 'kite', 'spielen'], [
    stroke('M42 80Q30 90 42 98Q54 106 44 110', 1.5),
    path('M36 89.5L29 85V94ZM36 89.5L43 85V94Z'),
    path('M48.5 105L41.5 100.5V109.5ZM48.5 105L55.5 100.5V109.5Z'),
    path(through([[42, 2], [78, 36], [42, 80], [6, 36]])),
    path(through([[42, 2], [42, 36], [6, 36]]), { f: 'paper', s: 'none' }),
    path(through([[42, 36], [78, 36], [42, 80]]), { f: 'paper', s: 'none' }),
    stroke('M42 2V80M6 36H78', 1.5),
    path(through([[42, 2], [78, 36], [42, 80], [6, 36]]), { f: 'none' }),
  ]),
]

const water: ShapeDef[] = [
  item('rubber-duck', 'Badeente', 'Rubber duck', 100, 86, YELLOW, ['ente', 'badeente', 'baden', 'quietscheente', 'duck', 'wanne'], [
    path('M8 54C8 46 16 42 26 44H44C58 44 70 40 78 30C84 24 94 28 92 38C90 46 98 50 96 60C92 76 78 84 56 84H34C18 84 8 72 8 54Z'),
    path('M16 24C8 20 2 26 4 31C6 36 14 36 20 33Z'),
    circle(34, 26, 20),
    circle(30, 21, 3, { f: 'line', s: 'none' }),
    mark('M48 60Q62 72 78 58', 2.2),
  ]),
  item('swim-goggles', 'Schwimmbrille', 'Swim goggles', 112, 52, BLUE, ['schwimmbrille', 'schwimmen', 'brille', 'goggles', 'baden', 'tauchen'], [
    path('M2 21Q56 12 110 21V31Q56 22 2 31Z'),
    stroke('M48 26Q56 18 64 26', 4),
    ellipse(30, 26, 22, 18),
    ellipse(30, 26, 15, 11, { f: 'soft' }),
    ellipse(82, 26, 22, 18),
    ellipse(82, 26, 15, 11, { f: 'soft' }),
    onPaper('M21 23Q24 18 30 18M73 23Q76 18 82 18', 2),
  ]),
]

const wheelsAndSnow: ShapeDef[] = [
  item('skateboard', 'Skateboard', 'Skateboard', 120, 54, ORANGE, ['skateboard', 'skaten', 'rollbrett', 'board', 'skater'], [
    path('M24 22H40L36 34H28Z', { f: 'line' }),
    path('M80 22H96L92 34H84Z', { f: 'line' }),
    circle(32, 42, 10, { f: 'paper' }),
    circle(32, 42, 3, { f: 'line', s: 'none' }),
    circle(88, 42, 10, { f: 'paper' }),
    circle(88, 42, 3, { f: 'line', s: 'none' }),
    path('M2 8Q6 24 18 24H102Q114 24 118 8L113 6Q110 16 102 16H18Q10 16 7 6Z'),
  ]),
  item('skis', 'Ski', 'Skis', 84, 112, BLUE, ['ski', 'skifahren', 'piste', 'winter', 'skiing', 'schnee'], [
    stroke(turn('M42 6L42 102', 34, 42, 56) + turn('M42 6L42 102', -34, 42, 56), 2.5),
    ...[34, -34].map((deg) => circle(...rot(42, 92, deg, 42, 56), 4.5, { f: 'paper', w: 1.8 })),
    path(turn('M36 100L36 18Q36 4 42 4Q48 4 48 18L48 100Q48 106 42 106Q36 106 36 100Z', 18, 42, 56)),
    path(turn(box(35, 56, 14, 16, 3), 18, 42, 56), { f: 'paper' }),
    path(turn('M36 100L36 18Q36 4 42 4Q48 4 48 18L48 100Q48 106 42 106Q36 106 36 100Z', -18, 42, 56)),
    path(turn(box(35, 56, 14, 16, 3), -18, 42, 56), { f: 'paper' }),
  ]),
  item('sled', 'Schlitten', 'Sled', 112, 72, RED, ['schlitten', 'rodeln', 'winter', 'schnee', 'sled', 'rodel'], [
    stroke('M20 42V62M48 42V62M76 42V62', 4),
    stroke('M4 64H84Q104 64 106 46Q106 36 96 38', 4),
    rect(10, 30, 82, 13, { rx: 4 }),
    mark('M30 30V43M51 30V43M72 30V43', 1.5),
  ]),
  item('ice-skate', 'Schlittschuh', 'Ice skate', 100, 92, VIOLET, ['schlittschuh', 'eislaufen', 'eis', 'winter', 'skate', 'kufe'], [
    rect(18, 74, 8, 10, { f: 'line' }),
    rect(76, 74, 8, 10, { f: 'line' }),
    path('M8 82H88Q95 82 97 76Q100 80 98 84Q95 90 88 90H8Q4 90 4 86Q4 82 8 82Z', { f: 'paper' }),
    path('M14 4H40Q44 4 44 8V38Q44 44 50 46L82 54Q94 58 94 68V74H8V10Q8 4 14 4Z'),
    rect(6, 70, 90, 6, { rx: 2, f: 'line' }),
    mark('M34 12H44M34 20H44M34 28H44M36 36H46', 2),
  ]),
  item('boxing-glove', 'Boxhandschuh', 'Boxing glove', 84, 104, RED, ['boxen', 'boxhandschuh', 'kampf', 'boxing', 'glove', 'training'], [
    rect(18, 70, 50, 32, { rx: 5 }),
    rect(18, 78, 50, 9, { f: 'paper' }),
    path('M20 72C10 58 8 36 14 22C20 8 34 2 48 2C66 2 80 14 80 34C80 52 74 64 66 72Z'),
    mark('M30 40Q50 48 72 40', 2),
    path('M20 62C8 60 4 48 6 40C8 32 16 30 22 36L30 50Q30 60 20 62Z'),
  ]),
]

export const SHAPES: ShapeDef[] = [...balls, ...rackets, ...fitness, ...awards, ...referee, ...games, ...outdoor, ...water, ...wheelsAndSnow]
