/**
 * Settings › "Accounts" (NOTES-1 AC-7, NOTES-2 AC-7), the operator's list as the shared account module lays it out
 * (konten 0.3.9/0.3.10, `ACCOUNT_LIST`): one row per account with its picture, name, badges and "username · email",
 * and "Manage" on the right, which opens a dialog with every fact and every act in words (`MANAGE_DIALOG`: change,
 * access, end). Never a title or a word of a note (the card under the list says so).
 *
 * The storage with its limit is the module's since konten 1.1.0 (`storageFact`, the button "Storage limit" in "Change"
 * after "Make member", `STORAGE_LIMIT_DIALOG`), with the operator's own password;
 * deleting names the notes and the shared ones that go, then the 30 days to bring it back. The open invitations are
 * the module's card under the list (expired ones stay until withdrawn). Under them the module's "What you see" with
 * nexcanvas' sentence; "API keys of all accounts" follows in the area (`SettingsAreas`). `?invite` in the address opens
 * "Invite a person" at once (the share dialog's link when nobody on the server goes by the name typed).
 */
import { Mail, Users } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import { accountsApi, invitesApi, oidcAdminApi, type AccountRow, type FactorResetOverview, type Invite, type Role } from '../../api/client'
import { AccountButton } from '../../components/AccountButton'
import { confirmOf } from '../../lib/accountButton'
import { copyText } from '../../lib/copy'
import { formatDay, formatMoment } from '../../vendor/nexui'
import { useBoards } from '../../board/store'
import { useAuth } from '../../state/auth'
import { WhatYouSeeCard } from '../../vendor/nexkonten/AccountCards'
import {
  ACCOUNT_LIST,
  accountActions,
  accountBadges,
  accountCount,
  accountFacts,
  accountLine,
  accountName,
  accountPicture,
  confirmLine,
  DISPLAY_NAME_MAX,
  FACTOR_RESET_DEFAULTS,
  factorResetParts,
  INVITE_DIALOG,
  inviteFields,
  inviteRow,
  linkSubmit,
  MANAGE_CONFIRM,
  MANAGE_DIALOG,
  manageGroups,
  OPEN_INVITES,
  RESET_DAYS,
  RESET_DAYS_DEFAULT,
  RESET_LINK_DIALOG,
  removeLines,
  USERNAME_MAX,
  type AccountAction,
  type BadgeShown,
  type FactShown,
  type ListedAccount,
  type ListedInvite,
} from '../../vendor/nexkonten/konten'
import { Avatar, Badge, Button, ButtonGroup, Card, CheckboxRow, ConfirmDialog, Dialog, Facts, Field, Notice, Row, Rows, SelectField, type IconName } from '../../vendor/nexui'
import { APP_CAPS, listedOf } from './accountList'
import { useAction } from './actions'
import { Outcome } from './Outcome'


/** A fact's values for i18next: the module hands them over as text, a plural needs `count` as a number. */
function counted(values: FactShown['values']): Record<string, string | number> | undefined {
  return values && 'count' in values ? { ...values, count: Number(values.count) } : values
}

/** The badges of a row or an invitation, in the kit's look; a day in nexcanvas' way of writing it. */
function Badges({ shown }: { shown: BadgeShown[] }) {
  const { t, i18n } = useTranslation()
  return (
    <>
      {shown.map((badge, index) => (
        <Badge key={`${badge.badge}-${index}`} tone={badge.tone}>
          {badge.label ?? t(badge.text, badge.date ? { day: formatDay(badge.date, i18n.language) } : undefined)}
        </Badge>
      ))}
    </>
  )
}

/** The picture of an account: its own, else the letter on the hue of its name (the same on server and iPhone). */
function Picture({ row, size }: { row: ListedAccount; size: 32 | 48 }) {
  const picture = accountPicture(row)
  return <Avatar src={picture.src} letter={picture.letter} hue={picture.hue} color={picture.color} size={size} />
}

export function AccountsTab() {
  const { t } = useTranslation()
  const { me } = useAuth()
  const [rows, setRows] = useState<AccountRow[] | null>(null)
  const [invites, setInvites] = useState<Invite[]>([])
  const [params, setParams] = useSearchParams()
  const [inviting, setInviting] = useState(() => params.has('invite'))
  const [managing, setManaging] = useState<number | null>(null)
  const [withdrawing, setWithdrawing] = useState<Invite | null>(null)
  const action = useAction()

  const load = useCallback(() => {
    accountsApi.list().then(setRows, () => setRows([]))
    invitesApi.list().then(setInvites, () => undefined)
  }, [])
  useEffect(load, [load])

  if (!rows || !me) return null
  // The operator's own account first, the others as the server orders them.
  const ordered = [...rows.filter((row) => row.id === me.id), ...rows.filter((row) => row.id !== me.id)]
  const listed = ordered.map((row) => listedOf(row, me.id))
  const open = managing === null ? null : (ordered.find((row) => row.id === managing) ?? null)

  return (
    <div className="space-y-6">
      <Card id="accounts" icon={Users} title={t(ACCOUNT_LIST.title)} subtitle={t(ACCOUNT_LIST.subtitle, { count: accountCount(listed) })} testId="account-list">
        <div>
          <AccountButton name="account.invite" testId="invite-open" onClick={() => setInviting(true)} />
        </div>
        <Rows label={t(ACCOUNT_LIST.title)} testId="account-rows">
          {listed.map((row) => (
            <Row
              key={row.id}
              testId={`account-${row.username}`}
              lead={<Picture row={row} size={32} />}
              name={accountName(row)}
              badge={<Badges shown={accountBadges(row)} />}
              sub={accountLine(row)}
              action={
                <AccountButton name="account.manage" aria-label={t(ACCOUNT_LIST.manageLabel, { name: accountName(row) })} testId="account-manage" onClick={() => setManaging(Number(row.id))}>
                  {t(ACCOUNT_LIST.manage)}
                </AccountButton>
              }
            />
          ))}
        </Rows>
        <Outcome problem={action.problem} done={action.done} />
      </Card>

      {invites.length > 0 && (
        <Card id="invites" icon={Mail} title={t(OPEN_INVITES.title)} testId="open-invites">
          <Rows label={t(OPEN_INVITES.title)} testId="invite-list">
            {invites.map((invite) => {
              const shown = inviteRow(inviteOf(invite))
              return (
                <Row
                  key={invite.id}
                  testId="invite-row"
                  icon={Mail}
                  name={shown.name || t(shown.nameText)}
                  badge={<Badges shown={shown.badges} />}
                  sub={[shown.sub, invite.space ? t('invite.intoSpace', { space: invite.space, role: t(`roles.${invite.role}`) }) : ''].filter(Boolean).join(' · ') || undefined}
                  action={<AccountButton name="account.inviteWithdraw" onClick={() => setWithdrawing(invite)} />}
                />
              )
            })}
          </Rows>
        </Card>
      )}

      {/* The module's card under the list (konten 1.1.0), with nexcanvas' sentence: what the operator sees and never sees. */}
      <WhatYouSeeCard t={t} text={t('accounts.privacy')} />

      {open && (
        <ManageDialog
          row={open}
          listed={listedOf(open, me.id)}
          operatorHasPassword={me.sign_in === 'password'}
          mailServer={Boolean(me.mail)}
          onClose={() => setManaging(null)}
          onChanged={load}
          onGone={() => {
            setManaging(null)
            load()
          }}
        />
      )}
      {inviting && (
        <InviteDialog
          onClose={() => {
            setInviting(false)
            if (params.has('invite')) {
              params.delete('invite')
              setParams(params, { replace: true })
            }
          }}
          onMade={load}
        />
      )}
      {withdrawing && (
        <ConfirmDialog
          title={t('account.inviteWithdraw')}
          text={t(MANAGE_CONFIRM['account.inviteWithdraw'].text)}
          confirm={confirmOf('account.inviteWithdraw', t('account.inviteWithdraw'))}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={action.busy}
          onCancel={() => setWithdrawing(null)}
          onConfirm={() =>
            void action.run(async () => {
              await invitesApi.withdraw(withdrawing.id)
              setWithdrawing(null)
              load()
            }, t('accounts.withdrawn'))
          }
        />
      )}
    </div>
  )
}

/** An invitation of nexcanvas' answer as the module's list knows it. */
function inviteOf(invite: Invite): ListedInvite {
  return {
    id: invite.id,
    displayName: invite.display_name ?? '',
    email: invite.email,
    // An invitation of nexcanvas brings no role (into a space it brings a right there, not shown as a role).
    expiresAt: invite.expires_at,
    ...(invite.expired !== undefined ? { expired: invite.expired } : {}),
  }
}

/** An act of the dialog waiting for its confirmation: the module's or nexcanvas' own, by its name. */
type Pending = { action: Extract<AccountAction, { type: 'button' }>; impact?: { spaces: number; days: number }; overview?: FactorResetOverview | null }

/** The dialog "Manage" (`MANAGE_DIALOG`): the head with picture, name, badges and line; the facts with nexcanvas'
 * storage; then the groups with their buttons in words. Each act asks as `MANAGE_CONFIRM` says. */
function ManageDialog({ row, listed, operatorHasPassword, mailServer, onClose, onChanged, onGone }: {
  row: AccountRow
  listed: ListedAccount
  operatorHasPassword: boolean
  mailServer: boolean
  onClose: () => void
  onChanged: () => void
  onGone: () => void
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const name = accountName(listed)
  const action = useAction()
  const [pending, setPending] = useState<Pending | null>(null)
  const [naming, setNaming] = useState<'name' | 'display_name' | null>(null)
  const [resetting, setResetting] = useState(false)
  // nexcanvas' own fact: the spaces the account is a member of (every space for an operator).
  const spaces: FactShown = row.role === 'operator'
    ? { fact: 'spaces', label: 'accounts.spaces', text: 'server.everySpace' }
    : { fact: 'spaces', label: 'accounts.spaces', text: 'server.inSpaces', values: { count: String(row.spaces) } }
  const facts = accountFacts(listed, [spaces]).map((fact) => ({
    label: t(fact.label),
    value: (
      <>
        {fact.raw ?? (fact.date ? formatMoment(fact.date, lang) : fact.text ? t(fact.text, counted(fact.values)) : '')}
        {fact.state && <span className="text-[var(--nexui-text-muted)]"> · {t(fact.state)}</span>}
      </>
    ),
    note: fact.note ? t(fact.note) : undefined,
    testId: `fact-${fact.fact}`,
  }))
  const groups = manageGroups(accountActions(listed, APP_CAPS))

  const start = (act: Extract<AccountAction, { type: 'button' }>) => {
    const base = act.name.split(':')[0]
    if (base === 'account.changeUsername') return setNaming('name')
    if (base === 'account.changeDisplayName') return setNaming('display_name')
    if (base === 'account.resetLink') return setResetting(true)
    if (base === 'account.remove') {
      return void action.run(async () => setPending({ action: act, impact: await accountsApi.impact(row.id) }))
    }
    if (base === 'account.factorReset') {
      return void accountsApi.resetOverview(row.id).then(
        (overview) => setPending({ action: act, overview }),
        () => setPending({ action: act, overview: null }),
      )
    }
    setPending({ action: act })
  }

  return (
    <>
      <Dialog title={t(MANAGE_DIALOG.title, { name })} onClose={onClose} closeLabel={t('common.close')} testId="manage-dialog">
        <div className="flex flex-col gap-4">
          <Rows>
            <Row lead={<Picture row={listed} size={48} />} name={name} badge={<Badges shown={accountBadges(listed)} />} sub={accountLine(listed)} />
          </Rows>
          <Facts items={facts} label={t(MANAGE_DIALOG.title, { name })} testId="manage-facts" />
          {groups.map((group) => (
            <ButtonGroup key={group.group} title={t(group.title)} layout={group.layout} testId={`manage-${group.group}`}>
              {group.actions.map((act) =>
                act.type === 'button' ? (
                  <Button key={act.name} kind={act.kind} icon={act.icon as IconName} disabled={action.busy} onClick={() => start(act)} testId={`manage-${act.name}`}>
                    {t(act.label, act.values)}
                  </Button>
                ) : (
                  <CheckboxRow key={act.name} label={t(act.label)} checked={act.checked} onChange={() => undefined} />
                ),
              )}
            </ButtonGroup>
          ))}
          <Outcome problem={action.problem} done={action.done} />
        </div>
      </Dialog>
      {pending && (
        <ConfirmAct
          row={row}
          name={name}
          pending={pending}
          operatorHasPassword={operatorHasPassword}
          onCancel={() => setPending(null)}
          onDone={(gone) => {
            setPending(null)
            if (gone) onGone()
            else onChanged()
          }}
        />
      )}
      {naming && <NameDialog row={row} field={naming} operatorHasPassword={operatorHasPassword} onClose={() => setNaming(null)} onSaved={onChanged} />}
      {resetting && <ResetLinkDialog row={row} name={name} mailServer={mailServer} operatorHasPassword={operatorHasPassword} onClose={() => setResetting(false)} />}
    </>
  )
}

/** The question of one act: the act's own words, kind and symbol on the confirming button, the module's sentence
 * (`MANAGE_CONFIRM`), for deleting nexcanvas' numbers and how long it can come back, for the reset of the second factor
 * its parts (`factorResetParts`); with the operator's own password where it asks for one (`confirmLine`). */
function ConfirmAct({ row, name, pending, operatorHasPassword, onCancel, onDone }: {
  row: AccountRow
  name: string
  pending: Pending
  operatorHasPassword: boolean
  onCancel: () => void
  onDone: (gone: boolean) => void
}) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [disconnect, setDisconnect] = useState<boolean>(FACTOR_RESET_DEFAULTS.factorResetDevices)
  const [removePasskeys, setRemovePasskeys] = useState<boolean>(FACTOR_RESET_DEFAULTS.factorResetPasskeys)
  const action = useAction()
  const act = pending.action
  const base = act.name.split(':')[0] as keyof typeof MANAGE_CONFIRM
  const spec = MANAGE_CONFIRM[base]
  const asksPassword = (spec?.confirm ?? 'password') === 'password'
  const values = { name, provider: act.values?.provider ?? '', email: row.email, app: 'nexcanvas' }
  const passkeys = pending.overview?.passkeys ?? []

  const lines: ReactNode[] = []
  if (spec?.text && base !== 'account.factorReset') lines.push(<p key="text" className="m-0 text-sm">{t(spec.text, values)}</p>)
  if (base === 'account.remove' && pending.impact) {
    lines.push(
      <p key="numbers" className="m-0 text-sm" data-testid="remove-numbers">
        {t('accounts.removeNumbers', { count: pending.impact.spaces })}
      </p>,
    )
    for (const line of removeLines(APP_CAPS)) {
      lines.push(<p key={line} className="m-0 text-sm">{t(line, { count: pending.impact.days })}</p>)
    }
  }
  if (base === 'account.factorReset') {
    for (const part of factorResetParts({ passkeys })) {
      if (part === 'factorResetHint') lines.push(<p key={part} className="m-0 text-sm">{t('account.factorResetHint')}</p>)
      if (part === 'passkeys') lines.push(<p key={part} className="m-0 text-sm">{t('account.passkeys')}: {passkeys.map((key) => key.name).join(', ')}</p>)
      if (part === 'factorResetPasskeys') lines.push(<CheckboxRow key={part} label={t('account.factorResetPasskeys')} checked={removePasskeys} onChange={setRemovePasskeys} />)
      if (part === 'factorResetDevices') lines.push(<CheckboxRow key={part} label={t('account.factorResetDevices')} checked={disconnect} onChange={setDisconnect} />)
    }
  }
  if (asksPassword) lines.push(<p key="confirm" className="m-0 text-sm text-[var(--nexui-text-muted)]">{t(confirmLine(operatorHasPassword))}</p>)

  return (
    <ConfirmDialog
      title={t(act.label, act.values)}
      confirm={confirmOf(act.button, t(act.label, act.values))}
      cancel={t('common.cancel')}
      closeLabel={t('common.close')}
      busy={action.busy}
      confirmDisabled={asksPassword && operatorHasPassword && !password}
      onCancel={onCancel}
      onConfirm={() =>
        void action.run(async () => {
          let gone = false
          if (base === 'account.makeOperator') await accountsApi.role(row.id, 'operator', password)
          if (base === 'account.makeMember') await accountsApi.role(row.id, 'member', password)
          if (base === 'account.emailRemove') await accountsApi.removeEmail(row.id, password)
          if (base === 'account.factorReset') await accountsApi.resetSecondFactor(row.id, password, disconnect, removePasskeys && passkeys.length > 0)
          if (base === 'account.signOutAccount') await accountsApi.signOut(row.id)
          if (base === 'account.unlinkProvider' && act.provider) await oidcAdminApi.unlinkAccount(row.id, Number(act.provider.id), password)
          if (base === 'account.block') await accountsApi.block(row.id, password)
          if (base === 'account.unblock') await accountsApi.unblock(row.id, password)
          if (base === 'account.restore') await accountsApi.restore(row.id, password)
          if (base === 'account.remove') {
            await accountsApi.remove(row.id, password)
            gone = true
          }
          onDone(gone)
        })
      }
    >
      {lines}
      {asksPassword && operatorHasPassword && (
        <Field label={t('account.password')} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
      )}
      <Outcome problem={action.problem} />
    </ConfirmDialog>
  )
}

/** "Change display name" or "Change username" (the module's fields and hints), with the operator's own password. */
function NameDialog({ row, field, operatorHasPassword, onClose, onSaved }: {
  row: AccountRow
  field: 'name' | 'display_name'
  operatorHasPassword: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState(field === 'name' ? row.name : row.display_name)
  const [own, setOwn] = useState('')
  const action = useAction()
  const title = field === 'name' ? t('account.changeUsername') : t('account.changeDisplayName')
  return (
    <Dialog title={title} onClose={onClose} closeLabel={t('common.close')} testId="name-dialog">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void action.run(async () => {
            if (field === 'name') await accountsApi.rename(row.id, value.trim(), own)
            else await accountsApi.displayName(row.id, value.trim(), own)
            onSaved()
            onClose()
          })
        }}
      >
        {field === 'name' && <p className="m-0 text-sm">{t('account.askChangeUsername', { name: row.display_name || row.name })}</p>}
        <Field
          label={field === 'name' ? t('account.username') : t('account.displayName')}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={field === 'name' ? USERNAME_MAX : DISPLAY_NAME_MAX}
          hints={[field === 'name' ? t('account.usernameRules') : t('account.displayNameHint')]}
        />
        <p className="m-0 text-sm text-[var(--nexui-text-muted)]">{t(confirmLine(operatorHasPassword))}</p>
        {operatorHasPassword && <Field label={t('account.password')} type="password" autoComplete="current-password" value={own} onChange={(event) => setOwn(event.target.value)} />}
        <Outcome problem={action.problem} />
        <div className="flex flex-wrap justify-end gap-2">
          <AccountButton name="cancel" onClick={onClose}>
            {t('common.cancel')}
          </AccountButton>
          <AccountButton name="account.save" type="submit" disabled={action.busy || (operatorHasPassword && !own) || (field === 'name' && !value.trim())} />
        </div>
      </form>
    </Dialog>
  )
}

/** A link to hand on: the field to read it in and the button that copies it. */
function CopyField({ value, label, hint }: { value: string; label: string; hint?: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Field label={label} value={value} readOnly mono hints={hint ? [hint] : undefined} onFocus={(event) => event.target.select()} />
      </div>
      <AccountButton name="copy" onClick={() => void copyText(value).then(setCopied)}>
        {copied ? t('common.copied') : t('common.copy')}
      </AccountButton>
    </div>
  )
}

/** "Link for a new password" (`RESET_LINK_DIALOG`, NOTES-2 AC-7): the operator never sets another account's password;
 * with a mail server and an address that counts the link goes there, else it shows once to hand on. */
function ResetLinkDialog({ row, name, mailServer, operatorHasPassword, onClose }: {
  row: AccountRow
  name: string
  mailServer: boolean
  operatorHasPassword: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [days, setDays] = useState(String(RESET_DAYS_DEFAULT))
  const [own, setOwn] = useState('')
  const [link, setLink] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const action = useAction()
  const sends = mailServer && Boolean(row.email) && row.email_confirmed !== false
  return (
    <Dialog title={t(RESET_LINK_DIALOG.title)} onClose={onClose} closeLabel={t('common.close')} testId="reset-link-dialog">
      {sent ? (
        <div className="flex flex-col gap-3" data-testid="reset-link">
          <Notice tone="ok">{t(RESET_LINK_DIALOG.sent, { email: row.email, name })}</Notice>
          <div className="flex justify-end">
            <AccountButton name="done" onClick={onClose}>
              {t('common.done')}
            </AccountButton>
          </div>
        </div>
      ) : link ? (
        <div className="flex flex-col gap-3" data-testid="reset-link">
          <p className="m-0 text-sm">{t(RESET_LINK_DIALOG.shown, { name })}</p>
          <CopyField value={link} label={t(RESET_LINK_DIALOG.title)} />
          <div className="flex justify-end">
            <AccountButton name="done" onClick={onClose}>
              {t('common.done')}
            </AccountButton>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void action.run(async () => {
              const answer = await accountsApi.resetLink(row.id, Number(days), own)
              if (answer.sent) setSent(true)
              else setLink(answer.link)
            })
          }}
        >
          <p className="m-0 text-sm">{t(RESET_LINK_DIALOG.text, { name })}</p>
          <SelectField
            label={t(RESET_LINK_DIALOG.days.label)}
            value={days}
            onChange={(event) => setDays(event.target.value)}
            options={RESET_DAYS.map((value) => ({ value: String(value), label: t('account.days', { count: value }) }))}
          />
          <p className="m-0 text-sm text-[var(--nexui-text-muted)]">{t(confirmLine(operatorHasPassword))}</p>
          {operatorHasPassword && <Field label={t('account.password')} type="password" autoComplete="current-password" value={own} onChange={(event) => setOwn(event.target.value)} />}
          <Outcome problem={action.problem} />
          <div className="flex flex-wrap justify-end gap-2">
            <AccountButton name="cancel" onClick={onClose}>
              {t('common.cancel')}
            </AccountButton>
            <AccountButton name={linkSubmit(sends)} type="submit" disabled={action.busy || (operatorHasPassword && !own)} />
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** "Invite a person" (`INVITE_DIALOG`, NOTES-2 AC-2): the address, the display name, the role, how long it holds,
 * "Send by mail" only with a mail server and an address; afterwards always the link to copy. No username: the person
 * picks it. */
function InviteDialog({ onClose, onMade }: { onClose: () => void; onMade: () => void }) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  // Straight into a space as well, if one is chosen (nexcanvas' own fields); empty brings into nexcanvas only.
  const spaces = useBoards().spaces
  const [into, setInto] = useState('')
  const [right, setRight] = useState<Role>('write')
  const [days, setDays] = useState(String(INVITE_DIALOG.days.default))
  const [send, setSend] = useState(true)
  const [made, setMade] = useState<{ link: string; sent: boolean; email: string; expires: string } | null>(null)
  const action = useAction()
  const fields = inviteFields(APP_CAPS, { mailServer: Boolean(me?.mail), email })
  const sends = fields.includes('sendMail') && send
  return (
    <Dialog title={t(INVITE_DIALOG.title)} onClose={onClose} closeLabel={t('common.close')} testId="invite-dialog">
      {made ? (
        <div className="flex flex-col gap-3">
          {made.sent && (
            <Notice tone="ok" testId="invite-sent">
              {t(INVITE_DIALOG.done.sent, { email: made.email })}
            </Notice>
          )}
          <CopyField value={made.link} label={t(INVITE_DIALOG.done.link)} hint={t(INVITE_DIALOG.done.linkHint, { day: formatDay(made.expires, i18n.language) })} />
          <div className="flex justify-end">
            <AccountButton name="done" onClick={onClose}>
              {t('common.done')}
            </AccountButton>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void action.run(async () => {
              const place = into ? { space: Number(into), role: right } : {}
              const answer = await invitesApi.make({ email: email.trim(), display_name: displayName.trim(), days: Number(days), send: sends, language: i18n.language, ...place })
              setMade({ link: answer.link, sent: answer.sent, email: email.trim(), expires: answer.expires_at })
              onMade()
            })
          }}
        >
          {fields.includes('email') && <Field label={t('account.email')} type="email" value={email} onChange={(event) => setEmail(event.target.value)} hints={[t(INVITE_DIALOG.emailHint)]} />}
          {fields.includes('displayName') && <Field label={t('account.displayName')} value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={DISPLAY_NAME_MAX} />}
          {/* nexcanvas has no role in an invitation (the operator makes an operator under "Manage"), but a space with a
              right, at the place of the app's rights. */}
          <SelectField
            label={t('invite.into')}
            value={into}
            onChange={(event) => setInto(event.target.value)}
            options={[{ value: '', label: t('invite.intoNone') }, ...spaces.map((space) => ({ value: String(space.id), label: space.name }))]}
          />
          {into && (
            <SelectField
              label={t('invite.intoRole')}
              value={right}
              onChange={(event) => setRight(event.target.value as Role)}
              options={(['read', 'write', 'manage'] as Role[]).map((value) => ({ value, label: t(`roles.${value}`) }))}
            />
          )}
          {fields.includes('days') && (
            <SelectField
              label={t(INVITE_DIALOG.days.label)}
              value={days}
              onChange={(event) => setDays(event.target.value)}
              options={INVITE_DIALOG.days.options.map((value) => ({ value: String(value), label: t('account.days', { count: value }) }))}
            />
          )}
          {fields.includes('sendMail') && <CheckboxRow label={t(INVITE_DIALOG.sendMail)} checked={send} onChange={setSend} />}
          <Outcome problem={action.problem} />
          <div className="flex flex-wrap justify-end gap-2">
            <AccountButton name="cancel" onClick={onClose}>
              {t('common.cancel')}
            </AccountButton>
            <AccountButton name={linkSubmit(sends)} type="submit" testId="invite-submit" disabled={action.busy} />
          </div>
        </form>
      )}
    </Dialog>
  )
}
