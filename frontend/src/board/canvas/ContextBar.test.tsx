// The bar above a selected shape (0.13.0): the colour of a shape drawn only in lines is its line colour, the style has
// a button of its own beside the outline.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import i18n from '../../i18n'
import { LibraryContext, makeLookup } from '../library/registry'
import type { ShapeDef } from '../library/types'
import type { Item, LineItem } from '../types'
import { ContextBar, type ContextActions } from './ContextBar'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let host: HTMLElement

beforeEach(async () => {
  await i18n.changeLanguage('en')
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const button = (name: string) => [...host.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === name || b.textContent?.trim() === name)
const click = async (el: Element | undefined) => {
  expect(el).toBeTruthy()
  await act(async () => (el as HTMLElement).click())
}

// A line icon: no part filled. A two-tone one: an area in the fill colour.
const lines: ShapeDef = { id: 'arrow', name: { en: 'Arrow' }, vw: 24, vh: 24, elements: [{ t: 'path', d: 'M12 5V19', f: 'none', s: 'line' }] }
const filled: ShapeDef = { id: 'box', name: { en: 'Box' }, vw: 24, vh: 24, elements: [{ t: 'rect', x: 2, y: 2, width: 20, height: 20, f: 'fill', s: 'line' }] }
const library = { lookup: makeLookup([], { 'p/arrow': lines, 'p/box': filled }), packages: [], reload: () => undefined }
const shape = (lib: string): Item => ({ id: lib, kind: 'shape', x: 0, y: 0, w: 40, h: 40, shape: 'rect', lib, fill: '#60a5fa', stroke: 'none', text: '' }) as Item

async function bar(items: Item[]) {
  let changed: (Item | LineItem)[] = []
  const actions = new Proxy({} as ContextActions, {
    get: (_, key) => (key === 'change' ? (fn: (x: Item | LineItem) => Item | LineItem) => (changed = items.map(fn)) : key === 'mayReveal' ? () => true : () => undefined),
  })
  await act(async () =>
    root.render(
      <LibraryContext.Provider value={library}>
        <ContextBar items={items} lines={[]} at={{ x: 300, y: 200 }} actions={actions} />
      </LibraryContext.Provider>,
    ),
  )
  return () => changed
}

describe('the colour of a shape', () => {
  it('is the line colour for a shape drawn only in lines', async () => {
    const changed = await bar([shape('p/arrow')])
    await click(button('Colour'))
    await click(button('#dc2626'))
    expect(changed()[0]).toMatchObject({ stroke: '#dc2626', fill: '#60a5fa' })
  })

  it('stays the fill for a shape with an area', async () => {
    const changed = await bar([shape('p/box')])
    await click(button('Fill'))
    await click(button('#fbbf24'))
    expect(changed()[0]).toMatchObject({ fill: '#fbbf24', stroke: 'none' })
  })
})

describe('the style of a shape', () => {
  it('has a button of its own that names the style, beside the outline', async () => {
    const changed = await bar([shape('p/box')])
    expect(button('Outline')).toBeTruthy()
    await click(button('Style: Smooth'))
    await click(button('Sketch'))
    expect(changed()[0]).toMatchObject({ look: 'sketch' })
  })
})
