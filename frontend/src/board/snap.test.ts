/** Snapping while a handle changes the size (Discussion #1): edges onto other items, sizes onto theirs, else the grid. */

import { snapResize } from './snap'

const NO_GRID = { x: null, y: null }
const box = { x: 0, y: 0, w: 100, h: 50 }
// Beside the box, 200 wide and 80 high, with its left edge at 300.
const neighbour = { x: 300, y: 0, w: 200, h: 80 }

describe('a handle that changes the size', () => {
  it('takes the width of the item next to it when it comes near', () => {
    const r = snapResize({ x1: 0, y1: 0, x2: 196, y2: 50 }, 'e', box, [neighbour], 6, NO_GRID, false)
    expect(r.x2).toBe(200)
    expect(r.same).toEqual([neighbour])
    expect(r.gx).toEqual([])
  })

  it('takes the height of the item next to it with a handle at the bottom', () => {
    const r = snapResize({ x1: 0, y1: 0, x2: 100, y2: 83 }, 's', box, [neighbour], 6, NO_GRID, false)
    expect(r.y2).toBe(80)
    expect(r.same).toEqual([neighbour])
    // Both start at the top, so the bottoms meet too: the guide shows as well.
    expect(r.gy).toEqual([80])
  })

  it('takes the width from the left as well, the right edge staying', () => {
    const r = snapResize({ x1: -97, y1: 0, x2: 100, y2: 50 }, 'w', box, [neighbour], 6, NO_GRID, false)
    expect(r.x1).toBe(-100)
    expect(r.x2).toBe(100)
    expect(r.same).toEqual([neighbour])
  })

  it('meets an edge of another item and shows a guide there', () => {
    const r = snapResize({ x1: 0, y1: 0, x2: 296, y2: 50 }, 'e', box, [neighbour], 6, NO_GRID, false)
    expect(r.x2).toBe(300)
    expect(r.gx).toEqual([300])
    expect(r.same).toEqual([])
  })

  it('takes the nearer of an edge and a size', () => {
    // 401 is 1 from the neighbour's middle at 400, and 199 away from its width.
    const r = snapResize({ x1: 0, y1: 0, x2: 401, y2: 50 }, 'e', box, [neighbour], 6, NO_GRID, false)
    expect(r.x2).toBe(400)
    expect(r.gx).toEqual([400])
  })

  it('leaves the size alone when nothing is near', () => {
    const r = snapResize({ x1: 0, y1: 0, x2: 150, y2: 50 }, 'e', box, [neighbour], 6, NO_GRID, false)
    expect(r).toEqual({ x1: 0, y1: 0, x2: 150, y2: 50, gx: [], gy: [], same: [] })
  })

  it('moves only the edges under the handle', () => {
    const r = snapResize({ x1: 0, y1: 0, x2: 197, y2: 50 }, 'e', box, [{ x: 300, y: 2, w: 200, h: 80 }], 6, NO_GRID, false)
    expect(r.y1).toBe(0)
    expect(r.y2).toBe(50)
    expect(r.gy).toEqual([])
  })

  it('snaps both edges of a corner handle', () => {
    const r = snapResize({ x1: 0, y1: 0, x2: 198, y2: 78 }, 'se', box, [neighbour], 6, NO_GRID, false)
    expect(r.x2).toBe(200)
    expect(r.y2).toBe(80)
  })

  it('keeps the proportions when they are held, the nearer snap leading', () => {
    // The width snaps by 2 to 200; the height follows at half of it, not onto the neighbour's 80.
    const r = snapResize({ x1: 0, y1: 0, x2: 198, y2: 99 }, 'se', box, [neighbour], 6, NO_GRID, true)
    expect(r.x2).toBe(200)
    expect(r.y2).toBe(100)
    expect(r.same).toEqual([neighbour])
  })

  it('never makes the selection smaller than the smallest side a handle leaves', () => {
    // 12 wide is within reach of 16, but below the smallest side.
    const tiny = { x: 300, y: 0, w: 12, h: 12 }
    const r = snapResize({ x1: 0, y1: 0, x2: 16, y2: 50 }, 'e', box, [tiny], 6, NO_GRID, false)
    expect(r.x2).toBe(16)
  })

  it('goes onto the grid of the board when no item is near', () => {
    const r = snapResize({ x1: 0, y1: 0, x2: 147, y2: 50 }, 'e', box, [], 6, { x: 24, y: 24 }, false)
    expect(r.x2).toBe(144)
    expect(r.y2).toBe(50)
  })
})
