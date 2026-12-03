import { normalize, type Point, type Rect } from './geometry'

/** The box a drag makes: corner to corner, or out of the middle with Alt; `square` (Shift) keeps it square. */
export function dragBox(start: Point, p: Point, square: boolean, fromMiddle: boolean, ratio = 1): Rect {
  let dx = p.x - start.x
  let dy = p.y - start.y
  if (square) {
    // Equal sides, or the shape's own proportions (`ratio` is width by height).
    const w = Math.max(Math.abs(dx), Math.abs(dy) * ratio)
    dx = (dx < 0 ? -1 : 1) * w
    dy = (dy < 0 ? -1 : 1) * (w / ratio)
  }
  if (fromMiddle) return { x: start.x - Math.abs(dx), y: start.y - Math.abs(dy), w: Math.abs(dx) * 2, h: Math.abs(dy) * 2 }
  return normalize(start, { x: start.x + dx, y: start.y + dy })
}

/** The side of a note made with a click, and the smallest side of one drawn. */
export const NOTE_SIDE = 180
export const NOTE_MIN = 60

/**
 * Where a new note goes. Drawn, it follows the pointer like a shape (Shift keeps it square, decided 03.12.2026); a click
 * or a drag of a few screen pixels makes the square sticky note around the pointer.
 */
export function noteBox(start: Point, p: Point, shift: boolean, fromMiddle: boolean, zoom: number): Rect {
  const drag = dragBox(start, p, shift, fromMiddle)
  if (Math.max(drag.w, drag.h) * zoom <= 8) return { x: p.x - NOTE_SIDE / 2, y: p.y - NOTE_SIDE / 2, w: NOTE_SIDE, h: NOTE_SIDE }
  return { ...drag, w: Math.max(NOTE_MIN, drag.w), h: Math.max(NOTE_MIN, drag.h) }
}
