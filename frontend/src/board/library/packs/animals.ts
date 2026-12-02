/** Animals: pets, farm, forest, sea and zoo animals, insects and birds. Seen from the side or the front, words below. */
import { BELOW, circle, ellipse, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'animals', name: { de: 'Tiere', en: 'Animals' } }

const ORANGE = '#fb923c'
const TAN = '#fdba74'
const YELLOW = '#fde047'
const GOLD = '#fbbf24'
const GREEN = '#4ade80'
const GREY = '#a1a1aa'
const DARK = '#3f3f46'
const PINK = '#f472b6'
const RED = '#f87171'

/** An animal of fixed proportions, its name below. */
const animal = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[]): ShapeDef => ({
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

const dot = (cx: number, cy: number, r = 2.6): ShapeElement => circle(cx, cy, r, { f: 'line', s: 'none' })
const leg = (x: number, y: number, w: number, h: number): ShapeElement => rect(x, y, w, h, { rx: w / 2.5 })

/** A leg on the far side: a shade darker than the near ones. */
const farLeg = (x: number, y: number, w: number, h: number): ShapeElement[] => [leg(x, y, w, h), rect(x + 1, y, w - 2, h - 1, { rx: w / 3, f: 'soft', s: 'none' })]

const r1 = (n: number) => Math.round(n * 10) / 10
type Pt = [number, number]

/**
 * A tapering limb (tail, trunk, neck, tentacle, a snake) along a chain of cubic curves (start, then three points per
 * curve), `from` wide at the start and `to` wide at the end, with a rounded tip: one closed outline, so sketch and line
 * follow it.
 */
function limb(curve: Pt[], from: number, to: number, steps = 18): string {
  const left: Pt[] = []
  const right: Pt[] = []
  const parts = (curve.length - 1) / 3
  let tip: Pt = curve[curve.length - 1]
  for (let k = 0; k <= steps * parts; k++) {
    const part = Math.min(Math.floor(k / steps), parts - 1)
    const t = k / steps - part
    const [a, b, c, d] = curve.slice(part * 3, part * 3 + 4)
    const at = (i: 0 | 1) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t ** 2 * c[i] + t ** 3 * d[i]
    const slope = (i: 0 | 1) => 3 * (1 - t) ** 2 * (b[i] - a[i]) + 6 * (1 - t) * t * (c[i] - b[i]) + 3 * t ** 2 * (d[i] - c[i])
    const [x, y, dx, dy] = [at(0), at(1), slope(0), slope(1)]
    const len = Math.hypot(dx, dy) || 1
    const h = (from + ((to - from) * k) / (steps * parts)) / 2
    left.push([x - (dy / len) * h, y + (dx / len) * h])
    right.push([x + (dy / len) * h, y - (dx / len) * h])
    if (k === steps * parts) tip = [x + (dx / len) * h, y + (dy / len) * h]
  }
  return through([...left, tip, ...right.reverse()])
}

/** A woolly outline: `count` bumps around an ellipse (a sheep, a cloud of a mane). */
function scallop(cx: number, cy: number, rx: number, ry: number, count: number, start = 0): string {
  const at = (i: number): [number, number] => {
    const a = start + (i * 2 * Math.PI) / count
    return [r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry)]
  }
  let d = `M${at(0).join(' ')}`
  for (let i = 1; i <= count; i++) {
    const [px, py] = at(i - 1)
    const [x, y] = at(i)
    const r = r1(Math.hypot(x - px, y - py) * 0.58)
    d += `A${r} ${r} 0 0 1 ${x} ${y}`
  }
  return d + 'Z'
}

/** A star with rounded tips (a starfish). */
function roundStar(count: number, cx: number, cy: number, outer: number, inner: number): string {
  const pts = starPoints(count, cx, cy, outer, inner)
  const n = pts.length
  let d = `M${r1(pts[n - 1][0])} ${r1(pts[n - 1][1])}`
  for (let i = 0; i < n; i += 2) {
    const tip = pts[i]
    const before = pts[(i - 1 + n) % n]
    const after = pts[i + 1]
    const near = (p: Pt) => `${r1(p[0] + (tip[0] - p[0]) * 0.78)} ${r1(p[1] + (tip[1] - p[1]) * 0.78)}`
    d += `L${near(before)}Q${r1(tip[0])} ${r1(tip[1])} ${near(after)}L${r1(after[0])} ${r1(after[1])}`
  }
  return d + 'Z'
}

/** Spines over a half ellipse, from the left end to the right (a hedgehog's back). */
function spines(cx: number, cy: number, rx: number, ry: number, count: number, depth: number): string {
  const pts: Pt[] = [[cx - rx, cy]]
  for (let i = 0; i <= count * 2; i++) {
    const a = Math.PI + (i * Math.PI) / (count * 2)
    const out = i % 2 === 1 ? 1 : 1 - depth
    pts.push([cx + Math.cos(a) * rx * out, cy + Math.sin(a) * ry * out])
  }
  pts.push([cx + rx, cy])
  return through(pts)
}

/** A pincer around cx, cy, open at the top; `side` 1 for the left one, -1 for the right. */
function claw(cx: number, cy: number, side: number): ShapeElement {
  const x = (dx: number) => r1(cx + dx * side)
  return path(`M${x(2)} ${cy + 12}C${x(-10)} ${cy + 12} ${x(-13)} ${cy - 2} ${x(-6)} ${cy - 12}L${x(-1)} ${cy - 3}L${x(7)} ${cy - 10}C${x(12)} ${cy - 2} ${x(10)} ${cy + 12} ${x(2)} ${cy + 12}Z`)
}

export const SHAPES: ShapeDef[] = [
  // Pets
  animal('fish', 'Fisch', 'Fish', 100, 60, ORANGE, [
    path('M42 16C46 6 54 2 64 4L66 16Z'),
    path('M28 30L4 12Q10 30 4 48Z'),
    path('M96 30C82 6 46 4 24 30C46 56 82 54 96 30Z'),
    dot(78, 26, 3.5),
    mark('M60 18Q54 30 60 42', 2),
  ], ['fisch', 'fish', 'aquarium', 'meer', 'haustier']),
  animal('cat', 'Katze', 'Cat', 84, 96, TAN, [
    path('M56 90C72 94 84 86 82 70C81 64 75 63 74 68C75 78 70 84 56 82Z'),
    path('M22 94C12 94 10 82 13 70C16 58 26 50 40 50C54 50 64 58 67 70C70 82 68 94 58 94Z'),
    mark('M34 94V80M46 94V80', 1.5),
    path('M20 24L18 4L32 14Q40 11 48 14L62 4L60 24Q66 32 64 40Q60 56 40 56Q20 56 16 40Q14 32 20 24Z'),
    path('M22 18L21 9L29 15Z', { f: 'soft', s: 'none' }),
    path('M58 18L59 9L51 15Z', { f: 'soft', s: 'none' }),
    ellipse(31, 33, 2.8, 4.2, { f: 'line', s: 'none' }),
    ellipse(49, 33, 2.8, 4.2, { f: 'line', s: 'none' }),
    path('M37 42H43L40 46Z', { f: 'line' }),
    mark('M40 46Q40 50 35 51M40 46Q40 50 45 51', 1.5),
    stroke('M28 44L10 41M28 48L11 51M52 44L70 41M52 48L69 51', 1.2),
  ], ['katze', 'cat', 'haustier', 'pet', 'kater']),
  animal('dog', 'Hund', 'Dog', 100, 80, GOLD, [
    path('M22 38C12 34 8 22 10 12C15 14 18 26 26 32Z'),
    ...farLeg(34, 46, 10, 32), ...farLeg(70, 46, 10, 32), leg(22, 46, 10, 32), leg(58, 46, 10, 32),
    rect(16, 30, 66, 26, { rx: 13 }),
    path('M62 26C60 12 68 4 80 4C88 4 92 10 92 16L98 20Q102 30 94 32H84C78 38 64 36 62 26Z'),
    path('M70 8C62 8 60 22 64 32C70 32 74 22 74 12Z', { f: 'soft' }),
    dot(82, 15, 2.5),
    dot(98, 22, 3),
  ], ['hund', 'dog', 'haustier', 'pet', 'welpe']),
  animal('rabbit', 'Hase', 'Rabbit', 80, 90, GREY, [
    path('M48 32C44 20 44 4 50 2C56 2 56 18 54 32Z'),
    path('M56 32C56 18 62 4 68 6C73 10 66 22 62 34Z'),
    path('M60 26C60 18 63 11 66 10C67 14 63 22 61 28Z', { f: 'soft', s: 'none' }),
    circle(9, 70, 8, { f: 'paper' }),
    path('M14 86C4 86 2 70 8 58C16 42 32 38 44 44C54 50 56 66 52 78C50 84 46 86 40 86Z'),
    ellipse(56, 42, 16, 13),
    dot(62, 38, 2.5),
    dot(71, 44, 2),
    ellipse(28, 84, 14, 4),
    ellipse(48, 84, 7, 4),
  ], ['hase', 'kaninchen', 'rabbit', 'bunny', 'haustier', 'ostern']),
  animal('mouse', 'Maus', 'Mouse', 100, 64, GREY, [
    stroke('M18 54C4 54 0 42 6 34', 2),
    path('M10 58C8 34 30 18 52 20C70 22 84 34 94 46Q98 54 90 56L20 58Z'),
    circle(54, 20, 13),
    circle(54, 20, 7, { f: 'soft', s: 'none' }),
    dot(74, 37, 2.5),
    dot(95, 50, 2.5),
    stroke('M84 46L96 40M84 50L98 52', 1.2),
  ], ['maus', 'mouse', 'nager', 'klein']),
  animal('turtle', 'Schildkröte', 'Turtle', 100, 64, GREEN, [
    leg(20, 42, 12, 20), leg(62, 42, 12, 20),
    path('M14 44L3 48L14 52Z'),
    path('M74 42C76 28 88 22 95 29C100 36 94 46 82 47Z'),
    path('M10 48C10 22 28 8 48 8C68 8 86 22 86 48Z'),
    rect(6, 44, 84, 9, { rx: 4.5 }),
    mark('M26 44L32 26H64L70 44M32 26L40 11M64 26L56 11', 1.5),
    dot(88, 31, 2.3),
  ], ['schildkroete', 'turtle', 'tortoise', 'langsam', 'panzer']),
  animal('parrot', 'Papagei', 'Parrot', 70, 100, RED, [
    path('M28 64L20 96H34L40 64Z'),
    path('M30 72C18 58 20 34 34 26C46 20 58 28 56 42C54 58 46 70 30 72Z'),
    path('M30 40C40 40 46 54 40 70C32 66 26 54 30 40Z', { f: 'soft' }),
    circle(44, 20, 15),
    circle(49, 18, 5, { f: 'paper' }),
    dot(49, 18, 2),
    path('M57 12C67 12 70 24 64 32C62 28 59 26 56 26Z', { f: 'paper' }),
    stroke('M4 77H66', 3),
    stroke('M34 70Q33 77 37 77M44 70Q43 77 47 77', 2),
  ], ['papagei', 'parrot', 'vogel', 'bird', 'bunt']),
  animal('bird', 'Vogel', 'Bird', 92, 72, '#93c5fd', [
    path('M18 38L2 28L6 48Z'),
    ellipse(42, 44, 28, 20),
    circle(64, 26, 14),
    path('M77 22L90 27L77 32Z', { f: 'line' }),
    dot(68, 23, 2.5),
    path('M28 42Q42 32 56 44Q44 54 28 42Z', { f: 'soft' }),
    stroke('M38 64V70M48 64V70', 2),
  ], ['vogel', 'bird', 'spatz', 'meise', 'zwitschern']),

  // Farm
  animal('cow', 'Kuh', 'Cow', 110, 80, DARK, [
    leg(20, 44, 9, 34), leg(32, 44, 9, 34), leg(68, 44, 9, 34), leg(80, 44, 9, 34),
    stroke('M18 30C10 34 8 44 8 54', 2),
    ellipse(8, 58, 3.5, 5.5, { f: 'fill' }),
    path('M44 52C44 62 58 62 58 52Z', { f: 'paper' }),
    rect(14, 22, 78, 34, { rx: 11, f: 'paper' }),
    path('M28 22H48C48 30 40 36 32 34C28 32 26 26 28 22Z', { s: 'none' }),
    path('M60 40C66 34 78 36 78 46C74 52 64 52 60 40Z', { s: 'none' }),
    path('M86 12C83 7 84 3 88 1C88 6 89 9 92 12Z', { f: 'paper' }),
    ellipse(80, 20, 8, 4, { f: 'fill' }),
    path('M82 18C84 10 96 8 100 14L106 36C108 46 100 50 94 48L88 44C80 38 80 26 82 18Z', { f: 'paper' }),
    path('M92 36L106 34C108 44 102 50 94 48C90 46 90 40 92 36Z', { f: 'soft' }),
    dot(92, 22, 2.4),
  ], ['kuh', 'cow', 'bauernhof', 'farm', 'milch', 'rind']),
  animal('pig', 'Schwein', 'Pig', 100, 72, PINK, [
    ...farLeg(34, 44, 9, 26), ...farLeg(72, 44, 9, 26), leg(24, 44, 9, 26), leg(62, 44, 9, 26),
    stroke('M12 34C4 34 4 24 10 24C15 24 15 31 9 31', 2),
    ellipse(48, 36, 38, 24),
    ellipse(88, 38, 7, 9),
    dot(87, 35, 1.6), dot(87, 41, 1.6),
    path('M66 15L74 3L82 19Z'),
    dot(74, 28, 2.5),
  ], ['schwein', 'pig', 'ferkel', 'bauernhof', 'farm', 'sparen']),
  animal('sheep', 'Schaf', 'Sheep', 100, 76, DARK, [
    leg(26, 46, 7, 28), leg(38, 46, 7, 28), leg(60, 46, 7, 28), leg(72, 46, 7, 28),
    path(scallop(48, 36, 36, 22, 14), { f: 'paper' }),
    ellipse(72, 30, 8, 4),
    ellipse(84, 36, 11, 15),
    circle(87, 32, 2.6, { f: 'paper', s: 'none' }),
    path(scallop(80, 21, 8, 5, 6), { f: 'paper' }),
  ], ['schaf', 'sheep', 'lamm', 'wolle', 'bauernhof', 'farm']),
  animal('horse', 'Pferd', 'Horse', 100, 90, ORANGE, [
    ...farLeg(30, 48, 8, 40), ...farLeg(76, 48, 8, 40), leg(20, 48, 8, 40), leg(66, 48, 8, 40),
    path('M20 38C8 42 4 58 8 74C14 66 16 52 24 44Z', { f: 'line' }),
    rect(16, 32, 68, 26, { rx: 13 }),
    path('M62 42L70 14C72 6 80 4 84 8L98 28C100 32 96 36 92 34L82 28L82 46Z'),
    path('M70 14C64 20 60 32 60 42L66 40C66 30 70 22 76 12Z', { f: 'line' }),
    path('M76 9L79 1L83 8Z'),
    dot(84, 17, 2.3),
  ], ['pferd', 'horse', 'pony', 'reiten', 'bauernhof', 'farm']),
  animal('hen', 'Huhn', 'Hen', 80, 84, RED, [
    stroke('M34 66V80M46 66V80M28 80H38M42 80H52', 2.5),
    path('M18 46C8 38 6 22 12 14C18 22 24 30 26 40Z', { f: 'paper' }),
    path('M14 44C14 30 30 28 44 34L52 20C56 14 66 14 68 22C70 30 66 36 66 44C66 60 56 70 40 70C24 70 14 60 14 44Z', { f: 'paper' }),
    path('M54 18C52 10 57 7 60 11C62 5 68 7 66 13C71 13 70 19 66 20Z'),
    path('M68 23L78 27L68 31Z'),
    path('M66 32C69 38 65 41 62 36Z'),
    dot(61, 24, 2.3),
    path('M26 46Q40 38 52 48Q42 58 26 46Z', { f: 'soft' }),
  ], ['huhn', 'henne', 'hen', 'chicken', 'ei', 'bauernhof']),
  animal('chick', 'Küken', 'Chick', 70, 72, YELLOW, [
    stroke('M30 60V69M40 60V69M26 69H32M38 69H44', 2.2),
    ellipse(34, 44, 26, 21),
    circle(38, 22, 15),
    path('M16 44Q26 36 36 46Q26 54 16 44Z', { f: 'soft' }),
    path('M52 19L62 23L52 27Z'),
    dot(44, 19, 2.5),
    stroke('M36 7Q37 2 42 3', 2),
  ], ['kueken', 'chick', 'ostern', 'easter', 'baby', 'gelb']),
  animal('duck', 'Ente', 'Duck', 100, 72, ORANGE, [
    path('M6 30L18 40C30 44 40 44 46 40C46 26 52 14 66 14C78 14 84 24 82 34L80 40C90 44 92 54 84 62C74 70 30 70 16 60C8 54 4 42 6 30Z', { f: 'paper' }),
    path('M80 24C88 22 98 24 98 28C98 32 88 34 80 32Z'),
    dot(70, 24, 2.5),
    path('M30 46C40 40 56 42 62 50C52 58 38 56 30 46Z', { f: 'soft' }),
    stroke('M2 69Q12 65 22 69T42 69T62 69T82 69T100 69', 1.5),
  ], ['ente', 'duck', 'teich', 'schwimmen', 'vogel']),
  animal('paw', 'Pfote', 'Paw print', 70, 70, DARK, [
    path('M35 34C46 34 58 46 58 56C58 64 50 67 44 65C40 64 38 63 35 63C32 63 30 64 26 65C20 67 12 64 12 56C12 46 24 34 35 34Z'),
    ellipse(10, 34, 7, 9), ellipse(25, 15, 7.5, 10), ellipse(45, 15, 7.5, 10), ellipse(60, 34, 7, 9),
  ], ['pfote', 'paw', 'spur', 'tatze', 'haustier', 'pet']),

  // Forest
  animal('fox', 'Fuchs', 'Fox', 100, 76, ORANGE, [
    path(limb([[30, 44], [16, 40], [6, 50], [4, 66]], 16, 12)),
    path('M2 58C2 64 4 70 8 72C12 70 13 66 12 62C9 62 5 61 2 58Z', { f: 'paper' }),
    ...farLeg(40, 46, 7, 28), ...farLeg(74, 46, 7, 28), leg(30, 46, 7, 28), leg(64, 46, 7, 28),
    rect(30, 64, 7, 10, { rx: 2.8, f: 'line' }), rect(64, 64, 7, 10, { rx: 2.8, f: 'line' }),
    rect(26, 30, 58, 22, { rx: 11 }),
    path('M66 20L66 3L78 14Z'),
    path('M74 18L80 2L86 18Z'),
    path('M62 32C60 20 68 13 78 14C84 15 88 20 92 24L98 29Q100 34 94 35L76 40C68 42 62 38 62 32Z'),
    path('M70 39C76 34 86 34 96 34Q92 38 86 40L76 42C73 42 71 41 70 39Z', { f: 'paper' }),
    dot(80, 24, 2.4),
    dot(97, 31, 2.6),
  ], ['fuchs', 'fox', 'wald', 'forest', 'schlau']),
  animal('deer', 'Reh', 'Deer', 90, 100, TAN, [
    ...farLeg(32, 60, 6, 38), ...farLeg(68, 60, 6, 38), leg(24, 60, 6, 38), leg(60, 60, 6, 38),
    path('M22 52L13 48L17 58Z'),
    rect(18, 46, 58, 22, { rx: 11 }),
    stroke('M66 22L60 6M63 14L54 9M70 22L76 6M73 14L82 9', 3),
    path('M60 26L50 20L58 30Z'),
    path('M58 54L62 30C62 23 68 19 74 21L87 31C90 35 86 38 82 36L74 33L72 56Z'),
    path('M80 34L87 31C90 35 86 38 82 36Z', { f: 'line' }),
    dot(72, 27, 2.3),
  ], ['reh', 'hirsch', 'deer', 'wald', 'forest', 'geweih']),
  animal('owl', 'Eule', 'Owl', 70, 92, TAN, [
    stroke('M2 86H68', 3),
    path('M10 2L24 12Q35 9 46 12L60 2L62 30V62C62 76 50 84 35 84C20 84 8 76 8 62V30Z'),
    path('M8 44C2 54 2 66 10 76C12 64 12 52 8 44Z', { f: 'soft' }),
    path('M62 44C68 54 68 66 60 76C58 64 58 52 62 44Z', { f: 'soft' }),
    ellipse(35, 64, 17, 16, { f: 'soft', s: 'none' }),
    mark('M27 58L30 61L33 58M37 58L40 61L43 58M32 67L35 70L38 67', 1.5),
    circle(23, 30, 11, { f: 'paper' }),
    circle(47, 30, 11, { f: 'paper' }),
    dot(24, 31, 5), dot(46, 31, 5),
    path('M31 40H39L35 48Z', { f: 'line' }),
    stroke('M26 84V88M32 84V88M38 84V88M44 84V88', 2),
  ], ['eule', 'owl', 'kauz', 'nacht', 'weise', 'wald']),
  animal('hedgehog', 'Igel', 'Hedgehog', 100, 66, TAN, [
    leg(22, 50, 10, 14), leg(52, 50, 10, 14),
    path(spines(40, 56, 38, 50, 9, 0.22)),
    path('M58 58C56 42 64 30 76 32C84 34 92 42 97 48Q99 54 94 55L76 58Z', { f: 'paper' }),
    dot(97, 50, 3),
    dot(78, 41, 2.4),
    mark('M20 40L26 30M36 36L40 24M50 38L54 26', 1.5),
  ], ['igel', 'hedgehog', 'stacheln', 'wald', 'herbst']),
  animal('squirrel', 'Eichhörnchen', 'Squirrel', 80, 90, ORANGE, [
    path('M30 84C10 84 0 68 6 50C10 38 2 28 8 16C14 4 32 2 36 14C40 24 28 26 26 36C24 48 34 58 40 70Z'),
    path('M30 86C24 86 22 76 26 64C30 50 40 44 50 46C60 48 62 62 58 74C56 82 50 86 44 86Z'),
    path('M51 52C57 56 57 70 52 80C48 72 48 60 51 52Z', { f: 'paper' }),
    path('M50 28L49 14L58 25Z'),
    path('M42 38C42 28 50 24 58 25C66 26 70 32 74 36Q76 41 71 43L58 47C50 48 42 46 42 38Z'),
    dot(60, 32, 2.4),
    dot(74, 38, 2.2),
    ellipse(66, 56, 6, 7, { f: 'paper' }),
    path('M60 54C58 48 74 48 72 54Z', { f: 'line' }),
    ellipse(42, 86, 11, 3.5),
  ], ['eichhoernchen', 'squirrel', 'nuss', 'wald', 'herbst']),
  animal('bear', 'Bär', 'Bear', 110, 76, TAN, [
    ...farLeg(32, 44, 13, 30), ...farLeg(76, 44, 13, 30), leg(18, 44, 13, 30), leg(62, 44, 13, 30),
    path('M10 46C8 30 20 22 34 22C42 14 60 12 70 18C78 22 84 30 86 42C86 50 82 56 76 56H18C12 54 10 52 10 46Z'),
    circle(84, 27, 6),
    path('M74 40C74 30 82 26 90 27C96 28 100 32 104 37Q108 43 103 46L92 49C82 49 74 47 74 40Z'),
    path('M97 36C100 35 103 35 104 37Q108 43 103 46L97 47C95 43 95 39 97 36Z', { f: 'soft' }),
    dot(90, 34, 2.4),
    dot(105, 40, 2.6),
  ], ['baer', 'bear', 'wald', 'braunbaer', 'teddy']),
  animal('frog', 'Frosch', 'Frog', 90, 74, GREEN, [
    ellipse(16, 60, 14, 10), ellipse(74, 60, 14, 10),
    path('M14 50C14 30 28 22 45 22C62 22 76 30 76 50C76 64 62 70 45 70C28 70 14 64 14 50Z'),
    ellipse(45, 58, 17, 9, { f: 'soft', s: 'none' }),
    circle(28, 20, 12), circle(62, 20, 12),
    circle(28, 19, 7, { f: 'paper' }), circle(62, 19, 7, { f: 'paper' }),
    dot(29, 19, 3.4), dot(61, 19, 3.4),
    mark('M28 40Q45 52 62 40', 2),
    ellipse(32, 70, 8, 3.5), ellipse(58, 70, 8, 3.5),
  ], ['frosch', 'frog', 'kroete', 'teich', 'quaken']),
  animal('snail', 'Schnecke', 'Snail', 100, 70, GOLD, [
    stroke('M80 32L75 14M86 33L92 16', 2),
    dot(75, 13, 3), dot(92, 15, 3),
    path('M4 66C4 60 10 57 18 57H64C68 42 72 32 78 30C84 28 90 32 90 38C90 46 86 54 86 60C86 64 82 67 76 67H6Z', { f: 'paper' }),
    circle(42, 34, 26),
    mark('M44 36C45 31 37 30 36 36C35 44 48 46 50 36C52 25 34 21 28 33C23 44 30 55 42 57', 2),
    dot(82, 38, 2.2),
  ], ['schnecke', 'snail', 'langsam', 'garten', 'regen']),

  // Sea
  animal('whale', 'Wal', 'Whale', 110, 72, '#60a5fa', [
    stroke('M74 20C74 12 70 6 64 6M74 20C74 12 78 6 84 6M74 20V4', 2.2),
    path(limb([[30, 50], [16, 48], [10, 40], [8, 28]], 16, 6)),
    path('M10 30L0 20Q6 16 10 22Q12 14 18 16Z'),
    path('M22 48C22 32 42 22 66 22C90 22 106 34 106 50C106 61 96 67 80 67H42C30 67 22 60 22 48Z'),
    path('M40 67C54 58 80 56 105 54C103 63 94 67 80 67Z', { f: 'paper' }),
    path('M60 56L52 66L68 60Z', { f: 'soft' }),
    dot(88, 42, 2.6),
  ], ['wal', 'whale', 'meer', 'ozean', 'sea']),
  animal('dolphin', 'Delfin', 'Dolphin', 100, 72, '#93c5fd', [
    path('M50 22L60 4L68 22Z'),
    path('M16 60L2 54L8 64L4 72L20 66Z'),
    path('M10 64C22 36 48 18 76 18C86 18 92 20 98 25L88 28C86 34 80 38 70 40C52 42 32 52 18 66Z'),
    path('M62 39L56 52L72 41Z'),
    path('M98 25L88 28C86 34 80 38 70 40C58 41 46 46 34 52C48 42 70 34 84 28Z', { f: 'paper' }),
    dot(82, 25, 2.3),
  ], ['delfin', 'dolphin', 'meer', 'springen', 'sea']),
  animal('shark', 'Hai', 'Shark', 110, 60, GREY, [
    path('M46 22L58 2L66 22Z'),
    path('M24 30L6 4L11 30L8 48Z'),
    path('M106 32C94 18 66 14 44 18C32 20 22 26 16 30C22 36 34 42 46 44C70 48 94 44 106 32Z'),
    path('M106 32C94 44 70 48 46 44C40 43 34 41 30 38C50 41 82 40 106 32Z', { f: 'paper' }),
    path('M60 42L50 56L72 43Z'),
    mark('M76 24V33M81 23V32M86 23V31', 1.5),
    dot(92, 26, 2.4),
  ], ['hai', 'shark', 'meer', 'gefahr', 'zaehne']),
  animal('octopus', 'Krake', 'Octopus', 90, 90, '#a78bfa', [
    path(limb([[20, 46], [14, 64], [2, 66], [4, 82]], 12, 5)),
    path(limb([[32, 50], [30, 68], [20, 76], [24, 88]], 11, 5)),
    path(limb([[45, 52], [46, 70], [40, 78], [46, 88]], 11, 5)),
    path(limb([[58, 50], [60, 68], [70, 76], [66, 88]], 11, 5)),
    path(limb([[70, 46], [76, 64], [88, 66], [86, 82]], 12, 5)),
    path('M14 42C14 18 28 4 45 4C62 4 76 18 76 42C76 52 64 58 45 58C26 58 14 52 14 42Z'),
    circle(35, 34, 6, { f: 'paper' }), circle(55, 34, 6, { f: 'paper' }),
    dot(36, 35, 3), dot(54, 35, 3),
    mark('M38 46Q45 51 52 46', 2),
    mark('M24 22Q26 14 32 11', 2),
  ], ['krake', 'oktopus', 'octopus', 'tintenfisch', 'meer']),
  animal('crab', 'Krebs', 'Crab', 100, 74, RED, [
    stroke('M28 50L14 54L8 64M32 56L20 64L16 72M72 50L86 54L92 64M68 56L80 64L84 72', 3),
    stroke('M32 40L20 26M68 40L80 26', 3),
    claw(16, 18, 1), claw(84, 18, -1),
    ellipse(50, 48, 30, 19),
    stroke('M42 32L40 22M58 32L60 22', 2.5),
    circle(40, 19, 5, { f: 'paper' }), circle(60, 19, 5, { f: 'paper' }),
    dot(40, 19, 2.4), dot(60, 19, 2.4),
    mark('M43 52Q50 57 57 52', 2),
  ], ['krebs', 'krabbe', 'crab', 'strand', 'meer']),
  animal('jellyfish', 'Qualle', 'Jellyfish', 70, 92, PINK, [
    stroke('M16 46Q10 56 16 66T16 86M28 48Q22 60 28 70T28 90M42 48Q48 60 42 70T42 90M54 46Q60 56 54 66T54 86', 2),
    path('M4 44C4 20 18 4 35 4C52 4 66 20 66 44C61 49 56 44 50 48C45 44 40 49 35 46C30 49 25 44 20 48C14 44 9 49 4 44Z'),
    mark('M15 30Q16 19 25 13', 2),
  ], ['qualle', 'jellyfish', 'meer', 'nesseln', 'sea']),
  animal('starfish', 'Seestern', 'Starfish', 80, 80, '#ff8a70', [
    path(roundStar(5, 40, 43, 40, 17)),
    ...starPoints(5, 40, 43, 23, 0).filter((_, i) => i % 2 === 0).map(([x, y]) => circle(x, y, 2.8, { f: 'paper', s: 'none' })),
    circle(40, 43, 3.6, { f: 'paper', s: 'none' }),
  ], ['seestern', 'starfish', 'strand', 'meer', 'stern']),
  animal('seahorse', 'Seepferdchen', 'Seahorse', 64, 100, GOLD, [
    path('M21 40L9 44L11 54L21 56Z'),
    path(limb([[27, 74], [18, 90], [38, 102], [40, 88]], 10, 4)),
    path('M22 10C30 2 44 4 46 14L58 16Q61 19 58 22L44 22C44 28 40 34 36 38C46 44 50 56 46 66C42 74 34 78 30 82L22 76C26 70 30 66 30 60C24 58 18 50 18 42C18 34 24 30 24 24C20 22 18 16 22 10Z'),
    path('M25 8L27 0L34 6Z'),
    mark('M38 46H44M40 54H46M38 62H43', 1.5),
    dot(36, 13, 2.4),
  ], ['seepferdchen', 'seahorse', 'meer', 'aquarium']),
  animal('penguin', 'Pinguin', 'Penguin', 64, 90, DARK, [
    ellipse(22, 86, 9, 4), ellipse(42, 86, 9, 4),
    path('M10 40C2 50 2 62 6 68L14 54Z'),
    path('M54 40C62 50 62 62 58 68L50 54Z'),
    path('M32 4C48 4 56 18 56 34V66C56 80 46 86 32 86C18 86 8 80 8 66V34C8 18 16 4 32 4Z'),
    path('M32 25C34 17 46 16 46 28C46 32 48 40 48 50V66C48 76 42 80 32 80C22 80 16 76 16 66V50C16 40 18 32 18 28C18 16 30 17 32 25Z', { f: 'paper' }),
    dot(25, 30, 2.6), dot(39, 30, 2.6),
    path('M27 36H37L32 43Z'),
  ], ['pinguin', 'penguin', 'antarktis', 'eis', 'vogel', 'kalt']),

  // Zoo
  animal('lion', 'Löwe', 'Lion', 110, 84, GOLD, [
    path(limb([[20, 42], [10, 48], [8, 58], [8, 66]], 4, 3)),
    ellipse(8, 70, 4, 6, { f: 'line' }),
    ...farLeg(36, 48, 10, 34), ...farLeg(80, 48, 10, 34), leg(24, 48, 10, 34), leg(68, 48, 10, 34),
    rect(18, 34, 72, 24, { rx: 12 }),
    path(scallop(82, 32, 23, 25, 12)),
    path(scallop(82, 32, 23, 25, 12), { f: 'soft', s: 'none' }),
    circle(80, 18, 4.5),
    ellipse(88, 34, 13, 14),
    ellipse(97, 41, 9, 7),
    dot(92, 29, 2.3),
    path('M100 35H106L103 39Z', { f: 'line' }),
    mark('M103 39V42M97 44Q103 46 106 43', 1.5),
  ], ['loewe', 'lion', 'zoo', 'afrika', 'koenig', 'mut']),
  animal('elephant', 'Elefant', 'Elephant', 110, 84, GREY, [
    ...farLeg(36, 48, 13, 34), ...farLeg(78, 48, 13, 34), leg(22, 48, 13, 34), leg(64, 48, 13, 34),
    stroke('M16 38C10 42 8 50 8 56', 2),
    path('M14 46C12 28 28 16 52 16C70 16 80 22 84 30L84 58H18C14 56 14 52 14 46Z'),
    path(limb([[96, 40], [106, 50], [106, 68], [100, 80]], 13, 7)),
    circle(86, 34, 17),
    path('M94 48C96 56 102 58 107 55C101 54 99 50 99 46Z', { f: 'paper' }),
    path('M70 22C62 24 60 40 64 52C70 56 80 52 82 44C84 34 80 22 70 22Z', { f: 'soft' }),
    dot(90, 30, 2.4),
  ], ['elefant', 'elephant', 'zoo', 'afrika', 'ruessel', 'gross']),
  animal('giraffe', 'Giraffe', 'Giraffe', 80, 110, GOLD, [
    ...farLeg(24, 70, 6, 38), ...farLeg(56, 70, 6, 38), leg(16, 70, 6, 38), leg(48, 70, 6, 38),
    stroke('M14 62L6 78', 2),
    ellipse(6, 81, 2.5, 4, { f: 'line' }),
    rect(12, 56, 50, 22, { rx: 11 }),
    path(limb([[52, 66], [56, 46], [60, 30], [63, 16]], 16, 10)),
    stroke('M60 9L59 2M66 8L67 1', 2.5),
    dot(59, 2, 2.2), dot(67, 1, 2.2),
    path('M57 14L48 11L55 18Z'),
    path('M54 18C54 10 60 6 66 8L78 14C80 18 78 22 74 22L62 24C56 24 54 22 54 18Z'),
    ellipse(24, 64, 5, 4, { f: 'soft', s: 'none' }), ellipse(38, 66, 6, 5, { f: 'soft', s: 'none' }),
    ellipse(28, 73, 4, 3, { f: 'soft', s: 'none' }), ellipse(50, 70, 4, 4, { f: 'soft', s: 'none' }),
    ellipse(56, 54, 3, 4, { f: 'soft', s: 'none' }), ellipse(60, 40, 3, 4, { f: 'soft', s: 'none' }),
    dot(67, 13, 2.2),
  ], ['giraffe', 'zoo', 'afrika', 'hals', 'gross']),
  animal('zebra', 'Zebra', 'Zebra', 100, 90, DARK, [
    rect(30, 48, 8, 40, { rx: 3.2, f: 'paper' }), rect(31, 48, 6, 39, { rx: 2.7, f: 'soft', s: 'none' }),
    rect(76, 48, 8, 40, { rx: 3.2, f: 'paper' }), rect(77, 48, 6, 39, { rx: 2.7, f: 'soft', s: 'none' }),
    rect(20, 48, 8, 40, { rx: 3.2, f: 'paper' }), rect(66, 48, 8, 40, { rx: 3.2, f: 'paper' }),
    stroke('M20 38C12 44 10 54 10 62', 2),
    ellipse(10, 66, 3.5, 6),
    rect(16, 32, 68, 26, { rx: 13, f: 'paper' }),
    path('M30 34C28 42 29 50 33 56H38C33 50 33 42 35 34Z', { s: 'none' }),
    path('M44 34C42 42 43 50 47 56H52C47 50 47 42 49 34Z', { s: 'none' }),
    path('M58 34C56 42 57 50 61 56H66C61 50 61 42 63 34Z', { s: 'none' }),
    path('M62 42L70 14C72 6 80 4 84 8L98 28C100 32 96 36 92 34L82 28L82 46Z', { f: 'paper' }),
    path('M70 22L80 26L78 30L68 27Z', { s: 'none' }),
    path('M67 32L80 36L80 40L66 37Z', { s: 'none' }),
    path('M90 24L98 28C100 32 96 36 92 34L87 31Z'),
    path('M70 14C64 20 60 32 60 42L66 40C66 30 70 22 76 12Z'),
    path('M76 9L79 1L83 8Z', { f: 'paper' }),
    dot(84, 17, 2.3),
  ], ['zebra', 'streifen', 'stripes', 'zoo', 'afrika']),
  animal('monkey', 'Affe', 'Monkey', 80, 90, TAN, [
    path(limb([[56, 80], [80, 86], [82, 58], [68, 56]], 7, 5)),
    path('M24 88C16 88 14 76 18 64C22 52 30 48 40 48C50 48 58 52 62 64C66 76 64 88 56 88Z'),
    ellipse(40, 72, 12, 13, { f: 'paper' }),
    circle(15, 30, 9), circle(65, 30, 9),
    circle(15, 30, 5, { f: 'paper' }), circle(65, 30, 5, { f: 'paper' }),
    circle(40, 28, 22),
    path('M40 22C44 14 58 14 58 26C58 30 56 34 54 36C56 44 48 50 40 50C32 50 24 44 26 36C24 34 22 30 22 26C22 14 36 14 40 22Z', { f: 'paper' }),
    dot(33, 27, 2.6), dot(47, 27, 2.6),
    dot(38, 37, 1.3), dot(42, 37, 1.3),
    stroke('M33 42Q40 47 47 42', 2),
    ellipse(28, 88, 8, 3.5), ellipse(52, 88, 8, 3.5),
  ], ['affe', 'monkey', 'zoo', 'dschungel', 'banane']),
  animal('crocodile', 'Krokodil', 'Crocodile', 120, 50, GREEN, [
    ...farLeg(36, 30, 10, 16), ...farLeg(80, 30, 10, 16), leg(26, 32, 10, 16), leg(70, 32, 10, 16),
    path('M28 24L34 15L40 22L46 14L52 21L58 14L64 21L70 14L76 21L80 24Z'),
    circle(88, 19, 5.5),
    path('M2 32C16 28 30 20 50 20H84C92 20 98 22 104 24L116 27Q119 31 115 33L104 36H86C70 40 40 40 22 36C14 34 8 34 2 32Z'),
    dot(89, 17, 2),
    mark('M90 31H112', 1.5),
    dot(112, 26.5, 1.5),
  ], ['krokodil', 'crocodile', 'alligator', 'zoo', 'reptil']),
  animal('snake', 'Schlange', 'Snake', 100, 70, '#2dd4bf', [
    path(limb([[72, 30], [66, 44], [58, 56], [46, 54], [34, 52], [34, 34], [22, 36], [12, 38], [8, 50], [2, 58]], 15, 3)),
    ellipse(80, 24, 13, 9),
    dot(84, 20, 2.3),
    stroke('M93 26H99M99 26L103 23M99 26L103 29', 1.5),
  ], ['schlange', 'snake', 'reptil', 'zoo', 'zischen']),
  animal('panda', 'Panda', 'Panda', 80, 90, DARK, [
    ellipse(22, 82, 12, 8), ellipse(58, 82, 12, 8),
    path('M20 84C12 80 12 64 18 56C24 48 32 46 40 46C48 46 56 48 62 56C68 64 68 80 60 84Z', { f: 'paper' }),
    path('M18 56C24 50 32 50 40 52C48 50 56 50 62 56C64 62 60 66 56 64C50 60 44 60 40 62C36 60 30 60 24 64C20 66 16 62 18 56Z'),
    circle(18, 14, 9), circle(62, 14, 9),
    ellipse(40, 30, 24, 21, { f: 'paper' }),
    path('M26 26C30 22 36 26 34 32C32 38 24 38 24 32C24 30 24 28 26 26Z', { s: 'none' }),
    path('M54 26C50 22 44 26 46 32C48 38 56 38 56 32C56 30 56 28 54 26Z', { s: 'none' }),
    circle(30, 30, 2.2, { f: 'paper', s: 'none' }), circle(50, 30, 2.2, { f: 'paper', s: 'none' }),
    path('M37 38H43L40 41Z', { s: 'none' }),
    stroke('M40 41V43M36 44Q40 46 44 44', 1.5),
  ], ['panda', 'baer', 'bear', 'zoo', 'china', 'bambus']),
  animal('camel', 'Kamel', 'Camel', 110, 90, '#fde68a', [
    ...farLeg(36, 54, 7, 34), ...farLeg(78, 54, 7, 34), leg(26, 54, 7, 34), leg(68, 54, 7, 34),
    stroke('M18 46C12 50 10 58 10 64', 2),
    path('M16 52C14 42 20 38 26 36C28 20 42 18 46 32C50 18 64 18 66 36C72 38 78 42 80 52L78 62H22C18 60 16 56 16 52Z'),
    path('M70 50C80 46 82 38 84 28C85 20 92 16 98 17L106 22C108 26 106 30 102 30L97 30C96 44 92 56 80 62Z'),
    path('M91 19L89 12L96 17Z'),
    dot(97, 24, 2.2),
  ], ['kamel', 'camel', 'wueste', 'hoecker', 'zoo']),
  animal('flamingo', 'Flamingo', 'Flamingo', 64, 110, PINK, [
    stroke('M30 62V108M33 62L42 76L32 82', 2.5),
    path(limb([[44, 44], [62, 30], [26, 32], [40, 12]], 8, 7)),
    path('M8 46C10 36 24 32 38 36C48 38 54 46 50 54C46 62 36 66 26 64C16 62 10 56 8 46Z'),
    path('M20 46C28 42 40 44 44 52C36 58 26 56 20 46Z', { f: 'soft' }),
    circle(42, 12, 7.5),
    path('M48 9C56 9 59 15 56 22L52 18L47 16Z', { f: 'line' }),
    dot(42, 11, 1.9),
  ], ['flamingo', 'vogel', 'bird', 'rosa', 'pink', 'zoo']),

  // Insects and small creatures
  animal('bee', 'Biene', 'Bee', 90, 70, YELLOW, [
    ellipse(34, 16, 12, 14, { f: 'paper' }),
    ellipse(52, 14, 10, 12, { f: 'paper' }),
    path('M9 41L0 44L9 47Z', { f: 'line' }),
    ellipse(40, 44, 32, 22),
    path('M26 24.2A32 22 0 0 1 34 22.4V65.6A32 22 0 0 1 26 63.8Z', { f: 'line', s: 'none' }),
    path('M42 22A32 22 0 0 1 50 23.1V64.9A32 22 0 0 1 42 66Z', { f: 'line', s: 'none' }),
    ellipse(40, 44, 32, 22, { f: 'none' }),
    stroke('M78 30L82 17M71 31L68 18', 2),
    circle(75, 42, 13),
    dot(79, 39, 2.4),
    mark('M75 47Q79 50 83 46', 1.5),
  ], ['biene', 'bee', 'honig', 'insekt', 'fleissig', 'sommer']),
  animal('butterfly', 'Schmetterling', 'Butterfly', 90, 76, '#a78bfa', [
    stroke('M43 20Q40 8 34 5M47 20Q50 8 56 5', 2),
    path('M42 34C30 10 12 2 6 10C0 20 10 34 42 38Z'),
    path('M48 34C60 10 78 2 84 10C90 20 80 34 48 38Z'),
    path('M42 40C26 42 12 52 16 64C20 74 36 68 42 46Z'),
    path('M48 40C64 42 78 52 74 64C70 74 54 68 48 46Z'),
    circle(20, 18, 5, { f: 'paper' }), circle(70, 18, 5, { f: 'paper' }),
    circle(27, 58, 4, { f: 'paper' }), circle(63, 58, 4, { f: 'paper' }),
    ellipse(45, 42, 4.5, 22, { f: 'line' }),
  ], ['schmetterling', 'butterfly', 'falter', 'insekt', 'fruehling']),
  animal('ladybug', 'Marienkäfer', 'Ladybug', 72, 76, RED, [
    stroke('M14 36L4 31M12 50L2 51M16 62L8 70M58 36L68 31M60 50L70 51M56 62L64 70', 2.5),
    circle(36, 17, 12, { f: 'line' }),
    circle(36, 46, 28),
    stroke('M36 18V74', 2),
    dot(24, 36, 4.5), dot(48, 36, 4.5), dot(20, 54, 4), dot(52, 54, 4), dot(29, 66, 3.5), dot(43, 66, 3.5),
    circle(31, 12, 2.2, { f: 'paper', s: 'none' }), circle(41, 12, 2.2, { f: 'paper', s: 'none' }),
  ], ['marienkaefer', 'ladybug', 'kaefer', 'glueck', 'insekt']),
  animal('ant', 'Ameise', 'Ant', 100, 60, DARK, [
    stroke('M44 34L36 48L30 57M50 34L50 50L46 58M56 34L64 48L70 56', 2.5),
    ellipse(22, 34, 20, 14),
    ellipse(50, 32, 10, 7),
    stroke('M78 18L84 7L92 5M72 18L74 6', 2),
    circle(74, 28, 11),
    circle(78, 26, 2.4, { f: 'paper', s: 'none' }),
  ], ['ameise', 'ant', 'insekt', 'fleissig', 'klein']),
  animal('spider', 'Spinne', 'Spider', 90, 80, DARK, [
    stroke('M45 0V28', 1.5),
    stroke('M34 38L20 28L8 36M32 46L16 42L3 52M32 54L18 58L8 70M36 60L26 68L22 78M56 38L70 28L82 36M58 46L74 42L87 52M58 54L72 58L82 70M54 60L64 68L68 78', 2.5),
    circle(45, 46, 18),
    circle(39, 44, 5, { f: 'paper' }), circle(51, 44, 5, { f: 'paper' }),
    dot(39, 45, 2.3), dot(51, 45, 2.3),
  ], ['spinne', 'spider', 'netz', 'insekt', 'halloween']),
  animal('caterpillar', 'Raupe', 'Caterpillar', 100, 60, GREEN, [
    stroke('M14 50V57M30 45V57M46 50V57M62 45V57', 2.5),
    circle(14, 40, 11), circle(30, 35, 11), circle(46, 40, 11), circle(62, 35, 11),
    stroke('M76 17L72 5M86 17L90 5', 2),
    dot(72, 5, 2.4), dot(90, 5, 2.4),
    circle(80, 30, 14),
    dot(85, 26, 2.6),
    mark('M82 35Q87 38 91 33', 1.6),
  ], ['raupe', 'caterpillar', 'wurm', 'insekt', 'garten']),
  animal('bat', 'Fledermaus', 'Bat', 110, 60, '#a78bfa', [
    path('M46 22C34 16 18 14 4 20C10 26 12 34 10 40C16 36 22 38 24 44C28 38 34 38 38 44C40 36 42 30 46 28Z'),
    path('M64 22C76 16 92 14 106 20C100 26 98 34 100 40C94 36 88 38 86 44C82 38 76 38 72 44C70 36 68 30 64 28Z'),
    ellipse(55, 36, 11, 15),
    path('M45 22L44 4L53 14Z'), path('M65 22L66 4L57 14Z'),
    circle(55, 23, 11),
    circle(51, 22, 3.4, { f: 'paper' }), circle(59, 22, 3.4, { f: 'paper' }),
    dot(51, 22.5, 1.6), dot(59, 22.5, 1.6),
  ], ['fledermaus', 'bat', 'nacht', 'halloween', 'hoehle']),
]
