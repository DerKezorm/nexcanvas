/**
 * School and science: boards, books and writing things, school bag, maths tools (ruler, set square, compasses,
 * calculator, axes), lab glass, microscope, atom and molecule, biology, physics and geography for lesson boards.
 */
import { BELOW, circle, ellipse, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'school', name: { de: 'Schule und Wissenschaft', en: 'School and science' } }

const BLUE = '#60a5fa'
const SKY = '#93c5fd'
const RED = '#f87171'
const YELLOW = '#fde047'
const SAND = '#fde68a'
const GREEN = '#4ade80'
const VIOLET = '#a78bfa'
const DARK = '#3f3f46'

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

/** A board, sheet or diagram part that stretches; words inside where given, else quiet. */
const field = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[], text?: ShapeDef['text']): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  elements,
  ...(text ? { text } : { quiet: true }),
  fill,
})

/** A pale line (glass marks, ruled lines on paper). */
const soft = (d: string, w = 1.2): ShapeElement => path(d, { f: 'none', s: 'soft', w })
/** A line in the fill colour (the margin of a page, a correction tick). */
const tint = (d: string, w = 2): ShapeElement => path(d, { f: 'none', s: 'fill', w })
/** A sign drawn in paper on the fill. */
const onPaper = (d: string, w: number): ShapeElement => path(d, { f: 'none', s: 'paper', w })

/** A coloured tube: the dark line with the fill inside (orbits, strands). */
const tube = (d: string, outer = 6, inner = 3.2): ShapeElement[] => [stroke(d, outer), path(d, { f: 'none', s: 'fill', w: inner })]
/** An ellipse turned by `deg` around cx, cy, as a path. */
function orbit(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const a = (deg * Math.PI) / 180
  const x = Math.round(rx * Math.cos(a) * 10) / 10
  const y = Math.round(rx * Math.sin(a) * 10) / 10
  return `M${cx + x} ${cy + y}A${rx} ${ry} ${deg} 1 0 ${cx - x} ${cy - y}A${rx} ${ry} ${deg} 1 0 ${cx + x} ${cy + y}Z`
}

/** Lab glass: the glass, the liquid in it, extras, and the outline again on top. */
const glass = (outline: string, liquid: string, extras: ShapeElement[]): ShapeElement[] => [path(outline, { f: 'paper' }), path(liquid, { w: 1.5 }), ...extras, path(outline, { f: 'none' })]

const turn = (cx: number, cy: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return ([x, y]: [number, number]): [number, number] => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]
}

/** A pencil standing on (x, base), `len` long, leaning by `deg`. */
function pencilAt(x: number, base: number, len: number, deg: number): ShapeElement[] {
  const t = turn(x, base, deg)
  const top = base - len
  const body: [number, number][] = [[x - 5, base], [x + 5, base], [x + 5, top + 14], [x - 5, top + 14]]
  const tip: [number, number][] = [[x - 5, top + 14], [x + 5, top + 14], [x, top]]
  const lead: [number, number][] = [[x - 1.8, top + 5], [x + 1.8, top + 5], [x, top]]
  return [path(through(body.map(t))), path(through(tip.map(t)), { f: 'paper' }), path(through(lead.map(t)), { f: 'line', w: 1 })]
}

export const SHAPES: ShapeDef[] = [
  // ---------- Boards and paper ----------
  field('chalkboard', 'Tafel', 'Chalkboard', 160, 98, DARK, [
    rect(2, 2, 156, 86, { rx: 4, f: 'soft' }),
    rect(9, 9, 142, 72, { rx: 1 }),
    rect(12, 86, 136, 10, { rx: 2, f: 'soft' }),
    rect(34, 81, 18, 5, { rx: 2, f: 'paper' }),
    rect(58, 81, 11, 5, { rx: 2, f: 'paper' }),
  ], ['tafel', 'kreide', 'unterricht', 'chalkboard', 'tafelbild'], { x: 12 / 160, y: 12 / 98, w: 136 / 160, h: 66 / 98 }),
  field('whiteboard', 'Whiteboard', 'Whiteboard', 160, 112, '#a1a1aa', [
    stroke('M32 92V110M128 92V110M20 110H44M116 110H140', 3),
    rect(2, 2, 156, 86, { rx: 4 }),
    rect(8, 8, 144, 74, { rx: 1, f: 'paper' }),
    rect(14, 86, 132, 7, { rx: 2 }),
    rect(40, 80, 18, 6, { rx: 2, f: 'paper' }),
    rect(56, 80, 6, 6, { rx: 1, f: 'line' }),
  ], ['whiteboard', 'tafel', 'marker', 'unterricht'], { x: 12 / 160, y: 12 / 112, w: 136 / 160, h: 64 / 112 }),
  {
    id: 'flipchart', name: { de: 'Flipchart', en: 'Flip chart' }, words: ['flipchart', 'staender', 'praesentation', 'papier'], vw: 84, vh: 112, keep: true,
    elements: [stroke('M42 70L14 110M42 70L70 110M42 70V110', 3), rect(8, 8, 68, 68, { rx: 2 }), rect(12, 12, 60, 62, { f: 'paper' }), rect(4, 4, 76, 10, { rx: 3 })],
    text: { x: 14 / 84, y: 18 / 112, w: 56 / 84, h: 52 / 112 }, fill: BLUE,
  },
  item('book-open', 'Offenes Buch', 'Open book', 100, 72, BLUE, [
    path('M2 10V66C18 62 38 64 50 70C62 64 82 62 98 66V10Z'),
    path('M50 12C38 4 18 2 6 6V60C18 56 38 58 50 66Z', { f: 'paper' }),
    path('M50 12C62 4 82 2 94 6V60C82 56 62 58 50 66Z', { f: 'paper' }),
    soft('M14 20Q28 18 42 22M14 30Q28 28 42 32M14 40Q28 38 42 42M58 22Q72 18 86 20M58 32Q72 28 86 30M58 42Q72 38 86 40'),
  ], ['buch', 'lesen', 'lernen', 'book', 'read']),
  item('book', 'Buch', 'Book', 66, 84, RED, [
    rect(2, 2, 62, 80, { rx: 5 }),
    path('M12 64H60V76H12A6 6 0 0 1 12 64Z', { f: 'paper' }),
    soft('M14 68H58M14 72H58', 1),
    mark('M12 2V64', 1.5),
    rect(24, 14, 28, 14, { rx: 2, f: 'paper' }),
  ], ['buch', 'lesen', 'roman', 'book', 'lektuere']),
  item('book-stack', 'Bücherstapel', 'Stack of books', 96, 76, GREEN, [
    rect(2, 52, 88, 22, { rx: 3 }),
    mark('M12 52V74M80 52V74', 2),
    rect(10, 30, 80, 22, { rx: 3 }),
    rect(10, 34, 74, 14, { f: 'paper' }),
    soft('M12 39H82M12 43H82', 1),
    rect(4, 8, 80, 22, { rx: 3 }),
    mark('M14 8V30M74 8V30', 2),
  ], ['buecher', 'stapel', 'bibliothek', 'books', 'library']),
  item('exercise-book', 'Heft', 'Exercise book', 64, 84, BLUE, [
    rect(6, 5, 56, 77, { rx: 2, f: 'paper' }),
    rect(2, 2, 56, 78, { rx: 3 }),
    mark('M9 2V80', 1.5),
    rect(16, 14, 34, 22, { rx: 2, f: 'paper' }),
    stroke('M21 22H45M21 29H39', 1.2),
  ], ['heft', 'schulheft', 'hausaufgaben', 'notebook', 'exercise']),
  item('notepad', 'Collegeblock', 'Spiral notepad', 72, 92, SAND, [
    rect(2, 8, 68, 82, { rx: 3 }),
    mark('M10 30H62M10 40H62M10 50H62M10 60H62M10 70H62M10 80H62', 1.2),
    ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => [circle(10 + i * 8.6, 15, 2.2, { f: 'line', s: 'none' }), stroke(`M${10 + i * 8.6} 15V3`, 3)]),
  ], ['block', 'notizblock', 'spirale', 'notepad', 'notizen']),
  field('worksheet', 'Arbeitsblatt', 'Worksheet', 80, 104, SKY, [
    path('M2 2H78V86L62 102H2Z', { f: 'paper' }),
    rect(2, 2, 76, 18),
    path('M62 102V86H78Z', { f: 'soft' }),
    circle(9, 40, 2.6, { f: 'soft' }),
    circle(9, 76, 2.6, { f: 'soft' }),
  ], ['arbeitsblatt', 'blatt', 'aufgabe', 'worksheet', 'papier'], { x: 16 / 80, y: 24 / 104, w: 58 / 80, h: 60 / 104 }),
  item('exam', 'Klassenarbeit', 'Marked test', 72, 92, RED, [
    rect(2, 2, 68, 88, { rx: 2, f: 'paper' }),
    stroke('M10 12H40', 2),
    stroke('M10 28H44M10 42H44M10 56H44', 1.2),
    tint('M50 26L54 30L62 20M50 40L54 44L62 34M51 52L61 60M61 52L51 60', 3),
    circle(56, 76, 11, { f: 'none', s: 'fill', w: 2.5 }),
    tint('M53 73L57 70V82', 2.5),
  ], ['klassenarbeit', 'test', 'pruefung', 'note', 'korrektur', 'exam']),

  // ---------- Writing things ----------
  {
    id: 'pencil', name: { de: 'Bleistift', en: 'Pencil' }, words: ['stift', 'schreiben', 'zeichnen', 'pencil'], vw: 100, vh: 30, keep: true,
    elements: [path('M16 4L2 15L16 26Z', { f: 'paper' }), path('M6.5 11.5L2 15L6.5 18.5Z', { f: 'line' }), rect(16, 4, 64, 22), mark('M16 15H80', 1.5), rect(80, 4, 8, 22, { f: 'paper' }), path('M88 4H92Q98 4 98 10V20Q98 26 92 26H88Z')],
    text: BELOW, fill: '#fbbf24',
  },
  {
    id: 'fountain-pen', name: { de: 'Füller', en: 'Fountain pen' }, words: ['fueller', 'tinte', 'schreiben', 'pen'], vw: 110, vh: 30, keep: true,
    elements: [path('M2 15L20 6H30V24H20Z', { f: 'paper' }), stroke('M4 15H17', 1.2), rect(28, 7, 10, 16, { rx: 2, f: 'soft' }), rect(36, 4, 40, 22, { rx: 4 }), rect(72, 2, 36, 26, { rx: 6 }), mark('M80 8H102', 2.5)],
    text: BELOW, fill: BLUE,
  },
  {
    id: 'highlighter', name: { de: 'Textmarker', en: 'Highlighter' }, words: ['textmarker', 'markieren', 'leuchtstift', 'marker'], vw: 110, vh: 40, keep: true,
    elements: [path('M2 14L16 8V32L2 26Z'), path('M16 8L26 4H30V36H26L16 32Z', { f: 'soft' }), rect(28, 2, 80, 36, { rx: 8 }), rect(46, 11, 40, 18, { rx: 3, f: 'paper' })],
    text: BELOW, fill: YELLOW,
  },
  item('pencil-cup', 'Stiftebecher', 'Pencil cup', 72, 100, '#fb923c', [
    ...pencilAt(30, 80, 66, -18),
    ...pencilAt(42, 80, 62, 16),
    ...pencilAt(36, 80, 74, 0),
    path('M8 46H64L60 98H12Z', { f: 'paper' }),
    path('M9.5 60H62.5L61.4 74H10.6Z', { f: 'soft' }),
  ], ['stifte', 'buntstifte', 'becher', 'pencils', 'malen']),
  item('eraser', 'Radiergummi', 'Eraser', 84, 44, RED, [
    path(through([[14, 4], [82, 4], [70, 40], [2, 40]]), { f: 'paper' }),
    path(through([[38, 4], [82, 4], [70, 40], [26, 40]])),
  ], ['radiergummi', 'radieren', 'korrigieren', 'eraser', 'rubber']),
  item('pencil-case', 'Federmäppchen', 'Pencil case', 100, 50, VIOLET, [
    path('M12 4H88Q98 4 98 14V36Q98 46 88 46H12Q2 46 2 36V14Q2 4 12 4Z'),
    mark('M10 16H90', 2, true),
    rect(80, 13, 8, 15, { rx: 2, f: 'paper' }),
  ], ['maeppchen', 'federmappe', 'etui', 'pencil case', 'schulsachen']),
  item('sharpener', 'Anspitzer', 'Sharpener', 96, 44, SKY, [
    rect(2, 16, 8, 12, { rx: 2, f: 'soft' }),
    path('M10 16H40V28H10Z', { f: 'paper' }),
    stroke('M10 22H40', 1.2),
    rect(34, 4, 60, 38, { rx: 5 }),
    path('M38 13L66 22L38 31Z', { f: 'soft' }),
    rect(46, 4, 36, 8, { rx: 2, f: 'paper' }),
    circle(74, 26, 3.5, { f: 'paper' }),
  ], ['anspitzer', 'spitzer', 'bleistift', 'sharpener']),
  item('scissors', 'Schere', 'Scissors', 96, 64, RED, [
    path('M28 50L40 38L46 42L34 56Z'),
    path('M28 14L40 26L46 22L34 8Z'),
    ellipse(18, 50, 15, 11),
    ellipse(18, 50, 8, 5, { f: 'paper' }),
    ellipse(18, 14, 15, 11),
    ellipse(18, 14, 8, 5, { f: 'paper' }),
    path('M36 24C58 32 76 40 94 44C80 34 64 26 52 20Z', { f: 'paper' }),
    path('M36 40C58 32 76 24 94 20C80 30 64 38 52 44Z', { f: 'paper' }),
    circle(46, 32, 3, { f: 'line' }),
  ], ['schere', 'schneiden', 'basteln', 'scissors', 'cut']),
  item('glue-stick', 'Klebestift', 'Glue stick', 40, 96, GREEN, [
    path('M9 20V11Q9 4 20 4Q31 4 31 11V20Z', { f: 'paper' }),
    rect(4, 18, 32, 9, { rx: 2, f: 'soft' }),
    rect(4, 26, 32, 68, { rx: 4 }),
    rect(9, 38, 22, 34, { rx: 2, f: 'paper' }),
    mark('M4 82H36', 1.5),
  ], ['kleber', 'klebestift', 'basteln', 'glue']),
  item('school-bag', 'Schulranzen', 'School bag', 80, 96, BLUE, [
    stroke('M30 14V8Q30 4 34 4H46Q50 4 50 8V14', 3),
    rect(4, 12, 72, 82, { rx: 12 }),
    rect(16, 66, 48, 22, { rx: 4, f: 'soft' }),
    path('M4 26Q4 12 18 12H62Q76 12 76 26V52Q76 58 70 58H10Q4 58 4 52Z'),
    rect(32, 50, 16, 14, { rx: 3, f: 'paper' }),
  ], ['ranzen', 'schulranzen', 'tornister', 'school bag', 'einschulung']),
  item('grad-cap', 'Doktorhut', 'Graduation cap', 100, 72, DARK, [
    path('M24 34V54Q50 68 76 54V34L50 44Z'),
    path('M50 4L98 24L50 44L2 24Z'),
    stroke('M50 24L86 32V54', 2),
    circle(86, 56, 3.5, { f: 'line' }),
  ], ['abschluss', 'studium', 'uni', 'graduation', 'hut']),
  item('diploma', 'Urkunde', 'Diploma', 100, 58, RED, [
    path('M10 12H90A6 16 0 0 1 90 44H10Z', { f: 'paper' }),
    ellipse(10, 28, 6, 16, { f: 'paper' }),
    ellipse(10, 28, 2.4, 8, { f: 'soft' }),
    path(through([[47, 44], [40, 56], [46, 54], [50, 46]])),
    path(through([[55, 44], [62, 56], [56, 54], [52, 46]])),
    rect(46, 10, 10, 36),
  ], ['urkunde', 'zeugnis', 'diplom', 'abschluss', 'diploma']),
  item('quill', 'Feder und Tinte', 'Quill and ink', 70, 96, BLUE, [
    path('M34 60C38 40 46 18 66 2C64 22 56 42 38 58Z', { f: 'paper' }),
    soft('M42 44L52 39M46 34L57 27M51 24L61 15'),
    stroke('M36 64Q46 32 64 6', 1.5),
    rect(24, 54, 22, 10),
    rect(20, 50, 30, 6, { rx: 2 }),
    path('M10 72Q10 62 20 62H50Q60 62 60 72V88Q60 94 54 94H16Q10 94 10 88Z'),
  ], ['feder', 'tinte', 'tintenfass', 'schreiben', 'quill', 'geschichte']),
  field('timetable', 'Stundenplan', 'Timetable', 200, 130, SKY, [
    rect(2, 2, 196, 126, { rx: 4, f: 'paper' }),
    path('M2 24V6Q2 2 6 2H194Q198 2 198 6V24Z'),
    path('M2 24H32V128H6Q2 128 2 124Z', { f: 'soft' }),
    stroke('M65.2 2V128M98.4 2V128M131.6 2V128M164.8 2V128M32 2V24M2 44.8H198M2 65.6H198M2 86.4H198M2 107.2H198', 1.2),
  ], ['stundenplan', 'woche', 'tabelle', 'timetable', 'schedule']),
  item('hand-bell', 'Schulglocke', 'Hand bell', 64, 90, '#fbbf24', [
    path('M26 4Q26 2 32 2Q38 2 38 4L36 24H28Z', { f: 'soft' }),
    circle(32, 82, 5, { f: 'line' }),
    path('M32 24C18 24 14 38 14 52C14 62 8 68 4 72H60C56 68 50 62 50 52C50 38 46 24 32 24Z'),
    rect(2, 70, 60, 8, { rx: 4 }),
  ], ['glocke', 'klingel', 'pause', 'bell', 'schulglocke']),

  // ---------- Maths ----------
  field('ruler', 'Lineal', 'Ruler', 120, 30, SAND, [
    rect(2, 2, 116, 26, { rx: 3 }),
    mark(Array.from({ length: 18 }, (_, i) => `M${8 + i * 6} 2V${i % 5 === 0 ? 14 : 9}`).join(''), 1.2),
  ], ['lineal', 'messen', 'geometrie', 'ruler', 'zentimeter']),
  item('set-square', 'Geodreieck', 'Set square', 124, 64, SKY, [
    path(through([[2, 62], [122, 62], [62, 2]])),
    mark('M22 62A40 40 0 0 1 102 62M54 62A8 8 0 0 1 70 62M62 54V22', 1.2),
    mark(Array.from({ length: 17 }, (_, k) => `M${14 + k * 6} 62V${k % 4 === 0 ? 54 : 58}`).join(''), 1.2),
  ], ['geodreieck', 'dreieck', 'winkel', 'geometrie', 'set square']),
  item('protractor', 'Winkelmesser', 'Protractor', 120, 64, SAND, [
    path('M2 62A58 58 0 0 1 118 62Z'),
    path('M32 62A28 28 0 0 1 88 62Z', { f: 'paper' }),
    mark(Array.from({ length: 19 }, (_, i) => {
      const a = Math.PI - (i * Math.PI) / 18
      const r0 = i % 3 === 0 ? 40 : 47
      const r1 = 55
      const p = (r: number) => `${Math.round((60 + Math.cos(a) * r) * 10) / 10} ${Math.round((62 - Math.sin(a) * r) * 10) / 10}`
      return `M${p(r0)}L${p(r1)}`
    }).join(''), 1.2),
  ], ['winkelmesser', 'winkel', 'grad', 'geometrie', 'protractor']),
  item('drawing-compass', 'Zirkel', 'Compasses', 70, 100, VIOLET, [
    rect(31, 2, 8, 14, { rx: 3 }),
    stroke('M14.5 83L11 97', 1.5),
    path(through([[30, 22], [36, 24], [17, 84], [12, 82]])),
    path(through([[34, 24], [40, 22], [56.8, 73.9], [49.2, 76.2]])),
    path(through([[56.8, 73.9], [49.2, 76.2], [53.2, 89.5], [60.8, 87.3]]), { f: 'paper' }),
    path(through([[53.2, 89.5], [60.8, 87.3], [59.3, 97]]), { f: 'line', w: 1 }),
    circle(35, 20, 8),
    circle(35, 20, 2.5, { f: 'paper' }),
  ], ['zirkel', 'kreis', 'geometrie', 'compasses', 'konstruieren']),
  item('calculator', 'Taschenrechner', 'Calculator', 60, 84, DARK, [
    rect(2, 2, 56, 80, { rx: 6 }),
    rect(8, 8, 44, 17, { rx: 2, f: 'paper' }),
    ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => rect(8 + c * 11.5, 32 + r * 12, 9, 9, { rx: 2, f: c === 3 ? 'soft' : 'paper', w: 1.2 }))),
  ], ['taschenrechner', 'rechnen', 'mathe', 'calculator', 'rechner']),
  field('axes', 'Koordinatensystem', 'Coordinate axes', 160, 120, 'none', [
    soft('M20 4V116M40 4V116M60 4V116M100 4V116M120 4V116M140 4V116M4 20H156M4 40H156M4 80H156M4 100H156', 1),
    stroke('M2 60H150M80 118V10', 2),
    stroke('M20 57V63M40 57V63M60 57V63M100 57V63M120 57V63M140 57V63M77 20H83M77 40H83M77 80H83M77 100H83', 1.5),
    path('M148 54L158 60L148 66Z', { f: 'line', w: 1 }),
    path('M74 12L80 2L86 12Z', { f: 'line', w: 1 }),
  ], ['koordinatensystem', 'achsen', 'graph', 'funktion', 'axes', 'mathe']),
  field('number-line', 'Zahlenstrahl', 'Number line', 240, 30, 'none', [
    stroke('M4 15H230', 2),
    stroke(Array.from({ length: 11 }, (_, i) => `M${14 + i * 21} ${i % 5 === 0 ? 5 : 9}V${i % 5 === 0 ? 25 : 21}`).join(''), 1.8),
    path('M226 8L238 15L226 22Z', { f: 'line', w: 1 }),
  ], ['zahlenstrahl', 'zahlen', 'rechnen', 'number line', 'mathe']),
  item('math-signs', 'Rechenzeichen', 'Math signs', 80, 80, '#fb923c', [
    rect(2, 2, 36, 36, { rx: 6 }),
    rect(42, 2, 36, 36, { rx: 6 }),
    rect(2, 42, 36, 36, { rx: 6 }),
    rect(42, 42, 36, 36, { rx: 6 }),
    onPaper('M20 11V29M11 20H29M51 20H69M14 54L26 66M26 54L14 66M51 60H69', 4),
    circle(60, 51.5, 2.8, { f: 'paper', s: 'none' }),
    circle(60, 68.5, 2.8, { f: 'paper', s: 'none' }),
  ], ['rechenzeichen', 'plus', 'minus', 'mal', 'geteilt', 'rechnen', 'math']),
  item('pi', 'Pi', 'Pi', 70, 64, VIOLET, [
    path('M2 22Q4 6 16 6H66V18H52V50Q52 56 58 56H64V62H54Q42 62 42 50V18H28L26 44Q24 62 10 62H6V54H9Q16 54 17 42L18 18H14Q9 18 7 24Z'),
  ], ['pi', 'kreiszahl', 'mathe', 'kreis', 'konstante']),
  field('square-root', 'Wurzel', 'Square root', 160, 70, 'none', [
    stroke('M2 42L12 36L26 66L44 4H158', 3),
  ], ['wurzel', 'quadratwurzel', 'mathe', 'square root', 'formel'], { x: 50 / 160, y: 10 / 70, w: 106 / 160, h: 58 / 70 }),
  item('abacus', 'Rechenrahmen', 'Abacus', 90, 80, RED, [
    rect(2, 2, 86, 76, { rx: 4, f: 'soft' }),
    rect(9, 9, 72, 62, { f: 'paper' }),
    stroke('M9 17.5H81M9 32.5H81M9 47.5H81M9 62.5H81', 1.5),
    ...[3, 1, 4, 2].flatMap((left, row) => Array.from({ length: 5 }, (_, i) => ellipse(i < left ? 15 + i * 10 : 75 - (4 - i) * 10, 17.5 + row * 15, 5, 6))),
  ], ['rechenrahmen', 'abakus', 'zaehlen', 'abacus', 'rechnen']),

  // ---------- Lab ----------
  item('flask', 'Kolben', 'Flask', 70, 90, GREEN, glass('M26 4H44V30L66 78Q68 86 60 86H10Q2 86 4 78L26 30Z', 'M14.1 56H55.9L66 78Q68 86 60 86H10Q2 86 4 78Z', [
    circle(28, 72, 3, { f: 'paper' }),
    circle(40, 65, 2, { f: 'paper' }),
    stroke('M22 4H48', 2.5),
  ]), ['kolben', 'erlenmeyer', 'chemie', 'labor', 'experiment', 'flask']),
  item('round-flask', 'Rundkolben', 'Round flask', 70, 92, VIOLET, glass('M26 4H44V35.5A28 28 0 1 1 26 35.5Z', 'M7.6 56A28 28 0 1 0 62.4 56Z', [
    circle(30, 76, 3, { f: 'paper' }),
    circle(42, 72, 2, { f: 'paper' }),
    stroke('M22 4H48', 2.5),
  ]), ['rundkolben', 'kolben', 'chemie', 'labor', 'flask']),
  item('beaker', 'Becherglas', 'Beaker', 68, 84, BLUE, glass('M2 4H64V76Q64 82 58 82H14Q8 82 8 76V10Z', 'M8 44H64V76Q64 82 58 82H14Q8 82 8 76Z', [
    stroke('M48 16H58M52 26H58M48 36H58', 1.5),
  ]), ['becherglas', 'becher', 'chemie', 'labor', 'beaker']),
  item('test-tube', 'Reagenzglas', 'Test tube', 30, 96, GREEN, glass('M6 6H24V82A9 9 0 0 1 6 82Z', 'M6 52H24V82A9 9 0 0 1 6 82Z', [stroke('M3 6H27', 2.5)]), ['reagenzglas', 'probe', 'chemie', 'labor', 'test tube']),
  item('test-tube-rack', 'Reagenzglasständer', 'Test tube rack', 100, 82, RED, [
    ...[[22, 42], [50, 26], [78, 52]].flatMap(([x, level]) => glass(`M${x - 7} 6H${x + 7}V64A7 7 0 0 1 ${x - 7} 64Z`, `M${x - 7} ${level}H${x + 7}V64A7 7 0 0 1 ${x - 7} 64Z`, [stroke(`M${x - 9} 6H${x + 9}`, 2.5)])),
    rect(6, 36, 6, 40, { f: 'soft' }),
    rect(88, 36, 6, 40, { f: 'soft' }),
    rect(2, 30, 96, 8, { rx: 2, f: 'soft' }),
    rect(2, 74, 96, 6, { rx: 2, f: 'soft' }),
  ], ['reagenzglas', 'staender', 'proben', 'labor', 'chemie']),
  item('measuring-cylinder', 'Messzylinder', 'Measuring cylinder', 44, 100, BLUE, [
    path('M4 98L10 88H34L40 98Z', { f: 'soft' }),
    ...glass('M6 3L12 9V88H34V3Z', 'M12 50H34V88H12Z', [stroke('M24 20H34M28 30H34M24 40H34M28 60H34M24 70H34M28 80H34', 1.2)]),
  ], ['messzylinder', 'messen', 'volumen', 'labor', 'chemie']),
  item('petri-dish', 'Petrischale', 'Petri dish', 90, 56, SAND, [
    path('M4 22V34A41 14 0 0 0 86 34V22Z', { f: 'paper' }),
    ellipse(45, 22, 41, 14, { f: 'paper' }),
    ellipse(45, 23, 34, 10),
    circle(32, 21, 3.5, { f: 'paper' }),
    circle(50, 26, 4.5, { f: 'paper' }),
    circle(60, 19, 2.5, { f: 'paper' }),
    circle(40, 28, 2, { f: 'paper' }),
  ], ['petrischale', 'bakterien', 'kultur', 'biologie', 'labor', 'petri']),
  item('pipette', 'Pipette', 'Pipette', 30, 100, RED, [
    ...glass('M10 26H20V70L16 86H14L10 70Z', 'M10 54H20V70L16 86H14L10 70Z', []),
    path('M7 22V12Q7 2 15 2Q23 2 23 12V22Z'),
    rect(5, 20, 20, 7, { rx: 2 }),
    path('M15 89Q19 94 19 96A4 4 0 0 1 11 96Q11 94 15 89Z'),
  ], ['pipette', 'tropfen', 'tropfer', 'labor', 'chemie']),
  item('bunsen-burner', 'Bunsenbrenner', 'Bunsen burner', 60, 100, BLUE, [
    path('M30 2C38 12 44 22 42 32C40 40 20 40 18 32C16 22 22 12 30 2Z'),
    path('M30 16C34 22 36 28 34 32C32 36 28 36 26 32C24 28 26 22 30 16Z', { f: 'paper' }),
    stroke('M36 82H56', 4),
    rect(24, 38, 12, 48, { f: 'soft' }),
    rect(20, 58, 20, 10, { rx: 2, f: 'soft' }),
    circle(30, 63, 2.5, { f: 'line' }),
    rect(6, 84, 48, 12, { rx: 3, f: 'soft' }),
  ], ['bunsenbrenner', 'brenner', 'flamme', 'labor', 'chemie', 'feuer']),

  // ---------- Science ----------
  item('goggles', 'Schutzbrille', 'Safety goggles', 100, 50, SKY, [
    stroke('M2 24H98', 4),
    path('M10 8H90Q96 8 96 16V32Q96 42 86 42H64Q58 42 55 35Q50 28 45 35Q42 42 36 42H14Q4 42 4 32V16Q4 8 10 8Z'),
    path('M15 14H43Q46 14 46 18V27Q42 36 34 36H16Q10 36 10 30V19Q10 14 15 14Z', { f: 'paper' }),
    path('M85 14H57Q54 14 54 18V27Q58 36 66 36H84Q90 36 90 30V19Q90 14 85 14Z', { f: 'paper' }),
    soft('M16 26L24 18M62 26L70 18', 2.5),
  ], ['schutzbrille', 'brille', 'sicherheit', 'labor', 'goggles']),
  item('microscope', 'Mikroskop', 'Microscope', 80, 100, BLUE, [
    path('M50 88V64Q50 46 38 34L44 28Q60 44 60 64V88Z'),
    path(through([[14.7, 52], [33.4, 7.7], [46.6, 12.3], [27.9, 56.6]])),
    path(through([[35.3, 8.4], [37.9, 0.9], [47.3, 4.1], [44.7, 11.6]]), { f: 'soft' }),
    rect(17, 54, 9, 9, { rx: 1, f: 'soft' }),
    rect(10, 62, 48, 6, { rx: 2 }),
    rect(6, 88, 66, 10, { rx: 4 }),
    circle(55, 52, 6, { f: 'paper' }),
  ], ['mikroskop', 'biologie', 'labor', 'vergroessern', 'microscope']),
  item('magnifying-glass', 'Lupe', 'Magnifying glass', 90, 90, '#fbbf24', [
    path(through([[64.2, 55.8], [88.2, 79.8], [79.8, 88.2], [55.8, 64.2]])),
    path(through([[54.8, 49.2], [62.8, 57.2], [57.2, 62.8], [49.2, 54.8]]), { f: 'soft' }),
    circle(34, 34, 31),
    circle(34, 34, 23, { f: 'paper' }),
    soft('M19 30A15 15 0 0 1 30 19', 3),
  ], ['lupe', 'vergroesserungsglas', 'untersuchen', 'forschen', 'magnifying glass']),
  item('atom', 'Atom', 'Atom', 90, 90, VIOLET, [
    ...tube(orbit(45, 45, 41, 14, 0)),
    ...tube(orbit(45, 45, 41, 14, 60)),
    ...tube(orbit(45, 45, 41, 14, -60)),
    circle(45, 45, 8),
  ], ['atom', 'physik', 'kern', 'elektron', 'wissenschaft', 'science']),
  item('molecule', 'Molekül', 'Molecule', 90, 80, RED, [
    stroke('M45 44L15 18M45 44L77 18M45 44L66 68M45 44L16 66', 4),
    circle(15, 18, 11, { f: 'paper' }),
    circle(77, 18, 10, { f: 'paper' }),
    circle(66, 68, 9, { f: 'paper' }),
    circle(16, 66, 8, { f: 'paper' }),
    circle(45, 44, 17),
    mark('M36 38A11 11 0 0 1 44 33', 2.5),
  ], ['molekuel', 'chemie', 'verbindung', 'teilchen', 'molecule']),
  item('dna', 'DNA', 'DNA', 56, 100, VIOLET, [
    stroke('M10.0 2.0H46.0M13.7 13.9H42.3M18.7 19.2H37.3M37.3 32.8H18.7M42.3 38.1H13.7M46.0 50.0H10.0M42.3 61.9H13.7M37.3 67.2H18.7M18.7 80.8H37.3M13.7 86.1H42.3M10.0 98.0H46.0', 2.5),
    ...tube('M10 2C10 26 46 26 46 50C46 74 10 74 10 98', 7, 3.6),
    ...tube('M46 2C46 26 10 26 10 50C10 74 46 74 46 98', 7, 3.6),
  ], ['dna', 'gene', 'erbgut', 'biologie', 'helix']),
  item('cell', 'Zelle', 'Cell', 100, 76, GREEN, [
    path('M50 4C74 2 96 16 96 36C98 58 78 74 52 72C26 76 4 62 4 40C2 18 24 6 50 4Z'),
    circle(44, 36, 15, { f: 'paper' }),
    circle(48, 32, 5, { f: 'soft' }),
    ellipse(76, 50, 11, 6, { f: 'paper' }),
    stroke('M68 50Q71 46 74 50T80 50T85 50', 1.2),
    circle(22, 56, 5, { f: 'paper' }),
    circle(72, 22, 2.5, { f: 'ink', s: 'none' }),
    circle(24, 24, 2.5, { f: 'ink', s: 'none' }),
    circle(84, 32, 2, { f: 'ink', s: 'none' }),
  ], ['zelle', 'zellkern', 'biologie', 'cell', 'leben']),
  item('bacterium', 'Bakterie', 'Bacterium', 100, 52, '#2dd4bf', [
    stroke('M22 22Q16 12 10 18T2 14M22 30Q16 40 10 34T2 38M80 26Q86 18 91 26T98 24', 2),
    rect(20, 8, 62, 36, { rx: 18 }),
    mark('M36 26Q42 18 48 26T60 26T70 24', 2),
    circle(32, 34, 2.2, { f: 'ink', s: 'none' }),
    circle(66, 16, 2.2, { f: 'ink', s: 'none' }),
  ], ['bakterie', 'keim', 'mikrobe', 'biologie', 'bacterium']),
  item('brain', 'Gehirn', 'Brain', 100, 80, '#f472b6', [
    path('M56 62L58 78H66L68 62Z'),
    ellipse(76, 62, 13, 9),
    mark('M66 60Q76 64 86 60', 1.5),
    path('M30 66C14 66 4 54 6 40C4 24 18 10 34 10C42 4 58 2 70 8C86 10 96 22 94 38C98 52 88 62 76 60C70 66 62 68 56 64C48 70 38 70 30 66Z'),
    mark('M24 22Q32 28 28 38M44 12Q42 24 52 28M68 14Q62 26 72 30M84 24Q78 38 88 42M18 48Q30 44 36 54M46 42Q58 40 62 52', 2),
  ], ['gehirn', 'denken', 'lernen', 'kopf', 'brain', 'psychologie']),
  item('magnet', 'Magnet', 'Magnet', 80, 88, RED, [
    path('M4 2H28V48A12 12 0 0 0 52 48V2H76V48A36 36 0 0 1 4 48Z'),
    rect(4, 2, 24, 16, { f: 'paper' }),
    rect(52, 2, 24, 16, { f: 'paper' }),
  ], ['magnet', 'magnetismus', 'anziehung', 'physik', 'hufeisen']),
  item('prism', 'Prisma (Optik)', 'Prism', 120, 80, '#fbbf24', [
    path(through([[61.5, 40], [118, 12], [118, 72]])),
    mark('M61.5 40L118 32M61.5 40L118 52', 1.5),
    path(through([[44, 6], [78, 72], [10, 72]]), { f: 'soft' }),
    stroke('M23.4 46L61.5 40', 1.5),
    stroke('M2 54L23.4 46', 3),
  ], ['prisma', 'licht', 'regenbogen', 'optik', 'spektrum', 'prism']),
  item('telescope', 'Teleskop', 'Telescope', 100, 96, BLUE, [
    stroke('M50 50L26 94M50 50V94M50 50L74 94', 3),
    path(through([[16.4, 57.5], [9.7, 61.9], [12.9, 66.9], [19.6, 62.5]]), { f: 'soft' }),
    path(through([[14.7, 55], [79.1, 9.5], [88.9, 24.5], [21.3, 65]])),
    path(through([[78.5, 8.6], [81.9, 6.4], [92.9, 23.2], [89.5, 25.4]]), { f: 'paper' }),
    circle(50, 50, 4, { f: 'line' }),
  ], ['teleskop', 'fernrohr', 'sterne', 'astronomie', 'telescope']),
  item('globe', 'Globus', 'Globe', 80, 96, BLUE, [
    rect(37, 76, 6, 12, { f: 'soft' }),
    rect(18, 86, 44, 8, { rx: 3, f: 'soft' }),
    stroke('M38 4A36 36 0 0 1 38 76', 4),
    circle(38, 40, 30),
    path('M22 22C28 16 38 18 36 26C34 32 26 30 24 38C20 42 14 36 16 30C16 26 18 24 22 22Z', { f: 'paper' }),
    path('M44 40C52 36 60 40 58 50C56 58 48 62 44 56C42 50 40 44 44 40Z', { f: 'paper' }),
    path('M48 18C52 15 58 19 56 24C52 27 47 24 48 18Z', { f: 'paper' }),
  ], ['globus', 'erde', 'erdkunde', 'geografie', 'welt', 'globe']),
  item('school-cone', 'Schultüte', 'School cone', 64, 100, '#f472b6', [
    path('M6 34C6 24 18 19 27 17C22 11 25 4 32 9C39 4 42 11 37 17C46 19 58 24 58 34Z', { f: 'paper' }),
    path('M32 17L20 12L22 22ZM32 17L44 12L42 22Z'),
    path('M4 34L32 98L60 34Z'),
    rect(2, 28, 60, 8, { rx: 3 }),
    path(through(starPoints(5, 32, 56, 9, 4)), { f: 'paper' }),
    mark('M18 70L40 66M24 82L36 80', 2),
  ], ['schultuete', 'einschulung', 'zuckertuete', 'first day', 'school cone']),
  {
    id: 'element', name: { de: 'Element', en: 'Element' }, words: ['element', 'periodensystem', 'chemie', 'symbol'], vw: 80, vh: 80, keep: true, word: 'H',
    elements: [rect(2, 2, 76, 76, { rx: 4 }), mark('M10 14L14 10V22', 2), mark('M24 68H56', 2)],
    text: { x: 0.12, y: 0.2, w: 0.76, h: 0.6 }, fill: SKY,
  },
]
