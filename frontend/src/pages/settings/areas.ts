/**
 * Where the pages of the account and of the server stand, by the names the shared modules use (`security`,
 * `sign-in`, …). nexcanvas keeps its tabs for now (`/account?tab=…`, `/settings?tab=server&sub=…`); the areas of
 * the plan "Einstellungen" (`/settings/<slug>`) come with the next step of the module pass, and only this map changes.
 */
export type AreaSlug = 'profile' | 'security' | 'connections' | 'sign-in' | 'mail' | 'accounts'

const PATHS: Record<AreaSlug, string> = {
  profile: '/account',
  security: '/account?tab=security',
  connections: '/account?tab=connections',
  'sign-in': '/settings?tab=server&sub=signin',
  mail: '/settings?tab=server&sub=accounts',
  accounts: '/settings?tab=server&sub=accounts',
}

export function areaPath(slug: AreaSlug): string {
  return PATHS[slug]
}
