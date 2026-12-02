/**
 * Infographics: parts for charts on the board. Pie, donut and gauge, bar, column, line, area and scatter charts,
 * progress, Venn, pyramid and funnel, gears, timeline and milestones, steps and cycles, matrix, mind map and tree,
 * comparisons, scales, rings, a bell curve, a metric tile and a share of people.
 */
import { BELOW, circle, ellipse, mark, path, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'infographic', name: { de: 'Infografik', en: 'Infographic' } }

const BLUE = '#60a5fa'
const GREEN = '#4ade80'
const VIOLET = '#a78bfa'
const YELLOW = '#fbbf24'
const ORANGE = '#fb923c'
const CORAL = '#ff8a70'
const TEAL = '#2dd4bf'
const RED = '#f87171'

/** Words under a chart that stretches. */
const UNDER = { x: -0.1, y: 1.04, w: 1.2, h: 0.32 }

type Text = ShapeDef['text']

/** A round chart: keeps its proportions. */
const round = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[], text: Text = BELOW): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  keep: true,
  elements,
  text,
  fill,
})

/** A chart part that stretches freely. */
const free = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[], text: Text = UNDER): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  elements,
  text,
  fill,
})

const r1 = (n: number) => Math.round(n * 10) / 10

/** The point at `deg` degrees clockwise from the top, `r` away from cx, cy. */
const at = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [r1(cx + Math.sin(a) * r), r1(cy - Math.cos(a) * r)]
}

/** A pie slice from `a0` to `a1` degrees (clockwise from the top). */
const slice = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const [x0, y0] = at(cx, cy, r, a0)
  const [x1, y1] = at(cx, cy, r, a1)
  return `M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}Z`
}

/** A piece of a ring between the radii `ri` and `ro`, from `a0` to `a1` degrees. */
const arc = (cx: number, cy: number, ri: number, ro: number, a0: number, a1: number) => {
  const big = a1 - a0 > 180 ? 1 : 0
  const [x0, y0] = at(cx, cy, ro, a0)
  const [x1, y1] = at(cx, cy, ro, a1)
  const [x2, y2] = at(cx, cy, ri, a1)
  const [x3, y3] = at(cx, cy, ri, a0)
  return `M${x0} ${y0}A${ro} ${ro} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${ri} ${ri} 0 ${big} 0 ${x3} ${y3}Z`
}

/** Axes of a chart: up the left side and along the bottom. */
const axes = (x: number, top: number, y: number, right: number): ShapeElement => stroke(`M${x} ${top}V${y}H${right}`, 2.5)

/** Faint guide lines across a chart. */
const grid = (x0: number, x1: number, ys: number[]): ShapeElement => path(ys.map((y) => `M${x0} ${y}H${x1}`).join(''), { f: 'none', s: 'soft', w: 1.2 })

/** A digit 1 to 4 as a stroke, `h` high around cx, cy. */
const digit = (n: number, cx: number, cy: number, h: number): string => {
  const p = (x: number, y: number) => `${r1(cx + x * h)} ${r1(cy + y * h)}`
  if (n === 1) return `M${p(-0.2, -0.28)}L${p(0.06, -0.5)}V${r1(cy + 0.5 * h)}`
  if (n === 2) return `M${p(-0.3, -0.24)}C${p(-0.3, -0.56)} ${p(0.3, -0.56)} ${p(0.3, -0.22)}C${p(0.3, 0)} ${p(-0.3, 0.28)} ${p(-0.32, 0.5)}H${r1(cx + 0.32 * h)}`
  if (n === 3)
    return `M${p(-0.3, -0.38)}C${p(-0.1, -0.58)} ${p(0.32, -0.54)} ${p(0.3, -0.27)}C${p(0.28, -0.06)} ${p(0.06, -0.03)} ${p(-0.06, -0.03)}C${p(0.2, -0.03)} ${p(0.34, 0.1)} ${p(0.32, 0.25)}C${p(0.3, 0.56)} ${p(-0.16, 0.6)} ${p(-0.33, 0.4)}`
  return `M${p(0.14, 0.5)}V${r1(cy - 0.5 * h)}L${p(-0.34, 0.2)}H${r1(cx + 0.38 * h)}`
}

/** Where two circles of radius r around a and b meet: the point left of the way from a to b, then the right one. */
const meet = (a: [number, number], b: [number, number], r: number): [[number, number], [number, number]] => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const d = Math.hypot(dx, dy)
  const h = Math.sqrt(r * r - (d / 2) ** 2)
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  return [
    [r1(mx + (dy / d) * h), r1(my - (dx / d) * h)],
    [r1(mx - (dy / d) * h), r1(my + (dx / d) * h)],
  ]
}

/** The lens two circles of radius r share. */
const lens = (a: [number, number], b: [number, number], r: number) => {
  const [p, q] = meet(a, b, r)
  return `M${p.join(' ')}A${r} ${r} 0 0 1 ${q.join(' ')}A${r} ${r} 0 0 1 ${p.join(' ')}Z`
}

/** A gear wheel whose first tooth points `turn` radians clockwise from the top. */
const cog = (teeth: number, cx: number, cy: number, outer: number, inner: number, turn: number) => {
  const step = (2 * Math.PI) / teeth
  const on = (angle: number, r: number): [number, number] => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]
  const points: [number, number][] = []
  for (let i = 0; i < teeth; i++) {
    const base = -Math.PI / 2 + turn + i * step
    points.push(on(base - 0.3 * step, inner), on(base - 0.17 * step, outer), on(base + 0.17 * step, outer), on(base + 0.3 * step, inner))
  }
  return through(points)
}

/** A ring piece with an arrow head at its end, clockwise from `a0` to `a1` degrees, notched at its start. */
const arrowArc = (cx: number, cy: number, ri: number, ro: number, a0: number, a1: number, head: number) => {
  const rm = (ri + ro) / 2
  const e = a1 - head
  const big = e - a0 > 180 ? 1 : 0
  const pt = (r: number, a: number) => at(cx, cy, r, a).join(' ')
  return (
    `M${pt(ro, a0)}A${ro} ${ro} 0 ${big} 1 ${pt(ro, e)}L${pt(ro + 5, e)}L${pt(rm, a1)}L${pt(ri - 5, e)}L${pt(ri, e)}` +
    `A${ri} ${ri} 0 ${big} 0 ${pt(ri, a0)}L${pt(rm, a0 + head)}Z`
  )
}

/** Three circles for the Venn diagram. */
const VENN: [number, number][] = [
  [36, 34],
  [64, 34],
  [50, 58.2],
]

/** The parts of the three Venn circles: where two meet outside the third, and the middle all three share. */
const vennParts = () => {
  const [ab, bc, ca] = [meet(VENN[0], VENN[1], 30), meet(VENN[1], VENN[2], 30), meet(VENN[2], VENN[0], 30)]
  const a = (sweep: number, p: [number, number]) => `A30 30 0 0 ${sweep} ${p.join(' ')}`
  const two = (o: [number, number], p: [number, number], q: [number, number]) => `M${o.join(' ')}${a(1, p)}${a(0, q)}${a(1, o)}Z`
  return {
    pairs: [two(ab[0], ca[1], bc[1]), two(bc[0], ab[1], ca[1]), two(ca[0], bc[1], ab[1])],
    middle: `M${ab[1].join(' ')}${a(1, bc[1])}${a(1, ca[1])}${a(1, ab[1])}Z`,
  }
}

/** Points turned by `deg` degrees around 0, 0 and then moved to cx, cy, as a closed path. */
const tilt = (points: [number, number][], deg: number, cx: number, cy: number) => {
  const a = (deg * Math.PI) / 180
  return through(points.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]))
}

/** A simple person seen from the front, around cx: head and shoulders. */
const figure = (cx: number, look: { f?: 'paper' }): ShapeElement[] => [
  circle(cx, 12, 9, look),
  path(`M${cx - 12} 56V38Q${cx - 12} 25 ${cx} 25Q${cx + 12} 25 ${cx + 12} 38V56Z`, look),
]

const dot = { f: 'line', s: 'none' } as const
const soft = { f: 'soft' } as const
const paper = { f: 'paper' } as const

export const SHAPES: ShapeDef[] = [
  // ---------- Round charts ----------
  round('pie-chart', 'Tortendiagramm', 'Pie chart', 80, 80, BLUE, [
    circle(40, 40, 37, paper),
    path(slice(40, 40, 37, 160, 270), soft),
    path(slice(40, 40, 37, 0, 160)),
  ], ['tortendiagramm', 'kreisdiagramm', 'anteil', 'pie', 'torte']),
  round('pie-share', 'Herausgerücktes Stück', 'Exploded pie', 84, 84, ORANGE, [
    path(slice(38, 46, 35, 90, 360), paper),
    path(slice(38, 46, 35, 200, 290), soft),
    path(slice(45, 39, 35, 0, 90)),
  ], ['tortenstueck', 'viertel', 'anteil', 'hervorheben', 'share', 'pie']),
  round('donut-chart', 'Ringdiagramm', 'Donut chart', 80, 80, VIOLET, [
    path(arc(40, 40, 22, 37, 290, 360), paper),
    path(arc(40, 40, 22, 37, 200, 290), soft),
    path(arc(40, 40, 22, 37, 0, 200)),
  ], ['ringdiagramm', 'donut', 'anteil', 'kreisdiagramm', 'ring'], { x: 0.3, y: 0.3, w: 0.4, h: 0.4 }),
  round('progress-ring', 'Fortschrittsring', 'Progress ring', 80, 80, GREEN, [
    circle(40, 40, 37, paper),
    path(arc(40, 40, 24, 37, 0, 270)),
    circle(40, 40, 24, paper),
  ], ['fortschritt', 'prozent', 'ring', 'progress', 'erreicht'], { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }),
  round('gauge', 'Tacho', 'Gauge', 100, 62, CORAL, [
    path(arc(50, 52, 28, 47, 30, 90), paper),
    path(arc(50, 52, 28, 47, -90, 30)),
    stroke(`M50 52L${at(50, 52, 40, 30).join(' ')}`, 3.5),
    circle(50, 52, 6, dot),
  ], ['tacho', 'gauge', 'anzeige', 'leistung', 'messwert', 'kennzahl']),

  // ---------- Charts with axes ----------
  free('bar-chart', 'Balkendiagramm', 'Bar chart', 120, 80, BLUE, [
    rect(4, 6, 104, 16, { rx: 2 }),
    rect(4, 32, 76, 16, { rx: 2 }),
    rect(4, 58, 48, 16, { rx: 2 }),
    stroke('M4 2V78', 2.5),
  ], ['balkendiagramm', 'balken', 'bar chart', 'vergleich', 'rangliste']),
  free('column-chart', 'Säulendiagramm', 'Column chart', 120, 90, BLUE, [
    grid(4, 116, [26, 56]),
    rect(14, 46, 18, 40, { rx: 2 }),
    rect(40, 24, 18, 62, { rx: 2 }),
    rect(66, 56, 18, 30, { rx: 2 }),
    rect(92, 10, 18, 76, { rx: 2 }),
    axes(4, 2, 86, 118),
  ], ['saeulendiagramm', 'saeulen', 'column chart', 'statistik', 'diagramm']),
  free('stacked-columns', 'Gestapelte Säulen', 'Stacked columns', 120, 90, TEAL, [
    ...[
      [14, 30, 20, 24],
      [48, 16, 26, 36],
      [82, 40, 16, 28],
    ].flatMap(([x, top, mid, low]) => [
      rect(x, top, 24, 86 - top - mid - low, paper),
      rect(x, 86 - mid - low, 24, mid, soft),
      rect(x, 86 - low, 24, low),
    ]),
    axes(4, 2, 86, 118),
  ], ['gestapelt', 'stapel', 'stacked', 'anteile', 'saeulen']),
  free('line-chart', 'Liniendiagramm', 'Line chart', 120, 90, BLUE, [
    grid(4, 116, [26, 56]),
    stroke('M14 66L38 44L62 54L86 28L108 16', 3),
    ...[[14, 66], [38, 44], [62, 54], [86, 28], [108, 16]].map(([x, y]) => circle(x, y, 5)),
    axes(4, 2, 86, 118),
  ], ['liniendiagramm', 'verlauf', 'trend', 'line chart', 'kurve']),
  free('area-chart', 'Flächendiagramm', 'Area chart', 120, 90, GREEN, [
    path('M4 86V40C24 30 34 48 54 36C74 24 88 14 118 18V86Z', soft),
    path('M4 86V64C22 58 36 68 56 56C76 44 92 46 118 38V86Z'),
    axes(4, 2, 86, 118),
  ], ['flaechendiagramm', 'flaeche', 'area chart', 'verlauf', 'menge']),
  free('scatter-plot', 'Streudiagramm', 'Scatter plot', 120, 90, VIOLET, [
    path('M12 76L112 16', { f: 'none', s: 'soft', w: 2.5, dash: true }),
    ...[[16, 66], [28, 72], [34, 56], [48, 60], [56, 44], [66, 50], [76, 34], [88, 38], [96, 22], [108, 26]].map(([x, y]) => circle(x, y, 5)),
    axes(4, 2, 86, 118),
  ], ['streudiagramm', 'punkte', 'scatter', 'korrelation', 'messwerte']),
  free('progress-bar', 'Fortschrittsbalken', 'Progress bar', 160, 32, GREEN, [
    rect(2, 2, 156, 28, { rx: 14, ...paper }),
    rect(2, 2, 104, 28, { rx: 14 }),
  ], ['fortschritt', 'prozent', 'balken', 'progress', 'stand'], { x: 0.04, y: 0, w: 0.92, h: 1 }),
  // ---------- Sets, levels and flows ----------
  round('venn-two', 'Schnittmenge', 'Venn diagram', 120, 80, VIOLET, [
    circle(44, 40, 37, paper),
    circle(76, 40, 37, paper),
    path(lens([44, 40], [76, 40], 37)),
    circle(44, 40, 37, { f: 'none' }),
    circle(76, 40, 37, { f: 'none' }),
  ], ['venn', 'schnittmenge', 'gemeinsam', 'ueberschneidung', 'overlap']),
  round('venn-three', 'Drei Mengen', 'Three-set Venn', 100, 96, VIOLET, [
    ...VENN.map((c) => circle(c[0], c[1], 30, paper)),
    ...vennParts().pairs.map((d) => path(d, soft)),
    path(vennParts().middle),
    ...VENN.map((c) => circle(c[0], c[1], 30, { f: 'none' })),
  ], ['venn', 'drei mengen', 'schnittmenge', 'gemeinsam', 'sets']),
  free('pyramid-levels', 'Stufenpyramide', 'Level pyramid', 100, 90, YELLOW, [
    path('M50 2L64 28H36Z'),
    path('M33.8 32H66.2L80.2 58H19.8Z'),
    path('M17.7 62H82.3L96.3 88H3.7Z'),
  ], ['pyramide', 'ebenen', 'stufen', 'hierarchie', 'levels']),
  free('pyramid-four', 'Pyramide mit vier Ebenen', 'Four-level pyramid', 100, 90, ORANGE, [
    path('M50 2L62 23.5H38Z'),
    path('M38 23.5H62L74 45H26Z'),
    path('M26 45H74L86 66.5H14Z'),
    path('M14 66.5H86L98 88H2Z'),
  ], ['pyramide', 'vier ebenen', 'hierarchie', 'bedarf', 'pyramid']),
  free('funnel', 'Trichter', 'Funnel', 100, 90, TEAL, [
    path('M2 2H98L91 20H9Z'),
    path('M10.5 24H89.5L82.5 42H17.5Z'),
    path('M19 46H81L74 64H26Z'),
    path('M27.5 68H72.5L60 80V88H40V80Z'),
  ], ['trichter', 'funnel', 'vertrieb', 'conversion', 'filter']),
  round('gears', 'Zahnräder', 'Gears', 102, 82, '#a1a1aa', [
    path(cog(12, 34, 48, 32, 26, 1.107)),
    circle(34, 48, 10, paper),
    path(cog(9, 78, 26, 22, 17, 3.9)),
    circle(78, 26, 7, paper),
  ], ['zahnraeder', 'zusammenspiel', 'prozess', 'mechanik', 'gears']),
  free('timeline', 'Zeitstrahl', 'Timeline', 160, 50, BLUE, [
    stroke('M4 25H146', 3),
    path('M142 15L158 25L142 35Z', dot),
    stroke('M48 17V33M96 17V33', 2.5),
    ...[24, 72, 120].map((x, i) => circle(x, 25, 11, i < 2 ? {} : paper)),
  ], ['zeitstrahl', 'zeitachse', 'timeline', 'verlauf', 'chronik']),
  free('milestone-band', 'Meilenstein-Band', 'Milestone band', 200, 44, CORAL, [
    rect(2, 14, 196, 16, { rx: 8, ...paper }),
    rect(2, 14, 118, 16, { rx: 8 }),
    ...[50, 120, 176].map((x, i) => path(`M${x} 4L${x + 18} 22L${x} 40L${x - 18} 22Z`, i < 2 ? { f: 'line', s: 'line' } : paper)),
  ], ['meilensteine', 'roadmap', 'fortschritt', 'etappen', 'milestones']),
  free('step-circles', 'Schritt-Kreise', 'Numbered steps', 160, 48, CORAL, [
    stroke('M44 24H60M100 24H116', 3),
    ...[24, 80, 136].flatMap((x, i) => [circle(x, 24, 21), mark(digit(i + 1, x, 24, 22), 3.5)]),
  ], ['schritte', 'nummern', 'reihenfolge', 'ablauf', 'steps']),
  free('process-arrows', 'Prozess-Pfeilkette', 'Process chevrons', 204, 50, BLUE, [
    path('M2 2H58L74 25L58 48H2Z'),
    path('M66 2H122L138 25L122 48H66L82 25Z'),
    path('M130 2H186L202 25L186 48H130L146 25Z'),
  ], ['prozess', 'ablauf', 'pfeilkette', 'schritte', 'process']),
  round('cycle', 'Kreislauf', 'Cycle diagram', 100, 100, GREEN, [
    ...[0, 90, 180, 270].map((a, i) => path(arrowArc(50, 50, 28, 44, a + 4, a + 86, 14), i % 2 ? soft : {})),
  ], ['kreislauf', 'zyklus', 'cycle', 'pdca', 'wiederholen'], { x: 0.32, y: 0.32, w: 0.36, h: 0.36 }),
  free('matrix', 'Vier-Felder-Matrix', '2x2 matrix', 100, 100, BLUE, [
    rect(14, 2, 40, 40, { rx: 3, ...soft }),
    rect(58, 2, 40, 40, { rx: 3 }),
    rect(14, 46, 40, 40, { rx: 3, ...paper }),
    rect(58, 46, 40, 40, { rx: 3, ...soft }),
    stroke('M6 4V94H96', 2.5),
    path('M1 10L6 2L11 10Z', dot),
    path('M90 89L98 94L90 99Z', dot),
  ], ['matrix', 'vier felder', 'portfolio', 'swot', 'quadrant']),
  // ---------- Structures and comparisons ----------
  free('mind-map', 'Mind-Map', 'Mind map', 120, 90, YELLOW, [
    stroke('M46 36C38 30 38 16 30 16M74 36C82 30 82 16 90 16M46 54C38 60 38 74 30 74M74 54C82 60 82 74 90 74', 2.5),
    ...[[2, 6], [90, 6], [2, 64], [90, 64]].map(([x, y]) => rect(x, y, 28, 20, { rx: 5, ...paper })),
    ellipse(60, 45, 26, 17),
  ], ['mindmap', 'gedanken', 'ideen', 'brainstorming', 'mind map'], { x: 0.3, y: 0.35, w: 0.4, h: 0.3 }),
  free('org-chart', 'Organigramm', 'Org chart', 120, 80, BLUE, [
    stroke('M60 26V38M19 50V38H101V50M60 38V50', 2.5),
    rect(34, 2, 52, 24, { rx: 4 }),
    ...[2, 43, 84].map((x) => rect(x, 50, 34, 28, { rx: 4, ...paper })),
  ], ['organigramm', 'hierarchie', 'baum', 'struktur', 'org chart'], { x: 0.3, y: 0.03, w: 0.4, h: 0.28 }),
  round('balance', 'Abwägung', 'Weighing up', 120, 80, YELLOW, [
    path('M60 40L78 78H42Z', soft),
    path(tilt([[-56, -6], [56, -6], [56, 0], [-56, 0]], -10, 60, 40), dot),
    path(tilt([[-52, -34], [-20, -34], [-20, -6], [-52, -6]], -10, 60, 40)),
    path(tilt([[26, -22], [48, -22], [48, -6], [26, -6]], -10, 60, 40), paper),
    circle(60, 40, 4, paper),
  ], ['abwaegung', 'vergleich', 'wippe', 'gewicht', 'pro contra', 'balance']),
  free('versus', 'Gegenüberstellung', 'Versus', 120, 70, RED, [
    rect(2, 2, 54, 66, { rx: 6 }),
    rect(64, 2, 54, 66, { rx: 6, ...soft }),
    circle(60, 35, 16, paper),
    path('M63 22L52 37H59L56 49L68 33H61Z', dot),
  ], ['gegenueberstellung', 'versus', 'vergleich', 'a gegen b', 'duell']),
  round('thermometer-scale', 'Thermometer-Skala', 'Thermometer gauge', 56, 110, RED, [
    rect(14, 2, 22, 88, { rx: 11, ...paper }),
    path('M20 40H30V76.1A17 17 0 1 1 20 76.1Z'),
    stroke('M42 14H52M42 30H50M42 46H52M42 62H50', 2.5),
  ], ['thermometer', 'skala', 'pegel', 'stand', 'temperatur', 'kennzahl'], { x: 1.02, y: 0.2, w: 1.4, h: 0.4 }),
  round('onion', 'Zwiebel-Kreise', 'Onion diagram', 100, 100, BLUE, [
    circle(50, 50, 48, paper),
    circle(50, 60, 38, soft),
    circle(50, 70, 28, paper),
    circle(50, 81, 17),
  ], ['zwiebel', 'kreise', 'schichten', 'ebenen', 'onion', 'kern']),
  free('steps-up', 'Stufen zum Ziel', 'Steps to the goal', 120, 90, GREEN, [
    path('M2 88V72H31V54H60V36H89V18H118V88Z'),
    mark('M31 72V88M60 54V88M89 36V88', 2),
    stroke('M104 18V2', 2.5),
    path('M104 2L117 7L104 12Z', dot),
  ], ['stufen', 'treppe', 'wachstum', 'aufstieg', 'steps', 'ziel']),
  free('bell-curve', 'Glockenkurve', 'Bell curve', 120, 80, VIOLET, [
    path('M2 76C28 75 38 6 60 6C82 6 92 75 118 76Z'),
    mark('M60 10V76', 2, true),
    stroke('M2 76H118', 2.5),
  ], ['glockenkurve', 'normalverteilung', 'verteilung', 'huegel', 'bell curve']),
  free('kpi-tile', 'Kennzahl-Kachel', 'Metric tile', 120, 80, TEAL, [
    rect(2, 2, 116, 76, { rx: 10 }),
    circle(98, 22, 13, paper),
    stroke('M92 28L104 16M96 16H104V24', 2.5),
    mark('M12 70L30 64L46 67L64 58L82 61L106 52', 2.5),
  ], ['kennzahl', 'kachel', 'kpi', 'wert', 'zahl', 'metric'], { x: 0.06, y: 0.08, w: 0.64, h: 0.58 }),
  round('people-share', 'Personen-Anteil', 'Share of people', 138, 58, BLUE, [
    ...[0, 1, 2, 3, 4].flatMap((i) => figure(15 + i * 27, i < 3 ? {} : paper)),
  ], ['personen', 'anteil', 'drei von fuenf', 'menschen', 'quote', 'people'], UNDER),
  {
    ...round('pin-number', 'Kartenpunkt mit Zahl', 'Numbered map pin', 60, 82, CORAL, [
      ellipse(30, 77, 16, 4, soft),
      path('M30 2C46 2 58 14 58 30C58 50 30 76 30 76C30 76 2 50 2 30C2 14 14 2 30 2Z'),
      circle(30, 29, 18, paper),
    ], ['karte', 'ort', 'pin', 'nummer', 'standort', 'map'], { x: 0.25, y: 0.17, w: 0.5, h: 0.37 }),
    word: '1',
  },
]
