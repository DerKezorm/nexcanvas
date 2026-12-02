/** The bin: boards moved to the trash, kept 30 days, to bring back or delete for good. Its own page at the foot of
 * the sidebar, as in every nex app (since 0.13.0; before it stood under the files). */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useBoards } from '../board/store'
import type { Board } from '../board/types'
import { ago } from '../lib/time'
import { useTitle } from '../lib/title'
import { Button, ConfirmDialog } from '../vendor/nexui'
import { troubleText, useAction } from './settings/actions'

export function TrashPage() {
  const { t, i18n } = useTranslation()
  useTitle(t('files.trash'))
  const boards = useBoards()
  const [purging, setPurging] = useState<Board | null>(null)
  const purge = useAction()
  useEffect(() => {
    void boards.loadBin().catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <main className="nc-scroll min-w-0 flex-1 overflow-y-auto" data-testid="trash-page">
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:px-8 sm:py-8">
        <section>
          <h1 className="text-2xl font-bold tracking-tight text-mist-100">{t('files.trash')}</h1>
          <p className="mt-1 text-sm text-mist-600">{t('files.trashHint')}</p>
          <ul className="mt-4 divide-y divide-ink-700/70 rounded-xl border border-ink-700 bg-ink-850">
            {boards.bin.length === 0 && <li className="px-4 py-3 text-sm text-mist-600">{t('files.trashEmpty')}</li>}
            {boards.bin.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <div className="truncate text-sm text-mist-100">{b.title}</div>
                  <div className="text-xs text-mist-600">
                    {boards.space(b.space)?.name} · {t('files.deleted', { when: ago(b.deleted!, i18n.language) })}
                  </div>
                </div>
                <Button kind="secondary" icon="RotateCcw" onClick={() => void boards.restore(b.id)}>
                  {t('files.restore')}
                </Button>
                <Button kind="danger" icon="Trash2" onClick={() => setPurging(b)}>
                  {t('files.purge')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {purging && (
        <ConfirmDialog
          title={t('files.purgeTitle')}
          text={t('files.purgeText', { title: purging.title })}
          confirm={{ label: t('files.purge'), kind: 'danger', icon: 'Trash2' }}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={purge.busy}
          error={troubleText(purge.problem) || undefined}
          onCancel={() => {
            setPurging(null)
            purge.clear()
          }}
          onConfirm={() =>
            void purge.run(async () => {
              await boards.purge(purging.id)
              setPurging(null)
            })
          }
        />
      )}
    </main>
  )
}
