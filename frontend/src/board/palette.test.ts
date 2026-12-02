/** The colors for writing and drawing (Discussion #1): strong ones that a projector and white paper keep readable. */

import { PALETTE, PALETTE_ROWS, SOFT, STRONG } from './palette'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// The board in light and in dark mode (`--color-board` in styles/index.css).
const LIGHT_BOARD = '#fbfbfc'
const DARK_BOARD = '#111117'

describe('the strong colors', () => {
  it.each([...STRONG])('%s stands out on the light board and on the dark one', (color) => {
    expect(contrast(color, LIGHT_BOARD)).toBeGreaterThanOrEqual(3)
    expect(contrast(color, DARK_BOARD)).toBeGreaterThanOrEqual(3)
  })

  it('come first, right after the color of the mode, above the soft ones', () => {
    expect(PALETTE_ROWS).toEqual([['auto', ...STRONG], [...SOFT]])
    expect(PALETTE).toEqual(['auto', ...STRONG, ...SOFT])
  })

  it('keep every soft color of before, so drawings keep their color in the palette', () => {
    expect(SOFT).toEqual(['#ff8a70', '#f87171', '#fbbf24', '#4ade80', '#2dd4bf', '#60a5fa', '#a78bfa', '#f472b6', '#a1a1aa'])
  })
})
