/**
 * Several photos and files put on the board at once (an album from Immich, the mood board's case) lie in a grid, as
 * the pages of a PDF laid out (`spread.ts`): up to four side by side, then the next row, the gap between them the same.
 * Each takes a cell of the size a single upload has at most, centred in it; the grid stands around the middle of the
 * view. One alone goes on the board as an upload does.
 */

import type { Point, Rect } from './geometry'
import { SPREAD_GAP } from './spread'

/** How many stand side by side at most. */
export const GRID_COLUMNS = 4
/** A cell's side: the longest side of a photo put on the board alone. */
export const GRID_CELL = 420

export function gridColumns(count: number): number {
  return Math.max(1, Math.min(GRID_COLUMNS, count))
}

/** The cell of the `n`-th (from 0) of `count` in the grid around `at`. */
export function gridCell(n: number, count: number, at: Point): Rect {
  const columns = gridColumns(count)
  const rows = Math.ceil(Math.max(1, count) / columns)
  const step = GRID_CELL + SPREAD_GAP
  const width = columns * step - SPREAD_GAP
  const height = rows * step - SPREAD_GAP
  return { x: at.x - width / 2 + (n % columns) * step, y: at.y - height / 2 + Math.floor(n / columns) * step, w: GRID_CELL, h: GRID_CELL }
}

/** Something of `w` by `h` in the middle of `cell` (never larger than it, its proportions kept). */
export function fitIn(cell: Rect, w: number, h: number): Rect {
  const scale = Math.min(1, cell.w / w, cell.h / h)
  const width = w * scale
  const height = h * scale
  return { x: cell.x + (cell.w - width) / 2, y: cell.y + (cell.h - height) / 2, w: width, h: height }
}
