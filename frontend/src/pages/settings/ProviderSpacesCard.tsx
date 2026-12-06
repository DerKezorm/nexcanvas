/**
 * Server › Sign-in, after the providers: the space people get by signing in through a provider, so that nobody has to be
 * let in by hand. One space and right per provider, saved together: a right once given is not taken back by a lower one. No card while there is no provider.
 */
import { Box } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { oidcAdminApi, type ProviderSpaces } from '../../api/client'
import { Button, Card, SelectField } from '../../vendor/nexui'
import { useAction } from './actions'
import { Outcome } from './Outcome'

type Right = 'read' | 'edit'

function ProviderRow({ provider, spaces, busy, save }: {
  provider: ProviderSpaces['providers'][number]
  spaces: ProviderSpaces['spaces']
  busy: boolean
  save: (space: number | null, role: Right) => void
}) {
  const { t } = useTranslation()
  const [space, setSpace] = useState(provider.space_id)
  const [role, setRole] = useState<Right>(provider.role)
  const changed = space !== provider.space_id || (space !== null && role !== provider.role)

  return (
    <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <SelectField
        label={t('server.providerSpaces.space', { name: provider.label })}
        value={String(space ?? '')}
        disabled={busy}
        options={[{ value: '', label: t('server.providerSpaces.none') }, ...spaces.map((s) => ({ value: String(s.id), label: s.name }))]}
        onChange={(event) => setSpace(Number(event.target.value) || null)}
        data-testid={`provider-space-${provider.id}`}
      />
      <SelectField
        label={t('server.providerSpaces.right')}
        value={role}
        disabled={busy || space === null}
        options={[
          { value: 'edit', label: t('roles.edit') },
          { value: 'read', label: t('roles.read') },
        ]}
        onChange={(event) => setRole(event.target.value === 'read' ? 'read' : 'edit')}
        data-testid={`provider-space-right-${provider.id}`}
      />
      <Button kind="secondary" icon="Check" busy={busy} disabled={!changed} onClick={() => save(space, role)}>
        {t('common.save')}
      </Button>
    </div>
  )
}

export function ProviderSpacesCard() {
  const { t } = useTranslation()
  const [view, setView] = useState<ProviderSpaces | null>(null)
  const { busy, problem, done, run } = useAction()
  useEffect(() => {
    oidcAdminApi.providerSpaces().then(setView, () => undefined)
  }, [])
  if (!view || view.providers.length === 0) return null

  const choose = (id: number, space: number | null, role: Right) =>
    run(async () => {
      await oidcAdminApi.chooseSpace(id, space, role)
      setView(await oidcAdminApi.providerSpaces())
    }, t('settings.saved'))

  return (
    <Card id="provider-spaces" icon={Box} title={t('server.providerSpaces.title')} subtitle={t('server.providerSpaces.hint')}>
      <div className="flex flex-col gap-3">
        {view.providers.map((provider) => (
          <ProviderRow
            key={[provider.id, provider.space_id, provider.role].join()}
            provider={provider}
            spaces={view.spaces}
            busy={busy}
            save={(space, role) => void choose(provider.id, space, role)}
          />
        ))}
        <Outcome problem={problem} done={done} />
      </div>
    </Card>
  )
}
