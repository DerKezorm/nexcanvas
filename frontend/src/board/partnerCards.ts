/**
 * Cards from nexfolk and nexnotes on a board (module verbinden 0.4.0; plan "Entwurf nexcanvas und nexnotes verbinden"):
 * what the server answered turned into items, read again, and loosened. Pure functions; the board page commits them.
 *
 * - N1: a card is a copy with its origin; nothing here asks a partner (that is `connect/partners.ts`, reading only).
 * - N2: "Auffrischen" brings the state of now; a card gone there, or a partner out of reach, keeps what it showed and
 *   says so (`origin.state`), never empty.
 * - N3: a card from nexnotes is not written on the board; `loosen` makes it a note of the board, without origin, so
 *   there are never two states of the same text.
 */
import type { FoundNote, TakenCard } from '../connect/partners'
import type { ContactItem, NoteCardItem, NoteItem, PartnerItem } from './types'

export const CONTACT_W = 260
export const NOTE_W = 260
/** The gap between several notes put on a board at once (side by side, as the pages of a PDF). */
export const GAP = 24

/** The height a contact card wants for the fields it shows. */
export function contactHeight(card: Pick<TakenCard, 'company' | 'phones' | 'emails'> & { photo: unknown }): number {
  const rows = 1 + (card.company ? 1 : 0) + card.phones.length + card.emails.length
  return Math.max(card.photo ? 116 : 84, 52 + rows * 22)
}

/** The height a note card wants: its title, a few lines of its text, its checklist. */
export function noteHeight(note: Pick<FoundNote, 'text' | 'checklist'>): number {
  const lines = Math.min(8, note.text ? note.text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 34)), 0) : 0)
  const checks = Math.min(8, note.checklist.length)
  return Math.min(420, 84 + lines * 20 + checks * 24)
}

export function contactItem(card: TakenCard, at: { x: number; y: number }, id: string, now: number): ContactItem {
  const h = contactHeight(card)
  return {
    id,
    kind: 'contact',
    x: at.x - CONTACT_W / 2,
    y: at.y - h / 2,
    w: CONTACT_W,
    h,
    origin: { partner: 'nexfolk', id: card.id, open: card.open, read: now, tag: card.tag },
    fields: card.fields,
    ...contactFields(card),
    ...(card.photo ? { media: card.photo.id } : {}),
  }
}

function contactFields(card: TakenCard): Pick<ContactItem, 'name' | 'company' | 'phones' | 'emails'> {
  return { name: card.name, company: card.company || undefined, phones: card.phones.length ? card.phones : undefined, emails: card.emails.length ? card.emails : undefined }
}

function noteFields(note: FoundNote): Pick<NoteCardItem, 'title' | 'body' | 'checklist' | 'folder' | 'updated'> {
  return { title: note.title, body: note.text, checklist: note.checklist.length ? note.checklist : undefined, folder: note.folder, updated: note.updated }
}

/** Several notes side by side around `at`, in the order chosen. */
export function noteItems(notes: FoundNote[], at: { x: number; y: number }, newId: () => string, now: number): NoteCardItem[] {
  const width = notes.length * NOTE_W + Math.max(0, notes.length - 1) * GAP
  return notes.map((note, n) => {
    const h = noteHeight(note)
    return {
      id: newId(),
      kind: 'notecard',
      x: at.x - width / 2 + n * (NOTE_W + GAP),
      y: at.y - h / 2,
      w: NOTE_W,
      h,
      origin: { partner: 'nexnotes', id: note.id, open: note.open, read: now },
      ...noteFields(note),
    }
  })
}

/** A card read again: the state of now, or (`null`: gone in the partner) what it showed with the mark "gone" (N2). */
export function refreshed<T extends PartnerItem>(item: T, found: TakenCard | FoundNote | null, now: number): T {
  if (found === null) return { ...item, origin: { ...item.origin, state: 'gone' } }
  if (item.kind === 'notecard') {
    const note = found as FoundNote
    return { ...item, ...noteFields(note), origin: { partner: 'nexnotes', id: item.origin.id, open: note.open ?? item.origin.open, read: now } } as T
  }
  const card = found as TakenCard
  const photo = card.photo ? { media: card.photo.id } : card.photo_changed ? { media: undefined } : {}
  return {
    ...item,
    // What the card shows now replaces all it showed: a field nexfolk has emptied goes from the card too.
    ...contactFields(card),
    ...photo,
    origin: { partner: 'nexfolk', id: item.origin.id, open: card.open ?? item.origin.open, read: now, tag: card.photo_changed ? card.tag : item.origin.tag },
  } as T
}

/** The partner did not answer: the card keeps what it showed and says so (N2). */
export function outOfReach<T extends PartnerItem>(item: T): T {
  return { ...item, origin: { ...item.origin, state: 'unreachable' } }
}

/** The words of a note card as one text: its title, its text and its checklist as lines. */
export function noteWords(item: Pick<NoteCardItem, 'title' | 'body' | 'checklist'>): string {
  const checks = (item.checklist ?? []).map((check) => `${check.checked ? '☑' : '☐'} ${check.text}`)
  return [item.title, item.body, ...checks].filter((part) => part.trim()).join('\n')
}

/** N3 "Lösen": the card becomes a note of the board in the same place, with its words, and no origin any more; it is
 * never read again. */
export function loosen(item: NoteCardItem): NoteItem {
  const { id, x, y, w, h, z, rot, group, locked } = item
  return { id, kind: 'note', x, y, w, h, ...(z !== undefined ? { z } : {}), ...(rot ? { rot } : {}), ...(group ? { group } : {}), ...(locked ? { locked } : {}), color: 'yellow', text: noteWords(item) }
}

export function isPartnerItem(item: { kind: string }): item is PartnerItem {
  return item.kind === 'contact' || item.kind === 'notecard'
}
