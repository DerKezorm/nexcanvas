// @vitest-environment jsdom
/**
 * The board search (Ctrl K) uses the kit's search field (ui 1.5.0), as the shape library search does: the X and Escape
 * empty the field and the focus stays; in the board search Escape in an empty field closes it.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'

vi.mock('../board/store', () => ({ useBoards: () => ({ boards: [], space: () => undefined }) }))
vi.mock('./AppShell', () => ({ useShell: () => ({ newBoard: () => undefined }) }))

const { QuickSwitcher } = await import('./QuickSwitcher')

let root: Root
let box: HTMLDivElement
let closed = 0

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  // The kit reads the page's language outside the settings (i18n/index.ts sets it on every change).
  document.documentElement.lang = 'de'
  closed = 0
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

function field(): HTMLInputElement {
  return box.querySelector<HTMLInputElement>('[data-testid="quick-search"]')!
}

function type(text: string) {
  const input = field()
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    set.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function escape() {
  act(() => {
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  })
}

describe('the board search', () => {
  it("is the kit's search field: Escape with words empties it and keeps it open, Escape when empty closes it", async () => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <QuickSwitcher onClose={() => (closed += 1)} />
        </MemoryRouter>,
      ),
    )
    expect(field().closest('[data-part="search-field"]')).not.toBeNull()
    expect(document.activeElement).toBe(field())
    type('Plan')
    expect(field().value).toBe('Plan')
    expect(box.querySelector('[aria-label="Suche leeren"]')).not.toBeNull()
    escape()
    expect(field().value).toBe('')
    expect(closed).toBe(0)
    expect(document.activeElement).toBe(field())
    escape()
    expect(closed).toBe(1)
  })
})
