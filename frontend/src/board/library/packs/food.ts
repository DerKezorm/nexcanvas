/** Food and drink: fruit, vegetables, bakery, dishes, drinks and kitchen things, seen from the front, words below. */
import { BELOW, circle, ellipse, mark, path, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'food', name: { de: 'Essen und Trinken', en: 'Food and drink' } }

const RED = '#f87171'
const GREEN = '#4ade80'
const ORANGE = '#fb923c'
const YELLOW = '#fde047'
const GOLD = '#fbbf24'
const VIOLET = '#a78bfa'
const PINK = '#f472b6'
const PEACH = '#fdba74'
const SAND = '#fde68a'
const BLUE = '#60a5fa'
const SKY = '#93c5fd'
const PALE = '#bfdbfe'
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

/** The part of a line through px, py (direction dx, dy) that lies inside an ellipse, as a path. */
function chord(cx: number, cy: number, rx: number, ry: number, px: number, py: number, dx: number, dy: number): string {
  const ax = dx / rx
  const ay = dy / ry
  const bx = (px - cx) / rx
  const by = (py - cy) / ry
  const a = ax * ax + ay * ay
  const b = 2 * (ax * bx + ay * by)
  const c = bx * bx + by * by - 1
  const d = b * b - 4 * a * c
  if (d <= 0) return ''
  const t1 = (-b - Math.sqrt(d)) / (2 * a)
  const t2 = (-b + Math.sqrt(d)) / (2 * a)
  return `M${r1(px + dx * t1)} ${r1(py + dy * t1)}L${r1(px + dx * t2)} ${r1(py + dy * t2)}`
}

/** The part of a line through px, py (direction dx, dy) that lies inside a convex polygon, as a path. */
function clip(poly: [number, number][], px: number, py: number, dx: number, dy: number): string {
  const cx = poly.reduce((sum, p) => sum + p[0], 0) / poly.length
  const cy = poly.reduce((sum, p) => sum + p[1], 0) / poly.length
  let enter = -Infinity
  let leave = Infinity
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i]
    const [bx, by] = poly[(i + 1) % poly.length]
    let nx = by - ay
    let ny = -(bx - ax)
    if (nx * (cx - ax) + ny * (cy - ay) > 0) {
      nx = -nx
      ny = -ny
    }
    const num = nx * (ax - px) + ny * (ay - py)
    const den = nx * dx + ny * dy
    if (den === 0) {
      if (num < 0) return ''
    } else if (den > 0) leave = Math.min(leave, num / den)
    else enter = Math.max(enter, num / den)
  }
  if (enter >= leave) return ''
  return `M${r1(px + dx * enter)} ${r1(py + dy * enter)}L${r1(px + dx * leave)} ${r1(py + dy * leave)}`
}

/** Scallops from a to b (the path continues from a), bulging to the left of the way by amp. */
function scallops(a: [number, number], b: [number, number], count: number, amp: number): string {
  const [ax, ay] = a
  const dx = (b[0] - ax) / count
  const dy = (b[1] - ay) / count
  const len = Math.hypot(dx, dy)
  const nx = (dy / len) * amp
  const ny = (-dx / len) * amp
  let d = ''
  for (let i = 0; i < count; i++) {
    const mx = ax + dx * (i + 0.5)
    const my = ay + dy * (i + 0.5)
    d += `Q${r1(mx + nx)} ${r1(my + ny)} ${r1(ax + dx * (i + 1))} ${r1(ay + dy * (i + 1))}`
  }
  return d
}

const dot = (cx: number, cy: number, r: number, f: 'line' | 'ink' | 'paper' = 'ink') => circle(cx, cy, r, { f, s: 'none' })

// ---------- Fruit ----------

const fruit: ShapeDef[] = [
  item('apple', 'Apfel', 'Apple', 70, 78, RED, [
    stroke('M35 22C35 14 37 8 40 4', 2.5),
    path('M38 14C42 6 52 4 58 6C54 14 46 16 38 14Z', { f: 'paper' }),
    path('M35 22C26 14 6 16 6 40C6 60 20 76 30 76C33 76 34 74 35 74C36 74 37 76 40 76C50 76 64 60 64 40C64 16 44 14 35 22Z'),
    mark('M15 36Q15 28 21 24', 2),
  ], ['apfel', 'apple', 'obst', 'fruit', 'gesund']),
  item('pear', 'Birne', 'Pear', 64, 84, GREEN, [
    stroke('M32 18C32 11 34 6 37 2', 2.5),
    path('M35 10C38 3 47 2 52 4C49 10 42 12 35 10Z', { f: 'paper' }),
    path('M32 16C24 16 22 24 21 32C20 40 6 46 6 62C6 76 18 82 32 82C46 82 58 76 58 62C58 46 44 40 43 32C42 24 40 16 32 16Z'),
    mark('M14 60Q14 52 19 48', 2),
  ], ['birne', 'pear', 'obst', 'fruit']),
  item('banana', 'Banane', 'Banana', 100, 62, YELLOW, [
    path('M8 13L5 2H17L21 11Z', { f: 'line' }),
    path('M8 12C12 46 44 62 74 58C86 56 95 46 98 34C88 40 76 42 64 41C44 40 28 30 21 10Z'),
    mark('M17 23C27 41 46 51 70 51', 1.5),
    dot(97.5, 34.5, 2.4, 'line'),
  ], ['banane', 'banana', 'obst', 'fruit', 'snack']),
  item('cherries', 'Kirschen', 'Cherries', 70, 80, RED, [
    stroke('M19 47C22 30 30 16 42 6M51 43C48 28 46 16 42 6', 2.5),
    path('M42 6C48 0 60 0 66 4C60 12 50 12 42 6Z', { f: 'paper' }),
    circle(19, 62, 16),
    circle(51, 58, 16),
    mark('M10 60Q11 53 16 51M42 56Q43 49 48 47', 2),
  ], ['kirsche', 'kirschen', 'cherry', 'obst', 'fruit']),
  item('strawberry', 'Erdbeere', 'Strawberry', 64, 80, RED, [
    path('M32 78C20 74 4 54 4 34C4 22 16 18 32 18C48 18 60 22 60 34C60 54 44 74 32 78Z'),
    path('M32 24L19 26L22 18L10 12H24L32 4L40 12H54L42 18L45 26Z', { f: 'paper' }),
    stroke('M32 6V1', 2.5),
    ...[[18, 36], [32, 34], [46, 36], [24, 48], [40, 48], [32, 60], [16, 52], [48, 52]].map(([x, y]) => ellipse(x, y, 1.6, 2.4, { f: 'ink', s: 'none' })),
  ], ['erdbeere', 'strawberry', 'beere', 'obst', 'sommer']),
  item('grapes', 'Weintrauben', 'Grapes', 64, 78, VIOLET, [
    stroke('M32 18V4', 2.5),
    path('M33 10C38 2 50 0 58 4C52 12 42 14 33 10Z', { f: 'paper' }),
    circle(12, 28, 11),
    circle(52, 28, 11),
    circle(32, 28, 11),
    circle(22, 46, 11),
    circle(42, 46, 11),
    circle(32, 64, 11),
  ], ['trauben', 'weintrauben', 'grapes', 'obst', 'wein']),
  item('orange', 'Orange', 'Orange', 70, 74, ORANGE, [
    path('M36 12C39 3 51 1 58 4C54 12 45 15 36 12Z', { f: 'paper' }),
    circle(35, 41, 31),
    dot(35, 13, 2.2, 'line'),
    mark('M14 38Q15 26 24 20', 2),
    dot(44, 36, 1.4),
    dot(50, 48, 1.4),
    dot(36, 54, 1.4),
    dot(24, 48, 1.4),
  ], ['orange', 'apfelsine', 'zitrus', 'citrus', 'obst']),
  item('lemon', 'Zitrone', 'Lemon', 84, 60, YELLOW, [
    path('M4 30Q4 26 9 25C14 11 27 4 42 4C57 4 70 11 75 25Q80 26 80 30Q80 34 75 35C70 49 57 56 42 56C27 56 14 49 9 35Q4 34 4 30Z'),
    mark('M20 22Q28 13 40 12', 2),
  ], ['zitrone', 'lemon', 'zitrus', 'sauer', 'citrus']),
  item('watermelon', 'Melonenscheibe', 'Watermelon slice', 96, 56, RED, [
    path('M2 6A46 46 0 0 0 94 6Z', { f: 'paper' }),
    path('M10 6A38 38 0 0 0 86 6Z'),
    ...[[30, 16], [48, 24], [66, 16], [40, 34], [56, 34]].map(([x, y]) => ellipse(x, y, 2, 3, { f: 'line', s: 'none' })),
  ], ['melone', 'wassermelone', 'watermelon', 'obst', 'sommer']),
  item('pineapple', 'Ananas', 'Pineapple', 60, 96, GOLD, [
    path('M30 40L18 26L8 20L22 22L18 8L30 20L34 2L38 20L50 10L44 26L54 24L40 38Z', { f: 'paper' }),
    ellipse(30, 66, 24, 29),
    mark([-30, -15, 0, 15, 30].map((o) => chord(30, 66, 22.5, 27.5, 30 + o, 66, 1, 1.2) + chord(30, 66, 22.5, 27.5, 30 + o, 66, -1, 1.2)).join(''), 1.4),
  ], ['ananas', 'pineapple', 'obst', 'tropisch', 'fruit']),
]

// ---------- Vegetables ----------

const vegetables: ShapeDef[] = [
  item('carrot', 'Möhre', 'Carrot', 50, 96, ORANGE, [
    path('M25 30C18 22 12 12 13 3C21 7 26 17 25 30Z', { f: 'paper' }),
    path('M25 30C35 22 40 12 39 4C31 8 25 17 25 30Z', { f: 'paper' }),
    path('M25 30C22 20 23 9 26 1C30 9 29 20 25 30Z', { f: 'paper' }),
    path('M10 34Q10 28 17 28H33Q40 28 40 34L27 92Q25 96 23 92Z'),
    mark('M14 44H21M29 56H35M18 68H23', 1.8),
  ], ['moehre', 'karotte', 'carrot', 'gemuese', 'vegetable']),
  item('tomato', 'Tomate', 'Tomato', 72, 70, RED, [
    stroke('M36 10V2', 2.5),
    path('M36 14C14 8 2 24 2 40C2 58 18 68 36 68C54 68 70 58 70 40C70 24 58 8 36 14Z'),
    path('M36 17L25 21L20 13H30L36 6L42 13H52L47 21Z', { f: 'paper' }),
    mark('M12 38Q13 28 21 24', 2),
  ], ['tomate', 'tomato', 'gemuese', 'vegetable', 'salat']),
  item('broccoli', 'Brokkoli', 'Broccoli', 70, 84, GREEN, [
    path('M25 44L22 78Q22 82 26 82H44Q48 82 48 78L45 44Z', { f: 'paper' }),
    path('M14 48C4 48 0 38 6 30C2 20 12 12 20 16C22 6 34 2 42 8C50 2 62 8 60 18C68 20 70 32 64 38C68 46 60 52 52 48C46 54 40 52 35 48C30 54 20 54 14 48Z'),
    mark('M20 34Q24 28 30 32M38 22Q43 17 48 22M44 38Q48 34 52 38', 1.5),
  ], ['brokkoli', 'broccoli', 'gemuese', 'vegetable', 'gesund']),
  item('corn', 'Maiskolben', 'Corn', 60, 96, YELLOW, [
    path('M30 4C42 4 46 24 46 46C46 66 40 80 30 80C20 80 14 66 14 46C14 24 18 4 30 4Z'),
    mark('M24 8Q20 44 24 78M36 8Q40 44 36 78M19 18H41M16 30H44M15 42H45M15 54H45M17 66H43', 1.3),
    path('M30 94C14 86 4 66 6 42C12 58 20 70 30 78Z', { f: 'paper' }),
    path('M30 94C46 86 56 66 54 42C48 58 40 70 30 78Z', { f: 'paper' }),
  ], ['mais', 'maiskolben', 'corn', 'gemuese', 'popcorn']),
  item('bell-pepper', 'Paprika', 'Bell pepper', 70, 84, RED, [
    path('M35 20C24 12 6 16 6 38C6 56 12 80 26 80C30 80 32 76 35 76C38 76 40 80 44 80C58 80 64 56 64 38C64 16 46 12 35 20Z'),
    path('M31 22V12Q31 5 39 3L43 7Q37 8 37 13V22Z', { f: 'paper' }),
    mark('M24 30Q19 52 26 74M46 30Q51 52 44 74', 1.5),
  ], ['paprika', 'pepper', 'gemuese', 'vegetable', 'schote']),
  item('eggplant', 'Aubergine', 'Eggplant', 76, 96, VIOLET, [
    stroke('M23 18L19 4', 3),
    path('M20 24C32 16 42 22 46 34C50 46 58 52 66 62C78 76 70 94 54 94C38 94 26 84 20 68C14 52 10 32 20 24Z'),
    path('M10 28C14 16 26 12 36 16C42 22 42 30 38 34C34 28 22 26 10 28Z', { f: 'paper' }),
    mark('M56 86Q66 82 66 72', 2),
  ], ['aubergine', 'eggplant', 'melanzani', 'gemuese', 'vegetable']),
  item('mushroom', 'Pilz', 'Mushroom', 80, 72, PEACH, [
    path('M28 38L25 64Q25 70 31 70H49Q55 70 55 64L52 38Z', { f: 'paper' }),
    path('M4 38C4 18 22 4 40 4C58 4 76 18 76 38Q76 44 70 44H10Q4 44 4 38Z'),
    mark('M16 24Q20 16 28 12', 2),
  ], ['pilz', 'champignon', 'mushroom', 'gemuese', 'wald']),
  item('potato', 'Kartoffel', 'Potato', 84, 58, SAND, [
    path('M14 10C26 2 50 6 66 7C80 8 84 22 80 34C76 48 62 54 44 53C26 52 8 49 4 35C2 25 6 16 14 10Z'),
    mark('M22 22Q25 19 28 22M54 17Q57 14 60 17M62 38Q65 35 68 38M32 40Q35 37 38 40', 1.8),
  ], ['kartoffel', 'potato', 'erdapfel', 'gemuese', 'pommes']),
  item('onion', 'Zwiebel', 'Onion', 70, 90, PEACH, [
    stroke('M35 18V8M35 12L29 3M35 12L41 3', 2.5),
    stroke('M30 82L27 88M35 82V89M40 82L43 88', 2),
    path('M35 16C44 30 66 38 66 58C66 74 52 82 35 82C18 82 4 74 4 58C4 38 26 30 35 16Z'),
    mark('M35 24C22 40 20 62 29 80M35 24C48 40 50 62 41 80', 1.5),
  ], ['zwiebel', 'onion', 'gemuese', 'kochen', 'vegetable']),
  item('peas', 'Erbsenschote', 'Pea pod', 100, 48, GREEN, [
    stroke('M94 14Q98 8 99 2', 2.5),
    path('M4 26C20 8 70 2 96 13C84 34 40 46 4 26Z'),
    path('M14 24C30 14 66 10 86 16C74 28 40 34 14 24Z', { f: 'paper' }),
    circle(28, 24, 6.5),
    circle(43, 22, 6.5),
    circle(58, 20, 6.5),
    circle(72, 19, 6),
  ], ['erbsen', 'erbse', 'peas', 'schote', 'gemuese']),
]

// ---------- Bakery ----------

const bakery: ShapeDef[] = [
  item('bread', 'Brot', 'Bread', 100, 60, PEACH, [
    path('M8 56Q4 56 4 50V36C4 16 24 6 50 6C76 6 96 16 96 36V50Q96 56 92 56Z'),
    mark('M28 18L36 32M46 14L54 28M64 16L72 30', 2.5),
  ], ['brot', 'bread', 'laib', 'baeckerei', 'bakery']),
  item('baguette', 'Baguette', 'Baguette', 120, 40, SAND, [
    path('M18 6H102C112 6 118 12 118 20C118 28 112 34 102 34H18C8 34 2 28 2 20C2 12 8 6 18 6Z'),
    mark('M22 26L34 13M46 26L58 13M70 26L82 13M94 26L106 13', 2.5),
  ], ['baguette', 'brot', 'stange', 'frankreich', 'bakery']),
  item('pretzel', 'Brezel', 'Pretzel', 100, 84, ORANGE, [
    path('M50 26C42 10 26 4 16 8C4 14 0 30 4 46C8 66 26 80 50 80C74 80 92 66 96 46C100 30 96 14 84 8C74 4 58 10 50 26Z'),
    path('M45 34C40 22 30 15 22 18C13 22 12 34 14 44C16 52 21 59 28 63Z', { f: 'paper' }),
    path('M55 34C60 22 70 15 78 18C87 22 88 34 86 44C84 52 79 59 72 63Z', { f: 'paper' }),
    path('M50 45L37 67C41 70 45 71 50 71C55 71 59 70 63 67Z', { f: 'paper' }),
    mark('M57 28L45 41', 1.5),
    ...[[9, 40], [91, 40], [50, 76], [24, 12.5], [76, 12.5]].map(([x, y]) => dot(x, y, 1.8, 'paper')),
  ], ['brezel', 'breze', 'pretzel', 'baeckerei', 'snack']),
  item('croissant', 'Croissant', 'Croissant', 100, 52, GOLD, [
    path('M4 48C0 38 8 26 22 24L28 44C18 42 10 44 4 48Z'),
    path('M96 48C100 38 92 26 78 24L72 44C82 42 90 44 96 48Z'),
    path('M18 26C22 16 32 8 42 8L44 40C36 40 28 42 24 46Z'),
    path('M82 26C78 16 68 8 58 8L56 40C64 40 72 42 76 46Z'),
    path('M36 10C42 3 58 3 64 10L62 40C56 38 44 38 38 40Z'),
  ], ['croissant', 'hoernchen', 'fruehstueck', 'breakfast', 'baeckerei']),
  item('bread-roll', 'Brötchen', 'Bread roll', 80, 50, PEACH, [
    path('M6 40C2 20 20 4 40 4C60 4 78 20 74 40Q73 46 66 46H14Q7 46 6 40Z'),
    mark('M20 22Q40 12 60 22', 3),
  ], ['broetchen', 'semmel', 'roll', 'fruehstueck', 'baeckerei']),
  item('muffin', 'Muffin', 'Muffin', 70, 76, PEACH, [
    path('M8 38H62L54 74H16Z', { f: 'paper' }),
    stroke('M22 40L25 74M35 40V74M48 40L45 74', 1.5),
    path('M6 42C0 40 1 28 10 26C10 12 24 4 35 4C46 4 60 12 60 26C69 28 70 40 64 42Z'),
    dot(24, 24, 2.6),
    dot(40, 16, 2.6),
    dot(48, 30, 2.6),
    dot(30, 34, 2.6),
  ], ['muffin', 'cupcake', 'kuchen', 'gebaeck', 'suess']),
  item('donut', 'Donut', 'Doughnut', 80, 80, PINK, [
    circle(40, 40, 37, { f: 'paper' }),
    path(through(Array.from({ length: 56 }, (_, i) => {
      const a = (i / 56) * Math.PI * 2
      const r = 30 + 2.5 * Math.sin(a * 8)
      return [40 + Math.cos(a) * r, 40 + Math.sin(a) * r] as [number, number]
    }))),
    circle(40, 40, 11, { f: 'paper' }),
    mark('M22 26L26 22M54 20L58 24M60 46L56 50M28 56L24 52M40 18H46M18 40V46', 2.2),
  ], ['donut', 'krapfen', 'doughnut', 'suess', 'gebaeck']),
  item('cookie', 'Keks', 'Cookie', 72, 74, PEACH, [
    path('M47.6 6.1A34 34 0 1 0 67.9 26.4A8 8 0 0 1 58 16A8 8 0 0 1 47.6 6.1Z'),
    ...[[22, 28], [38, 22], [28, 48], [46, 42], [54, 58], [16, 54]].map(([x, y]) => circle(x, y, 3.2, { f: 'line', s: 'none' })),
  ], ['keks', 'cookie', 'plaetzchen', 'suess', 'snack']),
]

// ---------- Dishes ----------

const glass: [number, number][] = [[4, 4], [52, 4], [46, 76], [10, 76]]
const coneTri: [number, number][] = [[8, 44], [52, 44], [30, 93]]
const sandwichFront: [number, number][] = [[8, 66], [44, 10], [80, 66]]

const dishes: ShapeDef[] = [
  item('pizza', 'Pizzastück', 'Pizza slice', 80, 80, PEACH, [
    path('M6 14Q40 0 74 14L42 76Q40 80 38 76Z'),
    mark('M10 22Q40 9 70 22', 2),
    circle(30, 34, 6, { f: 'soft' }),
    circle(49, 32, 6, { f: 'soft' }),
    circle(40, 51, 5.5, { f: 'soft' }),
  ], ['pizza', 'essen', 'italienisch', 'mittagessen', 'food']),
  item('burger', 'Burger', 'Burger', 84, 72, PEACH, [
    path('M8 56H76Q78 56 78 58V62Q78 68 72 68H12Q6 68 6 62V58Q6 56 8 56Z'),
    rect(5, 41, 74, 14, { rx: 7, f: 'line' }),
    path('M4 32H80V37' + scallops([80, 37], [4, 37], 8, 5) + 'Z', { f: 'paper' }),
    path('M6 30C6 14 22 4 42 4C62 4 78 14 78 30Q78 34 74 34H10Q6 34 6 30Z'),
    ...[[28, 16], [42, 12], [56, 16], [36, 24], [50, 24]].map(([x, y]) => ellipse(x, y, 2.2, 1.4, { f: 'paper', s: 'none' })),
  ], ['burger', 'hamburger', 'fast food', 'imbiss', 'essen']),
  item('hot-dog', 'Hotdog', 'Hot dog', 110, 50, RED, [
    path('M14 24C14 12 22 8 32 8H78C88 8 96 12 96 24Z', { f: 'paper' }),
    rect(2, 14, 106, 18, { rx: 9 }),
    mark('M14 21Q20 15 26 21T38 21T50 21T62 21T74 21T86 21T98 21', 2),
    path('M8 27H102C102 40 92 46 80 46H30C18 46 8 40 8 27Z', { f: 'paper' }),
  ], ['hotdog', 'hot dog', 'wurst', 'imbiss', 'fast food']),
  item('fries', 'Pommes', 'Fries', 70, 84, YELLOW, [
    rect(12, 12, 9, 40, { rx: 1.5 }),
    rect(22, 4, 9, 44, { rx: 1.5 }),
    rect(32, 9, 9, 40, { rx: 1.5 }),
    rect(42, 2, 9, 46, { rx: 1.5 }),
    rect(51, 13, 8, 36, { rx: 1.5 }),
    path('M6 34Q35 46 64 34L56 82H14Z', { f: 'paper' }),
    path('M21 58Q35 62 49 58', { f: 'none', s: 'soft', w: 2 }),
  ], ['pommes', 'fritten', 'fries', 'imbiss', 'fast food']),
  item('sandwich', 'Sandwich', 'Sandwich', 80, 84, SAND, [
    path('M74 58' + scallops([74, 58], [74, 80], 3, 3) + scallops([74, 80], [6, 80], 9, 3) + scallops([6, 80], [6, 58], 3, 3) + 'H12V74Q12 78 16 78H64Q68 78 68 74V58Z', { f: 'paper' }),
    path('M12 74V34C4 30 2 22 6 14C10 6 20 4 28 6H52C60 4 70 6 74 14C78 22 76 30 68 34V74Q68 78 64 78H16Q12 78 12 74Z'),
    mark('M19 71V37C13 33 11 27 13 20C16 14 22 12 29 13H51C58 12 64 14 67 20C69 27 67 33 61 37V71Z', 1.5),
  ], ['sandwich', 'toast', 'pausenbrot', 'stulle', 'brotzeit']),
  item('soup', 'Suppe', 'Soup', 90, 72, ORANGE, [
    stroke('M32 22Q28 16 32 10Q36 4 32 0M46 22Q42 16 46 10Q50 4 46 0', 2),
    stroke('M60 34L76 8', 5),
    path('M4 32H86C86 52 70 64 45 64C20 64 4 52 4 32Z'),
    ellipse(45, 32, 41, 5, { f: 'paper' }),
    rect(30, 63, 30, 7, { rx: 2 }),
  ], ['suppe', 'soup', 'schuessel', 'eintopf', 'mittagessen']),
  item('pasta', 'Spaghetti', 'Spaghetti', 96, 66, SAND, [
    stroke('M70 34L84 4', 3),
    ellipse(48, 54, 46, 10, { f: 'paper' }),
    path('M12 52C12 32 28 20 48 20C68 20 84 32 84 52Q84 56 78 56H18Q12 56 12 52Z'),
    mark('M20 46Q28 30 38 40T56 36T74 46M24 34Q34 26 44 30M52 26Q64 26 72 34M30 52Q40 44 50 50T68 50', 1.5),
    circle(38, 26, 6.5, { f: 'soft' }),
    circle(56, 24, 6.5, { f: 'soft' }),
  ], ['spaghetti', 'nudeln', 'pasta', 'italienisch', 'mittagessen']),
  item('salad', 'Salat', 'Salad', 90, 66, GREEN, [
    path('M8 34C4 24 12 16 20 20C20 8 34 4 40 12C44 2 60 2 62 12C68 6 82 10 80 22C88 22 88 32 82 34Z'),
    mark('M26 26Q32 20 38 24M50 18Q56 14 62 18', 1.5),
    circle(48, 28, 5, { f: 'paper' }),
    circle(30, 30, 4.5, { f: 'paper' }),
    path('M4 32H86C86 50 70 62 45 62C20 62 4 50 4 32Z', { f: 'paper' }),
    path('M14 44H76', { f: 'none', s: 'soft', w: 2 }),
  ], ['salat', 'salad', 'gesund', 'schuessel', 'vegetarisch']),
  item('fried-egg', 'Spiegelei', 'Fried egg', 90, 70, YELLOW, [
    path('M20 10C34 0 52 6 62 7C80 9 90 26 84 40C78 56 62 66 44 64C26 62 6 58 4 40C2 28 8 18 20 10Z', { f: 'paper' }),
    circle(42, 35, 15),
    mark('M34 30Q36 25 41 24', 2.2),
  ], ['spiegelei', 'ei', 'egg', 'fruehstueck', 'breakfast']),
  item('cheese', 'Käse', 'Cheese', 90, 64, YELLOW, [
    path('M4 28L60 4L86 28Z', { f: 'soft' }),
    rect(4, 28, 82, 32, { rx: 2 }),
    ellipse(22, 42, 6, 5, { f: 'paper' }),
    ellipse(48, 48, 7.5, 6, { f: 'paper' }),
    ellipse(72, 38, 5, 4, { f: 'paper' }),
    ellipse(56, 17, 5, 2.6, { f: 'paper' }),
  ], ['kaese', 'cheese', 'kaesestueck', 'gouda', 'brotzeit']),
  item('ice-cream', 'Eistüte', 'Ice cream cone', 60, 96, PINK, [
    path('M8 44H52L32 92Q30 96 28 92Z', { f: 'paper' }),
    stroke([12, 24, 36, 48].map((x) => clip(coneTri, x, 44, -1, 1.6)).join('') + [12, 24, 36, 48].map((x) => clip(coneTri, x, 44, 1, 1.6)).join(''), 1.5),
    path('M8 44C2 40 4 30 10 26C10 12 20 4 30 4C40 4 50 12 50 26C56 30 58 40 52 44Q48 49 43 44Q39 50 34 45Q30 50 26 45Q21 50 17 44Q12 49 8 44Z'),
    mark('M18 22Q20 14 27 12', 2),
  ], ['eis', 'eistuete', 'ice cream', 'sommer', 'dessert']),
  item('drumstick', 'Hähnchenkeule', 'Drumstick', 80, 80, PEACH, [
    path('M54.5 47.5L64.4 57.4A7.5 7.5 0 1 1 67.8 67.8A7.5 7.5 0 1 1 57.4 64.4L47.5 54.5Z', { f: 'paper' }),
    path('M56 56C44 62 26 60 14 52C2 44 0 26 10 14C20 2 40 2 50 12C60 22 62 42 56 56Z'),
    mark('M14 26Q16 16 24 12', 2),
  ], ['haehnchen', 'keule', 'chicken', 'fleisch', 'grillen']),
]

// ---------- Drinks ----------

const drinks: ShapeDef[] = [
  item('coffee', 'Kaffeetasse', 'Coffee cup', 80, 82, PALE, [
    stroke('M26 16Q22 10 26 6Q30 2 26 0M40 16Q36 10 40 6Q44 2 40 0', 2),
    circle(62, 42, 11),
    circle(62, 42, 5, { f: 'paper' }),
    path('M8 22H62V52C62 64 52 72 40 72H30C18 72 8 64 8 52Z'),
    mark('M8 30H62', 1.5),
    path('M2 74H78Q76 80 68 80H12Q4 80 2 74Z'),
  ], ['kaffee', 'tasse', 'coffee', 'pause', 'tee']),
  item('teapot', 'Teekanne', 'Teapot', 100, 80, TEAL, [
    stroke('M76 34C92 32 94 58 74 62', 5),
    path('M28 42C18 40 12 32 8 22Q6 17 11 18Q16 28 30 34Z'),
    path('M20 52C20 34 34 24 50 24C66 24 80 34 80 52C80 66 70 76 50 76C30 76 20 66 20 52Z'),
    mark('M22 46H78', 1.5),
    path('M36 26C38 20 44 18 50 18C56 18 62 20 64 26Z'),
    circle(50, 14, 4.5),
  ], ['tee', 'teekanne', 'teapot', 'kanne', 'tea']),
  item('coffee-to-go', 'Kaffee zum Mitnehmen', 'Coffee to go', 56, 90, PEACH, [
    path('M7 18H49L43 86Q43 88 41 88H15Q13 88 13 86Z', { f: 'paper' }),
    path('M9.6 40H46.4L44.3 62H11.7Z'),
    rect(4, 10, 48, 9, { rx: 3 }),
    path('M10 10Q12 3 19 3H37Q44 3 46 10Z'),
  ], ['kaffee', 'to go', 'becher', 'coffee', 'unterwegs']),
  item('water-glass', 'Glas Wasser', 'Glass of water', 56, 80, SKY, [
    path(through(glass), { f: 'paper' }),
    path('M6 28H50L46 76H10Z', { s: 'none' }),
    mark('M14 36L16 64', 2.5),
    path(through(glass), { f: 'none' }),
    stroke('M6 28H50', 1.5),
  ], ['wasser', 'glas', 'water', 'trinken', 'durst']),
  item('juice', 'Saft', 'Juice', 64, 88, ORANGE, [
    stroke('M38 36L52 2', 3),
    path('M8 16H60L54 86H14Z', { f: 'paper' }),
    path('M9.7 34H58.3L54 86H14Z', { s: 'none' }),
    path('M8 16H60L54 86H14Z', { f: 'none' }),
    stroke('M9.7 34H58.3', 1.5),
    circle(14, 16, 11),
    circle(14, 16, 7, { f: 'none', s: 'ink', w: 1.2 }),
    mark('M14 9V23M7 16H21', 1.2),
  ], ['saft', 'orangensaft', 'juice', 'trinken', 'fruehstueck']),
  item('milk', 'Milch', 'Milk', 56, 90, SKY, [
    rect(14, 4, 28, 9, { rx: 1.5 }),
    path('M6 34L14 12H42L50 34Z', { f: 'soft' }),
    rect(6, 34, 44, 54, { rx: 2 }),
    path('M28 46C28 46 37 56 37 62A9 9 0 0 1 19 62C19 56 28 46 28 46Z', { f: 'paper' }),
  ], ['milch', 'milk', 'milchtuete', 'fruehstueck', 'kakao']),
  item('wine-glass', 'Weinglas', 'Wine glass', 50, 90, RED, [
    stroke('M25 46V84', 3),
    ellipse(25, 85, 15, 3.5),
    path('M6 4H44C46 26 40 44 25 46C10 44 4 26 6 4Z', { f: 'paper' }),
    path('M5.4 18H44.6C44 34 37 44 25 46C13 44 6 34 5.4 18Z', { s: 'none' }),
    path('M6 4H44C46 26 40 44 25 46C10 44 4 26 6 4Z', { f: 'none' }),
    stroke('M5.4 18H44.6', 1.5),
  ], ['wein', 'weinglas', 'wine', 'anstossen', 'feier']),
  item('beer', 'Bierkrug', 'Beer mug', 80, 84, GOLD, [
    path('M58 30H66Q76 30 76 40V60Q76 70 66 70H58V62H64Q68 62 68 58V42Q68 38 64 38H58Z'),
    rect(6, 20, 52, 62, { rx: 4 }),
    mark('M20 40V70M32 40V70M44 40V70', 2),
    path('M4 26C0 18 6 10 14 12C16 3 28 1 34 7C40 1 52 3 54 11C62 9 66 19 60 26Q56 32 52 26Q48 34 42 28Q36 34 30 28Q24 34 18 28Q12 32 8 28Z', { f: 'paper' }),
  ], ['bier', 'bierkrug', 'beer', 'prost', 'feierabend']),
  item('water-bottle', 'Wasserflasche', 'Water bottle', 44, 96, SKY, [
    rect(14, 2, 16, 11, { rx: 2, f: 'soft' }),
    path('M16 13H28V20C36 24 40 30 40 38V88Q40 94 34 94H10Q4 94 4 88V38C4 30 8 24 16 20Z'),
    rect(4, 50, 36, 22, { f: 'paper' }),
    mark('M14 61Q18 57 22 61T30 61', 2),
  ], ['flasche', 'wasser', 'bottle', 'trinken', 'sport']),
  item('cocktail', 'Cocktail', 'Cocktail', 70, 90, PINK, [
    stroke('M35 44V82', 3),
    ellipse(35, 85, 16, 3.5),
    path('M4 8H66L35 44Z', { f: 'paper' }),
    path('M9.2 14H60.8L35 44Z', { s: 'none' }),
    path('M4 8H66L35 44Z', { f: 'none' }),
    stroke('M9.2 14H60.8', 1.5),
    circle(60, 10, 9),
    mark('M60 4V16M54 10H66', 1.2),
  ], ['cocktail', 'drink', 'bar', 'party', 'getraenk']),
]

// ---------- Kitchen ----------

const kitchen: ShapeDef[] = [
  item('pot', 'Kochtopf', 'Cooking pot', 100, 66, GREY, [
    rect(1, 26, 16, 8, { rx: 3, f: 'line' }),
    rect(83, 26, 16, 8, { rx: 3, f: 'line' }),
    rect(10, 22, 80, 42, { rx: 6 }),
    path('M8 22Q50 6 92 22Z'),
    rect(43, 6, 14, 7, { rx: 2.5, f: 'line' }),
  ], ['topf', 'kochtopf', 'pot', 'kochen', 'kueche']),
  item('pan', 'Pfanne', 'Frying pan', 110, 68, GREY, [
    rect(62, 29, 46, 10, { rx: 5, f: 'line' }),
    circle(34, 34, 32),
    circle(34, 34, 24, { f: 'soft' }),
  ], ['pfanne', 'pan', 'braten', 'kochen', 'kueche']),
  item('kettle', 'Wasserkocher', 'Kettle', 80, 84, BLUE, [
    stroke('M54 22H64Q72 22 72 30V56Q72 64 64 64H60', 6),
    path('M20 20L6 13Q3 12 4 16L8 26L18 32Z'),
    path('M22 12H50Q54 12 55 16L62 72H10L17 16Q18 12 22 12Z'),
    rect(25, 32, 7, 30, { rx: 3.5, f: 'paper' }),
    mark('M18 22H54', 1.5),
    rect(4, 72, 64, 9, { rx: 3, f: 'line' }),
  ], ['wasserkocher', 'kettle', 'tee', 'wasser', 'kueche']),
  item('blender', 'Standmixer', 'Blender', 64, 96, TEAL, [
    stroke('M48 18H56Q60 18 60 22V44Q60 48 56 48H47', 4),
    path('M10 10H50L44 60H16Z', { f: 'paper' }),
    path('M12.9 34H47.1L44 60H16Z', { s: 'none' }),
    path('M10 10H50L44 60H16Z', { f: 'none' }),
    stroke('M12.9 34H47.1', 1.5),
    rect(8, 3, 44, 8, { rx: 2 }),
    path('M12 60H48L54 92Q54 94 52 94H8Q6 94 6 92Z'),
    circle(30, 78, 6, { f: 'paper' }),
  ], ['mixer', 'standmixer', 'blender', 'smoothie', 'kueche']),
  item('toaster', 'Toaster', 'Toaster', 100, 74, RED, [
    path('M24 28V12C20 10 20 4 26 3H40C46 4 46 10 42 12V28Z', { f: 'paper' }),
    path('M56 28V12C52 10 52 4 58 3H72C78 4 78 10 74 12V28Z', { f: 'paper' }),
    rect(94, 38, 6, 8, { rx: 2, f: 'line' }),
    rect(14, 66, 12, 7, { rx: 2, f: 'line' }),
    rect(74, 66, 12, 7, { rx: 2, f: 'line' }),
    rect(6, 22, 88, 46, { rx: 12 }),
    mark('M22 30H44M54 30H76', 3),
    circle(50, 50, 6, { f: 'paper' }),
  ], ['toaster', 'toast', 'fruehstueck', 'breakfast', 'kueche']),
  item('place-setting', 'Gedeck', 'Place setting', 120, 80, SKY, [
    path('M4 4H7V20H10V4H13V20H16V4H19V24Q19 30 14 31V74Q14 77 11.5 77Q9 77 9 74V31Q4 30 4 24Z'),
    circle(60, 40, 36),
    circle(60, 40, 25, { f: 'paper' }),
    path('M104 4C114 8 116 28 114 44H112V74Q112 77 109 77Q106 77 106 74V44H104Z'),
  ], ['gedeck', 'teller', 'besteck', 'mittagessen', 'essen']),
  item('whisk', 'Schneebesen', 'Whisk', 50, 96, GREY, [
    stroke('M25 60C6 44 6 8 25 4C44 8 44 44 25 60M25 60C14 42 15 10 25 4C35 10 36 42 25 60M25 60V4', 2),
    rect(19, 58, 12, 36, { rx: 6 }),
  ], ['schneebesen', 'whisk', 'backen', 'ruehren', 'kueche']),
  item('rolling-pin', 'Nudelholz', 'Rolling pin', 120, 30, PEACH, [
    rect(2, 11, 22, 8, { rx: 4 }),
    rect(96, 11, 22, 8, { rx: 4 }),
    rect(20, 3, 80, 24, { rx: 6 }),
    mark('M30 10H52', 2),
  ], ['nudelholz', 'teigrolle', 'rolling pin', 'backen', 'teig']),
  item('cutting-board', 'Schneidebrett', 'Cutting board', 110, 70, PEACH, [
    path('M10 6H74Q80 6 80 12V24H96Q106 24 106 35Q106 46 96 46H80V58Q80 64 74 64H10Q4 64 4 58V12Q4 6 10 6Z'),
    circle(96, 35, 4, { f: 'paper' }),
    circle(22, 52, 5, { f: 'paper' }),
    circle(36, 54, 5, { f: 'paper' }),
    circle(50, 52, 5, { f: 'paper' }),
    path('M14 32C12 24 16 18 24 18H54V32Z', { f: 'paper' }),
    rect(54, 20, 22, 10, { rx: 3, f: 'line' }),
  ], ['brett', 'schneidebrett', 'messer', 'schneiden', 'kueche']),
  item('ladle', 'Schöpfkelle', 'Ladle', 50, 96, GREY, [
    stroke('M30 66V12Q30 5 24 5Q19 5 19 10', 5),
    path('M6 64H46C46 81 38 92 26 92C14 92 6 81 6 64Z'),
  ], ['kelle', 'schoepfkelle', 'ladle', 'suppe', 'kueche']),
]

export const SHAPES: ShapeDef[] = [...fruit, ...vegetables, ...bakery, ...dishes, ...drinks, ...kitchen]
