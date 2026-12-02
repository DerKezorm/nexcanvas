/**
 * More house and electrics: circuit symbols with wires to dock lines on (resistor, capacitor, LED, cell, ground, fuse,
 * open switch, motor), and further plan symbols for shutters, contacts, ventilation, plumbing, the garage and the door.
 */
import { BELOW, circle, LIGHT, line, mark, path, rect, stroke } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'house', more: true }

const symbol = (id: string, de: string, en: string, vw: number, vh: number, elements: ShapeElement[], words: string[], fill = 'none'): ShapeDef => ({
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

/** A small arrow head as a dark triangle, its tip at x, y, pointing along dx, dy. */
const head = (x: number, y: number, dx: number, dy: number, s = 5): ShapeElement => {
  const l = Math.hypot(dx, dy)
  const ux = dx / l
  const uy = dy / l
  const bx = x - ux * s
  const by = y - uy * s
  const r = (n: number) => Math.round(n * 10) / 10
  return path(`M${r(x)} ${r(y)}L${r(bx - uy * s * 0.55)} ${r(by + ux * s * 0.55)}L${r(bx + uy * s * 0.55)} ${r(by - ux * s * 0.55)}Z`, { f: 'line', s: 'none' })
}

const WATER = '#93c5fd'

/** A water drop, its tip at cx, top. */
const drop = (cx: number, top: number, r: number, look: { f?: 'fill' | 'paper' } = {}) =>
  path(`M${cx} ${top}C${cx} ${top} ${cx + r} ${top + r * 1.2} ${cx + r} ${top + r * 1.8}A${r} ${r} 0 0 1 ${cx - r} ${top + r * 1.8}C${cx - r} ${top + r * 1.2} ${cx} ${top} ${cx} ${top}Z`, { f: look.f ?? 'fill' })

export const SHAPES: ShapeDef[] = [
  // Circuit symbols: plain lines, wires out to the left and right edge.
  symbol('resistor', 'Widerstand', 'Resistor', 80, 24, [line(0, 12, 20, 12), rect(20, 3, 40, 18, { f: 'none' }), line(60, 12, 80, 12)], ['widerstand', 'resistor', 'ohm', 'schaltplan', 'schaltzeichen']),
  symbol('capacitor', 'Kondensator', 'Capacitor', 80, 40, [line(0, 20, 35, 20), line(35, 3, 35, 37, 3), line(45, 3, 45, 37, 3), line(45, 20, 80, 20)], ['kondensator', 'capacitor', 'kapazitaet', 'schaltplan', 'schaltzeichen']),
  symbol('led', 'Leuchtdiode', 'LED', 80, 50, [
    line(0, 32, 28, 32),
    path('M28 18L52 32L28 46Z', { f: 'none' }),
    line(52, 18, 52, 46),
    line(52, 32, 80, 32),
    stroke('M42 15L50 7M50 19L58 11', 1.8),
    head(53, 4, 1, -1),
    head(61, 8, 1, -1),
  ], ['led', 'diode', 'leuchtdiode', 'schaltplan', 'schaltzeichen']),
  symbol('battery-cell', 'Batterie (Schaltzeichen)', 'Battery cell', 80, 40, [line(0, 20, 35, 20), line(35, 3, 35, 37, 2), line(45, 11, 45, 29, 5), line(45, 20, 80, 20), stroke('M20 6H28M24 2V10', 1.5)], ['batterie', 'zelle', 'spannung', 'battery', 'schaltzeichen']),
  symbol('ground', 'Erdung', 'Ground', 40, 40, [line(20, 0, 20, 18), line(3, 18, 37, 18, 2.5), line(9, 27, 31, 27, 2.5), line(15, 36, 25, 36, 2.5)], ['erdung', 'erde', 'masse', 'ground', 'schutzleiter', 'schaltzeichen']),
  symbol('fuse', 'Sicherung', 'Fuse', 80, 24, [line(0, 12, 80, 12), rect(20, 3, 40, 18, { f: 'none' }), line(20, 12, 60, 12)], ['sicherung', 'fuse', 'schmelzsicherung', 'schaltplan', 'schaltzeichen']),
  symbol('switch-open', 'Schalter offen', 'Open switch', 80, 32, [line(0, 26, 22, 26), circle(24, 26, 2.5, { f: 'line', s: 'none' }), line(24, 26, 54, 6), circle(56, 26, 2.5, { f: 'line', s: 'none' }), line(58, 26, 80, 26)], ['schalter', 'switch', 'offen', 'kontakt', 'schaltzeichen']),
  symbol('motor', 'Motor', 'Motor', 80, 44, [line(0, 22, 20, 22), circle(40, 22, 20, { f: 'none' }), line(60, 22, 80, 22), stroke('M31 31V13L40 24L49 13V31', 2.5)], ['motor', 'antrieb', 'elektromotor', 'schaltplan', 'schaltzeichen']),

  // Plan symbols.
  symbol('roller-shutter', 'Rollladen', 'Roller shutter', 60, 64, [
    rect(4, 12, 52, 44, { f: 'paper' }),
    mark('M4 23H56M4 34H56M4 45H56', 1.5),
    rect(0, 0, 60, 14, { rx: 4 }),
    rect(2, 52, 56, 8, { rx: 2 }),
    stroke('M30 4V10M27 7L30 4L33 7', 1.5),
  ], ['rollladen', 'rolladen', 'jalousie', 'shutter', 'blinds', 'motor'], LIGHT),
  symbol('door-contact', 'Türkontakt', 'Door contact', 52, 60, [
    rect(0, 0, 32, 60, { rx: 2, f: 'soft' }),
    rect(4, 4, 24, 56, { rx: 1 }),
    circle(22, 34, 2.6, { f: 'line', s: 'none' }),
    rect(28, 6, 10, 16, { rx: 2, f: 'paper' }),
    stroke('M42 9A6 6 0 0 1 42 19M46 6A10 10 0 0 1 46 22', 1.5),
  ], ['tuer', 'kontakt', 'tuerkontakt', 'door', 'sensor', 'alarm'], LIGHT),
  symbol('water-leak', 'Wassermelder', 'Water leak sensor', 48, 48, [
    drop(24, 0, 9),
    drop(10, 12, 4.5),
    drop(38, 12, 4.5),
    rect(4, 28, 40, 14, { rx: 7 }),
    circle(24, 35, 2.4, { f: 'ink', s: 'none' }),
    stroke('M0 46Q6 43 12 46T24 46T36 46T48 46', 1.5),
  ], ['wasser', 'leck', 'wassermelder', 'leak', 'sensor', 'alarm'], WATER),
  symbol('ventilation-unit', 'Lüftungsgerät (WRG)', 'Heat recovery unit', 90, 60, [
    rect(0, 10, 12, 12, { f: 'soft' }),
    rect(0, 38, 12, 12, { f: 'soft' }),
    rect(78, 10, 12, 12, { f: 'soft' }),
    rect(78, 38, 12, 12, { f: 'soft' }),
    rect(10, 2, 70, 56, { rx: 5 }),
    path('M45 10L65 30L45 50L25 30Z', { f: 'paper' }),
    stroke('M35 20L55 40M55 20L35 40', 1.5),
  ], ['lueftung', 'kwl', 'waermerueckgewinnung', 'ventilation', 'hrv', 'mvhr'], LIGHT),
  symbol('circulation-pump', 'Zirkulationspumpe', 'Circulation pump', 72, 40, [
    rect(0, 15, 72, 10, { f: 'soft' }),
    circle(36, 20, 18),
    mark('M27 4.4L54 20L27 35.6', 2.2),
  ], ['pumpe', 'zirkulation', 'umwaelzpumpe', 'pump', 'heizung', 'warmwasser'], WATER),
  symbol('water-meter', 'Wasserzähler', 'Water meter', 72, 52, [
    rect(0, 20, 72, 12, { f: 'soft' }),
    circle(36, 26, 24),
    circle(36, 26, 16, { f: 'paper' }),
    rect(28, 15, 16, 7, { rx: 1, f: 'soft', w: 1.2 }),
    stroke('M36 30L45 36', 2),
    circle(36, 30, 2.4, { f: 'line', s: 'none' }),
  ], ['wasserzaehler', 'zaehler', 'wasser', 'water meter', 'verbrauch'], WATER),
  symbol('garage-door', 'Garagentorantrieb', 'Garage door opener', 72, 64, [
    path('M0 20L36 0L72 20V64H0Z'),
    rect(10, 28, 52, 36, { f: 'paper' }),
    stroke('M10 37H62M10 46H62M10 55H62', 1.5),
    rect(28, 12, 16, 9, { rx: 2, f: 'paper', w: 1.5 }),
    mark('M36 21V28', 2),
  ], ['garage', 'tor', 'torantrieb', 'garage door', 'opener', 'antrieb'], LIGHT),
  symbol('smart-lock', 'Smartes Türschloss', 'Smart lock', 44, 64, [
    rect(2, 14, 40, 50, { rx: 12 }),
    circle(22, 40, 12, { f: 'paper' }),
    rect(19, 30, 6, 20, { rx: 3, f: 'line', s: 'none' }),
    stroke('M14 8A12 12 0 0 1 30 8M8 3A20 20 0 0 1 36 3', 1.8),
  ], ['schloss', 'tuerschloss', 'smart lock', 'tueroeffner', 'zutritt'], LIGHT),
]
