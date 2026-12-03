/**
 * What each area of the settings shows, in the order of the plan "Einstellungen": only cards. The cards stay in their
 * files (`AccountTab`, `AppearanceArea`, `SpacesArea`, `NotificationsArea`, `GeneralCards`, `SignInArea`, `ServerCards`, `StorageArea`,
 * `AccountsTab`, `LogCard`, `AboutArea`, `tokens/KeysCards`); an area only picks them.
 */
import { useTranslation } from 'react-i18next'

import { AppsArea, AppsOperator } from '../../connect/AppsArea'
import { ImmichAccountCard, ImmichServerCard } from '../../immich/Cards'
import { InstallCard } from '../../pwa/InstallCard'
import { AllKeys, ConnectionKeys, Interfaces } from '../../tokens/KeysCards'
import { Button, Notice, type GeneralPart } from '../../vendor/nexui'
import { AboutArea } from './AboutArea'
import { AccountsTab } from './AccountsTab'
import { AccountTab } from './AccountTab'
import { AppearanceArea } from './AppearanceArea'
import type { AreaSlug } from './areas'
import { FeaturesCard, LanguagesCard, LimitsCard } from './GeneralCards'
import { LogCard } from './LogCard'
import { NotificationsArea } from './NotificationsArea'
import { AllSpacesCard, MailCard, useServerSettings } from './ServerCards'
import { SignInArea } from './SignInArea'
import { ServerShapesArea, ShapesArea, SpacesArea } from './SpacesArea'
import { StorageArea } from './StorageArea'

/** The cards of Server › General, in the order they stand (ui 1.1.3, U-3): the area's line names exactly these. No card
 * "Web Push" (nexcanvas has no browser notices); "Schnittstellen" stands under Server › Connections (E67). */
// eslint-disable-next-line react-refresh/only-export-components
export const GENERAL_PARTS: readonly GeneralPart[] = ['limits', 'features', 'languages']

export function AreaContent({ area }: { area: AreaSlug }) {
  switch (area) {
    case 'profile':
    case 'security':
      return <AccountTab part={area} />
    case 'appearance':
      return <AppearanceArea />
    case 'spaces':
      return <SpacesArea />
    case 'shapes':
      return <ShapesArea />
    case 'notifications':
      return <NotificationsArea />
    case 'connections':
      // "Auf diesem Gerät installieren" first, where nextime has it (after its devices, which nexcanvas has none of);
      // then the other nex apps (module verbinden), Immich, the keys: the order of nexnotes.
      return (
        <>
          <InstallCard />
          <AppsArea />
          <ImmichAccountCard />
          <ConnectionKeys />
        </>
      )
    case 'general':
      return <GeneralArea />
    case 'server-connections':
      // "Andere nex-Apps" first, then Immich, then "Schnittstellen", as in nexnotes.
      return (
        <>
          <AppsOperator />
          <ImmichServerCard />
          <Interfaces />
        </>
      )
    case 'sign-in':
      return <SignInArea />
    case 'mail':
      return <MailCard />
    case 'storage':
      return <StorageArea />
    case 'server-shapes':
      return <ServerShapesArea />
    case 'accounts':
      return (
        <>
          <AccountsTab />
          <AllKeys />
          <AllSpacesCard />
        </>
      )
    case 'log':
      return <LogCard />
    case 'about':
      return <AboutArea />
  }
}

/** Server › General: the server's own settings, read once for its cards. */
function GeneralArea() {
  const { t } = useTranslation()
  const server = useServerSettings()
  if (!server.settings) {
    if (!server.problem) return null
    return (
      <Notice tone="danger" testId="server-settings-failed">
        <span className="flex flex-wrap items-center justify-between gap-3">
          <span>{t('errors.network')}</span>
          <Button kind="secondary" icon="RotateCcw" onClick={() => void server.reload()} testId="server-settings-retry">
            {t('common.retry')}
          </Button>
        </span>
      </Notice>
    )
  }
  return (
    <>
      <LimitsCard server={server} />
      <FeaturesCard server={server} />
      <LanguagesCard />
    </>
  )
}
