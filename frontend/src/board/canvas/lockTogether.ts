import type { Item } from '../types'

/**
 * Locks or unlocks the chosen items. Several locked at once become one group as well, unless they already are one: a
 * drawing of many strokes, locked together, is then chosen whole again with one click on any of its strokes. Unlocking
 * leaves the group, which "Ungroup" takes apart.
 */
export function lockTogether(items: Item[], ids: Set<string>, locked: boolean, newGroup: () => string): Item[] {
  const chosen = items.filter((i) => ids.has(i.id))
  const groups = new Set(chosen.map((i) => i.group))
  const join = locked && chosen.length >= 2 && (groups.size > 1 || groups.has(undefined))
  const group = join ? newGroup() : undefined
  return items.map((i) => (ids.has(i.id) ? { ...i, locked, ...(group ? { group } : {}) } : i))
}
