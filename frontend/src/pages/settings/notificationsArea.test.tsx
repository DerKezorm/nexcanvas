// @vitest-environment jsdom
/**
 * My account › Notifications (since 0.12.0, teilen 0.1.3, decision 8): the one way nexcanvas has (the mail address),
 * then the switch of the mail when somebody shares a space: on until switched off, saved with the account's
 * preferences, put back when the server refuses, with a sentence where no mail can go out yet.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Me, Preferences } from '../../api/client'
import i18n from '../../i18n'
import { NexuiLanguage } from '../../vendor/nexui'

const state = vi.hoisted(() => ({
  me: null as Me | null,
  sent: [] as Partial<Preferences>[],
  refuse: false,
}))

vi.mock('../../state/auth', () => ({
  useAuth: () => ({
    me: state.me,
    setMe: (next: Me) => {
      state.me = next
    },
  }),
}))

vi.mock('../../api/client', async (original) => {
  const real = await original<typeof import('../../api/client')>()
  return {
    ...real,
    authApi: {
      ...real.authApi,
      preferences: async (change: Partial<Preferences>) => {
        state.sent.push(change)
        if (state.refuse) throw new real.ApiError(500, 'internal_error')
        return { ...state.me!.preferences!, ...change }
      },
    },
  }
})

const { NotificationsArea } = await import('./NotificationsArea')

const PREFERENCES: Preferences = { snap: true, dots: true, tool_back: true, start: 'boards' }

function account(change: Partial<Me> = {}, preferences: Partial<Preferences> = {}): Me {
  return {
    id: 3,
    name: 'kim',
    display_name: 'Kim',
    email: 'kim@example.com',
    email_confirmed: true,
    role: 'member',
    mail_server: true,
    preferences: { ...PREFERENCES, ...preferences },
    ...change,
  } as unknown as Me
}

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  state.sent = []
  state.refuse = false
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(async () => {
  act(() => root.unmount())
  box.remove()
  await i18n.changeLanguage('en')
})

async function show() {
  await act(async () =>
    root.render(
      <MemoryRouter>
        {/* As the settings page holds every area (SettingsPage). */}
        <NexuiLanguage language="de">
          <NotificationsArea />
        </NexuiLanguage>
      </MemoryRouter>,
    ),
  )
}

const mailSwitch = () => box.querySelector<HTMLInputElement>('[data-testid="share-mail"]')!

async function click(target: HTMLElement) {
  await act(async () => target.click())
  await act(async () => undefined)
}

describe('My account › Notifications', () => {
  it('shows the mail way with the address and the switch of the mail of a share, on from the start', async () => {
    state.me = account()
    await show()
    expect(box.querySelector('[data-testid="notify-mail"]')?.textContent).toContain('kim@example.com')
    expect(box.querySelector('#sharing')?.textContent).toContain('Teilen')
    expect(mailSwitch().checked).toBe(true)
    expect(box.textContent).toContain('Wenn jemand etwas mit dir teilt')
    expect(box.textContent).not.toContain('kein Mailserver')
  })

  it('saves switching it off with the preferences and shows the choice', async () => {
    state.me = account()
    await show()
    await click(mailSwitch())
    expect(state.sent).toEqual([{ share_mail: false }])
    expect(state.me?.preferences?.share_mail).toBe(false)
    await show()
    expect(mailSwitch().checked).toBe(false)
  })

  it('shows a choice of off as off and switches it on again', async () => {
    state.me = account({}, { share_mail: false })
    await show()
    expect(mailSwitch().checked).toBe(false)
    await click(mailSwitch())
    expect(state.sent).toEqual([{ share_mail: true }])
    expect(state.me?.preferences?.share_mail).toBe(true)
  })

  it('puts the choice back when the server refuses it', async () => {
    state.me = account()
    state.refuse = true
    await show()
    await click(mailSwitch())
    expect(state.me?.preferences?.share_mail).toBeUndefined()
    await show()
    expect(mailSwitch().checked).toBe(true)
    expect(box.querySelector('[data-testid="share-mail-problem"]')).not.toBeNull()
  })

  it('says why no mail comes: no mail server, or no address of the account', async () => {
    state.me = account({ mail_server: false })
    await show()
    expect(box.textContent).toContain('Auf diesem Server ist noch kein Mailserver eingerichtet')
    state.me = account({ email: '' })
    await show()
    expect(box.textContent).toContain('Dein Konto hat keine Mail-Adresse')
    expect(box.querySelector('[data-testid="notify-mail"]')).toBeNull()
    expect(box.querySelector('[data-testid="notify-mail-none"]')).not.toBeNull()
  })
})
