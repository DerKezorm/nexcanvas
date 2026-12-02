// A space shared with one (0.11.0, module teilen): the notice under "New for you" says who shared which space with
// which right, and "Leave" ends the share on the server, takes the notice away and loads the spaces again.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import i18n from '../i18n'
import type { Notice } from '../lib/notices'
import { NoticeList } from './Notices'

const refresh = vi.fn(async () => undefined)
vi.mock('../state/auth', () => ({ useAuth: () => ({ me: { id: 2, name: 'kim' } }) }))
vi.mock('../board/store', () => ({ useBoards: () => ({ refresh }) }))

let root: Root
let box: HTMLDivElement
let calls: { path: string; method: string }[]

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  calls = []
  refresh.mockClear()
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ path: new URL(String(input), window.location.origin).pathname, method: init?.method ?? 'GET' })
    return new Response(JSON.stringify({ space: 'Ideen' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
})

const shared: Notice = { id: 7, kind: 'shared', space: 'Ideen', role: 'edit', actor: 'robin', subject: '', created_at: '' }

describe('a space shared with one', () => {
  it('names who shared it with which right and leaves it with one click', async () => {
    await act(async () => root.render(<NoticeList notices={[shared]} />))
    expect(box.textContent).toContain('robin hat „Ideen“ mit dir geteilt (Bearbeiten)')
    expect(box.textContent).not.toContain('Annehmen')
    await act(async () => box.querySelector<HTMLButtonElement>('[data-testid="notice-leave"]')!.click())
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(calls).toEqual([{ path: '/api/notices/7/leave', method: 'POST' }])
    expect(refresh).toHaveBeenCalled()
  })
})
