/**
 * nexcanvas' side of the shared module immich (`vendor/neximmich`) in the page: its client for the module's routes
 * (`/api/immich`), and what the page knows of the account's connection (`useImmich`), asked once per page and kept up
 * to date by the card under My account › Connections. "Aus Immich" shows only while it says `connected`.
 */
import { useSyncExternalStore } from 'react'

import { api, SIGNED_OUT_EVENT } from '../api/client'
import { IMMICH_BASE, type ImmichRequest, type ImmichState } from '../vendor/neximmich'

export const immichRequest: ImmichRequest = <T,>(path: string, init: Parameters<ImmichRequest>[1] = {}) =>
  api<T>(path, { method: init.method, body: init.body, query: init.query })

let known: ImmichState | null = null
let asking: Promise<void> | null = null
const listeners = new Set<() => void>()

function publish(): void {
  for (const listener of listeners) listener()
}

/** The connection as the server says it now (and everybody who shows "Aus Immich" hears it). */
export function keepImmich(state: ImmichState | null): void {
  known = state
  publish()
}

/** Asks the server once per page (again with `fresh`); a refusal leaves "Aus Immich" away. */
export function loadImmich(fresh = false): Promise<void> {
  if (asking && !fresh) return asking
  asking = immichRequest<ImmichState>(IMMICH_BASE).then(
    (state) => keepImmich(state),
    () => keepImmich(null),
  )
  return asking
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!asking) void loadImmich()
  return () => listeners.delete(listener)
}

/** Listens without asking the server (where nothing would show "Aus Immich" anyway). */
function listen(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The account's connection, or null while it is not known (or Immich is not there for it). `ask` false: only what
 * the page knows already, without a request. */
export function useImmich(ask = true): ImmichState | null {
  return useSyncExternalStore(ask ? subscribe : listen, () => known)
}

/** Whether "Aus Immich" is offered: only while the account's own Immich is connected. */
export function useImmichConnected(ask = true): boolean {
  return useImmich(ask)?.state === 'connected'
}

/** Forgets what the page knew (another account, the tests). */
export function forgetImmich(): void {
  known = null
  asking = null
  publish()
}

if (typeof window !== 'undefined') window.addEventListener(SIGNED_OUT_EVENT, forgetImmich)
