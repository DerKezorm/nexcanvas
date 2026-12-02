/**
 * What waits for the own account, as nexlore's "New" (lib/news.ts): a space shared with one (since 0.11.0, direct, with
 * "Leave" beside it), invitations into a space by name of before, to accept or decline, and what the operator changed in
 * a space one is in, to mark seen. Asked when the app starts, every minute
 * and when the tab comes back; the sidebar shows the list, the menu button on a phone how many wait.
 */
import { useEffect, useSyncExternalStore } from 'react'

import { api } from '../api/client'

export type Notice = { id: number; kind: 'shared' | 'invite' | 'operator_added' | 'operator_role' | 'operator_removed' | 'operator_unlinked'; space: string; role: string; actor: string; subject: string; actor_id?: number | null; subject_id?: number | null; created_at: string }

let list: Notice[] = []
const listeners = new Set<() => void>()
let users = 0
let timer: number | undefined

function tell() {
  for (const listener of listeners) listener()
}

export async function reloadNotices(): Promise<void> {
  try {
    list = await api<Notice[]>('/api/notices')
  } catch {
    // Signed out or offline: keep what was there; the next round asks again.
    return
  }
  tell()
}

/** Accept (an invitation) or decline it; for the other kinds "decline" marks the notice seen. */
export async function answerNotice(id: number, accept: boolean): Promise<void> {
  await api(`/api/notices/${id}/${accept ? 'accept' : 'decline'}`, { method: 'POST' })
  list = list.filter((notice) => notice.id !== id)
  tell()
}

/** "Leave" beside a space shared with one: the share ends (by the rules of the module teilen) and the notice goes. */
export async function leaveFromNotice(id: number): Promise<void> {
  await api(`/api/notices/${id}/leave`, { method: 'POST' })
  list = list.filter((notice) => notice.id !== id)
  tell()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const again = () => {
  if (document.visibilityState === 'visible') void reloadNotices()
}

export function useNotices(): Notice[] {
  useEffect(() => {
    users += 1
    if (users === 1) {
      void reloadNotices()
      timer = window.setInterval(again, 60_000)
      document.addEventListener('visibilitychange', again)
    }
    return () => {
      users -= 1
      if (users === 0) {
        window.clearInterval(timer)
        document.removeEventListener('visibilitychange', again)
      }
    }
  }, [])
  return useSyncExternalStore(subscribe, () => list)
}

/** Whether a notice of the operator is about the own account: by its id (the username may have changed since), for
 * a notice from before the ids by the name. */
export function aboutMe(notice: Notice, me: { id: number; name: string } | null | undefined): boolean {
  if (!me) return false
  return notice.subject_id != null ? notice.subject_id === me.id : notice.subject === me.name
}
