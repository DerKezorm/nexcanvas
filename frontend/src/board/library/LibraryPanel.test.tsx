// @vitest-environment jsdom
/**
 * The library's look (since 0.13): a choice of three above the shapes, the tiles drawn in the chosen one, a click
 * handing the choice on to be kept with the account.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import i18n from '../../i18n'
import { LibraryPanel } from './LibraryPanel'
import type { Look } from './looks'

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(async () => {
  act(() => root.unmount())
  box.remove()
  await i18n.changeLanguage('en')
})

async function show(look: Look, chosen: Look[]) {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <LibraryPanel open onClose={() => {}} active={undefined} onPick={() => {}} favorites={[]} recent={[]} onFavorite={() => {}} look={look} onLook={(l) => chosen.push(l)} space={undefined} />
      </MemoryRouter>,
    ),
  )
}

/** The paths of the first tile (the rectangle of the basic shapes). */
const firstTile = () => [...box.querySelectorAll('[data-shape="basic/rect"] path')].map((p) => p.getAttribute('d'))

describe('the look of the library', () => {
  it('offers smooth, sketch and line, the chosen one marked, and hands a click on', async () => {
    const chosen: Look[] = []
    await show('smooth', chosen)
    const options = [...box.querySelectorAll<HTMLButtonElement>('[data-testid="library-look"] [role="radio"]')]
    expect(options.map((o) => o.textContent)).toEqual(['Glatt', 'Skizze', 'Linie'])
    expect(options.map((o) => o.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false'])
    await act(async () => options[1].click())
    expect(chosen).toEqual(['sketch'])
    await show('sketch', chosen)
    expect([...box.querySelectorAll('[data-testid="library-look"] [role="radio"]')].map((o) => o.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
  })

  it('draws its shapes in the chosen look', async () => {
    await show('smooth', [])
    const smooth = firstTile()
    expect(smooth).toEqual(['M0 0H160V120H0Z'])
    await show('sketch', [])
    expect(firstTile().some((d) => d?.includes('Q'))).toBe(true)
    await show('line', [])
    expect(box.querySelector('[data-shape="basic/rect"] path[transform]')).not.toBeNull()
  })
})
