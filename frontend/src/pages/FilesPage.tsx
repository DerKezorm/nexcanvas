import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { mediaUrl } from '../api/client'
import { shownOf } from '../board/hiding'
import { useBoards } from '../board/store'
import type { FileItem, ImageItem } from '../board/types'
import { useTitle } from '../lib/title'

/** Every photo and file on the boards one can read, as nexlore's files page. The bin has its own page (`TrashPage`). */
export function FilesPage() {
  const { t } = useTranslation()
  useTitle(t('nav.files'))
  const boards = useBoards()
  // What lies in a hidden frame is not listed, as it is covered on the board.
  const media = boards.boards.flatMap((b) =>
    shownOf(b).items.filter((i): i is ImageItem | FileItem => i.kind === 'image' || i.kind === 'file').map((item) => ({ item, board: b })),
  )
  return (
    <main className="nc-scroll min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:px-8 sm:py-8">
        <section>
          <h1 className="text-2xl font-bold tracking-tight text-mist-100">{t('nav.files')}</h1>
          <p className="mt-1 text-sm text-mist-600">{t('files.intro', { count: media.length })}</p>
          <div className="mt-5 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
            {media.map(({ item, board }) => (
              <Link key={board.id + item.id} to={`/b/${board.id}`} className="group overflow-hidden rounded-xl border border-ink-700 bg-ink-850 hover:border-ink-600">
                <div className="grid aspect-square place-items-center overflow-hidden bg-ink-800">
                  {item.kind === 'image' ? <img src={mediaUrl(item.media, true)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <FileText className="h-10 w-10 text-mist-600" />}
                </div>
                <div className="p-2">
                  <div className="truncate text-xs text-mist-200">{item.kind === 'file' ? item.name : (item.caption ?? t('files.photo'))}</div>
                  <div className="truncate text-[11px] text-mist-600">{board.title}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
