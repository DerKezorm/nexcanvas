import { describe, expect, it } from 'vitest'
import type { Item } from '../types'
import { lockTogether } from './lockTogether'

const stroke = (id: string, group?: string) => ({ id, kind: 'stroke', x: 0, y: 0, w: 10, h: 10, points: [], color: '#000', ...(group ? { group } : {}) }) as unknown as Item

describe('locking', () => {
  it('makes several strokes locked at once one group, so one click chooses the whole drawing again', () => {
    const out = lockTogether([stroke('a'), stroke('b'), stroke('c')], new Set(['a', 'b']), true, () => 'g1')
    expect(out.map((i) => [i.id, i.locked ?? false, i.group ?? null])).toEqual([['a', true, 'g1'], ['b', true, 'g1'], ['c', false, null]])
  })

  it('leaves a single item and an existing group as they are', () => {
    expect(lockTogether([stroke('a')], new Set(['a']), true, () => 'new')[0].group).toBeUndefined()
    const grouped = lockTogether([stroke('a', 'g'), stroke('b', 'g')], new Set(['a', 'b']), true, () => 'new')
    expect(grouped.map((i) => i.group)).toEqual(['g', 'g'])
  })

  it('joins items of different groups into one', () => {
    const out = lockTogether([stroke('a', 'g'), stroke('b', 'h')], new Set(['a', 'b']), true, () => 'new')
    expect(out.map((i) => i.group)).toEqual(['new', 'new'])
  })

  it('unlocking keeps the group and makes none', () => {
    const out = lockTogether([stroke('a', 'g'), stroke('b')], new Set(['a', 'b']), false, () => 'new')
    expect(out.map((i) => [i.locked, i.group ?? null])).toEqual([[false, 'g'], [false, null]])
  })
})
