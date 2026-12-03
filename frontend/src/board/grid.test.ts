/** Several photos at once in a grid: up to four in a row, the next row below, each in the middle of its cell. */

import { GRID_CELL, fitIn, gridCell, gridColumns } from './grid'
import { SPREAD_GAP } from './spread'

const STEP = GRID_CELL + SPREAD_GAP

describe('several photos at once', () => {
  it('stand up to four in a row', () => {
    expect([1, 2, 3, 4, 5, 8, 9, 30].map(gridColumns)).toEqual([1, 2, 3, 4, 4, 4, 4, 4])
  })

  it('fill a row from the left and start the next one below', () => {
    const at = { x: 0, y: 0 }
    const cells = Array.from({ length: 6 }, (_, n) => gridCell(n, 6, at))
    expect(cells.map((c) => [c.x, c.y])).toEqual([
      [cells[0]!.x, cells[0]!.y],
      [cells[0]!.x + STEP, cells[0]!.y],
      [cells[0]!.x + 2 * STEP, cells[0]!.y],
      [cells[0]!.x + 3 * STEP, cells[0]!.y],
      [cells[0]!.x, cells[0]!.y + STEP],
      [cells[0]!.x + STEP, cells[0]!.y + STEP],
    ])
    expect(cells.every((c) => c.w === GRID_CELL && c.h === GRID_CELL)).toBe(true)
  })

  it('stand around the middle of the view', () => {
    const at = { x: 1000, y: 500 }
    const first = gridCell(0, 8, at)
    const last = gridCell(7, 8, at)
    expect((first.x + last.x + last.w) / 2).toBe(at.x)
    expect((first.y + last.y + last.h) / 2).toBe(at.y)
    const two = [gridCell(0, 2, at), gridCell(1, 2, at)]
    expect(two.map((c) => c.y)).toEqual([at.y - GRID_CELL / 2, at.y - GRID_CELL / 2])
    expect(two[1]!.x - two[0]!.x).toBe(STEP)
  })

  it('keep a photo whole and in the middle of its cell', () => {
    const cell = { x: 100, y: 200, w: GRID_CELL, h: GRID_CELL }
    expect(fitIn(cell, 420, 210)).toEqual({ x: 100, y: 200 + 105, w: 420, h: 210 })
    expect(fitIn(cell, 190, 230)).toEqual({ x: 100 + 115, y: 200 + 95, w: 190, h: 230 })
    expect(fitIn(cell, 840, 420)).toEqual({ x: 100, y: 200 + 105, w: 420, h: 210 })
  })
})
