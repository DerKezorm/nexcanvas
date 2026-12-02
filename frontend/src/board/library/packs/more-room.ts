/**
 * More floor plan (1 unit = 1 cm): the garden (hedge, beds, lawn, pool, pond, terrace, shed, path, fence, gate, garden
 * furniture, trampoline, sandbox, carport), office furniture, bath and kitchen variants and kinds of windows.
 */
import { circle, line, lines, mark, path, polygonPoints, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'room', more: true }

const GREEN = '#4ade80'
const WATER = '#93c5fd'

type Extra = Partial<Pick<ShapeDef, 'keep' | 'hollow' | 'text' | 'fill'>>

/** A thing of the floor plan at its real size in cm, quiet unless it has words inside. */
const item = (id: string, de: string, en: string, words: string[], w: number, h: number, elements: ShapeElement[], extra: Extra = {}): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw: w,
  vh: h,
  w,
  h,
  ...(extra.text ? {} : { quiet: true }),
  elements,
  fill: 'none',
  ...extra,
})

/** A faint line, e.g. the boards of a terrace. */
const faint = (d: string, w = 1): ShapeElement => path(d, { f: 'none', s: 'soft', w })

/** A box whose edges bulge out in small arcs (a clipped hedge); the arcs reach `d` beyond the inner box. */
function scallop(x0: number, y0: number, x1: number, y1: number, d: number, step: number): string {
  const [ax, bx, ay, by] = [x0 + d, x1 - d, y0 + d, y1 - d]
  const nx = Math.max(1, Math.round((bx - ax) / step))
  const ny = Math.max(1, Math.round((by - ay) / step))
  const sx = (bx - ax) / nx
  const sy = (by - ay) / ny
  let p = `M${ax} ${ay}`
  for (let i = 1; i <= nx; i++) p += `A${sx / 2} ${d} 0 0 1 ${ax + sx * i} ${ay}`
  for (let i = 1; i <= ny; i++) p += `A${d} ${sy / 2} 0 0 1 ${bx} ${ay + sy * i}`
  for (let i = 1; i <= nx; i++) p += `A${sx / 2} ${d} 0 0 1 ${bx - sx * i} ${by}`
  for (let i = 1; i <= ny; i++) p += `A${d} ${sy / 2} 0 0 1 ${ax} ${by - sy * i}`
  return p + 'Z'
}

/** A round outline of `radii.length` lobes around cx, cy (a bush seen from above). */
function lobes(cx: number, cy: number, radii: number[]): string {
  const n = radii.length
  const pts = radii.map((r, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })
  const r1 = (v: number) => Math.round(v * 10) / 10
  let p = `M${r1(pts[0][0])} ${r1(pts[0][1])}`
  for (let i = 1; i <= n; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i % n]
    const half = Math.hypot(x1 - x0, y1 - y0) / 2
    p += `A${r1(half * 1.05)} ${r1(half * 1.05)} 0 0 1 ${r1(x1)} ${r1(y1)}`
  }
  return p + 'Z'
}

/** A flower seen from above: a white blossom with a dark middle. */
const flower = (x: number, y: number, r = 7): ShapeElement[] => [circle(x, y, r, { f: 'paper', w: 1 }), circle(x, y, r * 0.36, { f: 'line', s: 'none' })]

/** A tuft of grass on a lawn. */
const tuft = (x: number, y: number) => mark(`M${x} ${y}L${x + 6} ${y - 16}M${x + 12} ${y}V${y - 19}M${x + 24} ${y}L${x + 18} ${y - 16}`, 1.4)

/** A chair seen from above, its back on the side `back`. */
function chair(x: number, y: number, w: number, h: number, back: 'top' | 'bottom' | 'left' | 'right'): ShapeElement[] {
  const b = 8
  const seat = rect(x, y, w, h, { rx: 6 })
  if (back === 'top') return [seat, rect(x, y, w, b, { rx: 3, f: 'soft' })]
  if (back === 'bottom') return [seat, rect(x, y + h - b, w, b, { rx: 3, f: 'soft' })]
  if (back === 'left') return [seat, rect(x, y, b, h, { rx: 3, f: 'soft' })]
  return [seat, rect(x + w - b, y, b, h, { rx: 3, f: 'soft' })]
}

// ---------- Garden ----------

const garden: ShapeDef[] = [
  item('hedge', 'Hecke', 'Hedge', ['hecke', 'hedge', 'garten', 'sichtschutz', 'buchs'], 300, 60, [path(scallop(0, 0, 300, 60, 10, 30)), mark('M20 30Q35 22 50 30T80 30T110 30T140 30T170 30T200 30T230 30T260 30T280 30', 1.2)], { fill: GREEN }),
  item(
    'flower-bed', 'Beet', 'Flower bed', ['beet', 'blumenbeet', 'garten', 'bed', 'blumen'], 200, 100,
    [rect(0, 0, 200, 100, { rx: 6, w: 1.5 }), ...[30, 76, 124, 170].flatMap((x) => [...flower(x, 18), ...flower(x, 82)])],
    { fill: GREEN, hollow: true, text: { x: 0.08, y: 0.3, w: 0.84, h: 0.4 } },
  ),
  item(
    'round-bed', 'Rundes Beet', 'Round bed', ['beet', 'rondell', 'blumenbeet', 'garten', 'rund'], 160, 160,
    [circle(80, 80, 79, { w: 1.5 }), ...polygonPoints(6, 80, 80, 58).flatMap(([x, y]) => flower(x, y))],
    { fill: GREEN, hollow: true, text: { x: 0.25, y: 0.33, w: 0.5, h: 0.34 } },
  ),
  item(
    'lawn', 'Rasen', 'Lawn', ['rasen', 'wiese', 'gras', 'garten', 'lawn'], 400, 300,
    [rect(0, 0, 400, 300, { w: 1.5 }), tuft(24, 46), tuft(350, 46), tuft(24, 280), tuft(350, 280)],
    { fill: GREEN, hollow: true, text: { x: 0.12, y: 0.3, w: 0.76, h: 0.4 } },
  ),
  item(
    'pool', 'Pool', 'Pool', ['pool', 'schwimmbecken', 'swimming', 'garten', 'becken'], 800, 400,
    [
      rect(0, 0, 800, 400, { rx: 6, f: 'paper' }),
      rect(24, 24, 752, 352, { rx: 4, w: 1.5 }),
      path('M24 300H84A60 60 0 0 1 24 360Z', { f: 'paper', w: 1.2 }),
      faint('M24 330H54'),
      stroke('M680 24V64M720 24V64M680 40H720M680 56H720', 1.5),
      mark('M260 170Q300 150 340 170T420 170T500 170M300 230Q340 210 380 230T460 230T540 230', 1.5),
    ],
    { fill: WATER },
  ),
  item(
    'pond', 'Teich', 'Pond', ['teich', 'gartenteich', 'wasser', 'pond', 'garten'], 300, 200,
    [
      path('M70 14C120 0 200 4 250 26C292 46 300 110 266 152C230 194 130 200 76 182C26 166 0 120 10 78C18 46 38 24 70 14Z'),
      mark('M60 80Q80 70 100 80T140 80M84 106Q104 96 124 106T164 106', 1.2),
      path('M200 136L222 136A22 22 0 1 1 220.9 129.2Z', { f: 'paper', w: 1.2 }),
      path('M236 100L250 100A14 14 0 1 1 249.3 95.7Z', { f: 'paper', w: 1.2 }),
      circle(30, 132, 10, { f: 'soft', w: 1 }),
      circle(46, 152, 8, { f: 'soft', w: 1 }),
    ],
    { fill: WATER },
  ),
  item(
    'terrace', 'Terrasse', 'Terrace', ['terrasse', 'dielen', 'holzdeck', 'deck', 'patio'], 400, 300,
    [rect(0, 0, 400, 300, { w: 1.5 }), ...lines(11, (i) => [0, 25 * (i + 1), 400, 25 * (i + 1)], 0.8)],
    { hollow: true, text: { x: 0.12, y: 0.35, w: 0.76, h: 0.3 } },
  ),
  item('garden-shed', 'Gartenhaus', 'Garden shed', ['gartenhaus', 'schuppen', 'geraetehaus', 'shed', 'garten'], 250, 200, [
    rect(0, 0, 250, 10, { f: 'line', s: 'none' }),
    rect(0, 0, 10, 200, { f: 'line', s: 'none' }),
    rect(240, 0, 10, 200, { f: 'line', s: 'none' }),
    rect(0, 190, 40, 10, { f: 'line', s: 'none' }),
    rect(125, 190, 125, 10, { f: 'line', s: 'none' }),
    rect(240, 60, 10, 80, { f: 'paper', w: 1.2 }),
    line(245, 60, 245, 140, 1),
    stroke('M125 190V105', 3),
    stroke('M125 105A85 85 0 0 0 40 190', 1.2, true),
  ]),
  item('garden-path', 'Plattenweg', 'Stepping-stone path', ['weg', 'gartenweg', 'platten', 'trittplatten', 'path'], 100, 300, Array.from({ length: 6 }, (_, i) => rect(6, 4 + i * 49.2, 88, 42, { rx: 5, f: 'soft', w: 1.2 }))),
  item('fence', 'Zaun', 'Fence', ['zaun', 'gartenzaun', 'fence', 'grenze'], 300, 12, [line(0, 3.5, 300, 3.5, 1.2), line(0, 8.5, 300, 8.5, 1.2), ...[0, 144, 288].map((x) => rect(x, 0, 12, 12, { f: 'paper', w: 1.5 }))]),
  item(
    'garden-gate', 'Gartentor', 'Garden gate', ['tor', 'gartentuer', 'pforte', 'gate', 'zaun'], 124, 112,
    [rect(0, 100, 12, 12, { f: 'paper', w: 1.5 }), rect(112, 100, 12, 12, { f: 'paper', w: 1.5 }), rect(12, 6, 6, 100, { f: 'paper', w: 1.5 }), stroke('M15 6A100 100 0 0 1 112 100', 1.2, true)],
    { keep: true },
  ),
  item(
    'patio-set', 'Gartentisch mit Stühlen', 'Patio set', ['gartentisch', 'gartenmoebel', 'terrasse', 'stuehle', 'patio'], 200, 200,
    [...chair(78, 2, 44, 40, 'top'), ...chair(78, 158, 44, 40, 'bottom'), ...chair(2, 78, 40, 44, 'left'), ...chair(158, 78, 40, 44, 'right'), circle(100, 100, 50), circle(100, 100, 4, { f: 'line', s: 'none' })],
    { keep: true },
  ),
  item(
    'sun-lounger', 'Liegestuhl', 'Sun lounger', ['liege', 'gartenliege', 'sonnenliege', 'liegestuhl', 'lounger'], 70, 200,
    [rect(0, 0, 70, 200, { rx: 8 }), rect(7, 7, 56, 56, { rx: 6, f: 'soft', w: 1 }), line(0, 72, 70, 72, 1.2), ...lines(7, (i) => [9, 88 + i * 15, 61, 88 + i * 15], 0.8)],
    { keep: true },
  ),
  item(
    'parasol', 'Sonnenschirm', 'Parasol', ['sonnenschirm', 'schirm', 'schatten', 'parasol', 'garten'], 250, 250,
    (() => {
      const pts = polygonPoints(8, 125, 125, 123)
      return [
        ...[0, 2, 4, 6].map((i) => path(through([[125, 125], pts[i], pts[i + 1]]), { f: 'soft', s: 'none' })),
        ...pts.map(([x, y]) => line(125, 125, x, y, 1)),
        stroke(through(pts)),
        circle(125, 125, 9, { f: 'paper', w: 1.5 }),
      ]
    })(),
    { keep: true },
  ),
  item(
    'grill', 'Grill', 'Barbecue', ['grill', 'kugelgrill', 'bbq', 'barbecue', 'garten'], 70, 60,
    [
      rect(0, 26, 8, 8, { rx: 2, f: 'paper', w: 1.5 }),
      rect(62, 26, 8, 8, { rx: 2, f: 'paper', w: 1.5 }),
      circle(35, 30, 28),
      circle(35, 30, 21, { f: 'none', w: 1 }),
      ...[-14, -7, 0, 7, 14].map((dx) => {
        const half = Math.round(Math.sqrt(21 * 21 - dx * dx) * 10) / 10
        return line(35 + dx, 30 - half, 35 + dx, 30 + half, 1)
      }),
    ],
    { keep: true },
  ),
  item(
    'trampoline', 'Trampolin', 'Trampoline', ['trampolin', 'springen', 'garten', 'spielen', 'trampoline'], 366, 366,
    [
      circle(183, 183, 181),
      ...Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12
        const r1 = (v: number) => Math.round(v * 10) / 10
        return line(r1(183 + Math.cos(a) * 150), r1(183 + Math.sin(a) * 150), r1(183 + Math.cos(a) * 179), r1(183 + Math.sin(a) * 179), 0.8)
      }),
      circle(183, 183, 150, { f: 'soft', w: 1.2 }),
    ],
    { keep: true },
  ),
  item('sandbox', 'Sandkasten', 'Sandbox', ['sandkasten', 'sandkiste', 'spielen', 'kinder', 'sandbox'], 150, 150, [
    rect(0, 0, 150, 150, { rx: 3, f: 'paper' }),
    rect(12, 12, 126, 126, { f: 'soft', w: 1.2 }),
    path('M12 12H48L12 48Z', { f: 'paper', w: 1.2 }),
    path('M138 12V48L102 12Z', { f: 'paper', w: 1.2 }),
    path('M138 138H102L138 102Z', { f: 'paper', w: 1.2 }),
    path('M12 138V102L48 138Z', { f: 'paper', w: 1.2 }),
  ]),
  item('raised-bed', 'Hochbeet', 'Raised bed', ['hochbeet', 'beet', 'gemuese', 'garten', 'raised bed'], 200, 80, [
    rect(0, 0, 200, 80, { rx: 2, f: 'paper' }),
    rect(10, 10, 180, 60, { w: 1.2 }),
    ...[0, 1].flatMap((row) => [36, 82, 118, 164].map((x) => path(lobes(x, 28 + row * 24, [8, 8, 8, 8, 8]), { f: 'none', s: 'ink', w: 1 }))),
  ], { fill: GREEN }),
  item('bush', 'Strauch', 'Bush', ['strauch', 'busch', 'hecke', 'garten', 'bush'], 100, 100, [path(lobes(50, 50, [34, 31, 35, 32, 34, 30, 35, 31])), mark('M50 50L34 36M50 50L66 34M50 50L70 58M50 50L46 72M50 50L28 60', 1.2), circle(50, 50, 4, { f: 'line', s: 'none' })], { fill: GREEN, keep: true }),
  item(
    'carport', 'Carport', 'Carport', ['carport', 'unterstand', 'auto', 'stellplatz', 'garage'], 300, 550,
    [rect(0, 0, 300, 550, { f: 'none', w: 1.5, dash: true }), ...[0, 1, 2, 3, 4].map((i) => faint(`M0 ${92 + i * 91.5}H300`)), ...[0, 267, 532].flatMap((y) => [rect(4, y + 2, 16, 16, { f: 'line', s: 'none' }), rect(280, y + 2, 16, 16, { f: 'line', s: 'none' })])],
    { hollow: true, text: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 } },
  ),
]

// ---------- Office ----------

const office: ShapeDef[] = [
  item(
    'meeting-table', 'Besprechungstisch', 'Meeting table', ['konferenztisch', 'besprechung', 'meeting', 'buero', 'tisch'], 380, 200,
    [
      ...[110, 190, 270].flatMap((x) => [...chair(x - 22, 2, 44, 36, 'top'), ...chair(x - 22, 162, 44, 36, 'bottom')]),
      ...chair(2, 78, 36, 44, 'left'),
      ...chair(342, 78, 36, 44, 'right'),
      rect(42, 42, 296, 116, { rx: 58 }),
    ],
    { text: { x: 0.2, y: 0.3, w: 0.6, h: 0.4 } },
  ),
  item('printer', 'Drucker', 'Printer', ['drucker', 'kopierer', 'copier', 'printer', 'buero'], 60, 65, [
    rect(14, 0, 32, 10, { f: 'paper', w: 1.2 }),
    rect(0, 8, 60, 57, { rx: 3 }),
    line(0, 24, 60, 24, 1.2),
    rect(36, 32, 16, 10, { rx: 2, f: 'soft', w: 1 }),
    stroke('M14 16H46', 2),
  ], { keep: true }),
  item('coat-rack', 'Garderobe', 'Coat rack', ['garderobe', 'kleiderhaken', 'jacken', 'coat rack', 'flur'], 150, 40, [
    rect(0, 0, 150, 6, { f: 'soft', w: 1 }),
    line(4, 22, 146, 22, 1.5),
    ...lines(8, (i) => [14 + i * 17.4, 10, 22 + i * 17.4, 34], 1.2),
  ]),
  item('file-cabinet', 'Aktenschrank', 'File cabinet', ['aktenschrank', 'haengeregistratur', 'akten', 'buero', 'cabinet'], 80, 45, [
    rect(0, 0, 80, 45),
    rect(0, 36, 80, 9, { f: 'soft', w: 1.2 }),
    ...lines(8, (i) => [12 + i * 8, 6, 12 + i * 8, 30], 0.8),
  ], { keep: true }),
  item(
    'reception-desk', 'Empfangstheke', 'Reception desk', ['empfang', 'theke', 'rezeption', 'tresen', 'reception'], 240, 128,
    [
      path('M0 40Q120 -20 240 40V100H200V80Q120 30 40 80V100H0Z'),
      path('M0 40Q120 -20 240 40V56Q120 -4 0 56Z', { f: 'soft', w: 1 }),
      rect(100, 118, 40, 8, { rx: 4, f: 'soft' }),
      circle(120, 98, 20),
    ],
    { keep: true },
  ),
  item('partition-screen', 'Stellwand', 'Partition screen', ['stellwand', 'trennwand', 'raumteiler', 'akustik', 'screen'], 120, 40, [
    rect(6, 4, 8, 32, { rx: 3, f: 'soft', w: 1.2 }),
    rect(106, 4, 8, 32, { rx: 3, f: 'soft', w: 1.2 }),
    rect(0, 16, 120, 8, { rx: 2, f: 'paper', w: 1.5 }),
  ]),
  item('whiteboard', 'Whiteboard', 'Whiteboard', ['whiteboard', 'tafel', 'wandtafel', 'buero', 'besprechung'], 180, 16, [
    rect(0, 0, 180, 7, { f: 'paper', w: 1.5 }),
    rect(20, 7, 140, 6, { rx: 1, f: 'soft', w: 1.2 }),
    rect(60, 8.5, 14, 3, { rx: 1.5, f: 'line', s: 'none' }),
    rect(80, 8.5, 14, 3, { rx: 1.5, f: 'line', s: 'none' }),
  ]),
]

// ---------- Bath and kitchen ----------

const wet: ShapeDef[] = [
  item('corner-bathtub', 'Eckbadewanne', 'Corner bathtub', ['eckwanne', 'badewanne', 'wanne', 'bad', 'bathtub'], 150, 150, [
    path('M0 0H150V50L50 150H0Z'),
    path('M14 14H118A104 104 0 0 1 14 118Z', { f: 'paper', w: 1.5 }),
    circle(34, 34, 4, { f: 'line', s: 'none' }),
  ], { keep: true }),
  item('walk-in-shower', 'Walk-in-Dusche', 'Walk-in shower', ['dusche', 'walk-in', 'bodengleich', 'bad', 'shower'], 140, 90, [
    rect(0, 0, 140, 90, { w: 1.5 }),
    rect(10, 12, 8, 66, { rx: 3, f: 'paper', w: 1.2 }),
    line(14, 18, 14, 72, 1),
    circle(84, 40, 15, { f: 'paper', w: 1.2 }),
    circle(84, 40, 6, { f: 'none', w: 1 }),
    rect(40, 84, 100, 6, { f: 'soft', w: 1 }),
  ]),
  item('towel-radiator', 'Handtuchheizkörper', 'Towel radiator', ['handtuchheizkoerper', 'handtuchwaermer', 'heizung', 'bad', 'towel'], 60, 16, [
    rect(4, 5, 52, 6, { rx: 3, w: 1.2 }),
    rect(17, 1, 26, 14, { rx: 2, f: 'soft', w: 1 }),
    circle(5, 8, 4.5, { f: 'paper', w: 1.5 }),
    circle(55, 8, 4.5, { f: 'paper', w: 1.5 }),
  ], { keep: true }),
  item('vanity', 'Waschtisch mit Unterschrank', 'Vanity unit', ['waschtisch', 'unterschrank', 'waschbecken', 'bad', 'vanity'], 100, 50, [
    rect(0, 0, 100, 50, { rx: 3 }),
    stroke('M4 44H96', 1, true),
    rect(22, 10, 56, 28, { rx: 12, f: 'paper', w: 1.5 }),
    circle(50, 6, 2.5, { f: 'line', s: 'none' }),
  ], { keep: true }),
  item(
    'l-kitchen', 'Küchenzeile L-Form', 'L-shaped kitchen', ['kueche', 'l-kueche', 'eckkueche', 'arbeitsplatte', 'kitchen'], 300, 240,
    [
      path('M0 0H300V60H60V240H0Z'),
      line(60, 0, 60, 60, 0.8),
      line(0, 60, 60, 60, 0.8),
      line(180, 0, 180, 60, 0.8),
      line(240, 0, 240, 60, 0.8),
      line(0, 180, 60, 180, 0.8),
      rect(190, 10, 40, 40, { rx: 8, f: 'paper', w: 1.2 }),
      circle(210, 8, 2, { f: 'line', s: 'none' }),
      ...[[17, 92, 10], [43, 92, 8], [17, 120, 8], [43, 120, 10]].map(([x, y, r]) => circle(x, y, r, { f: 'none', w: 1 })),
    ],
  ),
  item('tall-cabinet', 'Hochschrank', 'Tall cabinet', ['hochschrank', 'einbauschrank', 'mikrowelle', 'backofen', 'kueche'], 60, 60, [
    rect(0, 0, 60, 60),
    stroke('M0 0L60 54M60 0L0 54', 0.8),
    rect(0, 54, 60, 6, { f: 'soft', w: 1.2 }),
  ], { keep: true }),
  item('bar-counter', 'Theke mit Barhockern', 'Bar counter', ['theke', 'bar', 'barhocker', 'tresen', 'kueche'], 180, 98, [
    rect(0, 0, 180, 50),
    line(0, 38, 180, 38, 0.8),
    ...[35, 90, 145].flatMap((x) => [circle(x, 78, 18), circle(x, 78, 9, { f: 'none', w: 1 })]),
  ]),
]

// ---------- Windows ----------

const windows: ShapeDef[] = [
  item('double-window', 'Fenster zweiflüglig', 'Double casement window', ['fenster', 'zweifluegelig', 'fluegelfenster', 'casement', 'window'], 120, 74, [
    rect(0, 0, 120, 14, { f: 'paper', w: 1.5 }),
    line(0, 7, 120, 7, 1),
    line(60, 0, 60, 14, 1.2),
    stroke('M2 14V74M118 14V74', 1.5),
    stroke('M2 74A60 60 0 0 0 60 16M118 74A60 60 0 0 1 60 16', 1, true),
  ], { keep: true }),
  item('patio-door', 'Balkon-Schiebetür', 'Sliding patio door', ['balkontuer', 'schiebefenster', 'hebeschiebetuer', 'terrassentuer', 'patio'], 200, 30, [
    line(0, 0, 0, 20, 2.5),
    line(200, 0, 200, 20, 2.5),
    rect(2, 2, 108, 7, { f: 'paper', w: 1.2 }),
    line(2, 5.5, 110, 5.5, 0.8),
    rect(90, 11, 108, 7, { f: 'paper', w: 1.2 }),
    line(90, 14.5, 198, 14.5, 0.8),
    stroke('M60 26H140M132 22L140 26L132 30', 1),
  ]),
  item('skylight', 'Dachfenster', 'Skylight', ['dachfenster', 'oberlicht', 'dach', 'skylight', 'fenster'], 80, 100, [
    rect(0, 0, 80, 100, { f: 'none', w: 1.5, dash: true }),
    rect(10, 10, 60, 80, { f: 'soft', w: 1.2 }),
    stroke('M22 40L40 22M22 58L58 22', 1),
    rect(30, 84, 20, 4, { rx: 2, f: 'line', s: 'none' }),
  ], { keep: true }),
  item('bay-window', 'Erker', 'Bay window', ['erker', 'erkerfenster', 'vorbau', 'bay', 'fenster'], 240, 66, [
    path('M0 0L56 64H184L240 0H226L178 50H62L14 0Z', { f: 'paper', w: 1.5 }),
    stroke('M7 0L59 57H181L233 0', 1),
    line(56, 64, 62, 50, 1.2),
    line(184, 64, 178, 50, 1.2),
  ]),
]

export const SHAPES: ShapeDef[] = [...garden, ...office, ...wet, ...windows]
