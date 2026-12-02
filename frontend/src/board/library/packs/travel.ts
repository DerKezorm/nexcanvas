/**
 * Transport and travel: road vehicles, two-wheelers, trains, aircraft and boats (all from the side, facing right),
 * traffic lights and general road signs, fuel and charging, and the things a trip needs (luggage, map, passport).
 */
import { BELOW, circle, mark, path, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'travel', name: { de: 'Verkehr und Reisen', en: 'Transport and travel' } }

const RED = '#f87171'
const BLUE = '#60a5fa'
const LIGHTBLUE = '#93c5fd'
const YELLOW = '#fbbf24'
const ORANGE = '#fb923c'
const GREEN = '#4ade80'
const GREY = '#a1a1aa'

/** A thing of fixed proportions, words below. */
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

/** A wheel: dark tyre, paper hub at 0.4 of the radius (the same on every vehicle). */
const wheel = (cx: number, cy: number, r: number): ShapeElement[] => [circle(cx, cy, r, { f: 'line' }), circle(cx, cy, Math.round(r * 4) / 10, { f: 'paper' })]
/** A coloured tube: dark line with the fill inside (a bicycle frame, a handle). */
const tube = (d: string, outer = 6, inner = 3.2): ShapeElement[] => [path(d, { f: 'none', s: 'line', w: outer }), path(d, { f: 'none', s: 'fill', w: inner })]
const glass = (d: string) => path(d, { f: 'paper' })
/** A post under a road sign, from y to the ground. */
const post = (x: number, y: number, ground: number) => rect(x - 3, y, 6, ground - y, { f: 'paper' })
const onPaper = (d: string, w: number): ShapeElement => path(d, { f: 'none', s: 'paper', w })
/** An octagon with flat sides at top and bottom. */
const octagon = (cx: number, cy: number, r: number) => through(Array.from({ length: 8 }, (_, i) => {
  const t = ((-90 + 22.5 + i * 45) * Math.PI) / 180
  return [cx + Math.cos(t) * r, cy + Math.sin(t) * r] as [number, number]
}))
const dark = (d: string) => path(d, { f: 'line', s: 'none' })

/** Turns a path of absolute M, L, C, Q and Z (no H, V, A) by `deg` degrees around cx, cy. */
const turn = (d: string, deg: number, cx: number, cy: number): string => {
  const a = (deg * Math.PI) / 180
  const r1 = (n: number) => Math.round(n * 10) / 10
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

/** A ring segment from angle a to b (degrees, 0 = right, clockwise) between radius r1 and r2. */
const ringPart = (cx: number, cy: number, r1: number, r2: number, a: number, b: number, look: Parameters<typeof path>[1] = {}) => {
  const at = (deg: number, r: number) => {
    const t = (deg * Math.PI) / 180
    return `${Math.round((cx + Math.cos(t) * r) * 10) / 10} ${Math.round((cy + Math.sin(t) * r) * 10) / 10}`
  }
  return path(`M${at(a, r2)}A${r2} ${r2} 0 0 1 ${at(b, r2)}L${at(b, r1)}A${r1} ${r1} 0 0 0 ${at(a, r1)}Z`, look)
}

/** The small car all cars share, its roof at y = top, wheels on the ground at top + 64. */
const car = (top: number): ShapeElement[] => {
  const y = (n: number) => n + top
  return [
    path(`M4 ${y(44)}V${y(29)}Q4 ${y(22)} 11 ${y(21)}L22 ${y(19)}L32 ${y(3)}Q35 ${y(0)} 40 ${y(0)}H64Q69 ${y(0)} 73 ${y(4)}L86 ${y(19)}L102 ${y(21)}Q108 ${y(23)} 108 ${y(30)}V${y(44)}Z`),
    glass(`M36 ${y(5)}H51V${y(18)}H28Z`),
    glass(`M56 ${y(5)}H66Q69 ${y(5)} 71 ${y(7)}L80 ${y(18)}H56Z`),
    mark(`M53 ${y(22)}V${y(40)}`, 1.5),
    rect(100, y(25), 8, 5, { rx: 2, f: 'paper', w: 1.2 }),
    ...wheel(28, y(45), 11),
    ...wheel(86, y(45), 11),
  ]
}

const vehicles: ShapeDef[] = [
  item('car', 'Auto', 'Car', 112, 62, RED, ['auto', 'pkw', 'fahren', 'car', 'wagen'], car(4)),
  item('van', 'Lieferwagen', 'Van', 120, 74, LIGHTBLUE, ['lieferwagen', 'transporter', 'van', 'lieferung', 'delivery'], [
    path('M4 60V12Q4 6 10 6H80Q86 6 89 11L100 30L110 33Q116 35 116 42V60Z'),
    glass('M74 12H84Q87 12 88.5 15L96 29H74Z'),
    mark('M66 10V56M4 44H66', 1.5),
    rect(108, 36, 8, 5, { rx: 2, f: 'paper', w: 1.2 }),
    ...wheel(26, 61, 11),
    ...wheel(94, 61, 11),
  ]),
  item('truck', 'Lkw', 'Truck', 140, 80, ORANGE, ['lkw', 'laster', 'truck', 'spedition', 'fracht'], [
    rect(2, 58, 134, 8, { rx: 2, f: 'line' }),
    rect(2, 4, 94, 56, { rx: 3 }),
    path('M100 62V24Q100 18 106 18H120Q125 18 127 22L134 38Q138 40 138 46V62Z'),
    glass('M106 24H119Q122 24 123 27L128 38H106Z'),
    ...wheel(22, 67, 11),
    ...wheel(46, 67, 11),
    ...wheel(118, 67, 11),
  ]),
  item('fire-truck', 'Feuerwehrauto', 'Fire truck', 140, 80, RED, ['feuerwehr', 'feuer', 'loeschen', 'fire truck', 'notruf'], [
    path('M2 66V30Q2 26 6 26H96V16Q96 10 102 10H118Q123 10 126 15L134 34Q138 36 138 42V66Z'),
    glass('M102 16H117Q120 16 121 19L127 33H102Z'),
    rect(104, 4, 12, 6, { rx: 2, f: 'paper', w: 1.5 }),
    stroke('M14 20V26M80 20V26', 3),
    rect(6, 12, 84, 8, { f: 'paper', w: 1.5 }),
    stroke('M16 12V20M26 12V20M36 12V20M46 12V20M56 12V20M66 12V20M76 12V20', 1.5),
    mark('M32 34V60M62 34V60', 1.5),
    ...wheel(24, 67, 11),
    ...wheel(116, 67, 11),
  ]),
  item('ambulance', 'Krankenwagen', 'Ambulance', 124, 76, RED, ['krankenwagen', 'rettung', 'notarzt', 'ambulance', 'notruf'], [
    path('M4 62V12Q4 6 10 6H84V20H96Q101 20 104 24L112 36Q120 38 120 46V62Z', { f: 'paper' }),
    rect(40, 0, 14, 6, { rx: 2 }),
    glass('M88 26H96Q99 26 100.5 28.5L105 36H88Z'),
    rect(4, 44, 116, 7, { s: 'none' }),
    stroke('M4 44H120M4 51H120', 1.5),
    path('M37 14H47V22H55V32H47V40H37V32H29V22H37Z'),
    ...wheel(28, 63, 11),
    ...wheel(98, 63, 11),
  ]),
  item('police-car', 'Polizeiauto', 'Police car', 112, 70, BLUE, ['polizei', 'streife', 'police', 'notruf', 'blaulicht'], [
    rect(41, 4, 22, 8, { rx: 3, f: 'paper' }),
    ...car(12),
    rect(4, 42, 104, 6, { f: 'paper', w: 1.2 }),
    stroke('M41 8H63', 1.5),
  ]),
  item('taxi', 'Taxi', 'Taxi', 112, 70, '#fde047', ['taxi', 'cab', 'fahrdienst', 'fahrt'], [path('M44 12L47 4H59L62 12Z', { f: 'paper' }), ...car(12), mark('M6 40H50M56 40H104', 2, true)]),
  item('bus', 'Bus', 'Bus', 140, 76, YELLOW, ['bus', 'linienbus', 'oepnv', 'haltestelle', 'public transport'], [
    rect(2, 4, 136, 58, { rx: 8 }),
    glass('M10 12H30V32H10Z'),
    glass('M36 12H56V32H36Z'),
    glass('M62 12H82V32H62Z'),
    rect(88, 12, 16, 46, { rx: 2, f: 'paper' }),
    stroke('M96 12V58', 1.5),
    glass('M110 12H128Q132 12 132 16V36H110Z'),
    mark('M2 42H88M104 42H138', 1.5),
    ...wheel(30, 63, 11),
    ...wheel(120, 63, 11),
  ]),
  item('camper', 'Wohnmobil', 'Camper van', 128, 78, '#fdba74', ['wohnmobil', 'camper', 'camping', 'urlaub', 'reisemobil'], [
    path('M4 62V10Q4 4 10 4H112Q118 4 118 10V18Q118 22 114 22H106L114 34Q124 36 124 44V62Z'),
    glass('M96 26H104L110 35H96Z'),
    glass('M14 14H38V30H14Z'),
    glass('M62 14H84V30H62Z'),
    rect(44, 16, 13, 40, { rx: 2, f: 'paper' }),
    mark('M4 40H44M57 40H124', 2),
    ...wheel(26, 65, 11),
    ...wheel(104, 65, 11),
  ]),
  item('tractor', 'Traktor', 'Tractor', 110, 90, GREEN, ['traktor', 'trecker', 'landwirtschaft', 'tractor', 'bauernhof'], [
    rect(80, 22, 6, 24, { rx: 1, f: 'line' }),
    path('M18 62V14Q18 8 24 8H54Q58 8 58 12V40H98Q104 40 104 46V66H18Z'),
    glass('M25 15H51V38H25Z'),
    ...wheel(32, 64, 24),
    ...wheel(88, 74, 14),
  ]),
  item('bicycle', 'Fahrrad', 'Bicycle', 112, 72, RED, ['fahrrad', 'rad', 'bike', 'radfahren', 'velo'], [
    circle(24, 48, 21, { f: 'none', w: 3 }),
    circle(88, 48, 21, { f: 'none', w: 3 }),
    ...tube('M24 48L44 22L56 48ZM56 48L78 22H44M78 22L88 48'),
    stroke('M42 16L44 22M76 12L78 22', 3),
    stroke('M34 15H50M70 11H84', 4),
    circle(56, 48, 5, { f: 'line', s: 'none' }),
  ]),
  item('kick-scooter', 'Tretroller', 'Kick scooter', 90, 84, BLUE, ['roller', 'tretroller', 'scooter', 'e-scooter', 'kickboard'], [
    ...tube('M76 72L66 8'),
    stroke('M56 8H76', 5),
    rect(10, 60, 62, 8, { rx: 4 }),
    ...wheel(16, 73, 9),
    ...wheel(76, 73, 9),
  ]),
  item('moped', 'Motorroller', 'Moped', 110, 78, '#2dd4bf', ['roller', 'motorroller', 'moped', 'vespa', 'stadt'], [
    stroke('M80 16L84 6M72 8H90', 3),
    path('M6 58C6 44 14 38 26 38H50Q56 38 56 44V50H72L78 16H86L88 30Q98 42 98 58Z'),
    path('M14 38Q14 30 22 30H46Q52 30 52 36V38Z', { f: 'line' }),
    circle(91, 34, 3, { f: 'paper', w: 1.5 }),
    ...wheel(26, 64, 12),
    ...wheel(90, 64, 12),
  ]),
  item('motorcycle', 'Motorrad', 'Motorcycle', 116, 74, RED, ['motorrad', 'bike', 'motorcycle', 'krad', 'biker'], [
    stroke('M22 58L50 50', 4),
    stroke('M94 58L80 18M80 18L70 12', 4),
    rect(12, 44, 34, 6, { rx: 3, f: 'soft' }),
    rect(46, 34, 22, 18, { rx: 4, f: 'soft' }),
    path('M6 28L22 24H50Q56 16 66 16H76Q82 16 82 22L78 32Q74 38 66 38H24L12 36Q6 34 6 28Z'),
    path('M20 24Q22 18 30 18H48L50 24Z', { f: 'line' }),
    circle(87, 30, 4, { f: 'paper', w: 1.5 }),
    ...wheel(22, 58, 14),
    ...wheel(94, 58, 14),
  ]),
]

const railAirWater: ShapeDef[] = [
  item('tram', 'Straßenbahn', 'Tram', 140, 84, RED, ['strassenbahn', 'tram', 'bahn', 'oepnv', 'stadtbahn'], [
    stroke('M0 3H140', 1.5),
    stroke('M60 18L72 9L62 3', 2.5),
    rect(56, 14, 22, 4, { rx: 1, f: 'line' }),
    path('M2 70V24Q2 18 8 18H124Q131 18 134 25L138 40V70Z'),
    glass('M8 26H28V44H8Z'),
    rect(32, 26, 13, 40, { rx: 1, f: 'paper' }),
    glass('M49 26H69V44H49Z'),
    glass('M73 26H93V44H73Z'),
    rect(97, 26, 13, 40, { rx: 1, f: 'paper' }),
    glass('M114 26H127Q130 26 131 29L134 44H114Z'),
    mark('M2 54H32M45 54H97M110 54H138', 2),
    ...wheel(20, 73, 6),
    ...wheel(122, 73, 6),
    stroke('M0 81H140', 2.5),
  ]),
  item('train', 'Zug', 'Train', 140, 80, BLUE, ['zug', 'bahn', 'eisenbahn', 'train', 'schnellzug', 'ice'], [
    path('M2 66V22Q2 16 8 16H98Q116 16 128 30L137 46Q139 54 134 58Q130 66 122 66Z'),
    glass('M8 24H22V36H8Z'),
    glass('M27 24H41V36H27Z'),
    glass('M46 24H60V36H46Z'),
    glass('M65 24H79V36H65Z'),
    glass('M102 23Q114 25 122 36H102Z'),
    rect(84, 22, 12, 40, { rx: 2, f: 'paper' }),
    mark('M2 48H84M96 48H136', 2.5),
    ...wheel(18, 70, 6),
    ...wheel(34, 70, 6),
    ...wheel(100, 70, 6),
    ...wheel(116, 70, 6),
    stroke('M0 77H140', 2.5),
  ]),
  item('subway', 'U-Bahn', 'Subway', 100, 96, BLUE, ['u-bahn', 'metro', 'subway', 'tunnel', 'underground'], [
    path('M2 94V50A48 48 0 0 1 98 50V94Z', { f: 'soft' }),
    rect(22, 22, 56, 64, { rx: 12 }),
    glass('M30 32H70V54H30Z'),
    rect(40, 26, 20, 4, { rx: 1, f: 'line', s: 'none' }),
    circle(33, 68, 4, { f: 'paper', w: 1.5 }),
    circle(67, 68, 4, { f: 'paper', w: 1.5 }),
    rect(28, 86, 44, 6, { rx: 2, f: 'line' }),
    stroke('M2 94H98', 2.5),
  ]),
  item('steam-train', 'Dampflok', 'Steam train', 130, 90, '#3f3f46', ['dampflok', 'lok', 'lokomotive', 'eisenbahn', 'nostalgie'], [
    path('M90 34V16H86V9H106V16H102V34Z'),
    path('M62 34Q62 23 71 23Q80 23 80 34Z'),
    path('M40 66V32H108Q120 32 120 48Q120 66 108 66Z'),
    path('M6 66V18H42V66Z'),
    rect(2, 12, 46, 7, { rx: 2 }),
    glass('M13 25H35V42H13Z'),
    rect(4, 64, 120, 6, { f: 'line' }),
    path('M118 64L128 78H112Z'),
    ...wheel(26, 74, 13),
    ...wheel(56, 74, 13),
    ...wheel(98, 79, 8),
    stroke('M0 88H130', 2.5),
  ]),
  item('cable-car', 'Seilbahn', 'Cable car', 90, 100, RED, ['seilbahn', 'gondel', 'berg', 'cable car', 'ski'], [
    stroke('M0 14L90 2', 2.5),
    stroke('M45 10V30', 3),
    rect(36, 4, 18, 10, { rx: 3, f: 'line' }),
    rect(12, 30, 66, 60, { rx: 10 }),
    glass('M20 40H43V62H20Z'),
    glass('M47 40H70V62H47Z'),
    mark('M12 74H78', 2),
  ]),
  item('plane', 'Flugzeug', 'Airplane', 140, 70, BLUE, ['flugzeug', 'flug', 'urlaub', 'reise', 'plane', 'flughafen'], [
    path('M8 30L4 4H16L36 28Z'),
    path('M6 38Q4 30 12 28L28 26H110Q130 26 138 38Q132 48 112 48H22Q10 48 6 38Z'),
    rect(36, 31, 64, 6, { rx: 3, f: 'paper', w: 1.2 }),
    glass('M118 31H127L132 37H120Z'),
    path('M56 42H84L62 66H50Z'),
    path('M6 36H28L20 42H8Z'),
  ]),
  item('helicopter', 'Hubschrauber', 'Helicopter', 120, 80, ORANGE, ['hubschrauber', 'helikopter', 'helicopter', 'rettung', 'flug'], [
    stroke('M12 5H108', 4),
    stroke('M62 5V20', 4),
    path('M38 32L10 30V38L38 44Z'),
    path('M2 20H10L16 38H8Z'),
    path('M42 20H74Q96 20 101 40Q103 56 86 56H44Q34 56 34 46V28Q34 20 42 20Z'),
    glass('M74 26Q91 27 95 42H74Z'),
    stroke('M50 56V70M84 56V70M38 72H96Q103 72 104 64', 3),
  ]),
  item('hot-air-balloon', 'Heißluftballon', 'Hot air balloon', 80, 100, '#ff8a70', ['ballon', 'heissluftballon', 'fahrt', 'balloon', 'himmel'], [
    stroke('M27 74L31 84M53 74L49 84', 2),
    path('M40 2C62 2 78 18 78 38C78 54 62 64 55 74H25C18 64 2 54 2 38C2 18 18 2 40 2Z'),
    mark('M40 2C26 18 26 56 33 74M40 2C54 18 54 56 47 74', 2),
    rect(28, 84, 24, 14, { rx: 2 }),
    mark('M28 90H52', 1.5),
  ]),
  item('rocket', 'Rakete', 'Rocket', 100, 100, LIGHTBLUE, ['rakete', 'weltraum', 'rocket', 'raumfahrt', 'start'], [
    path(turn('M43 82Q50 102 57 82Z', 45, 50, 50), { f: 'paper' }),
    path(turn('M36 52L22 70L22 80L36 72Z', 45, 50, 50)),
    path(turn('M64 52L78 70L78 80L64 72Z', 45, 50, 50)),
    path(turn('M41 72L59 72L56 82L44 82Z', 45, 50, 50), { f: 'line' }),
    path(turn('M50 4C62 14 64 28 64 44L64 74L36 74L36 44C36 28 38 14 50 4Z', 45, 50, 50)),
    circle(59.9, 40.1, 7, { f: 'paper' }),
    path(turn('M36 62L64 62', 45, 50, 50), { f: 'none', s: 'ink', w: 2 }),
  ]),
  item('ship', 'Schiff', 'Ship', 140, 80, BLUE, ['schiff', 'frachter', 'container', 'hafen', 'ship'], [
    rect(13, 4, 9, 12, { rx: 1, f: 'line' }),
    rect(8, 14, 24, 34, { rx: 2, f: 'paper' }),
    rect(12, 20, 16, 6, { rx: 1 }),
    rect(38, 30, 22, 18, { f: 'soft' }),
    rect(60, 30, 22, 18),
    rect(82, 30, 22, 18, { f: 'soft' }),
    rect(49, 14, 22, 16),
    rect(71, 14, 22, 16, { f: 'soft' }),
    path('M2 48H138L128 72Q126 76 120 76H16Q10 76 8 70Z'),
    mark('M6 60H134', 2),
  ]),
  item('sailboat', 'Segelboot', 'Sailboat', 90, 100, BLUE, ['segelboot', 'segeln', 'boot', 'sailboat', 'see'], [
    stroke('M44 4V74', 3),
    path('M48 8Q74 36 82 70H48Z', { f: 'paper' }),
    path('M40 16V70H8Q24 44 40 16Z', { f: 'paper' }),
    path('M2 74H88L78 92Q76 96 70 96H20Q14 96 12 92Z'),
  ]),
  item('ferry', 'Fähre', 'Ferry', 140, 80, BLUE, ['faehre', 'schiff', 'ueberfahrt', 'ferry', 'hafen'], [
    rect(84, 4, 12, 12, { rx: 1 }),
    rect(44, 14, 60, 16, { rx: 3, f: 'paper' }),
    rect(20, 28, 104, 20, { rx: 3, f: 'paper' }),
    ...[52, 66, 80, 94].map((x) => rect(x, 18, 8, 7, { rx: 1, w: 1.5 })),
    ...[28, 42, 56, 70, 84, 98, 112].map((x) => rect(x, 33, 8, 8, { rx: 1, w: 1.5 })),
    path('M2 48H138L128 70Q126 76 120 76H16Q10 76 8 70Z'),
    mark('M8 60H132', 2),
  ]),
  item('anchor', 'Anker', 'Anchor', 80, 90, GREY, ['anker', 'hafen', 'see', 'anchor', 'marine'], [
    circle(40, 10, 7, { f: 'none', w: 4 }),
    ...tube('M40 18V82M24 28H56M10 54Q12 82 40 84Q68 82 70 54', 8, 4),
    path('M2 60L10 44L18 58Z'),
    path('M78 60L70 44L62 58Z'),
  ]),
  item('lifebuoy', 'Rettungsring', 'Lifebuoy', 80, 80, RED, ['rettungsring', 'rettung', 'see', 'lifebuoy', 'hilfe', 'support'], [
    circle(40, 40, 37),
    ...[45, 135, 225, 315].map((a) => ringPart(40, 40, 19, 37, a - 13, a + 13, { f: 'paper' })),
    circle(40, 40, 19, { f: 'paper' }),
  ]),
]

const road: ShapeDef[] = [
  item('traffic-light', 'Ampel', 'Traffic light', 50, 110, '#3f3f46', ['ampel', 'verkehr', 'kreuzung', 'traffic light', 'signal'], [
    post(25, 76, 108),
    rect(8, 2, 34, 76, { rx: 8 }),
    circle(25, 18, 9, { f: 'paper' }),
    circle(25, 40, 9, { f: 'soft', s: 'ink' }),
    circle(25, 62, 9, { f: 'soft', s: 'ink' }),
  ]),
  item('sign-stop', 'Stoppschild', 'Stop sign', 60, 100, RED, ['stopp', 'stop', 'halt', 'schild', 'verkehrszeichen'], [
    post(30, 56, 98),
    path(octagon(30, 30, 29)),
    path(octagon(30, 30, 24), { f: 'none', s: 'paper', w: 2 }),
    onPaper('M17 30H43', 6),
  ]),
  item('sign-yield', 'Vorfahrt gewähren', 'Yield sign', 60, 100, RED, ['vorfahrt', 'yield', 'give way', 'schild', 'verkehrszeichen'], [
    post(30, 50, 98),
    path('M6 4H54Q60 4 57 9L33 51Q30 56 27 51L3 9Q0 4 6 4Z'),
    path('M15 11H45L30 38Z', { f: 'paper' }),
  ]),
  item('sign-priority', 'Vorfahrtstraße', 'Priority road', 60, 100, '#fde047', ['vorfahrt', 'vorfahrtstrasse', 'priority', 'schild', 'verkehrszeichen'], [
    post(30, 56, 98),
    path('M30 2L58 30L30 58L2 30Z', { f: 'paper' }),
    path('M30 10L50 30L30 50L10 30Z'),
  ]),
  item('sign-crosswalk', 'Fußgängerüberweg', 'Crosswalk sign', 60, 100, BLUE, ['zebrastreifen', 'fussgaenger', 'ueberweg', 'crosswalk', 'schild'], [
    post(30, 58, 98),
    rect(2, 2, 56, 56, { rx: 6 }),
    path('M30 8L53 50H7Z', { f: 'paper' }),
    circle(31, 21, 3.5, { f: 'line', s: 'none' }),
    stroke('M30 26L28 35L23 42M28 35L34 42M29 29L24 33M29 29L35 32', 2.5),
    stroke('M14 46H46', 3, true),
  ]),
  item('sign-parking', 'Parkplatz', 'Parking sign', 60, 100, BLUE, ['parken', 'parkplatz', 'parking', 'schild', 'verkehrszeichen'], [
    post(30, 58, 98),
    rect(2, 2, 56, 56, { rx: 6 }),
    onPaper('M22 46V14H33Q43 14 43 24.5Q43 35 33 35H22', 7),
  ]),
  item('railway-crossing', 'Bahnübergang', 'Railway crossing', 64, 100, RED, ['bahnuebergang', 'andreaskreuz', 'gleis', 'railway crossing', 'schild'], [
    post(32, 40, 98),
    ...[38, -38].flatMap((deg) => [
      path(turn('M0 21L64 21L64 31L0 31Z', deg, 32, 26)),
      path(turn('M8 21L20 21L20 31L8 31Z', deg, 32, 26), { f: 'paper', s: 'none' }),
      path(turn('M44 21L56 21L56 31L44 31Z', deg, 32, 26), { f: 'paper', s: 'none' }),
      path(turn('M0 21L64 21L64 31L0 31Z', deg, 32, 26), { f: 'none' }),
    ]),
  ]),
  item('traffic-cone', 'Leitkegel', 'Traffic cone', 60, 76, ORANGE, ['pylone', 'leitkegel', 'baustelle', 'traffic cone', 'absperrung'], [
    path('M25 4H35L50 66H10Z'),
    path('M19.6 24H40.4L42.8 34H17.2Z', { f: 'paper' }),
    path('M14.9 44H45.1L47.5 54H12.5Z', { f: 'paper' }),
    rect(2, 64, 56, 10, { rx: 3 }),
  ]),
  item('road-barrier', 'Absperrung', 'Road barrier', 110, 70, RED, ['absperrung', 'baustelle', 'sperre', 'barrier', 'umleitung'], [
    stroke('M16 30L8 68M16 30L24 68M94 30L86 68M94 30L102 68', 3),
    rect(2, 10, 106, 22, { rx: 3 }),
    ...[22, 46, 70, 94].map((x) => path(`M${x} 10H${x + 12}L${x + 4} 32H${x - 8}Z`, { f: 'paper', s: 'none' })),
    rect(2, 10, 106, 22, { rx: 3, f: 'none' }),
  ]),
  item('signpost', 'Wegweiser', 'Signpost', 90, 100, YELLOW, ['wegweiser', 'richtung', 'weg', 'signpost', 'wandern'], [
    rect(41, 4, 8, 94, { rx: 1, f: 'paper' }),
    path('M10 14H74L86 25L74 36H10Z'),
    path('M80 44H16L4 55L16 66H80Z'),
    mark('M18 25H62M26 55H70', 2.5),
  ]),
  item('road', 'Straße', 'Road', 100, 80, GREY, ['strasse', 'weg', 'fahrbahn', 'road', 'route'], [
    path('M38 2H62L98 78H2Z'),
    path('M49 8H51L51.6 18H48.4Z', { f: 'paper' }),
    path('M48.2 28H51.8L52.8 42H47.2Z', { f: 'paper' }),
    path('M46.8 54H53.2L54.8 76H45.2Z', { f: 'paper' }),
  ]),
  item('bus-stop', 'Haltestelle', 'Bus stop', 60, 110, '#fde047', ['haltestelle', 'bus', 'bushaltestelle', 'bus stop', 'oepnv'], [
    post(30, 44, 108),
    circle(30, 24, 22),
    mark('M21 13V35M39 13V35M21 24H39', 5),
    rect(16, 56, 28, 24, { rx: 2, f: 'paper' }),
    stroke('M22 63H38M22 68H38M22 73H33', 1.5),
  ]),
  item('fuel-pump', 'Tankstelle', 'Fuel pump', 72, 92, RED, ['tankstelle', 'tanken', 'benzin', 'diesel', 'fuel', 'zapfsaeule'], [
    stroke('M48 72H56Q64 72 64 64V30', 3),
    rect(58, 12, 12, 18, { rx: 3, f: 'line' }),
    rect(4, 4, 44, 82, { rx: 6 }),
    rect(12, 12, 28, 18, { rx: 2, f: 'paper' }),
    path('M26 40C26 40 34 50 34 56A8 8 0 0 1 18 56C18 50 26 40 26 40Z', { f: 'paper' }),
    rect(0, 84, 52, 6, { rx: 2, f: 'line' }),
  ]),
  item('charging-station', 'Ladesäule', 'Charging station', 72, 92, GREEN, ['ladesaeule', 'laden', 'elektroauto', 'strom', 'charging', 'ev'], [
    stroke('M48 52H56Q64 52 64 60V74', 3),
    rect(58, 72, 12, 14, { rx: 3, f: 'line' }),
    rect(6, 4, 42, 82, { rx: 12 }),
    rect(14, 14, 26, 16, { rx: 2, f: 'paper' }),
    path('M30 38L18 56H27L24 72L38 50H29Z', { f: 'ink', s: 'none' }),
    rect(2, 84, 50, 6, { rx: 2, f: 'line' }),
  ]),
]

/** A small plane seen from above, nose up, around 0, 0. */
const PLANE_TOP: [number, number][] = [[0, -11], [2, -7], [2, -3], [11, 3], [11, 6], [2, 3], [2, 8], [5, 11], [5, 13], [0, 11.5], [-5, 13], [-5, 11], [-2, 8], [-2, 3], [-11, 6], [-11, 3], [-2, -3], [-2, -7]]

const trip: ShapeDef[] = [
  item('suitcase', 'Koffer', 'Suitcase', 70, 100, '#a78bfa', ['koffer', 'gepaeck', 'reise', 'suitcase', 'trolley', 'urlaub'], [
    stroke('M24 22V6H46V22', 4),
    circle(18, 93, 5, { f: 'line' }),
    circle(52, 93, 5, { f: 'line' }),
    rect(6, 20, 58, 68, { rx: 8 }),
    mark('M22 30V78M48 30V78', 2.5),
  ]),
  item('backpack', 'Rucksack', 'Backpack', 70, 90, GREEN, ['rucksack', 'wandern', 'backpack', 'reise', 'schule'], [
    stroke('M28 10Q28 3 35 3Q42 3 42 10', 3),
    path('M10 26Q10 10 26 10H44Q60 10 60 26V82Q60 88 54 88H16Q10 88 10 82Z'),
    path('M10 26Q10 10 26 10H44Q60 10 60 26V36Q35 46 10 36Z'),
    rect(31, 34, 8, 10, { rx: 2, f: 'line' }),
    rect(18, 56, 34, 24, { rx: 6 }),
    mark('M18 64H52', 1.5),
  ]),
  item('map', 'Landkarte', 'Map', 100, 80, GREEN, ['karte', 'landkarte', 'map', 'route', 'navigation', 'reise'], [
    path('M2 10L34 2V70L2 78Z'),
    path('M34 2L66 10V78L34 70Z', { f: 'soft' }),
    path('M66 10L98 2V70L66 78Z'),
    stroke('M10 62Q24 40 44 50Q62 58 70 40Q76 30 84 30', 2.5, true),
    path('M84 6C90 6 93 10 93 14C93 20 84 28 84 28C84 28 75 20 75 14C75 10 78 6 84 6Z', { f: 'paper' }),
    circle(84, 14, 3, { f: 'line', s: 'none' }),
  ]),
  item('compass', 'Kompass', 'Compass', 80, 80, RED, ['kompass', 'norden', 'richtung', 'compass', 'navigation'], [
    circle(40, 40, 37),
    circle(40, 40, 29, { f: 'paper' }),
    stroke('M68 40H63M40 68V63M12 40H17M40 12V17', 2),
    path('M40 18L47 40H33Z'),
    path('M40 62L47 40H33Z', { f: 'soft' }),
    circle(40, 40, 3.5, { f: 'line', s: 'none' }),
  ]),
  item('passport', 'Reisepass', 'Passport', 70, 92, '#3f3f46', ['pass', 'reisepass', 'ausweis', 'passport', 'grenze'], [
    rect(4, 2, 62, 88, { rx: 6 }),
    circle(35, 38, 15, { f: 'none', s: 'ink', w: 2 }),
    mark('M20 38H50M35 23C27 30 27 46 35 53M35 23C43 30 43 46 35 53', 1.5),
    mark('M20 70H50', 3),
  ]),
  item('ticket', 'Fahrkarte', 'Ticket', 110, 60, YELLOW, ['ticket', 'fahrkarte', 'fahrschein', 'eintritt', 'karte'], [
    path('M2 8Q2 2 8 2H102Q108 2 108 8V22A8 8 0 0 0 108 38V52Q108 58 102 58H8Q2 58 2 52V38A8 8 0 0 0 2 22Z'),
    mark('M80 8V52', 2, true),
    mark('M16 22H62M16 34H52', 3),
    mark('M16 46H40', 3),
  ]),
  item('globe-route', 'Weltreise', 'Flight route', 100, 90, LIGHTBLUE, ['welt', 'weltreise', 'flug', 'globus', 'flight', 'international'], [
    circle(46, 50, 38),
    path('M20 32Q30 22 40 28Q46 36 38 42Q30 48 34 58Q30 68 22 62Q12 52 20 32Z', { f: 'soft', s: 'ink', w: 1.2 }),
    path('M56 24Q70 22 76 32Q82 46 72 50Q62 52 60 42Q52 34 56 24Z', { f: 'soft', s: 'ink', w: 1.2 }),
    path('M52 64Q64 60 72 68Q66 80 56 80Q48 74 52 64Z', { f: 'soft', s: 'ink', w: 1.2 }),
    stroke('M8 74Q14 6 74 12', 2.5, true),
    path(turn(through(PLANE_TOP.map(([x, y]) => [x + 86, y + 13])), 95, 86, 13), { f: 'line', s: 'none' }),
  ]),
  item('steering-wheel', 'Lenkrad', 'Steering wheel', 80, 80, GREY, ['lenkrad', 'fahren', 'auto', 'steering wheel', 'fahrschule'], [
    circle(40, 40, 37),
    path('M13.3 36A27 27 0 0 1 66.7 36Z', { f: 'paper' }),
    path('M13.3 44H35V66.5A27 27 0 0 1 13.3 44Z', { f: 'paper' }),
    path('M66.7 44H45V66.5A27 27 0 0 0 66.7 44Z', { f: 'paper' }),
    circle(40, 40, 9),
  ]),
]

export const SHAPES: ShapeDef[] = [...vehicles, ...railAirWater, ...road, ...trip]
