// The frame as nexnotes' (decided 02.12.2026): no head on a computer, the sidebar holds the way home, "New board", the
// search, the places and at its foot the account with the way to the settings. A board takes the whole height
// (Discussion #1, 0.8.0: a projector in class has little of it): no sidebar and no head there.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import i18n from '../i18n'
import { AppShell } from './AppShell'

vi.mock('../state/auth', () => ({ useAuth: () => ({ me: { id: 1, name: 'anna', display_name: 'Anna', avatar: null, role: 'member', sign_in: 'password', two_factor: true, preferences: {} } }) }))
vi.mock('../lib/notices', async (original) => ({ ...(await original<typeof import('../lib/notices')>()), useNotices: () => [] }))
vi.mock('../board/store', async (original) => ({
  ...(await original<typeof import('../board/store')>()),
  useBoards: () => ({
    spaces: [{ id: 4, name: 'Ideen', color: '#ff8a70', role: 'manage', members: [] }],
    boards: [{ id: 'b1', title: 'Plan', space: 4, deleted: null, favorite: false, opened: 1, updated: 1, created: 1, items: [] }],
    loaded: true,
    space: () => undefined,
  }),
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let host: HTMLElement

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })))
  await i18n.changeLanguage('en')
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function at(path: string) {
  await act(async () =>
    root.render(
      <MemoryRouter key={path} initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<p>boards</p>} />
            <Route path="b/:id" element={<p>board</p>} />
            <Route path="templates" element={<p>templates</p>} />
            <Route path="settings" element={<p>settings</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    ),
  )
}

const sidebar = () => host.querySelector<HTMLElement>('[data-testid="shell-sidebar"]')
const click = async (element: Element | null) => act(async () => (element as HTMLElement).click())

describe('the frame of the app', () => {
  it('has no head on a computer: the sidebar holds home, new board, search, the places and the account', async () => {
    await at('/')
    const side = sidebar()!
    // The only head is the phone's (md:hidden), with the menu button for the drawer.
    expect(host.querySelector('header')?.classList.contains('md:hidden')).toBe(true)
    expect(side.querySelector('a[aria-label="Go to the start page"]')?.getAttribute('href')).toBe('/')
    expect(side.querySelector('[data-testid="new-board"]')?.textContent).toBe('New board')
    expect(side.querySelector('[data-testid="sidebar-search"]')?.textContent).toContain('Search')
    expect(side.querySelector('[data-testid="search-key"]')?.textContent).toBe('Ctrl K')
    const pages = [...side.querySelectorAll('[data-testid="sidebar-pages"] a')].map((a) => [a.textContent, a.getAttribute('href')])
    expect(pages).toEqual([
      ['Templates', '/templates'],
      ['Files', '/files'],
    ])
    // Templates and files under the search, the trash at the foot above the account, as in every nex app.
    const order = (a: Element, b: Element) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
    const places = side.querySelector('[data-testid="sidebar-places"]')!
    const trash = side.querySelector('[data-testid="sidebar-trash"]')!
    expect(order(side.querySelector('[data-testid="sidebar-pages"]')!, places)).toBeTruthy()
    expect(trash.getAttribute('href')).toBe('/trash')
    expect(trash.textContent).toBe('Trash')
    expect(order(places, trash)).toBeTruthy()
    expect(order(trash, side.querySelector('[data-testid="sidebar-account"]')!)).toBeTruthy()
    const account = side.querySelector('[data-testid="sidebar-account"]')!
    expect(account.getAttribute('href')).toBe('/settings')
    expect(account.getAttribute('aria-label')).toBe('Anna · Settings')
    // No menu of its own any more, no light/dark switch in the frame (the rows of spaces and boards have theirs, "…").
    expect(host.querySelector('[aria-haspopup]:not([data-testid="space-row-menu"]):not([data-testid="board-row-menu"])')).toBeNull()
    expect(host.querySelector('[role="group"][aria-label="Light or dark"]')).toBeNull()
  })

  it('marks the chosen row', async () => {
    await at('/')
    const all = [...sidebar()!.querySelectorAll('a')].find((a) => a.textContent?.startsWith('All boards'))!
    expect(all.getAttribute('aria-current')).toBe('page')
    await at('/?space=4')
    expect(sidebar()!.querySelector('a[href="/?space=4"]')?.getAttribute('aria-current')).toBe('page')
    expect([...sidebar()!.querySelectorAll('[aria-current="page"]')]).toHaveLength(1)
    await at('/templates')
    expect(sidebar()!.querySelector('a[href="/templates"]')?.getAttribute('aria-current')).toBe('page')
    expect([...sidebar()!.querySelectorAll('a')].find((a) => a.textContent?.startsWith('All boards'))?.getAttribute('aria-current')).toBeNull()
  })

  it('opens the search from the sidebar', async () => {
    await at('/')
    await click(sidebar()!.querySelector('[data-testid="sidebar-search"]'))
    expect(document.querySelector('[role="dialog"][aria-label="Search"]')).not.toBeNull()
  })

  it('keeps the sidebar behind a menu button on a phone', async () => {
    await at('/')
    expect(host.querySelector('[data-testid="shell-drawer"]')).toBeNull()
    await click(host.querySelector('header button[aria-label="Open menu"]'))
    const drawer = host.querySelector('[data-testid="shell-drawer"]')!
    expect(drawer.querySelector('[data-testid="new-board"]')).not.toBeNull()
    await click(drawer.querySelector('a[href="/templates"]'))
    expect(host.querySelector('[data-testid="shell-drawer"]')).toBeNull()
    expect(host.textContent).toContain('templates')
  })

  it('makes room on a board: no sidebar, no head', async () => {
    await at('/b/abc')
    expect(sidebar()).toBeNull()
    expect(host.querySelector('header')).toBeNull()
    expect(host.textContent).toContain('board')
  })
})
