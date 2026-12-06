/**
 * The server's API. Every call names this browser tab in `X-Nexcanvas-Client` (changes without it are refused, the
 * wall against requests from other sites). Errors come back as `ApiError` with the server's code; the page builds
 * its sentence from `errors.<code>` in the language files.
 */

import type { Readiness } from '../vendor/nexkonten/konten'
import type { Enrolment, SecurityCalls } from '../vendor/nexkonten/SecurityBoxes'
import type { AuthentikAddress } from '../vendor/nexoidc/oidc'

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly values: Record<string, unknown> = {},
  ) {
    super(code)
  }
}

const CLIENT_KEY = 'nexcanvas.client'
/** Sent on `window` when a request finds that the session is gone: the page goes back to the sign-in. */
export const SIGNED_OUT_EVENT = 'nexcanvas:signed-out'

function randomId(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return 'tab-' + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

let clientId: string | null = null

/** One id per tab: sessionStorage survives a reload of the tab but is not shared with other tabs. */
export function tabId(): string {
  if (clientId) return clientId
  try {
    clientId = sessionStorage.getItem(CLIENT_KEY)
    if (!clientId) {
      clientId = randomId()
      sessionStorage.setItem(CLIENT_KEY, clientId)
    }
  } catch {
    clientId = randomId()
  }
  return clientId
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, string | number | boolean | string[] | undefined>
  body?: unknown
  /** A file as the body (an upload), sent as it is. */
  raw?: Blob
  /** The answer is a file, not JSON. */
  blob?: boolean
  /** Headers of its own, next to the ones every request carries (the password of an upload). */
  headers?: Record<string, string>
}

const BUSY_TRIES = 3
const BUSY_WAIT_MS = 1500

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const repeatable = (options.method ?? 'GET') === 'GET'
  for (let attempt = 1; ; attempt++) {
    try {
      return await once<T>(path, options)
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'busy' && repeatable && attempt < BUSY_TRIES)) throw error
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS))
    }
  }
}

async function once<T>(path: string, options: Options): Promise<T> {
  const url = new URL(path, window.location.origin)
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, item)
    else if (value !== undefined) url.searchParams.set(key, String(value))
  }
  const headers: Record<string, string> = { ...options.headers, Accept: 'application/json', 'X-Nexcanvas-Client': tabId() }
  let body: BodyInit | undefined
  if (options.raw) body = options.raw
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }
  const response = await fetch(url.pathname + url.search, { method: options.method ?? 'GET', headers, body })
  if (response.status === 204) return undefined as T
  if (options.blob && response.ok) return (await response.blob()) as T
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.detail
    if (detail && typeof detail === 'object' && typeof detail.code === 'string') {
      const { code, message: _message, ...values } = detail
      if (code === 'sign_in_required') window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
      throw new ApiError(response.status, code, values)
    }
    throw new ApiError(response.status, response.status === 401 ? 'sign_in_required' : 'internal_error')
  }
  return data as T
}

/** An upload with progress (fetch cannot report it): resolves with the server's answer. */
export function upload<T>(path: string, query: Record<string, string | number>, file: Blob, onProgress?: (part: number) => void): Promise<T> {
  const url = new URL(path, window.location.origin)
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value))
  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', url.pathname + url.search)
    request.setRequestHeader('X-Nexcanvas-Client', tabId())
    request.setRequestHeader('Accept', 'application/json')
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total)
    }
    request.onload = () => {
      let data: unknown = null
      try {
        data = JSON.parse(request.responseText)
      } catch {
        // no JSON
      }
      if (request.status >= 200 && request.status < 300) return resolve(data as T)
      const detail = (data as { detail?: { code?: string } } | null)?.detail
      reject(new ApiError(request.status, typeof detail?.code === 'string' ? detail.code : 'internal_error', (detail as Record<string, unknown>) ?? {}))
    }
    request.onerror = () => reject(new ApiError(0, 'network'))
    request.send(file)
  })
}

// ---- Types ----------------------------------------------------------------------------------------------------------

export type Role = 'read' | 'edit' | 'manage'

export type Me = {
  id: number
  name: string
  /** What the person's colour comes from (letter, pointer on a board): its first username, so a new one keeps it. */
  color_key?: string
  display_name: string
  role: 'operator' | 'member'
  sign_in: 'password' | 'oidc'
  email: string
  /** The address a sign-in provider knows the account by, offered when it differs from the own one. */
  provider_email?: string
  /** The provider whose address is offered, as on its button (konten 0.3.4). */
  provider_email_from?: string
  /** Empty: the browser's language. Chosen once, it counts on every device of the account. */
  language: string
  /** Whether "Add a passkey" can work here (konten 1.1.0, E49: a public https address, or the page on localhost). */
  passkeys_can_add?: boolean
  two_factor: boolean
  /** Recovery codes left; with any second factor, a passkey alone too (konten 1.4.0). */
  two_factor_recovery_left: number
  /** How many passkeys the account has (`SecurityAccount.passkeys`, konten 1.4.0). */
  passkeys?: number
  /** The module's state of the second factor (`factor.state`): none, required, active, passkey. */
  factor_state?: string
  /** NEXCANVAS_SECOND_FACTOR_OFF holds: no second factor is asked of anybody. */
  second_factor_off?: boolean
  password_changed_at?: string | null
  created_at?: string
  last_seen_at?: string | null
  avatar: string | null
  version: string
  whats_new_seen: string
  shares_allowed?: boolean
  mail?: boolean
  second_factor_setup_required?: boolean
  upload_max_mb?: number
  min_password?: number
  preferences?: Preferences
  /** The password was set through the operator's reset link; the page says so until it is put away. */
  password_reset_notice?: boolean
  /** The address counts (signing in, a forgotten password); a new one waiting for its link; the name before. */
  email_confirmed?: boolean
  pending_email?: string
  former_name?: string
  /** A mail when a browser signs in for the first time (on from the start). */
  new_sign_in_mail?: boolean
  /** A password set through a link: the page lists what still has access, until put away. */
  new_password_origin?: string
  /** Light, dark or as the system, at the account on every device; "" chose nothing yet (konten 1.1.0). */
  theme?: string
  /** A mail server and the public address: a link in a mail reaches the person (the box "Address not confirmed yet"). */
  mail_server?: boolean
  /** The address counts and a link proved it is the account's own (konten 1.1.0, "Address not confirmed yet"). */
  email_proven?: boolean
}

export type Preferences = {
  snap: boolean
  dots: boolean
  tool_back: boolean
  start: 'boards' | 'last'
  library_open?: boolean
  library_favorites?: string[]
  library_recent?: string[]
  /** Packages switched off for the own library, by id. */
  library_hidden?: string[]
  /** The look the own library shows its shapes in and new shapes get (since 0.13). */
  library_look?: 'smooth' | 'sketch' | 'line'
  /** The mail when somebody shares a space with the account (teilen 0.1.3): on until switched off. */
  share_mail?: boolean
}

export type Member = { id: number; name: string; color_key?: string; display_name: string; role: Role; avatar: string | null }

export type SpaceInfo = {
  id: number
  name: string
  color: string
  /** Its symbol: a lucide name of the kit's catalogue, '' for none (a dot in its colour then); since 0.13.0. */
  icon?: string
  role: Role | null
  boards: number
  members: Member[]
  /** Everybody who has access (the members; since 0.12.0 there are no teams). */
  people?: number
  /**
   * The right the dialog "Share" knows this account by: its share, or `manage` for the operator in a space nobody has.
   * The operator managing a space of others only through its powers has less here (`role` is `manage` all the same)
   * and changes the rights there in its own dialog.
   */
  own_role?: Role | null
}

export type BoardInfo = {
  id: string
  space_id: number
  title: string
  /** Its symbol (a lucide name) and colour (`#rrggbb`), '' for none (since 0.13.0). */
  icon?: string
  color?: string
  created_at: string
  updated_at: string
  updated_by: string
  deleted_at: string | null
  items: number
  favorite: boolean
  opened_at: string | null
  public: boolean
  role: Role | null
  picture?: { items: Record<string, unknown>[]; lines: Record<string, unknown>[]; background?: { pattern: string; color: string } }
}

export type MediaInfo = {
  id: string
  name: string
  kind: string
  mime: string
  size: number
  width: number
  height: number
  pages: number
  removed: string[]
  known: boolean
}

export type SetupState = { needs_setup: boolean; code_required: boolean; signed_in: boolean; version: string; min_password: number }
/** A button of the sign-in page: an active provider (the shared sign-in module, vendor/nexoidc). */
export type ProviderButton = { slug: string; label: string }
export type Methods = {
  password: boolean
  providers: ProviderButton[]
  /** "Sign in with a passkey" (the operator's switch). */
  passkeys?: boolean
  /** "Forgot your password?" by mail (a mail server, the public address, signing in by password). */
  forgot_mail?: boolean
}
/** Server › Sign-in (konten 1.1.0, ``signin.view``): the switches, what may change, the public address. */
export type SignInSettingsView = {
  password_login: boolean
  factor_required: boolean
  passkeys_allowed: boolean
  password_may_go_off: boolean
  factor_may_go_on: boolean
  second_factor_off?: boolean
  public_url: string
  operator_has_password: boolean
}
/** The operator's dialog "Reset the second factor": what the account has. */
export type FactorResetOverview = {
  authenticator: boolean
  recovery_codes: number
  passkeys: { uid: string; name: string }[]
  devices: { uid: string; label: string }[]
}
/** An account in the operator's list: name, address, way of signing in, role, its spaces and last use; never content. */
export type AccountRow = {
  id: number
  avatar?: string | null
  name: string
  /** What the person's colour comes from: its first username (the colour stays when the name changes). */
  color_key?: string
  display_name: string
  email: string
  /** The address counts (confirmed); true without one. */
  email_confirmed?: boolean
  role: 'operator' | 'member'
  sign_in: 'password' | 'oidc'
  language: string
  two_factor: boolean
  /** Passkeys of the account (a second factor too). */
  passkeys?: number
  created_at: string
  last_seen_at: string | null
  /** Spaces the account is a member of. */
  spaces: number
  locked: boolean
  blocked: boolean
  blocked_at: string | null
  deleted_at: string | null
  purge_at: string | null
  has_password: boolean
  /** The address is held by another account too (left by an older version): it signs nobody in. */
  email_duplicate?: boolean
  providers: LinkedProvider[]
}
/** What an invitation offers, before it is accepted. */
export type InviteOffer = {
  by: string | null
  space: string | null
  role: Role | null
  min_password: number
  signed_in_as: string | null
  /** The fields as the page fills them: the invitation's display name, a username suggested from it, the address. */
  display_name?: string
  name?: string
  email?: string
  /** Whether a password may be chosen at all (the operator's switch). */
  password?: boolean
}
/** An active provider and whether the own account is linked to it. */
export type MyProvider = ProviderButton & { linked: boolean; managed: string }
/** A provider an account is linked to, as a mark in the operator's account list. */
export type LinkedProvider = { id: number; slug: string; label: string; managed: string }
/** An entry of the provider list as the operator sees it: never the secret, only whether one is stored. */
export type OidcProvider = {
  id: number
  slug: string
  label: string
  issuer: string
  client_id: string
  has_secret: boolean
  scopes: string
  enabled: boolean
  auto_create: boolean
  trusts_second_factor: boolean
  /** "" by hand, "authentik" through the button, and the coupled value from the coupling. */
  managed: string
  position: number
  redirect_uri: string
  links: number
  editable: boolean
}
/** The provider form. `slug` counts only when adding; an empty `client_secret` keeps the stored one. */
export type OidcProviderForm = {
  label: string
  slug?: string
  issuer: string
  client_id: string
  client_secret: string
  scopes: string
  enabled: boolean
  auto_create: boolean
  trusts_second_factor: boolean
}
export type OidcImpact = { issuer_change: number; count: number; only: number; only_names: string[] }
export type AuthentikStep = { key: string; ok: boolean; detail: string; reason?: string; status?: number }
export type AuthentikResult = {
  ok: boolean
  steps: AuthentikStep[]
  client_id: string
  issuer: string
  provider_id: number | null
  links_dropped: number
  /** With a step stopped on `issuer_change`: how many accounts would have to link again. */
  count?: number
  /** The public address this run stored (the one the operator confirmed), '' when nexcanvas had one. */
  public_url?: string
  /** With a step stopped on `public_url_needed`: what the card shows about the address. */
  address?: AuthentikAddress | null
}
/** What saving the public address would leave behind at authentik (409 `public_url_change`, module `public_url_change`). */
export type AddressQuestion = { count: number; hand: number; address: string }

// ---- Calls ----------------------------------------------------------------------------------------------------------

export const authApi = {
  setupState: () => api<SetupState>('/api/setup'),
  setup: (body: { display_name: string; name: string; email: string; password: string; password_confirm: string; code: string; language: string; update_check?: boolean }) =>
    api<Me>('/api/setup', { method: 'POST', body }),
  methods: () => api<Methods>('/api/auth/methods'),
  login: (name: string, password: string, remember = true) =>
    api<Me | { second_factor: true; passkey?: boolean; code?: boolean }>('/api/auth/login', { method: 'POST', body: { name, password, remember } }),
  /** "Forgot your password?": the same answer whatever was typed. */
  forgot: (name: string) => api<{ sent: boolean }>('/api/auth/forgot', { method: 'POST', body: { name } }),
  code: (code: string) => api<Me>('/api/auth/login/totp', { method: 'POST', body: { code } }),
  cancelCode: () => api<void>('/api/auth/login/totp/cancel', { method: 'POST' }),
  logout: () => api<void>('/api/auth/logout', { method: 'POST' }),
  logoutEverywhere: () => api<void>('/api/auth/logout-all', { method: 'POST' }),
  me: () => api<Me>('/api/auth/me'),
  language: (language: string) => api<Me>('/api/me/language', { method: 'PUT', body: { language } }),
  preferences: (change: Partial<Preferences>) => api<Preferences>('/api/me/preferences', { method: 'PUT', body: change }),
  avatar: (picture: Blob) => api<Me>('/api/auth/avatar', { method: 'PUT', raw: picture }),
  removeAvatar: () => api<Me>('/api/auth/avatar', { method: 'DELETE' }),
  profile: (change: { display_name?: string; email?: string; name?: string; password?: string }) =>
    api<Me>('/api/me/profile', { method: 'PUT', body: change }),
  resendEmail: () => api<Me>('/api/me/email/resend', { method: 'POST' }),
  /** "Address not confirmed yet" › "Send link" (konten 1.1.0). */
  proveEmail: () => api<Me>('/api/me/email/prove', { method: 'POST' }),
  /** Light, dark or as the system, for the account on every device (konten 1.1.0). */
  theme: (theme: string) => api<Me>('/api/me/theme', { method: 'PUT', body: { theme } }),
  /** The browser's value of before, taken once while the account has none. */
  adoptTheme: (theme: string) => api<{ theme: string }>('/api/me/theme/adopt', { method: 'POST', body: { theme } }),
  withdrawEmail: () => api<Me>('/api/me/email/pending', { method: 'DELETE' }),
  newSignInMail: (on: boolean) => api<Me>('/api/me/new-sign-in-mail', { method: 'PUT', body: { on } }),
  sessions: () => api<SessionEntry[]>('/api/auth/sessions'),
  endSession: (uid: string) => api<void>(`/api/auth/sessions/${encodeURIComponent(uid)}`, { method: 'DELETE' }),
  access: () => api<{ origin: string; access: AccessEntry[] }>('/api/auth/access'),
  disconnectAll: () => api<{ disconnected: number }>('/api/auth/access/disconnect', { method: 'POST' }),
  accessSeen: () => api<Me>('/api/auth/access/seen', { method: 'POST' }),
  password: (current: string, next: string, confirm: string) =>
    api<void>('/api/auth/password', { method: 'PUT', body: { current, new: next, password_confirm: confirm } }),
  resetNoticeSeen: () => api<Me>('/api/me/password-reset-notice/seen', { method: 'POST' }),
  whatsNewSeen: () => api<Me>('/api/me/whats-new/seen', { method: 'POST' }),
  myProviders: () => api<MyProvider[]>('/api/oidc/me'),
  linkStart: (slug: string, password: string) =>
    api<{ url: string }>(`/api/oidc/${encodeURIComponent(slug)}/link`, { method: 'POST', body: { password } }),
  unlink: (slug: string) => api<void>(`/api/oidc/${encodeURIComponent(slug)}/link`, { method: 'DELETE' }),
  /** Takes the address a provider knows the account by, or stops the page from offering it. */
  takeProviderEmail: (password = '') => api<Me>('/api/oidc/me/address', { method: 'POST', body: { password } }),
  declineProviderEmail: () => api<void>('/api/oidc/me/address', { method: 'DELETE' }),
}

/** A browser or a paired device in "Where you are signed in". */
export type SessionEntry = {
  uid: string
  kind: string
  label: string
  address: string
  created_at: string
  last_seen_at: string | null
  current: boolean
  device: boolean
}

/** What still has access after a password set through a link: devices, API tokens, passkeys. */
export type AccessEntry = { id: string; kind: string; label: string; last_used_at: string | null }

/** A passkey of the own account. */
export type PasskeyEntry = { uid: string; name: string; created_at: string; last_used_at: string | null }

/** A confirmation link for a new address, opened without an account. */
export const emailLinkApi = {
  offer: (token: string) => api<{ email: string }>(`/api/email/${encodeURIComponent(token)}`),
  confirm: (token: string) => api<{ email: string }>(`/api/email/${encodeURIComponent(token)}`, { method: 'POST' }),
}

/** Passkeys: sign in with one, add and remove the own (the browser's WebAuthn in `vendor/nexkonten/webauthn`). */
export const passkeysApi = {
  list: () => api<PasskeyEntry[]>('/api/auth/passkeys'),
  beginAdd: (password: string) =>
    api<{ token: string; options: Record<string, unknown> }>('/api/auth/passkeys/begin', { method: 'POST', body: { password } }),
  finishAdd: (token: string, credential: unknown, name: string) =>
    // ``recovery_codes``: the codes of a first second factor (shown once), else none (konten 1.4.0).
    api<PasskeyEntry & { recovery_codes?: string[] | null }>('/api/auth/passkeys/finish', { method: 'POST', body: { token, credential, name } }),
  remove: (uid: string, password: string) =>
    api<Me>(`/api/auth/passkeys/${encodeURIComponent(uid)}`, { method: 'DELETE', body: { password } }),
  beginSignIn: () => api<{ token: string; options: Record<string, unknown> }>('/api/auth/passkey/begin', { method: 'POST' }),
  finishSignIn: (token: string, credential: unknown) =>
    api<Me>('/api/auth/passkey/finish', { method: 'POST', body: { token, credential } }),
}

/** A reset link from the operator, opened without an account. */
export const resetApi = {
  offer: (token: string) =>
    api<{ name: string; username?: string; min_password: number; expires_at: string }>(`/api/reset/${encodeURIComponent(token)}`),
  use: (token: string, password: string, confirm: string) =>
    api<void>(`/api/reset/${encodeURIComponent(token)}`, { method: 'POST', body: { password, password_confirm: confirm } }),
}

export const invitesApi = {
  offer: (token: string) => api<InviteOffer>(`/api/invite/${encodeURIComponent(token)}`),
  accept: (token: string, body: { display_name: string; name: string; email: string; password: string; password_confirm: string }) =>
    api<Me>(`/api/invite/${encodeURIComponent(token)}`, { method: 'POST', body }),
  join: (token: string) => api<{ space: string | null }>(`/api/invite/${encodeURIComponent(token)}/join`, { method: 'POST' }),
  list: () => api<(Invite & { space: string | null })[]>('/api/invites'),
  make: (body: { days: number; email: string; display_name: string; send: boolean; language: string; space?: number; role?: Role }) =>
    api<Invite & { link: string; sent: boolean }>('/api/invites', { method: 'POST', body }),
  withdraw: (id: number) => api<void>(`/api/invites/${id}`, { method: 'DELETE' }),
}

/** The operator's list of accounts. Acts a stolen session must not be enough for carry the own password again. */
export const accountsApi = {
  list: () => api<AccountRow[]>('/api/accounts'),
  impact: (id: number) => api<{ spaces: number; days: number }>(`/api/accounts/${id}/impact`),
  remove: (id: number, current_password: string) => api<void>(`/api/accounts/${id}`, { method: 'DELETE', body: { current_password } }),
  restore: (id: number, current_password: string) =>
    api<AccountRow>(`/api/accounts/${id}/restore`, { method: 'POST', body: { current_password } }),
  block: (id: number, current_password: string) => api<void>(`/api/accounts/${id}/block`, { method: 'POST', body: { current_password } }),
  unblock: (id: number, current_password: string) => api<void>(`/api/accounts/${id}/unblock`, { method: 'POST', body: { current_password } }),
  role: (id: number, role: 'operator' | 'member', current_password: string) =>
    api<AccountRow>(`/api/accounts/${id}/role`, { method: 'PUT', body: { role, current_password } }),
  /** A one-time link with which the person sets a new password themselves; the operator never knows it. */
  resetLink: (id: number, days: number, current_password: string) =>
    api<{ link: string | null; sent?: boolean; expires_at: string }>(`/api/accounts/${id}/reset-link`, { method: 'POST', body: { days, current_password } }),
  rename: (id: number, name: string, current_password: string) =>
    api<AccountRow>(`/api/accounts/${id}/name`, { method: 'PUT', body: { name, current_password } }),
  displayName: (id: number, display_name: string, current_password: string) =>
    api<AccountRow>(`/api/accounts/${id}/display-name`, { method: 'PUT', body: { display_name, current_password } }),
  removeEmail: (id: number, current_password: string) =>
    api<AccountRow>(`/api/accounts/${id}/email`, { method: 'DELETE', body: { current_password } }),
  signOut: (id: number) => api<void>(`/api/accounts/${id}/sign-out`, { method: 'POST' }),
  resetOverview: (id: number) => api<FactorResetOverview>(`/api/accounts/${id}/totp/reset`),
  resetSecondFactor: (id: number, current_password: string, disconnect_devices = true, remove_passkeys = true) =>
    api<void>(`/api/accounts/${id}/totp/reset`, { method: 'POST', body: { current_password, disconnect_devices, remove_passkeys } }),
}

/** The operator's settings (``/api/settings``); the page's own cards read them typed (``settings/ServerCards``). */
export const settingsApi = {
  read: () => api<Record<string, unknown>>('/api/settings'),
  save: (change: Record<string, unknown>) => api<Record<string, unknown>>('/api/settings', { method: 'PUT', body: change }),
  mailTest: (to: string, language: string) => api<void>('/api/settings/mail-test', { method: 'POST', body: { to, language } }),
}

/** Server › Sign-in (konten 1.1.0): the switches with the module's rules and "Ready for the internet?". */
export const signInApi = {
  read: () => api<SignInSettingsView>('/api/server/sign-in'),
  save: (change: { password_login?: boolean; factor_required?: boolean; passkeys_allowed?: boolean }, current_password = '') =>
    api<SignInSettingsView>('/api/server/sign-in', { method: 'PUT', body: { ...change, current_password } }),
  readiness: () => api<Readiness>('/api/server/sign-in/readiness'),
}

/** The operator's sign-in providers (Settings, Server, Sign-in) and the authentik button. */
export type ProviderSpaces = {
  providers: { id: number; label: string; space_id: number | null; role: 'read' | 'edit' }[]
  spaces: { id: number; name: string }[]
}

export const oidcAdminApi = {
  providers: () => api<OidcProvider[]>('/api/oidc/admin/providers'),
  addProvider: (form: OidcProviderForm) => api<OidcProvider>('/api/oidc/admin/providers', { method: 'POST', body: form }),
  saveProvider: (id: number, form: OidcProviderForm) =>
    api<OidcProvider & { dropped: number }>(`/api/oidc/admin/providers/${id}`, { method: 'PUT', body: form }),
  removeProvider: (id: number) => api<OidcImpact>(`/api/oidc/admin/providers/${id}`, { method: 'DELETE' }),
  providerImpact: (id: number, issuer = '') =>
    api<OidcImpact>(`/api/oidc/admin/providers/${id}/impact${issuer ? `?issuer=${encodeURIComponent(issuer)}` : ''}`),
  orderProviders: (ids: number[]) => api<ProviderButton[]>('/api/oidc/admin/providers/order', { method: 'PUT', body: { ids } }),
  authentik: (url: string, token: string, confirm_issuer_change = false, public_url = '') =>
    api<AuthentikResult>('/api/oidc/authentik/setup', { method: 'POST', body: { url, token, confirm_issuer_change, public_url } }),
  /** What the authentik card shows about the public address. */
  authentikAddress: () => api<AuthentikAddress>('/api/oidc/authentik/address'),
  /** "Use it only": saves the address; 409 `public_url_change` asks first (send again with `confirm`). */
  authentikSaveAddress: (public_url: string, confirm = false) =>
    api<AuthentikAddress>('/api/oidc/authentik/address', { method: 'POST', body: { public_url, confirm } }),
  /** The space of every provider, and the spaces to choose from. */
  providerSpaces: () => api<ProviderSpaces>('/api/oidc/admin/spaces'),
  /** The space people get by signing in through the provider; null for none. */
  chooseSpace: (id: number, space_id: number | null, role: 'read' | 'edit') =>
    api<void>(`/api/oidc/admin/providers/${id}/space`, { method: 'PUT', body: { space_id, role } }),
  /** Takes an account's link to a provider, with the operator's own password. */
  unlinkAccount: (accountId: number, providerId: number, current_password: string) =>
    api<void>(`/api/oidc/admin/accounts/${accountId}/links/${providerId}`, { method: 'DELETE', body: { current_password } }),
}

export const spacesApi = {
  list: () => api<SpaceInfo[]>('/api/spaces'),
  create: (name: string, color?: string, icon?: string) => api<SpaceInfo>('/api/spaces', { method: 'POST', body: { name, color, icon } }),
  change: (id: number, change: { name?: string; color?: string; icon?: string }) => api<SpaceInfo>(`/api/spaces/${id}`, { method: 'PATCH', body: change }),
  trash: (id: number) => api<void>(`/api/spaces/${id}`, { method: 'DELETE' }),
}

/** A member as the operator's own dialog "Rights in …" lists it (`GET /api/spaces/{id}/members`). */
export type SpaceMember = { id: number; name: string; display_name: string; role: Role; you: boolean; blocked: boolean }

export type SpaceMembers = { space: string; space_id: number; members: SpaceMember[]; count: number; role: Role | null; beyond: boolean }

/** The routes by name the operator resets the rights of a space of others with (everybody in it is told). */
export const membersApi = {
  get: (space: number) => api<SpaceMembers>(`/api/spaces/${space}/members`),
  set: (space: number, name: string, role: Role) =>
    api<{ name: string; role: Role }>(`/api/spaces/${space}/members/${encodeURIComponent(name)}`, { method: 'PUT', body: { role } }),
  remove: (space: number, name: string) => api<void>(`/api/spaces/${space}/members/${encodeURIComponent(name)}`, { method: 'DELETE' }),
}

export type ApiToken = {
  id: number
  name: string
  level: 'read'
  prefix: string
  created_at: string
  last_used_at: string | null
  expires_at: string | null
  blocked: boolean
  /** The names of the spaces it may see; null: every space its account may read. */
  spaces: string[] | null
}
export type AnyApiToken = Omit<ApiToken, 'spaces'> & { account: string; spaces: number | null }

/** API tokens for programs (`/api/v1`); reading only. */
export const apiTokensApi = {
  list: () => api<{ allowed: boolean; tokens: ApiToken[]; second_factor_pending?: boolean }>('/api/api-tokens'),
  make: (name: string, spaces: number[] | null, days: number | null) =>
    api<{ token: ApiToken; secret: string }>('/api/api-tokens', { method: 'POST', body: { name, spaces, days } }),
  remove: (id: number) => api<void>(`/api/api-tokens/${id}`, { method: 'DELETE' }),
  every: () => api<AnyApiToken[]>('/api/admin/api-tokens'),
  block: (id: number) => api<AnyApiToken>(`/api/admin/api-tokens/${id}/block`, { method: 'POST' }),
}

export type Invite = {
  id: number
  role: string
  email: string
  display_name?: string
  /** The space it brings into, with `role` the right there (the operator's list); null: into nexcanvas only. */
  space?: string | null
  by: string | null
  created_at: string
  expires_at: string
  /** Run out, but not withdrawn yet: the operator's list keeps it, marked (konten 0.3.10). */
  expired?: boolean
}

export const boardsApi = {
  list: (query: { space?: number; deleted?: boolean } = {}) => api<BoardInfo[]>('/api/boards', { query }),
  read: (id: string) => api<BoardInfo>(`/api/boards/${id}`),
  create: (space_id: number, title: string, content?: unknown) => api<BoardInfo>('/api/boards', { method: 'POST', body: { space_id, title, content } }),
  change: (id: string, change: { title?: string; space_id?: number; icon?: string; color?: string }) => api<BoardInfo>(`/api/boards/${id}`, { method: 'PATCH', body: change }),
  copy: (id: string, title: string) => api<BoardInfo>(`/api/boards/${id}/copy`, { method: 'POST', body: { title } }),
  trash: (id: string) => api<void>(`/api/boards/${id}`, { method: 'DELETE' }),
  restore: (id: string) => api<BoardInfo>(`/api/boards/${id}/restore`, { method: 'POST' }),
  purge: (id: string) => api<void>(`/api/boards/${id}/purge`, { method: 'DELETE' }),
  favorite: (id: string, on: boolean) => api<{ favorite: boolean }>(`/api/boards/${id}/favorite`, { method: 'PUT', body: { on } }),
  visit: (id: string) => api<void>(`/api/boards/${id}/visit`, { method: 'POST' }),
  versions: (id: string) => api<{ id: number; created_at: string; authors: string; items: number }[]>(`/api/boards/${id}/versions`),
  restoreVersion: (id: string, version: number) => api<void>(`/api/boards/${id}/versions/${version}/restore`, { method: 'POST' }),
  /** Where the board downloads as JSON Canvas (a .canvas file, or a .zip when photos and files go along). */
  exportUrl: (id: string) => `/api/boards/${encodeURIComponent(id)}/export`,
  /** A new board from a JSON Canvas file (another nexcanvas, nexlore, Obsidian); a typed name wins over the file's. */
  fromFile: (space: number, file: File, title: string) =>
    upload<{ board: BoardInfo; items: number; lines: number; files: number; missing: string[]; skipped: number }>('/api/boards/from-file', { space_id: space, name: file.name, title }, file),
  importCanvas: (id: string, file: Blob, at: { x: number; y: number }) =>
    upload<{ items: number; lines: number; files: number; missing: string[]; skipped: number }>(`/api/boards/${encodeURIComponent(id)}/import`, { x: Math.round(at.x), y: Math.round(at.y) }, file),
  search: (q: string) => api<BoardInfo[]>('/api/search', { query: { q } }),
}

export const mediaApi = {
  upload: (space: number, file: File | Blob, name: string, onProgress?: (part: number) => void) =>
    upload<MediaInfo>('/api/media', { space, name }, file, onProgress),
}

/** Where a photo or file of a board is shown from. Only ever built from an id, never from what a board says. */
/** The password for an upload rides in a header, as base64 of its UTF-8: a header carries no umlauts. */
export function passwordHeader(password: string): string {
  let bytes = ''
  for (const byte of new TextEncoder().encode(password)) bytes += String.fromCharCode(byte)
  return btoa(bytes)
}

export function mediaUrl(id: string, preview = false): string {
  const safe = /^[A-Za-z0-9_-]{8,40}$/.test(id) ? id : 'invalid0'
  return `/api/media/${safe}${preview ? '?preview=1' : ''}`
}

export function avatarUrl(person: { id: number; avatar: string | null }): string | null {
  return person.avatar ? `/api/avatars/${person.id}?v=${encodeURIComponent(person.avatar)}` : null
}

/** The calls the module's boxes of "Sign-in and security" use (konten 1.4.0, `SecurityBoxes`); the routes stay these. */
export const securityCalls: SecurityCalls = {
  totpWaiting: () =>
    api<{ waiting: boolean } & Partial<Enrolment>>('/api/auth/totp/setup').then((held) =>
      held.waiting && held.secret && held.qr_svg ? { secret: held.secret, qr_svg: held.qr_svg, uri: held.uri, expires_at: held.expires_at } : null,
    ),
  totpBegin: () => api<Enrolment>('/api/auth/totp/begin', { method: 'POST' }),
  totpConfirm: (code, password) => api<{ recovery_codes: string[] }>('/api/auth/totp/confirm', { method: 'POST', body: { code, password } }),
  totpDisable: (password) => api('/api/auth/totp/disable', { method: 'POST', body: { password } }),
  recoveryCodes: (password) => api<{ recovery_codes: string[] }>('/api/auth/totp/recovery', { method: 'POST', body: { password } }),
  passkeys: () => passkeysApi.list(),
  passkeyBegin: (password) => passkeysApi.beginAdd(password),
  passkeyFinish: (step, credential, name) => passkeysApi.finishAdd(step.token ?? '', credential, name),
  passkeyRemove: (uid, password) => passkeysApi.remove(uid, password),
  sessions: () => authApi.sessions(),
  endSession: (uid) => authApi.endSession(uid),
  access: () => authApi.access().then((answer) => answer.access),
  disconnectAll: () => authApi.disconnectAll(),
  accessSeen: () => authApi.accessSeen(),
}
