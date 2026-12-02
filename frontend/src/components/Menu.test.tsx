// @vitest-environment jsdom
/**
 * The one menu of spaces and boards (as nexnotes' `Menu`): over everything, the first entry takes the focus, the arrows
 * go round, Home and End jump, Escape and Tab close it and give the focus back to what opened it, a click outside
 * closes it, a click on the opening button leaves that to the button. Placed inside the window, upward without room.
 */
import { Pencil, Star, Trash2 } from 'lucide-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { Menu, MenuItem, menuPlace } from './Menu'

let root: Root
let box: HTMLDivElement
let opener: HTMLButtonElement
let closed = 0
let picked: string[] = []

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  closed = 0
  picked = []
  box = document.createElement('div')
  opener = document.createElement('button')
  opener.textContent = '…'
  document.body.append(opener, box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  opener.remove()
})

async function open() {
  await act(async () =>
    root.render(
      <Menu anchor={opener} onClose={() => (closed += 1)} label="Menü von Plan" testId="menu">
        <MenuItem icon={Pencil} label="Umbenennen" onSelect={() => picked.push('rename')} />
        <MenuItem icon={Star} label="Zu Favoriten" onSelect={() => picked.push('favorite')} />
        <MenuItem icon={Trash2} label="In den Papierkorb" onSelect={() => picked.push('trash')} danger />
      </Menu>,
    ),
  )
}

const items = () => [...document.querySelectorAll<HTMLElement>('[data-testid="menu"] [role="menuitem"]')]
const focused = () => items().indexOf(document.activeElement as HTMLElement)

function key(name: string, shift = false) {
  act(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey: shift, bubbles: true, cancelable: true }))
  })
}

describe('the menu', () => {
  it('stands over everything with its name, and its first entry takes the focus', async () => {
    await open()
    const menu = document.querySelector('[data-testid="menu"]')!
    expect(menu.getAttribute('role')).toBe('menu')
    expect(menu.getAttribute('aria-label')).toBe('Menü von Plan')
    // A portal on body, not inside the box that rendered it (a sidebar would cut it off).
    expect(box.contains(menu)).toBe(false)
    expect(menu.className).toContain('nc-menu')
    expect(focused()).toBe(0)
  })

  it('goes round with the arrows and jumps with Home and End', async () => {
    await open()
    key('ArrowDown')
    expect(focused()).toBe(1)
    key('ArrowDown')
    key('ArrowDown')
    expect(focused()).toBe(0)
    key('ArrowUp')
    expect(focused()).toBe(2)
    key('Home')
    expect(focused()).toBe(0)
    key('End')
    expect(focused()).toBe(2)
    expect(closed).toBe(0)
  })

  it('closes on Escape and on Tab and gives the focus back to its button', async () => {
    await open()
    key('Escape')
    expect(closed).toBe(1)
    expect(document.activeElement).toBe(opener)
    // The app takes a closed menu away; opened again, it starts anew.
    act(() => root.render(null))
    await open()
    expect(focused()).toBe(0)
    key('Tab')
    expect(closed).toBe(2)
    expect(document.activeElement).toBe(opener)
  })

  it('closes on a click outside, but not on its own button or an entry', async () => {
    await open()
    act(() => opener.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    act(() => items()[1].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    expect(closed).toBe(0)
    act(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    expect(closed).toBe(1)
  })

  it('runs an entry on a click, the danger one in red', async () => {
    await open()
    act(() => items()[2].click())
    expect(picked).toEqual(['trash'])
    expect(items()[2].className).toContain('text-bad-500')
    expect(items()[0].className).not.toContain('text-bad-500')
  })

  it('opens below, or above where there is no room, and stays inside the window', () => {
    const view = { width: 400, height: 300 }
    expect(menuPlace({ left: 50, right: 80, top: 20, bottom: 40 }, { width: 200, height: 100 }, view, 'start')).toEqual({ left: 50, top: 44, up: false })
    expect(menuPlace({ left: 50, right: 80, top: 250, bottom: 270 }, { width: 200, height: 100 }, view, 'start')).toEqual({ left: 50, top: 146, up: true })
    expect(menuPlace({ left: 380, right: 390, top: 20, bottom: 40 }, { width: 200, height: 100 }, view, 'start').left).toBe(192)
  })
})
