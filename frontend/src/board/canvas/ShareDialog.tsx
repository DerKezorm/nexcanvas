import { Globe, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api, ApiError } from '../../api/client'
import { Dialog } from '../../components/Dialog'
import { errorText } from '../../lib/errors'
import { useAuth } from '../../state/auth'
import { useBoards } from '../store'
import type { Board } from '../types'
import { copyText } from '../../lib/copy'
import { Button } from '../../vendor/nexui'

type ShareState = { link: string; expires_at: string | null; password: boolean }

function CopyField({ value }: { value: string }) {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  return (
    <div className="flex gap-2">
      <input readOnly value={value} className="nc-field font-mono text-xs" onFocus={(e) => e.target.select()} />
      <Button
        kind="secondary"
        icon={done ? 'Check' : 'Copy'}
        onClick={() => {
          void copyText(value).catch(() => undefined)
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        }}
      >
        {done ? t('common.copied') : t('common.copy')}
      </Button>
    </div>
  )
}

/**
 * "Link for guests …" of a board (since 0.13.0 from the board's menu; the button "Share" in the board's head is gone,
 * the space is shared from its own menu, as in nexnotes): nexcanvas' page of the board for people without an account
 * (`/s/<token>`), with its end and password, while the operator allows it. The words are the module teilen's ("Link
 * for guests"); the dialog itself is still nexcanvas' own: the module's dialog has no form for a thing that only has a
 * guest link (a board is shared with people through its space), so it stays until the module offers one.
 */
export function ShareDialog({ board, onClose }: { board: Board; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const boards = useBoards()
  const space = boards.space(board.space)
  const [share, setShare] = useState<ShareState | null>(null)
  const [days, setDays] = useState('30')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const manage = space?.role === 'manage'
  const allowed = me?.shares_allowed ?? false

  useEffect(() => {
    api<ShareState>(`/api/boards/${board.id}/share`).then(setShare, () => setShare(null))
  }, [board.id])

  const fail = (error: unknown) => setProblem(error instanceof ApiError ? error.code : 'internal_error')

  // A link of a version before 0.13.0 may have a password; it keeps it until removed here. New links have none, as the
  // links for guests of every nex app (decided 02.12.2026).
  const dropPassword = async () => {
    setBusy(true)
    setProblem(null)
    try {
      setShare(await api<ShareState>(`/api/boards/${board.id}/share`, { method: 'PUT', body: { days: days === 'never' ? null : Number(days), no_password: true } }))
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  const publish = async () => {
    setBusy(true)
    setProblem(null)
    try {
      setShare(await api<ShareState>(`/api/boards/${board.id}/share`, { method: 'PUT', body: { days: days === 'never' ? null : Number(days) } }))
      void boards.refresh()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={t('share.title', { title: board.title })} onClose={onClose}>
      <section>
        <div className="flex items-start gap-3">
          <Globe className="mt-0.5 h-4 w-4 shrink-0 text-mist-500" />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-mist-100">{t('share.public')}</h3>
            <p className="mt-1 text-xs text-mist-600">{t('share.publicHint')}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={share !== null}
            aria-label={t('share.public')}
            disabled={!manage || !allowed || busy}
            onClick={async () => {
              if (share) {
                try {
                  await api(`/api/boards/${board.id}/share`, { method: 'DELETE' })
                  setShare(null)
                  void boards.refresh()
                } catch (error) {
                  fail(error)
                }
              } else await publish()
            }}
            className={'relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ' + (share ? 'bg-accent-500' : 'bg-ink-600')}
          >
            <span className={'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ' + (share ? 'left-[22px]' : 'left-0.5')} />
          </button>
        </div>
        {manage && allowed && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-mist-500">{t('share.expiry')}</span>
                <select className="nc-field" value={days} onChange={(e) => setDays(e.target.value)}>
                  {['1', '7', '30', '365', 'never'].map((v) => (
                    <option key={v} value={v}>
                      {v === 'never' ? t('share.never') : t('share.days', { count: Number(v) })}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {share?.password && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-ink-700 px-3 py-2 text-xs text-mist-400" data-testid="share-old-password">
                <span className="flex items-center gap-1.5">
                  <Lock className="h-3 w-3 shrink-0" />
                  {t('share.passwordOld')}
                </span>
                <button type="button" disabled={busy} onClick={() => void dropPassword()} className="shrink-0 font-semibold text-accent-400 hover:underline">
                  {t('share.passwordRemove')}
                </button>
              </div>
            )}
            {share && (
              <>
                <CopyField value={share.link} />
                <div className="flex items-center justify-between text-xs text-mist-600">
                  <span>{share.expires_at ? t('share.until', { date: new Date(share.expires_at).toLocaleDateString(i18n.language) }) : t('share.forever')}</span>
                  <button type="button" disabled={busy} onClick={publish} className="font-semibold text-accent-400 hover:underline">
                    {t('share.update')}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        {!allowed && <p className="mt-3 text-xs text-mist-600">{t('share.operatorOff')}</p>}
        {allowed && !manage && <p className="mt-3 text-xs text-mist-600">{t('share.onlyManagers')}</p>}
        {problem && <p className="mt-3 text-sm text-bad-500">{errorText(problem)}</p>}
      </section>
    </Dialog>
  )
}
