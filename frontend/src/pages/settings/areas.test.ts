/** The areas of the settings (plan "Einstellungen"): their order, who may open which, and that every address of 0.10.0
 * (`/settings?tab=…&sub=…`, `/account?tab=…`, `/about`) leads to the area that holds its cards now. */
import { AREAS, areasFor, formerAddress, resolveArea } from './areas'

describe('the areas of the settings', () => {
  it('stand in the order of the plan: My account, then the server', () => {
    expect(AREAS.map((area) => area.slug)).toEqual([
      'profile', 'security', 'appearance', 'spaces', 'shapes', 'notifications', 'connections',
      'general', 'server-connections', 'sign-in', 'mail', 'storage', 'server-shapes', 'accounts', 'log',
    ])
  })

  it('open the server only to the operator; a member asking for one lands at the start', () => {
    expect(areasFor('member').every((area) => area.group === 'account')).toBe(true)
    expect(resolveArea('log', 'member', '')).toEqual({ redirect: '/settings' })
    expect(resolveArea('log', 'operator', '')).toEqual({ area: 'log' })
    expect(resolveArea('about', 'member', '')).toEqual({ area: 'about' })
    expect(resolveArea(undefined, 'member', '')).toEqual({ area: 'profile' })
    expect(resolveArea('nothing', 'operator', '')).toEqual({ redirect: '/settings' })
    // The area "Teams" of 0.11.0 went with the teams (0.12.0): its address leads to the spaces.
    expect(resolveArea('teams', 'member', '')).toEqual({ redirect: '/settings/spaces' })
  })

  it('lead "Einrichten" of another nex app (Server › General #nex-apps) to Server › Connections', () => {
    expect(resolveArea('general', 'operator', '', '#nex-apps')).toEqual({ redirect: '/settings/server-connections#nex-apps' })
    expect(resolveArea('general', 'operator', '', '')).toEqual({ area: 'general' })
    expect(resolveArea('general', 'member', '', '#nex-apps')).toEqual({ redirect: '/settings' })
  })

  it('lead every tab of /settings of 0.10.0 to its area, with what else the address carried', () => {
    const cases: [string, string][] = [
      ['', '/settings'],
      ['?tab=general', '/settings/appearance'],
      ['?tab=looks', '/settings/appearance'],
      ['?tab=spaces', '/settings/spaces'],
      ['?tab=spaces&packages=4', '/settings/spaces?packages=4'],
      ['?tab=teams', '/settings/spaces'],
      ['?tab=server', '/settings/general'],
      ['?tab=server&sub=accounts', '/settings/accounts'],
      ['?tab=server&sub=signin', '/settings/sign-in'],
      ['?tab=server&sub=shares', '/settings/general'],
      ['?tab=server&sub=api', '/settings/server-connections'],
      ['?tab=server&sub=files', '/settings/general'],
      ['?tab=server&sub=shapes', '/settings/server-shapes'],
      ['?tab=server&sub=backups', '/settings/storage'],
      ['?tab=server&sub=languages', '/settings/general'],
      ['?tab=server&sub=log', '/settings/log'],
    ]
    expect(cases.map(([search]) => formerAddress('/settings', search, 'operator'))).toEqual(cases.map(([, to]) => to))
    // Through the page itself: `/settings?tab=…` is the address of before, `/settings` alone the start.
    expect(resolveArea(undefined, 'operator', '?tab=server&sub=backups')).toEqual({ redirect: '/settings/storage' })
    // A member never reaches a part of the server by an old link.
    expect(formerAddress('/settings', '?tab=server&sub=log', 'member')).toBe('/settings/profile')
  })

  it('lead /account and /about of 0.10.0 to their areas; back from a provider to Security', () => {
    expect(formerAddress('/account', '', 'member')).toBe('/settings/profile')
    expect(formerAddress('/account', '?tab=security', 'member')).toBe('/settings/security')
    expect(formerAddress('/account', '?tab=connections', 'member')).toBe('/settings/connections')
    expect(formerAddress('/account', '?tab=shapes', 'member')).toBe('/settings/shapes')
    expect(formerAddress('/account', '?linked=entra', 'member')).toBe('/settings/security?linked=entra')
    expect(formerAddress('/account', '?error=oidc_state', 'member')).toBe('/settings/security?error=oidc_state')
    expect(formerAddress('/about', '', 'member')).toBe('/settings/about')
    expect(resolveArea(undefined, 'member', '?linked=entra')).toEqual({ redirect: '/settings/security?linked=entra' })
  })
})
