/**
 * Cards from the other nex apps on a board (module verbinden 0.4.0, V65 and V66; plan "Entwurf nexcanvas und nexnotes
 * verbinden"): the page's client for `/api/partners` and what it knows of the account's connections. "Kontakt …" shows
 * while nexfolk is connected, "Aus nexnotes" while nexnotes is, "Auffrischen" only over a connection of the one who
 * clicks (F1). Every request here only reads at the partner (N1); what comes back the page puts on the board itself.
 */
import { useSyncExternalStore } from 'react'

import { api } from '../api/client'

export type Partner = 'nexfolk' | 'nexnotes'
export type Connected = Record<Partner, boolean>

/** A contact as nexfolk gives it for a card (V64). */
export type FoundCard = { id: string; name: string; company: string; phones: string[]; emails: string[]; photo: string | null; open: string | null }
/** A note as nexnotes gives it for a card (V66). */
export type FoundNote = {
  id: string
  title: string
  text: string
  checklist: { text: string; checked: boolean }[]
  folder: { name: string; symbol: string; color: string } | null
  /** When it changed in nexnotes, in milliseconds. */
  updated: number | null
  open: string | null
}

export type ContactField = 'photo' | 'name' | 'company' | 'phones' | 'emails'
/** What goes on a board unless chosen otherwise: the board is shared and may have a link for guests. */
export const DEFAULT_FIELDS: ContactField[] = ['photo', 'name', 'company']
export const CONTACT_FIELDS: ContactField[] = ['photo', 'name', 'company', 'phones', 'emails']

export type PhotoInfo = { id: string; width: number; height: number }
/** A contact taken for a board: only the fields chosen, its photo kept as a file of the board's space. */
export type TakenCard = {
  id: string
  name: string
  company: string
  phones: string[]
  emails: string[]
  tag: string | null
  open: string | null
  fields: ContactField[]
  photo: PhotoInfo | null
  /** Only when read again: nexfolk names another photo (or none). */
  photo_changed?: boolean
}

export const partnersApi = {
  connected: () => api<Connected>('/api/partners'),
  searchCards: (q: string) => api<{ cards: FoundCard[]; more: boolean }>('/api/partners/nexfolk/cards', { query: { q } }),
  takeCard: (id: string, boardId: string, fields: ContactField[]) =>
    api<TakenCard>(`/api/partners/nexfolk/cards/${encodeURIComponent(id)}/take`, { method: 'POST', body: { board_id: boardId, fields } }),
  searchNotes: (q: string) => api<{ notes: FoundNote[]; more: boolean }>('/api/partners/nexnotes/notes', { query: { q } }),
  takeNotes: (ids: string[], boardId: string) => api<{ notes: FoundNote[] }>('/api/partners/nexnotes/notes/take', { method: 'POST', body: { board_id: boardId, ids } }),
  refreshCards: (boardId: string, cards: { id: string; fields?: ContactField[]; tag?: string | null }[]) =>
    api<{ found: Record<string, TakenCard | null> }>('/api/partners/nexfolk/refresh', { method: 'POST', body: { board_id: boardId, cards } }),
  refreshNotes: (boardId: string, ids: string[]) =>
    api<{ found: Record<string, FoundNote | null> }>('/api/partners/nexnotes/refresh', { method: 'POST', body: { board_id: boardId, cards: ids.map((id) => ({ id })) } }),
}

let known: Connected | null = null
let asking: Promise<void> | null = null
const listeners = new Set<() => void>()

function publish(): void {
  for (const listener of listeners) listener()
}

/** What the server says now (and everybody who shows "Kontakt …", "Aus nexnotes" or "Auffrischen" hears it). */
export function keepPartners(state: Connected | null): void {
  known = state
  publish()
}

/** Asks the server once per page (again with `fresh`); a refusal leaves the entries away. */
export function loadPartners(fresh = false): Promise<void> {
  if (asking && !fresh) return asking
  asking = partnersApi.connected().then(
    (state) => keepPartners(state),
    () => keepPartners(null),
  )
  return asking
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!asking) void loadPartners()
  return () => listeners.delete(listener)
}

/** The account's connections with nexfolk and nexnotes; both false while not known. */
export function usePartners(): Connected {
  return useSyncExternalStore(subscribe, () => known) ?? NONE
}

const NONE: Connected = { nexfolk: false, nexnotes: false }
