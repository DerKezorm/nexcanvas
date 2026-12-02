/**
 * Music and arts: notes, clef and staff, instruments (strings, keys, drums, brass, wind), stage microphone and
 * metronome, painting things (palette, brush, easel, tube, framed picture), a bust, theatre, film and ballet.
 */
import { BELOW, circle, ellipse, mark, path, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'arts', name: { de: 'Musik und Kunst', en: 'Music and arts' } }

const VIOLET = '#a78bfa'
const ORANGE = '#fb923c'
const PEACH = '#fdba74'
const RED = '#f87171'
const GOLD = '#fbbf24'
const SAND = '#fde68a'
const BLUE = '#60a5fa'
const GREY = '#a1a1aa'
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

const dark = { f: 'line', s: 'none' } as const
const r1 = (n: number) => Math.round(n * 10) / 10

/** An ellipse turned by `deg` around cx, cy, as a path (a note head). */
function tilted(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const a = (deg * Math.PI) / 180
  const x = r1(rx * Math.cos(a))
  const y = r1(rx * Math.sin(a))
  return `M${cx + x} ${cy + y}A${rx} ${ry} ${deg} 1 0 ${cx - x} ${cy - y}A${rx} ${ry} ${deg} 1 0 ${cx + x} ${cy + y}Z`
}

/** A note head around cx, cy, `s` its size (1 = 25 units wide). */
const head = (cx: number, cy: number, s = 1, look: { f?: 'fill' | 'line' } = {}): ShapeElement => path(tilted(cx, cy, 13 * s, 9 * s, -22), { f: look.f ?? 'fill' })

/** A coloured tube: the dark line with the fill inside (brass, a clef). */
const tube = (d: string, outer = 8, inner = 4.4): ShapeElement[] => [stroke(d, outer), path(d, { f: 'none', s: 'fill', w: inner })]

/** The treble clef in a 56 by 120 box, moved to ox, oy and scaled by s. */
function clefPath(ox: number, oy: number, s: number): string {
  const p = (x: number, y: number) => `${r1(ox + x * s)} ${r1(oy + y * s)}`
  return `M${p(30, 78)}C${p(22, 78)} ${p(20, 70)} ${p(26, 66)}C${p(34, 62)} ${p(44, 68)} ${p(42, 80)}C${p(40, 92)} ${p(18, 94)} ${p(12, 82)}`
    + `C${p(6, 70)} ${p(14, 58)} ${p(24, 50)}C${p(36, 40)} ${p(42, 28)} ${p(38, 16)}C${p(34, 4)} ${p(24, 6)} ${p(24, 20)}`
    + `L${p(32, 104)}C${p(34, 116)} ${p(20, 118)} ${p(18, 108)}`
}

/** Points turned by `deg` degrees around cx, cy. */
const turn = (cx: number, cy: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return ([x, y]: [number, number]): [number, number] => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]
}

/** A path drawn around 0, 0, turned by `deg` and moved to dx, dy; only M, L, Q, C and Z, so every number pair is a point. */
function move(d: string, dx: number, dy: number, deg = 0): string {
  const a = (deg * Math.PI) / 180
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? []
  let out = ''
  for (let i = 0; i < tokens.length; ) {
    if (/[A-Za-z]/.test(tokens[i])) {
      out += tokens[i]
      i += 1
      continue
    }
    const x = Number(tokens[i])
    const y = Number(tokens[i + 1])
    out += `${r1(dx + x * Math.cos(a) - y * Math.sin(a))} ${r1(dy + x * Math.sin(a) + y * Math.cos(a))} `
    i += 2
  }
  return out.replace(/ ([A-Za-z])/g, '$1').trim()
}

/** A drum as a short cylinder: body in the fill, the skin on top in paper. */
const drumAt = (cx: number, top: number, rx: number, ry: number, h: number): ShapeElement[] => [
  path(`M${cx - rx} ${top}V${top + h}A${rx} ${ry} 0 0 0 ${cx + rx} ${top + h}V${top}Z`),
  ellipse(cx, top, rx, ry, { f: 'paper' }),
]

// ---------- Notes ----------
const notes: ShapeDef[] = [
  item('note-eighth', 'Achtelnote', 'Eighth note', 50, 84, VIOLET, [
    stroke('M27 70V4', 3),
    path('M27 3C28 16 48 22 45 46C42 34 36 30 27 28Z'),
    head(15, 70),
  ], ['note', 'achtel', 'musik', 'music', 'ton']),
  item('note-quarter', 'Viertelnote', 'Quarter note', 32, 84, VIOLET, [
    stroke('M27 70V4', 3),
    head(15, 70),
  ], ['note', 'viertel', 'musik', 'music', 'ton']),
  item('notes', 'Noten', 'Music notes', 66, 84, VIOLET, [
    stroke('M27 70V12M63 62V4', 3),
    path(through([[25.5, 8], [64.5, 0], [64.5, 12], [25.5, 20]]), dark),
    head(15, 70),
    head(51, 62),
  ], ['noten', 'musik', 'lied', 'melodie', 'music', 'song']),
  item('treble-clef', 'Notenschlüssel', 'Treble clef', 56, 124, VIOLET, [
    ...tube(clefPath(0, 0, 1), 9, 4.6),
    circle(20, 108, 6),
  ], ['violinschluessel', 'notenschluessel', 'clef', 'musik', 'music']),
  item('staff', 'Notenzeile', 'Staff', 160, 66, VIOLET, [
    stroke('M2 12H158M2 22H158M2 32H158M2 42H158M2 52H158', 1.4),
    stroke('M158 12V52', 2.5),
    ...tube(clefPath(-1, 0, 0.53), 5.5, 2.6),
    circle(9.6, 57.2, 3.4),
    stroke('M66 42V14M94 32V6M122 37V9', 2.2),
    head(58, 42, 0.62),
    head(86, 32, 0.62),
    head(114, 37, 0.62),
  ], ['notenzeile', 'notensystem', 'notenlinien', 'staff', 'noten', 'musik']),
]

// ---------- Instruments ----------
const instruments: ShapeDef[] = [
  item('guitar', 'Gitarre', 'Guitar', 56, 120, PEACH, [
    rect(22, 2, 12, 16, { rx: 3 }),
    rect(24.5, 16, 7, 34),
    path('M28 44C14 44 8 52 10 62C11 68 15 72 14 76C4 80 2 90 4 98C8 112 20 118 28 118C36 118 48 112 52 98C54 90 52 80 42 76C41 72 45 68 46 62C48 52 42 44 28 44Z'),
    circle(28, 72, 7.5, dark),
    rect(24.5, 40, 7, 26, { f: 'soft' }),
    rect(19, 97, 18, 6, { rx: 2, ...dark }),
    path('M26.5 18V100M29.5 18V100', { f: 'none', s: 'ink', w: 1 }),
  ], ['gitarre', 'akustikgitarre', 'guitar', 'saiten', 'musik']),
  item('electric-guitar', 'E-Gitarre', 'Electric guitar', 60, 124, RED, [
    rect(23, 2, 14, 16, { rx: 3 }),
    rect(26, 16, 8, 64, { f: 'soft' }),
    path('M18 60C14 52 6 54 6 64C6 72 12 78 10 86C6 96 4 106 10 114C16 122 40 124 50 114C56 106 54 96 50 90C48 84 52 78 54 70C56 60 50 56 46 62C42 68 36 70 30 70C24 70 20 66 18 60Z'),
    rect(26, 60, 8, 14, { f: 'soft' }),
    rect(21, 78, 18, 6, { rx: 1.5, f: 'paper' }),
    rect(21, 90, 18, 6, { rx: 1.5, f: 'paper' }),
    rect(22, 102, 16, 4, { rx: 1, ...dark }),
    circle(45, 104, 3.2, { f: 'paper' }),
    circle(41, 113, 3.2, { f: 'paper' }),
  ], ['e-gitarre', 'gitarre', 'rock', 'electric guitar', 'band']),
  item('violin', 'Geige', 'Violin', 56, 120, ORANGE, [
    rect(24.5, 10, 7, 14, { rx: 2 }),
    circle(28, 8, 6),
    path('M28 38C16 38 10 44 10 54C10 62 16 64 18 68C19 72 19 80 18 84C14 86 6 90 6 102C6 114 18 118 28 118C38 118 50 114 50 102C50 90 42 86 38 84C37 80 37 72 38 68C40 64 46 62 46 54C46 44 40 38 28 38Z'),
    mark('M18 80C15 88 22 92 18 99M38 80C41 88 34 92 38 99', 2),
    rect(25.5, 20, 5, 68, { rx: 2, ...dark }),
    path('M24 100H32L30.5 114H25.5Z', dark),
    rect(20, 93, 16, 3, { rx: 1, f: 'paper' }),
  ], ['geige', 'violine', 'violin', 'streicher', 'orchester']),
  item('piano-keys', 'Klaviertasten', 'Piano keys', 120, 72, DARK, [
    rect(2, 2, 116, 68, { rx: 5 }),
    rect(8, 18, 104, 46, { f: 'paper' }),
    stroke([1, 2, 3, 4, 5, 6].map((i) => `M${r1(8 + (i * 104) / 7)} 18V64`).join(''), 1.5),
    ...[1, 2, 4, 5, 6].map((i) => rect(r1(8 + (i * 104) / 7 - 4.5), 18, 9, 27, { rx: 1, ...dark })),
    circle(16, 10, 2.6, { f: 'paper', s: 'none' }),
    circle(25, 10, 2.6, { f: 'paper', s: 'none' }),
  ], ['klavier', 'keyboard', 'tasten', 'piano', 'keys']),
  item('drum', 'Trommel', 'Drum', 90, 84, RED, [
    ...drumAt(45, 34, 40, 11, 36),
    mark('M5 62A40 11 0 0 0 85 62', 2),
    mark('M8 41L20 66M20 66L32 44M32 44L45 70M45 70L58 44M58 44L70 66M70 66L82 41', 1.5),
    stroke('M14 6L50 30M76 6L40 30', 4),
    circle(13, 5.5, 4, dark),
    circle(77, 5.5, 4, dark),
  ], ['trommel', 'drum', 'schlagzeug', 'rhythmus', 'trommelstoecke']),
  item('drum-kit', 'Schlagzeug', 'Drum kit', 124, 92, BLUE, [
    stroke('M14 34V88M6 88L14 80L22 88', 2),
    stroke('M110 22V88M102 88L110 80L118 88', 2),
    ellipse(14, 30, 12, 3.5, { f: 'soft' }),
    ellipse(14, 35, 12, 3.5, { f: 'soft' }),
    ellipse(110, 20, 13, 4, { f: 'soft' }),
    ...drumAt(46, 30, 13, 4, 14),
    ...drumAt(80, 30, 13, 4, 14),
    circle(63, 60, 30),
    circle(63, 60, 21, { f: 'paper' }),
    ...drumAt(28, 60, 15, 4.5, 14),
    ...drumAt(100, 56, 14, 4.5, 24),
    stroke('M90 86V90M110 86V90', 2),
  ], ['schlagzeug', 'drums', 'drum kit', 'band', 'trommeln']),
  item('trumpet', 'Trompete', 'Trumpet', 124, 54, GOLD, [
    ...tube('M40 22C24 22 24 42 40 42H70C84 42 84 22 70 22'),
    ...tube('M12 22H86'),
    path('M3 15L12 19V25L3 29Z', dark),
    path('M84 17C98 17 110 11 121 3V43C110 35 98 28 84 28Z'),
    ...[44, 54, 64].flatMap((x) => [rect(x, 10, 7, 38, { rx: 2 }), rect(x - 1, 4, 9, 6, { rx: 2, f: 'paper' })]),
  ], ['trompete', 'trumpet', 'blech', 'brass', 'blasinstrument']),
  item('saxophone', 'Saxophon', 'Saxophone', 64, 116, GOLD, [
    ...tube('M30 22C30 10 22 6 12 8', 9, 4.6),
    path('M4 5L12 4L13 12L5 13Z', dark),
    path('M24 20H36L38 82C38 92 46 92 46 84V68L41 56H63L58 68V88C58 110 22 112 22 92Z'),
    ellipse(52, 56, 11, 3.5, { f: 'paper' }),
    ...[34, 46, 58, 70].map((y, i) => circle(31 + i * 0.6, y, 3.4, { f: 'paper' })),
  ], ['saxophon', 'saxophone', 'jazz', 'blasinstrument', 'sax']),
  item('harp', 'Harfe', 'Harp', 84, 116, GOLD, [
    path('M6 110V18C6 6 16 4 24 8C40 16 60 22 76 24C82 25 83 32 79 36L28 110Z'),
    path('M17 96V24L64 37L23 96Z', { f: 'paper' }),
    stroke([24, 31, 38, 45, 52, 59].map((x) => `M${x} ${r1(24 + (x - 17) * 0.277)}V${r1(37 + (64 - x) * 1.44)}`).join(''), 1.2),
    rect(2, 106, 34, 8, { rx: 2 }),
  ], ['harfe', 'harp', 'saiten', 'orchester', 'zupfen']),
  item('xylophone', 'Xylophon', 'Xylophone', 116, 84, BLUE, [
    stroke('M4 24L112 30M4 52L112 46', 3),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => rect(6 + i * 13.4, 12 + i * 2.6, 10, 52 - i * 5.2, { rx: 2 })),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => circle(11 + i * 13.4, 38, 1.6, dark)),
    stroke('M46 82L72 62M66 82L94 64', 3),
    circle(73, 61, 5, dark),
    circle(95, 63, 5, dark),
  ], ['xylophon', 'glockenspiel', 'xylophone', 'kinder', 'musik']),
  item('accordion', 'Akkordeon', 'Accordion', 112, 80, RED, [
    path('M24 10H88V70H24Z', { f: 'paper' }),
    stroke('M32 10V70M40 10V70M48 10V70M56 10V70M64 10V70M72 10V70M80 10V70', 1.4),
    path('M24 10L28 6L32 10L36 6L40 10L44 6L48 10L52 6L56 10L60 6L64 10L68 6L72 10L76 6L80 10L84 6L88 10', { f: 'none', w: 1.6 }),
    path('M24 70L28 74L32 70L36 74L40 70L44 74L48 70L52 74L56 70L60 74L64 70L68 74L72 70L76 74L80 70L84 74L88 70', { f: 'none', w: 1.6 }),
    rect(2, 4, 24, 72, { rx: 4 }),
    rect(7, 10, 12, 60, { rx: 1, f: 'paper' }),
    ...[0, 1, 2, 3, 4].map((i) => rect(13, 14 + i * 11.5, 6, 6, dark)),
    rect(86, 4, 24, 72, { rx: 4 }),
    ...[0, 1, 2, 3, 4].flatMap((i) => [circle(94, 16 + i * 12, 2.6, { f: 'paper' }), circle(102, 22 + i * 12, 2.6, { f: 'paper' })]),
  ], ['akkordeon', 'ziehharmonika', 'accordion', 'quetschkommode', 'volksmusik']),
  item('microphone', 'Mikrofon', 'Microphone', 64, 124, GREY, [
    stroke('M32 56V114', 3.5),
    stroke('M32 112L14 122M32 112L50 122M32 112V122', 3),
    rect(26, 50, 12, 10, { rx: 2, ...dark }),
    path('M24 28H40L37 58H27Z', dark),
    rect(21, 25, 22, 6, { rx: 3 }),
    circle(32, 15, 13),
    mark('M20 10H44M19 16H45M21 22H43M27 3V27M37 3V27', 1.2),
  ], ['mikrofon', 'microphone', 'singen', 'buehne', 'karaoke', 'mic']),
  item('metronome', 'Metronom', 'Metronome', 76, 100, PEACH, [
    path('M26 4H50L72 90H4Z'),
    path('M30 12H46L60 74H16Z', { f: 'paper' }),
    stroke('M38 18V70', 1.2),
    stroke('M38 74L54 16', 3),
    path(through(([[44, 26], [54, 29], [51, 37], [41, 34]] as [number, number][]).map(turn(48, 31, -2))), dark),
    rect(2, 70, 72, 26, { rx: 4 }),
    circle(38, 82, 4, { f: 'paper' }),
  ], ['metronom', 'takt', 'tempo', 'metronome', 'rhythmus']),
]

/** A maraca leaning by `deg` around the point where both handles cross. */
const maraca = (deg: number): ShapeElement[] => {
  const [cx, cy] = turn(0, 0, deg)([0, -52])
  return [
    path(move('M-3.5 -32L3.5 -32L3 18L-3 18Z', 46, 78, deg), dark),
    path(tilted(r1(46 + cx), r1(78 + cy), 16, 20, deg)),
    mark(move('M-15 -56Q0 -49 15 -56M-13 -44L-6.5 -49L0 -44L6.5 -49L13 -44', 46, 78, deg), 2),
  ]
}

/** A theatre mask around 0, 0: the face, two eyes and the mouth, happy or sad. */
const mask = (dx: number, dy: number, deg: number, happy: boolean): ShapeElement[] => {
  const at = (d: string) => move(d, dx, dy, deg)
  const eyes = happy ? 'M-18 -4Q-10 -15 -3 -4Q-10 -9 -18 -4ZM3 -4Q10 -15 18 -4Q10 -9 3 -4Z' : 'M-18 -11Q-10 -14 -3 -6Q-11 -2 -18 -11ZM3 -6Q10 -14 18 -11Q11 -2 3 -6Z'
  const mouth = happy ? 'M-15 9Q0 30 15 9Q0 16 -15 9Z' : 'M-12 24Q0 4 12 24Q0 17 -12 24Z'
  return [
    path(at('M0 -30C18 -30 27 -22 27 -6C27 14 14 30 0 34C-14 30 -27 14 -27 -6C-27 -22 -18 -30 0 -30Z'), { f: happy ? 'fill' : 'paper' }),
    path(at(eyes), dark),
    path(at(mouth), dark),
  ]
}

/** Scallops along the top of a curtain from x0 to x1, `n` of them hanging to y. */
const scallops = (x0: number, x1: number, top: number, y: number, n: number) => {
  const step = (x1 - x0) / n
  let d = `M${x0} ${top}H${x1}V${y}`
  for (let i = n - 1; i >= 0; i--) d += `Q${r1(x0 + step * (i + 0.5))} ${y + 12} ${r1(x0 + step * i)} ${y}`
  return d + 'Z'
}

// ---------- Painting, stage and film ----------
const arts: ShapeDef[] = [
  item('palette', 'Farbpalette', 'Palette', 100, 80, SAND, [
    path('M50 4C24 4 4 20 4 42C4 62 22 76 42 76C50 76 52 70 48 64C44 58 48 52 56 52H70C86 52 96 42 96 32C96 16 76 4 50 4Z'),
    ellipse(30, 58, 7, 6, { f: 'paper' }),
    circle(25, 32, 7, dark),
    circle(44, 18, 7, { f: 'paper' }),
    circle(66, 18, 7, dark),
    circle(80, 34, 7, { f: 'paper' }),
  ], ['palette', 'malen', 'farbe', 'kunst', 'paint', 'art']),
  item('paintbrush', 'Künstlerpinsel', 'Paintbrush', 96, 96, BLUE, [
    path(move('M-14 -5L58 -3C62 -3 64 -1.5 64 0C64 1.5 62 3 58 3L-14 5Z', 48, 48, -45)),
    path(move('M-26 -6L-12 -6L-12 6L-26 6Z', 48, 48, -45), { f: 'soft' }),
    path(move('M-26 -6C-40 -6 -52 -3 -60 0C-52 3 -40 6 -26 6Z', 48, 48, -45), dark),
    path(move('M-46 -4.2C-52 -3 -56 -1.5 -60 0C-56 1.5 -52 3 -46 4.2Z', 48, 48, -45)),
  ], ['pinsel', 'kuenstlerpinsel', 'malen', 'brush', 'paintbrush', 'kunst']),
  item('easel', 'Staffelei', 'Easel', 90, 120, PEACH, [
    ...tube('M45 6V116', 7, 3.4),
    ...tube('M45 4L10 116M45 4L80 116', 8, 4.4),
    rect(10, 18, 70, 52, { f: 'paper' }),
    path('M10 70L32 42L46 58L56 48L80 70Z'),
    circle(64, 32, 6),
    rect(4, 68, 82, 8, { rx: 2 }),
    rect(38, 10, 14, 10, { rx: 2 }),
  ], ['staffelei', 'leinwand', 'malen', 'easel', 'canvas', 'kunst']),
  item('paint-tube', 'Farbtube', 'Paint tube', 110, 50, RED, [
    path('M12 6L70 9C77 9 82 15 82 25C82 35 77 41 70 41L12 44Z'),
    rect(28, 15, 32, 20, { rx: 2, f: 'paper' }),
    rect(34, 20, 10, 10, { rx: 1 }),
    rect(80, 17, 10, 16, { f: 'soft' }),
    rect(88, 12, 20, 26, { rx: 3, ...dark }),
    rect(2, 4, 12, 42, { rx: 2 }),
    mark('M6 10V40M10 10V40', 1.5),
  ], ['farbtube', 'tube', 'farbe', 'oelfarbe', 'paint', 'malen']),
  item('framed-picture', 'Gemälde', 'Framed picture', 100, 96, GOLD, [
    stroke('M28 18L50 4L72 18', 1.6),
    circle(50, 4, 2.6, dark),
    rect(2, 14, 96, 80, { rx: 3 }),
    mark('M9 21H91V87H9Z', 1.5),
    rect(14, 26, 72, 56, { f: 'paper' }),
    path('M14 82L36 52L50 68L62 56L86 82Z'),
    circle(68, 40, 6),
  ], ['gemaelde', 'bild', 'bilderrahmen', 'museum', 'painting', 'kunst']),
  item('bust', 'Büste', 'Bust', 80, 112, GREY, [
    rect(14, 96, 52, 14, { rx: 2 }),
    path('M26 86H54L58 96H22Z'),
    path('M8 86C8 68 20 62 31 60V50H49V60C60 62 72 68 72 86Z'),
    circle(40, 31, 19),
    path('M21 30C18 12 30 8 40 10C50 8 62 12 59 30C56 22 50 18 40 19C30 18 24 22 21 30Z', { f: 'soft' }),
    mark('M32 33Q34.5 31 37 33M43 33Q45.5 31 48 33M40 34V40M36 44Q40 46 44 44', 1.5),
  ], ['bueste', 'skulptur', 'statue', 'museum', 'bust', 'kunst']),
  item('theater-masks', 'Theatermasken', 'Theatre masks', 110, 88, SAND, [
    ...mask(74, 40, 14, false),
    ...mask(36, 50, -12, true),
  ], ['theater', 'masken', 'schauspiel', 'drama', 'komoedie', 'masks']),
  {
    id: 'stage', name: { de: 'Bühne', en: 'Stage' }, words: ['buehne', 'vorhang', 'theater', 'auftritt', 'stage', 'curtain'], vw: 150, vh: 104,
    elements: [
      rect(2, 2, 146, 86, { f: 'paper' }),
      path('M2 88H148L140 102H10Z', { f: 'soft' }),
      path('M2 2H40C36 30 30 46 34 58C26 62 22 74 24 88H2Z'),
      mark('M14 18C14 40 12 60 12 84M26 18C24 36 22 48 26 58', 1.4),
      path('M148 2H110C114 30 120 46 116 58C124 62 128 74 126 88H148Z'),
      mark('M136 18C136 40 138 60 138 84M124 18C126 36 128 48 124 58', 1.4),
      rect(28, 54, 9, 7, { rx: 2, ...dark }),
      rect(113, 54, 9, 7, { rx: 2, ...dark }),
      path(scallops(2, 148, 2, 16, 6)),
    ],
    text: { x: 44 / 150, y: 26 / 104, w: 62 / 150, h: 54 / 104 }, fill: RED,
  },
  item('clapperboard', 'Filmklappe', 'Clapperboard', 96, 92, DARK, [
    rect(4, 34, 88, 56, { rx: 3 }),
    rect(4, 34, 88, 14),
    ...[10, 32, 54, 76].map((x) => path(through([[x, 34], [x + 10, 34], [x + 4, 48], [x - 6, 48]].map(([px, py]) => [Math.max(4, Math.min(92, px)), py] as [number, number])), { f: 'paper', s: 'none' })),
    mark('M12 62H84M12 76H84M48 48V90', 1.6),
    path(move('M0 -14L88 -14L88 0L0 0Z', 4, 32, -16)),
    ...[10, 32, 54, 76].map((x) => path(move(`M${x - 4} -14L${x + 6} -14L${x} 0L${x - 10} 0Z`, 4, 32, -16), { f: 'paper', s: 'none' })),
    circle(8, 32, 3, { f: 'paper' }),
  ], ['filmklappe', 'film', 'kino', 'dreh', 'clapperboard', 'movie']),
  item('film-reel', 'Filmrolle', 'Film reel', 112, 92, GREY, [
    rect(40, 76, 70, 14, dark),
    ...[0, 1, 2, 3, 4].map((i) => rect(56 + i * 11, 79.5, 6, 7, { rx: 1, f: 'paper', s: 'none' })),
    circle(46, 46, 42),
    ...[0, 1, 2, 3, 4].map((i) => {
      const [x, y] = turn(46, 46, i * 72)([46, 22])
      return circle(r1(x), r1(y), 10, { f: 'paper' })
    }),
    circle(46, 46, 6, { f: 'paper' }),
    circle(46, 46, 2.4, dark),
  ], ['filmrolle', 'film', 'kino', 'spule', 'reel', 'movie']),
  item('ballet-shoe', 'Ballettschuh', 'Ballet shoe', 112, 76, '#f472b6', [
    ...tube('M26 44C34 30 48 18 64 10C70 7 74 10 70 16', 6, 3),
    ...tube('M54 44C46 30 32 18 16 10C10 7 6 10 10 16', 6, 3),
    path('M6 54C6 42 18 38 30 41C46 45 62 43 76 40C94 36 106 44 106 56C106 68 96 72 84 72H20C10 72 6 66 6 54Z'),
    path('M18 46C34 42 52 48 68 45C58 54 30 54 18 46Z', { f: 'soft' }),
    mark('M18 72H92', 2),
    mark('M90 42C97 48 99 60 95 70', 1.5),
  ], ['ballett', 'spitzenschuh', 'tanz', 'ballet', 'dance', 'schuh']),
  item('maracas', 'Rasseln', 'Maracas', 92, 100, ORANGE, [
    ...maraca(24),
    ...maraca(-24),
  ], ['rasseln', 'maracas', 'rhythmus', 'percussion', 'karneval']),
]

export const SHAPES: ShapeDef[] = [...notes, ...instruments, ...arts]
