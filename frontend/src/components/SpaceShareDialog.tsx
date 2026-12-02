/**
 * "Share" of a space (0.11.0): the dialog of the shared module teilen (`vendor/nexteilen`), the same in every nex app,
 * on its routes under `/api/sharing` with nexcanvas' client. Every account of the server with picture and name, the
 * right before tapping (read, edit, manage), "Has access" with the people of the space, one's own row that only reads
 * and leaves; sharing is direct, no invitation to accept. New people are the operator's to invite (Settings › Server ›
 * Accounts). Teams keep their own dialog (`TeamRightsDialog`): the module knows people only. The lists of spaces and
 * boards hear of every change and load again, and leaving takes the space away.
 */
import { useTranslation } from 'react-i18next'

import { api } from '../api/client'
import { useBoards } from '../board/store'
import { NexuiLanguage } from '../vendor/nexui'
import { ShareDialog } from '../vendor/nexteilen/ShareDialog'
import type { ShareRequest } from '../vendor/nexteilen/teilen'

/** nexcanvas' client in the form the module asks for (its `ApiError` carries the module's code). */
const shareRequest: ShareRequest = (path, init) => api(path, init ?? {})

export function SpaceShareDialog({ spaceId, name, onLeave, onClose }: { spaceId: number; name: string; onLeave?: () => void; onClose: () => void }) {
  // The module's words in the page's language, not only in the one `<html lang>` names.
  const { i18n } = useTranslation()
  const boards = useBoards()
  return (
    <NexuiLanguage language={i18n.language}>
      <ShareDialog
        kind="space"
        id={spaceId}
        name={name}
        request={shareRequest}
        accountsHref="/settings/accounts"
        onChange={() => void boards.refresh().catch(() => undefined)}
        onLeave={() => {
          void boards.refresh().catch(() => undefined)
          onLeave?.()
        }}
        onClose={onClose}
      />
    </NexuiLanguage>
  )
}
