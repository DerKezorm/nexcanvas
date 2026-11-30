import { Link2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api, ApiError, spacesApi, type Invite, type Role } from '../api/client'
import type { Space } from '../board/store'
import { useBoards } from '../board/store'
import { errorText } from '../lib/errors'
import { useAuth } from '../state/auth'
import { Box, Button, Buttons, Checkbox, CopyRow, Dialog, Field, Notice, Row, Rows, SelectField } from '../vendor/nexui'
import { Avatar } from './Avatar'
import { Quiet, RowSelect } from './KitExtras'
import { TeamBadge, useDirectory } from './Teams'

type Listing = Awaited<ReturnType<typeof spacesApi.members>>
type NewInvite = Invite & { link: string; sent: boolean }

const ROLES: Role[] = ['read', 'write', 'manage']
const DAYS = ['1', '7', '30'] as const

/**
 * Who is in a space and with which right, and invitations into it, as nexlore's: a manager changes everything here;
 * the operator opens it to reset rights of a space it does not read (then without inviting). Naming an account sends
 * an invitation it accepts or declines (the answer is the same whether the name exists or not); a link brings in
 * people without an account.
 */
export function MembersDialog({ space, onClose }: { space: Space; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const boards = useBoards()
  const [data, setData] = useState<Listing | null>(null)
  const [person, setPerson] = useState('')
  const [personRole, setPersonRole] = useState<Role>('read')
  const [inviteRole, setInviteRole] = useState<Role>('write')
  const [days, setDays] = useState<(typeof DAYS)[number]>('7')
  const [email, setEmail] = useState('')
  // An address typed in is meant to get the link (the box was off, and nothing went out).
  const [send, setSend] = useState(true)
  const { directory } = useDirectory()
  const [made, setMade] = useState<NewInvite | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  /** Giving up the last right to manage, asked once more: after it only the operator can manage the space. */
  const [lastManager, setLastManager] = useState<{ role: Role | null } | null>(null)
  const [invitedName, setInvitedName] = useState<string | null>(null)

  const run = useCallback(async (work: () => Promise<unknown>) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
    } catch (error) {
      setProblem(error instanceof ApiError ? error.code : 'internal_error')
    } finally {
      setBusy(false)
    }
  }, [])
  const load = useCallback(() => run(async () => setData(await spacesApi.members(space.id))), [run, space.id])
  useEffect(() => {
    void load()
  }, [load])

  const manages = data?.role === 'manage'
  const operator = me?.role === 'operator'
  /** Readers and writers see who is in, managers (and the operator) change it. */
  const mayChange = manages || operator
  const managers = data?.members.filter((member) => member.role === 'manage').length ?? 0
  const known = (name: string) => space.members.find((m) => m.name === name)

  /** The own right changes (`role`) or the own membership ends (`null`). */
  const changeOwn = (role: Role | null, asked = false) => {
    if (!asked && managers === 1 && role !== 'manage') {
      setLastManager({ role })
      return
    }
    setLastManager(null)
    void run(async () => {
      if (role === null) await spacesApi.removeMember(space.id, me?.name ?? '')
      else await spacesApi.setMember(space.id, me?.name ?? '', role)
      // Without the right to manage the list is not readable any more: close instead of showing an error.
      if (role === null || (role !== 'manage' && me?.role !== 'operator')) {
        await boards.refresh()
        onClose()
      } else await load()
    })
  }
  const roleOptions = ROLES.map((role) => ({ value: role, label: t(`roles.${role}`) }))

  const withdraw = (path: string) =>
    void run(async () => {
      await api(path, { method: 'DELETE' })
      await load()
    })

  return (
    <Dialog title={t('members.title', { space: space.name })} onClose={onClose} closeLabel={t('common.close')} wide testId="members-dialog">
      <div className="flex flex-col gap-4">
        {(data?.count !== undefined || (!manages && data)) && (
          <div className="flex flex-col gap-1">
            {!manages && operator && data && <Quiet small>{t('members.resetOnly')}</Quiet>}
            {!manages && !operator && data && <Quiet small>{t('members.readOnly')}</Quiet>}
            {data?.count !== undefined && <Quiet small>{t('members.count', { count: data.count })}</Quiet>}
          </div>
        )}

        {data && (
          <div className="rounded-[12px] border border-solid border-[var(--nexui-line)] px-4">
            <Rows testId="space-members">
              {data.members.map((member) => {
                const shown = known(member.name)
                return (
                  <Row
                    key={member.name}
                    lead={<Avatar person={shown ?? { id: 0, name: member.name, avatar: null }} className="h-8 w-8 text-xs" />}
                    name={shown?.display_name || member.name}
                    sub={[shown?.display_name ? `@${member.name}` : '', member.you ? t('members.you') : ''].filter(Boolean).join(' ') || undefined}
                    detail={!mayChange ? t(`roles.${member.role}`) : undefined}
                    action={
                      !mayChange ? (
                        member.you ? (
                          <Button size="sm" kind="danger" icon="LogOut" busy={busy} onClick={() => changeOwn(null)}>
                            {t('members.leave')}
                          </Button>
                        ) : undefined
                      ) : (
                        <span className="flex flex-wrap items-center gap-2">
                          <label className="sr-only" htmlFor={`role-${member.name}`}>
                            {t('members.roleOf', { name: member.name })}
                          </label>
                          <RowSelect
                            id={`role-${member.name}`}
                            value={member.role}
                            disabled={busy}
                            onChange={(event) => {
                              const role = event.target.value as Role
                              if (member.you) return changeOwn(role)
                              void run(async () => {
                                await spacesApi.setMember(space.id, member.name, role)
                                await load()
                                void boards.refresh()
                              })
                            }}
                          >
                            {roleOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </RowSelect>
                          <Button
                            size="sm"
                            kind="danger"
                            icon={member.you ? 'LogOut' : 'UserX'}
                            busy={busy}
                            aria-label={member.you ? t('members.leave') : t('members.remove', { name: member.name })}
                            onClick={() => {
                              if (member.you) return changeOwn(null)
                              void run(async () => {
                                await spacesApi.removeMember(space.id, member.name)
                                await load()
                              })
                            }}
                          >
                            {member.you ? t('members.leave') : t('members.removeShort')}
                          </Button>
                        </span>
                      )
                    }
                  />
                )
              })}
              {data.members.length === 0 && <Row name={<span className="text-[var(--nexui-text-muted)]">{t('members.none')}</span>} />}
            </Rows>
          </div>
        )}

        {(data?.teams?.length ?? 0) > 0 && (
          <Box title={t('members.teams')} hint={t('members.teamsRule')}>
            <Rows testId="space-teams">
              {data?.teams?.map((team) => (
                <Row
                  key={team.id}
                  lead={<TeamBadge team={team} className="h-8 w-8 text-xs" />}
                  name={team.name}
                  sub={t('members.teamPeople', { count: team.people })}
                  detail={t(`roles.${team.role}`)}
                />
              ))}
            </Rows>
          </Box>
        )}

        {lastManager && (
          <div role="alert">
            <Notice tone="warn">
              {lastManager.role === null ? t('members.lastManagerLeave') : t('members.lastManagerRole')}
              <div className="mt-2">
                <Buttons>
                  <Button size="sm" kind="danger" icon={lastManager.role === null ? 'LogOut' : 'ShieldOff'} busy={busy} onClick={() => changeOwn(lastManager.role, true)}>
                    {lastManager.role === null ? t('members.leaveAnyway') : t('members.changeAnyway')}
                  </Button>
                  <Button size="sm" kind="secondary" icon="X" onClick={() => setLastManager(null)}>
                    {t('common.cancel')}
                  </Button>
                </Buttons>
              </div>
            </Notice>
          </div>
        )}

        {mayChange && (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (!person.trim()) return
              const name = person.trim().toLowerCase()
              setInvitedName(null)
              void run(async () => {
                const answer = await spacesApi.setMember(space.id, name, personRole)
                setPerson('')
                if (answer.invited) setInvitedName(name)
                await load()
              })
            }}
          >
            <div className="min-w-40 flex-1">
              <Field label={t('members.addName')} value={person} onChange={(event) => setPerson(event.target.value)} autoComplete="off" list={`people-${space.id}`} />
            </div>
            <datalist id={`people-${space.id}`}>
              {directory?.people
                .filter((entry) => !data?.members.some((member) => member.name === entry.name))
                .map((entry) => (
                  <option key={entry.id} value={entry.name}>
                    {entry.display_name || entry.name}
                  </option>
                ))}
            </datalist>
            <div className="min-w-32">
              <SelectField label={t('members.role')} value={personRole} options={roleOptions} onChange={(event) => setPersonRole(event.target.value as Role)} />
            </div>
            <Button type="submit" kind="secondary" icon="UserPlus" busy={busy}>
              {manages ? t('members.inviteName') : t('members.add')}
            </Button>
          </form>
        )}
        {invitedName && (
          <p role="status" className="m-0 text-xs leading-4 text-[var(--nexui-text-muted)]">
            {t('members.invitedName', { name: invitedName })}
          </p>
        )}
        {(data?.asked?.length ?? 0) > 0 && (
          <Box title={t('members.asked')}>
            <Rows testId="space-asked">
              {data?.asked?.map((entry) => (
                <Row
                  key={entry.id}
                  name={entry.name}
                  detail={t(`roles.${entry.role}`)}
                  action={
                    <Button size="sm" kind="danger" icon="Undo2" busy={busy} onClick={() => withdraw(`/api/spaces/${space.id}/asked/${entry.id}`)}>
                      {t('invite.withdraw')}
                    </Button>
                  }
                />
              ))}
            </Rows>
          </Box>
        )}

        {manages && (
          <Box title={t('members.inviteLink.title')} hint={t('members.inviteLink.text')}>
            <form
              className="grid gap-3 sm:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault()
                void run(async () => {
                  setMade(await api<NewInvite>(`/api/spaces/${space.id}/invites`, { method: 'POST', body: { role: inviteRole, days: Number(days), email: email.trim(), send: send && !!email.trim(), language: i18n.language } }))
                  await load()
                })
              }}
            >
              <SelectField label={t('members.role')} value={inviteRole} options={roleOptions} onChange={(event) => setInviteRole(event.target.value as Role)} />
              <SelectField
                label={t('invite.valid')}
                value={days}
                options={DAYS.map((value) => ({ value, label: t('invite.days', { count: Number(value) }) }))}
                onChange={(event) => setDays(event.target.value as (typeof DAYS)[number])}
              />
              <Field label={t('invite.email')} value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="off" hints={me?.mail ? [] : [t('invite.noMail')]} />
              {me?.mail && email.trim() && (
                <div className="sm:col-span-3">
                  <Checkbox label={t('invite.send')} checked={send} onChange={setSend} />
                </div>
              )}
              <div className="sm:col-span-3">
                <Button type="submit" kind="primary" icon={Link2} busy={busy}>
                  {t('invite.create')}
                </Button>
              </div>
            </form>
            {made && (
              <div className="flex flex-col gap-1">
                <CopyRow value={made.link} label={t('invite.copy')} />
                <Quiet small>{made.sent ? t('invite.sent', { email: made.email }) : t('invite.once')}</Quiet>
              </div>
            )}
            {data && data.invites.length > 0 && (
              <Rows testId="space-invites">
                {data.invites.map((invite) => (
                  <Row
                    key={invite.id}
                    name={t(`roles.${invite.role}`)}
                    sub={[invite.email, t('invite.until', { when: new Date(invite.expires_at).toLocaleDateString(i18n.language) })].filter(Boolean).join(' · ')}
                    action={
                      <Button size="sm" kind="danger" icon="Undo2" busy={busy} onClick={() => withdraw(`/api/invites/${invite.id}`)}>
                        {t('invite.withdraw')}
                      </Button>
                    }
                  />
                ))}
              </Rows>
            )}
          </Box>
        )}
        {problem && <Notice tone="danger">{errorText(problem)}</Notice>}
        {!data && !problem && <Quiet>{t('common.loading')}</Quiet>}
      </div>
    </Dialog>
  )
}
