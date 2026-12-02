/**
 * Words and looks the apps of the family share: the account list,
 * readable letters and status colours in both themes, worded backup buttons, the family's names and
 * one way to write a moment, the invitation page, limits said in the field, links into nothing,
 * the tab's title and a person without a space.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { letterColors } from '../components/Avatar'
import { COLORS } from '../board/canvas/Peers'
import { SPACE_COLORS } from '../components/NewSpaceDialog'
import i18n from '../i18n'
import { moment } from '../lib/time'
import { pageTitle } from '../lib/title'

type Answer = { status: number; body: unknown }
type Handler = (method: string, path: string, body: unknown) => Answer | undefined

let handler: Handler = () => undefined
/** While set, the ways in (`/api/auth/methods`) wait for it: the page must show no form before they are known. */
let held: Promise<void> | null = null
const calls: { method: string; path: string; body: unknown }[] = []

const scene = vi.hoisted(() => ({
  me: { id: 1, name: 'robin', display_name: 'Robin', avatar: null, role: 'operator', sign_in: 'password', mail: true } as Record<string, unknown> | null,
  spaces: [] as Record<string, unknown>[],
  boards: [] as Record<string, unknown>[],
  loaded: true,
  status: 'signedIn' as string,
  patch: (async () => undefined) as (id: string, change: Record<string, unknown>) => Promise<void>,
}))

vi.mock('../state/auth', async (original) => ({
  ...(await original<typeof import('../state/auth')>()),
  useAuth: () => ({ me: scene.me, status: scene.status, setMe: () => undefined, refresh: async () => undefined, signOut: async () => undefined }),
}))
vi.mock('../lib/notices', async (original) => ({ ...(await original<typeof import('../lib/notices')>()), useNotices: () => [] }))
vi.mock('../board/store', async (original) => ({
  ...(await original<typeof import('../board/store')>()),
  useBoards: () => ({
    boards: scene.boards,
    spaces: scene.spaces,
    bin: [],
    loaded: scene.loaded,
    board: (id: string) => scene.boards.find((board) => board.id === id),
    space: (id: number) => scene.spaces.find((space) => space.id === id),
    refresh: async () => undefined,
    loadBin: async () => undefined,
    patch: (id: string, change: Record<string, unknown>) => scene.patch(id, change),
  }),
}))

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  calls.length = 0
  handler = () => undefined
  scene.me = { id: 1, name: 'robin', display_name: 'Robin', avatar: null, role: 'operator', sign_in: 'password', mail: true }
  scene.spaces = []
  scene.boards = []
  scene.loaded = true
  scene.status = 'signedIn'
  held = null
  scene.patch = async () => undefined
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      const method = init?.method ?? 'GET'
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      calls.push({ method, path, body })
      if (path === '/api/auth/methods' && held) await held
      const answer = handler(method, path, body) ?? { status: 404, body: { detail: { code: 'not_found' } } }
      return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } })
    }),
  )
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  await i18n.changeLanguage('en')
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
})

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await act(async () => await Promise.resolve())
}

async function render(node: React.ReactNode, at = '/'): Promise<void> {
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>)
  })
  await settle()
}

const space = (id: number, name: string, change: Record<string, unknown> = {}) => ({
  id, name, color: '#ff8a70', role: 'manage', boards: 0, members: [], managed: false, dropped: false, people: 1, ...change,
})

const accounts = [
  { id: 1, name: 'robin', display_name: 'Robin', email: 'robin@example.com', avatar: null, role: 'operator', sign_in: 'password', spaces: 1, locked: false, blocked: false,
    blocked_at: null, deleted_at: null, purge_at: null, has_password: true, two_factor: false, providers: [], created_at: '', last_seen_at: null },
  { id: 2, name: 'alex', display_name: 'Alex', email: '', avatar: null, role: 'member', sign_in: 'password', spaces: 1, locked: false, blocked: false,
    blocked_at: null, deleted_at: null, purge_at: null, has_password: true, two_factor: false, providers: [], created_at: '', last_seen_at: null },
  { id: 3, name: 'kim', display_name: '', email: '', avatar: null, role: 'member', sign_in: 'oidc', spaces: 0, locked: false, blocked: false,
    blocked_at: null, deleted_at: null, purge_at: null, has_password: false, two_factor: false, providers: [{ id: 7, slug: 'sso', label: 'SSO', managed: '' }],
    created_at: '', last_seen_at: null },
]

/** The operator's list as Server › Accounts shows it (the account module's), the server answering `answer` first. */
async function accountList(answer: Handler = () => undefined): Promise<void> {
  const { AccountsTab } = await import('./settings/AccountsTab')
  handler = (method, path, body) =>
    answer(method, path, body) ??
    (path === '/api/accounts' ? { status: 200, body: accounts }
    : path === '/api/invites' ? { status: 200, body: [] }
    : path === '/api/auth/methods' ? { status: 200, body: { password: true, providers: [] } }
    : path === '/api/oidc/admin/providers' ? { status: 200, body: [] }
    : path === '/api/accounts/2/impact' ? { status: 200, body: { spaces: 1, days: 30 } }
    : undefined)
  await render(<AccountsTab />)
}

async function manage(name: string): Promise<HTMLElement> {
  const open = box.querySelector<HTMLButtonElement>(`[data-testid="account-${name}"] [data-testid="account-manage"]`)!
  await act(async () => open.click())
  await settle()
  return document.querySelector<HTMLElement>('[data-testid="manage-dialog"]')!
}

describe('the account list', () => {
  it('says in "Manage" that the operator sees every space, and in how many spaces a member is', async () => {
    await accountList()
    expect((await manage('robin')).querySelector('[data-testid="fact-spaces"]')?.textContent).toContain('sees and manages every space')
    await act(async () => document.querySelector<HTMLButtonElement>('[data-testid="manage-dialog"] button[aria-label="Close"]')?.click())
    await settle()
    expect((await manage('alex')).querySelector('[data-testid="fact-spaces"]')?.textContent).toContain('in one space')
    // Without a display name the row names the username.
    expect(box.querySelector('[data-testid="account-kim"]')?.textContent).toContain('kim')
  })

  it('asks before deleting with the spaces the account has, the 30 days and the own password', async () => {
    await accountList()
    const dialog = await manage('alex')
    const remove = dialog.querySelector<HTMLButtonElement>('[data-testid^="manage-account.remove"]')!
    await act(async () => remove.click())
    await settle()
    const asking = [...document.querySelectorAll('[role="dialog"]')].pop()!
    expect(asking.querySelector('[data-testid="remove-numbers"]')?.textContent).toBe('It has access to one space. It is blocked at once; its boards stay where they are.')
    expect(asking.textContent).toContain('30')
    expect(asking.querySelector('input[type="password"]')).not.toBeNull()
  })
})

describe('the operator invites straight into a space', () => {
  async function inviteDialog(open: unknown[] = []): Promise<HTMLElement> {
    await accountList((method, path) => {
      if (path === '/api/invites' && method === 'GET') return { status: 200, body: open }
      if (path === '/api/invites' && method === 'POST') return { status: 201, body: { link: 'https://canvas.example.com/invite/x', sent: false, email: '', expires_at: '2026-12-07T10:00:00Z' } }
      return undefined
    })
    await act(async () => box.querySelector<HTMLButtonElement>('[data-testid="invite-open"]')!.click())
    await settle()
    return document.querySelector<HTMLElement>('[data-testid="invite-dialog"]')!
  }
  const select = (dialog: HTMLElement, first: string) => [...dialog.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.textContent === first))

  it('offers the spaces, sends space and right, and lists where an open invitation leads', async () => {
    scene.spaces = [space(4, 'Ideen'), space(5, 'Studio')]
    const open = [{ id: 9, email: '', role: 'edit', by: 'robin', created_at: '', expires_at: '2026-10-14T10:00:00Z', space: 'Ideen' }]
    const dialog = await inviteDialog(open)
    expect(box.querySelector('[data-testid="open-invites"]')?.textContent).toContain('into “Ideen” (Edit)')
    const into = select(dialog, 'None, into nexcanvas only')!
    expect([...into.options].map((o) => o.textContent)).toEqual(['None, into nexcanvas only', 'Ideen', 'Studio'])
    await act(async () => {
      into.value = '5'
      into.dispatchEvent(new Event('change', { bubbles: true }))
    })
    const right = select(dialog, 'Edit')!
    await act(async () => {
      right.value = 'edit'
      right.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await act(async () => dialog.querySelector<HTMLButtonElement>('[data-testid="invite-submit"]')!.click())
    await settle()
    const sent = calls.find((call) => call.method === 'POST' && call.path === '/api/invites')
    expect(sent?.body).toMatchObject({ space: 5, role: 'edit' })
  })

  it('sends no space when none is chosen', async () => {
    scene.spaces = [space(4, 'Ideen')]
    const dialog = await inviteDialog()
    await act(async () => dialog.querySelector<HTMLButtonElement>('[data-testid="invite-submit"]')!.click())
    await settle()
    const sent = calls.find((call) => call.method === 'POST' && call.path === '/api/invites')
    expect(sent?.body).not.toHaveProperty('space')
    expect(sent?.body).not.toHaveProperty('role')
  })
})

describe('the invitation page', () => {
  async function invitation(answer: Answer) {
    const { InvitePage } = await import('./AuthPages')
    scene.me = null
    handler = (_m, path) => {
      if (path.startsWith('/api/invite/')) return answer
      if (path === '/api/auth/methods') return { status: 200, body: { password: true, providers: [] } }
      return undefined
    }
    // A fresh page each time: the same one would keep the answer it already has.
    act(() => root.unmount())
    root = createRoot(box)
    await render(
      <Routes>
        <Route path="/invite/:token" element={<InvitePage />} />
      </Routes>,
      '/invite/abc',
    )
  }

  it('names who invites, into a space and into nexcanvas', async () => {
    await invitation({ status: 200, body: { space: 'Ideen', role: 'edit', by: 'Robin Keller', min_password: 12, signed_in_as: null } })
    expect(box.textContent).toContain('Robin Keller invites you into the space “Ideen” (Edit).')
    await invitation({ status: 200, body: { space: null, role: null, by: 'Robin Keller', min_password: 12, signed_in_as: null } })
    expect(box.textContent).toContain('Robin Keller invites you to nexcanvas.')
  })

  it('says the rule for the username before the first refusal', async () => {
    await invitation({ status: 200, body: { space: null, role: null, by: 'Robin', min_password: 12, password: true, signed_in_as: null } })
    const name = [...box.querySelectorAll('label')].find((label) => label.textContent?.startsWith(i18n.t('account.username')))
    expect(name).toBeDefined()
    const input = name!.querySelector('input') ?? document.getElementById(name!.getAttribute('for') ?? '')
    const hint = document.getElementById(input!.getAttribute('aria-describedby') ?? '')
    expect(hint?.textContent).toBe(i18n.t('account.usernameHint'))
  })

  it('says an expired link expired, and any other that it is not valid any more', async () => {
    await invitation({ status: 404, body: { detail: { code: 'invite_expired' } } })
    expect(box.textContent).toContain('Invitation expired')
    expect(box.textContent).toContain('This invitation has expired. Ask for a new one.')
    await invitation({ status: 404, body: { detail: { code: 'invite_invalid' } } })
    expect(box.textContent).toContain('Invitation not valid')
    expect(box.textContent).not.toContain('expired.')
  })
})

/** Contrast of two colours as WCAG counts it. */
function contrast(a: number[], b: number[]): number {
  const lum = (c: number[]) => {
    const [r, g, bl] = c.map((v) => {
      const x = v / 255
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const hex = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16))
/** `color-mix(in srgb, <colour> <p>%, var(--color-x))` with the theme's value of the variable. */
function mixed(css: string, tokens: Record<string, string>): number[] {
  const m = css.match(/color-mix\(in srgb, (#[0-9a-f]{6}) (\d+)%, var\((--[\w-]+)\)\)/)!
  const p = Number(m[2]) / 100
  const [a, b] = [hex(m[1]), hex(tokens[m[3]])]
  return a.map((v, i) => v * p + b[i] * (1 - p))
}

/** The colour tokens of both themes, as index.css sets them: dark in `@theme`, light under `data-theme='light'`. */
async function themeTokens(): Promise<{ dark: Record<string, string>; light: Record<string, string> }> {
  const fs = (await import(/* @vite-ignore */ 'node:' + 'fs')) as { readFileSync: (path: string, encoding: string) => string }
  const css = fs.readFileSync('src/styles/index.css', 'utf8')
  const block = (start: string) => {
    const at = css.indexOf(start)
    expect(at, start).toBeGreaterThanOrEqual(0)
    return css.slice(at, css.indexOf('}', at))
  }
  const tokens = (text: string) => Object.fromEntries([...text.matchAll(/(--color-[\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
  const dark = tokens(block('@theme {'))
  return { dark, light: { ...dark, ...tokens(block(":root[data-theme='light'] {")) } }
}

describe('letters in circles in both themes', () => {
  it('read 4.5 to 1 or more for every person and space colour, measured with the theme tokens', async () => {
    const { dark, light } = await themeTokens()
    const colours = new Set([...COLORS, ...SPACE_COLORS])
    expect(colours.size).toBeGreaterThanOrEqual(10)
    for (const [theme, values] of [['dark', dark], ['light', light]] as const)
      for (const colour of colours) {
        const look = letterColors(colour)
        expect(contrast(mixed(look.color, values), mixed(look.background, values)), `${theme} ${colour}`).toBeGreaterThanOrEqual(4.5)
      }
  })

  it('are drawn with those colours', async () => {
    const { Avatar } = await import('../components/Avatar')
    await render(<Avatar person={{ id: 2, name: 'alex', avatar: null }} />)
    const [circle] = [...box.querySelectorAll('span')]
    expect(circle.style.color).toMatch(/^color-mix/)
  })

  it('the chosen tab or row reads 4.5 to 1 or more on its wash, over every ground', async () => {
    const { dark, light } = await themeTokens()
    for (const [theme, values] of [['dark', dark], ['light', light]] as const)
      for (const ground of ['--color-ink-950', '--color-ink-900', '--color-ink-800']) {
        // bg-accent-500/15 text-accent-400 (tabs, the main menu, a chosen size)
        const under = hex(values[ground])
        const wash = hex(values['--color-accent-500']).map((v, i) => v * 0.15 + under[i] * 0.85)
        expect(contrast(hex(values['--color-accent-400']), wash), `${theme} on ${ground}`).toBeGreaterThanOrEqual(4.5)
      }
  })

  it('small counters in the sidebar and the shortcut letters of the tools read 4.5 to 1 or more', async () => {
    const { dark, light } = await themeTokens()
    const fs = (await import(/* @vite-ignore */ 'node:' + 'fs')) as { readFileSync: (path: string, encoding: string) => string }
    // The colour each one is drawn in, read from its source: a counter on a chosen row, a letter on a chosen tool.
    const colourOf = (file: string, mark: string) => {
      const found = [...fs.readFileSync(file, 'utf8').matchAll(new RegExp(`data-contrast="${mark}"[^>]*?text-(mist-[0-9]+)`, 'g'))].map((m) => m[1])
      expect(found.length, mark).toBeGreaterThan(0)
      return found
    }
    const counters = colourOf('src/components/Sidebar.tsx', 'counter')
    const keys = colourOf('src/board/canvas/Toolbar.tsx', 'key')
    const over = (top: string, share: number, under: number[]) => hex(top).map((v, i) => v * share + under[i] * (1 - share))
    for (const [theme, values] of [['dark', dark], ['light', light]] as const) {
      // The sidebar stands on ink-900 (as nexnotes'), a chosen row on the wash of `.nc-chosen`, a row under the pointer on ink-800.
      const page = hex(values['--color-ink-950'])
      const side = hex(values['--color-ink-900'])
      const grounds = { side, chosen: over(values['--color-accent-500'], 0.15, side), hover: hex(values['--color-ink-800']) }
      for (const token of counters)
        for (const [name, ground] of Object.entries(grounds))
          expect(contrast(hex(values[`--color-${token}`]), ground), `${theme} counter on ${name}`).toBeGreaterThanOrEqual(4.5)
      const float = over(values['--color-ink-850'], 0.9, page)
      const tools = { float, chosen: over(values['--color-accent-500'], 0.16, float), hover: hex(values['--color-ink-800']) }
      for (const token of keys)
        for (const [name, ground] of Object.entries(tools))
          expect(contrast(hex(values[`--color-${token}`]), ground), `${theme} key on ${name}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('status words read 4.5 to 1 or more on the card and on their own tint', async () => {
    const { dark, light } = await themeTokens()
    expect(light['--color-ok-500']).toBe('#166534')
    expect(light['--color-warn-500']).toBe('#92400e')
    expect(light['--color-bad-500']).toBe('#b91c3c')
    for (const [theme, values] of [['dark', dark], ['light', light]] as const)
      for (const tone of ['ok', 'warn', 'bad']) {
        const text = hex(values[`--color-${tone}-500`])
        const card = hex(values['--color-ink-900'])
        const tint = text.map((v, i) => v * 0.1 + card[i] * 0.9)
        expect(contrast(text, card), `${theme} ${tone} on the card`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(text, tint), `${theme} ${tone} on its tint`).toBeGreaterThanOrEqual(4.5)
      }
  })
})

describe('the backup list', () => {
  it('names each entry by its boards and files, as 0.10.0 listed them (module sicherung)', async () => {
    const { StorageArea } = await import('./settings/StorageArea')
    handler = (_m, path) => {
      if (path === '/api/server/storage') return { status: 200, body: { app: 'nexcanvas', used: 2048, parts: [{ key: 'media', bytes: 1024, within: '', complete: true }], complete: true, total: 1e9, disk_used: 1e8, free: 9e8, nearly_full: false, where: {}, network: [] } }
      if (path === '/api/server/storage/backups') return { status: 200, body: { schedule: { every: 'daily', time: '03:00', keep: 7 }, zone: 'UTC', last: null, count: 1, kept: 1, failure: null, running: false, restore_failure: null, restored: null, restore: 'restart', download_password: false, backups: [{ name: 'nexcanvas-2026-10-04-203559.zip', size: 2048, created: '2026-10-04T20:35:59+00:00', kind: 'manual', note: '', version: '0.10.0', uploaded: false, locked: false, readable: true, facts: { boards: 3, files: 1 } }] } }
      return undefined
    }
    await render(<StorageArea />)
    await settle()
    expect(box.textContent).toContain('3 boards, 1 file')
    expect(box.textContent).toContain(i18n.t('server.partMedia'))
  })
})

describe('the family', () => {
  it('writes a moment one way, the log with seconds', () => {
    const when = '2026-10-04T20:35:59Z'
    expect(moment(when, 'de')).not.toMatch(/:\d\d:\d\d/)
    expect(moment(when, 'de')).toMatch(/^\d{1,2}\.\d{1,2}\.2026, \d\d:\d\d$/)
    expect(moment(when, 'de', true)).toMatch(/^\d{1,2}\.\d{1,2}\.2026, \d\d:\d\d:59$/)
  })

  it('names the sidebar like the other apps of the family', async () => {
    await i18n.changeLanguage('de')
    expect([i18n.t('app.home'), i18n.t('app.openMenu'), i18n.t('search.button'), i18n.t('settings.title'), i18n.t('theme.group')]).toEqual([
      'Zur Startseite', 'Menü öffnen', 'Suchen', 'Einstellungen', 'Hell oder dunkel',
    ])
  })

  it('names the board or the page in the tab', () => {
    expect(pageTitle('Ideen')).toBe('Ideen · nexcanvas')
    expect(pageTitle('')).toBe('nexcanvas')
    expect(pageTitle(null)).toBe('nexcanvas')
  })
})

describe('links into nothing and a person without a space', () => {
  it('a space that is not there says so with the way to all boards', async () => {
    const { BoardsPage } = await import('./BoardsPage')
    scene.spaces = [space(4, 'Ideen')]
    await render(<BoardsPage />, '/?space=77')
    const missing = box.querySelector('[data-testid="not-found"]')
    expect(missing?.textContent).toContain('This space does not exist, is in the trash, or you may not see it.')
    expect(missing?.querySelector('a')?.getAttribute('href')).toBe('/')
    expect(box.querySelector('h1')?.textContent).not.toBe('All boards')
  })

  it('waits for the spaces before it says so', async () => {
    const { BoardsPage } = await import('./BoardsPage')
    scene.loaded = false
    document.title = 'Something else'
    await render(<BoardsPage />, '/?space=77')
    expect(box.querySelector('[data-testid="not-found"]')).toBeNull()
    // Neutral until the spaces are known: not "All boards" for a moment, in the page or the tab.
    expect(box.querySelector('h1')?.textContent ?? '').not.toContain('All boards')
    expect(document.title).toBe('nexcanvas')
  })

  it('an address nexcanvas does not know says so too', async () => {
    const { NotFoundPage } = await import('../components/NotFound')
    await render(<NotFoundPage />, '/no/such/page')
    expect(box.querySelector('[data-testid="not-found"]')?.textContent).toContain('This page does not exist in nexcanvas.')
  })

  it('tells somebody without a space what to do', async () => {
    const { BoardsPage } = await import('./BoardsPage')
    scene.me = { ...scene.me!, role: 'member' }
    await render(<BoardsPage />)
    expect(box.querySelector('[data-testid="no-space"]')?.textContent).toContain(i18n.t('boards.noSpace'))
    scene.spaces = [space(4, 'Ideen')]
    await render(<BoardsPage />)
    expect(box.querySelector('[data-testid="no-space"]')).toBeNull()
  })
})

describe('the tiles of the overview', () => {
  it('are all the same size: equal rows, and "New board" keeps the room of a board tile', async () => {
    const { BoardsPage } = await import('./BoardsPage')
    scene.spaces = [space(4, 'Ideen')]
    scene.boards = [{ id: 'b1', title: 'Plan', space: 4, deleted: null, favorite: false, opened: 1, updated: 1, created: 1, items: [], lines: [], role: 'manage' }]
    for (const at of ['/', '/?space=4']) {
      await render(<BoardsPage />, at)
      const grid = box.querySelector('[data-testid="board-tiles"]')!
      expect(grid.classList.contains('auto-rows-fr')).toBe(true)
      const tile = grid.querySelector('[data-testid="new-board-tile"]')!
      const card = grid.querySelector('article')!
      // The same picture and the same text block as the card, unseen, under the plus.
      const room = tile.querySelector('.invisible')!
      const picture = card.querySelector('a[aria-label="Plan"]')!
      expect(room.children[0].className.split(' ')).toContain('aspect-[16/10]')
      expect(picture.className.split(' ')).toContain('aspect-[16/10]')
      expect(room.children[1].className.split(' ')).toContain('p-3.5')
      expect(card.children[1].className.split(' ')).toContain('p-3.5')
      expect(tile.className).not.toMatch(/aspect-/)
    }
  })
})

describe('limits said in the field', () => {
  it('the display name field knows its limit and keeps what was typed when refused', async () => {
    const { AccountTab } = await import('./settings/AccountTab')
    handler = (method, path) => {
      if (path === '/api/me/profile' && method === 'PUT') return { status: 422, body: { detail: { code: 'display_name_too_long', maximum: 80 } } }
      if (path === '/api/auth/methods') return { status: 200, body: { password: true, providers: [] } }
      return undefined
    }
    await render(<AccountTab part="profile" />, '/settings/profile')
    const label = [...box.querySelectorAll('label')].find((label) => label.textContent?.startsWith('Display name'))!
    const field = (label.querySelector('input') ?? document.getElementById(label.getAttribute('for') ?? '')) as HTMLInputElement
    expect(field.maxLength).toBe(80)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'Robin der Zweite')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => field.form!.requestSubmit())
    await settle()
    // The sentence with its number, and the field keeps what was typed.
    expect(box.textContent).toContain('The display name is too long, at most 80 characters.')
    expect(field.value).toBe('Robin der Zweite')
  })

  it('renaming a board knows the limit, and a refusal keeps the dialog and what was typed', async () => {
    const { RenameDialog } = await import('./BoardsPage')
    const board = { id: 'b1', title: 'Ideen', space: 4 } as never
    let closed = false
    const { ApiError } = await import('../api/client')
    scene.patch = async () => Promise.reject(new ApiError(422, 'invalid_title'))
    await render(<RenameDialog board={board} onClose={() => (closed = true)} />)
    const field = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
    expect(field.maxLength).toBe(200)
    await act(async () => document.querySelector<HTMLFormElement>('[role="dialog"] form')!.requestSubmit())
    await settle()
    expect(closed).toBe(false)
    expect(field.value).toBe('Ideen')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(i18n.t('errors.invalid_title'))
  })
})

describe('the sign-in and invitation pages before the ways in are known', () => {
  function hold(): () => void {
    let release = () => undefined as void
    held = new Promise<void>((done) => (release = done))
    return release
  }

  it('the sign-in page shows no password form that the ways in turn off', async () => {
    const { LoginPage } = await import('./AuthPages')
    scene.me = null
    scene.status = 'signedOut'
    handler = (_m, path) => (path === '/api/auth/methods' ? { status: 200, body: { password: false, providers: [{ slug: 'sso', label: 'authentik' }] } } : undefined)
    const release = hold()
    await render(<LoginPage />, '/login')
    expect(box.querySelector('input[type="password"]')).toBeNull()
    expect(box.textContent).toBe('')
    release()
    await settle()
    expect(box.querySelector('input[type="password"]')).toBeNull()
    // The provider's button instead.
    expect(box.textContent).toContain('authentik')
  })

  it('the invitation waits for them too, and then shows only the way that is there', async () => {
    const { InvitePage } = await import('./AuthPages')
    scene.me = null
    scene.status = 'signedOut'
    handler = (_m, path) => {
      if (path.startsWith('/api/invite/')) return { status: 200, body: { space: null, role: null, by: 'Robin', min_password: 12, signed_in_as: null } }
      if (path === '/api/auth/methods') return { status: 200, body: { password: false, providers: [{ slug: 'sso', label: 'authentik' }] } }
      return undefined
    }
    const release = hold()
    await render(
      <Routes>
        <Route path="/invite/:token" element={<InvitePage />} />
      </Routes>,
      '/invite/abc',
    )
    expect(calls.some((call) => call.path.startsWith('/api/invite/'))).toBe(true)
    expect(box.querySelector('input[type="password"]')).toBeNull()
    expect(box.textContent).toBe('')
    release()
    await settle()
    expect(box.querySelector('input[type="password"]')).toBeNull()
    // Blueprint 04: "Continue with …" per active provider, the invitation along.
    expect(box.textContent).toContain('Continue with authentik')
  })
})

describe('the ways in fail or do not come: the pages fall back to the password', () => {
  async function page(which: 'login' | 'invite') {
    const { InvitePage, LoginPage } = await import('./AuthPages')
    scene.me = null
    scene.status = 'signedOut'
    if (which === 'login') return render(<LoginPage />, '/login')
    return render(
      <Routes>
        <Route path="/invite/:token" element={<InvitePage />} />
      </Routes>,
      '/invite/abc',
    )
  }
  const invitation = { status: 200, body: { space: null, role: null, by: 'Robin', min_password: 12, password: true, signed_in_as: null } }

  for (const which of ['login', 'invite'] as const) {
    it(`${which}: an answer of 500 shows the password form`, async () => {
      handler = (_m, path) => (path === '/api/auth/methods' ? { status: 500, body: { detail: { code: 'internal_error' } } } : path.startsWith('/api/invite/') ? invitation : undefined)
      await page(which)
      expect(box.querySelector('input[type="password"]')).not.toBeNull()
    })

    it(`${which}: an answer that hangs shows the password form after the wait, not an empty page for good`, async () => {
      const { WAYS_IN_WAIT_MS } = await import('./AuthPages')
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      try {
        handler = (_m, path) => (path.startsWith('/api/invite/') ? invitation : undefined)
        held = new Promise<void>(() => undefined)
        await page(which)
        expect(box.querySelector('input[type="password"]')).toBeNull()
        await act(async () => vi.advanceTimersByTime(WAYS_IN_WAIT_MS - 100))
        await settle()
        expect(box.querySelector('input[type="password"]')).toBeNull()
        await act(async () => vi.advanceTimersByTime(200))
        await settle()
        expect(box.querySelector('input[type="password"]')).not.toBeNull()
      } finally {
        vi.useRealTimers()
      }
    })
  }
})

describe('a refusal in the settings says the numbers it names (useAction)', () => {
  it('passes the server\'s values to the sentence, not "{{max_mb}}"', async () => {
    const { LimitsCard } = await import('./settings/GeneralCards')
    const { useServerSettings } = await import('./settings/ServerCards')
    function Files() {
      return <LimitsCard server={useServerSettings()} />
    }
    handler = (method, path) => {
      if (path === '/api/settings' && method === 'GET') return { status: 200, body: { upload_max_mb: 50, upload_ceiling_mb: 100, strip_location: true } }
      if (path === '/api/settings' && method === 'PUT') return { status: 413, body: { detail: { code: 'too_large', message: 'The request is too large.', max_mb: 16 } } }
      return undefined
    }
    await render(<Files />)
    const save = [...box.querySelectorAll('button')].find((b) => b.textContent === 'Save')!
    await act(async () => save.click())
    await settle()
    const alert = box.querySelector('[role="alert"]')
    expect(alert?.textContent).toBe(i18n.t('errors.too_large', { max_mb: 16 }))
    expect(alert?.textContent).toContain('16 MB')
    expect(alert?.textContent).not.toContain('{{')
  })

  it('a code of the page itself still reads as before', async () => {
    const { Outcome } = await import('./settings/Outcome')
    await render(<Outcome problem="network" />)
    expect(box.querySelector('[role="alert"]')?.textContent).toBe(i18n.t('errors.network'))
  })
})

describe('the tab names the board', () => {
  it('shows "title · nexcanvas" while a board is open', async () => {
    const { BoardPage } = await import('./BoardPage')
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    scene.spaces = [space(4, 'Studio')]
    scene.boards = [{ id: 'b1', title: 'Ideen', space: 4, created: 0, updated: 0, opened: 0, favorite: false, deleted: false, role: 'manage', picture: { items: [], lines: [] } }]
    document.title = 'nexcanvas'
    await render(
      <Routes>
        <Route path="/b/:id" element={<BoardPage />} />
      </Routes>,
      '/b/b1',
    )
    expect(document.title).toBe('Ideen · nexcanvas')
    // Loading the board page the first time takes seconds on a slow machine (once over 5 here, with a cold cache).
  }, 30_000)
})
