/** Who counts as another person on the board (`peersOf`): never this window, never the own account elsewhere. */
import { peersOf } from './useLiveDoc'

const states = new Map<number, Record<string, unknown>>([
  [1, { user: { name: 'Me here', color: '#f00', account: 7 }, selection: ['a'] }],
  [2, { user: { name: 'Me in the old window', color: '#f00', account: 7 }, selection: ['b', 'c'] }],
  [3, { user: { name: 'Ben', color: '#0f0', account: 8 }, selection: ['d'], pointer: { x: 1, y: 2 } }],
  [4, {}],
])

describe('the others on a board', () => {
  it('leave out this window and the own account in other windows', () => {
    expect(peersOf(states, 1, 7).map((p) => [p.client, p.name, p.selection])).toEqual([[3, 'Ben', ['d']]])
  })

  it('keep everybody else when the own account is not known', () => {
    expect(peersOf(states, 1).map((p) => p.client)).toEqual([2, 3])
  })
})
