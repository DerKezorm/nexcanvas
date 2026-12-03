/**
 * More for flowcharts: lanes and pools, phases and groups, fork and join bars, steps with a sign (automatic, by hand,
 * check, error, mail, repeat, collapsed), start and end in colour, stop, timer and event, messages sent and received,
 * steps in a row, notes and callouts, files, folders, forms, reports, tables, several databases and a queue.
 */
import { BELOW, circle, ellipse, gearPath, LIGHT, mark, outline, path, rect, stroke, through } from '../draw'
import type { ShapeDef } from '../types'

export const PACK = { id: 'flow', more: true }

const GREEN = '#bbf7d0'
const RED = '#fecaca'
const YELLOW = '#fef08a'
const AMBER = '#fde68a'

type Pt = [number, number]

const octagon: Pt[] = [[23.4, 0], [56.6, 0], [80, 23.4], [80, 56.6], [56.6, 80], [23.4, 80], [0, 56.6], [0, 23.4]]
const sendFlag: Pt[] = [[0, 0], [110, 0], [140, 35], [110, 70], [0, 70]]
const receiveFlag: Pt[] = [[0, 0], [140, 0], [140, 70], [0, 70], [30, 35]]
const chevron: Pt[] = [[0, 0], [115, 0], [140, 35], [115, 70], [0, 70], [25, 35]]
const blockArrow: Pt[] = [[0, 20], [100, 20], [100, 0], [140, 35], [100, 70], [100, 50], [0, 50]]
const loopEnd: Pt[] = [[0, 0], [140, 0], [140, 50], [120, 70], [20, 70], [0, 50]]
const note: Pt[] = [[0, 0], [116, 0], [140, 24], [140, 90], [0, 90]]

/** A process box with a small sign at its upper right; the words keep left of it. */
const SIGNED = { x: 0.05, y: 0, w: 0.72, h: 1 }
const box = () => rect(0, 0, 140, 70, { rx: 4 })
const DOC = 'M0 0H140V72C105 60 70 92 35 80C20 75 9 74 0 76Z'

export const SHAPES: ShapeDef[] = [
  // ---------- Lanes, phases, groups ----------
  {
    id: 'lane-h', hollow: true, name: { de: 'Bahn (waagerecht)', en: 'Lane (horizontal)' }, words: ['swimlane', 'schwimmbahn', 'rolle', 'abteilung', 'zustaendig'], vw: 600, vh: 160,
    elements: [rect(0, 0, 600, 160, { f: 'none' }), rect(0, 0, 40, 160)], text: { x: 0.08, y: 0, w: 0.6, h: 0.2 }, fill: LIGHT,
  },
  {
    id: 'lane-v', hollow: true, name: { de: 'Bahn (senkrecht)', en: 'Lane (vertical)' }, words: ['swimlane', 'schwimmbahn', 'spalte', 'rolle', 'abteilung'], vw: 200, vh: 560,
    elements: [rect(0, 0, 200, 560, { f: 'none' }), rect(0, 0, 200, 40)], text: { x: 0.04, y: 0, w: 0.92, h: 40 / 560 }, fill: LIGHT,
  },
  {
    id: 'pool', hollow: true, name: { de: 'Pool mit zwei Bahnen', en: 'Pool with two lanes' }, words: ['swimlane', 'schwimmbahn', 'pool', 'bahnen', 'organisation'], vw: 640, vh: 300,
    elements: [rect(0, 0, 640, 300, { f: 'none' }), rect(0, 0, 36, 300), stroke('M36 150H640', 1.5)], text: { x: 0.07, y: 0, w: 0.6, h: 0.14 }, fill: LIGHT,
  },
  {
    id: 'phase', hollow: true, name: { de: 'Phase', en: 'Phase' }, words: ['abschnitt', 'stufe', 'stage', 'spalte', 'zeitraum'], vw: 240, vh: 480,
    elements: [rect(0, 0, 240, 480, { f: 'none', dash: true, w: 1.5 }), rect(0, 0, 240, 40)], text: { x: 0.04, y: 0, w: 0.92, h: 40 / 480 }, fill: LIGHT,
  },
  {
    id: 'group', hollow: true, name: { de: 'Gruppe', en: 'Group' }, words: ['rahmen', 'frame', 'bereich', 'zusammenfassen', 'block'], vw: 320, vh: 200,
    elements: [rect(0, 0, 320, 200, { rx: 12, f: 'none', dash: true, w: 1.5 })], text: { x: 0.04, y: 0.02, w: 0.92, h: 0.15 }, fill: 'none',
  },
  // ---------- Fork and join ----------
  {
    id: 'bar-h', name: { de: 'Gabelung (waagerecht)', en: 'Fork bar (horizontal)' }, words: ['gabelung', 'fork', 'join', 'parallel', 'synchronisation', 'balken'], vw: 200, vh: 10, quiet: true,
    elements: [rect(0, 0, 200, 10, { rx: 2, f: 'line', s: 'none' })], fill: 'none',
  },
  {
    id: 'bar-v', name: { de: 'Gabelung (senkrecht)', en: 'Fork bar (vertical)' }, words: ['gabelung', 'fork', 'join', 'parallel', 'synchronisation', 'balken'], vw: 10, vh: 200, quiet: true,
    elements: [rect(0, 0, 10, 200, { rx: 2, f: 'line', s: 'none' })], fill: 'none',
  },
  // ---------- Steps with a sign ----------
  {
    id: 'multi-process', name: { de: 'Mehrere Prozesse', en: 'Multiple processes' }, words: ['stapel', 'stack', 'mehrfach', 'wiederholt', 'schritte'], vw: 140, vh: 70,
    elements: [rect(12, 0, 128, 58, { rx: 4 }), rect(6, 6, 128, 58, { rx: 4 }), rect(0, 12, 128, 58, { rx: 4 })], text: { x: 0.03, y: 0.2, w: 0.86, h: 0.78 }, fill: LIGHT,
  },
  {
    id: 'auto-step', name: { de: 'Automatischer Schritt', en: 'Automatic step' }, words: ['automatisch', 'system', 'maschine', 'zahnrad', 'gear', 'skript'], vw: 140, vh: 70,
    elements: [box(), path(gearPath(8, 122, 17, 11, 8), { f: 'paper', s: 'ink', w: 1.2 }), circle(122, 17, 3, { f: 'fill', s: 'ink', w: 1.2 })], text: SIGNED, fill: LIGHT,
  },
  {
    id: 'manual-step', name: { de: 'Schritt von Hand', en: 'Manual step' }, words: ['person', 'mensch', 'hand', 'manuell', 'benutzer', 'aufgabe'], vw: 140, vh: 70,
    elements: [box(), circle(122, 11, 5, { f: 'paper', s: 'ink', w: 1.2 }), path('M111 30C111 20 133 20 133 30Z', { f: 'paper', s: 'ink', w: 1.2 })], text: SIGNED, fill: LIGHT,
  },
  {
    id: 'check-step', name: { de: 'Prüfung', en: 'Check' }, words: ['pruefen', 'kontrolle', 'freigabe', 'haken', 'ok', 'review'], vw: 140, vh: 70,
    elements: [box(), circle(122, 18, 11, { f: 'paper', s: 'ink', w: 1.2 }), mark('M116 18L120.5 22.5L128 13', 2)], text: SIGNED, fill: GREEN,
  },
  {
    id: 'error-step', name: { de: 'Fehler', en: 'Error' }, words: ['abbruch', 'fehlschlag', 'error', 'problem', 'kreuz'], vw: 140, vh: 70,
    elements: [box(), circle(122, 18, 11, { f: 'paper', s: 'ink', w: 1.2 }), mark('M117 13L127 23M127 13L117 23', 2)], text: SIGNED, fill: RED,
  },
  {
    id: 'mail-step', name: { de: 'E-Mail senden', en: 'Send mail' }, words: ['mail', 'nachricht', 'benachrichtigung', 'brief', 'umschlag'], vw: 140, vh: 70,
    elements: [box(), rect(109, 9, 26, 18, { rx: 2, f: 'paper', s: 'ink', w: 1.2 }), mark('M109 10L122 20L135 10', 1.2)], text: SIGNED, fill: LIGHT,
  },
  {
    id: 'repeat-step', name: { de: 'Wiederholen', en: 'Repeat' }, words: ['schleife', 'loop', 'wiederholung', 'erneut', 'zyklus'], vw: 140, vh: 70,
    elements: [box(), mark('M131 18A9 9 0 1 1 122 9', 2), mark('M118 5L123 9L118 13', 2)], text: SIGNED, fill: LIGHT,
  },
  {
    id: 'collapsed', name: { de: 'Zugeklappter Teilprozess', en: 'Collapsed subprocess' }, words: ['unterprozess', 'teilprozess', 'subprocess', 'plus', 'aufklappen'], vw: 140, vh: 70,
    elements: [box(), rect(62, 52, 16, 16, { f: 'paper', s: 'ink', w: 1.2 }), mark('M70 55V65M65 60H75', 1.5)], text: { x: 0.05, y: 0, w: 0.9, h: 0.72 }, fill: LIGHT,
  },
  // ---------- Start, end, stop, time, events ----------
  {
    id: 'start', name: { de: 'Start (grün)', en: 'Start (green)' }, words: ['anfang', 'begin', 'los', 'play', 'terminator'], vw: 140, vh: 60,
    elements: [rect(0, 0, 140, 60, { rx: 30 }), path('M22 20L38 30L22 40Z', { f: 'ink', s: 'none' })], text: { x: 0.3, y: 0, w: 0.6, h: 1 }, fill: GREEN,
  },
  {
    id: 'end', name: { de: 'Ende (rot)', en: 'End (red)' }, words: ['ende', 'schluss', 'fertig', 'stop', 'terminator'], vw: 140, vh: 60,
    elements: [rect(0, 0, 140, 60, { rx: 30 }), rect(22, 21, 18, 18, { rx: 2, f: 'ink', s: 'none' })], text: { x: 0.3, y: 0, w: 0.6, h: 1 }, fill: RED,
  },
  {
    id: 'stop', name: { de: 'Stopp', en: 'Stop' }, words: ['halt', 'achteck', 'octagon', 'abbruch', 'anhalten'], vw: 80, vh: 80, keep: true,
    elements: [path(through(octagon))], outline: outline(80, 80, octagon), text: { x: 0.15, y: 0.15, w: 0.7, h: 0.7 }, fill: '#fca5a5',
  },
  {
    id: 'timer', name: { de: 'Wartezeit', en: 'Timer' }, words: ['uhr', 'zeit', 'warten', 'frist', 'termin', 'clock'], vw: 80, vh: 80, keep: true,
    elements: [circle(40, 40, 38), circle(40, 40, 30, { f: 'paper' }), mark('M40 18V40L54 48', 2.5)], text: BELOW, fill: LIGHT,
  },
  {
    id: 'event', name: { de: 'Ereignis', en: 'Event' }, words: ['ausloeser', 'trigger', 'blitz', 'signal', 'anstoss'], vw: 60, vh: 60, keep: true,
    elements: [circle(30, 30, 28), path('M34 10L20 33H29L25 50L40 26H31Z', { f: 'paper', s: 'ink', w: 1.2 })], text: BELOW, fill: AMBER,
  },
  // ---------- Messages and steps in a row ----------
  {
    id: 'send', name: { de: 'Nachricht senden', en: 'Send message' }, words: ['senden', 'signal', 'ausgang', 'output', 'fahne'], vw: 140, vh: 70,
    elements: [path(through(sendFlag))], outline: outline(140, 70, sendFlag), text: { x: 0.04, y: 0, w: 0.74, h: 1 }, fill: LIGHT,
  },
  {
    id: 'receive', name: { de: 'Nachricht empfangen', en: 'Receive message' }, words: ['empfangen', 'signal', 'eingang', 'input', 'kerbe'], vw: 140, vh: 70,
    elements: [path(through(receiveFlag))], outline: outline(140, 70, receiveFlag), text: { x: 0.24, y: 0, w: 0.72, h: 1 }, fill: LIGHT,
  },
  {
    id: 'chevron', name: { de: 'Schritt in Reihe', en: 'Step in a row' }, words: ['chevron', 'pfeil', 'phase', 'stufe', 'prozesskette'], vw: 140, vh: 70,
    elements: [path(through(chevron))], outline: outline(140, 70, chevron), text: { x: 0.2, y: 0, w: 0.6, h: 1 }, fill: LIGHT,
  },
  {
    id: 'block-arrow', name: { de: 'Blockpfeil', en: 'Block arrow' }, words: ['pfeil', 'arrow', 'weiter', 'richtung', 'naechster'], vw: 140, vh: 70,
    elements: [path(through(blockArrow))], outline: outline(140, 70, blockArrow), text: { x: 0.03, y: 0.29, w: 0.68, h: 0.42 }, fill: LIGHT,
  },
  {
    id: 'loop-end', name: { de: 'Schleifenende', en: 'Loop end' }, words: ['schleife', 'loop', 'ende', 'wiederholung'], vw: 140, vh: 70,
    elements: [path(through(loopEnd))], outline: outline(140, 70, loopEnd), text: { x: 0.05, y: 0, w: 0.9, h: 0.85 }, fill: LIGHT,
  },
  // ---------- Notes ----------
  {
    id: 'note', name: { de: 'Notiz', en: 'Note' }, words: ['zettel', 'merkzettel', 'hinweis', 'eselsohr', 'kommentar'], vw: 140, vh: 90,
    elements: [path(through(note)), path('M116 0L140 24H116Z', { f: 'soft' })], outline: outline(140, 90, note), text: { x: 0.06, y: 0.06, w: 0.8, h: 0.88 }, fill: YELLOW,
  },
  {
    id: 'callout', name: { de: 'Sprechblase', en: 'Callout' }, words: ['hinweis', 'kommentar', 'blase', 'sagen', 'erklaerung'], vw: 140, vh: 90,
    elements: [path('M8 0H132Q140 0 140 8V58Q140 66 132 66H52L30 90L36 66H8Q0 66 0 58V8Q0 0 8 0Z')], text: { x: 0.05, y: 0.03, w: 0.9, h: 0.68 }, fill: YELLOW,
  },
  // ---------- Files and data ----------
  {
    id: 'file', name: { de: 'Datei', en: 'File' }, words: ['dokument', 'seite', 'blatt', 'datei', 'anhang'], vw: 60, vh: 76, keep: true,
    elements: [path('M0 0H42L60 18V76H0Z'), path('M42 0L60 18H42Z', { f: 'soft' })], outline: outline(60, 76, [[0, 0], [42, 0], [60, 18], [60, 76], [0, 76]]), text: BELOW, fill: LIGHT,
  },
  {
    id: 'folder', name: { de: 'Ordner', en: 'Folder' }, words: ['verzeichnis', 'ablage', 'directory', 'sammlung'], vw: 90, vh: 70,
    elements: [path('M0 8Q0 0 8 0H30L38 10H82Q90 10 90 18V62Q90 70 82 70H8Q0 70 0 62Z')], text: { x: 0.06, y: 0.22, w: 0.88, h: 0.74 }, fill: AMBER,
  },
  {
    id: 'form', name: { de: 'Formular', en: 'Form' }, words: ['antrag', 'eingabe', 'felder', 'ausfuellen', 'vordruck'], vw: 140, vh: 84,
    elements: [path(DOC), rect(14, 12, 112, 12, { rx: 2, f: 'paper', s: 'ink', w: 1 }), rect(14, 32, 112, 12, { rx: 2, f: 'paper', s: 'ink', w: 1 }), rect(14, 52, 60, 12, { rx: 2, f: 'paper', s: 'ink', w: 1 })],
    text: BELOW, fill: LIGHT,
  },
  {
    id: 'report', name: { de: 'Bericht', en: 'Report' }, words: ['auswertung', 'diagramm', 'statistik', 'report', 'kennzahlen'], vw: 140, vh: 84,
    elements: [path(DOC), mark('M20 14V62H120', 1.5), rect(32, 40, 14, 22, { f: 'ink', s: 'none' }), rect(56, 28, 14, 34, { f: 'ink', s: 'none' }), rect(80, 46, 14, 16, { f: 'ink', s: 'none' }), rect(104, 20, 14, 42, { f: 'ink', s: 'none' })],
    text: BELOW, fill: LIGHT,
  },
  {
    id: 'table', name: { de: 'Tabelle', en: 'Table' }, words: ['liste', 'tabelle', 'spreadsheet', 'raster', 'zeilen'], vw: 140, vh: 90,
    elements: [rect(0, 0, 140, 90, { rx: 3 }), mark('M0 22H140M0 45H140M0 68H140M47 0V90M93 0V90', 1.2)], text: BELOW, fill: LIGHT,
  },
  {
    id: 'databases', name: { de: 'Mehrere Datenbanken', en: 'Databases' }, words: ['datenbank', 'database', 'speicher', 'cluster', 'replikat'], vw: 140, vh: 100,
    elements: [
      path('M40 12A50 12 0 0 1 140 12V70A50 12 0 0 1 40 70Z'), ellipse(90, 12, 50, 12),
      path('M0 30A50 12 0 0 1 100 30V88A50 12 0 0 1 0 88Z'), ellipse(50, 30, 50, 12),
    ],
    text: { x: 0.03, y: 0.44, w: 0.67, h: 0.44 }, fill: LIGHT,
  },
  {
    id: 'queue', name: { de: 'Warteschlange', en: 'Queue' }, words: ['queue', 'puffer', 'buffer', 'reihe', 'nachrichten'], vw: 140, vh: 60,
    elements: [rect(0, 0, 140, 60, { rx: 4 }), mark('M96 0V60M108 0V60M120 0V60', 1.2)], text: { x: 0.04, y: 0, w: 0.62, h: 1 }, fill: LIGHT,
  },
]
