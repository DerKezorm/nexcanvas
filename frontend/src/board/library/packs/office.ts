/**
 * Office and money: coins, notes, cards, wallet, safe and till, receipts and invoices, shopping and post, files and
 * folders, the small things on a desk (clip, stapler, punch, stamp), papers to sign and to show, justice and a handshake.
 */
import { BELOW, circle, ellipse, LIGHT, line, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'office', name: { de: 'Büro und Geld', en: 'Office and money' } }

const GOLD = '#fbbf24'
const GREEN = '#4ade80'
const BLUE = '#60a5fa'
const GREY = '#a1a1aa'
const ORANGE = '#fdba74'
const RED = '#f87171'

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

const dark = { f: 'line', s: 'none' } as const
const onPaper = (d: string, w = 2): ShapeElement => stroke(d, w)

/** The euro sign around cx, cy, r the radius of its bow, as ink on the fill. */
const euro = (cx: number, cy: number, r: number, w: number): ShapeElement => {
  const x = cx + r * 0.25
  const dx = r * Math.cos(0.9)
  const dy = r * Math.sin(0.9)
  return mark(`M${x + dx} ${cy - dy}A${r} ${r} 0 1 0 ${x + dx} ${cy + dy}M${cx - r * 1.05} ${cy - r * 0.25}H${cx + r * 0.35}M${cx - r * 1.05} ${cy + r * 0.25}H${cx + r * 0.35}`, w)
}

/** A coin seen from the front: rim, inner ring and the euro. */
const coin = (cx: number, cy: number, r: number): ShapeElement[] => [circle(cx, cy, r), circle(cx, cy, r * 0.76, { f: 'none', s: 'ink', w: 1.4 }), euro(cx, cy, r * 0.4, r > 20 ? 2.6 : 2.2)]

/** Points turned by `deg` degrees around cx, cy and moved by dx, dy. */
const turn = (points: [number, number][], deg: number, cx: number, cy: number, dx = 0, dy = 0): [number, number][] => {
  const a = (deg * Math.PI) / 180
  return points.map(([x, y]) => [cx + dx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + dy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)])
}
/** The same as a closed path. */
const turned = (points: [number, number][], deg: number, cx: number, cy: number, dx = 0, dy = 0) => through(turn(points, deg, cx, cy, dx, dy))

/** A part of the ballpoint pen, drawn upright (tip down) and leaned to write. */
const pen = (points: [number, number][]) => turned(points, 40, 30, 50, 4.5, -8.6)
const penLine = (x1: number, y1: number, x2: number, y2: number) => {
  const [[a, b], [c, d]] = turn([[x1, y1], [x2, y2]], 40, 30, 50, 4.5, -8.6)
  return `M${a.toFixed(1)} ${b.toFixed(1)}L${c.toFixed(1)} ${d.toFixed(1)}`
}

/** A sheet with its top right corner folded. */
const sheet = (x: number, y: number, w: number, h: number, fold: number): ShapeElement[] => [
  path(`M${x} ${y}H${x + w - fold}L${x + w} ${y + fold}V${y + h}H${x}Z`),
  path(`M${x + w - fold} ${y}V${y + fold}H${x + w}Z`, { f: 'soft' }),
]

/** A rectangle with round bites along its edges, like a postage stamp: `n` bites across, as many down as fit. */
const perforated = (x0: number, y0: number, x1: number, y1: number, r: number, n: number) => {
  const step = (x1 - x0) / n
  const down = Math.round((y1 - y0) / step)
  const stepY = (y1 - y0) / down
  let d = `M${x0} ${y0}`
  const bite = (x: number, y: number) => `A${r} ${r} 0 0 0 ${x} ${y}`
  for (let i = 0; i < n; i++) { const c = x0 + step * (i + 0.5); d += `H${c - r}${bite(c + r, y0)}` }
  d += `H${x1}`
  for (let i = 0; i < down; i++) { const c = y0 + stepY * (i + 0.5); d += `V${c - r}${bite(x1, c + r)}` }
  d += `V${y1}`
  for (let i = n - 1; i >= 0; i--) { const c = x0 + step * (i + 0.5); d += `H${c + r}${bite(c - r, y1)}` }
  d += `H${x0}`
  for (let i = down - 1; i >= 0; i--) { const c = y0 + stepY * (i + 0.5); d += `V${c + r}${bite(x0, c - r)}` }
  return d + 'Z'
}

const money: ShapeDef[] = [
  item('coin', 'Münze', 'Coin', 64, 64, GOLD, coin(32, 32, 30), ['muenze', 'geld', 'euro', 'coin', 'money']),
  item('coins', 'Münzen', 'Coins', 90, 66, GOLD, [
    ...[0, 1, 2, 3].map((i) => rect(2, 54 - i * 11, 46, 10, { rx: 5 })),
    ...coin(64, 40, 24),
  ], ['muenzen', 'kleingeld', 'geld', 'coins', 'change']),
  item('banknote', 'Geldschein', 'Banknote', 110, 66, GREEN, [
    rect(12, 2, 96, 48, { rx: 4 }),
    rect(2, 16, 96, 48, { rx: 4 }),
    mark('M10 24H90V56H10Z', 1.2),
    circle(50, 40, 11, { f: 'paper' }),
    mark('M17 33H27M73 47H83', 2.5),
  ], ['geld', 'schein', 'bargeld', 'cash', 'banknote', 'bezahlen']),
  item('cash-bundle', 'Geldbündel', 'Bundle of notes', 100, 70, GREEN, [
    rect(10, 2, 88, 46, { rx: 4 }),
    rect(6, 10, 88, 46, { rx: 4 }),
    rect(2, 20, 88, 48, { rx: 4 }),
    circle(66, 44, 10, { f: 'paper' }),
    rect(28, 18, 16, 52, { f: 'paper' }),
  ], ['buendel', 'bargeld', 'geld', 'cash', 'stack', 'reich']),
  item('wallet', 'Geldbörse', 'Wallet', 96, 74, ORANGE, [
    rect(14, 2, 48, 26, { rx: 3, f: 'paper' }),
    line(24, 12, 40, 12, 2),
    rect(2, 16, 86, 56, { rx: 9 }),
    mark('M2 30H88', 1.4),
    rect(58, 34, 36, 24, { rx: 7 }),
    circle(70, 46, 4, dark),
  ], ['portemonnaie', 'geldbeutel', 'brieftasche', 'wallet', 'purse']),
  item('money-bag', 'Geldsack', 'Money bag', 80, 92, GOLD, [
    path('M28 30L16 8Q28 14 40 4Q52 14 64 8L52 30Z'),
    path('M27 31C10 42 2 56 3 70C4 84 18 90 40 90C62 90 76 84 77 70C78 56 70 42 53 31Z'),
    rect(22, 26, 36, 8, { rx: 4, ...dark }),
    euro(40, 62, 13, 4),
  ], ['geldsack', 'sack', 'vermoegen', 'money', 'bag', 'reich']),
  item('safe', 'Tresor', 'Safe', 84, 86, GREY, [
    rect(10, 74, 14, 10, { rx: 2, ...dark }),
    rect(60, 74, 14, 10, { rx: 2, ...dark }),
    rect(2, 2, 80, 74, { rx: 6 }),
    rect(10, 10, 64, 58, { rx: 4, f: 'none', s: 'ink', w: 1.6 }),
    rect(4, 20, 6, 10, { rx: 2, ...dark }),
    rect(4, 48, 6, 10, { rx: 2, ...dark }),
    circle(36, 39, 14, { f: 'paper' }),
    circle(36, 39, 4, dark),
    onPaper('M36 25V30M36 48V53M22 39H27M45 39H50', 2),
    line(62, 28, 62, 50, 4.5),
  ], ['tresor', 'safe', 'geldschrank', 'sicher', 'sparen']),
  item('payment-card', 'Bezahlkarte', 'Payment card', 100, 66, BLUE, [
    rect(2, 2, 96, 62, { rx: 7 }),
    rect(12, 16, 20, 15, { rx: 3, f: 'paper' }),
    onPaper('M12 23.5H32M22 16V31', 1.2),
    mark('M74 14A8 8 0 0 1 74 28M80 10A13 13 0 0 1 80 32', 2),
    mark('M12 44H26M32 44H46M52 44H66M72 44H86', 3),
    mark('M12 54H44', 2),
  ], ['karte', 'kreditkarte', 'bankkarte', 'kartenzahlung', 'card', 'payment']),
  item('piggy-bank', 'Sparschwein', 'Piggy bank', 100, 84, '#f472b6', [
    circle(45, 10, 8, { f: 'paper' }),
    rect(22, 60, 13, 22, { rx: 3 }),
    rect(58, 60, 13, 22, { rx: 3 }),
    path('M56 22L66 4L78 24Z'),
    stroke('M12 40Q2 38 4 31Q7 25 12 31', 2.2),
    ellipse(48, 44, 38, 28),
    rect(36, 14, 18, 5, { rx: 2, ...dark }),
    ellipse(88, 46, 8, 10),
    circle(86, 43, 1.8, dark),
    circle(90, 49, 1.8, dark),
    circle(70, 34, 3, dark),
  ], ['sparschwein', 'sparen', 'geld', 'piggy', 'savings']),
  item('gold-bars', 'Goldbarren', 'Gold bars', 100, 70, GOLD, [
    path('M2 68L10 44H46L54 68Z'),
    path('M46 68L54 44H90L98 68Z'),
    path('M26 44L34 20H70L78 44Z'),
    mark('M18 52H38M62 52H82M42 28H62', 2),
  ], ['gold', 'barren', 'vermoegen', 'wert', 'gold bars', 'reserve']),
  item('cheque', 'Scheck', 'Cheque', 130, 62, LIGHT, [
    rect(2, 2, 126, 58, { rx: 4 }),
    mark('M12 16H64M12 32H120', 2),
    rect(86, 10, 34, 14, { rx: 2, f: 'paper' }),
    mark('M66 50H120', 1.4),
    stroke('M72 46C76 36 81 36 81 42C81 48 87 36 91 40S99 46 104 38', 2),
  ], ['scheck', 'check', 'cheque', 'zahlung', 'unterschrift']),
  item('atm', 'Geldautomat', 'Cash machine', 80, 92, GREY, [
    rect(2, 2, 76, 84, { rx: 6 }),
    rect(12, 10, 56, 28, { rx: 3, f: 'paper' }),
    rect(12, 46, 32, 18, { rx: 2, f: 'paper' }),
    onPaper('M22.7 46V64M33.3 46V64M12 55H44', 1.2),
    rect(52, 48, 16, 4, { rx: 2, ...dark }),
    rect(14, 70, 52, 5, { rx: 2.5, ...dark }),
    rect(22, 72, 36, 18, { rx: 2, f: 'paper' }),
    circle(40, 81, 4, { f: 'none', s: 'line', w: 1.4 }),
  ], ['geldautomat', 'bankautomat', 'atm', 'abheben', 'bargeld']),
  item('card-terminal', 'Kartenterminal', 'Card terminal', 60, 96, GREY, [
    rect(12, 2, 36, 30, { rx: 3, f: 'paper' }),
    rect(18, 8, 10, 8, { rx: 1.5, f: 'none', s: 'line', w: 1.4 }),
    rect(2, 22, 56, 72, { rx: 8 }),
    rect(10, 30, 40, 18, { rx: 2, f: 'paper' }),
    rect(10, 54, 40, 32, { rx: 2, f: 'paper' }),
    onPaper('M23.3 54V86M36.7 54V86M10 64.7H50M10 75.3H50', 1.2),
  ], ['terminal', 'kartenzahlung', 'bezahlen', 'pos', 'card reader']),
  item('cash-register', 'Kasse', 'Cash register', 100, 86, LIGHT, [
    rect(14, 10, 22, 24, { f: 'paper' }),
    onPaper('M19 16H31M19 22H28', 1.4),
    line(76, 16, 76, 30, 3),
    rect(58, 2, 36, 16, { rx: 3, f: 'paper' }),
    path('M10 28H90L96 64H4Z'),
    rect(20, 36, 44, 20, { rx: 2, f: 'paper' }),
    onPaper('M31 36V56M42 36V56M53 36V56M20 46H64', 1.2),
    rect(70, 38, 14, 14, { rx: 2, f: 'paper' }),
    rect(2, 64, 96, 20, { rx: 3 }),
    mark('M38 74H62', 3),
  ], ['kasse', 'registrierkasse', 'laden', 'verkauf', 'till', 'register']),
  item('receipt', 'Kassenbon', 'Receipt', 56, 88, '#fde68a', [
    path('M4 2H52V80L46 86L40 80L34 86L28 80L22 86L16 80L10 86L4 80Z'),
    mark('M12 14H44M12 26H36M12 36H40M12 46H30', 2),
    mark('M12 56H44', 1.4, true),
    mark('M12 68H44', 3.5),
  ], ['bon', 'beleg', 'quittung', 'kassenzettel', 'receipt']),
  item('invoice', 'Rechnung', 'Invoice', 70, 90, LIGHT, [
    ...sheet(2, 2, 66, 86, 16),
    mark('M12 16H32', 3),
    mark('M12 36H58M12 46H58M12 56H58M44 30V60', 1.4),
    rect(30, 68, 28, 12, { rx: 2, f: 'paper' }),
  ], ['rechnung', 'invoice', 'bill', 'forderung', 'betrag']),
]

const shopping: ShapeDef[] = [
  item('percent', 'Rabatt', 'Discount', 70, 70, RED, [
    path(through(starPoints(16, 35, 35, 34, 29))),
    stroke('M47 21L23 49', 4.5),
    circle(25, 24, 6, { f: 'none', s: 'paper', w: 4 }),
    circle(45, 46, 6, { f: 'none', s: 'paper', w: 4 }),
  ], ['prozent', 'rabatt', 'angebot', 'sale', 'percent', 'discount']),
  item('voucher', 'Gutschein', 'Voucher', 120, 64, '#f472b6', [
    path('M2 2H118V24A8 8 0 0 0 118 40V62H2V40A8 8 0 0 0 2 24Z'),
    mark('M86 6V58', 1.6, true),
    path(through(starPoints(5, 102, 33, 11, 4.6)), { f: 'paper', w: 1.6 }),
    mark('M16 20H66M16 32H56', 3),
    mark('M16 46H44', 2),
  ], ['gutschein', 'coupon', 'voucher', 'geschenk', 'einloesen']),
  item('investment', 'Geldanlage', 'Investment', 70, 86, GREEN, [
    stroke('M35 56V26', 3),
    path('M35 36C24 38 12 30 10 16C24 14 34 22 35 36Z'),
    path('M35 30C37 16 48 6 62 6C62 20 50 30 35 30Z'),
    mark('M35 34L20 22M35 28L52 14', 1.4),
    ...[0, 1, 2].map((i) => rect(8, 74 - i * 11, 54, 10, { rx: 5 })),
  ], ['anlage', 'wachstum', 'zinsen', 'investieren', 'growth', 'invest']),
  item('shopping-cart', 'Einkaufswagen', 'Shopping cart', 100, 84, BLUE, [
    stroke('M2 6H14L26 60H86', 3.5),
    path('M18 18H96L87 48H25Z'),
    mark('M38 18L41 48M57 18V48M76 18L73 48M21.5 33H91.5', 1.6),
    circle(32, 74, 7, dark),
    circle(80, 74, 7, dark),
  ], ['einkaufswagen', 'einkaufen', 'warenkorb', 'cart', 'shopping', 'shop']),
  item('shopping-bag', 'Einkaufstasche', 'Shopping bag', 76, 90, '#fb923c', [
    stroke('M24 34V22A14 14 0 0 1 52 22V34', 3),
    path('M8 28H68L74 88H2Z'),
    circle(24, 38, 3, dark),
    circle(52, 38, 3, dark),
  ], ['tasche', 'einkaufen', 'tuete', 'bag', 'shopping']),
  item('package', 'Paket', 'Parcel', 96, 84, ORANGE, [
    path('M74 22L94 4V64L74 82Z'),
    path('M2 22L22 4H94L74 22Z'),
    rect(2, 22, 72, 60),
    path('M30 22L50 4H62L42 22Z', { f: 'paper', w: 1.6 }),
    rect(30, 22, 12, 24, { f: 'paper', w: 1.6 }),
    mark('M50 64H66M50 72H60', 2.5),
  ], ['paket', 'karton', 'lieferung', 'versand', 'parcel', 'package']),
  item('letter', 'Brief', 'Letter', 90, 74, LIGHT, [
    rect(2, 24, 86, 48, { rx: 4 }),
    rect(14, 2, 62, 50, { rx: 2, f: 'paper' }),
    onPaper('M24 14H50M24 24H66M24 32H66M24 40H58', 2),
    path('M2 34L45 58L88 34V68Q88 72 84 72H6Q2 72 2 68Z'),
    mark('M3 71L36 52M87 71L54 52', 1.6),
  ], ['brief', 'umschlag', 'post', 'letter', 'envelope', 'mail']),
  item('postage-stamp', 'Briefmarke', 'Postage stamp', 60, 72, RED, [
    path(perforated(2, 2, 58, 70, 3, 6)),
    rect(10, 10, 40, 52, { f: 'paper' }),
    path('M12 60L25 38L33 48L39 42L48 60Z'),
    circle(39, 23, 5),
  ], ['briefmarke', 'marke', 'porto', 'post', 'stamp']),
  item('briefcase', 'Aktentasche', 'Briefcase', 100, 78, ORANGE, [
    stroke('M36 16V9Q36 4 42 4H58Q64 4 64 9V16', 3.5),
    rect(2, 16, 96, 60, { rx: 8 }),
    mark('M2 40Q50 52 98 40', 2),
    rect(43, 38, 14, 14, { rx: 2, f: 'paper' }),
  ], ['aktentasche', 'tasche', 'arbeit', 'job', 'business', 'briefcase']),
  item('binder', 'Aktenordner', 'Lever arch file', 56, 92, BLUE, [
    rect(2, 2, 52, 88, { rx: 3 }),
    rect(10, 12, 36, 34, { rx: 2, f: 'paper' }),
    onPaper('M16 22H40M16 30H40M16 38H32', 2),
    circle(28, 70, 8, { f: 'paper' }),
  ], ['ordner', 'aktenordner', 'ablage', 'akte', 'binder', 'file']),
  item('hanging-file', 'Hängeregister', 'Hanging file', 100, 80, GREEN, [
    rect(20, 6, 40, 16, { rx: 1, f: 'paper' }),
    rect(58, 2, 28, 20, { rx: 2 }),
    rect(62, 6, 20, 8, { rx: 1, f: 'paper' }),
    rect(12, 18, 76, 60, { rx: 2 }),
    mark('M12 30H88', 1.4),
    stroke('M2 28Q2 18 10 18H90Q98 18 98 28', 3.5),
  ], ['haengeregister', 'register', 'mappe', 'ablage', 'hanging file', 'folder']),
  item('archive-box', 'Archivkarton', 'Archive box', 90, 72, ORANGE, [
    rect(6, 16, 78, 54, { rx: 3 }),
    rect(2, 4, 86, 16, { rx: 3 }),
    rect(34, 25, 22, 7, { rx: 3.5, ...dark }),
    rect(24, 40, 42, 22, { rx: 2, f: 'paper' }),
    onPaper('M32 48H58M32 55H50', 2),
  ], ['archiv', 'karton', 'kiste', 'aufbewahren', 'archive', 'box']),
  item('inbox-tray', 'Ablagekorb', 'Letter tray', 100, 64, '#a78bfa', [
    rect(18, 2, 66, 36, { rx: 2, f: 'paper' }),
    rect(12, 10, 70, 34, { rx: 2, f: 'paper' }),
    onPaper('M22 20H52M22 28H70', 2),
    path('M2 30H98L92 62H8Z'),
    mark('M14 42H86', 1.6),
  ], ['ablage', 'eingang', 'korb', 'posteingang', 'inbox', 'tray']),
  item('stamp', 'Stempel', 'Rubber stamp', 70, 86, RED, [
    path('M29 24.4A12 12 0 0 0 41 24.4V44H29Z'),
    circle(35, 14, 12),
    path('M10 44H60Q64 44 64 48V60H6V48Q6 44 10 44Z'),
    rect(2, 60, 66, 10, { rx: 2, ...dark }),
    line(10, 82, 60, 82, 3),
  ], ['stempel', 'genehmigt', 'freigabe', 'stamp', 'approved']),
  item('paperclip', 'Büroklammer', 'Paper clip', 48, 92, 'none', [
    stroke('M18 30V64A6 6 0 0 0 30 64V16A12 12 0 0 0 6 16V72A18 18 0 0 0 42 72V28', 4),
  ], ['klammer', 'bueroklammer', 'anhang', 'attachment', 'clip']),
]

const desk: ShapeDef[] = [
  item('stapler', 'Hefter', 'Stapler', 104, 56, RED, [
    rect(2, 42, 100, 12, { rx: 5 }),
    rect(80, 36, 16, 8, { rx: 2, ...dark }),
    path('M6 34C6 18 14 8 28 8H90C98 8 102 14 100 22L96 36H6Z'),
    mark('M22 20H90', 1.6),
    circle(16, 38, 6, { f: 'paper' }),
  ], ['hefter', 'tacker', 'heften', 'klammern', 'stapler']),
  item('hole-punch', 'Locher', 'Hole punch', 100, 66, GREY, [
    rect(16, 34, 18, 22, { rx: 2 }),
    rect(66, 34, 18, 22, { rx: 2 }),
    rect(4, 46, 92, 4, { f: 'paper', w: 1.4 }),
    path('M6 30Q6 6 30 6H70Q94 6 94 30Z'),
    mark('M22 20H78', 3),
    rect(8, 28, 84, 10, { rx: 3 }),
    rect(2, 54, 96, 10, { rx: 4 }),
  ], ['locher', 'lochen', 'loecher', 'punch', 'buero']),
  item('clipboard', 'Klemmbrett', 'Clipboard', 70, 92, ORANGE, [
    rect(2, 8, 66, 82, { rx: 6 }),
    rect(10, 18, 50, 64, { f: 'paper' }),
    onPaper('M18 34H52M18 46H52M18 58H52M18 70H40', 2),
    path('M22 4Q22 2 24 2H46Q48 2 48 4V8H54Q56 8 56 10V20H14V10Q14 8 16 8H22Z', dark),
    circle(35, 8, 3, { f: 'paper', s: 'none' }),
  ], ['klemmbrett', 'protokoll', 'formular', 'liste', 'clipboard']),
  item('business-card', 'Visitenkarte', 'Business card', 110, 66, LIGHT, [
    rect(2, 2, 106, 62, { rx: 5 }),
    rect(12, 12, 28, 32, { rx: 3, f: 'paper' }),
    circle(26, 24, 6, { f: 'line', s: 'none' }),
    path('M16 44C16 36 20 32 26 32C32 32 36 36 36 44Z', { f: 'line', s: 'none' }),
    mark('M50 20H96', 3.5),
    mark('M50 32H86M14 54H96', 2),
  ], ['visitenkarte', 'kontakt', 'karte', 'business card', 'contact']),
  item('name-badge', 'Namensschild', 'Name badge', 70, 92, BLUE, [
    stroke('M14 2L31 26M56 2L39 26', 3),
    rect(29, 22, 12, 10, { rx: 2, ...dark }),
    rect(4, 28, 62, 62, { rx: 6 }),
    rect(26, 34, 18, 5, { rx: 2.5, f: 'paper' }),
    rect(12, 46, 46, 36, { rx: 3, f: 'paper' }),
    circle(25, 59, 6, { f: 'line', s: 'none' }),
    path('M15 76C15 70 19 67 25 67C31 67 35 70 35 76Z', { f: 'line', s: 'none' }),
    onPaper('M40 58H52M40 68H50', 2),
  ], ['namensschild', 'ausweis', 'badge', 'besucher', 'name tag']),
  item('contract', 'Vertrag', 'Contract', 82, 92, '#fde68a', [
    ...sheet(2, 2, 66, 88, 16),
    mark('M12 16H36', 3),
    mark('M12 30H58M12 40H58M12 50H46', 1.6),
    mark('M10 80H46', 1.4),
    stroke('M12 76C15 64 20 63 20 70S25 79 29 70S37 64 38 73Q41 77 48 70', 2),
    path(through([[50, 82], [59.1, 76.3], [79.2, 48.9], [72.8, 44.1], [52.7, 71.5]]), { f: 'paper' }),
    line(66.2, 66.7, 59.8, 61.9, 1.6),
  ], ['vertrag', 'unterschrift', 'unterschreiben', 'contract', 'signature', 'vereinbarung']),
  item('report', 'Bericht', 'Report', 72, 92, LIGHT, [
    ...sheet(2, 2, 68, 88, 16),
    mark('M12 16H36', 3),
    mark('M12 26H44', 1.6),
    rect(10, 38, 52, 42, { rx: 2, f: 'paper' }),
    rect(17, 62, 8, 12, { rx: 1 }),
    rect(29, 54, 8, 20, { rx: 1 }),
    rect(41, 58, 8, 16, { rx: 1 }),
    stroke('M16 54L28 46L40 50L56 42', 2),
  ], ['bericht', 'auswertung', 'statistik', 'report', 'analyse', 'zahlen']),
  item('ballpoint-pen', 'Kugelschreiber', 'Ballpoint pen', 72, 82, BLUE, [
    path(pen([[26, 2], [34, 2], [34, 12], [26, 12]])),
    path(pen([[23, 62], [37, 62], [37, 82], [23, 82]]), { f: 'paper' }),
    stroke(penLine(23, 69, 37, 69) + penLine(23, 75, 37, 75), 1.4),
    path(pen([[23, 82], [37, 82], [31.5, 95], [28.5, 95]])),
    path(pen([[28.5, 95], [31.5, 95], [30, 100]]), dark),
    path(pen([[22, 10], [38, 10], [38, 62], [22, 62]])),
    path(pen([[36, 12], [44, 14], [44, 46], [41, 48], [38, 46], [38, 18], [36, 18]]), { f: 'paper' }),
  ], ['kuli', 'kugelschreiber', 'unterschreiben', 'schreiben', 'pen', 'ballpoint']),
  item('shredder', 'Aktenvernichter', 'Shredder', 80, 92, GREY, [
    rect(18, 2, 44, 30, { rx: 1, f: 'paper' }),
    onPaper('M26 12H54M26 20H48', 2),
    rect(8, 46, 64, 44, { rx: 3 }),
    ...[0, 1, 2, 3, 4].map((i) => rect(21 + i * 8, 44, 5, 16 + (i % 2) * 6, { f: 'paper', w: 1.4 })),
    rect(2, 26, 76, 20, { rx: 4 }),
    rect(16, 33, 48, 5, { rx: 2.5, ...dark }),
  ], ['aktenvernichter', 'schredder', 'datenschutz', 'vernichten', 'shredder']),
  item('scale', 'Waage', 'Scales of justice', 100, 90, GOLD, [
    stroke('M50 10V80', 3.5),
    stroke('M12 20L3 52M12 20L21 52M88 20L79 52M88 20L97 52', 1.4),
    stroke('M10 20H90', 3.5),
    circle(50, 10, 6),
    path('M1 52H23Q21 64 12 64Q3 64 1 52Z'),
    path('M77 52H99Q97 64 88 64Q79 64 77 52Z'),
    path('M28 88Q28 78 50 78Q72 78 72 88Z'),
  ], ['waage', 'recht', 'justiz', 'gerecht', 'gesetz', 'justice', 'law']),
  item('gavel', 'Richterhammer', 'Gavel', 76, 82, ORANGE, [
    rect(8, 62, 44, 10, { rx: 3 }),
    rect(2, 70, 56, 10, { rx: 3 }),
    path(turned([[30, 35], [38, 35], [38, 78], [30, 78]], -40, 34, 26)),
    path(turned([[12, 17], [56, 17], [56, 35], [12, 35]], -40, 34, 26)),
    path(turned([[10, 14], [18, 14], [18, 38], [10, 38]], -40, 34, 26)),
    path(turned([[50, 14], [58, 14], [58, 38], [50, 38]], -40, 34, 26)),
  ], ['hammer', 'richter', 'gericht', 'urteil', 'auktion', 'gavel']),
  item('handshake', 'Handschlag', 'Handshake', 110, 72, ORANGE, [
    path('M94 14H68Q60 14 54 20L42 30Q38 36 44 40L52 44H94Z'),
    path('M16 28H48Q56 28 62 34L80 46Q84 50 80 54Q78 60 72 58Q70 64 63 62Q61 67 54 65Q52 69 45 66L36 62H16Z'),
    mark('M72 58L76 52M63 62L68 54M54 65L60 56', 2),
    path('M74 18Q60 12 48 24Q46 30 52 31L70 30Z'),
    rect(2, 22, 14, 46, { rx: 3, f: 'paper' }),
    rect(94, 6, 14, 44, { rx: 3, f: 'paper' }),
  ], ['handschlag', 'deal', 'einigung', 'partner', 'vertrag', 'handshake']),
  item('key', 'Schlüssel', 'Key', 100, 50, GOLD, [
    path('M38 18H92L98 25L92 32H86L82 37L77 32L72 37L67 32H38Z'),
    rect(2, 4, 40, 42, { rx: 12 }),
    circle(16, 25, 6, { f: 'paper' }),
  ], ['schluessel', 'zugang', 'schloss', 'key', 'access']),
  item('pushpin', 'Pinnnadel', 'Push pin', 50, 84, RED, [
    stroke('M25 44V82', 2.5),
    path('M17 10H33L36 32H14Z'),
    rect(11, 2, 28, 10, { rx: 4 }),
    path('M4 44Q4 32 16 32H34Q46 32 46 44Z'),
  ], ['pinnnadel', 'reisszwecke', 'pin', 'anheften', 'pushpin']),
]

export const SHAPES: ShapeDef[] = [...money, ...shopping, ...desk]
