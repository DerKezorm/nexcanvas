// @vitest-environment jsdom
/**
 * The menus of spaces and boards (since 0.13.0, as nexnotes'): their entries by the right in the space, their words
 * (sharing in the module teilen's), and what the dialogs behind them send: "Symbol and colour" (the kit's dialog, saved
 * only with "Save"), "Move to another space" (only spaces to write in), "Rename".
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Space } from '../board/store'
import type { Board } from '../board/types'
import i18n from '../i18n'

const patched: { id: string; change: Record<string, unknown> }[] = []
const spaceChanges: { id: number; change: Record<string, unknown> }[] = []
let spaces: Space[] = []

vi.mock('../board/store', () => ({
  useBoards: () => ({
    spaces,
    boards: [],
    space: (id: number) => spaces.find((space) => space.id === id),
    patch: async (id: string, change: Record<string, unknown>) => void patched.push({ id, change }),
    refresh: async () => undefined,
    duplicate: async () => 'copy01',
    trash: async () => undefined,
  }),
}))
vi.mock('./AppShell', () => ({ useShell: () => ({ newBoard: () => undefined }) }))
vi.mock('../state/auth', () => ({ useAuth: () => ({ me: { id: 1, name: 'tester' } }) }))
vi.mock('../api/client', async (original) => {
  const real = await original<typeof import('../api/client')>()
  return {
    ...real,
    spacesApi: { ...real.spacesApi, change: async (id: number, change: Record<string, unknown>) => (spaceChanges.push({ id, change }), {}) },
  }
})

const { BoardMenu, SpaceMenu, boardActions, spaceActions, useBoardActions, useSpaceActions } = await import('./PlaceMenus')

function space(id: number, role: Space['role'], more: Partial<Space> = {}): Space {
  return { id, name: `Bereich ${id}`, color: '#60a5fa', icon: '', role, boards: 0, members: [], ...more }
}

function board(more: Partial<Board> = {}): Board {
  return { id: 'board01', title: 'Plan', space: 1, role: 'edit', favorite: false, publicLink: false, created: 0, updated: 0, updatedBy: '', opened: 0, items: [], lines: [], icon: '', color: '', ...more }
}

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  document.documentElement.lang = 'de'
  patched.length = 0
  spaceChanges.length = 0
  spaces = [space(1, 'edit'), space(2, 'read'), space(3, 'manage')]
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

async function show(node: React.ReactNode) {
  await act(async () => root.render(<MemoryRouter>{node}</MemoryRouter>))
}

const entries = () => [...document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].map((item) => item.textContent)

function click(element: Element | null | undefined) {
  if (!element) throw new Error('nothing to click')
  act(() => (element as HTMLElement).click())
}

function button(text: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text)
}

describe('the entries by the right in the space', () => {
  it('a space: managers make, rename, colour, share and trash; others make (edit) and leave', () => {
    expect(spaceActions({ role: 'manage' })).toEqual(['newBoard', 'rename', 'look', 'share', 'trash'])
    expect(spaceActions({ role: 'edit' })).toEqual(['newBoard', 'leave'])
    expect(spaceActions({ role: 'read' })).toEqual(['leave'])
  })

  it('a board: readers open and star; writers rename, colour, duplicate, move, trash; managers add the link for guests', () => {
    const all = [space(1, 'edit'), space(3, 'manage')]
    expect(boardActions({ role: 'read', space: 1 }, all)).toEqual(['open', 'favorite'])
    expect(boardActions({ role: 'edit', space: 1 }, all)).toEqual(['open', 'rename', 'look', 'favorite', 'duplicate', 'move', 'trash'])
    expect(boardActions({ role: 'manage', space: 3 }, all)).toEqual(['open', 'rename', 'look', 'favorite', 'duplicate', 'move', 'guest', 'trash'])
    // Nowhere else to write: no move.
    expect(boardActions({ role: 'edit', space: 1 }, [space(1, 'edit'), space(2, 'read')])).not.toContain('move')
  })
})

describe('the menus', () => {
  it("a managed space names its entries, sharing in the module's words", async () => {
    await show(<SpaceMenu space={space(3, 'manage', { name: 'Familie' })} anchor={box} onAction={() => undefined} onClose={() => undefined} />)
    expect(document.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe('Menü von Familie')
    expect(entries()).toEqual(['Neues Board hier', 'Umbenennen', 'Symbol und Farbe …', 'Teilen …', 'In den Papierkorb'])
  })

  it('a space somebody only reads offers to leave it; the operator acting beyond its share gets "Rights …"', async () => {
    await show(<SpaceMenu space={space(2, 'read')} anchor={box} onAction={() => undefined} onClose={() => undefined} />)
    expect(entries()).toEqual(['Bereich verlassen …'])
    await show(<SpaceMenu space={space(3, 'manage', { own_role: 'read' })} anchor={box} onAction={() => undefined} onClose={() => undefined} />)
    expect(entries()).toContain('Rechte …')
    expect(entries()).not.toContain('Teilen …')
  })

  it('a board names its entries and its star either way, and hands the chosen one over after closing', async () => {
    const chosen: string[] = []
    let closed = 0
    await show(<BoardMenu board={board({ role: 'manage', space: 3 })} anchor={box} onAction={(a) => chosen.push(a)} onClose={() => (closed += 1)} />)
    expect(entries()).toEqual(['Öffnen', 'Umbenennen', 'Symbol und Farbe …', 'Zu Favoriten', 'Duplizieren', 'In anderen Bereich verschieben …', 'Link für Gäste …', 'In den Papierkorb'])
    click(document.querySelector('[data-testid="menu-guest"]'))
    expect(chosen).toEqual(['guest'])
    expect(closed).toBe(1)
    await show(<BoardMenu board={board({ role: 'read', favorite: true })} anchor={box} onAction={() => undefined} onClose={() => undefined} />)
    expect(entries()).toEqual(['Öffnen', 'Aus Favoriten'])
  })
})

function BoardHost({ action, of }: { action: Parameters<ReturnType<typeof useBoardActions>['act']>[0]; of: Board }) {
  const actions = useBoardActions()
  return (
    <>
      <button type="button" data-testid="go" onClick={() => actions.act(action, of)} />
      {actions.node}
    </>
  )
}

function SpaceHost({ action, of }: { action: Parameters<ReturnType<typeof useSpaceActions>['act']>[0]; of: Space }) {
  const actions = useSpaceActions()
  return (
    <>
      <button type="button" data-testid="go" onClick={() => actions.act(action, of)} />
      {actions.node}
    </>
  )
}

describe('the dialogs behind the entries', () => {
  it('"Symbol and colour" of a board is the kit\'s dialog and sends symbol and colour only with "Save"', async () => {
    await show(<BoardHost action="look" of={board()} />)
    click(document.querySelector('[data-testid="go"]'))
    expect(document.querySelector('[data-testid="look-dialog"]')).not.toBeNull()
    // The fixed colours are the spaces', and a board may have none.
    expect(document.querySelectorAll('[data-testid="look-dialog"] [role="radiogroup"]')[0]?.querySelectorAll('[role="radio"]').length).toBeGreaterThanOrEqual(9)
    click(document.querySelector('[data-symbol="star"][role="radio"]'))
    click(document.querySelector('[role="radio"][data-color="#4ade80"]'))
    expect(patched).toEqual([])
    await act(async () => button('Speichern')!.click())
    expect(patched).toEqual([{ id: 'board01', change: { icon: 'star', color: '#4ade80' } }])
    expect(document.querySelector('[data-testid="look-dialog"]')).toBeNull()
  })

  it('"Symbol and colour" of a space keeps a colour (no "none") and goes to the space', async () => {
    await show(<SpaceHost action="look" of={space(3, 'manage', { icon: 'house', color: '#ff8a70' })} />)
    click(document.querySelector('[data-testid="go"]'))
    expect(document.querySelector('[data-testid="look-dialog"] [role="radio"][data-color=""]')).toBeNull()
    click(document.querySelector('[data-symbol="briefcase"][role="radio"]'))
    await act(async () => button('Speichern')!.click())
    expect(spaceChanges).toEqual([{ id: 3, change: { icon: 'briefcase', color: '#ff8a70' } }])
  })

  it('"Move to another space" offers only the other spaces one may write in', async () => {
    await show(<BoardHost action="move" of={board({ space: 1, publicLink: true })} />)
    click(document.querySelector('[data-testid="go"]'))
    const select = document.querySelector<HTMLSelectElement>('[data-testid="move-target"]')!
    expect([...select.options].map((option) => option.textContent)).toEqual(['Bereich 3'])
    // Its link for guests ends with the move (the server takes it away): said before.
    expect(document.querySelector('[data-testid="move-dialog"]')?.textContent).toContain('Der Link für Gäste endet beim Verschieben.')
    await act(async () => button('Verschieben')!.click())
    expect(patched).toEqual([{ id: 'board01', change: { space: 3 } }])
  })

  it('"Rename" of a space sends the new name', async () => {
    await show(<SpaceHost action="rename" of={space(3, 'manage', { name: 'Alt' })} />)
    click(document.querySelector('[data-testid="go"]'))
    const field = document.querySelector<HTMLInputElement>('[data-testid="rename-field"]')!
    expect(field.value).toBe('Alt')
    expect(field.maxLength).toBe(80)
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'Neu')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => field.form!.requestSubmit())
    expect(spaceChanges).toEqual([{ id: 3, change: { name: 'Neu' } }])
  })

  it('"Favourite" stars the board at once, no dialog', async () => {
    await show(<BoardHost action="favorite" of={board({ favorite: true })} />)
    await act(async () => (document.querySelector('[data-testid="go"]') as HTMLElement).click())
    expect(patched).toEqual([{ id: 'board01', change: { favorite: false } }])
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
