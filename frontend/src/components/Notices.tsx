import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../api/client'
import { useBoards } from '../board/store'
import { errorText } from '../lib/errors'
import { aboutMe, answerNotice, leaveFromNotice, type Notice } from '../lib/notices'
import { useAuth } from '../state/auth'
import { useShareTexts } from '../vendor/nexteilen'

/** The waiting notices as lines with their buttons, as in nexlore's sidebar: a shared space to keep ("Seen") or leave,
 * an invitation of before to accept or decline, anything else to mark seen. */
export function NoticeList({ notices }: { notices: Notice[] }) {
  const { t, i18n } = useTranslation()
  // "Verlassen" in the module's word (teilen 0.1.3, decision 10).
  const terms = useShareTexts(i18n.language).terms
  const { me } = useAuth()
  const boards = useBoards()
  const [problem, setProblem] = useState<string | null>(null)
  const answer = (notice: Notice, accept: boolean) => {
    setProblem(null)
    answerNotice(notice.id, accept).then(
      () => accept && void boards.refresh(),
      (error: unknown) => setProblem(error instanceof ApiError ? error.code : 'internal_error'),
    )
  }
  const leave = (notice: Notice) => {
    setProblem(null)
    leaveFromNotice(notice.id).then(
      () => void boards.refresh(),
      (error: unknown) => setProblem(error instanceof ApiError ? error.code : 'internal_error'),
    )
  }
  return (
    <>
      <ul className="space-y-1">
        {notices.map((notice) => (
          <li key={notice.id} data-notice={notice.kind} className="rounded-lg px-2.5 py-1.5 text-[13px] text-mist-300">
            <p>{t(`notices.${notice.kind}${notice.kind.startsWith('operator_') && notice.kind !== 'operator_unlinked' && aboutMe(notice, me) ? '_self' : ''}`, { actor: notice.actor, subject: notice.subject, space: notice.space, role: notice.role ? t(`roles.${notice.role}`) : '' })}</p>
            <div className="mt-1 flex gap-1.5">
              {notice.kind === 'shared' ? (
                <>
                  <button type="button" onClick={() => answer(notice, false)} className="rounded-md bg-accent-500/15 px-2 py-0.5 text-xs text-accent-300 hover:bg-accent-500/25">
                    {t('notices.seen')}
                  </button>
                  <button type="button" onClick={() => leave(notice)} className="rounded-md px-2 py-0.5 text-xs text-mist-400 hover:bg-ink-850" data-testid="notice-leave">
                    {terms.leave}
                  </button>
                </>
              ) : notice.kind === 'invite' ? (
                <>
                  <button type="button" onClick={() => answer(notice, true)} className="rounded-md bg-accent-500/15 px-2 py-0.5 text-xs text-accent-300 hover:bg-accent-500/25">
                    {t('notices.accept')}
                  </button>
                  <button type="button" onClick={() => answer(notice, false)} className="rounded-md px-2 py-0.5 text-xs text-mist-400 hover:bg-ink-850">
                    {t('notices.decline')}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => answer(notice, false)} className="rounded-md px-2 py-0.5 text-xs text-mist-400 hover:bg-ink-850">
                  {t('notices.seen')}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="px-2.5 text-xs text-bad-500">
          {errorText(problem)}
        </p>
      )}
    </>
  )
}
