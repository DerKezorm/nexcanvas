/**
 * Settings (plan "Einstellungen") in the frame of the ui kit: `SettingsLayout` with `SettingsNav` (the account at the
 * top, "Mein Konto", "Server" for the operator, "Über nexcanvas" set apart at the end) and one `SettingsPage` per area:
 * its title, one line, then only cards. Each area has its own address (`/settings/<slug>`, `areas.ts`). `/settings`
 * alone is the list on a phone and the profile beside the navigation on a wider page. An area someone may not open, or
 * an address of 0.10.0 (`/settings?tab=…`, `/account?tab=…`, `/about`), leads on with the address replaced, so the
 * navigation always marks where one is.
 */
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'

import { Avatar } from '../components/Avatar'
import { useTitle } from '../lib/title'
import { useAuth } from '../state/auth'
import { areaText, languageOf, NEXUI_TEXTS, NexuiLanguage, SettingsLayout, SettingsNav, SettingsPage as AreaFrame, type SettingsGroup } from '../vendor/nexui'
import { ABOUT_AREA, areaPath, areasFor, findArea, formerAddress, GROUPS, resolveArea, type Area } from './settings/areas'
import { AreaContent, GENERAL_PARTS } from './settings/SettingsAreas'

const APP = 'nexcanvas'

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const { tab: asked } = useParams()
  const { search, hash } = useLocation()
  const where = resolveArea(asked, me?.role, search, hash)
  const area = 'area' in where ? findArea(where.area) : undefined
  const things = t('settings.things')
  const thingsDative = t('settings.thingsDative')
  const words = (info: Area) =>
    info.own
      ? { title: t(`settings.areas.${info.slug}.title`), text: t(`settings.areas.${info.slug}.text`) }
      : (areaText(NEXUI_TEXTS[languageOf(i18n.language)], info.slug, { app: APP, things, thingsDative }) ?? { title: info.slug, text: '' })
  const title = area ? words(area).title : ''
  useTitle(area ? `${title} · ${t('settings.title')}` : t('settings.title'))
  if (!me) return null
  if ('redirect' in where) return <Navigate to={where.redirect} replace />
  if (!area) return null
  const areas = areasFor(me.role)
  const groups: SettingsGroup[] = GROUPS.map((group) => ({
    id: group,
    areas: areas
      .filter((entry) => entry.group === group)
      .map((entry) => ({ slug: entry.slug, icon: entry.icon, href: areaPath(entry.slug), title: entry.own ? words(entry).title : undefined })),
  }))
  const shown = me.display_name || me.name
  const own = area.own ? words(area) : null
  return (
    <main className="nc-scroll min-w-0 flex-1 overflow-y-auto">
      <NexuiLanguage language={i18n.language}>
        <SettingsLayout
          list={asked === undefined}
          back="/settings"
          link={Link}
          nav={
            <SettingsNav
              app={APP}
              things={things}
              thingsDative={thingsDative}
              groups={groups}
              about={{ href: areaPath(ABOUT_AREA.slug), slug: ABOUT_AREA.slug }}
              current={area.slug}
              account={{ name: shown, role: t(`roles.${me.role}`), picture: <Avatar person={me} className="h-10 w-10 text-base" /> }}
              link={Link}
            />
          }
        >
          <AreaFrame slug={area.slug} app={APP} things={things} thingsDative={thingsDative} title={own?.title} subtitle={own?.text} parts={area.slug === 'general' ? GENERAL_PARTS : undefined}>
            <AreaContent key={area.slug} area={area.slug} />
          </AreaFrame>
        </SettingsLayout>
      </NexuiLanguage>
    </main>
  )
}

/** The addresses of 0.10.0 outside `/settings`: `/account?tab=…` and `/about` lead to their area. */
export function FormerAddress({ path }: { path: '/account' | '/about' }) {
  const { me } = useAuth()
  const { search } = useLocation()
  return <Navigate to={formerAddress(path, search, me?.role)} replace />
}
