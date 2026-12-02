import { Box, Copy, Globe, LogOut, MoreHorizontal, Palette, Pencil, Plus, Share2, Star, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { api, spacesApi } from '../api/client'
import { Problem } from '../components/Field'
import { NotFound } from '../components/NotFound'
import { problemText } from '../lib/errors'
import { useTitle } from '../lib/title'
import { useBoards } from '../board/store'
import { Thumb } from '../board/Thumb'
import { TITLE_MAX, type Board } from '../board/types'
import { useShell } from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { Dialog } from '../components/Dialog'
import { NewSpaceDialog } from '../components/NewSpaceDialog'
import { Popover } from '../components/Popover'
import { Sidebar } from '../components/Sidebar'
import { actsBeyond, SpaceShareDialog } from '../components/SpaceShareDialog'
import { useAuth } from '../state/auth'
import { useShareTexts } from '../vendor/nexteilen'
import { ConfirmDialog } from '../vendor/nexui'
import { troubleText, useAction } from './settings/actions'
import { ago } from '../lib/time'

type Sort = 'updated' | 'title' | 'created'

/** The overview: all boards or those of one space, as cards with a small picture. */
export function BoardsPage() {
  const { t, i18n } = useTranslation()
  const terms = useShareTexts(i18n.language).terms
  const boards = useBoards()
  const shell = useShell()
  const [params] = useSearchParams()
  const spaceId = Number(params.get('space') || 0)
  const space = spaceId ? boards.space(spaceId) : undefined
  const [editing, setEditing] = useState(false)
  const [trashing, setTrashing] = useState(false)
  const trash = useAction()
  const navigate = useNavigate()
  const [sort, setSort] = useState<Sort>('updated')
  const [sharing, setSharing] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const leave = useAction()
  const { me } = useAuth()
  const [renaming, setRenaming] = useState<Board | null>(null)
  // A link to a space that is not there (any more), or not for this account, says so once the spaces are known,
  // instead of silently showing all boards under the wrong address.
  const unknown = spaceId > 0 && boards.loaded && !space
  // Until then a link to a space shows nothing of its own, not "All boards" for a moment, in the page or the tab.
  const waiting = spaceId > 0 && !boards.loaded
  useTitle(unknown || waiting ? null : space ? space.name : t('boards.all'))

  const list = boards.boards
    .filter((b) => !b.deleted && (!space || b.space === space.id))
    .sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title, i18n.language) : sort === 'created' ? b.created - a.created : b.updated - a.updated))

  return (
    <>
      <Sidebar />
      <main className="nc-scroll min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
          {/* A phone has no side bar: the spaces sit here as a row. */}
          <nav className="nc-scroll -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 md:hidden" aria-label={t('sidebar.spaces')}>
            <Link to="/" className={'shrink-0 rounded-full border px-3 py-1 text-xs ' + (!space ? 'border-accent-500 text-mist-100' : 'border-ink-700 text-mist-400')}>
              {t('boards.all')}
            </Link>
            {boards.spaces.map((entry) => (
              <Link key={entry.id} to={`/?space=${entry.id}`} className={'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs ' + (space?.id === entry.id ? 'border-accent-500 text-mist-100' : 'border-ink-700 text-mist-400')}>
                <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
                {entry.name}
              </Link>
            ))}
            <button type="button" onClick={() => shell.newSpace()} className="flex shrink-0 items-center gap-1 rounded-full border border-dashed border-ink-700 px-3 py-1 text-xs text-mist-400">
              <Plus className="h-3.5 w-3.5" /> {t('sidebar.newSpace')}
            </button>
          </nav>
          {unknown ? (
            <NotFound text={t('notFound.space')} />
          ) : waiting ? null : (
            <>
              {boards.loaded && boards.spaces.length === 0 && <NoSpaceHint />}
              <div className="flex flex-wrap items-center gap-3">
                {space && <span className="h-3 w-3 rounded-full" style={{ background: space.color }} />}
                <h1 className="text-2xl font-bold tracking-tight text-mist-100">{space ? space.name : t('boards.all')}</h1>
                {space && (
                  <span className="ml-1 flex items-center gap-2 rounded-full border border-ink-700 py-1 pr-3 pl-1 text-xs text-mist-400" data-testid="space-people">
                    <span className="flex -space-x-1.5">
                      {space.members.slice(0, 4).map((m) => (
                        <Avatar key={m.id} person={m} className="h-6 w-6 text-[11px]" ring />
                      ))}
                    </span>
                    <Users className="h-3.5 w-3.5" />
                    {t('members.button', { count: space.people ?? space.members.length })}
                  </span>
                )}
                {space?.role === 'manage' && (
                  <button type="button" onClick={() => setSharing(true)} className="flex items-center gap-1.5 rounded-full border border-ink-700 px-3 py-1 text-xs text-mist-300 hover:bg-ink-850 hover:text-mist-100" data-testid="space-share">
                    <Share2 className="h-3.5 w-3.5" />
                    {actsBeyond(space) ? t('server.allSpaces.rights') : terms.share}
                  </button>
                )}
                {space && (
                  <Popover label={t('space.options')} className="rounded-full p-1.5 text-mist-500 hover:bg-ink-850 hover:text-mist-100" button={<MoreHorizontal className="h-4 w-4" />} align="left">
                    {(close) =>
                      space.role === 'manage' ? (
                        <>
                          <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); setEditing(true) }}>
                            <Palette className="h-4 w-4 text-mist-500" />
                            {t('space.edit')}
                          </button>
                          <div className="my-1 h-px bg-ink-700" />
                          <button
                            type="button"
                            role="menuitem"
                            className="nc-menu-item text-bad-500"
                            onClick={() => {
                              close()
                              setTrashing(true)
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            {t('space.trash')}
                          </button>
                        </>
                      ) : (
                        // Who only reads or edits leaves here (the dialog "Share" is the managers'; they leave there).
                        <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); setLeaving(true) }} data-testid="space-leave">
                          <LogOut className="h-4 w-4 text-mist-500" />
                          {t('space.leave')}
                        </button>
                      )
                    }
                  </Popover>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <label className="sr-only" htmlFor="sort">
                    {t('boards.sort')}
                  </label>
                  <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-full border border-ink-700 bg-ink-850 px-3 py-1.5 text-sm text-mist-300">
                    <option value="updated">{t('boards.sortUpdated')}</option>
                    <option value="title">{t('boards.sortTitle')}</option>
                    <option value="created">{t('boards.sortCreated')}</option>
                  </select>
                </div>
              </div>
              <p className="mt-1 text-sm text-mist-600">{t('boards.count', { count: list.length })}</p>

              <div className="mt-6 grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
                {(!space || space.role === 'edit' || space.role === 'manage') && boards.loaded && (
                  <button
                    type="button"
                    onClick={() => shell.newBoard(space?.id)}
                    className="group flex aspect-[16/12] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-ink-700 text-mist-500 transition-colors hover:border-accent-500/70 hover:text-accent-400"
                  >
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-ink-850 group-hover:bg-accent-500/15">
                      <Plus className="h-6 w-6" />
                    </span>
                    <span className="text-sm font-semibold">{t('board.new')}</span>
                  </button>
                )}
                {list.map((board) => (
                  <BoardCard key={board.id} board={board} onRename={() => setRenaming(board)} />
                ))}
              </div>
            </>
          )}
        </div>
      </main>
      {sharing && space && <SpaceShareDialog spaceId={space.id} name={space.name} beyond={actsBeyond(space)} onLeave={() => navigate('/')} onClose={() => setSharing(false)} />}
      {leaving && space && (
        <ConfirmDialog
          title={t('space.leaveTitle', { name: space.name })}
          text={t('space.leaveText')}
          confirm={{ label: t('space.leave'), kind: 'danger', icon: 'LogOut' }}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={leave.busy}
          error={troubleText(leave.problem) || undefined}
          onCancel={() => {
            setLeaving(false)
            leave.clear()
          }}
          onConfirm={() =>
            void leave.run(async () => {
              await api(`/api/sharing/space/${space.id}/people/${me?.id ?? 0}`, { method: 'DELETE' })
              setLeaving(false)
              await boards.refresh()
              navigate('/')
            })
          }
        />
      )}
      {trashing && space && (
        <ConfirmDialog
          title={t('space.trashTitle', { name: space.name })}
          text={t('space.trashText')}
          confirm={{ label: t('space.trash'), kind: 'danger', icon: 'Trash2' }}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={trash.busy}
          error={troubleText(trash.problem) || undefined}
          onCancel={() => {
            setTrashing(false)
            trash.clear()
          }}
          onConfirm={() =>
            void trash.run(async () => {
              await spacesApi.trash(space.id)
              setTrashing(false)
              await boards.refresh()
              navigate('/')
            })
          }
        />
      )}
      {editing && space && (
        <NewSpaceDialog
          initial={{ name: space.name, color: space.color, title: t('space.edit') }}
          onClose={() => setEditing(false)}
          onCreate={async (name, color) => {
            await spacesApi.change(space.id, { name, color })
            await boards.refresh()
            setEditing(false)
          }}
        />
      )}
      {renaming && <RenameDialog board={renaming} onClose={() => setRenaming(null)} />}
    </>
  )
}

function BoardCard({ board, onRename }: { board: Board; onRename: () => void }) {
  const { t, i18n } = useTranslation()
  const boards = useBoards()
  const navigate = useNavigate()
  const space = boards.space(board.space)
  const others = (space?.members ?? []).slice(0, 3)
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-ink-700 bg-ink-850 transition-colors hover:border-ink-600">
      <Link to={`/b/${board.id}`} className="block aspect-[16/10] overflow-hidden border-b border-ink-700/70" aria-label={board.title}>
        <Thumb board={board} />
      </Link>
      <div className="flex items-start gap-2 p-3.5">
        <div className="min-w-0 flex-1">
          <Link to={`/b/${board.id}`} className="block truncate text-sm font-semibold text-mist-100 hover:text-accent-400">
            {board.title}
          </Link>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-mist-600">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: space?.color }} />
            <span className="truncate">{space?.name}</span>
            <span>·</span>
            <span className="truncate" title={board.updatedBy}>{ago(board.updated, i18n.language)}</span>
            {board.publicLink && <Globe className="h-3 w-3 shrink-0 text-accent-400" aria-label={t('share.publicOn')} />}
          </div>
        </div>
        {others.length > 1 && (
          <span className="mt-0.5 flex -space-x-1.5">
            {others.map((m) => (
              <Avatar key={m.id} person={m} className="h-5 w-5 text-[10px]" ring />
            ))}
          </span>
        )}
      </div>
      <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          onClick={() => boards.patch(board.id, { favorite: !board.favorite })}
          aria-pressed={board.favorite}
          aria-label={board.favorite ? t('board.unfavorite') : t('board.favorite')}
          title={board.favorite ? t('board.unfavorite') : t('board.favorite')}
          className="nc-float grid h-8 w-8 place-items-center rounded-full"
        >
          <Star className={'h-4 w-4 ' + (board.favorite ? 'fill-accent-500 text-accent-500' : 'text-mist-400')} />
        </button>
        <Popover label={t('common.more')} className="nc-float grid h-8 w-8 place-items-center rounded-full" button={<MoreHorizontal className="h-4 w-4 text-mist-400" />}>
          {(close) => (
            <>
              <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); onRename() }}>
                <Pencil className="h-4 w-4 text-mist-500" />
                {t('board.rename')}
              </button>
              <button type="button" role="menuitem" className="nc-menu-item" onClick={async () => { close(); navigate(`/b/${await boards.duplicate(board.id, t('board.copyOf', { title: board.title }))}`) }}>
                <Copy className="h-4 w-4 text-mist-500" />
                {t('board.duplicate')}
              </button>
              <div className="my-1 h-px bg-ink-700" />
              <button type="button" role="menuitem" className="nc-menu-item text-bad-500" disabled={board.role === 'read'} onClick={() => { close(); void boards.trash(board.id) }}>
                <Trash2 className="h-4 w-4" />
                {t('board.trash')}
              </button>
            </>
          )}
        </Popover>
      </div>
      {board.favorite && <Star className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 fill-accent-500 text-accent-500 drop-shadow group-hover:opacity-0" aria-hidden="true" />}
    </article>
  )
}

/** Renaming a board: the field knows the server's limit, and a refusal says why and keeps what was typed. */
export function RenameDialog({ board, onClose }: { board: Board; onClose: () => void }) {
  const { t } = useTranslation()
  const boards = useBoards()
  const [title, setTitle] = useState(board.title)
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <Dialog title={t('board.rename')} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          try {
            await boards.patch(board.id, { title: title.trim() })
            onClose()
          } catch (error) {
            setProblem(problemText(error))
          }
        }}
        className="space-y-4"
      >
        <input className="nc-field" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} onFocus={(e) => e.target.select()} aria-label={t('board.name')} />
        <Problem text={problem} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="nc-btn nc-btn-ghost">
            {t('common.cancel')}
          </button>
          <button type="submit" className="nc-btn nc-btn-accent">
            {t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/**
 * Somebody without any space (new, or every right taken): what to do now, on the start page, not only in the dialog
 * for a new board: one makes a space.
 */
function NoSpaceHint() {
  const { t } = useTranslation()
  const shell = useShell()
  return (
    <div data-testid="no-space" className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-accent-500/40 bg-accent-500/[0.06] p-4">
      <Box className="h-5 w-5 shrink-0 text-accent-400" strokeWidth={1.8} aria-hidden />
      <p className="min-w-48 flex-1 text-sm text-mist-200">{t('boards.noSpace')}</p>
      <button type="button" onClick={() => shell.newSpace()} className="nc-btn nc-btn-accent">
        <Plus className="h-4 w-4" /> {t('sidebar.newSpace')}
      </button>
    </div>
  )
}
