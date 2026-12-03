import { describe, expect, it } from 'vitest'
import { holdSelection, PRESSING } from './holdSelection'

describe('a press on the board', () => {
  it('stops text selection until the pointer lets go', () => {
    holdSelection()
    expect(document.documentElement.classList.contains(PRESSING)).toBe(true)
    window.dispatchEvent(new Event('pointerup'))
    expect(document.documentElement.classList.contains(PRESSING)).toBe(false)
  })

  it('also ends when the press is cancelled', () => {
    holdSelection()
    holdSelection()
    window.dispatchEvent(new Event('pointercancel'))
    expect(document.documentElement.classList.contains(PRESSING)).toBe(false)
  })
})
