/**
 * The operator's part of the settings: every space, the mail server (the post module's card), public pages, files,
 * backups, languages and the log. The account list is the account module's (`AccountsTab.tsx`), sign-in its area
 * (`SignInArea.tsx`). Everything here is the server's; it applies to all.
 */
import { Box, Download, Files, Globe, History, Info, KeyRound, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api, ApiError, apiTokensApi, passwordHeader, type AddressQuestion, type AnyApiToken, type SpaceInfo } from '../../api/client'
import { clock, moment } from '../../lib/time'
import { MembersDialog } from '../../components/MembersDialog'
import { byName, forgetAddedLanguages, templateFile } from '../../i18n'
import { useAuth } from '../../state/auth'
import { ASKED, Button, Card, Confirm, Feedback, Input, saveAsFile, Select, Toggle, useAction } from './ui'
import { MailCard as PostMailCard } from '../../vendor/nexpost/MailCard'
import type { PostRequest } from '../../vendor/nexpost/mailserver'

export type ServerSettings = {
  public_url: string
  password_login: boolean
  two_factor_required: boolean
  shares_allowed: boolean
  backup_schedule: 'off' | 'daily' | 'weekly'
  backup_keep: number
  smtp_host: string
  smtp_port: number
  smtp_security: 'starttls' | 'tls' | 'none'
  smtp_user: string
  smtp_password_set: boolean
  smtp_from: string
  api_tokens_allowed: boolean
  /** Whether the lead of a team changes its members; off from the start. */
  team_leads_edit: boolean
  upload_max_mb: number
  upload_ceiling_mb: number
  strip_location: boolean
  update_check: boolean
  /** Requests come with proxy headers, but no trusted proxy is set (read only). */
  proxy_unknown?: boolean
}

type Change = Partial<ServerSettings> & { smtp_password?: string }
type Server = ReturnType<typeof useServerSettings>

// eslint-disable-next-line react-refresh/only-export-components
export function useServerSettings() {
  const [settings, setSettings] = useState<ServerSettings | null>(null)
  const action = useAction()
  useEffect(() => {
    api<ServerSettings>('/api/settings').then(setSettings, () => undefined)
  }, [])
  /** The switch moves at once; the server's answer confirms it, a refusal puts it back. */
  const save = async (change: Change, done?: string) => {
    const before = settings
    if (settings) setSettings({ ...settings, ...change })
    const ok = await action.run(async () => setSettings(await api<ServerSettings>('/api/settings', { method: 'PUT', body: change })), done)
    if (!ok) setSettings(before)
  }
  /**
   * Saves the public address. authentik, set up by the button, knows the old one: the server then answers 409
   * `public_url_change` and saves nothing. That comes back as the question to put to the operator (send again with
   * `confirm`); null: saved (or refused for another reason, which `problem` shows).
   */
  const saveAddress = async (public_url: string, confirm: boolean, done?: string): Promise<AddressQuestion | null> => {
    let question: AddressQuestion | null = null
    await action.run(async () => {
      try {
        setSettings(await api<ServerSettings>('/api/settings', { method: 'PUT', body: { public_url, confirm_address: confirm } }))
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'public_url_change') throw error
        question = { count: Number(error.values.count ?? 0), hand: Number(error.values.hand ?? 0), address: String(error.values.address ?? '') }
        return ASKED
      }
    }, done)
    return question
  }
  /** Reads the settings again (the authentik card stored the public address). */
  const reload = useCallback(() => api<ServerSettings>('/api/settings').then(setSettings, () => undefined), [])
  return { settings, save, saveAddress, reload, ...action }
}

/** Requests come with proxy headers, but no proxy is named: the sign-in brake sees one sender for everybody. */
export function ProxyHint() {
  const { t } = useTranslation()
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    api<ServerSettings>('/api/settings').then((answer) => setSeen(!!answer.proxy_unknown), () => undefined)
  }, [])
  if (!seen) return null
  return (
    <p role="status" className="rounded-xl border border-warn-500/30 bg-warn-500/10 px-4 py-3 text-sm text-mist-100" data-testid="proxy-hint">
      {t('server.proxyUnknown')}
    </p>
  )
}

type AdminSpace = { id: number; name: string; members: number; managers: string[]; role: SpaceInfo['role'] }

/** Every space with who manages it, without its contents: the operator resets rights here. */
export function AllSpacesCard() {
  const { t } = useTranslation()
  const [spaces, setSpaces] = useState<AdminSpace[]>([])
  const [open, setOpen] = useState<AdminSpace | null>(null)
  const { problem, run } = useAction()
  const load = useCallback(() => run(async () => setSpaces(await api<AdminSpace[]>('/api/admin/spaces'))), [run])
  useEffect(() => {
    void load()
  }, [load])
  return (
    <Card id="all-spaces" icon={Box} title={t('server.allSpaces.title')} text={t('server.allSpaces.text')}>
      <ul className="divide-y divide-ink-700 rounded-xl border border-ink-700">
        {spaces.length === 0 && <li className="px-4 py-3 text-sm text-mist-500">{t('server.allSpaces.none')}</li>}
        {spaces.map((space) => (
          <li key={space.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <span className="font-medium text-mist-100">{space.name}</span>
            <span className="text-xs text-mist-500">
              {space.members === 0
                ? t('server.allSpaces.yours')
                : space.managers.length
                  ? t('server.allSpaces.members', { count: space.members, managers: space.managers.join(', ') })
                  : t('server.allSpaces.membersNoManager', { count: space.members })}
            </span>
            <span className="ml-auto">
              <Button small onClick={() => setOpen(space)}>
                {t('server.allSpaces.rights')}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <Feedback problem={problem} />
      {open && (
        <MembersDialog
          space={{ id: open.id, name: open.name, color: '', role: open.role, boards: 0, members: [], teams: [] }}
          onClose={() => {
            setOpen(null)
            void load()
          }}
        />
      )}
    </Card>
  )
}

export function SharesCard({ server }: { server: Server }) {
  const { t } = useTranslation()
  const s = server.settings
  if (!s) return null
  return (
    <Card id="shares" icon={Globe} title={t('server.public')} text={t('server.publicHint')}>
      <Toggle label={t('server.publicAllowed')} hint={t('server.publicAllowedHint')} checked={s.shares_allowed} onChange={(shares_allowed) => void server.save({ shares_allowed })} />
      <Feedback problem={server.problem} done={server.done} />
    </Card>
  )
}

/** The switch for API tokens, and every token there is: who made it, which spaces, when it was used; blocked for good
 * on request (every way out needs a latch). Never the token itself. As nexlore's. */
export function ApiTokensCard({ server }: { server: Server }) {
  const { t, i18n } = useTranslation()
  const { busy, problem, run } = useAction()
  const [tokens, setTokens] = useState<AnyApiToken[] | null>(null)
  const [blocking, setBlocking] = useState<AnyApiToken | null>(null)
  const load = useCallback(() => {
    apiTokensApi.every().then(setTokens, () => setTokens(null))
  }, [])
  useEffect(load, [load])
  const s = server.settings
  if (!s) return null
  return (
    <Card id="api-tokens" icon={KeyRound} title={t('server.apiTokens.title')} text={t('server.apiTokens.text')}>
      <Toggle label={t('server.apiTokens.allow')} hint={t('server.apiTokens.allowHint')} checked={s.api_tokens_allowed} onChange={(api_tokens_allowed) => void server.save({ api_tokens_allowed })} />
      {tokens && tokens.length > 0 && (
        <div className="nc-scroll overflow-x-auto">
          <table className="w-full text-left text-sm text-mist-200" data-testid="admin-api-tokens">
            <thead className="text-xs text-mist-500">
              <tr>
                <th className="py-1.5 pr-3 font-medium">{t('server.apiTokens.account')}</th>
                <th className="py-1.5 pr-3 font-medium">{t('server.apiTokens.token')}</th>
                <th className="py-1.5 pr-3 font-medium">{t('server.apiTokens.spaces')}</th>
                <th className="py-1.5 pr-3 font-medium">{t('server.apiTokens.used')}</th>
                <th className="py-1.5" />
              </tr>
            </thead>
            <tbody>
              {tokens.map((token) => (
                <tr key={token.id} className="border-t border-ink-700">
                  <td className="py-1.5 pr-3">{token.account}</td>
                  <td className="py-1.5 pr-3">
                    {token.name} <code className="font-mono text-xs text-mist-500">{token.prefix}…</code>
                  </td>
                  <td className="py-1.5 pr-3">{token.spaces === null ? t('server.apiTokens.allSpaces') : t('server.apiTokens.someSpaces', { count: token.spaces })}</td>
                  <td className="py-1.5 pr-3 text-mist-400">
                    {token.last_used_at ? moment(token.last_used_at, i18n.language) : t('apiTokens.unused')}
                  </td>
                  <td className="py-1.5 text-right">
                    {token.blocked ? (
                      <span className="text-xs text-bad-500">{t('server.apiTokens.blocked')}</span>
                    ) : (
                      <Button small danger busy={busy} onClick={() => setBlocking(token)} label={t('server.apiTokens.blockNamed', { name: token.name, account: token.account })}>
                        {t('server.apiTokens.block')}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-mist-500">{t('server.apiTokens.offHint')}</p>
      <Feedback problem={problem ?? server.problem} done={server.done} />
      {blocking && (
        <Confirm
          title={t('server.apiTokens.blockTitle', { name: blocking.name, account: blocking.account })}
          text={t('server.apiTokens.blockText')}
          confirm={t('server.apiTokens.block')}
          danger
          onCancel={() => setBlocking(null)}
          onConfirm={async () => {
            await run(async () => {
              await apiTokensApi.block(blocking.id)
              load()
            })
            setBlocking(null)
          }}
        />
      )}
    </Card>
  )
}

export function FilesCard({ server }: { server: Server }) {
  const { t } = useTranslation()
  const s = server.settings
  const [limit, setLimit] = useState<string | null>(null)
  if (!s) return null
  return (
    <Card id="files" icon={Files} title={t('server.files')} text={t('server.filesHint')}>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void server.save({ upload_max_mb: Math.max(1, Math.min(s.upload_ceiling_mb, Number(limit ?? s.upload_max_mb) || 1)) }, t('settings.saved'))
        }}
      >
        <Input label={t('server.uploadMax')} type="number" min={1} max={s.upload_ceiling_mb} value={limit ?? String(s.upload_max_mb)} onChange={setLimit} hint={t('server.uploadCeiling', { mb: s.upload_ceiling_mb })} className="w-56" />
        <Button type="submit" busy={server.busy}>
          {t('common.save')}
        </Button>
      </form>
      <Toggle label={t('server.stripLocation')} hint={t('server.stripLocationHint')} checked={s.strip_location} onChange={(strip_location) => void server.save({ strip_location })} />
      <Feedback problem={server.problem} done={server.done} />
    </Card>
  )
}

/** The client of the post module's card: nexcanvas' requests (its tab header, its errors with their codes). */
const postRequest: PostRequest = <T,>(path: string, init: { method?: string; body?: unknown } = {}) =>
  api<T>(path, { method: (init.method ?? 'GET') as 'GET' | 'PUT' | 'POST', body: init.body })

/** Server › Mail (post 1.1.0): the module's card "Mail" with nexcanvas' sentence of what it sends. The settings stay
 * where 0.10.0 kept them (`smtp_*`). */
export function MailCard() {
  const { t, i18n } = useTranslation()
  return <PostMailCard request={postRequest} subtitle={t('server.mailHint')} senderPlaceholder="canvas@example.com" language={i18n.language} />
}

type Backup = { name: string; size: number; created: string; kind: string; note: string; boards: number; files: number; version: string; uploaded?: boolean }
type Brief = { usable: boolean; boards: number; files: number; would_add: number; would_change: number; would_remove: number; damaged: string[]; created: string }

export function BackupsCard({ server }: { server: Server }) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const [list, setList] = useState<Backup[]>([])
  const [brief, setBrief] = useState<(Brief & { name: string }) | null>(null)
  const [asking, setAsking] = useState<{ kind: 'restore' | 'download' | 'delete' | 'upload'; name: string; file?: File } | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [keep, setKeep] = useState<string | null>(null)
  const [restarting, setRestarting] = useState(false)
  const [uploaded, setUploaded] = useState(false)
  const action = useAction()
  const load = useCallback(() => {
    api<Backup[]>('/api/backups').then(setList, () => undefined)
  }, [])
  useEffect(load, [load])
  const s = server.settings
  if (!s) return null
  const size = (bytes: number) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
  // Each button names its backup for a screen reader.
  const forBackup = (entry: Backup, action: string) => t('server.forAccount', { name: moment(entry.created, i18n.language), action })
  return (
    <Card id="backups" icon={History} title={t('server.backups')} text={t('server.backupsHint')}>
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label={t('server.schedule')}
          value={s.backup_schedule}
          onChange={(backup_schedule) => void server.save({ backup_schedule })}
          options={[
            { value: 'off', label: t('server.off') },
            { value: 'daily', label: t('server.daily') },
            { value: 'weekly', label: t('server.weekly') },
          ]}
          className="w-48"
        />
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void server.save({ backup_keep: Math.max(1, Math.min(365, Number(keep ?? s.backup_keep) || 7)) }, t('settings.saved'))
          }}
        >
          <Input label={t('server.keep')} type="number" min={1} max={365} value={keep ?? String(s.backup_keep)} onChange={setKeep} className="w-28" />
          <Button type="submit" busy={server.busy}>
            {t('common.save')}
          </Button>
        </form>
        <span className="ml-auto flex flex-wrap gap-2">
          <>
              <input
                ref={picker}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) setAsking({ kind: 'upload', name: file.name, file })
                }}
              />
              <Button onClick={() => picker.current?.click()}>
                <Upload className="h-4 w-4" strokeWidth={1.8} />
                {t('server.uploadBackup')}
              </Button>
            </>
          <Button
            accent
            busy={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api('/api/backups', { method: 'POST', body: { note: '' } })
                load()
              }, t('server.backupMade'))
            }
          >
            {t('server.backupNow')}
          </Button>
        </span>
      </div>
      <Feedback problem={server.problem} done={server.done} />
      <ul className="divide-y divide-ink-700 rounded-xl border border-ink-700 text-sm">
        {list.length === 0 && <li className="px-4 py-3 text-mist-500">{t('server.noBackups')}</li>}
        {list.map((entry) => (
          <li key={entry.name} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-mist-100">{moment(entry.created, i18n.language)}</div>
              <div className="text-xs text-mist-500">
                {entry.uploaded ? t('server.uploaded') : t(`server.kinds.${entry.kind}`)} · {t('server.backupContent', { boards: t('server.countBoards', { count: entry.boards }), files: t('server.countFiles', { count: entry.files }) })} · {size(entry.size)} · {entry.version}
              </div>
            </div>
            {/* Words, not four bare symbols. */}
            <div className="flex flex-wrap gap-1.5">
              <Button small label={forBackup(entry, t('server.check'))} onClick={() => void action.run(async () => setBrief({ ...(await api<Brief>(`/api/backups/${entry.name}/check`, { method: 'POST' })), name: entry.name }))}>
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
                {t('server.check')}
              </Button>
              <Button small label={forBackup(entry, t('server.download'))} onClick={() => setAsking({ kind: 'download', name: entry.name })}>
                  <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
                  {t('server.download')}
                </Button>
              <Button small label={forBackup(entry, t('server.restore'))} onClick={() => setAsking({ kind: 'restore', name: entry.name })}>
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
                  {t('server.restore')}
                </Button>
              <Button small danger label={forBackup(entry, t('server.deleteBackup'))} onClick={() => setAsking({ kind: 'delete', name: entry.name })}>
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
                  {t('server.deleteBackup')}
                </Button>
            </div>
          </li>
        ))}
      </ul>
      {brief && (
        <div className={'rounded-xl border px-4 py-3 text-sm ' + (brief.usable ? 'border-ok-500/40 bg-ok-500/10 text-mist-200' : 'border-bad-500/40 bg-bad-500/10 text-bad-500')}>
          {brief.usable ? t('server.checkOk', { boards: t('server.countBoards', { count: brief.boards }), files: t('server.countFiles', { count: brief.files }), add: t('server.countFiles', { count: brief.would_add }), remove: t('server.countFiles', { count: brief.would_remove }) }) : t('server.checkBad')}
        </div>
      )}
      {uploaded && <p className="rounded-xl border border-ok-500/40 bg-ok-500/10 px-4 py-3 text-sm text-mist-200">{t('server.uploadedHint')}</p>}
      {restarting && <p className="rounded-xl border border-warn-500/40 bg-warn-500/10 px-4 py-3 text-sm text-warn-500">{t('server.restarting')}</p>}
      <Feedback problem={action.problem} done={action.done} />
      {asking && (
        <Confirm
          title={t(`server.confirm.backup_${asking.kind}.title`)}
          text={t(`server.confirm.backup_${asking.kind}.text`)}
          confirm={t(`server.confirm.backup_${asking.kind}.button`)}
          danger={asking.kind !== 'download'}
          password={me?.sign_in === 'password'}
          onCancel={() => setAsking(null)}
          onConfirm={async (password) => {
            if (asking.kind === 'download') {
              const blob = await api<Blob>(`/api/backups/${asking.name}/download`, { method: 'POST', body: { password }, blob: true })
              saveAsFile(asking.name, blob)
            }
            if (asking.kind === 'delete') {
              await api(`/api/backups/${asking.name}`, { method: 'DELETE', body: { password } })
              load()
            }
            if (asking.kind === 'upload' && asking.file) {
              await api('/api/backups/upload', { method: 'POST', raw: asking.file, headers: { 'X-Nexcanvas-Password': passwordHeader(password) } })
              load()
              setUploaded(true)
            }
            if (asking.kind === 'restore') {
              await api(`/api/backups/${asking.name}/restore`, { method: 'POST', body: { password } })
              setRestarting(true)
              window.setTimeout(() => window.location.reload(), 8000)
            }
            setAsking(null)
          }}
        />
      )}
    </Card>
  )
}

type Locale = { code: string; name: string; keys: number }

export function LanguagesCard() {
  const { t } = useTranslation()
  const [list, setList] = useState<Locale[]>([])
  const [code, setCode] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const action = useAction()
  const load = useCallback(() => {
    api<Locale[]>('/api/locales').then((rows) => setList(rows.sort(byName)), () => undefined)
  }, [])
  useEffect(load, [load])
  const chip = 'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs'
  return (
    <Card id="languages" icon={Globe} title={t('server.languages')} text={t('server.languagesHint')}>
      <div className="flex flex-wrap gap-2">
        <span className={chip + ' border-ink-700 text-mist-300'}>Deutsch · {t('server.builtIn')}</span>
        <span className={chip + ' border-ink-700 text-mist-300'}>English · {t('server.builtIn')}</span>
        {list.map((entry) => (
          <span key={entry.code} className={chip + ' border-accent-500/40 text-mist-200'}>
            {entry.name} ({entry.code}) · {t('server.texts', { count: entry.keys })}
            <button
              type="button"
              aria-label={t('server.remove')}
              className="text-mist-500 hover:text-bad-500"
              onClick={() =>
                void action.run(async () => {
                  await api(`/api/locales/${entry.code}`, { method: 'DELETE' })
                  forgetAddedLanguages()
                  load()
                })
              }
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Button onClick={() => saveAsFile('nexcanvas-language-template.json', templateFile())}>
          <Download className="h-4 w-4" strokeWidth={1.8} />
          {t('server.template')}
        </Button>
        <Input label={t('server.languageCode')} value={code} onChange={(value) => setCode(value.trim())} placeholder="es" className="w-28" />
        <Button disabled={!code} busy={action.busy} onClick={() => file.current?.click()}>
          <Upload className="h-4 w-4" strokeWidth={1.8} />
          {t('server.upload')}
        </Button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const chosen = e.target.files?.[0]
            e.target.value = ''
            if (!chosen) return
            void action.run(async () => {
              await api(`/api/locales/${encodeURIComponent(code)}`, { method: 'PUT', raw: chosen })
              forgetAddedLanguages()
              load()
            }, t('server.languageAdded'))
          }}
        />
      </div>
      <Feedback problem={action.problem} done={action.done} />
    </Card>
  )
}

/** `at`: the moment with its offset, shown in the reader's own time; `time` is the server's clock. */
type LogLine = { time: string; level: string; logger: string; message: string; at?: string | null }
type LogMode = { mode: string; until: string | null; fixed_by_env: boolean; modes: string[] }

export function LogCard() {
  const { t, i18n } = useTranslation()
  const [lines, setLines] = useState<LogLine[] | null>(null)
  const [level, setLevel] = useState('')
  const [words, setWords] = useState('')
  const [mode, setMode] = useState<LogMode | null>(null)
  const [clearing, setClearing] = useState(false)
  const action = useAction()
  const load = useCallback(() => {
    api<LogLine[]>('/api/logs', { query: { level: level || undefined, search: words.trim() || undefined, limit: 300 } }).then(setLines, () => undefined)
  }, [level, words])
  useEffect(() => {
    const timer = window.setTimeout(load, 250)
    return () => window.clearTimeout(timer)
  }, [load])
  useEffect(() => {
    api<LogMode>('/api/logs/level').then(setMode, () => undefined)
  }, [])
  const tone = (line: LogLine) => (line.level === 'ERROR' || line.level === 'CRITICAL' ? 'text-bad-500' : line.level === 'WARNING' ? 'text-warn-500' : 'text-mist-300')
  return (
    <Card id="log" icon={Info} title={t('server.log')} text={t('server.logHint')}>
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label={t('server.level')}
          value={level}
          onChange={setLevel}
          options={[
            { value: '', label: t('server.allLevels') },
            { value: 'INFO', label: 'INFO' },
            { value: 'WARNING', label: 'WARNING' },
            { value: 'ERROR', label: 'ERROR' },
          ]}
          className="w-40"
        />
        <Input label={t('server.logSearch')} value={words} onChange={setWords} className="min-w-40 flex-1" />
        <Button onClick={load}>{t('server.refresh')}</Button>
      </div>
      <div className="nc-scroll max-h-[28rem] overflow-auto rounded-xl border border-ink-700 bg-ink-950 p-3 font-mono text-[11px] leading-5" role="log">
        {lines?.length === 0 && <p className="text-mist-500">{t('server.logEmpty')}</p>}
        {lines?.map((line, index) => (
          <div key={index} className={'break-words whitespace-pre-wrap ' + tone(line)}>
            <span className="text-mist-600">{line.at ? moment(line.at, i18n.language, true) : line.time}</span> {line.level} <span className="text-mist-500">{line.logger}</span> {line.message}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {mode && (
          <label className="block text-sm">
            <span className="text-xs font-medium text-mist-400">{t('server.detail')}</span>
            <select
              className="mt-1 h-9 w-56 rounded-lg border border-ink-700 bg-ink-850 px-2 text-sm text-mist-100"
              value={mode.mode}
              disabled={mode.fixed_by_env}
              onChange={(e) => void action.run(async () => setMode(await api<LogMode>('/api/logs/level', { method: 'PUT', body: { mode: e.target.value, minutes: e.target.value === 'detailed' || e.target.value === 'trace' ? 60 : 0 } })))}
            >
              {mode.modes.map((value) => (
                <option key={value} value={value}>
                  {t(`server.levels.${value}`)}
                </option>
              ))}
            </select>
          </label>
        )}
        <a href="/api/logs/download" className="inline-flex items-center gap-1.5 rounded-full border border-ink-700 px-3.5 py-1.5 text-sm text-mist-300 hover:bg-ink-850">
          <Download className="h-4 w-4" strokeWidth={1.8} />
          {t('server.download')}
        </a>
        <Button danger onClick={() => setClearing(true)}>
          {t('server.logClear')}
        </Button>
      </div>
      {mode?.until && <p className="text-xs text-mist-500">{t('server.logUntil', { time: clock(mode.until, i18n.language) })}</p>}
      <Feedback problem={action.problem} done={action.done} />
      {clearing && (
        <Confirm
          title={t('server.logClear')}
          text={t('server.logClearText')}
          confirm={t('server.logClear')}
          danger
          onCancel={() => setClearing(false)}
          onConfirm={async () => {
            await api('/api/logs', { method: 'DELETE' })
            setClearing(false)
            setLines([])
          }}
        />
      )}
    </Card>
  )
}
