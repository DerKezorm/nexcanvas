/**
 * Buildings and places, all from the front: kinds of houses, schools, houses of worship, public services, shops and
 * places to eat, culture and sport, old buildings (castle, lighthouse, windmill, bridge) and places outdoors.
 * Walls in the fill, roofs a shade darker, windows and doors in paper.
 */
import { BELOW, circle, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'places', name: { de: 'Gebäude und Orte', en: 'Buildings and places' } }

const RED = '#f87171'
const CORAL = '#ff8a70'
const ORANGE = '#fb923c'
const PEACH = '#fdba74'
const YELLOW = '#fbbf24'
const SAND = '#fde68a'
const GREEN = '#4ade80'
const TEAL = '#2dd4bf'
const BLUE = '#60a5fa'
const SKY = '#93c5fd'
const VIOLET = '#a78bfa'
const PINK = '#f472b6'
const POST = '#fde047'
const GREY = '#a1a1aa'

/** A building of fixed proportions, its name below. */
const place = (id: string, de: string, en: string, vw: number, vh: number, fill: string, words: string[], elements: ShapeElement[]): ShapeDef => ({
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

/** A roof: the fill with a faint shade over it, so it reads a little darker than the walls. */
const roof = (d: string): ShapeElement[] => [path(d), path(d, { f: 'soft', s: 'none' })]
/** A window. */
const win = (x: number, y: number, w = 12, h = 12) => rect(x, y, w, h, { f: 'paper', w: 1.5 })
/** A window or doorway with a round top. */
const arched = (x: number, y: number, w: number, h: number, f: 'paper' | 'soft' = 'paper') =>
  path(`M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z`, { f, w: 1.5 })
/** A door with its knob. */
const door = (x: number, y: number, w: number, h: number): ShapeElement[] => [rect(x, y, w, h, { f: 'paper', w: 1.5 }), circle(x + w - 3.5, y + h / 2 + 1, 1.3, { f: 'line', s: 'none' })]
/** A clock face showing three o'clock. */
const clock = (cx: number, cy: number, r: number): ShapeElement[] => [circle(cx, cy, r, { f: 'paper', w: 1.5 }), stroke(`M${cx} ${cy - r * 0.6}V${cy}H${cx + r * 0.5}`, 1.5)]
/** Columns in a row, paper. */
const columns = (x: number, y: number, h: number, count: number, step: number, w = 6): ShapeElement[] =>
  Array.from({ length: count }, (_, i) => rect(x + i * step, y, w, h, { f: 'paper', w: 1.5 }))

const homes: ShapeDef[] = [
  place('family-house', 'Einfamilienhaus', 'Family house', 90, 84, CORAL, ['haus', 'einfamilienhaus', 'zuhause', 'house', 'home', 'wohnen'], [
    rect(60, 12, 10, 24),
    rect(12, 42, 66, 40),
    ...roof('M2 44L45 6L88 44Z'),
    circle(45, 30, 5, { f: 'paper', w: 1.5 }),
    win(20, 54, 14, 12),
    win(56, 54, 14, 12),
    ...door(38, 58, 14, 24),
  ]),
  place('row-houses', 'Reihenhaus', 'Row houses', 120, 80, PEACH, ['reihenhaus', 'reihenhaeuser', 'siedlung', 'row houses', 'terraced', 'townhouse'], [
    rect(6, 34, 108, 44),
    stroke('M42 36V78M78 36V78'),
    ...roof('M4 36L24 8L42 36L60 8L78 36L96 8L116 36Z'),
    ...[6, 42, 78].flatMap((x) => [win(x + 11, 40, 14, 10), ...door(x + 5, 56, 11, 22), win(x + 20, 58, 11, 11)]),
  ]),
  place('apartment-house', 'Mehrfamilienhaus', 'Apartment house', 100, 96, SKY, ['mehrfamilienhaus', 'wohnhaus', 'wohnungen', 'apartment', 'flats', 'miete'], [
    rect(8, 26, 84, 68),
    ...roof('M2 28L22 6H78L98 28Z'),
    ...[34, 52].flatMap((y) => [16, 34, 54, 72].map((x) => win(x, y))),
    win(16, 72),
    win(72, 72),
    ...door(43, 70, 14, 24),
  ]),
  place('high-rise', 'Hochhaus', 'High-rise', 64, 112, BLUE, ['hochhaus', 'wolkenkratzer', 'buero', 'stadt', 'skyscraper', 'tower'], [
    stroke('M32 2V12', 2.5),
    rect(8, 18, 48, 92),
    ...roof('M10 18L14 10H50L54 18Z'),
    ...Array.from({ length: 6 }, (_, i) => rect(15, 26 + i * 11, 34, 6, { f: 'paper', w: 1.5 })),
    rect(24, 94, 16, 16, { f: 'paper', w: 1.5 }),
    stroke('M32 94V110', 1.5),
  ]),
  place('barn', 'Bauernhof', 'Barn', 100, 88, RED, ['bauernhof', 'scheune', 'stall', 'landwirtschaft', 'barn', 'farm'], [
    rect(10, 40, 80, 46),
    ...roof('M2 42L16 16L50 2L84 16L98 42Z'),
    win(42, 18, 16, 14),
    rect(30, 52, 40, 34, { f: 'paper', w: 1.5 }),
    stroke('M30 52L70 86M70 52L30 86M50 52V86', 1.5),
  ]),
  place('cabin', 'Hütte', 'Cabin', 90, 76, ORANGE, ['huette', 'blockhaus', 'berghuette', 'cabin', 'hut', 'wald'], [
    rect(62, 8, 8, 16),
    rect(10, 34, 70, 40),
    mark('M10 42H80M10 50H80M10 58H80M10 66H80', 1.5),
    ...roof('M2 36L45 4L88 36Z'),
    win(18, 46),
    win(60, 46),
    ...door(38, 48, 14, 26),
  ]),
]

const learning: ShapeDef[] = [
  place('school', 'Schule', 'School', 110, 96, YELLOW, ['schule', 'unterricht', 'grundschule', 'school', 'lernen'], [
    stroke('M55 20V2', 2),
    path('M55 2H68L64 6L68 10H55Z'),
    rect(10, 46, 90, 48),
    ...roof('M2 48L55 18L108 48Z'),
    ...clock(55, 36, 6),
    win(15, 58, 12, 16),
    win(29, 58, 12, 16),
    win(69, 58, 12, 16),
    win(83, 58, 12, 16),
    rect(46, 68, 18, 26, { f: 'paper', w: 1.5 }),
    stroke('M55 68V94', 1.5),
  ]),
  place('kindergarten', 'Kindergarten', 'Kindergarten', 110, 80, PINK, ['kindergarten', 'kita', 'kinder', 'krippe', 'nursery', 'preschool'], [
    rect(6, 34, 66, 44),
    ...roof('M2 36L39 10L76 36Z'),
    circle(39, 26, 4.5, { f: 'paper', w: 1.5 }),
    win(12, 46, 13, 12),
    win(53, 46, 13, 12),
    ...door(32, 54, 14, 24),
    stroke('M84 78V40M94 78V40', 2),
    stroke('M84 52H94M84 64H94', 1.5),
    rect(80, 36, 18, 5, { rx: 1 }),
    path('M96 36C108 38 104 68 108 72V78C98 76 100 46 94 41Z'),
  ]),
  place('university', 'Universität', 'University', 120, 86, VIOLET, ['universitaet', 'uni', 'hochschule', 'studium', 'university', 'campus'], [
    rect(4, 38, 112, 46),
    ...roof('M2 40L8 32H112L118 40Z'),
    rect(34, 30, 52, 54),
    ...roof('M30 34L60 16L90 34Z'),
    path('M48 10V16Q60 20 72 16V10Z', { f: 'line' }),
    path('M60 2L82 9L60 16L38 9Z', { f: 'line' }),
    stroke('M80 9V17', 1.5),
    ...columns(39, 38, 40, 4, 12),
    rect(30, 78, 60, 6, { f: 'paper', w: 1.5 }),
    win(10, 48, 8, 22),
    win(22, 48, 8, 22),
    win(90, 48, 8, 22),
    win(102, 48, 8, 22),
  ]),
  place('town-hall', 'Rathaus', 'Town hall', 100, 104, SAND, ['rathaus', 'gemeinde', 'stadt', 'verwaltung', 'town hall', 'city hall'], [
    rect(36, 22, 28, 40),
    ...roof('M32 24L50 4L68 24Z'),
    ...clock(50, 36, 7),
    rect(6, 50, 88, 52),
    ...roof('M2 52L10 44H90L98 52Z'),
    arched(14, 62, 10, 20),
    arched(28, 62, 10, 20),
    arched(62, 62, 10, 20),
    arched(76, 62, 10, 20),
    arched(42, 74, 16, 28),
  ]),
]

const worship: ShapeDef[] = [
  place('church', 'Kirche', 'Church', 90, 112, GREY, ['kirche', 'gotteshaus', 'glaube', 'christentum', 'church', 'kapelle'], [
    rect(8, 62, 74, 48),
    ...roof('M2 64L16 50H74L88 64Z'),
    rect(32, 34, 26, 76),
    ...roof('M28 36L45 10L62 36Z'),
    stroke('M45 0V10M40 4H50', 2.5),
    circle(45, 50, 6, { f: 'paper', w: 1.5 }),
    arched(15, 74, 10, 20),
    arched(65, 74, 10, 20),
    arched(38, 84, 14, 26),
  ]),
  place('mosque', 'Moschee', 'Mosque', 110, 100, TEAL, ['moschee', 'gotteshaus', 'glaube', 'islam', 'mosque', 'minarett'], [
    rect(6, 26, 10, 72),
    ...roof('M4 28L11 10L18 28Z'),
    rect(3, 44, 16, 4),
    rect(94, 26, 10, 72),
    ...roof('M92 28L99 10L106 28Z'),
    rect(91, 44, 16, 4),
    rect(22, 56, 66, 42),
    stroke('M55 20V10', 2),
    stroke('M58 2.5A4.5 4.5 0 1 0 58 10', 2),
    ...roof('M28 58C26 38 40 26 55 18C70 26 84 38 82 58Z'),
    arched(30, 70, 10, 16),
    arched(70, 70, 10, 16),
    arched(48, 72, 14, 26),
  ]),
  place('synagogue', 'Synagoge', 'Synagogue', 100, 92, SKY, ['synagoge', 'gotteshaus', 'glaube', 'judentum', 'synagogue'], [
    rect(4, 30, 18, 60),
    ...roof('M3 31Q13 14 23 31Z'),
    rect(78, 30, 18, 60),
    ...roof('M77 31Q87 14 97 31Z'),
    rect(22, 40, 56, 50),
    ...roof('M18 42L50 14L82 42Z'),
    path('M50 22L56.9 34H43.1Z', { f: 'paper', w: 1.5 }),
    path('M50 38L56.9 26H43.1Z', { f: 'paper', w: 1.5 }),
    arched(9, 50, 8, 16),
    arched(83, 50, 8, 16),
    arched(29, 56, 8, 20),
    arched(63, 56, 8, 20),
    arched(42, 64, 16, 26),
  ]),
  place('temple', 'Tempel', 'Temple', 110, 96, ORANGE, ['tempel', 'pagode', 'gotteshaus', 'glaube', 'temple', 'asien'], [
    path('M52 20L55 4L58 20Z'),
    rect(34, 30, 42, 22),
    ...roof('M8 34Q24 32 34 18H76Q86 32 102 34L96 38H14Z'),
    rect(20, 60, 70, 34),
    ...roof('M2 62Q20 60 30 46H80Q90 60 108 62L102 66H8Z'),
    win(28, 72, 10, 14),
    win(72, 72, 10, 14),
    rect(46, 70, 18, 24, { f: 'paper', w: 1.5 }),
    stroke('M55 70V94', 1.5),
  ]),
]

/** A flat roof: a slab a little wider than the walls. */
const slab = (x: number, y: number, w: number, h = 8) => roof(`M${x} ${y}H${x + w}V${y + h}H${x}Z`)
/** A striped awning from x to x + w at y, its stripes alternating fill and paper, scalloped below. */
const awning = (x: number, y: number, w: number, count: number, h = 12): ShapeElement[] =>
  Array.from({ length: count }, (_, i) => {
    const a = Math.round((x + (i * w) / count) * 10) / 10
    const b = Math.round((x + ((i + 1) * w) / count) * 10) / 10
    return path(`M${a} ${y}H${b}V${y + h}Q${(a + b) / 2} ${y + h + 8} ${a} ${y + h}Z`, { f: i % 2 ? 'paper' : 'fill' })
  })

const services: ShapeDef[] = [
  place('hospital', 'Krankenhaus', 'Hospital', 110, 90, RED, ['krankenhaus', 'klinik', 'spital', 'notaufnahme', 'hospital', 'arzt'], [
    rect(4, 40, 28, 48),
    ...slab(2, 36, 30),
    rect(78, 40, 28, 48),
    ...slab(78, 36, 30),
    rect(30, 10, 50, 78),
    ...slab(27, 4, 56),
    path('M51 18H59V26H67V34H59V42H51V34H43V26H51Z', { f: 'paper', w: 1.5 }),
    win(10, 50, 14, 12),
    win(10, 68, 14, 12),
    win(86, 50, 14, 12),
    win(86, 68, 14, 12),
    win(38, 50, 10, 10),
    win(62, 50, 10, 10),
    rect(40, 62, 30, 5),
    rect(45, 67, 20, 21, { f: 'paper', w: 1.5 }),
    stroke('M55 67V88', 1.5),
  ]),
  place('pharmacy', 'Apotheke', 'Pharmacy', 90, 86, GREEN, ['apotheke', 'medikamente', 'arznei', 'pharmacy', 'drugstore'], [
    rect(6, 24, 78, 60),
    ...slab(2, 18, 86),
    rect(30, 32, 30, 22, { rx: 3, f: 'paper', w: 1.5 }),
    path('M41.5 34H48.5V39.5H54V46.5H48.5V52H41.5V46.5H36V39.5H41.5Z'),
    win(12, 62, 28, 18),
    ...door(52, 60, 18, 24),
  ]),
  place('police', 'Polizei', 'Police station', 100, 90, BLUE, ['polizei', 'wache', 'revier', 'police', 'sicherheit', 'notruf'], [
    path('M42 16V10Q42 5 50 5Q58 5 58 10V16Z', { f: 'paper' }),
    stroke('M36 8L31 4M64 8L69 4M34 14H28M66 14H72', 1.5),
    rect(6, 22, 88, 66),
    ...slab(2, 16, 96),
    path(through(starPoints(5, 50, 43, 10, 4.5)), { f: 'paper', w: 1.5 }),
    win(14, 36, 16, 14),
    win(70, 36, 16, 14),
    win(14, 62, 16, 14),
    win(70, 62, 16, 14),
    rect(40, 60, 20, 28, { f: 'paper', w: 1.5 }),
    stroke('M50 60V88', 1.5),
  ]),
  place('fire-station', 'Feuerwache', 'Fire station', 120, 90, RED, ['feuerwehr', 'feuerwache', 'wache', 'fire station', 'notruf', 'loeschen'], [
    rect(6, 8, 26, 80),
    ...roof('M3 10L10 2H28L35 10Z'),
    win(13, 18, 12, 14),
    win(13, 40, 12, 14),
    rect(30, 30, 86, 58),
    ...roof('M28 32L36 22H110L118 32Z'),
    rect(36, 44, 34, 44, { f: 'paper', w: 1.5 }),
    rect(76, 44, 34, 44, { f: 'paper', w: 1.5 }),
    stroke('M36 53H70M36 62H70M36 71H70M36 80H70M76 53H110M76 62H110M76 71H110M76 80H110', 1.2),
  ]),
  place('train-station', 'Bahnhof', 'Train station', 120, 84, YELLOW, ['bahnhof', 'bahn', 'zug', 'gleis', 'train station', 'railway'], [
    rect(4, 44, 112, 38),
    ...roof('M2 46L8 38H112L118 46Z'),
    path('M30 82V36A30 26 0 0 1 90 36V82Z'),
    ...roof('M28 36A32 28 0 0 1 92 36H86A26 22 0 0 0 34 36Z'),
    ...clock(60, 22, 5),
    path('M40 62V44A20 16 0 0 1 80 44V62Z', { f: 'paper', w: 1.5 }),
    stroke('M60 28V62M40 48H80', 1.2),
    rect(50, 66, 20, 16, { f: 'paper', w: 1.5 }),
    arched(9, 54, 9, 18),
    arched(20, 54, 9, 18),
    arched(91, 54, 9, 18),
    arched(102, 54, 9, 18),
  ]),
  place('control-tower', 'Flughafen-Tower', 'Control tower', 70, 112, GREY, ['tower', 'flughafen', 'fluglotse', 'control tower', 'airport', 'flug'], [
    path('M26 46H44L48 110H22Z'),
    rect(29, 94, 12, 16, { f: 'paper', w: 1.5 }),
    rect(14, 42, 42, 6),
    path('M8 20H62L54 42H16Z', { f: 'paper' }),
    stroke('M27 20L29 42M43 20L41 42', 1.5),
    ...roof('M10 20L16 12H54L60 20Z'),
    stroke('M35 2V12', 2),
    stroke('M29 5H41', 2),
  ]),
]

const business: ShapeDef[] = [
  place('factory', 'Fabrik', 'Factory', 100, 90, PEACH, ['fabrik', 'industrie', 'werk', 'produktion', 'factory', 'halle'], [
    path('M70 16A5 5 0 0 1 75 8A7 7 0 0 1 88 5A5 5 0 0 1 95 14Z', { f: 'paper', w: 1.5 }),
    path('M4 88V48L26 60V48L48 60V48L68 60V20H84V88Z'),
    path('M4 48L26 60H4ZM26 48L48 60H26ZM48 48L68 60H48Z', { f: 'soft', s: 'none' }),
    stroke('M4 60H68M68 28H84', 1.5),
    win(10, 68, 12, 10),
    win(32, 68, 12, 10),
    win(54, 68, 10, 10),
    rect(70, 70, 12, 18, { f: 'paper', w: 1.5 }),
  ]),
  place('shop', 'Laden', 'Shop', 90, 86, CORAL, ['laden', 'geschaeft', 'einkaufen', 'shop', 'store', 'boutique'], [
    rect(6, 22, 78, 62),
    ...slab(2, 16, 86),
    ...awning(3, 30, 84, 6),
    win(12, 54, 30, 26),
    ...door(52, 52, 20, 32),
  ]),
  place('supermarket', 'Supermarkt', 'Supermarket', 120, 80, SKY, ['supermarkt', 'einkaufen', 'lebensmittel', 'markt', 'supermarket', 'grocery'], [
    rect(4, 20, 112, 58),
    ...slab(2, 14, 116),
    rect(28, 25, 64, 18, { rx: 2, f: 'paper', w: 1.5 }),
    stroke('M46 29H50L54 37H68L71 31H51.5', 1.8),
    circle(56, 40, 1.8, { f: 'line', s: 'none' }),
    circle(66, 40, 1.8, { f: 'line', s: 'none' }),
    rect(10, 50, 100, 28, { f: 'paper', w: 1.5 }),
    stroke('M30 50V78M48 50V78M72 50V78M90 50V78', 1.5),
    stroke('M60 50V78', 1.2),
  ]),
  place('cafe', 'Café', 'Café', 90, 86, PEACH, ['cafe', 'kaffee', 'bistro', 'coffee', 'konditorei'], [
    rect(10, 28, 70, 56),
    ...roof('M4 30L45 6L86 30Z'),
    win(15, 42, 32, 30),
    path('M22 52H38V60Q38 66 30 66Q22 66 22 60Z'),
    stroke('M38 54Q43 54 43 58Q43 62 38 62', 1.5),
    stroke('M27 49Q25 47 27 45M33 49Q31 47 33 45', 1.5),
    ...door(56, 50, 16, 34),
  ]),
  place('restaurant', 'Restaurant', 'Restaurant', 100, 86, RED, ['restaurant', 'essen', 'gaststaette', 'gasthaus', 'dinner', 'lokal'], [
    rect(6, 24, 88, 60),
    ...slab(2, 18, 96),
    rect(30, 30, 40, 20, { rx: 3, f: 'paper', w: 1.5 }),
    circle(50, 40, 6, { f: 'paper', w: 1.5 }),
    stroke('M38 33V47M35.5 33V37Q35.5 39.5 38 39.5Q40.5 39.5 40.5 37V33M62 33Q66 36 62 41V47', 1.5),
    ...roof('M9 60Q21 48 33 60Z'),
    win(12, 60, 20, 18),
    ...roof('M67 60Q79 48 91 60Z'),
    win(68, 60, 20, 18),
    ...door(41, 56, 18, 28),
  ]),
  place('bank', 'Bank', 'Bank', 100, 90, GREEN, ['bank', 'geld', 'sparkasse', 'finanzen', 'bank building', 'tresor'], [
    rect(8, 36, 84, 38),
    rect(44, 52, 12, 22, { f: 'paper', w: 1.5 }),
    ...columns(13, 36, 38, 4, 22, 8),
    rect(6, 28, 88, 8),
    ...roof('M2 30L50 4L98 30Z'),
    circle(50, 20, 6, { f: 'paper', w: 1.5 }),
    stroke('M50 17V23', 1.5),
    rect(6, 74, 88, 7, { f: 'paper', w: 1.5 }),
    rect(2, 81, 96, 7, { f: 'paper', w: 1.5 }),
  ]),
  place('post-office', 'Post', 'Post office', 112, 84, POST, ['post', 'postamt', 'brief', 'paket', 'post office', 'mail'], [
    rect(6, 20, 80, 62),
    ...slab(2, 14, 88),
    rect(26, 28, 40, 24, { f: 'paper', w: 1.5 }),
    stroke('M26 28L46 42L66 28', 1.5),
    win(14, 60, 26, 16),
    ...door(52, 58, 18, 24),
    rect(97, 62, 4, 20),
    path('M90 64V50Q90 42 99 42Q108 42 108 50V64Z'),
    rect(94, 50, 10, 3, { f: 'line', s: 'none' }),
  ]),
]

/** A wall or tower with battlements on top: `count` merlons, from x to x + w, top y, down to bottom. */
function battlement(x: number, y: number, w: number, bottom: number, count: number): string {
  const m = w / (2 * count - 1)
  const r = (n: number) => Math.round(n * 10) / 10
  let d = `M${x} ${bottom}V${y}`
  for (let i = 0; i < count; i++) {
    d += `H${r(x + (2 * i + 1) * m)}`
    if (i < count - 1) d += `V${y + 6}H${r(x + (2 * i + 2) * m)}V${y}`
  }
  return d + `V${bottom}Z`
}

/** A windmill sail at `deg` degrees around the hub: the stock as a line and the sail beside it in paper. */
function sail(cx: number, cy: number, deg: number): ShapeElement[] {
  const a = (deg * Math.PI) / 180
  const at = (r: number, o: number): [number, number] => [cx + Math.cos(a) * r - Math.sin(a) * o, cy + Math.sin(a) * r + Math.cos(a) * o]
  const [sx, sy] = at(44, 0)
  const [mx1, my1] = at(10, 5)
  const [mx2, my2] = at(42, 5)
  return [
    path(through([at(10, 0), at(42, 0), at(42, 10), at(10, 10)]), { f: 'paper', w: 1.5 }),
    stroke(`M${Math.round(mx1 * 10) / 10} ${Math.round(my1 * 10) / 10}L${Math.round(mx2 * 10) / 10} ${Math.round(my2 * 10) / 10}`, 1.2),
    stroke(`M${cx} ${cy}L${Math.round(sx * 10) / 10} ${Math.round(sy * 10) / 10}`, 2.5),
  ]
}

const culture: ShapeDef[] = [
  place('hotel', 'Hotel', 'Hotel', 80, 112, VIOLET, ['hotel', 'uebernachtung', 'urlaub', 'reise', 'pension', 'zimmer'], [
    stroke('M30 16V22M50 16V22', 2),
    rect(24, 2, 32, 14, { rx: 2, f: 'paper', w: 1.5 }),
    stroke('M35 5V13M45 5V13M35 9H45', 2),
    rect(8, 26, 64, 84),
    ...slab(4, 20, 72),
    ...[32, 46, 60, 74].flatMap((y) => [16, 34, 52].map((x) => win(x, y, 12, 10))),
    rect(22, 88, 36, 5),
    rect(30, 93, 20, 17, { f: 'paper', w: 1.5 }),
    stroke('M40 93V110', 1.5),
  ]),
  place('museum', 'Museum', 'Museum', 110, 92, SAND, ['museum', 'ausstellung', 'kunst', 'geschichte', 'museum building', 'galerie'], [
    ...roof('M32 32A23 23 0 0 1 78 32Z'),
    stroke('M55 9V3', 2),
    rect(10, 40, 90, 36),
    rect(49, 54, 12, 22, { f: 'paper', w: 1.5 }),
    ...columns(15, 40, 36, 4, 24, 8),
    rect(6, 32, 98, 8),
    rect(6, 76, 98, 7, { f: 'paper', w: 1.5 }),
    rect(2, 83, 106, 7, { f: 'paper', w: 1.5 }),
  ]),
  place('library', 'Bibliothek', 'Library', 100, 90, CORAL, ['bibliothek', 'buecherei', 'buecher', 'lesen', 'library', 'ausleihe'], [
    rect(6, 26, 88, 62),
    ...roof('M2 28L50 6L98 28Z'),
    arched(20, 34, 60, 54),
    ...[[30, 16], [38, 13], [46, 16], [54, 12], [62, 15]].map(([x, h]) => rect(x, 66 - h, 8, h, { w: 1.5 })),
    ...[[28, 14], [36, 16], [44, 12], [52, 16], [60, 14], [68, 12]].map(([x, h]) => rect(x, 86 - h, 8, h, { w: 1.5 })),
    stroke('M21 66H79', 2),
  ]),
  place('stadium', 'Stadion', 'Stadium', 120, 72, GREEN, ['stadion', 'arena', 'fussball', 'sport', 'stadium', 'spiel'], [
    stroke('M10 70V12M110 70V12', 2.5),
    rect(2, 4, 16, 9, { rx: 1, f: 'paper', w: 1.5 }),
    rect(102, 4, 16, 9, { rx: 1, f: 'paper', w: 1.5 }),
    path('M6 32Q60 12 114 32V40L106 70H14L6 40Z'),
    ...roof('M6 32Q60 12 114 32V40Q60 22 6 40Z'),
    ...[16, 29, 42, 55, 68, 81, 94].map((x) => arched(x, 48, 10, 22)),
  ]),
  place('theater', 'Theater', 'Theatre', 100, 92, RED, ['theater', 'buehne', 'oper', 'schauspiel', 'theatre', 'vorhang'], [
    rect(6, 26, 88, 64),
    ...roof('M2 30Q50 -2 98 30Z'),
    path('M16 90V50Q16 38 28 38H72Q84 38 84 50V90Z', { f: 'paper', w: 1.5 }),
    path('M17 40H48Q40 56 30 62Q36 76 34 90H17Z'),
    path('M83 40H52Q60 56 70 62Q64 76 66 90H83Z'),
    mark('M24 44V88M76 44V88', 1.5),
    path('M16 38H84V46Q77 52 70 46Q63 52 56 46Q50 52 44 46Q37 52 30 46Q23 52 16 46Z'),
  ]),
  place('castle', 'Burg', 'Castle', 110, 96, GREY, ['burg', 'schloss', 'festung', 'ritter', 'castle', 'mittelalter'], [
    path(battlement(30, 40, 50, 94, 4)),
    stroke('M19 14V2', 2),
    path('M19 2H31L28 5.5L31 9H19Z'),
    path(battlement(4, 14, 30, 94, 3)),
    path(battlement(76, 14, 30, 94, 3)),
    rect(16, 32, 6, 12, { f: 'paper', w: 1.5 }),
    rect(16, 58, 6, 12, { f: 'paper', w: 1.5 }),
    rect(88, 32, 6, 12, { f: 'paper', w: 1.5 }),
    rect(88, 58, 6, 12, { f: 'paper', w: 1.5 }),
    arched(43, 60, 24, 34),
    stroke('M49 63V94M55 60V94M61 63V94M43 74H67M43 84H67', 1.2),
  ]),
  place('lighthouse', 'Leuchtturm', 'Lighthouse', 70, 112, RED, ['leuchtturm', 'kueste', 'meer', 'hafen', 'lighthouse', 'licht'], [
    stroke('M16 22L4 17M16 30L4 35M54 22L66 17M54 30L66 35', 2),
    path('M20 106L26 42H44L50 106Z'),
    path('M24.7 56H45.3L46.4 68H23.6Z', { f: 'paper', w: 1.5 }),
    path('M22.4 80H47.6L48.7 92H21.3Z', { f: 'paper', w: 1.5 }),
    arched(30, 94, 10, 12),
    rect(18, 38, 34, 6),
    rect(24, 20, 22, 18, { f: 'paper', w: 1.5 }),
    stroke('M35 20V38', 1.5),
    ...roof('M21 21Q35 4 49 21Z'),
    stroke('M35 8V2', 2),
    path('M6 110Q10 101 22 103H48Q60 101 64 110Z', { f: 'soft' }),
  ]),
  place('bridge', 'Brücke', 'Bridge', 120, 64, GREY, ['bruecke', 'fluss', 'bogen', 'uebergang', 'bridge', 'viadukt'], [
    rect(0, 48, 120, 14, { f: 'soft', s: 'none' }),
    stroke('M2 10H118', 2),
    stroke('M8 10V18M28 10V18M48 10V18M72 10V18M92 10V18M112 10V18', 1.5),
    path('M2 18H118V62H110V44A14 14 0 0 0 82 44V62H74V44A14 14 0 0 0 46 44V62H38V44A14 14 0 0 0 10 44V62H2Z'),
    ...roof('M0 18H120V26H0Z'),
  ]),
  place('windmill', 'Windmühle', 'Windmill', 96, 112, SAND, ['windmuehle', 'muehle', 'wind', 'land', 'windmill', 'getreide'], [
    path('M32 108L37 48H59L64 108Z'),
    win(43, 62, 10, 12),
    arched(42, 90, 12, 18),
    ...roof('M34 50Q48 30 62 50Z'),
    ...[-135, -45, 45, 135].flatMap((deg) => sail(48, 44, deg)),
    circle(48, 44, 4),
  ]),
]

const outdoors: ShapeDef[] = [
  place('tent', 'Zelt', 'Tent', 100, 80, GREEN, ['zelt', 'camping', 'zeltplatz', 'tent', 'urlaub', 'draussen'], [
    stroke('M50 8L44 2M50 8L56 2', 2),
    path('M2 78L50 8L98 78Z'),
    path('M50 8L98 78H72Z', { f: 'soft', s: 'none' }),
    path('M50 34L35 78H65Z', { f: 'paper', w: 1.5 }),
    path('M50 34L65 78H56Z', { w: 1.5 }),
  ]),
  place('playground', 'Spielplatz', 'Playground', 110, 80, YELLOW, ['spielplatz', 'schaukel', 'rutsche', 'kinder', 'playground', 'spielen'], [
    stroke('M6 78L12 10H52L58 78', 3),
    stroke('M24 10V54M40 10V54', 1.5),
    rect(20, 54, 24, 5, { rx: 1 }),
    stroke('M70 78V34M80 78V34', 2),
    stroke('M70 46H80M70 58H80M70 70H80', 1.5),
    rect(66, 30, 20, 5, { rx: 1 }),
    path('M84 30C100 32 96 70 108 72V78C90 78 92 42 82 35Z'),
  ]),
  place('park', 'Park', 'Park', 110, 84, GREEN, ['park', 'gruenanlage', 'bank', 'baum', 'park bench', 'erholung'], [
    rect(27, 44, 8, 38, { f: 'paper', w: 1.5 }),
    circle(31, 28, 24),
    stroke('M60 52V60M98 52V60M56 66V82M102 66V82', 3),
    rect(54, 42, 50, 10, { rx: 2, f: 'paper', w: 1.5 }),
    rect(50, 60, 58, 7, { rx: 2, f: 'paper', w: 1.5 }),
  ]),
  place('fountain', 'Brunnen', 'Fountain', 90, 84, SKY, ['brunnen', 'springbrunnen', 'wasser', 'platz', 'fountain'], [
    stroke('M45 30V8M45 8Q36 6 32 16M45 8Q54 6 58 16', 2),
    stroke('M24 32Q16 40 14 56M66 32Q74 40 76 56', 2),
    path('M6 62H84L78 82H12Z'),
    rect(40, 38, 10, 22),
    path('M24 30H66Q62 42 45 42Q28 42 24 30Z'),
    rect(2, 56, 86, 8, { rx: 2 }),
  ]),
]

export const SHAPES: ShapeDef[] = [...homes, ...learning, ...worship, ...services, ...business, ...culture, ...outdoors]
