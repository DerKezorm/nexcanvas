/**
 * Wireframe: the parts apps and web pages are sketched from. Buttons, switches and form fields, lists, tables and
 * cards, navigation (tabs, bars, breadcrumbs, pages, steps), dialogs and messages, small icons, and large phone,
 * tablet and monitor frames to lay the parts into. Drawn plain: paper, pale grey and one accent for what is active.
 */
import { circle, mark, path, rect, starPoints, stroke, through } from '../draw'
import type { Paint, ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'ui', name: { de: 'Bildschirm-Entwurf', en: 'Wireframe' } }

const BLUE = '#60a5fa'
const LIGHT = '#bfdbfe'
const DARK = '#3f3f46'

type Opts = { text?: ShapeDef['text']; keep?: boolean; hollow?: boolean }

/** A part of a screen: stretches unless `keep`, words inside where given, else quiet. */
const part = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[], o: Opts = {}): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  ...(o.keep ? { keep: true } : {}),
  ...(o.hollow ? { hollow: true } : {}),
  elements,
  ...(o.text ? { text: o.text } : { quiet: true }),
  fill,
})

/** Words inside, from x to x + w along the whole height (parts of the box). */
const inside = (x: number, w: number) => ({ x, y: 0, w, h: 1 })

/** A placeholder line of words: a pale rounded bar. */
const bar = (x: number, y: number, w: number, h = 6, f: Paint = 'soft'): ShapeElement => rect(x, y, w, h, { rx: h / 2, f, s: 'none' })
/** A thin line in the pale grey (dividers inside a panel). */
const faint = (d: string, w = 1.2): ShapeElement => path(d, { f: 'none', s: 'soft', w })
/** A line in the dark line colour, as thin as a divider. */
const line2 = (d: string, w = 1.2): ShapeElement => stroke(d, w)
/** A sign drawn in paper on the fill (a tick on a blue box). */
const onPaper = (d: string, w = 2.5): ShapeElement => path(d, { f: 'none', s: 'paper', w })

const down = (cx: number, cy: number, s: number) => `M${cx - s} ${cy - s / 2}L${cx} ${cy + s / 2}L${cx + s} ${cy - s / 2}`
const up = (cx: number, cy: number, s: number) => `M${cx - s} ${cy + s / 2}L${cx} ${cy - s / 2}L${cx + s} ${cy + s / 2}`
const right = (cx: number, cy: number, s: number) => `M${cx - s / 2} ${cy - s}L${cx + s / 2} ${cy}L${cx - s / 2} ${cy + s}`
const left = (cx: number, cy: number, s: number) => `M${cx + s / 2} ${cy - s}L${cx - s / 2} ${cy}L${cx + s / 2} ${cy + s}`
const cross = (cx: number, cy: number, s: number) => `M${cx - s} ${cy - s}L${cx + s} ${cy + s}M${cx + s} ${cy - s}L${cx - s} ${cy + s}`

/** A digit 1, 2 or 3 of height h around cx, cy, as a line. */
function digit(n: 1 | 2 | 3, cx: number, cy: number, h: number): string {
  const a = h / 2
  const b = h * 0.3
  if (n === 1) return `M${cx - b * 0.6} ${cy - a + b * 0.6}L${cx + b * 0.1} ${cy - a}V${cy + a}`
  if (n === 2) return `M${cx - b} ${cy - a * 0.45}Q${cx - b} ${cy - a} ${cx} ${cy - a}Q${cx + b} ${cy - a} ${cx + b} ${cy - a * 0.45}Q${cx + b} ${cy} ${cx - b} ${cy + a}H${cx + b * 1.05}`
  return `M${cx - b} ${cy - a}H${cx + b}L${cx - b * 0.1} ${cy - a * 0.1}Q${cx + b * 1.05} ${cy - a * 0.1} ${cx + b * 1.05} ${cy + a * 0.42}Q${cx + b * 1.05} ${cy + a} ${cx} ${cy + a}Q${cx - b * 0.7} ${cy + a} ${cx - b * 1.05} ${cy + a * 0.6}`
}

/** A magnifying glass around the lens at cx, cy. */
const lens = (cx: number, cy: number, r: number, w = 2): ShapeElement[] => [circle(cx, cy, r, { f: 'none', w }), stroke(`M${cx + r * 0.72} ${cy + r * 0.72}L${cx + r * 1.6} ${cy + r * 1.6}`, w + 0.5)]

// ---------- Buttons and controls ----------

const controls: ShapeDef[] = [
  part('button-primary', 'Knopf', 'Button', 140, 44, BLUE, [rect(0, 0, 140, 44, { rx: 10 })], ['knopf', 'button', 'primaer', 'primary', 'aktion', 'cta'], { text: inside(0.08, 0.84) }),
  part('button-secondary', 'Knopf, zweitrangig', 'Secondary button', 140, 44, 'none', [rect(0, 0, 140, 44, { rx: 10 })], ['knopf', 'button', 'sekundaer', 'secondary', 'abbrechen', 'outline'], { text: inside(0.08, 0.84) }),
  part('button-icon', 'Symbolknopf', 'Icon button', 48, 48, BLUE, [circle(24, 24, 23), mark('M24 13V35M13 24H35', 3.5)], ['knopf', 'button', 'plus', 'fab', 'symbol', 'icon'], { keep: true }),
  part('button-group', 'Knopfgruppe', 'Button group', 180, 40, BLUE, [
    rect(0, 0, 180, 40, { rx: 8, f: 'paper' }),
    path('M8 0H60V40H8Q0 40 0 32V8Q0 0 8 0Z', { s: 'none' }),
    rect(0, 0, 180, 40, { rx: 8, f: 'none' }),
    line2('M60 0V40M120 0V40'),
    bar(16, 17, 28, 6, 'paper'),
    bar(76, 17, 28),
    bar(136, 17, 28),
  ], ['segmente', 'segmented', 'umschalter', 'gruppe', 'group', 'auswahl']),
  part('toggle-on', 'Schalter an', 'Switch on', 76, 40, BLUE, [rect(1, 1, 74, 38, { rx: 19 }), circle(56, 20, 14, { f: 'paper' })], ['schalter', 'an', 'ein', 'toggle', 'switch', 'on'], { keep: true }),
  part('toggle-off', 'Schalter aus', 'Switch off', 76, 40, 'none', [rect(1, 1, 74, 38, { rx: 19, f: 'soft' }), circle(20, 20, 14, { f: 'paper' })], ['schalter', 'aus', 'toggle', 'switch', 'off'], { keep: true }),
  part('checkbox', 'Kontrollkästchen', 'Checkbox', 100, 32, BLUE, [rect(2, 2, 28, 28, { rx: 6 }), onPaper('M9 16L14 22L24 10', 3.5)], ['kaestchen', 'checkbox', 'haken', 'auswahl', 'formular'], { keep: true, text: { x: 0.34, y: 0, w: 0.66, h: 1 } }),
  part('radio', 'Optionsknopf', 'Radio button', 100, 32, BLUE, [circle(16, 16, 14, { f: 'paper' }), circle(16, 16, 7.5, { s: 'none' })], ['option', 'radio', 'auswahl', 'formular', 'einer'], { keep: true, text: { x: 0.34, y: 0, w: 0.66, h: 1 } }),
  part('slider', 'Schieberegler', 'Slider', 160, 32, BLUE, [rect(2, 12, 156, 8, { rx: 4, f: 'soft' }), rect(2, 12, 92, 8, { rx: 4 }), circle(94, 16, 13, { f: 'paper' })], ['regler', 'slider', 'lautstaerke', 'wert', 'range']),
  part('rating', 'Bewertung', 'Star rating', 160, 32, BLUE, [0, 1, 2, 3, 4].map((i) => path(through(starPoints(5, 16 + i * 32, 17, 15, 6.5)), { f: i < 3 ? 'fill' : 'paper' })), ['sterne', 'stars', 'bewertung', 'rating', 'feedback']),
]

// ---------- Form fields ----------

/** A field of a form: a paper box with round corners. */
const box = (vw: number, vh: number, rx = 6) => rect(1, 1, vw - 2, vh - 2, { rx })

const fields: ShapeDef[] = [
  part('input', 'Eingabefeld', 'Text field', 180, 40, 'none', [box(180, 40), stroke('M14 11V29', 2)], ['feld', 'eingabe', 'input', 'formular', 'text'], { text: inside(0.12, 0.84) }),
  part('search', 'Suchfeld', 'Search field', 180, 40, 'none', [box(180, 40, 19), ...lens(22, 18, 7)], ['suche', 'search', 'feld', 'lupe', 'finden'], { text: inside(0.22, 0.72) }),
  part('textarea', 'Textbereich', 'Text area', 180, 100, 'none', [box(180, 100), stroke('M172 84L164 92M172 90L170 92', 1.5)], ['text', 'mehrzeilig', 'textarea', 'kommentar', 'nachricht'], { text: { x: 0.06, y: 0.08, w: 0.86, h: 0.84 } }),
  part('select', 'Auswahlliste', 'Dropdown', 180, 40, 'none', [box(180, 40), line2('M144 8V32'), stroke(down(162, 20, 6), 2.5)], ['auswahl', 'dropdown', 'select', 'liste', 'menue'], { text: inside(0.06, 0.72) }),
  part('select-open', 'Auswahlliste offen', 'Open dropdown', 180, 156, BLUE, [
    rect(1, 1, 178, 38, { rx: 6, f: 'paper' }),
    line2('M144 8V32'),
    stroke(up(162, 20, 6), 2.5),
    rect(1, 46, 178, 108, { rx: 6, f: 'paper' }),
    rect(6, 52, 168, 30, { rx: 4, s: 'none' }),
    bar(16, 64, 80, 6, 'paper'),
    bar(16, 98, 100),
    bar(16, 132, 64),
  ], ['auswahl', 'dropdown', 'select', 'offen', 'optionen', 'menue'], { text: { x: 0.06, y: 0, w: 0.72, h: 40 / 156 } }),
  part('date-field', 'Datumsfeld', 'Date field', 180, 40, 'none', [box(180, 40), rect(148, 10, 22, 21, { rx: 3, f: 'none', w: 1.8 }), stroke('M148 17H170M154 7V12M164 7V12', 1.8)], ['datum', 'date', 'kalender', 'termin', 'feld'], { text: inside(0.06, 0.72) }),
]

// ---------- Content ----------

/** A small picture sign: hills and a sun, as lines. */
const picture = (x: number, y: number, w: number, h: number, sw = 1.5): ShapeElement[] => [
  stroke(`M${x} ${y + h}L${x + w * 0.36} ${y + h * 0.4}L${x + w * 0.62} ${y + h * 0.78}L${x + w * 0.76} ${y + h * 0.6}L${x + w} ${y + h}`, sw),
  circle(x + w * 0.78, y + h * 0.12, Math.max(2, w * 0.1), { f: 'line', s: 'none' }),
]

const content: ShapeDef[] = [
  part('list', 'Liste', 'List', 180, 150, 'none', [
    rect(1, 1, 178, 148, { rx: 6 }),
    line2('M1 50H179M1 100H179', 1),
    ...[0, 50, 100].flatMap((y) => [bar(16, y + 16, 110, 7), bar(16, y + 29, 70, 5), stroke(right(162, y + 25, 6), 2)]),
  ], ['liste', 'list', 'zeilen', 'eintraege', 'rows']),
  part('list-item', 'Listeneintrag mit Bild', 'List item with image', 200, 56, 'none', [
    rect(1, 1, 198, 54, { rx: 6 }),
    rect(8, 8, 40, 40, { rx: 4, f: 'soft', w: 1.2 }),
    ...picture(13, 17, 30, 24),
    stroke(right(186, 28, 6), 2),
  ], ['liste', 'eintrag', 'zeile', 'item', 'vorschaubild', 'thumbnail'], { text: { x: 0.28, y: 0.1, w: 0.6, h: 0.8 } }),
  part('data-table', 'Tabelle', 'Data table', 200, 120, 'none', [
    rect(1, 1, 198, 118, { rx: 4, f: 'paper' }),
    path('M1 25V5Q1 1 5 1H195Q199 1 199 5V25Z', { f: 'soft', s: 'none' }),
    line2('M1 25H199', 1.5),
    line2('M1 56H199M1 87H199M67 1V119M133 1V119', 1),
    bar(10, 10, 40, 6, 'line'),
    bar(76, 10, 40, 6, 'line'),
    bar(142, 10, 40, 6, 'line'),
  ], ['tabelle', 'table', 'grid', 'daten', 'spalten', 'zeilen']),
  part('card', 'Karte', 'Card', 160, 200, BLUE, [
    rect(1, 1, 158, 198, { rx: 8, f: 'paper' }),
    path('M1 90V9Q1 1 9 1H151Q159 1 159 9V90Z', { f: 'soft', s: 'none' }),
    line2('M1 90H159'),
    ...picture(34, 30, 92, 50, 2),
    rect(12, 164, 64, 24, { rx: 6 }),
  ], ['karte', 'card', 'kachel', 'beitrag', 'produkt'], { text: { x: 0.07, y: 0.48, w: 0.86, h: 0.3 } }),
  part('image', 'Bild', 'Image', 120, 90, 'none', [
    rect(1, 1, 118, 88, { rx: 6, f: 'paper' }),
    path('M1 72L38 36L64 62L80 48L119 82V83Q119 89 113 89H7Q1 89 1 83Z', { f: 'soft', w: 1.5 }),
    circle(86, 24, 9, { f: 'soft', w: 1.5 }),
  ], ['bild', 'foto', 'image', 'platzhalter', 'placeholder']),
  part('video', 'Videoplayer', 'Video player', 160, 100, BLUE, [
    rect(1, 1, 158, 98, { rx: 6, f: 'soft' }),
    circle(80, 42, 17, { f: 'paper' }),
    path('M74 33L90 42L74 51Z', { f: 'line', s: 'none' }),
    path('M12 77L20 82.5L12 88Z', { f: 'line', s: 'none' }),
    rect(30, 80, 118, 5, { rx: 2.5, f: 'paper', s: 'none' }),
    rect(30, 80, 50, 5, { rx: 2.5, s: 'none' }),
    circle(80, 82.5, 5, { f: 'paper' }),
  ], ['video', 'player', 'film', 'abspielen', 'play', 'medien']),
]

// ---------- Navigation ----------

const navigation: ShapeDef[] = [
  part('tabs', 'Reiter', 'Tabs', 240, 44, BLUE, [
    ...[84, 162].map((x) => path(`M${x} 43V10Q${x} 4 ${x + 6} 4H${x + 66}Q${x + 72} 4 ${x + 72} 10V43`, { f: 'soft', w: 1.2 })),
    line2('M0 43H240'),
    path('M6 43V10Q6 4 12 4H72Q78 4 78 10V43', { w: 2 }),
    bar(22, 19, 40, 7, 'paper'),
    bar(100, 19, 40, 7),
    bar(178, 19, 40, 7),
  ], ['reiter', 'tabs', 'registerkarten', 'navigation', 'umschalten']),
  part('top-bar', 'Navigationsleiste', 'Navigation bar', 320, 56, BLUE, [
    rect(1, 1, 318, 54, { rx: 6, f: 'paper' }),
    rect(14, 14, 28, 28, { rx: 7 }),
    bar(170, 25, 28, 6),
    bar(210, 25, 28, 6),
    bar(250, 25, 28, 6),
    circle(298, 28, 12, { f: 'soft' }),
  ], ['navigation', 'navbar', 'kopfzeile', 'header', 'menue', 'leiste'], { text: { x: 0.16, y: 0, w: 0.34, h: 1 } }),
  part('sidebar', 'Seitenleiste', 'Sidebar', 120, 300, BLUE, [
    rect(1, 1, 118, 298, { rx: 6, f: 'paper' }),
    line2('M1 44H119', 1),
    rect(6, 56, 108, 30, { rx: 6, s: 'none' }),
    rect(14, 64, 14, 14, { rx: 3, f: 'paper', s: 'none' }),
    bar(36, 68, 60, 6, 'paper'),
    ...[90, 124, 158, 192].flatMap((y) => [rect(14, y + 8, 14, 14, { rx: 3, f: 'soft', s: 'none' }), bar(36, y + 12, 60, 6)]),
    line2('M1 256H119', 1),
    circle(24, 278, 10, { f: 'soft' }),
    bar(42, 275, 50, 6),
  ], ['seitenleiste', 'sidebar', 'menue', 'navigation', 'drawer'], { text: { x: 0.08, y: 0, w: 0.84, h: 44 / 300 } }),
  part('tab-bar', 'Unterleiste', 'Tab bar', 240, 56, BLUE, [
    rect(1, 1, 238, 54, { rx: 6, f: 'paper' }),
    path('M20 23L30 14L40 23V32H20Z', { w: 1.8 }),
    ...lens(88, 21, 6, 1.8),
    path('M143 30Q145 28 145 23Q145 15 150 15Q155 15 155 23Q155 28 157 30Z', { f: 'none', w: 1.8 }),
    circle(150, 32.5, 1.8, { f: 'line', s: 'none' }),
    circle(210, 19, 4.5, { f: 'none', w: 1.8 }),
    stroke('M202 32Q202 25 210 25Q218 25 218 32', 1.8),
    bar(18, 41, 24, 5, 'fill'),
    bar(78, 41, 24, 5),
    bar(138, 41, 24, 5),
    bar(198, 41, 24, 5),
  ], ['unterleiste', 'tab bar', 'navigation', 'app', 'leiste', 'bottom']),
  part('breadcrumb', 'Brotkrumen', 'Breadcrumb', 160, 28, BLUE, [
    path('M2 14L12 5L22 14V24H2Z', { w: 1.8 }),
    stroke(right(34, 14, 5), 2),
    bar(44, 9, 44, 10, 'fill'),
    stroke(right(102, 14, 5), 2),
    bar(114, 9, 44, 10),
  ], ['brotkrumen', 'breadcrumb', 'pfad', 'navigation', 'ebene']),
  part('pagination', 'Seitenzahlen', 'Pagination', 220, 36, BLUE, [
    ...[2, 48, 94, 140, 186].map((x, i) => rect(x, 2, 32, 32, { rx: 6, f: i === 2 ? 'fill' : 'paper' })),
    stroke(left(18, 18, 6), 2.2),
    stroke(digit(1, 64, 18, 14), 2.2),
    mark(digit(2, 110, 18, 14), 2.2),
    stroke(digit(3, 156, 18, 14), 2.2),
    stroke(right(202, 18, 6), 2.2),
  ], ['seiten', 'pagination', 'blaettern', 'weiter', 'zurueck', 'seitenzahl']),
  part('steps', 'Schritte', 'Steps', 200, 40, BLUE, [
    rect(36, 18, 48, 4, { rx: 2, s: 'none' }),
    rect(116, 18, 48, 4, { rx: 2, f: 'soft', s: 'none' }),
    circle(20, 20, 18),
    onPaper('M12 20L18 26L28 14', 3),
    circle(100, 20, 17, { f: 'paper', s: 'fill', w: 3 }),
    stroke(digit(2, 100, 20, 14), 2.2),
    circle(180, 20, 18, { f: 'soft', s: 'none' }),
    stroke(digit(3, 180, 20, 14), 2.2),
  ], ['schritte', 'stepper', 'fortschritt', 'assistent', 'wizard', 'ablauf']),
  part('accordion', 'Akkordeon', 'Accordion', 200, 160, 'none', [
    rect(1, 1, 198, 158, { rx: 6, f: 'paper' }),
    faint('M1 36H199'),
    line2('M1 88H199M1 124H199'),
    stroke(up(182, 18, 6), 2),
    bar(14, 48, 160, 6),
    bar(14, 60, 130, 6),
    bar(14, 72, 90, 6),
    bar(14, 103, 80, 7),
    stroke(down(182, 106, 6), 2),
    bar(14, 139, 64, 7),
    stroke(down(182, 142, 6), 2),
  ], ['akkordeon', 'accordion', 'aufklappen', 'faq', 'bereiche', 'collapse'], { text: { x: 0.05, y: 0, w: 0.75, h: 36 / 160 } }),
]

// ---------- Messages and small signs ----------

const messages: ShapeDef[] = [
  part('dialog', 'Dialog', 'Dialog', 220, 140, BLUE, [
    rect(1, 1, 218, 138, { rx: 10, f: 'paper' }),
    stroke(cross(200, 20, 5), 2),
    rect(84, 98, 60, 28, { rx: 6, f: 'paper' }),
    rect(152, 98, 58, 28, { rx: 6 }),
  ], ['dialog', 'modal', 'fenster', 'popup', 'abfrage', 'bestaetigen'], { text: { x: 0.07, y: 0.07, w: 0.8, h: 0.55 } }),
  part('banner', 'Hinweis-Banner', 'Alert banner', 260, 48, LIGHT, [
    rect(1, 1, 258, 46, { rx: 6 }),
    circle(24, 24, 10, { f: 'paper' }),
    stroke('M24 22.5V30', 2.5),
    circle(24, 18, 1.8, { f: 'line', s: 'none' }),
    mark(cross(240, 24, 5), 2),
  ], ['hinweis', 'banner', 'alert', 'info', 'meldung', 'warnung'], { text: { x: 0.15, y: 0, w: 0.72, h: 1 } }),
  part('toast', 'Kurzmeldung', 'Toast', 220, 44, DARK, [
    rect(1, 1, 218, 42, { rx: 10 }),
    circle(22, 22, 10, { f: 'paper', s: 'none' }),
    stroke('M17 22.5L21 26.5L27.5 18.5', 2.2),
  ], ['toast', 'snackbar', 'meldung', 'erfolg', 'gespeichert', 'popup'], { text: { x: 0.16, y: 0, w: 0.8, h: 1 } }),
  part('tooltip', 'Tooltip', 'Tooltip', 140, 56, DARK, [path('M8 1H132Q139 1 139 8V36Q139 43 132 43H80L70 54L60 43H8Q1 43 1 36V8Q1 1 8 1Z')], ['tooltip', 'kurzinfo', 'hilfe', 'hover', 'hinweis'], { text: { x: 0.06, y: 0, w: 0.88, h: 43 / 56 } }),
  part('badge', 'Status-Chip', 'Badge', 80, 28, BLUE, [rect(1, 1, 78, 26, { rx: 13 }), circle(15, 14, 4, { f: 'paper', s: 'none' })], ['badge', 'chip', 'etikett', 'label', 'status', 'tag'], { text: { x: 0.28, y: 0, w: 0.66, h: 1 } }),
  part('loading-bar', 'Ladebalken', 'Loading bar', 200, 16, BLUE, [
    rect(1, 1, 198, 14, { rx: 7, f: 'paper' }),
    rect(1, 1, 130, 14, { rx: 7 }),
    mark('M24 2L16 14M42 2L34 14M60 2L52 14M78 2L70 14M96 2L88 14M114 2L106 14', 2.5),
    rect(1, 1, 198, 14, { rx: 7, f: 'none' }),
  ], ['laden', 'loading', 'ladebalken', 'warten', 'progress']),
  part('spinner', 'Ladekreis', 'Spinner', 48, 48, BLUE, [
    circle(24, 24, 22, { f: 'soft', s: 'none' }),
    circle(24, 24, 14, { f: 'paper', s: 'none' }),
    path('M24 2A22 22 0 0 1 43.1 35L36.1 31A14 14 0 0 0 24 10Z', { w: 1.5 }),
  ], ['laden', 'spinner', 'warten', 'loading', 'kreis'], { keep: true }),
  part('avatar', 'Profilbild', 'Avatar', 48, 48, LIGHT, [
    circle(24, 24, 23, { f: 'paper' }),
    path('M9.5 41.5Q12 30 24 30Q36 30 38.5 41.5A23 23 0 0 1 9.5 41.5Z', { w: 1.5 }),
    circle(24, 19, 8, { w: 1.5 }),
    circle(24, 24, 23, { f: 'none' }),
  ], ['avatar', 'profil', 'nutzer', 'user', 'person', 'konto'], { keep: true }),
  part('hamburger', 'Menü', 'Menu', 40, 40, 'none', [6, 17.5, 29].map((y) => rect(4, y, 32, 5, { rx: 2.5, f: 'line', s: 'none' })), ['menue', 'hamburger', 'navigation', 'striche', 'menu'], { keep: true }),
  part('kebab', 'Mehr-Menü', 'More menu', 40, 40, 'none', [8, 20, 32].map((y) => circle(20, y, 4.2, { f: 'line', s: 'none' })), ['menue', 'mehr', 'kebab', 'punkte', 'optionen', 'more'], { keep: true }),
]

// ---------- Frames, pointer, keyboard ----------

/** Key caps from left to right as one path: [x, width] pairs on the row at y, h high. */
const keys = (y: number, h: number, caps: [number, number][]) => caps.map(([x, w]) => `M${x} ${y}h${w}v${h}h${-w}Z`).join('')
const row = (x0: number, count: number, w: number, gap: number): [number, number][] => Array.from({ length: count }, (_, i) => [Math.round((x0 + i * (w + gap)) * 10) / 10, w])

const frames: ShapeDef[] = [
  part('phone-frame', 'Handy-Rahmen', 'Phone frame', 200, 400, 'none', [
    rect(1, 1, 198, 398, { rx: 30 }),
    rect(10, 30, 180, 340, { rx: 6, f: 'paper', w: 1.2 }),
    mark('M82 16H118', 3),
    mark('M86 385H114', 3),
  ], ['handy', 'smartphone', 'mobil', 'rahmen', 'mockup', 'wireframe'], { hollow: true, text: { x: 0.1, y: 0.085, w: 0.8, h: 0.07 } }),
  part('tablet-frame', 'Tablet-Rahmen', 'Tablet frame', 400, 300, 'none', [
    rect(1, 1, 398, 298, { rx: 24 }),
    rect(24, 14, 352, 272, { rx: 6, f: 'paper', w: 1.2 }),
    circle(12, 150, 3.5, { f: 'line', s: 'none' }),
  ], ['tablet', 'ipad', 'rahmen', 'mockup', 'wireframe', 'quer'], { hollow: true, text: { x: 0.08, y: 0.06, w: 0.84, h: 0.08 } }),
  part('monitor-frame', 'Monitor-Rahmen', 'Monitor frame', 400, 300, 'none', [
    path('M176 240L170 282H230L224 240Z'),
    rect(120, 280, 160, 18, { rx: 6 }),
    rect(1, 1, 398, 240, { rx: 10 }),
    rect(12, 12, 376, 206, { rx: 3, f: 'paper', w: 1.2 }),
  ], ['monitor', 'desktop', 'bildschirm', 'rahmen', 'mockup', 'wireframe'], { hollow: true, text: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 } }),
  part('cursor', 'Mauszeiger', 'Cursor', 36, 52, 'none', [path(through([[3, 2], [3, 42], [12.5, 33.5], [19, 48], [26.5, 44.8], [20, 30.5], [32, 30.5]]), { w: 2.2 })], ['zeiger', 'cursor', 'maus', 'klick', 'pfeil', 'pointer'], { keep: true }),
  part('keyboard', 'Bildschirmtastatur', 'On-screen keyboard', 200, 90, 'none', [
    rect(1, 1, 198, 88, { rx: 6, f: 'soft' }),
    path(keys(6, 16, row(6, 10, 16, 3.2)) + keys(26, 16, row(15.6, 9, 16, 3.2)) + keys(46, 16, [[6, 24], ...row(34.4, 7, 16, 3.2), [170, 24]]) + keys(66, 18, [[6, 34], [44, 112], [160, 34]]), { f: 'paper', w: 1 }),
  ], ['tastatur', 'keyboard', 'eingabe', 'tippen', 'handy', 'tasten']),
]

export const SHAPES: ShapeDef[] = [...controls, ...fields, ...content, ...navigation, ...messages, ...frames]
