/**
 * The own account: Profile and Security from the shared account module (`vendor/nexkonten`, laid out as in every nex
 * app, `settings/AccountTab.tsx`), Connections (API tokens for programs) and Shapes (which packages the own library
 * shows). The tab stands in the address (`?tab=`); back from linking a provider (`?linked=`, `?error=`) the page shows
 * Security.
 */
import { Plug, Shapes, Shield, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import { ApiTokens } from '../components/ApiTokens'
import { LibraryChoice } from '../components/LibraryChoice'
import { useTitle } from '../lib/title'
import { useAuth } from '../state/auth'
import { AccountTab } from './settings/AccountTab'
import { TabRow, type Tab } from './settings/ui'

type Part = 'profile' | 'security' | 'connections' | 'shapes'
const PARTS: Part[] = ['profile', 'security', 'connections', 'shapes']

export function AccountPage() {
  const { t } = useTranslation()
  const { me } = useAuth()
  useTitle(t('me.title'))
  const [params, setParams] = useSearchParams()
  const asked = params.get('tab') as Part | null
  // Back from the provider (linking the account): its answer stands on the security tab.
  const part: Part = asked && PARTS.includes(asked) ? asked : params.get('linked') || params.get('error') ? 'security' : 'profile'

  if (!me) return null

  const tabs: Tab<Part>[] = [
    { value: 'profile', label: t('me.tabs.profile'), icon: UserRound },
    { value: 'security', label: t('me.tabs.security'), icon: Shield },
    { value: 'connections', label: t('me.tabs.connections'), icon: Plug },
    { value: 'shapes', label: t('me.tabs.shapes'), icon: Shapes },
  ]

  return (
    <main className="nc-scroll min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-6 px-6 py-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-mist-100">{t('me.title')}</h1>
        </div>
        <TabRow
          tabs={tabs}
          active={part}
          onChange={(value) => setParams(value === 'profile' ? {} : { tab: value }, { replace: true })}
          label={t('me.title')}
        />
        {(part === 'profile' || part === 'security') && <AccountTab part={part} />}
        {part === 'connections' && <ApiTokens />}
        {part === 'shapes' && <LibraryChoice me={me} />}
      </div>
    </main>
  )
}
