// @vitest-environment jsdom
/**
 * The sidebar shows every space and board with its symbol in its colour (since 0.13.0, the kit's `SymbolMark`); without
 * a symbol a space is a dot in its colour and a board its layout mark. Every row has its menu: the "…" beside it, a
 * right click, Shift+F10 on its link (Escape gives the focus back there).
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Space } from '../board/store'
import type { Board } from '../board/types'
import i18n from '../i18n'

const spaces: Space[] = [
  { id: 1, name: 'Familie', color: '#60a5fa', icon: 'house', role: 'manage', boards: 2, members: [] },
  { id: 2, name: 'Schule', color: '#4ade80', icon: '', role: 'read', boards: 1, members: [] },
]

function board(id: string, title: string, space: number, more: Partial<Board> = {}): Board {
  return { id, title, space, role: space === 1 ? 'manage' : 'read', favorite: false, publicLink: false, created: 0, updated: 0, updatedBy: '', opened: 0, items: [], lines: [], icon: '', color: '', ...more }
}

const boards: Board[] = [
  board('board01', 'Urlaub', 1, { icon: 'map', color: '#ff8a70', opened: 3 }),
  board('board02', 'Einkauf', 1, { color: '#a78bfa' }),
  board('board03', 'Mathe', 2),
]

vi.mock('../board/store', () => ({
  useBoards: () => ({ spaces, boards, space: (id: number) => spaces.find((s) => s.id === id), refresh: async () => undefined, patch: async () => undefined }),
}))
vi.mock('./AppShell', () => ({ useShell: () => ({ newBoard: () => undefined, newSpace: () => undefined, search: () => undefined }) }))
vi.mock('../state/auth', () => ({ useAuth: () => ({ me: { id: 1, name: 'tester', display_name: 'Tester', role: 'operator' } }) }))
vi.mock('../lib/notices', async (original) => ({ ...(await original<typeof import('../lib/notices')>()), useNotices: () => [] }))

const { Sidebar } = await import('./Sidebar')

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  document.documentElement.lang = 'de'
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  await act(async () =>
    root.render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    ),
  )
})

afterEach(async () => {
  act(() => root.unmount())
  box.remove()
  await i18n.changeLanguage('en')
  document.documentElement.lang = 'en'
})

const spaceRow = (id: number) => box.querySelector<HTMLElement>(`[data-space-row="${id}"]`)!
const boardRows = (id: string) => [...box.querySelectorAll<HTMLElement>(`[data-board-row="${id}"]`)]
const menu = () => document.querySelector<HTMLElement>('[role="menu"]')
const entries = () => [...(menu()?.querySelectorAll('[role="menuitem"]') ?? [])].map((item) => item.textContent)

describe('the sidebar', () => {
  it('shows a space with its symbol in its colour, and one without as a dot in its colour', () => {
    const mark = spaceRow(1).querySelector('svg[data-symbol]')!
    expect(mark.getAttribute('data-symbol')).toBe('house')
    expect(mark.getAttribute('data-color')).toBe('#60a5fa')
    expect(spaceRow(2).querySelector('svg[data-symbol]')).toBeNull()
    const dot = spaceRow(2).querySelector<HTMLElement>('[data-mark="space-dot"] span')!
    expect(dot.style.background).toBe('rgb(74, 222, 128)')
  })

  it('shows a board with its symbol in its colour, and one without as the layout mark, in its colour where it has one', () => {
    // In its space and under "Recent": every row of it the same.
    const rows = boardRows('board01')
    expect(rows.length).toBeGreaterThanOrEqual(2)
    for (const row of rows) {
      const mark = row.querySelector('svg[data-symbol]')!
      expect([mark.getAttribute('data-symbol'), mark.getAttribute('data-color')]).toEqual(['map', '#ff8a70'])
    }
    const plain = boardRows('board02')[0].querySelector<SVGElement>('[data-mark="board-layout"]')!
    expect(plain.style.color).toBe('rgb(167, 139, 250)')
    expect(boardRows('board03')[0].querySelector('[data-mark="board-layout"]')!.getAttribute('class')).toContain('text-mist-500')
  })

  it('opens the menu of a space from its "…", with the entries of its right', () => {
    act(() => spaceRow(1).querySelector<HTMLElement>('[data-testid="space-row-menu"]')!.click())
    expect(menu()?.getAttribute('aria-label')).toBe('Menü von Familie')
    expect(entries()).toEqual(['Neues Board hier', 'Umbenennen', 'Symbol und Farbe …', 'Teilen …', 'In den Papierkorb'])
  })

  it('opens the menu of a board on a right click where it was made', () => {
    const row = boardRows('board03')[0]
    act(() => {
      row.querySelector('a')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 60 }))
    })
    expect(menu()?.getAttribute('aria-label')).toBe('Menü von Mathe')
    expect(entries()).toEqual(['Öffnen', 'Zu Favoriten'])
  })

  it('opens the menu of a board with Shift+F10 on its link, and Escape gives the focus back there', async () => {
    const link = boardRows('board02')[0].querySelector('a')!
    link.focus()
    act(() => {
      link.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }))
    })
    expect(menu()?.getAttribute('aria-label')).toBe('Menü von Einkauf')
    await act(async () => undefined)
    expect(menu()!.contains(document.activeElement)).toBe(true)
    act(() => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(link)
  })
})
