import { SearchX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useTitle } from '../lib/title'
import { LinkButton } from './KitExtras'

/**
 * A link to something that is not there (any more), or not for this account: said in one sentence with the way back,
 * instead of showing something else under the wrong address.
 */
export function NotFound({ text, to = '/', back }: { text: string; to?: string; back?: string }) {
  const { t } = useTranslation()
  return (
    <div data-testid="not-found" className="mx-auto mt-10 max-w-md rounded-2xl border border-ink-700 bg-ink-900 p-6 text-center">
      <SearchX className="mx-auto h-6 w-6 text-mist-500" strokeWidth={1.8} aria-hidden />
      <p className="mt-3 text-sm text-mist-300">{text}</p>
      <div className="mt-4 flex justify-center">
        <LinkButton to={to} kind="primary" icon="ArrowLeft">
          {back ?? t('boards.all')}
        </LinkButton>
      </div>
    </div>
  )
}

/** An address inside nexcanvas no page answers to: said, not silently swapped for the overview. */
export function NotFoundPage() {
  const { t } = useTranslation()
  useTitle(null)
  return (
    <main className="nc-scroll min-w-0 flex-1 overflow-y-auto px-4">
      <NotFound text={t('notFound.page')} />
    </main>
  )
}
