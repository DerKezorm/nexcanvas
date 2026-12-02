/**
 * "Share" of a space (since 0.11.0): the dialog of the shared module teilen (`vendor/nexteilen`), the same in every nex
 * app, on its routes under `/api/sharing` with nexcanvas' client. Every account of the server with picture and name,
 * the right before tapping (read, edit, manage), "Has access" with everybody who has the space, one's own row that only
 * reads and leaves; sharing is direct, no invitation to accept. New people are the operator's to invite (Settings ›
 * Server › Accounts). The lists of spaces and boards hear of every change and load again, and leaving takes the space
 * away. Teams are gone since 0.12.0: whoever had a space through a team has it as a share of its own.
 *
 * Since 0.13.0 it opens, as in nexnotes, from "Share …" in the space's menu (its row in the sidebar, the head of the
 * overview) and from Server › All spaces; the button in the head of the overview and the rows of Settings › Spaces are
 * gone.
 *
 * The operator managing a space of others only through its powers (`actsBeyond`) is nobody the space was shared with:
 * it gets its own small dialog "Rights in …" instead (`OperatorRightsDialog`, as in nexlore), and every member is told.
 */
import { useTranslation } from 'react-i18next'

import { api, type SpaceInfo } from '../api/client'
import { useBoards } from '../board/store'
import { NexuiLanguage } from '../vendor/nexui'
import { ShareDialog } from '../vendor/nexteilen/ShareDialog'
import type { ShareRequest } from '../vendor/nexteilen/teilen'
import { OperatorRightsDialog } from './OperatorRightsDialog'

/** nexcanvas' client in the form the module asks for (its `ApiError` carries the module's code). */
const shareRequest: ShareRequest = (path, init) => api(path, init ?? {})

/** Whether the account manages the space only through the operator's powers (no share of its own to manage). */
// eslint-disable-next-line react-refresh/only-export-components
export function actsBeyond(space: Pick<SpaceInfo, 'role'> & { own_role?: SpaceInfo['own_role'] }): boolean {
  return space.role === 'manage' && space.own_role !== undefined && space.own_role !== 'manage'
}

export function SpaceShareDialog({ spaceId, name, beyond = false, onLeave, onClose }: { spaceId: number; name: string; beyond?: boolean; onLeave?: () => void; onClose: () => void }) {
  // The module's words in the page's language, not only in the one `<html lang>` names.
  const { i18n } = useTranslation()
  const boards = useBoards()
  const refresh = () => void boards.refresh().catch(() => undefined)
  if (beyond) return <OperatorRightsDialog spaceId={spaceId} name={name} onChange={refresh} onClose={onClose} />
  return (
    <NexuiLanguage language={i18n.language}>
      <ShareDialog
        kind="space"
        id={spaceId}
        name={name}
        request={shareRequest}
        accountsHref="/settings/accounts"
        onChange={refresh}
        onLeave={() => {
          refresh()
          onLeave?.()
        }}
        onClose={onClose}
      />
    </NexuiLanguage>
  )
}
