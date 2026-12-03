import { describe, expect, it } from 'vitest'
import { noteBox } from './dragBox'

describe('a new note', () => {
  it('follows the pointer as drawn, so a wide note is wide', () => {
    expect(noteBox({ x: 0, y: 0 }, { x: 300, y: 120 }, false, false, 1)).toEqual({ x: 0, y: 0, w: 300, h: 120 })
  })

  it('stays square with Shift', () => {
    const r = noteBox({ x: 0, y: 0 }, { x: 300, y: 120 }, true, false, 1)
    expect([r.w, r.h]).toEqual([300, 300])
  })

  it('is a square sticky note around the pointer after a click', () => {
    expect(noteBox({ x: 100, y: 100 }, { x: 103, y: 101 }, false, false, 1)).toEqual({ x: 13, y: 11, w: 180, h: 180 })
  })

  it('drawn flat or narrow keeps the smallest side, and does not fall back to the square', () => {
    expect(noteBox({ x: 0, y: 0 }, { x: 240, y: 4 }, false, false, 1)).toEqual({ x: 0, y: 0, w: 240, h: 60 })
  })
})
