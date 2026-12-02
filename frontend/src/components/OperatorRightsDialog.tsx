/**
 * The operator's rights in a space of others (0.12.0, as nexlore's "Rights in …"): a space the operator manages only
 * through its powers is not shared with it, so the dialog "Share" of the module does not know it there. Here it sees
 * the members and their rights, changes or takes out a member and puts an account in by its username; it cannot give
 * itself a right. Every member and the account concerned are told under "New" (`routers/members.py`). New people are
 * invited under Settings › Server › Accounts, as everywhere (decision 6 of the plan "Teilen – Modul").
 */
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { membersApi, type Role, type SpaceMembers } from '../api/client'
import { Outcome } from '../pages/settings/Outcome'
import { useAction } from '../pages/settings/actions'
import { Badge, Button, Dialog, Field, Row, Rows, SelectField } from '../vendor/nexui'

const ROLES: Role[] = ['read', 'edit', 'manage']

export function OperatorRightsDialog({ spaceId, name, onChange, onClose }: { spaceId: number; name: string; onChange?: () => void; onClose: () => void }) {
  const { t } = useTranslation()
  const [data, setData] = useState<SpaceMembers | null>(null)
  const [person, setPerson] = useState('')
  const [personRole, setPersonRole] = useState<Role>('read')
  const { busy, problem, run } = useAction()
  const load = useCallback(() => run(async () => setData(await membersApi.get(spaceId))), [run, spaceId])
  useEffect(() => {
    void load()
  }, [load])
  const options = ROLES.map((role) => ({ value: role, label: t(`roles.${role}`) }))
  const changed = async () => {
    await load()
    onChange?.()
  }

  return (
    <Dialog title={t('members.title', { space: data?.space ?? name })} closeLabel={t('common.close')} onClose={onClose} wide testId="operator-rights">
      <p className="m-0 mb-3 text-sm text-[var(--nexui-text-muted)]">{t('members.resetOnly')}</p>
      {data && data.members.length === 0 ? (
        <p className="m-0 text-sm text-[var(--nexui-text-muted)]">{t('members.none')}</p>
      ) : (
        <Rows>
          {(data?.members ?? []).map((member) => (
            <Row
              key={member.id}
              name={member.display_name}
              sub={member.display_name !== member.name ? member.name : undefined}
              badge={member.blocked ? <Badge tone="danger">{t('members.blocked')}</Badge> : undefined}
              action={
                <span className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={t('members.roleOf', { name: member.display_name })}
                    value={member.role}
                    disabled={busy}
                    onChange={(event) => {
                      const role = event.target.value as Role
                      void run(async () => {
                        await membersApi.set(spaceId, member.name, role)
                        await changed()
                      })
                    }}
                    className="rounded-md border border-[var(--nexui-border)] bg-[var(--nexui-surface)] px-2 py-1 text-xs"
                    data-testid={`operator-role-${member.name}`}
                  >
                    {options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    kind="danger"
                    icon="UserX"
                    busy={busy}
                    aria-label={t('members.remove', { name: member.display_name })}
                    onClick={() =>
                      void run(async () => {
                        await membersApi.remove(spaceId, member.name)
                        await changed()
                      })
                    }
                    testId={`operator-remove-${member.name}`}
                  >
                    {t('members.removeShort')}
                  </Button>
                </span>
              }
              testId={`operator-member-${member.name}`}
            />
          ))}
        </Rows>
      )}
      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const wanted = person.trim()
          if (!wanted) return
          void run(async () => {
            await membersApi.set(spaceId, wanted, personRole)
            setPerson('')
            await changed()
          })
        }}
      >
        <div className="min-w-40 flex-1">
          <Field label={t('members.name')} value={person} onChange={(event) => setPerson(event.target.value)} autoComplete="off" data-testid="operator-add-name" />
        </div>
        <SelectField label={t('members.role')} value={personRole} options={options} onChange={(event) => setPersonRole(event.target.value as Role)} />
        <Button type="submit" kind="primary" icon="UserPlus" busy={busy} testId="operator-add">
          {t('members.add')}
        </Button>
      </form>
      <Outcome problem={problem} />
    </Dialog>
  )
}
