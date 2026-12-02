/**
 * Snapping while a handle changes the size of what is selected, like moving does: the edge that moves goes onto an edge
 * or the middle of another item (a guide line shows where), or the size onto the width or height of another item (that
 * item is outlined, so one sees it is the same now), whichever is nearer. With nothing near, the edge goes onto the
 * board's grid. Only the edges the handle moves snap; the other side stays where it is.
 */

import type { Rect } from './geometry'

export type Edges = { x1: number; y1: number; x2: number; y2: number }
export type ResizeSnap = Edges & {
  /** Guide lines in board units, where an edge met an edge or middle of another item. */
  gx: number[]
  gy: number[]
  /** Items whose width or height the selection now has. */
  same: Rect[]
}

/** The smallest side a handle leaves, as in the board. */
const MIN = 16

/** What one axis snaps to: how far the edge goes, and every guide and item that fits there (an edge and a size can
 * meet at the same place, then both show). */
type Hit = { d: number; guides: number[]; same: Rect[] }

/** The nearest snap for one axis: `moving` is the edge under the handle, `fixed` the one that stays, `dir` +1 when the
 * moving edge is the far one (right, bottom). */
function nearest(moving: number, fixed: number, dir: 1 | -1, others: { at: number; size: number; item: Rect }[], tol: number): Hit | null {
  let best: Hit | null = null
  const fits = (edge: number) => (edge - fixed) * dir >= MIN
  const take = (d: number, guide?: number, same?: Rect) => {
    if (Math.abs(d) >= tol) return
    if (best === null || Math.abs(d) < Math.abs(best.d) - 1e-9) best = { d, guides: [], same: [] }
    else if (Math.abs(d - best.d) > 1e-9) return
    if (guide !== undefined && !best.guides.includes(guide)) best.guides.push(guide)
    if (same && !best.same.includes(same)) best.same.push(same)
  }
  for (const o of others) {
    for (const c of [o.at, o.at + o.size / 2, o.at + o.size]) {
      if (fits(c)) take(c - moving, c)
    }
    const sized = fixed + dir * o.size
    if (fits(sized)) take(sized - moving, undefined, o.item)
  }
  return best
}

export function snapResize(
  edges: Edges,
  handle: string,
  box: Rect,
  others: Rect[],
  tol: number,
  grid: { x: number | null; y: number | null },
  keep: boolean,
): ResizeSnap {
  let { x1, y1, x2, y2 } = edges
  const east = handle.includes('e')
  const west = handle.includes('w')
  const south = handle.includes('s')
  const north = handle.includes('n')
  const xs = others.map((o) => ({ at: o.x, size: o.w, item: o }))
  const ys = others.map((o) => ({ at: o.y, size: o.h, item: o }))
  const hx = east ? nearest(x2, x1, 1, xs, tol) : west ? nearest(x1, x2, -1, xs, tol) : null
  const hy = south ? nearest(y2, y1, 1, ys, tol) : north ? nearest(y1, y2, -1, ys, tol) : null
  const gx: number[] = []
  const gy: number[] = []
  const same: Rect[] = []
  const note = (hit: Hit, guides: number[]) => {
    guides.push(...hit.guides)
    for (const r of hit.same) if (!same.includes(r)) same.push(r)
  }

  if (keep) {
    // The proportions stay: the nearer of both snaps wins and the other side follows it.
    const useX = hx !== null && (hy === null || Math.abs(hx.d) <= Math.abs(hy.d))
    const hit = useX ? hx : hy
    if (!hit) return { x1, y1, x2, y2, gx, gy, same }
    let k: number
    if (useX) {
      if (east) x2 += hit.d
      else x1 += hit.d
      k = (x2 - x1) / box.w
      const h = box.h * k
      if (north) y1 = y2 - h
      else y2 = y1 + h
      note(hit, gx)
    } else {
      if (south) y2 += hit.d
      else y1 += hit.d
      k = (y2 - y1) / box.h
      const w = box.w * k
      if (west) x1 = x2 - w
      else x2 = x1 + w
      note(hit, gy)
    }
    return { x1, y1, x2, y2, gx, gy, same }
  }

  // On the squared paper of the board, with nothing near: the moving edge goes onto the grid.
  const onGrid = (edge: number, fixed: number, dir: 1 | -1, step: number | null) => {
    if (!step) return edge
    const snapped = Math.round(edge / step) * step
    return (snapped - fixed) * dir >= MIN ? snapped : edge
  }
  if (hx) {
    if (east) x2 += hx.d
    else x1 += hx.d
    note(hx, gx)
  } else if (east) x2 = onGrid(x2, x1, 1, grid.x)
  else if (west) x1 = onGrid(x1, x2, -1, grid.x)
  if (hy) {
    if (south) y2 += hy.d
    else y1 += hy.d
    note(hy, gy)
  } else if (south) y2 = onGrid(y2, y1, 1, grid.y)
  else if (north) y1 = onGrid(y1, y2, -1, grid.y)
  return { x1, y1, x2, y2, gx, gy, same }
}
