/**
 * More project management: status marks (planned, in review, cancelled, paused), roles as person badges (owner,
 * facilitator, developer, customer), decision and story points card, retro columns, roadmap parts (quarter band, epic
 * bar, release marker), status lights, today line and a small burndown chart.
 */
import { BLUE, circle, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'project', more: true }

type Pt = [number, number]

const GREEN = '#4ade80'
const RED = '#f87171'
const YELLOW = '#fbbf24'
const ORANGE = '#fb923c'
const TEAL = '#2dd4bf'
const VIOLET = '#a78bfa'
const GREY = '#a1a1aa'
const PINK = '#f472b6'

/** Words under a mark, as the project marks have them. */
const below = { x: -0.4, y: 1.04, w: 1.8, h: 0.42 }

/** The person of the project package: head and shoulders, 40 by 60 at scale 1. */
const person = (x: number, y: number, s: number): ShapeElement[] => [
  circle(x + 20 * s, y + 13 * s, 12 * s),
  path(`M${x} ${y + 60 * s}C${x} ${y + 36 * s} ${x + 9 * s} ${y + 28 * s} ${x + 20 * s} ${y + 28 * s}C${x + 31 * s} ${y + 28 * s} ${x + 40 * s} ${y + 36 * s} ${x + 40 * s} ${y + 60 * s}Z`),
]

/** A mark of fixed proportions with its words below. */
const item = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[]): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  keep: true,
  elements,
  text: below,
  fill,
})

const onPaper = (d: string, w: number): ShapeElement => path(d, { f: 'none', s: 'paper', w })

const SHAPES_STATUS: ShapeDef[] = [
  item('planned', 'Geplant', 'Planned', 60, 60, '#93c5fd', [
    circle(30, 30, 30),
    rect(16, 19, 28, 25, { rx: 3, f: 'paper', s: 'none' }),
    rect(16, 19, 28, 7, { rx: 3, f: 'line', s: 'none' }),
    onPaper('M23 14V21M37 14V21', 3.5),
    ...[0, 1].flatMap((r) => [0, 1, 2].map((c) => circle(22.5 + c * 7.5, 32 + r * 6.5, 2, { f: 'line', s: 'none' }))),
  ], ['geplant', 'planned', 'todo', 'vorgesehen', 'backlog', 'status']),
  item('in-review', 'Zur Prüfung', 'In review', 60, 60, TEAL, [
    circle(30, 30, 30),
    circle(26, 26, 10, { f: 'none', s: 'paper', w: 4.5 }),
    onPaper('M33.5 33.5L43 43', 5.5),
  ], ['pruefung', 'review', 'kontrolle', 'abnahme', 'freigabe', 'status']),
  item('cancelled', 'Abgebrochen', 'Cancelled', 60, 60, GREY, [
    circle(30, 30, 30),
    onPaper('M19 19L41 41M41 19L19 41', 5.5),
  ], ['abgebrochen', 'cancelled', 'verworfen', 'gestrichen', 'status']),
  item('paused', 'Pausiert', 'Paused', 60, 60, ORANGE, [
    circle(30, 30, 30),
    rect(19, 17, 8, 26, { rx: 2, f: 'paper', s: 'none' }),
    rect(33, 17, 8, 26, { rx: 2, f: 'paper', s: 'none' }),
  ], ['pausiert', 'pause', 'angehalten', 'on hold', 'status']),
]

/** A gavel: the head across the end of the handle, the block below it. */
function gavel(): ShapeElement[] {
  const d: Pt = [Math.SQRT1_2, -Math.SQRT1_2]
  const p: Pt = [Math.SQRT1_2, Math.SQRT1_2]
  const at = (c: Pt, a: number, b: number): Pt => [Math.round((c[0] + p[0] * a + d[0] * b) * 10) / 10, Math.round((c[1] + p[1] * a + d[1] * b) * 10) / 10]
  const head: Pt = [40, 22]
  const box = (c: Pt, la: number, lb: number) => through([at(c, -la, -lb), at(c, la, -lb), at(c, la, lb), at(c, -la, lb)])
  return [
    rect(30, 52, 38, 10, { rx: 2 }),
    path(through([at([8, 58], -4.5, 0), at([8, 58], 4.5, 0), at(head, 4.5, 0), at(head, -4.5, 0)])),
    path(box(head, 20, 10)),
    mark(`M${at(head, -13, -10).join(' ')}L${at(head, -13, 10).join(' ')}M${at(head, 13, -10).join(' ')}L${at(head, 13, 10).join(' ')}`, 1.8),
  ]
}

const SHAPES_ROLES: ShapeDef[] = [
  item('owner', 'Verantwortlich', 'Owner', 60, 76, YELLOW, [
    ...person(10, 16, 1),
    path('M15 18L12 2L22 9L30 0L38 9L48 2L45 18Z'),
  ], ['verantwortlich', 'owner', 'product owner', 'leitung', 'rolle', 'krone']),
  item('facilitator', 'Moderation', 'Facilitator', 80, 68, TEAL, [
    stroke('M52 32L48 66M72 32L76 66M62 32V48', 2.5),
    rect(44, 2, 34, 30, { rx: 2, f: 'paper' }),
    stroke('M50 24L57 16L63 21L72 10', 2),
    ...person(0, 8, 1),
    stroke('M32 44L49 24', 3),
  ], ['moderation', 'facilitator', 'scrum master', 'workshop', 'rolle', 'flipchart']),
  item('developer', 'Entwicklung', 'Developer', 64, 68, BLUE, [
    ...person(12, 0, 1),
    rect(9, 34, 46, 30, { rx: 3, f: 'paper' }),
    stroke('M25 43L19 49L25 55M39 43L45 49L39 55M35 42L29 56', 2),
    path('M2 62H62L58 68H6Z'),
  ], ['entwicklung', 'developer', 'programmierer', 'dev', 'rolle', 'code']),
  item('customer', 'Kunde', 'Customer', 66, 62, PINK, [
    ...person(0, 2, 1),
    stroke('M44 38V33A7 7 0 0 1 58 33V38', 2.5),
    path('M38 38H64L62 62H40Z', { f: 'paper' }),
  ], ['kunde', 'customer', 'kundin', 'auftraggeber', 'client', 'rolle']),
]

const SHAPES_MORE: ShapeDef[] = [
  item('decision', 'Entscheidung', 'Decision', 70, 64, ORANGE, gavel(), ['entscheidung', 'decision', 'beschluss', 'hammer', 'festgelegt']),
  {
    id: 'story-points', name: { de: 'Story-Points-Karte', en: 'Story points card' }, words: ['story points', 'schaetzung', 'planning poker', 'aufwand', 'estimate'], vw: 60, vh: 84, keep: true,
    elements: [rect(0, 0, 60, 84, { rx: 8 }), rect(7, 7, 46, 70, { rx: 5, f: 'paper', w: 1.2 }), path(through(starPoints(4, 15, 16, 5, 2))), path(through(starPoints(4, 45, 68, 5, 2)))],
    text: { x: 0.15, y: 0.25, w: 0.7, h: 0.5 }, word: '5', fill: VIOLET,
  },
]

/** A retro column: a header in the fill with a symbol on a paper disc, the body paper for notes. */
const retro = (id: string, de: string, en: string, fill: string, symbol: ShapeElement[], words: string[]): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw: 200,
  vh: 220,
  hollow: true,
  elements: [rect(0, 0, 200, 220, { rx: 12, f: 'paper' }), path('M0 12Q0 0 12 0H188Q200 0 200 12V60H0Z'), circle(32, 30, 21, { f: 'paper' }), ...symbol],
  text: { x: 0.3, y: 0, w: 0.66, h: 0.27 },
  fill,
})

const SHAPES_RETRO: ShapeDef[] = [
  retro('retro-good', 'Gut gelaufen', 'Went well', GREEN, [stroke('M32 18V42M20 30H44', 5)], ['retro', 'retrospektive', 'gut', 'went well', 'positiv', 'plus']),
  retro('retro-improve', 'Verbessern', 'To improve', ORANGE, [stroke('M32 42V18M22 27L32 17L42 27', 5)], ['retro', 'retrospektive', 'verbessern', 'improve', 'besser machen']),
  retro('retro-actions', 'Ideen und Aktionen', 'Ideas and actions', YELLOW, [
    path('M32 14C38.6 14 43 18.6 43 24.6C43 29.6 39.4 32.2 37.9 35V37.5H26.1V35C24.6 32.2 21 29.6 21 24.6C21 18.6 25.4 14 32 14Z'),
    rect(26.5, 40.5, 11, 4.5, { rx: 2, f: 'line', s: 'none' }),
  ], ['retro', 'retrospektive', 'ideen', 'aktionen', 'massnahmen', 'actions']),
]

const SHAPES_ROADMAP: ShapeDef[] = [
  {
    id: 'quarter', name: { de: 'Quartal', en: 'Quarter' }, words: ['quartal', 'quarter', 'roadmap', 'zeitraum', 'monate'], vw: 320, vh: 48,
    elements: [rect(0, 0, 320, 48, { rx: 8, f: 'paper' }), path('M8 0H80V48H8Q0 48 0 40V8Q0 0 8 0Z'), path('M160 8V40M240 8V40', { f: 'none', s: 'soft', w: 2, dash: true })],
    text: { x: 0.01, y: 0, w: 0.23, h: 1 }, word: 'Q1', fill: BLUE,
  },
  {
    id: 'epic', name: { de: 'Epic', en: 'Epic' }, words: ['epic', 'roadmap', 'thema', 'vorhaben', 'balken'], vw: 280, vh: 44,
    elements: [rect(0, 0, 280, 44, { rx: 10 }), circle(23, 22, 15, { f: 'paper' }), path('M26 10.5L16 24.5H22.5L19.5 33.5L30 19.5H23.5Z', { w: 1.5 })],
    text: { x: 0.16, y: 0, w: 0.81, h: 1 }, fill: VIOLET,
  },
  item('release', 'Release-Marke', 'Release marker', 50, 110, GREEN, [
    stroke('M25 46V104', 3, true),
    circle(25, 104, 5, { f: 'line', s: 'none' }),
    path('M2 6Q2 2 6 2H44Q48 2 48 6V34L25 47L2 34Z'),
    path(through(starPoints(5, 25, 23, 12, 5)), { f: 'paper', s: 'none' }),
  ], ['release', 'version', 'veroeffentlichung', 'auslieferung', 'roadmap']),
  item('status-lights', 'Status-Ampel', 'Status lights', 76, 100, GREEN, [
    rect(0, 0, 76, 100, { rx: 10, f: 'paper' }),
    circle(22, 20, 11, { f: 'soft' }),
    circle(22, 50, 11, { f: 'soft' }),
    circle(22, 80, 11),
    path('M42 20H62M42 50H62', { f: 'none', s: 'soft', w: 3.5 }),
    stroke('M42 80H62', 3.5),
  ], ['ampel', 'status', 'rag', 'gruen gelb rot', 'lage', 'bericht']),
  {
    id: 'today-line', name: { de: 'Heute-Linie', en: 'Today line' }, words: ['heute', 'today', 'stichtag', 'jetzt', 'zeitachse'], vw: 72, vh: 160,
    elements: [stroke('M36 36V160', 3), path('M6 0H66Q72 0 72 6V22Q72 28 66 28H44L36 37L28 28H6Q0 28 0 22V6Q0 0 6 0Z')],
    text: { x: 0, y: 0, w: 1, h: 0.175 }, fill: RED,
  },
  item('burndown', 'Burndown', 'Burndown chart', 80, 64, BLUE, [
    rect(0, 0, 80, 64, { rx: 5, f: 'paper' }),
    path('M12 10H26V14H38V22H50V30H60V40H70V54H12Z', { w: 1.5 }),
    stroke('M12 12L72 54', 2, true),
    stroke('M12 6V54H74', 2),
  ], ['burndown', 'sprint', 'restaufwand', 'diagramm', 'verlauf']),
]

export const SHAPES: ShapeDef[] = [...SHAPES_STATUS, ...SHAPES_ROLES, ...SHAPES_MORE, ...SHAPES_RETRO, ...SHAPES_ROADMAP]
