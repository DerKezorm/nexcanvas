/**
 * The areas of the settings, each with its own address (`/settings/<slug>`, plan "Einstellungen"): "Mein Konto" for
 * every account (Profile, Security, Appearance, then nexcanvas' own Spaces and Shapes, Connections), "Server" for
 * the operator only (General, Connections, Sign-in, Mail, Storage and backups, nexcanvas' own Shapes for everybody,
 * Accounts, Log), and "Über nexcanvas" (`/settings/about`) for everyone, set apart at the end. Titles and lines of the
 * shared areas come from the ui kit (`areaText`); nexcanvas' own keep theirs (`settings.areas.<slug>`). Since 0.12.0
 * (teilen 0.1.3) the shared area "Benachrichtigungen" after nexcanvas' own ones, as nexlore has it: the mail way and the
 * switch of the mail when somebody shares a space (nexcanvas' notices stand in the app).
 *
 * The addresses of 0.10.0 lead to their area: `/account?tab=…`, `/settings?tab=…&sub=…`, `/about`
 * (`formerAddress`), with what else they carried (`?packages=` of a space, `?linked=` of a provider). The area "Teams" of
 * 0.11.0 went with the teams in 0.12.0; its addresses lead to Spaces.
 */
import { Box, Shapes } from 'lucide-react'

import type { Me } from '../../api/client'
import type { IconLike } from '../../vendor/nexui'

type Role = Me['role']

export type AreaSlug =
  | 'profile'
  | 'security'
  | 'appearance'
  | 'spaces'
  | 'shapes'
  | 'notifications'
  | 'connections'
  | 'general'
  | 'server-connections'
  | 'sign-in'
  | 'mail'
  | 'storage'
  | 'server-shapes'
  | 'accounts'
  | 'log'
  | 'about'
export type AreaGroup = 'account' | 'server'

/** `own`: an area of nexcanvas alone, its title and line under `settings.areas.<slug>` of nexcanvas' words. */
export type Area = { slug: AreaSlug; group: AreaGroup; icon: IconLike; own?: boolean }

/** In the order of the navigation (plan "Einstellungen", "Reihenfolge Mein Konto" and "Reihenfolge Server"). */
export const AREAS: Area[] = [
  { slug: 'profile', group: 'account', icon: 'UserRound' },
  { slug: 'security', group: 'account', icon: 'ShieldCheck' },
  { slug: 'appearance', group: 'account', icon: 'Palette' },
  { slug: 'spaces', group: 'account', icon: Box, own: true },
  { slug: 'shapes', group: 'account', icon: Shapes, own: true },
  { slug: 'notifications', group: 'account', icon: 'Bell' },
  { slug: 'connections', group: 'account', icon: 'Plug' },
  { slug: 'general', group: 'server', icon: 'SlidersHorizontal' },
  { slug: 'server-connections', group: 'server', icon: 'Plug' },
  { slug: 'sign-in', group: 'server', icon: 'KeyRound' },
  { slug: 'mail', group: 'server', icon: 'Mail' },
  { slug: 'storage', group: 'server', icon: 'HardDrive' },
  { slug: 'server-shapes', group: 'server', icon: Shapes, own: true },
  { slug: 'accounts', group: 'server', icon: 'Users' },
  { slug: 'log', group: 'server', icon: 'ScrollText' },
]

export const GROUPS: AreaGroup[] = ['account', 'server']

/** "Über nexcanvas": an area of every account, below the groups (its `group` only says who may open it). */
export const ABOUT_AREA: Area = { slug: 'about', group: 'account', icon: 'Info' }

export function findArea(slug: AreaSlug): Area | undefined {
  return slug === ABOUT_AREA.slug ? ABOUT_AREA : AREAS.find((area) => area.slug === slug)
}

/** The areas an account may open: the operator all, a member those of its own account. */
export function areasFor(role: Role | undefined): Area[] {
  return role === 'operator' ? AREAS : AREAS.filter((area) => area.group === 'account')
}

export function areaPath(slug: AreaSlug): string {
  return `/settings/${slug}`
}

/** The tabs of `/settings` in 0.10.0 (`?tab=`), and the parts of its tab "Server" (`&sub=`). */
const FORMER_TABS: Record<string, AreaSlug> = { general: 'appearance', looks: 'appearance', spaces: 'spaces', teams: 'spaces', server: 'general' }
const FORMER_PARTS: Record<string, AreaSlug> = {
  accounts: 'accounts',
  signin: 'sign-in',
  shares: 'general',
  api: 'server-connections',
  files: 'general',
  shapes: 'server-shapes',
  backups: 'storage',
  languages: 'general',
  log: 'log',
}
/** The tabs of `/account` in 0.10.0 (`?tab=`). */
const FORMER_ACCOUNT: Record<string, AreaSlug> = { profile: 'profile', security: 'security', connections: 'connections', shapes: 'shapes' }

/** What an old address carried besides its tab, kept on the way (a space's packages, a provider's answer). */
function rest(params: URLSearchParams, drop: string[]): string {
  const kept = new URLSearchParams(params)
  for (const name of drop) kept.delete(name)
  const text = kept.toString()
  return text ? `?${text}` : ''
}

/**
 * Where an address of 0.10.0 leads: `/account?tab=…` (Profile, Security, Connections, Shapes; back from a provider
 * `?linked=`/`?error=` on Security), `/settings?tab=…&sub=…` (General and Look become Appearance, the parts of Server
 * their areas), `/about`. A member asking for a part of the server lands on the profile.
 */
export function formerAddress(path: '/account' | '/settings' | '/about', search: string, role: Role | undefined): string {
  if (path === '/about') return areaPath('about')
  const params = new URLSearchParams(search)
  const allowed = (slug: AreaSlug) => slug === 'about' || areasFor(role).some((area) => area.slug === slug)
  if (path === '/account') {
    const tab = params.get('tab') ?? ''
    const slug = FORMER_ACCOUNT[tab] ?? (params.has('linked') || params.has('error') ? 'security' : 'profile')
    return areaPath(slug) + rest(params, ['tab'])
  }
  const tab = params.get('tab') ?? ''
  const sub = params.get('sub') ?? ''
  const slug = tab === 'server' ? (FORMER_PARTS[sub] ?? 'general') : (FORMER_TABS[tab] ?? null)
  if (slug === null) return '/settings' + rest(params, ['tab', 'sub'])
  return (allowed(slug) ? areaPath(slug) : areaPath('profile')) + rest(params, ['tab', 'sub'])
}

/**
 * Where an address of the settings leads: the area itself, or the address to go to instead (an address of before, an
 * area the account may not open, which goes to the settings' start). `/settings` alone shows the profile (and on a
 * phone the list). The answer of a provider after linking (`?linked=`, `?error=`) belongs to Security.
 */
/** Cards that stood under Server › General in the other nex apps before E67: a link of their "Einrichten" (verbinden's
 * `PARTNER_OPERATOR_PAGE`, `/settings/general#nex-apps`) lands at Server › Connections. */
const MOVED_FROM_GENERAL = new Set(['#nex-apps', '#interfaces'])

export function resolveArea(asked: string | undefined, role: Role | undefined, search: string, hash = ''): { area: AreaSlug } | { redirect: string } {
  const allowed = areasFor(role)
  if (asked === 'general' && MOVED_FROM_GENERAL.has(hash) && allowed.some((area) => area.slug === 'server-connections')) {
    return { redirect: areaPath('server-connections') + search + hash }
  }
  if (asked === undefined) {
    const params = new URLSearchParams(search)
    if (params.has('tab')) return { redirect: formerAddress('/settings', search, role) }
    if (params.has('linked') || params.has('error')) return { redirect: areaPath('security') + search }
    return { area: 'profile' }
  }
  if (asked === ABOUT_AREA.slug || allowed.some((area) => area.slug === asked)) return { area: asked as AreaSlug }
  // The area "Teams" of 0.11.0: teams went in 0.12.0, their rights are shares in the spaces.
  if (asked === 'teams') return { redirect: areaPath('spaces') }
  return { redirect: '/settings' }
}
