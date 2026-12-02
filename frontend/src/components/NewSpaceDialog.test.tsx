// @vitest-environment jsdom
/**
 * A new space takes its colour from the kit's colour field (ui 1.6.0): the fixed colours of nexcanvas by name, no
 * "none" (a space always has a colour), and the chosen one goes to the server.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'

vi.mock('../state/auth', () => ({ useAuth: () => ({ me: { id: 1, name: 'tester' } }) }))

const { NewSpaceDialog, SPACE_COLORS } = await import('./NewSpaceDialog')

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  document.documentElement.lang = 'de'
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(async () => {
  act(() => root.unmount())
  box.remove()
  await i18n.changeLanguage('en')
  document.documentElement.lang = 'en'
})

describe('a new space', () => {
  it("chooses its colour in the kit's colour field and sends it with the name", async () => {
    const made: [string, string][] = []
    await act(async () => root.render(<NewSpaceDialog onClose={() => undefined} onCreate={async (name, color) => void made.push([name, color])} />))
    const field = box.querySelector('[data-testid="space-color"]')!
    const swatches = [...field.querySelectorAll<HTMLElement>('[role="radio"]')]
    expect(swatches.map((swatch) => swatch.getAttribute('data-color'))).toEqual(SPACE_COLORS)
    expect(swatches.map((swatch) => swatch.getAttribute('aria-label'))).toContain('Blau')
    expect(field.querySelector('[aria-checked="true"]')?.getAttribute('data-color')).toBe('#ff8a70')
    act(() => swatches.find((swatch) => swatch.getAttribute('aria-label') === 'Blau')!.click())
    const name = box.querySelector<HTMLInputElement>('input:not([type="color"])')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'Familie')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => name.form!.requestSubmit())
    expect(made).toEqual([['Familie', '#60a5fa']])
  })
})
