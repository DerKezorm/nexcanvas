/**
 * The operator's settings as the server keeps them (`/api/settings`, read once per area), the card "Alle Bereiche" of
 * Server › Konten (every space with who manages it) and the post module's card "Mail". The other server cards stand in
 * their areas (`GeneralCards`, `SignInArea`, `StorageArea`, `LogCard`, `AccountsTab`, `tokens/KeysCards`).
 */
import { Box, Share2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api, ApiError, type AddressQuestion, type SpaceInfo } from '../../api/client'
import { actsBeyond, SpaceShareDialog } from '../../components/SpaceShareDialog'
import { MailCard as PostMailCard } from '../../vendor/nexpost/MailCard'
import type { PostRequest } from '../../vendor/nexpost/mailserver'
import { useShareTexts } from '../../vendor/nexteilen'
import { Button, Card, Row, Rows } from '../../vendor/nexui'
import { ASKED, useAction } from './actions'
import { Outcome } from './Outcome'

export type ServerSettings = {
  public_url: string
  password_login: boolean
  two_factor_required: boolean
  shares_allowed: boolean
  backup_schedule: 'off' | 'daily' | 'weekly' | 'monthly'
  backup_keep: number
  smtp_host: string
  smtp_port: number
  smtp_security: 'starttls' | 'tls' | 'none'
  smtp_user: string
  smtp_password_set: boolean
  smtp_from: string
  api_tokens_allowed: boolean
  upload_max_mb: number
  upload_ceiling_mb: number
  strip_location: boolean
  update_check: boolean
  /** Requests come with proxy headers, but no trusted proxy is set (read only). */
  proxy_unknown?: boolean
}

type Change = Partial<ServerSettings> & { smtp_password?: string }
export type Server = ReturnType<typeof useServerSettings>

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

type AdminSpace = { id: number; name: string; members: number; managers: string[]; role: SpaceInfo['role']; own_role?: SpaceInfo['own_role'] }

/** Every space with who manages it, without its contents: the operator resets rights here. */
export function AllSpacesCard() {
  const { t, i18n } = useTranslation()
  const terms = useShareTexts(i18n.language).terms
  const [spaces, setSpaces] = useState<AdminSpace[]>([])
  const [open, setOpen] = useState<AdminSpace | null>(null)
  const { problem, run } = useAction()
  const load = useCallback(() => run(async () => setSpaces(await api<AdminSpace[]>('/api/admin/spaces'))), [run])
  useEffect(() => {
    void load()
  }, [load])
  return (
    <Card id="all-spaces" icon={Box} title={t('server.allSpaces.title')} subtitle={t('server.allSpaces.text')}>
      {spaces.length === 0 ? (
        <p className="m-0 text-sm text-[var(--nexui-text-muted)]">{t('server.allSpaces.none')}</p>
      ) : (
        <Rows>
          {spaces.map((space) => (
            <Row
              key={space.id}
              name={space.name}
              sub={
                space.members === 0
                  ? t('server.allSpaces.yours')
                  : space.managers.length
                    ? t('server.allSpaces.members', { count: space.members, managers: space.managers.join(', ') })
                    : t('server.allSpaces.membersNoManager', { count: space.members })
              }
              action={
                <Button size="sm" kind="secondary" icon={actsBeyond(space) ? 'Users' : Share2} onClick={() => setOpen(space)} testId={`all-spaces-rights-${space.id}`}>
                  {actsBeyond(space) ? t('server.allSpaces.rights') : terms.share}
                </Button>
              }
            />
          ))}
        </Rows>
      )}
      <Outcome problem={problem} />
      {open && (
        // The dialog "Share" of the module where the operator manages the space itself (or nobody has it); in a space
        // of others its own dialog "Rights in …", as in nexlore (its changes there are told to every member).
        <SpaceShareDialog
          spaceId={open.id}
          name={open.name}
          beyond={actsBeyond(open)}
          onClose={() => {
            setOpen(null)
            void load()
          }}
        />
      )}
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

