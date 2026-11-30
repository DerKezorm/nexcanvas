/**
 * Teams: who works together, the same in every app of the family. The operator makes them;
 * the lead of a team changes its members when the operator allows it (off from the start). A space gives a team a right, and then everybody in it has that right.
 * Everybody on the server sees everybody.
 */
import { UsersRound } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { api, authApi, directoryApi, spacesApi, type Directory, type Person, type Role, type Team } from '../api/client'
import { useBoards, type Space } from '../board/store'
import { useAction } from '../pages/settings/actions'
import { Outcome } from '../pages/settings/Outcome'
import { useAuth } from '../state/auth'
import { Badge, Button, Buttons, Card, CheckboxRow, Dialog, Field, Row, Rows } from '../vendor/nexui'
import { Avatar, letterColors } from './Avatar'
import { COLOR_NAMES, SPACE_COLORS } from './NewSpaceDialog'
import { Quiet, RowSelect } from './KitExtras'

const ROLES: Role[] = ['read', 'write', 'manage']

/** People and teams from the server, loaded once per page and again after a change. */
// eslint-disable-next-line react-refresh/only-export-components
export function useDirectory() {
  const [directory, setDirectory] = useState<Directory | null>(null)
  const reload = useCallback(async () => {
    setDirectory(await directoryApi.get())
  }, [])
  useEffect(() => {
    directoryApi.get().then(setDirectory, () => undefined)
  }, [])
  const person = (id: number): Person | undefined => directory?.people.find((p) => p.id === id)
  const team = (id: number): Team | undefined => directory?.teams.find((t) => t.id === id)
  return { directory, reload, person, team }
}

export function TeamBadge({ team, className = 'h-6 w-6 text-[11px]' }: { team: { name: string; color: string }; className?: string }) {
  return (
    <span
      title={team.name}
      className={'grid shrink-0 place-items-center rounded-md font-bold ' + className}
      style={letterColors(team.color)}
    >
      {team.name.trim()[0]?.toUpperCase()}
    </span>
  )
}

/** Settings, tab Teams. */
export function TeamsCard() {
  const { t } = useTranslation()
  const { me, setMe } = useAuth()
  const operator = me?.role === 'operator'
  const { directory, reload, person } = useDirectory()
  const [editing, setEditing] = useState<Team | 'new' | null>(null)
  const teams = directory?.teams ?? []
  // Whether leads change their teams: the operator's switch.
  const [leadsEdit, setLeadsEdit] = useState<boolean | null>(null)
  const switching = useAction()
  useEffect(() => {
    if (operator) api<{ team_leads_edit: boolean }>('/api/settings').then((s) => setLeadsEdit(s.team_leads_edit), () => undefined)
  }, [operator])
  return (
    <Card id="teams" icon={UsersRound} title={t('settings.tabs.teams')} subtitle={t('teams.text')}>
      {operator && leadsEdit !== null && (
        <CheckboxRow
          label={t('teams.leadsSwitch')}
          hint={t('teams.leadsSwitchHint')}
          checked={leadsEdit}
          disabled={switching.busy}
          testId="teams-leads-edit"
          onChange={(value) => {
            const before = leadsEdit
            setLeadsEdit(value)
            void switching
              .run(async () => {
                const saved = await api<{ team_leads_edit: boolean }>('/api/settings', { method: 'PUT', body: { team_leads_edit: value } })
                setLeadsEdit(saved.team_leads_edit)
                setMe(await authApi.me())
              })
              .then((ok) => {
                if (!ok) setLeadsEdit(before)
              })
          }}
        />
      )}
      <Outcome problem={switching.problem} />
      {directory && teams.length === 0 && <Quiet>{t('teams.none')}</Quiet>}
      {teams.length > 0 && (
        <Rows label={t('settings.tabs.teams')} testId="teams">
          {teams.map((team) => {
            const mayChange = operator || (!!me?.may_edit_led_teams && team.lead === directory?.me && team.source === 'local')
            const lead = team.lead ? person(team.lead) : undefined
            return (
              <Row
                key={team.id}
                lead={<TeamBadge team={team} className="h-8 w-8 text-xs" />}
                name={team.name}
                badge={team.source === 'admin' ? <Badge tone="accent">{t('teams.fromAdmin')}</Badge> : undefined}
                sub={`${lead ? t('teams.lead', { name: lead.display_name }) : t('teams.noLead')} · ${t('teams.size', { count: team.size })}`}
                detail={
                  <span className="hidden -space-x-1.5 sm:flex">
                    {team.members.slice(0, 8).map((id) => {
                      const p = person(id)
                      return p ? <Avatar key={id} person={p} className="h-6 w-6 text-[11px]" ring /> : null
                    })}
                  </span>
                }
                action={
                  mayChange ? (
                    <Button size="sm" kind="secondary" icon="Pencil" onClick={() => setEditing(team)} testId={`team-edit-${team.id}`}>
                      {t('teams.edit')}
                    </Button>
                  ) : undefined
                }
                testId={`team-${team.id}`}
              />
            )
          })}
        </Rows>
      )}
      {operator && (
        <Buttons>
          <Button kind="secondary" icon="Plus" onClick={() => setEditing('new')} testId="team-new">
            {t('teams.new')}
          </Button>
          <InviteButton />
        </Buttons>
      )}
      {editing && directory && (
        <TeamDialog
          team={editing === 'new' ? null : editing}
          operator={operator}
          people={directory.people}
          onClose={() => setEditing(null)}
          onSaved={reload}
        />
      )}
    </Card>
  )
}

/** To the invitations (Settings, Server, Accounts), for the operator: who has no account cannot be in a team. */
function InviteButton() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <Button kind="secondary" icon="Mail" onClick={() => navigate('/settings/accounts')}>
      {t('teams.invite')}
    </Button>
  )
}

function TeamDialog({ team, operator, people, onClose, onSaved }: { team: Team | null; operator: boolean; people: Person[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation()
  const [name, setName] = useState(team?.name ?? '')
  const [color, setColor] = useState(team?.color ?? SPACE_COLORS[0])
  const [members, setMembers] = useState<number[]>(team?.members ?? [])
  const [lead, setLead] = useState<number | null>(team?.lead ?? null)
  const [confirming, setConfirming] = useState(false)
  const action = useAction()
  const label = 'm-0 mb-1 block p-0 text-sm leading-5 font-medium text-[var(--nexui-text)]'
  const save = () =>
    void action.run(async () => {
      if (team) await directoryApi.change(team.id, operator ? { name, color, members, lead } : { members })
      else await directoryApi.create({ name, color, members, lead })
      await onSaved()
      onClose()
    })
  const remove = () =>
    void action.run(async () => {
      if (!team) return
      await directoryApi.remove(team.id)
      await onSaved()
      onClose()
    })
  return (
    <Dialog title={team ? team.name : t('teams.new')} onClose={onClose} closeLabel={t('common.close')} testId="team-dialog">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {operator && (
          <>
            <Field label={t('teams.name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus placeholder={t('teams.namePlaceholder')} />
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('teams.color')}>
              {SPACE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={t(`colorNames.${COLOR_NAMES[c] ?? 'grey'}`)}
                  onClick={() => setColor(c)}
                  className={'h-7 w-7 cursor-pointer rounded-full border-0 ring-offset-2 ring-offset-[var(--nexui-surface)] ' + (color === c ? 'ring-2 ring-[var(--nexui-accent)]' : '')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </>
        )}
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className={label}>{t('teams.members')}</legend>
          <ul className="nc-scroll m-0 flex max-h-64 list-none flex-col gap-0.5 overflow-y-auto rounded-[12px] border border-solid border-[var(--nexui-line)] p-1">
            {people.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2 py-1.5 text-sm leading-5 hover:bg-[var(--nexui-surface-hover)]">
                  <input
                    type="checkbox"
                    checked={members.includes(p.id)}
                    onChange={(e) => {
                      setMembers((list) => (e.target.checked ? [...list, p.id] : list.filter((id) => id !== p.id)))
                      if (!e.target.checked && lead === p.id) setLead(null)
                    }}
                    className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--nexui-accent)]"
                  />
                  <Avatar person={p} className="h-6 w-6 text-[11px]" />
                  <span className="min-w-0 flex-1 truncate text-[var(--nexui-text)]">{p.display_name}</span>
                  {operator && members.includes(p.id) && (
                    <button
                      type="button"
                      aria-pressed={lead === p.id}
                      onClick={() => setLead(lead === p.id ? null : p.id)}
                      className={
                        'inline-flex h-6 cursor-pointer items-center rounded-full border border-solid px-2.5 text-xs leading-4 font-medium ' +
                        (lead === p.id
                          ? 'border-transparent bg-[color-mix(in_srgb,var(--nexui-accent)_14%,transparent)] text-[var(--nexui-accent-text)]'
                          : 'border-[var(--nexui-line)] bg-transparent text-[var(--nexui-text-muted)] hover:text-[var(--nexui-text)]')
                      }
                    >
                      {t('teams.leadMark')}
                    </button>
                  )}
                </label>
              </li>
            ))}
          </ul>
          {people.length <= 1 && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <Quiet small>{t('teams.nobodyElse')}</Quiet>
              {operator && <InviteButton />}
            </div>
          )}
          {!operator && (
            <div className="mt-2">
              <Quiet small>{t('teams.leadHint')}</Quiet>
            </div>
          )}
        </fieldset>
        <Outcome problem={action.problem} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {team && operator ? (
            confirming ? (
              <Button kind="danger" icon="Trash2" busy={action.busy} onClick={remove} testId="team-delete-sure">
                {t('teams.deleteSure')}
              </Button>
            ) : (
              <Button kind="danger" icon="Trash2" onClick={() => setConfirming(true)} testId="team-delete">
                {t('teams.delete')}
              </Button>
            )
          ) : (
            <span />
          )}
          <Buttons end>
            <Button kind="secondary" icon="X" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" kind="primary" icon={team ? 'Check' : 'Plus'} busy={action.busy} disabled={!name.trim()}>
              {team ? t('common.save') : t('teams.create')}
            </Button>
          </Buttons>
        </div>
      </form>
    </Dialog>
  )
}

/** Which team has which right in a space; only its managers change it. */
export function TeamRightsDialog({ space, onClose }: { space: Space; onClose: () => void }) {
  const { t } = useTranslation()
  const boards = useBoards()
  const { directory } = useDirectory()
  const action = useAction()
  const current = boards.space(space.id) ?? space
  const manages = current.role === 'manage'
  const teams = directory?.teams ?? []
  const change = (team: Team, role: Role | null) =>
    void action.run(async () => {
      const answer = await spacesApi.teamRight(space.id, team.id, role)
      await boards.refresh()
      if ('gone' in answer) onClose()
    })
  return (
    <Dialog title={t('teams.rightsTitle', { space: current.name })} onClose={onClose} closeLabel={t('common.close')} testId="team-rights">
      <div className="flex flex-col gap-3">
        <Quiet>{t('teams.rightsText')}</Quiet>
        {directory && teams.length === 0 && <Quiet>{t('teams.none')}</Quiet>}
        {teams.length > 0 && (
          <Rows>
            {teams.map((team) => {
              const grant = current.teams.find((g) => g.id === team.id)
              return (
                <Row
                  key={team.id}
                  lead={<TeamBadge team={team} className="h-6 w-6 text-[11px]" />}
                  name={team.name}
                  sub={t('teams.size', { count: team.size })}
                  action={
                    <RowSelect
                      disabled={!manages || action.busy}
                      value={grant?.role ?? ''}
                      onChange={(e) => change(team, (e.target.value || null) as Role | null)}
                      aria-label={t('teams.rightFor', { team: team.name })}
                    >
                      <option value="">{t('teams.noRight')}</option>
                      {ROLES.map((role) => (
                        <option key={role} value={role}>
                          {t(`roles.${role}`)}
                        </option>
                      ))}
                    </RowSelect>
                  }
                />
              )
            })}
          </Rows>
        )}
        <Outcome problem={action.problem} />
      </div>
    </Dialog>
  )
}

