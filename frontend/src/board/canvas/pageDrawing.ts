/**
 * When the pages of PDFs are drawn. A page takes pixels only while it is on the screen or near it, and only a few are
 * drawn at once: a PDF with many pages laid out on the board would be too much for a tablet otherwise.
 *
 * A picture of the board (the export) shows pages far off the screen too: it asks for them, see `drawForPicture`.
 */
import { useEffect, useState, type RefObject } from 'react'

/** How far off the screen a page is drawn already, so that it is there when the board is moved. */
const AROUND = '50%'
/** How many pages are drawn at the same time. */
const AT_ONCE = 2

/** Whether an element is on the part of the board that is shown, or near it. True where the browser cannot tell. */
export function useNearScreen(element: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const target = element.current
    if (!target || typeof IntersectionObserver === 'undefined') return
    // Against the board, not the window: the board cuts off what lies outside it, so a margin of the window adds nothing.
    const observer = new IntersectionObserver((seen) => setNear(seen[seen.length - 1].isIntersecting), { root: target.closest('.nc-board'), rootMargin: AROUND })
    observer.observe(target)
    return () => observer.disconnect()
  }, [element])
  return near
}

const queue: (() => Promise<void>)[] = []
let running = 0

function next() {
  while (running < AT_ONCE && queue.length > 0) {
    const job = queue.shift()!
    running++
    const over = () => {
      running--
      next()
    }
    job().then(over, over)
  }
}

/** Runs a job when its turn comes. What comes back takes it out of the queue, if it still waits there. */
export function inTurn(job: () => Promise<void>): () => void {
  queue.push(job)
  next()
  return () => {
    const at = queue.indexOf(job)
    if (at >= 0) queue.splice(at, 1)
  }
}

/** What a picture asks of a page: to be drawn at this scale of the board, near the screen or not. */
export interface ForPicture {
  scale: number
  /** To be called when the page is drawn, or cannot be. */
  done: () => void
}

type Ask = (wanted: ForPicture | null) => void
/** The pages on the board now, each with its own way to be asked, and the picture that waits for it. */
interface Page {
  id: string
  picture: { done: () => void; stop: () => void } | null
}
const pages = new Map<Ask, Page>()

/** What a picture asks of the page with this id right now; null nearly always. */
export function usePicture(id: string): ForPicture | null {
  const [wanted, setWanted] = useState<ForPicture | null>(null)
  useEffect(() => {
    const page: Page = { id, picture: null }
    pages.set(setWanted, page)
    return () => {
      pages.delete(setWanted)
      // A page taken off the board meanwhile keeps no picture waiting.
      page.picture?.done()
      setWanted(null)
    }
  }, [id])
  return wanted
}

/** Draws pages for a picture at its scale and waits for them. What comes back lets them go again. Fails when another
 * picture asks for one of them before it is drawn. */
export async function drawForPicture(ids: Set<string>, scale: number): Promise<() => void> {
  const asked: { ask: Ask; picture: Page['picture'] }[] = []
  const letGo = () => {
    for (const { ask, picture } of asked) {
      const page = pages.get(ask)
      if (!page || page.picture !== picture) continue
      page.picture = null
      ask(null)
    }
  }
  const drawn = [...pages].flatMap(([ask, page]) => {
    if (!ids.has(page.id)) return []
    page.picture?.stop()
    return new Promise<void>((resolve, reject) => {
      page.picture = { done: resolve, stop: () => reject(new Error('another picture')) }
      asked.push({ ask, picture: page.picture })
      ask({ scale, done: resolve })
    })
  })
  try {
    await Promise.all(drawn)
  } catch (error) {
    letGo()
    throw error
  }
  return letGo
}
