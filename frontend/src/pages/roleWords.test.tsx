/**
 * The account's role in the settings (the name under the picture in the side bar, the line "Rolle" in the profile) in
 * words, for both roles of an account, never the key: nexcanvas' `roles` held the rights in a space only (read, write,
 * manage), so the page showed "roles.operator". Also the pages after a link for a new password (done, not valid,
 * expired) say their words, not their keys.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import i18n from '../i18n'

const scene = vi.hoisted(() => ({
  me: null as Record<string, unknown> | null,
}))

vi.mock('../state/auth', async (original) => ({
  ...(await original<typeof import('../state/auth')>()),
  useAuth: () => ({ me: scene.me, status: 'signedIn', setMe: () => undefined, refresh: async () => undefined, signOut: async () => undefined }),
}))
vi.mock('../lib/notices', async (original) => ({ ...(await original<typeof import('../lib/notices')>()), useNotices: () => [] }))

let root: Root
let box: HTMLDivElement

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.startsWith('/api/reset/')) return new Response(JSON.stringify({ detail: { code: 'reset_expired' } }), { status: 410, headers: { 'Content-Type': 'application/json' } })
      return new Response(JSON.stringify({ detail: { code: 'not_found' } }), { status: 404, headers: { 'Content-Type': 'application/json' } })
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
})

async function render(node: React.ReactNode, at: string): Promise<void> {
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>)
  })
  for (let i = 0; i < 6; i++) await act(async () => await Promise.resolve())
}

const WORDS: Record<string, Record<string, string>> = {
  en: { operator: 'Operator', member: 'Member' },
  de: { operator: 'Betreiber', member: 'Mitglied' },
}

describe('the role of an account', () => {
  for (const language of ['en', 'de']) {
    for (const role of ['operator', 'member']) {
      it(`${language}: ${role} reads as a word in the side bar and in the profile`, async () => {
        await i18n.changeLanguage(language)
        scene.me = { id: 1, name: 'robin', display_name: 'Robin', avatar: null, role, sign_in: 'password', mail: true, email: 'robin@example.com' }
        const { SettingsPage } = await import('./SettingsPage')
        await render(
          <Routes>
            <Route path="settings/:tab" element={<SettingsPage />} />
          </Routes>,
          '/settings/profile',
        )
        const text = box.textContent ?? ''
        expect(text).not.toContain('roles.')
        expect(text).toContain(WORDS[language][role])
        const line = box.querySelector('[data-testid="profile-role"]')?.textContent ?? ''
        expect(line.endsWith(WORDS[language][role])).toBe(true)
      })
    }
  }
})

describe('the page of a link for a new password', () => {
  it('says that the link expired, in words', async () => {
    await i18n.changeLanguage('en')
    const { ResetPage } = await import('./AuthPages')
    await render(
      <Routes>
        <Route path="reset/:token" element={<ResetPage />} />
      </Routes>,
      '/reset/abc',
    )
    const text = box.textContent ?? ''
    expect(text).not.toContain('auth.reset.')
    expect(text).toContain('Link expired')
  })
})
