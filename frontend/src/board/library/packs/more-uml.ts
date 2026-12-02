/**
 * More UML and software: composite state, history, entry and exit points, data flow after Gane and Sarson (external
 * entity, process, open data store), microservices (hexagon, service with its database), topic and stream, combined
 * fragment and time event.
 */
import { BELOW, circle, ellipse, LIGHT, mark, outline, path, rect, stroke, through } from '../draw'
import type { ShapeDef } from '../types'

export const PACK = { id: 'uml', more: true }

const PALE = '#fef3c7'

type Pt = [number, number]

const hexagon: Pt[] = [[52, 0], [104, 30], [104, 90], [52, 120], [0, 90], [0, 30]]
const stream: Pt[] = [[0, 0], [148, 0], [170, 30], [148, 60], [0, 60], [18, 30]]

export const SHAPES: ShapeDef[] = [
  // ---------- State machine ----------
  {
    id: 'composite-state', hollow: true, name: { de: 'Zusammengesetzter Zustand', en: 'Composite state' }, words: ['zustand', 'state', 'oberzustand', 'superstate', 'region'], vw: 240, vh: 160,
    elements: [rect(0, 0, 240, 160, { rx: 18 }), mark('M0 32H240', 1.5)], text: { x: 0.06, y: 0, w: 0.88, h: 32 / 160 }, fill: LIGHT,
  },
  {
    id: 'history-state', name: { de: 'Historie', en: 'History state' }, words: ['history', 'historie', 'gedaechtnis', 'zustand', 'pseudostate'], vw: 36, vh: 36, keep: true,
    elements: [circle(18, 18, 17, { f: 'paper' }), stroke('M12 9V27M24 9V27M12 18H24', 2.5)], text: BELOW, fill: 'none',
  },
  { id: 'entry-point', name: { de: 'Eintrittspunkt', en: 'Entry point' }, words: ['eintritt', 'entry', 'einstieg', 'pseudostate'], vw: 24, vh: 24, keep: true, elements: [circle(12, 12, 11, { f: 'paper' })], text: BELOW, fill: 'none' },
  {
    id: 'exit-point', name: { de: 'Austrittspunkt', en: 'Exit point' }, words: ['austritt', 'exit', 'ausstieg', 'pseudostate'], vw: 24, vh: 24, keep: true,
    elements: [circle(12, 12, 11, { f: 'paper' }), stroke('M4.2 4.2L19.8 19.8M19.8 4.2L4.2 19.8', 2)], text: BELOW, fill: 'none',
  },
  // ---------- Data flow (Gane and Sarson) ----------
  {
    id: 'external-entity', name: { de: 'Externe Entität', en: 'External entity' }, words: ['dfd', 'datenfluss', 'data flow', 'quelle', 'senke', 'terminator'], vw: 140, vh: 80,
    elements: [rect(0, 0, 140, 80, { f: 'soft' }), rect(10, 10, 130, 70)], text: { x: 0.11, y: 0.16, w: 0.86, h: 0.8 }, fill: PALE,
  },
  {
    id: 'dfd-process', name: { de: 'Prozess (Datenfluss)', en: 'Process (data flow)' }, words: ['dfd', 'datenfluss', 'data flow', 'prozess', 'process', 'funktion'], vw: 110, vh: 130,
    elements: [rect(0, 0, 110, 130, { rx: 12 }), mark('M0 30H110', 1.5)], text: { x: 0.06, y: 0.26, w: 0.88, h: 0.7 }, fill: PALE,
  },
  {
    id: 'dfd-store', name: { de: 'Datenspeicher (offen)', en: 'Data store (open)' }, words: ['dfd', 'datenfluss', 'data flow', 'speicher', 'store', 'ablage'], vw: 160, vh: 50,
    elements: [rect(0, 0, 30, 50), stroke('M30 0H160M30 50H160', 2)], text: { x: 0.22, y: 0, w: 0.75, h: 1 }, fill: PALE,
  },
  // ---------- Microservices and messaging ----------
  {
    id: 'microservice', name: { de: 'Mikrodienst', en: 'Microservice' }, words: ['microservice', 'dienst', 'service', 'sechseck', 'hexagon'], vw: 104, vh: 120,
    elements: [path(through(hexagon))], outline: outline(104, 120, hexagon), text: { x: 0.1, y: 0.25, w: 0.8, h: 0.5 }, fill: PALE,
  },
  {
    id: 'service-database', name: { de: 'Dienst mit Datenbank', en: 'Service with database' }, words: ['microservice', 'dienst', 'service', 'datenbank', 'database'], vw: 160, vh: 100,
    elements: [rect(0, 0, 124, 78, { rx: 8 }), path('M88 52A35 10 0 0 1 158 52V88A35 10 0 0 1 88 88Z', { f: 'paper' }), ellipse(123, 52, 35, 10, { f: 'paper' })],
    text: { x: 0.04, y: 0.04, w: 0.5, h: 0.44 }, fill: PALE,
  },
  {
    id: 'topic', name: { de: 'Topic', en: 'Topic' }, words: ['pubsub', 'publish', 'subscribe', 'verteilen', 'broadcast', 'nachrichten'], vw: 150, vh: 70,
    elements: [rect(0, 0, 150, 70, { rx: 8 }), mark('M102 35L136 14M102 35H136M102 35L136 56', 2), circle(102, 35, 5, { f: 'ink', s: 'none' }), ...[14, 35, 56].map((y) => circle(136, y, 4.5, { f: 'ink', s: 'none' }))],
    text: { x: 0.04, y: 0, w: 0.6, h: 1 }, fill: PALE,
  },
  {
    id: 'stream', name: { de: 'Datenstrom', en: 'Stream' }, words: ['stream', 'log', 'ereignisse', 'events', 'kafka', 'protokoll'], vw: 170, vh: 60,
    elements: [path(through(stream)), mark('M36 0V60M52 0V60M68 0V60', 1.2)], outline: outline(170, 60, stream), text: { x: 0.43, y: 0, w: 0.43, h: 1 }, fill: PALE,
  },
  // ---------- Sequence and activity ----------
  {
    id: 'combined-fragment', hollow: true, name: { de: 'Kombiniertes Fragment', en: 'Combined fragment' }, words: ['sequenz', 'sequence', 'alt', 'loop', 'opt', 'rahmen'], vw: 300, vh: 180,
    elements: [rect(0, 0, 300, 180, { f: 'none', w: 1.5 }), path('M0 0H90V22L76 36H0Z', { w: 1.5 })], text: { x: 0.01, y: 0, w: 74 / 300, h: 36 / 180 }, fill: PALE,
  },
  {
    id: 'time-event', name: { de: 'Zeitereignis', en: 'Time event' }, words: ['zeit', 'time', 'sanduhr', 'hourglass', 'warten', 'timer'], vw: 40, vh: 58, keep: true,
    elements: [path(through([[5, 5], [35, 5], [22, 29], [35, 53], [5, 53], [18, 29]])), rect(0, 0, 40, 6, { rx: 2, f: 'line', s: 'none' }), rect(0, 52, 40, 6, { rx: 2, f: 'line', s: 'none' })],
    text: BELOW, fill: PALE,
  },
]
