/** nexcanvas' side of the operator's account list of the shared account module (konten 0.3.9/0.3.10): what its server
 * can do and its rows as the module knows them. */
import type { AccountRow } from '../../api/client'
import { personColor } from '../../board/canvas/Peers'
import { avatarUrl } from '../../lib/avatar'
import { capsOf, type AccountCaps, type ListedAccount } from '../../vendor/nexkonten/konten'

/** What nexcanvas' server can do for the operator (`ACCOUNT_CAPS`, the module's table of 25.11.2026): everything of its
 * own and the module's standard functions; nexcanvas has no row of `FEATURES` (no storage limit, no AI). */
export const APP_CAPS: AccountCaps = capsOf('nexcanvas', {
  rename: true,
  emailRemove: true,
  resetLink: true,
  factorReset: true,
  signOut: true,
  unlink: true,
})

/** One row of nexcanvas' answer as the module's list knows it (the names of the interface stay). */
export function listedOf(row: AccountRow, ownId: number | undefined): ListedAccount {
  return {
    id: row.id,
    username: row.name,
    displayName: row.display_name,
    email: row.email,
    emailConfirmed: row.email_confirmed,
    emailDuplicate: row.email_duplicate,
    operator: row.role === 'operator',
    self: row.id === ownId,
    hasPassword: row.has_password,
    authenticator: row.two_factor,
    passkeys: row.passkeys ?? 0,
    providers: row.providers.map((provider) => ({ id: provider.id, label: provider.label })),
    blocked: row.blocked,
    blockedAt: row.blocked_at,
    locked: row.locked,
    deletedAt: row.deleted_at,
    purgeAt: row.purge_at,
    lastSeenAt: row.last_seen_at,
    picture: avatarUrl(row.id, row.avatar),
    // The colour nexcanvas gives each person (its pointer on a board), so the letter wears it too (konten 0.3.10).
    color: personColor(row.color_key ?? row.name),
  }
}
