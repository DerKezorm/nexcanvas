/**
 * The hint about a proxy nobody named, the operator's own dialog for the rights in a space of others,
 * an open page that asks after its session every five seconds, and the sentences for the new refusals.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import i18n from '../i18n'
import { errorText } from '../lib/errors'

type Answer = { status: number; body: unknown }
type Handler = (method: string, path: string, body: unknown) => Answer | undefined

let handler: Handler = () => undefined
const calls: { method: string; path: string; body: unknown }[] = []

const me = { value: { id: 1, name: 'robin', display_name: 'Robin', avatar: null, role: 'operator' } as Record<string, unknown> }

vi.mock('../state/auth', async (original) => {
  const real = await original<typeof import('../state/auth')>()
  return { ...real, useAuth: () => (mockedAuth ? { me: me.value, setMe: () => undefined, signOut: async () => undefined } : real.useAuth()) }
})
let mockedAuth = true

let root: Root
let box: HTMLDivElement

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  calls.length = 0
  mockedAuth = true
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({ method, path, body })
      const answer = handler(method, path, body) ?? { status: 404, body: { detail: { code: 'not_found' } } }
      return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } })
    }),
  )
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await Promise.resolve()
    })
  }
}

async function render(node: React.ReactNode, at = '/'): Promise<void> {
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>)
  })
  await settle()
}

// The proxy hint of 0.10.0 above the server's parts is a point of "Bereit fürs Internet?" under Server › Anmeldung now
// (module konten, `GET /api/server/sign-in/readiness`, checked by the module's contract tests in the backend).

describe("the operator's rights in a space of others (0.12.0, as nexlore)", () => {
  const members = (list: { id: number; name: string; role: string; blocked?: boolean }[]) => ({
    status: 200,
    body: { space: 'Attic', space_id: 9, count: list.length, role: 'manage', beyond: true,
      members: list.map((m) => ({ display_name: m.name.toUpperCase(), you: false, blocked: false, ...m })) },
  })

  it('opens only where the operator manages through its powers alone', async () => {
    const { actsBeyond } = await import('../components/SpaceShareDialog')
    expect(actsBeyond({ role: 'manage', own_role: null })).toBe(true)
    expect(actsBeyond({ role: 'manage', own_role: 'edit' })).toBe(true)
    expect(actsBeyond({ role: 'manage', own_role: 'manage' })).toBe(false)
    expect(actsBeyond({ role: 'edit', own_role: 'edit' })).toBe(false)
    // An answer without the field (a page of before against the server) keeps the module's dialog.
    expect(actsBeyond({ role: 'manage' })).toBe(false)
  })

  it('lists the members, changes a right, takes one out and adds one by name, all over the routes by name', async () => {
    const { OperatorRightsDialog } = await import('../components/OperatorRightsDialog')
    let list = [{ id: 2, name: 'anna', role: 'manage' }, { id: 3, name: 'ben', role: 'read', blocked: true }]
    handler = (method, path, body) => {
      if (path === '/api/spaces/9/members' && method === 'GET') return members(list)
      const who = path.match(/^\/api\/spaces\/9\/members\/(\w+)$/)?.[1]
      if (who && method === 'PUT') {
        const role = (body as { role: string }).role
        list = [...list.filter((m) => m.name !== who), { id: 4, name: who, role }]
        return { status: 200, body: { name: who, role } }
      }
      if (who && method === 'DELETE') {
        list = list.filter((m) => m.name !== who)
        // 204 in the server; the fake answers 200, a Response of 204 may carry no body.
        return { status: 200, body: {} }
      }
      return undefined
    }
    const changed = vi.fn()
    await render(<OperatorRightsDialog spaceId={9} name="Attic" onChange={changed} onClose={() => undefined} />)
    expect(box.ownerDocument.body.textContent).toContain(i18n.t('members.title', { space: 'Attic' }))
    expect(box.ownerDocument.body.textContent).toContain(i18n.t('members.resetOnly'))
    const doc = box.ownerDocument
    expect(doc.querySelector('[data-testid="operator-member-ben"]')!.textContent).toContain(i18n.t('members.blocked'))
    const select = doc.querySelector<HTMLSelectElement>('[data-testid="operator-role-anna"]')!
    await act(async () => {
      select.value = 'edit'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()
    expect(calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body])).toEqual([['/api/spaces/9/members/anna', { role: 'edit' }]])
    await act(async () => doc.querySelector<HTMLButtonElement>('[data-testid="operator-remove-ben"]')!.click())
    await settle()
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.path)).toEqual(['/api/spaces/9/members/ben'])
    expect(doc.querySelector('[data-testid="operator-member-ben"]')).toBeNull()
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('says the refusal of the server in its words (the last manager stays)', async () => {
    const { OperatorRightsDialog } = await import('../components/OperatorRightsDialog')
    handler = (method, path) => {
      if (path === '/api/spaces/9/members' && method === 'GET') return members([{ id: 2, name: 'anna', role: 'manage' }, { id: 3, name: 'ben', role: 'read' }])
      if (method === 'DELETE') return { status: 409, body: { detail: { code: 'last_manager' } } }
      return undefined
    }
    await render(<OperatorRightsDialog spaceId={9} name="Attic" onClose={() => undefined} />)
    await act(async () => box.ownerDocument.querySelector<HTMLButtonElement>('[data-testid="operator-remove-anna"]')!.click())
    await settle()
    expect(box.ownerDocument.body.textContent).toContain(errorText('last_manager'))
  })
})

describe('an open page asks after its session', () => {
  function Where() {
    const location = useLocation()
    return <span data-testid="where">{location.pathname + location.search}</span>
  }

  it('is on the sign-in within five seconds of its session ending, and the sign-in says why', async () => {
    mockedAuth = false
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { AuthProvider, SESSION_MS } = await import('../state/auth')
    const { default: App } = await import('../App')
    expect(SESSION_MS).toBe(5_000)
    let session = true
    handler = (_m, path) => {
      if (path === '/api/setup') return { status: 200, body: { needs_setup: false, signed_in: session } }
      if (path === '/api/auth/me')
        return session ? { status: 200, body: { ...me.value, id: 1, preferences: { start: 'boards' } } } : { status: 401, body: { detail: { code: 'sign_in_required' } } }
      if (path === '/api/auth/methods') return { status: 200, body: { password: true, providers: [] } }
      // The page behind the sign-in only has to stand; what it shows does not matter here.
      if (path.startsWith('/api/about')) return { status: 500, body: { detail: { code: 'internal_error' } } }
      if (path.startsWith('/api/')) return { status: 200, body: [] }
      return undefined
    }
    await render(
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Where />} />
          <Route path="/settings/about" element={<Where />} />
        </Routes>
        <App />
      </AuthProvider>,
      '/settings/about',
    )
    const asked = () => calls.filter((c) => c.path === '/api/auth/me').length
    const before = asked()
    expect(before).toBeGreaterThan(0)
    // Blocked or signed out everywhere elsewhere: nothing here knows yet.
    session = false
    await act(async () => {
      vi.advanceTimersByTime(4_999)
    })
    await settle()
    expect(asked()).toBe(before)
    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    await settle()
    expect(asked()).toBe(before + 1)
    expect(box.querySelector('[data-testid="where"]')?.textContent).toBe('/login?ended=1&next=%2Fsettings%2Fabout')
    // Loading the whole app the first time takes seconds on a slow machine; the clock of the test stands still.
  }, 30_000)

  let visible = 'visible'
  function shown(state: 'visible' | 'hidden'): void {
    visible = state
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visible })
  }

  async function provider(at: string, signedIn: boolean): Promise<{ asked: () => number }> {
    mockedAuth = false
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { AuthProvider, useAuth } = await import('../state/auth')
    function State() {
      const auth = useAuth()
      return (
        <>
          <span data-testid="state">{`${auth.status} ended=${auth.ended}`}</span>
          <button type="button" onClick={() => void auth.signOut()}>
            out
          </button>
        </>
      )
    }
    handler = (_m, path) => {
      if (path === '/api/setup') return { status: 200, body: { needs_setup: false, signed_in: signedIn } }
      if (path === '/api/auth/me') return { status: 200, body: { ...me.value, id: 1 } }
      if (path === '/api/auth/logout') return { status: 204, body: null }
      return undefined
    }
    await render(
      <AuthProvider>
        <Routes>
          <Route path="*" element={<State />} />
        </Routes>
      </AuthProvider>,
      at,
    )
    return { asked: () => calls.filter((c) => c.path === '/api/auth/me').length }
  }

  async function wait(ms: number): Promise<void> {
    await act(async () => {
      vi.advanceTimersByTime(ms)
    })
    await settle()
  }

  afterEach(() => shown('visible'))

  it('asks nothing while signed out', async () => {
    const { asked } = await provider('/login', false)
    await wait(30_000)
    expect(asked()).toBe(0)
  })

  it('asks nothing in a hidden tab, and once at once when it shows again', async () => {
    const { asked } = await provider('/about', true)
    const before = asked()
    shown('hidden')
    await wait(30_000)
    expect(asked()).toBe(before)
    shown('visible')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await settle()
    expect(asked()).toBe(before + 1)
  })

  it('asks nothing on a public page, signed in or not', async () => {
    const { asked } = await provider('/s/abcdefgh', true)
    const before = asked()
    await wait(30_000)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await settle()
    expect(asked()).toBe(before)
  })

  it('says nothing ended after signing out here, also when a request ends meanwhile', async () => {
    const { SIGNED_OUT_EVENT } = await import('../api/client')
    await provider('/about', true)
    const state = () => box.querySelector('[data-testid="state"]')?.textContent
    expect(state()).toBe('signedIn ended=false')
    // Ended elsewhere: said.
    await act(async () => {
      window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
    })
    expect(state()).toBe('signedOut ended=true')
    // Signing out here puts it away, and a request that finds the session gone while signing out does not say it.
    const inner = handler
    handler = (method, path, body) => {
      if (path === '/api/auth/logout') window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
      return inner(method, path, body)
    }
    await act(async () => box.querySelector('button')!.click())
    await settle()
    expect(state()).toBe('signedOut ended=false')
  })
})

describe('the sentences for the new refusals', () => {
  it.each([
    ['account_blocked', 'Dieses Konto ist gesperrt. Wende dich an den Betreiber.', 'This account is blocked. Ask the operator.'],
    ['password_unchanged', 'Das neue Passwort ist dasselbe wie das bisherige. Nimm ein anderes.', 'The new password is the same as the current one. Choose another.'],
    ['invalid_characters', 'Der Text enthält Steuerzeichen, die man nicht sieht. Tipp ihn neu ein, statt ihn einzufügen.', 'The text contains control characters you cannot see. Type it anew instead of pasting it.'],
    ['too_many_pixels', 'Das Bild hat mehr Pixel, als nexcanvas annimmt (höchstens 50 Millionen).', 'This picture has more pixels than nexcanvas accepts (50 million at most).'],
  ])('%s', async (code, german, english) => {
    const language = i18n.language
    try {
      await i18n.changeLanguage('de')
      expect(errorText(code, { max_million: 50 })).toBe(german)
      await i18n.changeLanguage('en')
      expect(errorText(code, { max_million: 50 })).toBe(english)
    } finally {
      await i18n.changeLanguage(language)
    }
  })
})
