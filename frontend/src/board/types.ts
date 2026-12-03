/**
 * What lies on a board. Everything is in board coordinates: one unit is one pixel at 100 % zoom,
 * the origin is arbitrary, the board has no edge.
 *
 * The order of `items` is the stacking order: the last one lies on top.
 */

import type { Look } from './library/looks'
import type { ShapeDef } from './library/types'
import type { Run } from './rich'

export type NoteColor = 'yellow' | 'orange' | 'pink' | 'violet' | 'blue' | 'green' | 'gray'

export type ShapeKind = 'rect' | 'round' | 'ellipse' | 'triangle' | 'diamond' | 'hexagon' | 'star' | 'arrow' | 'speech'

export type TextSize = 's' | 'm' | 'l' | 'xl'

export type TextAlign = 'left' | 'center' | 'right'

/** How the words of a note, a shape or a text look, for all of its words at once. Unset: the kind's own way. */
export interface TextLook {
  align?: TextAlign
  /** Unset: a text of size L or XL is bold, everything else is not. */
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  /** The size of all its words, in pixels (`FONT_MIN` to `FONT_MAX`); unset: a note or a shape fits its words in, a
   * text has its step (`size`). Parts may still have their own. */
  fontSize?: number
  /**
   * The formatting of parts and lines (`board/rich.ts`), taken from the shared words when drawing the board; set
   * only where there is any. Kept by copies and new items; for an item already on the board the shared words decide.
   */
  rich?: Run[]
}

interface Box {
  id: string
  x: number
  y: number
  w: number
  h: number
  /** Stacking order: higher lies on top. */
  z?: number
  /** Turned around its middle, in degrees. */
  rot?: number
  /** Items with the same group move and get selected together. */
  group?: string
  locked?: boolean
}

export interface NoteItem extends Box, TextLook {
  kind: 'note'
  text: string
  color: NoteColor
}

export interface ShapeItem extends Box, TextLook {
  kind: 'shape'
  shape: ShapeKind
  /** A shape of a package (`package/shape`); `shape` is then what an older page draws instead. */
  lib?: string
  /** A color from the palette, or `none`. */
  fill: string
  stroke: string
  /** How thick its outline is, in pixels on screen (`OUTLINE_WEIGHTS`); unset: `OUTLINE_WEIGHT`. A shape of a package
   * draws all its lines thicker or thinner alike. */
  weight?: number
  /** How it is drawn: as drawn (`smooth`, also when unset), by hand (`sketch`) or as an even line drawing with the fill
   * as a shifted patch (`line`); since 0.13. An older page draws it smooth. */
  look?: Look
  text: string
}

/** The outline of a shape when nobody chose, and the ones the bar offers. */
export const OUTLINE_WEIGHT = 2.5
export const OUTLINE_WEIGHTS = [1, 2.5, 5, 8] as const

/** How thick a shape's outline is drawn: its `weight` when that is a sensible number (the server's `picture._weight`). */
export function outlineOf(item: { weight?: unknown }): number {
  const weight = Number(item.weight ?? OUTLINE_WEIGHT)
  return Number.isFinite(weight) && weight > 0 && weight <= 20 ? weight : OUTLINE_WEIGHT
}

export interface TextItem extends Box, TextLook {
  kind: 'text'
  text: string
  size: TextSize
  color: string
  hand?: boolean
}

export interface InkItem extends Box {
  kind: 'ink'
  /** Points relative to the box as it was when drawn: x, y, pressure. */
  points: number[][]
  /** The box size when drawn. Resizing stretches the drawing from there. */
  ow: number
  oh: number
  color: string
  size: number
  marker?: boolean
  /** Drawn on a page of a PDF: shown while that page is, and moved with the PDF. */
  on?: { item: string; page: number }
}

export interface ImageItem extends Box {
  kind: 'image'
  /** The id of the photo on the server (``/api/media/<id>``). Never an address: the page builds that itself. */
  media: string
  /** A smaller copy exists for showing on the board. */
  preview?: boolean
  caption?: string
}

export interface FileItem extends Box {
  kind: 'file'
  media: string
  name: string
  ext: string
  sizeLabel: string
  pages?: number
  /** The page a PDF shows on the board, from 1. */
  page?: number
}

/** A named area of the board (Freeform: a scene); moving it moves what lies on it. */
export interface FrameItem extends Box {
  kind: 'frame'
  title: string
  color: string
  /** Only its edge, no fill: what lies under it keeps its colours. */
  clear?: boolean
  /** Its content is hidden: readers never get it, writers see it covered (`board/hiding.ts`). */
  hidden?: boolean
  /** The account that hid it; it sees inside, as do those who manage the space. */
  hiddenBy?: number
}

export interface LinkItem extends Box {
  kind: 'link'
  url: string
  title: string
  site: string
  hue: number
}

/**
 * A countdown on the board, alike for everybody who has it open. Set: shows `duration`. Running: `ends` is the
 * moment it reaches zero, on the server's clock. Paused: `left` milliseconds remain.
 */
export interface TimerItem extends Box {
  kind: 'timer'
  title: string
  /** Seconds it counts down from. */
  duration: number
  ends?: number
  left?: number
  /** A short sound when it runs out; unset means on. */
  sound?: boolean
}

/**
 * Where a card from another nex app came from (module verbinden 0.4.0; plan "Entwurf nexcanvas und nexnotes verbinden",
 * rules N1 to N3): a copy, read when it was put on the board and at each "Auffrischen", never written back.
 */
export interface Origin {
  partner: 'nexfolk' | 'nexnotes'
  /** Its id in the partner. */
  id: string
  /** The address that opens it in the partner; never on a page for guests (F4). */
  open?: string | null
  /** When it was read last, in milliseconds. */
  read: number
  /** What the last "Auffrischen" found: gone in the partner, or the partner out of reach; unset: as read (N2). */
  state?: 'gone' | 'unreachable'
  /** nexfolk's tag of the photo read (a new one there means a new photo). */
  tag?: string | null
}

export type ContactField = 'photo' | 'name' | 'company' | 'phones' | 'emails'

/** A contact from nexfolk as a card: only the fields chosen when it was put on the board, the photo a file of the space. */
export interface ContactItem extends Box {
  kind: 'contact'
  origin: Origin
  fields: ContactField[]
  name: string
  company?: string
  phones?: string[]
  emails?: string[]
  /** The photo, kept as a file of the board's space (``/api/media/<id>``). */
  media?: string
}

export interface NoteCheck {
  text: string
  checked: boolean
}

/** A note from nexnotes as a card: not written on the board (N3); "Lösen" makes it a note of the board. */
export interface NoteCardItem extends Box {
  kind: 'notecard'
  origin: Origin
  title: string
  /** Its text as plain text. */
  body: string
  /** Shown only; ticked in nexnotes. */
  checklist?: NoteCheck[]
  folder?: { name: string; symbol: string; color: string } | null
  /** When it changed in nexnotes, in milliseconds. */
  updated?: number | null
}

/** A card from another nex app. */
export type PartnerItem = ContactItem | NoteCardItem

export type Item = NoteItem | ShapeItem | TextItem | InkItem | ImageItem | FileItem | LinkItem | FrameItem | TimerItem | ContactItem | NoteCardItem

/** One end of a line: fixed to an item (then it sits on its edge) or free on the board. */
export interface End {
  item?: string
  x: number
  y: number
}

export interface LineItem {
  id: string
  kind: 'line'
  a: End
  b: End
  color: string
  width: number
  arrow: 'none' | 'end' | 'both'
  curve: boolean
  dashed?: boolean
}

/** The pattern behind a board's items. */
export type Pattern = 'none' | 'dots' | 'grid' | 'lines' | 'mm' | 'iso'

/** A board's own background: a pattern and a named colour (`auto`, `paper` …) or one written as #rrggbb. */
export interface Background {
  pattern: Pattern
  color: string
}

export interface Doc {
  items: Item[]
  lines: LineItem[]
  /** Kept apart in the live document (`useLiveDoc`); here for pictures, templates and copies. */
  background?: Background
  /** The shapes of packages the board uses, so everybody sees them without having the package. */
  defs?: Record<string, ShapeDef>
}

export interface View {
  x: number
  y: number
  zoom: number
}

export type Role = 'read' | 'edit' | 'manage'

/** A board as the overview knows it: its place, its state, and a picture of what is on it. */
export interface Board extends Doc {
  id: string
  title: string
  created: number
  updated: number
  updatedBy: string
  opened: number
  favorite: boolean
  space: number
  publicLink: boolean
  deleted?: number
  role: Role | null
  /** Its symbol (a lucide name of the kit's catalogue) and colour (`#rrggbb`), '' for none (since 0.13.0). */
  icon?: string
  color?: string
}

export interface Person {
  id: number
  name: string
  display_name: string
  avatar: string | null
}

/** The longest name a board may have, as the server allows it (services/boards.py MAX_TITLE). */
export const TITLE_MAX = 200
