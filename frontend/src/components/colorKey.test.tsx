// What follows the account and not its username (module pass, plan "nexcanvas auf die Module"): the colour of the
// letter (the server's `color_key`, the first username ever) and whether an operator's notice is about the own account
// (by `subject_id`; a notice from before the ids by the name).
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { personColor } from '../board/canvas/Peers'
import { aboutMe, type Notice } from '../lib/notices'
import { Avatar, letterColors } from './Avatar'

const notice = (change: Partial<Notice>): Notice => ({
  id: 1, kind: 'operator_added', space: 'Ideen', role: 'write', actor: 'robin', subject: 'kim', created_at: '', ...change,
})

describe('the colour of a person', () => {
  it('comes from the first username, so a new one keeps it', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const box = document.createElement('div')
    const root = createRoot(box)
    act(() => root.render(<Avatar person={{ id: 2, name: 'kiki', color_key: 'kim', display_name: 'Kim', avatar: null }} />))
    const letter = box.querySelector('span')!
    // The browser writes the colours back in its own way: compare with what the same style gives on an element.
    const expected = document.createElement('span')
    Object.assign(expected.style, letterColors(personColor('kim')))
    expect(letter.style.background).toBe(expected.style.background)
    expect(personColor('kim')).not.toBe(personColor('kiki'))
    act(() => root.unmount())
  })
})

describe('a notice about the own account', () => {
  it('is known by the account id, whatever the username is now', () => {
    expect(aboutMe(notice({ subject: 'kim', subject_id: 2 }), { id: 2, name: 'kiki' })).toBe(true)
    expect(aboutMe(notice({ subject: 'kiki', subject_id: 3 }), { id: 2, name: 'kiki' })).toBe(false)
  })

  it('from before the ids, by the name', () => {
    expect(aboutMe(notice({ subject: 'kiki', subject_id: null }), { id: 2, name: 'kiki' })).toBe(true)
    expect(aboutMe(notice({ subject: 'kim' }), { id: 2, name: 'kiki' })).toBe(false)
    expect(aboutMe(notice({ subject: 'kim' }), null)).toBe(false)
  })
})
