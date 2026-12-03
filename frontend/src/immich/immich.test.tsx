/**
 * "Aus Immich" on a board: offered under the button "Aus anderen Apps" only while the account's own Immich is
 * connected; what is chosen is taken one after the other and lies like an upload, one alone around the point (into an
 * empty outline, too), several in a grid of up to four in a row.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import type { MediaInfo } from '../api/client'
import { Toolbar, type ToolState } from '../board/canvas/Toolbar'
import { GRID_CELL } from '../board/grid'
import { SPREAD_GAP } from '../board/spread'
import i18n from '../i18n'
import type { ImmichAsset, ImmichState } from '../vendor/neximmich'
import { forgetImmich } from './api'
import { takeAll, type Placing } from './take'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let host: HTMLElement
let answer: Partial<ImmichState>

function state(change: Partial<ImmichState>): ImmichState {
  return {
    state: 'connected',
    reason: null,
    problem: null,
    missing: [],
    address: 'https://photos.example.com',
    keys_page: 'https://photos.example.com/user-settings?isOpen=api-keys',
    needed: ['asset.read'],
    optional: [],
    account: { name: 'Robin', email: '' },
    version: '1.140.1',
    since: null,
    ok_at: null,
    stale_since: null,
    picker: { accepts: ['image', 'video'], limit: 50 * 1024 * 1024, forms: ['original'], albums: true, people: false },
    ...change,
  }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  answer = {}
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      const body = path.startsWith('/api/immich') ? state(answer) : {}
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }),
  )
  forgetImmich()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  forgetImmich()
  vi.unstubAllGlobals()
})

const TOOLS: ToolState = { tool: 'select', shape: 'round', note: 'yellow', pen: 'auto', penSize: 3 }

async function showTools(onImmich: () => void): Promise<void> {
  await act(async () =>
    root.render(<Toolbar state={TOOLS} set={() => {}} onUpload={() => {}} onLink={() => {}} onCamera={() => {}} onTimer={() => {}} onImmich={onImmich} />),
  )
  for (let n = 0; n < 4; n++) await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
}

const appsButton = () => host.querySelector('[data-testid="tool-apps"]') as HTMLElement | null
const immichButton = () => host.querySelector('[data-testid="tool-immich"]') as HTMLElement | null

describe('"Aus Immich" under "Aus anderen Apps"', () => {
  it('is there while the own Immich is connected and opens the dialog', async () => {
    const opened = vi.fn()
    await showTools(opened)
    await act(async () => appsButton()!.click())
    expect(immichButton()?.textContent).toBe('From Immich')
    await act(async () => immichButton()!.click())
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['not connected', { state: 'none', account: null }],
    ['switched off for the account', { state: 'off', reason: 'account' }],
    ['not reachable', { state: 'unreachable' }],
    ['without an address', { state: 'no_address' }],
  ] as const)('is missing while Immich is %s, and so is the button with nothing else connected', async (_name, change) => {
    answer = change as Partial<ImmichState>
    await showTools(() => {})
    expect(appsButton()).toBeNull()
    expect(immichButton()).toBeNull()
    await act(async () => (host.querySelector('button[aria-label="Photo, file or link"]') as HTMLElement).click())
    expect(host.textContent).toContain('Upload photo or file')
    expect(immichButton()).toBeNull()
  })
})

function asset(n: number): ImmichAsset {
  return { id: `0b7d7c84-4c4e-4f3c-9a0e-8d0f7b1c2a${String(n).padStart(2, '0')}`, kind: 'image', taken_at: '2026-11-20T10:00:00+00:00', duration_ms: null, size: 1000, name: `IMG_${n}.JPG` }
}

function stored(id: string): MediaInfo {
  return { id, name: `${id}.jpg`, kind: 'jpeg', mime: 'image/jpeg', size: 1000, width: 800, height: 600, pages: 0, removed: [], known: false }
}

describe('what is taken from Immich onto a board', () => {
  const at = { x: 1000, y: 500 }
  const STEP = GRID_CELL + SPREAD_GAP

  it('takes one after the other, in the order chosen', async () => {
    const log: string[] = []
    const take = async (chosen: ImmichAsset) => {
      log.push(`start ${chosen.name}`)
      await new Promise((resolve) => setTimeout(resolve, 0))
      log.push(`end ${chosen.name}`)
      return stored(chosen.id)
    }
    await takeAll([asset(1), asset(2), asset(3)], at, take, () => {})
    expect(log).toEqual(['start IMG_1.JPG', 'end IMG_1.JPG', 'start IMG_2.JPG', 'end IMG_2.JPG', 'start IMG_3.JPG', 'end IMG_3.JPG'])
  })

  it('puts one alone around the point like an upload, into the empty outline there when there is one', async () => {
    const places: Placing[] = []
    await takeAll([asset(1)], at, async (chosen) => stored(chosen.id), (_stored, where) => places.push(where))
    await takeAll([asset(2)], at, async (chosen) => stored(chosen.id), (_stored, where) => places.push(where), true)
    expect(places).toEqual([{ spot: at }, { slot: true, spot: at }])
  })

  it('lays several out in a grid of up to four in a row around the point, never into the outline', async () => {
    const places: Placing[] = []
    const result = await takeAll([1, 2, 3, 4, 5, 6].map(asset), at, async (chosen) => stored(chosen.id), (_stored, where) => places.push(where), true)
    expect(result).toEqual({ placed: 6, failed: null })
    expect(places.every((where) => !where.slot && where.cell?.w === GRID_CELL)).toBe(true)
    const first = places[0]!.cell!
    expect(places.map((where) => [where.cell!.x - first.x, where.cell!.y - first.y])).toEqual([
      [0, 0], [STEP, 0], [2 * STEP, 0], [3 * STEP, 0],
      [0, STEP], [STEP, STEP],
    ])
    expect(first.x + (4 * STEP - SPREAD_GAP) / 2).toBe(at.x)
  })

  it('leaves no hole for one that was refused and says what went wrong', async () => {
    const places: Placing[] = []
    const refusal = { code: 'too_large' }
    const result = await takeAll(
      [1, 2, 3].map(asset),
      at,
      async (chosen) => {
        if (chosen.name === 'IMG_2.JPG') throw refusal
        return stored(chosen.id)
      },
      (_stored, where) => places.push(where),
    )
    expect(result).toEqual({ placed: 2, failed: refusal })
    expect(places.map((where) => where.cell!.x - places[0]!.cell!.x)).toEqual([0, STEP])
  })

  it('puts nothing on the board when nothing came', async () => {
    const place = vi.fn()
    const result = await takeAll([asset(1)], at, async () => Promise.reject(new Error('gone')), place)
    expect(result.placed).toBe(0)
    expect(place).not.toHaveBeenCalled()
  })
})
