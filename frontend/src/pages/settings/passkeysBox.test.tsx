// @vitest-environment jsdom
/**
 * The box "Passkeys" under My account › Security (konten 1.1.0, E49): "Passkey hinzufügen" only where the server can
 * add one (`passkeys_can_add`), else the module's sentence, for the operator with the way to Server › Anmeldung. The
 * account's passkeys stay listed and removable either way.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'

vi.mock('../../api/client', async (original) => {
  const real = await original<typeof import('../../api/client')>()
  return {
    ...real,
    securityCalls: { ...real.securityCalls, passkeys: async () => [{ uid: 'k1', name: 'Laptop', created_at: '2026-11-20T10:00:00Z', last_used_at: null }] },
  }
})
vi.mock('../../state/auth', () => ({ useAuth: () => ({ refresh: async () => undefined }) }))

const { PasskeysBox, SecondFactor, securityAccount } = await import('./SecurityBoxes')
type Me = import('../../api/client').Me

let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  await i18n.changeLanguage('de')
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  // A browser that can do passkeys (konten 1.4.0 asks the browser itself, vendor/nexkonten/webauthn).
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  Object.defineProperty(window, 'PublicKeyCredential', { value: function PublicKeyCredential() {}, configurable: true })
  Object.defineProperty(navigator, 'credentials', { value: { create: vi.fn(), get: vi.fn() }, configurable: true })
})

afterEach(async () => {
  act(() => root.unmount())
  box.remove()
  await i18n.changeLanguage('en')
})

async function show(canAdd: boolean, operator: boolean) {
  await act(async () => root.render(<PasskeysBox me={{ name: 'kim', sign_in: 'password', two_factor: false, two_factor_recovery_left: 0, passkeys_can_add: canAdd, role: operator ? 'operator' : 'member' } as Me} />))
  await act(async () => undefined)
}

describe('the box Passkeys (E49)', () => {
  it('offers "Passkey hinzufügen" where the server can add one', async () => {
    await show(true, false)
    expect(box.querySelector('[data-testid="passkey-add"]')?.textContent).toContain('Passkey hinzufügen')
    expect(box.querySelector('[data-testid="passkey-needs-address"]')).toBeNull()
  })

  it('tells the operator where the address goes, keeps the passkeys and offers no button', async () => {
    await show(false, true)
    expect(box.querySelector('[data-testid="passkey-add"]')).toBeNull()
    const note = box.querySelector('[data-testid="passkey-needs-address"]')!
    expect(note.textContent).toContain('Passkeys brauchen die öffentliche Adresse mit https.')
    expect(note.querySelector('a')?.getAttribute('href')).toBe('/settings/sign-in')
    expect(box.textContent).toContain('Laptop')
  })

  it('tells a member that the operator has to enter it', async () => {
    await show(false, false)
    expect(box.querySelector('[data-testid="passkey-needs-address"]')?.textContent).toContain('Der Betreiber muss sie zuerst eintragen.')
    expect(box.querySelector('[data-testid="passkey-needs-address"] a')).toBeNull()
  })
})

describe('the account handed to the module (konten 1.4.0, every second factor alike)', () => {
  const me = { name: 'kim', sign_in: 'password', two_factor: false, two_factor_recovery_left: 7, passkeys: 2, role: 'member' } as Me

  it('counts the passkeys from the account; a server without the field counts none', () => {
    expect(securityAccount(me).passkeys).toBe(2)
    expect(securityAccount({ ...me, passkeys: undefined }).passkeys).toBe(0)
    expect(securityAccount({ ...me, sign_in: 'oidc' }).withPassword).toBe(false)
  })

  it('shows the recovery codes of an account with a passkey alone', async () => {
    await act(async () => root.render(<SecondFactor me={me} />))
    await act(async () => undefined)
    expect(box.querySelector('[data-testid="recovery-part"]')).not.toBeNull()
    await act(async () => root.render(<SecondFactor me={{ ...me, passkeys: 0, two_factor_recovery_left: 0 }} />))
    await act(async () => undefined)
    expect(box.querySelector('[data-testid="recovery-part"]')).toBeNull()
  })
})
