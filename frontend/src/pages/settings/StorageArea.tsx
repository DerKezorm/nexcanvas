/**
 * Server › Storage and backups: the cards "Speicher" and "Sicherung" of the shared module sicherung
 * (`vendor/nexsicherung`, bauplaene/sicherung 1.0.5) over its routes (`/api/server/storage`). nexcanvas hands it its
 * sentence of what a backup holds, the word for its media folder, the counts of an entry (boards and files, as 0.10.0
 * listed them) and what a restore changes in the media folder.
 */
import { useTranslation } from 'react-i18next'

import { tabFetch } from '../../lib/tabFetch'
import { useAuth } from '../../state/auth'
import { StorageArea as SharedStorageArea } from '../../vendor/nexsicherung/StorageArea'
import { makeSicherungApi, type Brief, type Entry } from '../../vendor/nexsicherung/sicherung'
import { languageOf } from '../../vendor/nexui'

const api = makeSicherungApi((path, init) => {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  return tabFetch(path, { ...init, headers })
}, '/api/server/storage')

const number = (value: unknown) => (typeof value === 'number' ? value : 0)

export function StorageArea() {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const facts = (entry: Entry) =>
    entry.facts && ('boards' in entry.facts || 'files' in entry.facts)
      ? t('server.backupContent', { boards: t('server.countBoards', { count: number(entry.facts.boards) }), files: t('server.countFiles', { count: number(entry.facts.files) }) })
      : null
  const details = (brief: Brief) => {
    const found = brief.details ?? {}
    return (
      <p className="m-0" data-testid="restore-files">
        {t('server.restoreChanges', {
          add: t('server.countFiles', { count: number(found.would_add) }),
          change: t('server.countFiles', { count: number(found.would_change) }),
          remove: t('server.countFiles', { count: number(found.would_remove) }),
        })}
      </p>
    )
  }
  return (
    <SharedStorageArea
      app="nexcanvas"
      things={t('settings.things')}
      holds={t('server.backupHolds')}
      api={api}
      password={me?.sign_in === 'password'}
      partLabel={(key) => (key === 'media' ? t('server.partMedia') : undefined)}
      facts={facts}
      details={details}
      language={languageOf(i18n.language)}
    />
  )
}
