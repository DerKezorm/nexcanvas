/** Nature and weather: weather of every kind, seasons, trees, flowers and plants, mountains, water, moon, stars and planets. */
import { BELOW, circle, ellipse, line, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'nature', name: { de: 'Natur und Wetter', en: 'Nature and weather' } }

const YELLOW = '#fde047'
const PALE_YELLOW = '#fde68a'
const GOLD = '#fbbf24'
const SKY = '#bfdbfe'
const RAIN = '#93c5fd'
const BLUE = '#60a5fa'
const GREEN = '#4ade80'
const GREY = '#a1a1aa'
const ORANGE = '#fb923c'
const BROWN = '#fdba74'
const RED = '#f87171'
const PINK = '#f472b6'

/** A thing of fixed proportions, words below. */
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

/** Moves every point of a path made of M, L, C, Q and Z only. */
function moved(d: string, at: (x: number, y: number) => [number, number]): string {
  return d.replace(/([MLCQ])([^MLCQZ]*)/g, (_, cmd: string, args: string) => {
    const n = args.trim().split(/[\s,]+/).filter(Boolean).map(Number)
    const out: string[] = []
    for (let i = 0; i + 1 < n.length; i += 2) {
      const [x, y] = at(n[i], n[i + 1])
      out.push(`${r1(x)} ${r1(y)}`)
    }
    return cmd + out.join(' ')
  })
}
const placed = (d: string, x: number, y: number, s: number) => moved(d, (px, py) => [x + px * s, y + py * s])
const turned = (d: string, cx: number, cy: number, deg: number, s = 1) => {
  const a = (deg * Math.PI) / 180
  return moved(d, (px, py) => [cx + (px * Math.cos(a) - py * Math.sin(a)) * s, cy + (px * Math.sin(a) + py * Math.cos(a)) * s])
}

/** A weather cloud with a flat bottom in a 100 x 60 box (4..97, 3..58). */
const CLOUD = 'M24 58C12 58 4 50 4 40C4 30 12 23 22 23C24 11 35 3 48 3C60 3 69 10 72 20C74 19.5 76 19 78 19C89 19 97 28 97 38C97 49 89 58 78 58Z'
const cloud = (x: number, y: number, s: number, f: 'fill' | 'paper' | 'soft' = 'fill') => path(placed(CLOUD, x, y, s), { f })

/** Rays around cx, cy from r0 to r1, the first one at the top. */
function rays(cx: number, cy: number, r0: number, r1_: number, count = 8, w = 3, from = 0, to = 360): ShapeElement {
  let d = ''
  for (let i = 0; i < count; i++) {
    const deg = from + ((to - from) * i) / (to - from === 360 ? count : count - 1)
    const a = ((deg - 90) * Math.PI) / 180
    d += `M${r1(cx + Math.cos(a) * r0)} ${r1(cy + Math.sin(a) * r0)}L${r1(cx + Math.cos(a) * r1_)} ${r1(cy + Math.sin(a) * r1_)}`
  }
  return stroke(d, w)
}

/** A crescent: the disc at c1 with radius R, minus the disc at c2 with radius r. */
function crescent(c1x: number, c1y: number, R: number, c2x: number, c2y: number, r: number, look: { f?: 'fill' | 'paper' | 'soft' } = {}): ShapeElement {
  const dx = c2x - c1x
  const dy = c2y - c1y
  const d = Math.hypot(dx, dy)
  const tc = Math.atan2(dy, dx)
  const al = Math.acos((R * R + d * d - r * r) / (2 * R * d))
  const p1: [number, number] = [c1x + R * Math.cos(tc + al), c1y + R * Math.sin(tc + al)]
  const p2: [number, number] = [c1x + R * Math.cos(tc - al), c1y + R * Math.sin(tc - al)]
  return path(`M${r1(p1[0])} ${r1(p1[1])}A${R} ${R} 0 1 1 ${r1(p2[0])} ${r1(p2[1])}A${r} ${r} 0 0 0 ${r1(p1[0])} ${r1(p1[1])}Z`, look)
}

const star = (cx: number, cy: number, r: number, look: { f?: 'fill' | 'paper' | 'line'; s?: 'line' | 'none' } = {}) => path(through(starPoints(5, cx, cy, r, r * 0.45)), look)

/** A small snowflake of three crossing lines. */
const flake = (cx: number, cy: number, r: number, w = 2) => {
  let d = ''
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 2
    d += `M${r1(cx + Math.cos(a) * r)} ${r1(cy + Math.sin(a) * r)}L${r1(cx - Math.cos(a) * r)} ${r1(cy - Math.sin(a) * r)}`
  }
  return stroke(d, w)
}

/** A coloured tube: dark line, fill inside (a stroke of wind, a branch). */
const tube = (d: string, outer = 7, inner = 3.6): ShapeElement[] => [stroke(d, outer), path(d, { f: 'none', s: 'fill', w: inner })]

const BOLT = 'M24 0L44 0L34 16L46 16L18 46L26 24L14 24Z'

const weather: ShapeDef[] = [
  item('sun', 'Sonne', 'Sun', 80, 80, YELLOW, [rays(40, 40, 27, 38, 8, 3.5), circle(40, 40, 20)], ['sonne', 'sun', 'sommer', 'sonnig', 'wetter']),
  item('sun-cloud', 'Sonne und Wolke', 'Partly cloudy', 100, 80, YELLOW, [rays(38, 30, 23, 32, 8, 3.5), circle(38, 30, 17), cloud(14, 24, 0.86, 'paper')], ['heiter', 'wolkig', 'partly cloudy', 'wetter', 'sonne']),
  item('overcast', 'Bewölkt', 'Cloudy', 110, 76, GREY, [cloud(28, 0, 0.8), cloud(2, 22, 0.92, 'paper')], ['wolken', 'bewoelkt', 'cloudy', 'grau', 'wetter']),
  item('rain', 'Regen', 'Rain', 100, 88, RAIN, [cloud(0, 0, 1), stroke('M32 66L26 80M52 66L46 80M72 66L66 80', 3.5)], ['regen', 'rain', 'nass', 'schauer', 'wetter']),
  item('shower', 'Sonne und Regen', 'Sun and rain', 100, 88, YELLOW, [rays(66, 26, 22, 30, 8, 3.5), circle(66, 26, 16), cloud(0, 14, 0.86, 'paper'), stroke('M28 72L23 84M46 72L41 84M64 72L59 84', 3.5)], ['schauer', 'aprilwetter', 'shower', 'regen', 'sonne']),
  item('thunderstorm', 'Gewitter', 'Thunderstorm', 100, 96, YELLOW, [cloud(0, 0, 1, 'soft'), path(placed(BOLT, 30, 48, 1)), stroke('M22 66L18 76M78 66L74 76', 3.5)], ['gewitter', 'blitz', 'sturm', 'thunderstorm', 'unwetter']),
  item('snow', 'Schnee', 'Snow', 100, 90, SKY, [cloud(0, 0, 1), flake(28, 74, 7), flake(50, 80, 7), flake(72, 74, 7)], ['schnee', 'snow', 'winter', 'kalt', 'wetter']),
  item('snowflake', 'Schneeflocke', 'Snowflake', 80, 80, RAIN, (() => {
    let d = ''
    for (let i = 0; i < 6; i++) {
      const at = (x: number, y: number) => {
        const a = (i * Math.PI) / 3
        return `${r1(40 + x * Math.cos(a) - y * Math.sin(a))} ${r1(40 + x * Math.sin(a) + y * Math.cos(a))}`
      }
      d += `M${at(0, 0)}L${at(0, -34)}M${at(-9, -30)}L${at(0, -21)}L${at(9, -30)}`
    }
    return tube(d, 7.5, 3.8)
  })(), ['schneeflocke', 'snowflake', 'winter', 'frost', 'kalt']),
  item('fog', 'Nebel', 'Fog', 100, 84, GREY, [cloud(6, 0, 0.88), stroke('M8 62H74M24 72H92M14 82H62', 3.5)], ['nebel', 'fog', 'dunst', 'trueb', 'wetter']),
  item('wind', 'Wind', 'Wind', 100, 70, SKY, tube('M4 24H60C70 24 76 18 76 11C76 5 71 2 66 2C61 2 58 6 58 10M4 40H82C91 40 97 46 97 53C97 60 91 65 85 65C79 65 76 61 76 57M14 56H52', 8, 4), ['wind', 'sturm', 'brise', 'wehen', 'windig']),
  item('tornado', 'Wirbelsturm', 'Tornado', 80, 92, GREY, [
    path('M4 8C4 2 76 2 76 8C76 18 62 22 58 32C55 41 52 48 48 56C44 64 42 72 40 90C34 80 32 72 32 62C30 56 26 50 22 42C16 30 4 20 4 8Z'),
    mark('M8 14Q40 22 72 14M20 30Q40 36 60 28M26 44Q40 49 52 43M32 58Q40 62 47 57M36 72Q41 74 43 71', 2),
  ], ['tornado', 'wirbelsturm', 'sturm', 'hurrikan', 'unwetter']),
  item('rainbow', 'Regenbogen', 'Rainbow', 110, 66, PINK, [
    path('M3 56A52 52 0 0 1 107 56H95A40 40 0 0 0 15 56Z'),
    path('M15 56A40 40 0 0 1 95 56H83A28 28 0 0 0 27 56Z', { f: 'soft' }),
    path('M27 56A28 28 0 0 1 83 56H71A16 16 0 0 0 39 56Z', { f: 'paper' }),
    cloud(-4, 40, 0.38, 'paper'),
    cloud(76, 40, 0.38, 'paper'),
  ], ['regenbogen', 'rainbow', 'bunt', 'hoffnung', 'wetter']),
  item('umbrella', 'Regenschirm', 'Umbrella', 80, 90, RED, [
    stroke('M40 40V78Q40 86 32 86Q25 86 25 79', 3.5),
    path('M3 42C3 20 19 6 40 6C61 6 77 20 77 42C72 37 63 37 58 42C53 37 45 37 40 42C35 37 27 37 22 42C17 37 8 37 3 42Z'),
    mark('M40 6Q30 20 22 42M40 6Q50 20 58 42', 1.5),
    stroke('M40 6V1', 3),
  ], ['schirm', 'regenschirm', 'umbrella', 'regen', 'schutz']),
  item('windsock', 'Windsack', 'Windsock', 100, 90, ORANGE, [
    line(10, 4, 10, 88, 3.5),
    path('M12 10L32 13V39L12 42Z'),
    path('M32 13L52 16V36L32 39Z', { f: 'paper' }),
    path('M52 16L72 19V33L52 36Z'),
    path('M72 19L92 22V30L72 33Z', { f: 'paper' }),
  ], ['windsack', 'windsock', 'wind', 'flugplatz', 'windrichtung']),
  item('sunrise', 'Sonnenaufgang', 'Sunrise', 100, 66, GOLD, [
    rays(50, 46, 28, 38, 5, 3.5, -72, 72),
    path('M24 46A26 26 0 0 1 76 46Z'),
    line(2, 47, 98, 47, 3.5),
    stroke('M20 56H50M60 56H80M34 64H66', 2.5),
  ], ['sonnenaufgang', 'sonnenuntergang', 'sunrise', 'sunset', 'morgen', 'abend']),
  item('moon-stars', 'Mond und Sterne', 'Moon and stars', 90, 90, PALE_YELLOW, [crescent(40, 50, 36, 56, 36, 30), star(64, 31, 10), star(82, 64, 6), star(83, 12, 6)], ['mond', 'nacht', 'sterne', 'schlafen', 'moon', 'night']),
  item('night-cloud', 'Nacht mit Wolke', 'Cloudy night', 100, 84, PALE_YELLOW, [crescent(36, 30, 27, 52, 20, 23), star(76, 12, 7), cloud(8, 30, 0.9, 'paper')], ['nacht', 'wolkig', 'mond', 'night', 'cloudy']),
]

const mirrored = (half: [number, number][], axis: number): [number, number][] => [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [2 * axis - x, y] as [number, number])]

const MAPLE = mirrored([[40, 2], [47, 16], [54, 12], [52, 31], [65, 24], [69, 17], [71, 27], [79, 32], [68, 42], [73, 50], [56, 52], [61, 64], [47, 59], [40, 66]], 40)

/** A heart-shaped clover leaf, its tip at 0, 0, pointing up. */
const HEART = 'M0 0C-4 -6 -18 -12 -18 -22C-18 -30 -10 -34 -4 -30C-2 -29 -1 -27 0 -25C1 -27 2 -29 4 -30C10 -34 18 -30 18 -22C18 -12 4 -6 0 0Z'

/** A fir 96 high around x 0: trunk and three tiers. */
const FIR_TRUNK = 'M-6 68L6 68L6 94L-6 94Z'
const FIR = through([[0, 0], [15, 22], [9, 22], [23, 44], [15, 44], [31, 70], [-31, 70], [-15, 44], [-23, 44], [-9, 22], [-15, 22]])
const fir = (x: number, y: number, s: number): ShapeElement[] => [path(placed(FIR_TRUNK, x, y, s), { f: 'soft' }), path(placed(FIR, x, y, s))]

/** A leafy tree in an 84 x 100 box. */
const CROWN = 'M22 66C10 66 2 58 4 46C0 36 6 22 18 22C20 8 32 2 42 4C54 0 68 8 68 20C80 24 84 38 78 48C82 58 74 68 62 66C56 72 46 72 42 68C36 72 28 72 22 66Z'
const TRUNK = 'M35 98L38 62L42 62L46 62L49 98Z'
const leafy = (x: number, y: number, s: number): ShapeElement[] => [path(placed(TRUNK, x, y, s), { f: 'soft' }), path(placed(CROWN, x, y, s))]

const grass = (() => {
  const blades: [number, number, number, number][] = [[2, 14, 3, 14], [14, 26, 22, 4], [26, 38, 38, 18], [38, 50, 46, 2], [50, 62, 60, 12], [62, 74, 70, 3], [74, 86, 86, 16], [86, 98, 97, 6]]
  let d = 'M2 48'
  for (const [x0, x1, tx, ty] of blades) d += `Q${x0 + 1} ${(48 + ty) / 2} ${tx} ${ty}Q${x1 - 1} ${(48 + ty) / 2} ${x1} 48`
  return d + 'Z'
})()

const plants: ShapeDef[] = [
  item('snowman', 'Schneemann', 'Snowman', 70, 100, ORANGE, [
    stroke('M22 48L5 36M10 39L4 30M48 48L65 36M60 39L66 30', 2.5),
    circle(35, 80, 19, { f: 'paper' }),
    circle(35, 50, 16, { f: 'paper' }),
    circle(35, 24, 12, { f: 'paper' }),
    path('M22 34Q35 40 48 34L49 39Q35 45 21 39Z'),
    path('M40 40L47 39L50 55L43 56Z'),
    rect(25, 1, 20, 12, { rx: 1, f: 'line' }),
    rect(20, 11, 30, 4, { rx: 2, f: 'line' }),
    circle(31, 21, 1.8, { f: 'line', s: 'none' }),
    circle(39, 21, 1.8, { f: 'line', s: 'none' }),
    path('M35 24L46 27L35 29Z', { w: 1.2 }),
    circle(35, 50, 2, { f: 'line', s: 'none' }),
    circle(35, 58, 2, { f: 'line', s: 'none' }),
    circle(35, 74, 2, { f: 'line', s: 'none' }),
  ], ['schneemann', 'snowman', 'winter', 'schnee', 'kinder']),
  item('leaf', 'Blatt', 'Leaf', 72, 80, GREEN, [stroke('M10 70L2 78', 3), path('M8 72C6 36 28 8 68 6C70 46 46 70 8 72Z'), mark('M8 72L56 20M26 52L24 34M36 41L36 24M26 52L42 51M36 41L52 40', 1.5)], ['blatt', 'leaf', 'pflanze', 'natur', 'gruen']),
  item('maple-leaf', 'Ahornblatt', 'Maple leaf', 80, 90, ORANGE, [stroke('M40 62V88', 3.5), path(through(MAPLE)), mark('M40 62V12M40 62L72 32M40 62L8 32M40 62L58 56M40 62L22 56', 1.5)], ['ahorn', 'herbst', 'autumn', 'blatt', 'laub']),
  item('acorn', 'Eichel', 'Acorn', 60, 84, BROWN, [
    stroke('M30 20V8Q30 3 35 1', 3.5),
    path('M10 38H50V50C50 66 40 78 30 83C20 78 10 66 10 50Z'),
    mark('M18 50Q18 62 25 71', 2),
    path('M5 41C3 27 15 18 30 18C45 18 57 27 55 41Z', { f: 'soft' }),
    stroke('M14 25L22 40M25 20L34 40M37 20L45 37M46 26L38 40M34 19L24 40M22 22L13 38', 1.2),
  ], ['eichel', 'acorn', 'herbst', 'wald', 'eiche']),
  item('toadstool', 'Fliegenpilz', 'Toadstool', 80, 86, RED, [
    path('M29 44C29 60 25 72 22 82H58C55 72 51 60 51 44Z', { f: 'paper' }),
    path('M4 46C4 22 20 6 40 6C60 6 76 22 76 46C76 50 72 52 66 50C50 46 30 46 14 50C8 52 4 50 4 46Z'),
    circle(22, 30, 5, { f: 'paper' }),
    circle(41, 17, 4.5, { f: 'paper' }),
    circle(58, 30, 5.5, { f: 'paper' }),
    circle(40, 37, 3.5, { f: 'paper' }),
    stroke('M8 84H72', 2.5),
  ], ['pilz', 'fliegenpilz', 'toadstool', 'wald', 'herbst', 'giftig']),
  item('sprout', 'Keimling', 'Sprout', 70, 80, GREEN, [
    stroke('M35 62V34', 3.5),
    path('M35 40C30 26 18 20 6 22C8 36 20 44 35 40Z'),
    path('M35 32C38 18 50 10 64 12C62 26 50 34 35 32Z'),
    mark('M33 39Q22 32 11 25M37 31Q48 22 59 15', 1.5),
    path('M4 78C8 66 20 60 35 60C50 60 62 66 66 78Z', { f: 'soft' }),
  ], ['keimling', 'spross', 'sprout', 'wachsen', 'fruehling', 'growth']),
  item('clover', 'Kleeblatt', 'Clover', 76, 86, GREEN, [
    stroke('M38 38Q42 62 56 84', 3.5),
    ...[45, 135, 225, 315].map((deg) => path(turned(HEART, 38, 38, deg, 0.98))),
    mark(['M38 38L50 26', 'M38 38L50 50', 'M38 38L26 50', 'M38 38L26 26'].join(''), 1.5),
  ], ['klee', 'kleeblatt', 'glueck', 'clover', 'luck']),
  { id: 'grass', name: { de: 'Gras', en: 'Grass' }, words: ['gras', 'wiese', 'rasen', 'grass', 'meadow'], vw: 100, vh: 50, quiet: true, elements: [path(grass)], fill: GREEN },
  item('flower', 'Blume', 'Flower', 70, 92, PINK, [
    stroke('M35 42V90', 3),
    path('M35 76C42 64 54 62 62 64C58 76 46 80 35 76Z', { f: 'paper' }),
    path('M35 70C28 58 16 56 8 58C12 70 24 74 35 70Z', { f: 'paper' }),
    ...[0, 72, 144, 216, 288].map((deg) => circle(r1(35 + Math.sin((deg * Math.PI) / 180) * 13), r1(29 - Math.cos((deg * Math.PI) / 180) * 13), 11)),
    circle(35, 29, 8, { f: 'paper' }),
  ], ['blume', 'bluete', 'flower', 'fruehling', 'garten']),
  item('tulip', 'Tulpe', 'Tulip', 64, 96, RED, [
    stroke('M32 48V94', 3.5),
    path('M32 92C22 86 12 72 12 58C22 62 30 74 32 92Z', { f: 'paper' }),
    path('M32 86C40 80 50 70 52 60C42 62 34 72 32 86Z', { f: 'paper' }),
    path('M14 12L23 22L32 6L41 22L50 12V32C50 44 42 50 32 50C22 50 14 44 14 32Z'),
    mark('M23 22Q25 40 32 50M41 22Q39 40 32 50', 1.5),
  ], ['tulpe', 'tulip', 'blume', 'fruehling', 'ostern']),
  item('sunflower', 'Sonnenblume', 'Sunflower', 80, 104, GOLD, [
    stroke('M40 60V102', 4),
    path('M40 86C30 74 16 74 8 78C16 90 30 92 40 86Z', { f: 'paper' }),
    path('M40 78C50 66 64 66 72 70C64 82 50 84 40 78Z', { f: 'paper' }),
    path(through(starPoints(16, 40, 34, 32, 21))),
    circle(40, 34, 15, { f: 'line' }),
    circle(40, 34, 8, { f: 'none', s: 'paper', w: 1.5 }),
  ], ['sonnenblume', 'sunflower', 'sommer', 'blume', 'garten']),
  item('cactus', 'Kaktus', 'Cactus', 70, 92, GREEN, [
    path('M28 48H17C12 48 9 45 9 40V27C9 23.7 11.7 21 15 21C18.3 21 21 23.7 21 27V38H28Z'),
    path('M42 40H49V20C49 16.7 51.7 14 55 14C58.3 14 61 16.7 61 20V36C61 41 58 44 53 44H42Z'),
    rect(25, 6, 20, 62, { rx: 10 }),
    mark('M31 14V62M39 14V62', 1.2),
    path('M16 68H54L50 90H20Z', { f: 'soft' }),
    rect(12, 64, 46, 8, { rx: 2, f: 'paper' }),
  ], ['kaktus', 'cactus', 'wueste', 'pflanze', 'topf']),
  item('tree', 'Laubbaum', 'Tree', 84, 100, GREEN, [...leafy(0, 0, 1), mark('M22 46Q30 52 38 49M48 28Q55 34 62 31M54 54Q60 58 66 55', 1.5)], ['baum', 'laubbaum', 'tree', 'wald', 'natur']),
  item('fir', 'Tanne', 'Fir tree', 70, 98, GREEN, fir(35, 2, 1), ['tanne', 'nadelbaum', 'fir', 'wald', 'winter']),
  item('palm', 'Palme', 'Palm tree', 96, 100, GREEN, [
    path('M46 24C42 46 38 72 34 98H48C50 72 52 46 54 24Z', { f: 'soft' }),
    mark('M43 40H52M41 56H50M39 72H49M37 88H48', 1.5),
    path('M50 22C40 8 20 10 10 24C22 18 36 18 50 22Z'),
    path('M50 22C34 22 20 32 18 48C26 36 38 28 50 22Z'),
    path('M50 22C62 8 82 10 90 26C80 20 66 20 50 22Z'),
    path('M50 22C66 22 78 32 80 48C72 36 62 28 50 22Z'),
    path('M50 22C48 10 54 2 66 2C60 8 56 14 50 22Z'),
    circle(46, 27, 4, { f: 'line' }),
    circle(54, 27, 4, { f: 'line' }),
  ], ['palme', 'palm', 'strand', 'urlaub', 'tropen']),
  item('bare-tree', 'Kahler Baum', 'Bare tree', 84, 100, BROWN, [
    ...(() => {
      const d = 'M42 72L24 50L12 40M24 50L22 30M42 62L62 38L74 28M62 38L60 18M42 56V30L34 12M42 30L52 10'
      return [stroke(d, 7.5), path(d, { f: 'none', s: 'fill', w: 3.8 })]
    })(),
    path('M34 98C38 86 38 70 39 52H45C46 70 46 86 50 98Z'),
    stroke('M20 98H64', 2.5),
  ], ['baum', 'kahl', 'winter', 'herbst', 'bare tree', 'aeste']),
  item('stump', 'Baumstumpf', 'Tree stump', 96, 70, BROWN, [
    path('M14 22V52C14 56 10 60 4 64H26L32 58L40 64H58L64 58L70 64H92C86 60 82 56 82 52V22Z'),
    mark('M24 34V50M44 38V58M66 34V52', 1.5),
    ellipse(48, 22, 34, 12, { f: 'paper' }),
    ellipse(48, 22, 22, 7.5, { f: 'none', w: 1.2 }),
    ellipse(48, 22, 10, 3.5, { f: 'none', w: 1.2 }),
  ], ['baumstumpf', 'stumpf', 'jahresringe', 'holz', 'wald']),
  item('forest', 'Wald', 'Forest', 120, 86, GREEN, [...fir(24, 24, 0.64), ...fir(94, 4, 0.86), ...leafy(30, 22, 0.66)], ['wald', 'forest', 'baeume', 'natur', 'trees']),
]

/** One half of a tilted ring around cx, cy: the front (lower) half or the back (upper) one. */
function ringHalf(cx: number, cy: number, outer: [number, number], inner: [number, number], deg: number, front: boolean): ShapeElement {
  const phi = (deg * Math.PI) / 180
  const at = ([rx, ry]: [number, number], t: number) => `${r1(cx + rx * Math.cos(t) * Math.cos(phi) - ry * Math.sin(t) * Math.sin(phi))} ${r1(cy + rx * Math.cos(t) * Math.sin(phi) + ry * Math.sin(t) * Math.cos(phi))}`
  const [a, b] = front ? [0, Math.PI] : [Math.PI, 0]
  return path(`M${at(outer, a)}A${outer[0]} ${outer[1]} ${deg} 0 1 ${at(outer, b)}L${at(inner, b)}A${inner[0]} ${inner[1]} ${deg} 0 0 ${at(inner, a)}Z`, { f: 'paper' })
}

/** The lit part of a moon disc: 0 new, 1 crescent, 2 half, 3 gibbous, 4 full. */
function phase(cx: number, cy: number, r: number, step: number): ShapeElement[] {
  const top = `${cx} ${cy - r}`
  const bottom = `${cx} ${cy + r}`
  const lit = [
    null,
    `M${top}A${r} ${r} 0 0 1 ${bottom}A${r * 0.5} ${r} 0 0 0 ${top}Z`,
    `M${top}A${r} ${r} 0 0 1 ${bottom}Z`,
    `M${top}A${r} ${r} 0 0 1 ${bottom}A${r * 0.5} ${r} 0 0 1 ${top}Z`,
  ][step]
  if (step === 4) return [circle(cx, cy, r)]
  if (step === 0) return [circle(cx, cy, r, { f: 'soft' })]
  return [circle(cx, cy, r, { f: 'paper' }), path(lit as string, { s: 'none' }), circle(cx, cy, r, { f: 'none' })]
}

const DIPPER: [number, number][] = [[8, 30], [26, 22], [42, 30], [56, 42], [60, 64], [88, 68], [92, 42]]

const land: ShapeDef[] = [
  item('mountain', 'Berg', 'Mountain', 100, 84, GREY, [
    line(50, 2, 50, 18, 2.5),
    path('M50 3L64 7.5L50 12Z', { f: 'paper', w: 1.5 }),
    path('M2 82L50 18L98 82Z'),
    path('M50 18L62 34L56 32L50 38L44 32L38 34Z', { f: 'paper' }),
  ], ['berg', 'gipfel', 'mountain', 'ziel', 'alpen', 'wandern']),
  item('mountains', 'Gebirge', 'Mountains', 120, 72, GREY, [
    path('M30 70L74 8L118 70Z', { f: 'soft' }),
    path('M74 8L84 22L79 20L74 25L69 20L64 22Z', { f: 'paper' }),
    path('M2 70L38 22L74 70Z'),
    path('M38 22L47 34L43 32L38 36L33 32L29 34Z', { f: 'paper' }),
    path('M58 70L88 36L118 70Z'),
  ], ['gebirge', 'berge', 'mountains', 'alpen', 'landschaft']),
  item('volcano', 'Vulkan', 'Volcano', 100, 88, RED, [
    cloud(19, 0, 0.62, 'soft'),
    path('M2 86L32 34H68L98 86Z', { f: 'soft' }),
    path('M32 34H68L71 44Q67 50 63 46L61 58Q57 63 54 57L50 46L46 62Q42 67 39 61L38 46Q34 50 29 44Z'),
    circle(14, 22, 4),
    circle(86, 16, 3.5),
    circle(82, 36, 3),
  ], ['vulkan', 'volcano', 'ausbruch', 'lava', 'erdkunde']),
  item('island', 'Insel', 'Island', 110, 80, GREEN, [
    path('M2 68Q15.5 62 29 68T56 68T83 68T110 68V78H2Z', { f: 'soft', s: 'none' }),
    stroke('M2 68Q15.5 62 29 68T56 68T83 68T110 68', 2.5),
    path('M16 68C24 50 84 50 94 68Z'),
    path('M54 56C52 44 54 34 60 26L64 28C58 36 57 46 59 56Z', { f: 'soft' }),
    path('M62 26C54 16 40 16 32 26C42 22 52 22 62 26Z'),
    path('M62 26C52 28 44 36 42 46C50 38 56 32 62 26Z'),
    path('M62 26C68 14 82 14 88 24C80 22 70 22 62 26Z'),
    path('M62 26C72 26 80 32 82 42C76 36 70 30 62 26Z'),
  ], ['insel', 'island', 'urlaub', 'meer', 'einsam']),
  item('iceberg', 'Eisberg', 'Iceberg', 100, 92, SKY, [
    rect(0, 34, 100, 56, { f: 'soft', s: 'none' }),
    path('M22 35L10 58L24 84L56 90L84 70L88 46L74 35Z', { w: 1.5, dash: true }),
    path('M28 36L42 12L50 18L60 4L74 36Z'),
    stroke('M0 35Q12.5 31 25 35T50 35T75 35T100 35', 2.5),
  ], ['eisberg', 'iceberg', 'eis', 'verborgen', 'modell', 'polar']),
  item('sea-wave', 'Meereswelle', 'Sea wave', 100, 72, BLUE, [
    path('M2 70V46C2 22 22 6 46 6C64 6 76 18 76 32C76 42 68 48 60 46C53 44 51 37 55 32C46 30 40 40 42 50C44 60 56 66 70 64C82 62 92 56 98 48V70Z'),
    mark('M14 44C16 30 26 20 38 17', 2),
  ], ['welle', 'meer', 'wave', 'surfen', 'ozean', 'wasser']),
  item('river', 'Fluss', 'River', 90, 92, BLUE, [
    rect(0, 2, 90, 88, { rx: 8, f: 'soft', s: 'none' }),
    path('M40 2C30 16 58 26 50 44C42 62 10 70 8 90H56C58 74 80 62 72 44C64 26 46 16 48 2Z'),
    mark('M47 12Q50 14 52 12M54 34Q58 37 62 34M44 56Q49 59 54 56M28 76Q34 80 40 76', 2),
  ], ['fluss', 'bach', 'river', 'wasser', 'strom']),
  item('waterfall', 'Wasserfall', 'Waterfall', 96, 90, BLUE, [
    path('M2 88V24Q2 16 10 16H30L28 88Z', { f: 'soft' }),
    path('M94 88V30Q94 22 86 22H64L66 88Z', { f: 'soft' }),
    path('M26 14Q47 6 68 14V76H26Z'),
    mark('M36 20V66M47 16V68M58 20V66', 1.5),
    ellipse(48, 79, 44, 9),
    circle(30, 74, 6, { f: 'paper' }),
    circle(41, 71, 7, { f: 'paper' }),
    circle(54, 71, 7, { f: 'paper' }),
    circle(65, 74, 6, { f: 'paper' }),
  ], ['wasserfall', 'waterfall', 'wasser', 'fels', 'natur']),
]

const sky: ShapeDef[] = [
  item('full-moon', 'Vollmond', 'Full moon', 80, 80, PALE_YELLOW, [
    circle(40, 40, 38),
    circle(27, 28, 8, { f: 'soft', w: 1.2 }),
    circle(53, 50, 10, { f: 'soft', w: 1.2 }),
    circle(28, 56, 5, { f: 'soft', w: 1.2 }),
    circle(55, 22, 4.5, { f: 'soft', w: 1.2 }),
  ], ['vollmond', 'mond', 'full moon', 'nacht', 'krater']),
  item('moon-phases', 'Mondphasen', 'Moon phases', 140, 32, PALE_YELLOW, [0, 1, 2, 3, 4].flatMap((i) => phase(r1(14 + i * 28), 16, 13, i)), ['mondphasen', 'mond', 'phasen', 'zyklus', 'moon phases']),
  item('shooting-star', 'Sternschnuppe', 'Shooting star', 100, 72, YELLOW, [
    path('M64 16L4 68L82 38Z'),
    stroke('M34 20L16 32M52 60L36 70', 2.5),
    path(through(starPoints(5, 76, 26, 24, 11))),
  ], ['sternschnuppe', 'wunsch', 'shooting star', 'stern', 'nacht']),
  item('constellation', 'Sternbild', 'Constellation', 100, 76, YELLOW, [
    stroke(DIPPER.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('') + `L${DIPPER[3][0]} ${DIPPER[3][1]}`, 1.5),
    ...DIPPER.map(([x, y]) => star(x, y, 7)),
  ], ['sternbild', 'sterne', 'constellation', 'himmel', 'astronomie']),
  item('earth', 'Erde', 'Earth', 80, 80, BLUE, [
    circle(40, 40, 38),
    path('M16 22C24 12 38 12 40 20C42 28 32 30 34 38C36 46 26 52 22 44C18 36 8 32 16 22Z', { f: 'paper', w: 1.5 }),
    path('M48 40C56 36 66 40 68 50C70 60 60 70 52 66C46 62 50 56 46 50C44 46 44 42 48 40Z', { f: 'paper', w: 1.5 }),
    path('M54 13C60 11 68 15 66 21C62 23 55 20 54 13Z', { f: 'paper', w: 1.5 }),
  ], ['erde', 'earth', 'planet', 'welt', 'umwelt', 'global']),
  item('ringed-planet', 'Ringplanet', 'Ringed planet', 100, 70, BROWN, [
    ringHalf(50, 35, [47, 12], [33, 6], -16, false),
    circle(50, 35, 22),
    mark('M30 28Q50 33 70 26M29 40Q50 46 71 38', 1.5),
    ringHalf(50, 35, [47, 12], [33, 6], -16, true),
  ], ['planet', 'saturn', 'ring', 'weltall', 'space']),
  item('solar-system', 'Sonnensystem', 'Solar system', 100, 100, YELLOW, [
    circle(50, 50, 22, { f: 'none', s: 'soft', w: 1.5 }),
    circle(50, 50, 34, { f: 'none', s: 'soft', w: 1.5 }),
    circle(50, 50, 46, { f: 'none', s: 'soft', w: 1.5 }),
    circle(50, 50, 13),
    circle(69, 39, 4.5, { f: 'line' }),
    circle(20.6, 67, 6.5, { f: 'paper' }),
    circle(73, 89.8, 6, { f: 'soft' }),
  ], ['sonnensystem', 'planeten', 'solar system', 'weltall', 'umlaufbahn']),
]

export const SHAPES: ShapeDef[] = [...weather, ...plants, ...land, ...sky]

