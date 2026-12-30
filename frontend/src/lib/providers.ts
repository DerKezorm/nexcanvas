/** The ways to a sign-in provider (the shared sign-in module's start route, `vendor/nexoidc`): where its button leads,
 * and the fresh sign-in an account without a password needs before an act the server refused
 * (`fresh_sign_in_required`, `deps._fresh_from_provider`). */
import type { FreshSignIn } from '../vendor/nexkonten/SecurityBoxes'

/** Where a provider's button leads: its start, with the invitation or the page a direct link asked for. `fresh`: the
 * provider asks for the sign-in again instead of passing its running session through. */
export function startAddress(slug: string, { invite, next, fresh = false }: { invite?: string; next?: string; fresh?: boolean } = {}): string {
  const start = `/api/oidc/${encodeURIComponent(slug)}/start`
  if (invite) return `${start}?invite=${encodeURIComponent(invite)}`
  const query = [...(next && next !== '/' ? [`next=${encodeURIComponent(next)}`] : []), ...(fresh ? ['fresh=1'] : [])]
  return query.length ? `${start}?${query.join('&')}` : start
}

/** Off to the provider (a full page load: the way back comes to the server, not to this page). */
export function go(url: string): void {
  window.location.assign(url)
}

/** This page, to come back to; without what an earlier way back from a provider left in its address. */
function here(): string {
  const { pathname, search } = window.location
  const query = new URLSearchParams(search)
  query.delete('linked')
  query.delete('error')
  const rest = query.toString()
  return rest ? `${pathname}?${rest}` : pathname
}

/** The providers of the account where a refusal is about a fresh sign-in, there and back to this page; nothing for
 * every other refusal. */
export function signInAgain(error: unknown, t: (key: string, values?: Record<string, unknown>) => string): FreshSignIn[] {
  const { code, values } = (error ?? {}) as { code?: unknown; values?: { providers?: unknown } }
  if (code !== 'fresh_sign_in_required' || !Array.isArray(values?.providers)) return []
  return (values.providers as { slug: string; label: string }[]).map(({ slug, label }) => ({
    key: slug,
    label: t('oidc.login.button', { name: label }),
    go: () => go(startAddress(slug, { next: here(), fresh: true })),
  }))
}
