// @vitest-environment jsdom
/**
 * The page that asks for the second factor (konten 1.4.0): where the operator requires one, an account without it
 * reaches My account › Security only, and there the box "Passkeys" stands with "Add a passkey" beside the second
 * factor. An account without a password (only at a provider that does not check the second factor) reads that a
 * passkey is its way, and gets no authenticator app.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { AuthProvider } from '../../state/auth'

const SET_UP = { needs_setup: false, code_required: true, signed_in: true, version: '0.1.0', min_password: 12 }
const ME = {
  id: 1, name: 'anna', display_name: 'Anna', email: 'anna@example.com', role: 'member', sign_in: 'password', language: '',
  two_factor: false, two_factor_recovery_left: 0, passkeys: 0, passkeys_can_add: true, version: '0.1.0', whats_new_seen: '0.1.0',
  min_password: 12, factor_state: 'required', second_factor_setup_required: true,
}

let me: Record<string, unknown> = ME
let root: Root
let box: HTMLDivElement

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  me = ME
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      const body = path === '/api/setup' ? SET_UP : path === '/api/auth/me' ? me : []
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }),
  )
  // A browser that can do passkeys (the module asks the browser itself, vendor/nexkonten/webauthn).
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  Object.defineProperty(window, 'PublicKeyCredential', { value: function PublicKeyCredential() {}, configurable: true })
  Object.defineProperty(navigator, 'credentials', { value: { create: vi.fn(), get: vi.fn() }, configurable: true })
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  await i18n.changeLanguage('en')
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
})

async function page(): Promise<void> {
  const { SettingsPage } = await import('../SettingsPage')
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/settings/security']}>
        <AuthProvider><Routes><Route path="/settings/:tab" element={<SettingsPage />} /></Routes></AuthProvider>
      </MemoryRouter>,
    ),
  )
  for (let i = 0; i < 12; i++) await act(async () => await Promise.resolve())
}

describe('the page that asks for the second factor (konten 1.4.0)', () => {
  it('shows the box "Passkeys" with "Add a passkey" beside the second factor', async () => {
    await page()
    expect(box.textContent).toContain(i18n.t('me.setupFirst'))
    expect(box.querySelector('[data-testid="second-factor"]')).not.toBeNull()
    expect(box.querySelector('[data-testid="passkeys"] [data-testid="passkey-add"]')).not.toBeNull()
  })

  it('points an account without a password to a passkey, without an authenticator app', async () => {
    me = { ...ME, sign_in: 'oidc', second_factor_setup_required: false }
    await page()
    expect(box.querySelector('[data-testid="factor-at-provider"]')?.textContent).toBe('The operator requires a second factor here: add a passkey.')
    expect(box.querySelector('[data-testid="totp-setup"]')).toBeNull()
    expect(box.querySelector('[data-testid="passkeys"] [data-testid="passkey-add"]')).not.toBeNull()
  })
})
