import { Box, Globe, MoreHorizontal, Plus, Star, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'

import { NotFound } from '../components/NotFound'
import { useTitle } from '../lib/title'
import { useBoards, type Space } from '../board/store'
import { Thumb } from '../board/Thumb'
import { TITLE_MAX, type Board } from '../board/types'
import { useShell } from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { BoardMark, SpaceMark } from '../components/Marks'
import type { MenuAnchor } from '../components/Menu'
import { BoardMenu, RenameDialog as NameDialog, SpaceMenu, useBoardActions, useMenuOpener, useSpaceActions } from '../components/PlaceMenus'
import { Button } from '../vendor/nexui'
import { ago } from '../lib/time'

type Sort = 'updated' | 'title' | 'created'

/** The overview: all boards or those of one space, as cards with a small picture. */
export function BoardsPage() {
  const { t, i18n } = useTranslation()
  const boards = useBoards()
  const shell = useShell()
  const [params] = useSearchParams()
  const spaceId = Number(params.get('space') || 0)
  const space = spaceId ? boards.space(spaceId) : undefined
  const [sort, setSort] = useState<Sort>('updated')
  const [spaceMenu, setSpaceMenu] = useState<{ space: Space; anchor: MenuAnchor } | null>(null)
  const [boardMenu, setBoardMenu] = useState<{ board: Board; anchor: MenuAnchor } | null>(null)
  const spaceActions = useSpaceActions()
  const boardActions = useBoardActions()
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
      <main className="nc-scroll min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
          {unknown ? (
            <NotFound text={t('notFound.space')} />
          ) : waiting ? null : (
            <>
              {boards.loaded && boards.spaces.length === 0 && <NoSpaceHint />}
              <div className="flex flex-wrap items-center gap-3">
                {space && <SpaceMark space={space} size={20} />}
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
                {space && (
                  // The space's menu, the same as at its row in the sidebar (sharing is there, as in nexnotes).
                  <button
                    type="button"
                    aria-label={t('places.label', { name: space.name })}
                    title={t('places.label', { name: space.name })}
                    aria-haspopup="menu"
                    onClick={(e) => setSpaceMenu({ space, anchor: e.currentTarget })}
                    className="rounded-full p-1.5 text-mist-500 hover:bg-ink-850 hover:text-mist-100"
                    data-testid="space-head-menu"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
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

              {/* Every tile the same size: equal columns, every row as high as the highest tile, and the dashed "New board"
                  holds the room of a board tile (picture plus two lines), so it is as high even alone in its row. */}
              <div className="mt-6 grid auto-rows-fr gap-5 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]" data-testid="board-tiles">
                {(!space || space.role === 'edit' || space.role === 'manage') && boards.loaded && (
                  <button
                    type="button"
                    onClick={() => shell.newBoard(space?.id)}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border-2 border-dashed border-ink-700 text-mist-500 transition-colors hover:border-accent-500/70 hover:text-accent-400"
                    data-testid="new-board-tile"
                  >
                    <TileRoom />
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-ink-850 group-hover:bg-accent-500/15">
                        <Plus className="h-6 w-6" />
                      </span>
                      <span className="text-sm font-semibold">{t('board.new')}</span>
                    </span>
                  </button>
                )}
                {list.map((board) => (
                  <BoardCard key={board.id} board={board} onMenu={(anchor) => setBoardMenu({ board, anchor })} />
                ))}
              </div>
            </>
          )}
        </div>
      </main>
      {spaceMenu && (
        <SpaceMenu space={spaceMenu.space} anchor={spaceMenu.anchor} onClose={() => setSpaceMenu(null)} onAction={(action) => spaceActions.act(action, spaceMenu.space)} />
      )}
      {boardMenu && (
        <BoardMenu board={boardMenu.board} anchor={boardMenu.anchor} onClose={() => setBoardMenu(null)} onAction={(action) => boardActions.act(action, boardMenu.board)} />
      )}
      {spaceActions.node}
      {boardActions.node}
    </>
  )
}

/** The two parts of a board tile, shared with the empty room the "New board" tile keeps (`TileRoom`). */
const TILE_PICTURE = 'aspect-[16/10]'
const TILE_TEXT = 'p-3.5'

/** The room of a board tile, unseen: a picture and the two lines under it (title in `text-sm`, the line in `text-xs`). */
function TileRoom() {
  return (
    <span aria-hidden className="invisible block">
      <span className={TILE_PICTURE + ' block'} />
      <span className={TILE_TEXT + ' block'}>
        <span className="block text-sm">&nbsp;</span>
        <span className="mt-1 block h-4" />
      </span>
    </span>
  )
}

function BoardCard({ board, onMenu }: { board: Board; onMenu: (anchor: MenuAnchor) => void }) {
  const { t, i18n } = useTranslation()
  const boards = useBoards()
  const space = boards.space(board.space)
  const others = (space?.members ?? []).slice(0, 3)
  // A right click or a long press on the tile opens its menu where it was made.
  const opener = useMenuOpener(onMenu)
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-ink-700 bg-ink-850 transition-colors hover:border-ink-600" data-board-tile={board.id} {...opener}>
      <Link to={`/b/${board.id}`} className={TILE_PICTURE + ' block overflow-hidden border-b border-ink-700/70'} aria-label={board.title}>
        <Thumb board={board} />
      </Link>
      <div className={TILE_TEXT + ' flex items-start gap-2'}>
        <BoardMark board={board} size={16} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <Link to={`/b/${board.id}`} className="block truncate text-sm font-semibold text-mist-100 hover:text-accent-400">
            {board.title}
          </Link>
          <div className="mt-1 flex h-4 items-center gap-1.5 text-xs text-mist-600">
            <SpaceMark space={space} size={11} />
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
      <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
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
        <button
          type="button"
          aria-label={t('places.label', { name: board.title })}
          title={t('places.label', { name: board.title })}
          aria-haspopup="menu"
          onClick={(e) => onMenu(e.currentTarget)}
          className="nc-float grid h-8 w-8 place-items-center rounded-full"
          data-testid="board-tile-menu"
        >
          <MoreHorizontal className="h-4 w-4 text-mist-400" />
        </button>
      </div>
      {board.favorite && <Star className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 fill-accent-500 text-accent-500 drop-shadow group-hover:opacity-0" aria-hidden="true" />}
    </article>
  )
}

/** Renaming a board: the field knows the server's limit, and a refusal says why and keeps what was typed. */
export function RenameDialog({ board, onClose }: { board: Board; onClose: () => void }) {
  const { t } = useTranslation()
  const boards = useBoards()
  return <NameDialog title={t('board.rename')} label={t('board.name')} value={board.title} max={TITLE_MAX} onClose={onClose} onSave={(title) => boards.patch(board.id, { title })} />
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
      <Button kind="primary" icon="Plus" onClick={() => shell.newSpace()}>
        {t('sidebar.newSpace')}
      </Button>
    </div>
  )
}
