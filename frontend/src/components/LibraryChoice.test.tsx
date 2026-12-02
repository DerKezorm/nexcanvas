// @vitest-environment jsdom
/**
 * Shapes in the toolbar, per person (My account): every shipped package is one switch, the 17 packages of 0.13 among
 * them, each switched off and on alone and kept with the account's preferences.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Me, Preferences } from '../api/client'
import { BUILTIN } from '../board/library/builtin'
import { EXTRA_PACKAGES } from '../board/library/extraIds'
import i18n from '../i18n'
import { NexuiLanguage } from '../vendor/nexui'

const state = vi.hoisted(() => ({ me: null as Me | null, sent: [] as Partial<Preferences>[] }))

vi.mock('../state/auth', () => ({
  useAuth: () => ({
    me: state.me,
    setMe: (next: Me) => {
      state.me = next
    },
  }),
}))
vi.mock('../board/store', () => ({ useBoards: () => ({ spaces: [] }) }))
vi.mock('../board/library/icons', async (original) => ({ ...(await original<typeof import('../board/library/icons')>()), loadIconPackages: async () => [] }))
vi.mock('../api/client', async (original) => {
  const real = await original<typeof import('../api/client')>()
  return {
    ...real,
    api: async () => [],
    authApi: {
      ...real.authApi,
      preferences: async (change: Partial<Preferences>) => {
        state.sent.push(change)
        return { ...state.me!.preferences!, ...change }
      },
    },
  }
})

const { LibraryChoice } = await import('./LibraryChoice')

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  state.sent = []
  state.me = { id: 3, name: 'kim', display_name: 'Kim', role: 'member', preferences: { snap: true, dots: true, tool_back: true, start: 'boards', library_hidden: [] } } as unknown as Me
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(async () => {
  act(() => root.unmount())
  box.remove()
  await i18n.changeLanguage('en')
})

async function show() {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <NexuiLanguage language="de">
          <LibraryChoice me={state.me!} />
        </NexuiLanguage>
      </MemoryRouter>,
    ),
  )
}

const box_ = (id: string) => box.querySelector<HTMLInputElement>(`[data-package-choice="${id}"] input[type="checkbox"]`)!

describe('the shipped packages in My account', () => {
  it('are each a switch of their own, the new ones of 0.13 among them', async () => {
    await show()
    const shown = [...box.querySelectorAll('[data-package-choice]')].map((el) => el.getAttribute('data-package-choice'))
    for (const id of ['people', 'faces', 'animals', 'nature', 'food', 'travel', 'places', 'school', 'sport', 'health', 'office', 'tech', 'tools', 'arts', 'party', 'ui', 'infographic']) expect(shown).toContain(id)
    expect(shown.filter((id) => [...BUILTIN, ...EXTRA_PACKAGES].some((p) => p.id === id))).toHaveLength(26)
    expect(box_('animals').checked).toBe(true)
  })

  it('switch one new package off alone and on again', async () => {
    await show()
    await act(async () => box_('animals').click())
    expect(state.sent.at(-1)).toEqual({ library_hidden: ['animals'] })
    await show()
    expect(box_('animals').checked).toBe(false)
    expect(box_('food').checked).toBe(true)
    await act(async () => box_('animals').click())
    expect(state.sent.at(-1)).toEqual({ library_hidden: [] })
  })
})
