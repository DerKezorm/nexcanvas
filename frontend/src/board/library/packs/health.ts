/**
 * Health: heart and pulse, plasters and pills, syringe, thermometer, stethoscope, aids like wheelchair and crutches,
 * first aid, hospital bed, body parts (tooth, eye, ear, lungs, bone), hygiene and toothbrush, prescription and fever chart.
 */
import { BELOW, circle, ellipse, mark, path, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'health', name: { de: 'Gesundheit', en: 'Health' } }

const BLUE = '#60a5fa'
const RED = '#f87171'
const ORANGE = '#fdba74'
const GREEN = '#4ade80'
const LIGHT = '#bfdbfe'
const SKY = '#93c5fd'
const VIOLET = '#a78bfa'
const PINK = '#f472b6'
const CORAL = '#ff8a70'
const TEAL = '#2dd4bf'
const SAND = '#fde68a'
const YELLOW = '#fde047'
const DARK = '#3f3f46'

type Pt = [number, number]

/** A thing of fixed proportions, its name below. */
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

/** A pale line (scale marks, glass). */
const soft = (d: string, w = 1.2): ShapeElement => path(d, { f: 'none', s: 'soft', w })
/** A coloured tube: the dark line with the fill inside (hoses, frames). */
const tube = (d: string, outer = 6, inner = 3.2): ShapeElement[] => [stroke(d, outer), path(d, { f: 'none', s: 'fill', w: inner })]

const r1 = (n: number) => Math.round(n * 10) / 10
/** Turns points by `deg` around cx, cy and moves them by dx, dy. */
const turn = (deg: number, cx: number, cy: number, dx = 0, dy = 0) => {
  const a = (deg * Math.PI) / 180
  return ([x, y]: Pt): Pt => [r1(cx + dx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)), r1(cy + dy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a))]
}
/** The corners of a box, for turning. */
const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
/** An open line through points. */
const polyline = (points: Pt[]) => 'M' + points.map(([x, y]) => `${x} ${y}`).join('L')

/** The white plus of first aid, closed so it keeps its line. */
const plus = (cx: number, cy: number, arm: number, half: number) =>
  path(through([[cx - half, cy - arm], [cx + half, cy - arm], [cx + half, cy - half], [cx + arm, cy - half], [cx + arm, cy + half], [cx + half, cy + half], [cx + half, cy + arm], [cx - half, cy + arm], [cx - half, cy + half], [cx - arm, cy + half], [cx - arm, cy - half], [cx - half, cy - half]]), { f: 'paper' })

const HEART = 'M50 92C20 70 0 52 0 28C0 12 12 0 28 0C38 0 46 6 50 14C54 6 62 0 72 0C88 0 100 12 100 28C100 52 80 70 50 92Z'

/** The syringe, drawn lying along x around 0, 0 and turned up to the right. */
function syringe(): ShapeElement[] {
  const t = turn(-45, 0, 0, 52, 52)
  const poly = (points: Pt[], look: Parameters<typeof path>[1] = {}) => path(through(points.map(t)), look)
  const at = (points: Pt[]) => polyline(points.map(t))
  return [
    poly(box(-58, -14, 6, 28)),
    poly(box(-52, -3.5, 44, 7)),
    poly(box(-31, -14, 5, 28)),
    poly(box(-26, -9, 54, 18), { f: 'paper' }),
    poly(box(-4, -9, 32, 18), { s: 'none' }),
    poly(box(-10, -9, 6, 18), { f: 'line', s: 'none' }),
    stroke(at([[-16, -9], [-16, -4]]) + at([[2, -9], [2, -4]]) + at([[12, -9], [12, -4]]) + at([[22, -9], [22, -4]]), 1.2),
    poly(box(-26, -9, 54, 18), { f: 'none' }),
    poly([[28, -6], [36, -2.5], [36, 2.5], [28, 6]]),
    stroke(at([[36, 0], [57, 0]]), 2),
  ]
}

/** An underarm crutch standing on (x, 100), leaning by `deg`. */
function crutch(x: number, deg: number): ShapeElement[] {
  const t = turn(deg, x, 100)
  const poly = (points: Pt[], look: Parameters<typeof path>[1] = {}) => path(through(points.map(t)), look)
  return [
    ...tube(polyline(([[x - 9, 8], [x - 3, 62]] as Pt[]).map(t))),
    ...tube(polyline(([[x + 9, 8], [x + 3, 62]] as Pt[]).map(t))),
    poly(box(x - 3, 60, 6, 34)),
    poly(box(x - 4, 92, 8, 7), { f: 'line', s: 'none' }),
    poly(box(x - 7, 36, 14, 6)),
    poly([[x - 13, 2], [x + 13, 2], [x + 13, 8], [x - 13, 8]]),
  ]
}

export const SHAPES: ShapeDef[] = [
  // ---------- Heart, pills and instruments ----------
  item('heart-pulse', 'Herzschlag', 'Heartbeat', 100, 92, RED, [path(HEART), mark('M12 42H32L39 28L50 60L58 34L63 42H88', 3)], ['puls', 'herz', 'herzschlag', 'ekg', 'pulse', 'heartbeat']),
  item('heart-organ', 'Herz (Organ)', 'Heart (organ)', 90, 100, RED, [
    rect(14, 28, 26, 10, { rx: 4 }),
    rect(24, 10, 11, 30, { rx: 3 }),
    rect(46, 3, 6, 14, { rx: 2 }),
    rect(56, 2, 6, 14, { rx: 2 }),
    path('M40 42V22C40 8 72 6 72 22V36H62V24C62 16 50 16 50 24V42Z'),
    path('M32 34C14 32 6 48 8 62C10 80 30 96 52 98C70 96 86 80 84 60C82 44 74 34 62 34C52 34 44 38 32 34Z'),
    mark('M52 42Q44 64 58 90', 2.5),
  ], ['herz', 'organ', 'anatomie', 'kardiologie', 'heart', 'cardio']),
  item('bandage', 'Pflaster', 'Plaster', 100, 44, ORANGE, [
    rect(2, 2, 96, 40, { rx: 20 }),
    rect(34, 6, 32, 32, { rx: 4, f: 'paper' }),
    ...[14, 22, 78, 86].flatMap((x) => [circle(x, 16, 1.8, { f: 'line', s: 'none' }), circle(x, 28, 1.8, { f: 'line', s: 'none' })]),
  ], ['pflaster', 'wunde', 'verletzung', 'plaster', 'bandage']),
  item('capsule', 'Kapsel', 'Capsule', 100, 44, RED, [
    path('M22 2H50V42H22A20 20 0 0 1 22 2Z'),
    path('M50 2H78A20 20 0 0 1 78 42H50Z', { f: 'paper' }),
    mark('M16 12Q10 16 10 24', 2.5),
  ], ['kapsel', 'tablette', 'pille', 'medikament', 'capsule', 'pill']),
  item('pill-bottle', 'Pillendose', 'Pill bottle', 100, 92, ORANGE, [
    rect(6, 2, 50, 16, { rx: 3, f: 'paper' }),
    soft('M16 5V15M24 5V15M32 5V15M40 5V15M48 5V15'),
    rect(2, 18, 58, 72, { rx: 8 }),
    rect(8, 34, 46, 38, { rx: 3, f: 'paper' }),
    plus(31, 53, 12, 5),
    circle(82, 50, 12, { f: 'paper' }),
    soft('M73 50H91', 2),
    path('M78 70H88A10 10 0 0 1 88 90H78Z', { f: 'paper' }),
    path('M78 70V90H76A10 10 0 0 1 76 70Z'),
  ], ['tabletten', 'dose', 'medikament', 'apotheke', 'pills', 'pharmacy']),
  item('blister', 'Tablettenblister', 'Blister pack', 100, 70, SKY, [
    rect(2, 2, 96, 66, { rx: 8 }),
    mark('M50 6V64', 1.2, true),
    ...[18, 39, 61, 82].flatMap((x, i) => [22, 48].map((y, j) => circle(x, y, 9, { f: i === 3 && j === 1 ? 'soft' : 'paper' }))),
  ], ['tabletten', 'blister', 'packung', 'medikament', 'pills', 'tablets']),
  item('syringe', 'Spritze', 'Syringe', 104, 104, BLUE, syringe(), ['spritze', 'impfung', 'injektion', 'nadel', 'syringe', 'vaccine']),
  item('thermometer', 'Fieberthermometer', 'Thermometer', 40, 100, RED, [
    rect(10, 2, 20, 82, { rx: 10, f: 'paper' }),
    soft('M24 20H30M24 32H30M24 44H30M24 56H30M24 68H30', 1.5),
    rect(16, 36, 8, 50, { rx: 4, s: 'none' }),
    rect(10, 2, 20, 82, { rx: 10, f: 'none' }),
    circle(20, 84, 14),
    rect(16, 64, 8, 14, { s: 'none' }),
  ], ['thermometer', 'fieber', 'temperatur', 'messen', 'fever']),
  item('stethoscope', 'Stethoskop', 'Stethoscope', 96, 100, BLUE, [
    ...tube('M16 8V28Q16 48 36 52Q56 48 56 28V8'),
    ...tube('M36 52V70Q36 96 60 96Q82 96 82 76V68'),
    circle(16, 6, 5, { f: 'line' }),
    circle(56, 6, 5, { f: 'line' }),
    circle(82, 56, 13),
    circle(82, 56, 6.5, { f: 'paper' }),
  ], ['stethoskop', 'arzt', 'abhoeren', 'untersuchung', 'stethoscope', 'doctor']),
  item('tooth', 'Zahn', 'Tooth', 80, 96, LIGHT, [
    path('M18 4C6 4 2 16 4 28C6 40 12 46 14 60C16 74 18 92 26 92C34 92 32 66 40 66C48 66 46 92 54 92C62 92 64 74 66 60C68 46 74 40 76 28C78 16 74 4 62 4C54 4 50 10 40 10C30 10 26 4 18 4Z'),
    mark('M14 26Q14 16 22 14', 3),
  ], ['zahn', 'zahnarzt', 'zaehne', 'tooth', 'dentist']),
  // ---------- Aids and first aid ----------
  item('wheelchair', 'Rollstuhl', 'Wheelchair', 100, 98, BLUE, [
    ...tube('M10 8H22L28 50'),
    ...tube('M66 50L78 84M70 62L86 72H96'),
    circle(40, 70, 26, { f: 'paper', w: 3 }),
    soft('M40 46V94M16 70H64M23 53L57 87M57 53L23 87', 1.5),
    circle(40, 70, 20, { f: 'none', s: 'fill', w: 4 }),
    circle(40, 70, 4.5, { f: 'line', s: 'none' }),
    path(through([[22, 14], [30, 14], [34, 48], [27, 48]])),
    rect(24, 44, 48, 8, { rx: 3 }),
    circle(78, 88, 8, { f: 'line' }),
  ], ['rollstuhl', 'barrierefrei', 'mobilitaet', 'wheelchair', 'accessible']),
  item('crutches', 'Krücken', 'Crutches', 84, 100, BLUE, [...crutch(30, -8), ...crutch(54, 8)], ['kruecken', 'gehhilfe', 'bein', 'verletzung', 'crutches']),
  item('first-aid-kit', 'Erste-Hilfe-Koffer', 'First aid kit', 90, 72, GREEN, [
    stroke('M32 16V8Q32 4 36 4H54Q58 4 58 8V16', 3.5),
    rect(2, 16, 86, 54, { rx: 8 }),
    plus(45, 43, 16, 7),
  ], ['erste hilfe', 'verbandskasten', 'notfall', 'koffer', 'first aid', 'kit']),
  item('medical-sign', 'Erste-Hilfe-Zeichen', 'First aid sign', 60, 60, GREEN, [rect(2, 2, 56, 56, { rx: 12 }), plus(30, 30, 19, 7)], ['erste hilfe', 'plus', 'sanitaet', 'notfall', 'medical', 'first aid']),
  item('hospital-bed', 'Krankenbett', 'Hospital bed', 120, 80, BLUE, [
    rect(4, 8, 8, 66, { rx: 3 }),
    rect(108, 26, 8, 48, { rx: 3 }),
    stroke('M22 62V68M98 62V68', 3),
    circle(22, 73, 5, { f: 'line' }),
    circle(98, 73, 5, { f: 'line' }),
    rect(10, 54, 100, 8, { rx: 2 }),
    path(through([[12, 54], [12, 42], [34, 24], [42, 30], [26, 44], [108, 44], [108, 54]]), { f: 'paper' }),
    rect(46, 38, 62, 10, { rx: 3 }),
    stroke('M56 28H102M62 28V38M96 28V38', 2.5),
  ], ['krankenbett', 'krankenhaus', 'klinik', 'pflege', 'hospital', 'bed']),
  item('blood-pressure', 'Blutdruckmessgerät', 'Blood pressure monitor', 120, 92, BLUE, [
    stroke('M48 52C62 52 68 62 76 57', 3),
    stroke('M48 74C70 74 78 80 92 80', 3),
    rect(2, 36, 46, 54, { rx: 8 }),
    rect(10, 56, 30, 22, { rx: 3, f: 'soft' }),
    circle(84, 30, 28),
    circle(84, 30, 21, { f: 'paper' }),
    soft('M84 13V18M67 30H72M96 30H101M72 18L75.5 21.5M96 18L92.5 21.5', 1.8),
    stroke('M84 30L95 19', 2.5),
    circle(84, 30, 3.5, { f: 'line', s: 'none' }),
    ellipse(104, 80, 14, 10),
  ], ['blutdruck', 'messgeraet', 'manschette', 'puls', 'blood pressure']),
  item('blood-drop', 'Blutstropfen', 'Blood drop', 60, 84, RED, [
    path('M30 2C30 2 58 38 58 56A28 28 0 0 1 2 56C2 38 30 2 30 2Z'),
    mark('M13 56Q13 68 23 72', 3.5),
  ], ['blut', 'tropfen', 'blutspende', 'blutgruppe', 'blood', 'drop']),
  item('virus', 'Virus', 'Virus', 100, 100, VIOLET, [
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4
      return stroke(`M${r1(50 + Math.cos(a) * 28)} ${r1(50 + Math.sin(a) * 28)}L${r1(50 + Math.cos(a) * 40)} ${r1(50 + Math.sin(a) * 40)}`, 3.5)
    }),
    ...Array.from({ length: 8 }, (_, i) => circle(r1(50 + Math.cos((i * Math.PI) / 4) * 42), r1(50 + Math.sin((i * Math.PI) / 4) * 42), 6.5)),
    circle(50, 50, 30),
    circle(40, 42, 6, { f: 'soft' }),
    circle(60, 58, 8, { f: 'soft' }),
    circle(60, 36, 4, { f: 'soft' }),
  ], ['virus', 'erreger', 'grippe', 'infektion', 'keim', 'corona']),
  item('face-mask', 'Mundschutz', 'Face mask', 110, 60, SKY, [
    stroke('M20 14C2 8 -1 46 20 46', 2.5),
    stroke('M90 14C108 8 111 46 90 46', 2.5),
    path('M18 10Q55 2 92 10V46Q55 60 18 46Z'),
    mark('M20 24Q55 16 90 24M20 35Q55 29 90 35', 2),
  ], ['maske', 'mundschutz', 'mund-nasen-schutz', 'hygiene', 'mask']),
  item('glasses', 'Brille', 'Glasses', 110, 44, DARK, [
    stroke('M48 20Q55 12 62 20', 3.5),
    stroke('M2 16L0 10M108 16L110 10', 3),
    rect(2, 6, 46, 34, { rx: 14 }),
    rect(8, 12, 34, 22, { rx: 9, f: 'paper' }),
    rect(62, 6, 46, 34, { rx: 14 }),
    rect(68, 12, 34, 22, { rx: 9, f: 'paper' }),
    soft('M16 18L22 15M76 18L82 15', 2),
  ], ['brille', 'sehen', 'optiker', 'sehhilfe', 'glasses']),
  // ---------- Body ----------
  item('eye', 'Auge', 'Eye', 100, 62, BLUE, [
    stroke('M28 18L22 8M50 14V3M72 18L78 8', 2.5),
    path('M2 36Q50 -8 98 36Q50 80 2 36Z', { f: 'paper' }),
    circle(50, 36, 17),
    circle(50, 36, 7.5, { f: 'line', s: 'none' }),
    circle(56, 30, 3.5, { f: 'paper', s: 'none' }),
    path('M2 36Q50 -8 98 36Q50 80 2 36Z', { f: 'none' }),
  ], ['auge', 'sehen', 'augenarzt', 'blick', 'eye', 'vision']),
  item('ear', 'Ohr', 'Ear', 64, 92, CORAL, [
    path('M34 2C52 2 62 16 62 34C62 50 50 56 46 68C42 82 34 90 24 90C14 90 8 82 10 74C12 66 18 64 18 54C18 46 6 40 6 28C6 12 18 2 34 2Z'),
    mark('M20 30C20 18 30 12 38 14C50 16 52 30 48 40C44 48 36 48 36 58', 3),
    mark('M28 66Q36 66 34 74', 3),
  ], ['ohr', 'hoeren', 'gehoer', 'hno', 'ear', 'hearing']),
  item('lungs', 'Lunge', 'Lungs', 100, 96, PINK, [
    rect(45, 2, 10, 36, { rx: 4 }),
    path('M43 30C28 20 8 34 4 60C2 80 8 92 20 92C32 92 44 86 44 72V36Z'),
    path('M57 30C72 20 92 34 96 60C98 80 92 92 80 92C68 92 56 86 56 72V36Z'),
    mark('M44 44L32 56M36 52L34 66M56 44L68 56M64 52L66 66', 2.5),
  ], ['lunge', 'atmen', 'atmung', 'lungs', 'breathing']),
  item('bone', 'Knochen', 'Bone', 100, 44, SAND, [
    path('M24.8 11H75.2A11 11 0 1 1 90.6 22A11 11 0 1 1 75.2 33H24.8A11 11 0 1 1 9.4 22A11 11 0 1 1 24.8 11Z'),
    mark('M30 17H62', 2.5),
  ], ['knochen', 'skelett', 'bruch', 'orthopaedie', 'bone']),
  // ---------- Hygiene and papers ----------
  item('toothbrush', 'Zahnbürste', 'Toothbrush', 100, 56, BLUE, [
    rect(66, 22, 30, 20, { rx: 2, f: 'paper' }),
    soft('M72 24V40M78 24V40M84 24V40M90 24V40', 1.5),
    path('M9 40H50Q58 40 62 38H92Q98 38 98 45V47Q98 54 92 54H62Q58 52 50 52H9Q2 52 2 46Q2 40 9 40Z'),
    rect(12, 43, 22, 6, { rx: 3, f: 'soft' }),
    path('M62 24C58 14 66 6 74 10C78 0 94 2 94 12C100 12 100 24 93 24Z', { f: 'paper' }),
    path('M68 17Q77 11 86 14', { f: 'none', s: 'fill', w: 3.5 }),
  ], ['zahnbuerste', 'zaehne putzen', 'zahnpflege', 'zahnpasta', 'hygiene', 'toothbrush']),
  item('soap', 'Seife', 'Soap', 100, 76, TEAL, [
    circle(28, 22, 10, { f: 'paper' }),
    circle(54, 15, 13, { f: 'paper' }),
    circle(82, 24, 8, { f: 'paper' }),
    rect(4, 36, 84, 38, { rx: 14 }),
    mark('M18 48Q20 44 26 44', 3),
  ], ['seife', 'haende waschen', 'hygiene', 'sauber', 'soap', 'wash']),
  item('sanitizer', 'Desinfektionsmittel', 'Hand sanitiser', 72, 100, BLUE, [
    stroke('M28 8H10', 4),
    rect(26, 3, 22, 9, { rx: 2 }),
    rect(32, 12, 10, 12, { f: 'soft' }),
    rect(22, 24, 30, 10, { rx: 2 }),
    rect(6, 34, 62, 64, { rx: 10 }),
    rect(14, 50, 46, 34, { rx: 4, f: 'paper' }),
    plus(37, 67, 11, 4.5),
    path('M6 14C6 14 10 20 10 23A4 4 0 0 1 2 23C2 20 6 14 6 14Z', { f: 'paper' }),
  ], ['desinfektion', 'desinfektionsmittel', 'hygiene', 'spender', 'sanitizer']),
  item('prescription', 'Rezept', 'Prescription', 76, 100, PINK, [
    rect(2, 2, 72, 96, { rx: 4, f: 'paper' }),
    path('M2 20V6Q2 2 6 2H70Q74 2 74 6V20Z'),
    stroke('M14 64V32H25C34 32 34 48 25 48H14M23 48L38 66M29 64L39 54', 3),
    soft('M44 36H64M44 46H64M48 56H64', 2),
    stroke('M12 84Q18 72 22 82T32 80T44 82', 1.8),
    soft('M10 88H62', 1.2),
  ], ['rezept', 'verordnung', 'arzt', 'apotheke', 'prescription']),
  item('vaccination-card', 'Impfpass', 'Vaccination booklet', 74, 96, YELLOW, [
    rect(2, 2, 70, 92, { rx: 4 }),
    mark('M12 2V94', 1.5),
    rect(22, 14, 40, 20, { rx: 2, f: 'paper' }),
    soft('M28 21H56M28 27H48', 1.5),
    circle(42, 62, 16, { f: 'paper' }),
    stroke('M34 62L40 68L51 55', 3.5),
  ], ['impfpass', 'impfung', 'impfausweis', 'nachweis', 'vaccination']),
  {
    id: 'fever-chart', name: { de: 'Fieberkurve', en: 'Fever chart' }, words: ['fieberkurve', 'temperatur', 'verlauf', 'diagramm', 'fever', 'chart'], vw: 120, vh: 80, quiet: true,
    elements: [
      rect(2, 2, 116, 76, { rx: 4, f: 'paper' }),
      soft('M16 22H110M16 38H110M16 54H110', 1.2),
      soft('M16 30H110', 1.5),
      stroke('M14 10V66H112', 2),
      path('M20 56L34 46L48 50L62 20L76 28L90 44L104 40', { f: 'none', s: 'fill', w: 3.5 }),
      ...([[20, 56], [34, 46], [48, 50], [62, 20], [76, 28], [90, 44], [104, 40]] as Pt[]).map(([x, y]) => circle(x, y, 3.5)),
    ],
    fill: RED,
  },
]
