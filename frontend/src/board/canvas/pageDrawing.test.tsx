/** Only the pages of PDFs near the screen are drawn, a few at a time; a picture of the board gets the others too. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { BoardZoom, PdfPage } from './PdfPage'
import { drawForPicture, inTurn } from './pageDrawing'
import type { FileItem } from '../types'

const drawn: { page: number; width: number }[] = []
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 9,
      getPage: (page: number) =>
        Promise.resolve({
          getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
          render: ({ viewport }: { viewport: { width: number } }) => {
            drawn.push({ page, width: viewport.width })
            return { promise: Promise.resolve(), cancel: () => undefined }
          },
          cleanup: () => undefined,
        }),
    }),
  }),
}))
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '' }))

let watchers: { target: Element; root: unknown; tell: (near: boolean) => void }[] = []
class Watcher {
  private readonly told: (seen: { isIntersecting: boolean }[]) => void
  private readonly root: unknown
  constructor(told: (seen: { isIntersecting: boolean }[]) => void, options: { root: unknown }) {
    this.told = told
    this.root = options.root
  }
  observe(target: Element) {
    watchers.push({ target, root: this.root, tell: (near) => this.told([{ isIntersecting: near }]) })
  }
  disconnect() {}
}

let root: Root
let box: HTMLDivElement
const pdf = (page: number): FileItem => ({ id: 'pdf' + page, kind: 'file', x: 0, y: 0, w: 300, h: 400, media: 'abcdefgh12', name: 'Pages.pdf', ext: 'pdf', sizeLabel: '1 MB', pages: 9, page })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))
const show = async (zoom = 1) => {
  act(() =>
    root.render(
      <BoardZoom.Provider value={zoom}>
        <div className="nc-board">
          <PdfPage item={pdf(1)} />
          <PdfPage item={pdf(2)} />
        </div>
      </BoardZoom.Provider>,
    ),
  )
  await settle()
}
const canvases = () => [...box.querySelectorAll('canvas')]

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  drawn.length = 0
  watchers = []
  vi.stubGlobal('IntersectionObserver', Watcher)
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(new Uint8Array([1]))))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: () => undefined } as never)
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the pages of a PDF on the board', () => {
  it('are drawn only near the part of the board that is shown', async () => {
    await show()
    expect(drawn).toEqual([])
    expect(watchers.map((w) => w.root)).toEqual([box.querySelector('.nc-board'), box.querySelector('.nc-board')])
    act(() => watchers[0].tell(true))
    await settle()
    expect(drawn).toEqual([{ page: 1, width: 300 }])
    expect(canvases()[0].width).toBe(300)
  })

  it('give their pixels back when they are far off again', async () => {
    await show()
    act(() => watchers[0].tell(true))
    await settle()
    act(() => watchers[0].tell(false))
    await settle()
    expect(canvases()[0].width).toBe(0)
  })

  it('take fewer pixels when the board is zoomed out', async () => {
    await show(0.25)
    act(() => watchers[0].tell(true))
    await settle()
    expect(drawn).toEqual([{ page: 1, width: 75 }])
  })

  it('are drawn for a picture wherever they are, and let go after it', async () => {
    await show()
    let asked: Promise<() => void>
    act(() => void (asked = drawForPicture(new Set(['pdf2']), 2)))
    await settle()
    const letGo = await asked!
    expect(drawn).toEqual([{ page: 2, width: 600 }])
    expect(canvases().map((c) => c.width)).not.toContain(300)
    expect(canvases()[1].width).toBe(600)
    act(() => letGo())
    await settle()
    expect(canvases()[1].width).toBe(0)
  })

  it('keep no picture waiting when they are taken off the board', async () => {
    await show()
    let asked: Promise<() => void>
    act(() => {
      asked = drawForPicture(new Set(['pdf2']), 2)
      root.render(null)
    })
    await expect(asked!).resolves.toBeTypeOf('function')
  })

  it('end a picture that still waits when another one asks for them', async () => {
    await show()
    let first: Promise<() => void>
    let second: Promise<() => void>
    act(() => {
      first = drawForPicture(new Set(['pdf1', 'pdf2']), 1)
      first.catch(() => undefined)
      second = drawForPicture(new Set(['pdf2']), 2)
    })
    await settle()
    await expect(first!).rejects.toThrow()
    const letGo = await second!
    expect(canvases().map((c) => c.width)).toEqual([0, 600])
    act(() => letGo())
  })

  it('are drawn near the screen where the browser cannot tell', async () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    await show()
    expect(drawn.map((d) => d.page)).toEqual([1, 2])
  })
})

describe('drawing in turn', () => {
  it('draws two at once, and leaves out who went before their turn', async () => {
    const started: number[] = []
    const ends: (() => void)[] = []
    const job = (n: number) => () => {
      started.push(n)
      return new Promise<void>((resolve) => ends.push(resolve))
    }
    inTurn(job(1))
    inTurn(job(2))
    const leave = inTurn(job(3))
    inTurn(job(4))
    expect(started).toEqual([1, 2])
    leave()
    ends[0]()
    await Promise.resolve()
    expect(started).toEqual([1, 2, 4])
    ends.forEach((end) => end())
  })
})
