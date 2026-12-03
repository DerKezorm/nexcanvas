/**
 * Cards from nexfolk and nexnotes on a board (module verbinden 0.4.0; plan "Entwurf nexcanvas und nexnotes verbinden"):
 * N2 a card gone there keeps what it showed and says so; N3 a card from nexnotes is not written on the board, and "Lösen"
 * makes it a note of the board without origin; the fields of a contact are chosen before it goes on the board; F4 a card
 * without the way into the partner (a page for guests) shows no link.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

import { partnersApi, type FoundCard, type FoundNote, type TakenCard } from '../connect/partners'
import i18n from '../i18n'
import { ContextBar, type ContextActions } from './canvas/ContextBar'
import { ItemView } from './canvas/ItemView'
import { ContactPicker } from './canvas/PartnerPickers'
import { rollCard, wheelOver, wheelPixels } from './gestures'
import { contactItem, loosen, noteItems, outOfReach, refreshed } from './partnerCards'
import type { ContactItem, Item, NoteCardItem } from './types'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const note: FoundNote = {
  id: 'n1',
  title: 'Shopping',
  text: 'Milk\nBread',
  checklist: [{ text: 'Eggs', checked: true }, { text: 'Tea', checked: false }],
  folder: { name: 'Home', symbol: 'house', color: '#d9a21b' },
  updated: Date.now() - 3 * 86_400_000,
  open: 'https://notes.example.com/note/n1',
}
const card: NoteCardItem = noteItems([note], { x: 0, y: 0 }, () => 'card0001', 1000)[0]
const taken: TakenCard = {
  id: 'c1', name: 'Robin Example', company: 'Example Ltd', phones: [], emails: [], tag: 'tag-1',
  open: 'https://folk.example.com/?k=c1', fields: ['photo', 'name', 'company'], photo: { id: 'photo0001', width: 512, height: 512 },
}
const noop = () => {}
const html = (item: Item, editing = false) => renderToStaticMarkup(<ItemView item={item} editing={editing} onDone={noop} onMeasure={noop} />)

let root: Root
let host: HTMLElement

beforeEach(async () => {
  await i18n.changeLanguage('en')
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

describe('a card from nexnotes (N3)', () => {
  it('carries its origin, and nothing on the board writes in it: no editor, even when asked to edit', () => {
    expect(card).toMatchObject({ kind: 'notecard', title: 'Shopping', body: 'Milk\nBread', origin: { partner: 'nexnotes', id: 'n1', read: 1000 } })
    const shown = html(card, true)
    expect(shown).toContain('Shopping')
    expect(shown).not.toContain('nc-editor')
    expect(shown).not.toContain('contenteditable')
    // The checklist only shows: no box to tick.
    expect(shown).not.toContain('type="checkbox"')
    expect(shown).toContain('data-checked="true"')
  })

  it('becomes a note of the board with "Lösen": same place, its words, no origin, never read again', () => {
    const loose = loosen({ ...card, group: 'g1', z: 4 })
    expect(loose).toEqual({ id: 'card0001', kind: 'note', x: card.x, y: card.y, w: card.w, h: card.h, z: 4, group: 'g1', color: 'yellow', text: 'Shopping\nMilk\nBread\n☑ Eggs\n☐ Tea' })
    expect('origin' in loose).toBe(false)
  })

  it('offers "Lösen" and the way into nexnotes in the bar, a note of the board offers neither', async () => {
    const asked: string[] = []
    const actions = new Proxy({} as ContextActions, {
      get: (_, key) => (key === 'mayRefresh' ? () => true : () => asked.push(String(key))),
    })
    await act(async () => root.render(<ContextBar items={[card]} lines={[]} at={{ x: 300, y: 200 }} actions={actions} />))
    const loosenButton = [...host.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Detach'))
    expect(loosenButton).toBeTruthy()
    expect(host.querySelector('[data-testid="card-open"]')?.getAttribute('href')).toBe(note.open)
    await act(async () => loosenButton!.click())
    expect(asked).toContain('loosen')
    await act(async () => root.render(<ContextBar items={[loosen(card)]} lines={[]} at={{ x: 300, y: 200 }} actions={actions} />))
    expect([...host.querySelectorAll('button')].some((b) => b.getAttribute('aria-label')?.startsWith('Detach'))).toBe(false)
    expect(host.querySelector('[data-testid="card-open"]')).toBeNull()
  })

  it('shows "Auffrischen" only to whoever has an own connection (F1)', async () => {
    const actions = (may: boolean) => new Proxy({} as ContextActions, { get: (_, key) => (key === 'mayRefresh' ? () => may : () => undefined) })
    await act(async () => root.render(<ContextBar items={[card]} lines={[]} at={{ x: 0, y: 0 }} actions={actions(false)} />))
    expect(host.querySelector('button[aria-label="Refresh"]')).toBeNull()
    await act(async () => root.render(<ContextBar items={[card]} lines={[]} at={{ x: 0, y: 0 }} actions={actions(true)} />))
    expect(host.querySelector('button[aria-label="Refresh"]')).not.toBeNull()
  })
})

describe('a long card (Befund Live-Test 1)', () => {
  const long: NoteCardItem = { ...card, body: Array.from({ length: 40 }, (_, n) => `Line ${n + 1}`).join('\n') }

  /** The card on a board, its words `inner` high in a window `outer` high, rolled down by `top`. */
  async function shown(item: Item, inner: number, outer: number, top = 0) {
    const board = document.createElement('div')
    host.appendChild(board)
    const inside = createRoot(board)
    await act(async () => inside.render(<ItemView item={item} editing={false} onDone={noop} onMeasure={noop} />))
    const words = board.querySelector<HTMLElement>('[data-card-scroll]')!
    Object.defineProperty(words, 'scrollHeight', { configurable: true, value: inner })
    Object.defineProperty(words, 'clientHeight', { configurable: true, value: outer })
    words.scrollTop = top
    await act(async () => words.dispatchEvent(new Event('scroll')))
    return { board, words, more: () => board.querySelector('[data-card-more]') !== null, done: () => act(async () => inside.unmount()) }
  }

  it('rolls its words and its checklist, never its title, and over the card the wheel never moves the board', async () => {
    const view = await shown(long, 800, 200)
    expect(view.words.textContent).toContain('Line 40')
    expect(view.words.textContent).toContain('Tea')
    expect(view.words.textContent).not.toContain('Shopping')
    expect(view.words.style.overflowY).toBe('auto')
    expect(view.words.style.overscrollBehavior).toBe('contain')
    const line = view.words.firstElementChild!
    expect(wheelOver(line, view.board, 100)).toBe('scroll')
    // At the top, upwards: nothing moves, the board neither.
    expect(wheelOver(line, view.board, -100)).toBe('end')
    // Sideways neither (Befund Live-Test 2: note and board rolled together).
    expect(wheelOver(line, view.board, 0)).toBe('end')
    await view.done()
  })

  it('keeps the wheel at the end of its words, and over its title rolls the words', async () => {
    const view = await shown(long, 800, 200, 600)
    expect(wheelOver(view.words.firstElementChild, view.board, 100)).toBe('end')
    expect(wheelOver(view.words.firstElementChild, view.board, -100)).toBe('scroll')
    const title = view.board.querySelector('[data-partner-card]')!.firstElementChild!
    expect(view.words.contains(title)).toBe(false)
    expect(wheelOver(title, view.board, -100)).toBe('end')
    rollCard(title, view.board, -100)
    expect(view.words.scrollTop).toBe(500)
    // Over the words themselves the browser rolls them; rollCard leaves them be.
    rollCard(view.words.firstElementChild, view.board, -100)
    expect(view.words.scrollTop).toBe(500)
    await view.done()
  })

  it('a card whose words all fit lets the board move', async () => {
    const view = await shown(card, 120, 200)
    const title = view.board.querySelector('[data-partner-card]')!.firstElementChild!
    expect(wheelOver(view.words.firstElementChild, view.board, 100)).toBe('board')
    expect(wheelOver(title, view.board, 100)).toBe('board')
    await view.done()
  })

  it('fades at the bottom while more comes, and not at the end or when all fits', async () => {
    const top = await shown(long, 800, 200)
    expect(top.more()).toBe(true)
    top.words.scrollTop = 600
    await act(async () => top.words.dispatchEvent(new Event('scroll')))
    expect(top.more()).toBe(false)
    await top.done()
    const short = await shown(card, 120, 200)
    expect(short.more()).toBe(false)
    await short.done()
  })

  it('a contact with many numbers rolls the same way', async () => {
    const many: ContactItem = { ...contactItem(taken, { x: 0, y: 0 }, 'card0002', 1000), phones: Array.from({ length: 12 }, (_, n) => `+49 30 ${n}`) }
    const view = await shown(many, 500, 120)
    expect(view.words.textContent).toContain('+49 30 11')
    expect(view.more()).toBe(true)
    expect(wheelOver(view.words.firstElementChild, view.board, 100)).toBe('scroll')
    await view.done()
  })
})

describe('wheelPixels', () => {
  it('counts lines and pages in pixels', () => {
    expect(wheelPixels({ deltaY: 3, deltaMode: 0 }, 500)).toBe(3)
    expect(wheelPixels({ deltaY: 3, deltaMode: 1 }, 500)).toBe(48)
    expect(wheelPixels({ deltaY: 1, deltaMode: 2 }, 500)).toBe(500)
  })
})

describe('reading a card again (N2)', () => {
  it('keeps what it showed and says so when it is gone there, or the partner is out of reach', () => {
    const gone = refreshed(card, null, 2000)
    expect(gone).toMatchObject({ title: 'Shopping', body: 'Milk\nBread', origin: { state: 'gone', read: 1000 } })
    expect(html(gone)).toContain('No longer in nexnotes')
    // Gone there: no way into nexnotes any more, it would lead nowhere.
    expect(html({ ...gone, origin: { ...gone.origin, open: '/n/1' } })).not.toContain('data-testid="partner-open"')
    expect(html({ ...gone, origin: { ...gone.origin, open: '/n/1', state: 'unreachable' } })).toContain('data-testid="partner-open"')
    expect(outOfReach(card).origin.state).toBe('unreachable')
    const now = refreshed(gone, { ...note, title: 'Shopping list', checklist: [] }, 3000)
    expect(now).toMatchObject({ title: 'Shopping list', origin: { read: 3000 } })
    expect(now.origin.state).toBeUndefined()
    expect(now.checklist).toBeUndefined()
  })

  it('takes a new photo of a contact only when nexfolk names one, and drops it when nexfolk has none', () => {
    const contact = contactItem(taken, { x: 0, y: 0 }, 'cont0001', 1000)
    expect(contact).toMatchObject({ media: 'photo0001', origin: { tag: 'tag-1' } })
    expect(refreshed(contact, { ...taken, photo: null, photo_changed: false }, 2000).media).toBe('photo0001')
    expect(refreshed(contact, { ...taken, photo: { id: 'photo0002', width: 1, height: 1 }, tag: 'tag-2', photo_changed: true }, 2000)).toMatchObject({ media: 'photo0002', origin: { tag: 'tag-2' } })
    expect(refreshed(contact, { ...taken, photo: null, tag: null, photo_changed: true }, 2000).media).toBeUndefined()
  })
})

describe('the way into the partner (F4)', () => {
  it('stands on a card that has it and never on one without (a page for guests)', () => {
    const contact: ContactItem = contactItem(taken, { x: 0, y: 0 }, 'cont0001', 1000)
    expect(html(contact)).toContain('href="https://folk.example.com/?k=c1"')
    expect(html(card)).toContain(`href="${note.open}"`)
    for (const guest of [{ ...contact, origin: { ...contact.origin, open: undefined } }, { ...card, origin: { ...card.origin, open: undefined } }] as Item[]) {
      const shown = html(guest)
      expect(shown).not.toContain('data-testid="partner-open"')
      expect(shown).not.toContain('example.com')
    }
  })
})

describe('a contact goes on the board with the fields chosen', () => {
  const found: FoundCard = { id: 'c1', name: 'Robin Example', company: 'Example Ltd', phones: ['+49 30 000000'], emails: ['robin@example.com'], photo: 'tag-1', open: null }

  async function pick(): Promise<string[][]> {
    const taken: string[][] = []
    vi.spyOn(partnersApi, 'searchCards').mockResolvedValue({ cards: [found], more: false })
    await act(async () => root.render(<ContactPicker onTake={async (_, fields) => void taken.push(fields)} onClose={noop} />))
    const input = host.ownerDocument.querySelector<HTMLInputElement>('[data-testid="contact-search"] input, input[data-testid="contact-search"]')!
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      set.call(input, 'robin')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 300)))
    await act(async () => host.ownerDocument.querySelector<HTMLButtonElement>('[data-testid="contact-c1"]')!.click())
    return taken
  }

  const box = (field: string) => host.ownerDocument.querySelector<HTMLInputElement>(`[data-testid="contact-field-${field}"]`)!
  const put = async () => act(async () => host.ownerDocument.querySelector<HTMLButtonElement>('[data-testid="contact-put"]')!.click())

  it('photo, name and company unless chosen otherwise: telephone and mail stay off a shared board', async () => {
    const taken = await pick()
    expect(['photo', 'name', 'company', 'phones', 'emails'].map((field) => box(field).checked)).toEqual([true, true, true, false, false])
    await put()
    expect(taken).toEqual([['photo', 'name', 'company']])
  })

  it('takes telephone and mail when ticked, and leaves out what was unticked', async () => {
    const taken = await pick()
    await act(async () => box('phones').click())
    await act(async () => box('emails').click())
    await act(async () => box('photo').click())
    await put()
    expect(taken).toEqual([['name', 'company', 'phones', 'emails']])
  })
})
