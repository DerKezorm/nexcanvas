/**
 * The installable web app, as nextime and nexnotes dock it: the service worker (`public/sw.js`) is signed up at the
 * start of a built page, and a new version waiting shows as a bar over the page ("Es gibt eine neue Version von
 * nexcanvas." with "Neu laden"). The worker keeps the shell only, nothing of an account, so there is nothing for it to
 * forget when someone signs out.
 */
import { RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { listenForInstall, startWorker, takeUpdate, usePwa } from './worker'

export function UpdateBanner() {
  const { t } = useTranslation()
  const { update } = usePwa()
  if (!update) return null
  return (
    <p role="status" className="m-0 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-accent-500/30 bg-accent-500/10 px-4 py-2 text-sm text-mist-100" data-testid="pwa-update">
      <RefreshCw className="h-4 w-4 shrink-0 text-accent-400" aria-hidden />
      <span>{t('pwa.update')}</span>
      <button type="button" className="min-h-11 font-semibold text-accent-400 hover:underline" onClick={takeUpdate}>
        {t('pwa.reload')}
      </button>
    </p>
  )
}

if (import.meta.env.PROD) startWorker()
// The browser's offer to install comes once, early: kept for the card "Auf diesem Gerät installieren".
listenForInstall()
