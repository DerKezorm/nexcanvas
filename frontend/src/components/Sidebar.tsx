/**
 * The sidebar, built as nexnotes': the name at the top, under it "New board", the search field, the templates and the
 * files, then what waits ("New for you"), recent boards, favourites and the spaces with their boards; at the foot the
 * trash, and under a line the own account with the way to the settings. On a phone it is the drawer behind
 * the menu button (`AppShell`); a board has none, it takes the whole height.
 *
 * Every space and board shows its symbol in its colour (`Marks.tsx`) and has its menu (since 0.13.0, as nexnotes'
 * folder rows): "…" on hover and focus (always under a finger), a right click, a long press, Shift+F10 or the menu key.
 */
import { ChevronDown, ChevronRight, FileStack, LayoutDashboard, LayoutTemplate, Plus, Search, Settings, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'

import { useBoards, type Space } from '../board/store'
import type { Board } from '../board/types'
import { useNotices } from '../lib/notices'
import { useAuth } from '../state/auth'
import { Button } from '../vendor/nexui'
import { useShell } from './AppShell'
import { Avatar } from './Avatar'
import { Logo } from './Logo'
import { BoardMark, SpaceMark } from './Marks'
import type { MenuAnchor } from './Menu'
import { NoticeList } from './Notices'
import { BoardMenu, MenuButton, SpaceMenu, useBoardActions, useMenuOpener, useSpaceActions } from './PlaceMenus'

/** A row of the sidebar: 32 px high (44 px under a finger), the chosen one in coral on its wash. */
const ROW = 'flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13.5px] pointer-coarse:h-11 '
const QUIET = 'text-mist-300 hover:bg-ink-800 hover:text-mist-100'
const CHOSEN = 'nc-chosen font-semibold'
const TITLE = 'py-1 text-[11px] font-semibold tracking-[0.06em] uppercase'

function isMac(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
}

/** A section with a title that folds it (recent, favourites). */
function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="mt-3">
      <button type="button" onClick={onToggle} aria-expanded={open} className={'flex w-full items-center gap-1 rounded-lg px-2.5 text-mist-500 hover:text-mist-300 ' + TITLE}>
        <span className="flex-1 text-left">{title}</span>
        {open ? <ChevronDown aria-hidden className="h-3 w-3" strokeWidth={3} /> : <ChevronRight aria-hidden className="h-3 w-3" strokeWidth={3} />}
      </button>
      {open && <div className="mt-0.5">{children}</div>}
    </section>
  )
}

/** "Search" as a field with its key (nexnotes' `SearchEntry`): it opens the quick switcher, as Ctrl/⌘ K does everywhere. */
function SearchEntry({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation()
  const mac = isMac()
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="sidebar-search"
      aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
      className="mb-2 flex h-9 w-full items-center gap-2 rounded-[9px] border border-ink-700 px-2.5 text-[13.5px] text-mist-500 hover:bg-ink-800 hover:text-mist-100"
    >
      <Search className="h-[15px] w-[15px]" strokeWidth={2} aria-hidden />
      <span className="flex-1 text-left">{t('search.button')}</span>
      <kbd className="hidden md:inline" data-testid="search-key">
        {mac ? '⌘ K' : `${t('keys.ctrl')} K`}
      </kbd>
    </button>
  )
}

/** The "…" of a row, hidden until the row is hovered or focused; always there under a finger. */
const ROW_MENU = 'hidden group-focus-within:block group-hover:block pointer-coarse:block'

/** A board in the sidebar: its mark, its name, its menu. */
function BoardRow({ board, onNavigate, onMenu }: { board: Board; onNavigate: () => void; onMenu: (board: Board, anchor: MenuAnchor) => void }) {
  const { t } = useTranslation()
  const opener = useMenuOpener((anchor) => onMenu(board, anchor))
  return (
    <div className={'group ' + ROW + QUIET + ' pr-1'} data-board-row={board.id} {...opener}>
      <Link to={`/b/${board.id}`} onClick={onNavigate} className="flex h-full min-w-0 flex-1 items-center gap-2">
        <BoardMark board={board} />
        <span className="min-w-0 flex-1 truncate">{board.title}</span>
      </Link>
      <MenuButton label={t('places.label', { name: board.title })} onOpen={(anchor) => onMenu(board, anchor)} className={ROW_MENU} testId="board-row-menu" />
    </div>
  )
}

/** The row of a space: its menu on a right click, a long press, Shift+F10 or the menu key. */
function SpaceRow({ space, onMenu, className, children }: { space: Space; onMenu: (anchor: MenuAnchor) => void; className: string; children: ReactNode }) {
  const opener = useMenuOpener(onMenu)
  return (
    <div className={className} data-space-row={space.id} {...opener}>
      {children}
    </div>
  )
}

/** `onNavigate`: the drawer on a phone closes when a place is chosen or a dialog opens. */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  const boards = useBoards()
  const shell = useShell()
  const { me } = useAuth()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const overview = pathname === '/'
  const chosen = overview && params.get('space') ? Number(params.get('space')) : null
  const [open, setOpen] = useState({ recent: true, favorites: true })
  const [shut, setShut] = useState<Record<string, boolean>>({})
  const live = boards.boards.filter((b) => !b.deleted)
  const recent = [...live].sort((a, b) => b.opened - a.opened).slice(0, 3)
  const favorites = live.filter((b) => b.favorite)
  const notices = useNotices()
  const shown = me?.display_name || me?.name || ''
  const done = () => onNavigate?.()
  const [boardMenu, setBoardMenu] = useState<{ board: Board; anchor: MenuAnchor } | null>(null)
  const [spaceMenu, setSpaceMenu] = useState<{ space: Space; anchor: MenuAnchor } | null>(null)
  const boardActions = useBoardActions()
  const spaceActions = useSpaceActions()
  const openBoardMenu = (board: Board, anchor: MenuAnchor) => setBoardMenu({ board, anchor })

  const boardRow = (board: Board) => <BoardRow key={board.id} board={board} onNavigate={done} onMenu={openBoardMenu} />

  return (
    <nav aria-label={t('app.mainMenu')} className="flex h-full w-[260px] flex-col border-r border-ink-700 bg-ink-900" data-testid="sidebar">
      <div className="px-4 pt-4 pb-3">
        {/* A plain link: the way home is never "the chosen page" (that is "All boards" below). */}
        <Link to="/" onClick={done} aria-label={t('app.home')} className="inline-flex">
          <Logo className="h-[30px] w-[30px]" withWordmark wordmarkAlways />
        </Link>
      </div>
      <div className="px-2">
        <div className="pb-2">
          <Button
            kind="primary"
            icon="Plus"
            wide
            title={t('board.newShortcut')}
            aria-keyshortcuts="Alt+N"
            testId="new-board"
            onClick={() => {
              done()
              shell.newBoard()
            }}
          >
            {t('board.new')}
          </Button>
        </div>
        <SearchEntry
          onOpen={() => {
            done()
            shell.search()
          }}
        />
        {/* The app's own pages right under the search: templates and files. */}
        <div className="pb-1" data-testid="sidebar-pages">
          {[
            { to: '/templates', label: t('nav.templates'), Icon: LayoutTemplate },
            { to: '/files', label: t('nav.files'), Icon: FileStack },
          ].map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} onClick={done} className={({ isActive }) => ROW + (isActive ? CHOSEN : QUIET)}>
              <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="nc-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2" data-testid="sidebar-places">
        {notices.length > 0 && (
          <section className="mt-1" data-testid="sidebar-notices">
            <div className={'px-2.5 text-accent-400 ' + TITLE}>{t('notices.section', { count: notices.length })}</div>
            <div className="mt-0.5">
              <NoticeList notices={notices} />
            </div>
          </section>
        )}
        <Section title={t('sidebar.recent')} open={open.recent} onToggle={() => setOpen((o) => ({ ...o, recent: !o.recent }))}>
          {recent.map(boardRow)}
        </Section>
        <Section title={t('sidebar.favorites')} open={open.favorites} onToggle={() => setOpen((o) => ({ ...o, favorites: !o.favorites }))}>
          {favorites.length === 0 && <p className="px-2.5 py-1 text-xs text-mist-500">{t('sidebar.noFavorites')}</p>}
          {favorites.map(boardRow)}
        </Section>
        <section className="mt-3">
          <div className="flex items-center justify-between pr-1 pl-2.5">
            <span className={'text-mist-500 ' + TITLE}>{t('sidebar.spaces')}</span>
            <button type="button" className="rounded-md p-1 text-mist-500 hover:bg-ink-800 hover:text-mist-100" title={t('sidebar.newSpace')} aria-label={t('sidebar.newSpace')} onClick={() => { done(); shell.newSpace() }}>
              <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          </div>
          <div className="mt-0.5">
            <Link to="/" onClick={done} aria-current={overview && chosen === null ? 'page' : undefined} className={ROW + (overview && chosen === null ? CHOSEN : 'text-mist-100 hover:bg-ink-800')}>
              <LayoutDashboard aria-hidden className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{t('boards.all')}</span>
              <span data-contrast="counter" className="shrink-0 text-xs text-mist-500 tabular-nums">{live.length}</span>
            </Link>
            {boards.spaces.map((space) => {
              const inside = live.filter((b) => b.space === space.id)
              const isOpen = !shut[space.id]
              const here = chosen === space.id
              return (
                <div key={space.id}>
                  <SpaceRow space={space} onMenu={(anchor) => setSpaceMenu({ space, anchor })} className={'group flex h-8 items-center gap-1 rounded-lg pr-1 pl-1 text-[13.5px] pointer-coarse:h-11 ' + (here ? CHOSEN : 'text-mist-100 hover:bg-ink-800')}>
                    <button
                      type="button"
                      onClick={() => setShut((s) => ({ ...s, [space.id]: isOpen }))}
                      className="flex h-5 w-4 shrink-0 items-center justify-center rounded text-mist-500 hover:text-mist-100"
                      aria-expanded={isOpen}
                      aria-label={(isOpen ? t('sidebar.collapse') : t('sidebar.expand')) + ': ' + space.name}
                    >
                      {isOpen ? <ChevronDown aria-hidden className="h-3 w-3" strokeWidth={3} /> : <ChevronRight aria-hidden className="h-3 w-3" strokeWidth={3} />}
                    </button>
                    <Link to={`/?space=${space.id}`} onClick={done} aria-current={here ? 'page' : undefined} className="flex h-full min-w-0 flex-1 items-center gap-2">
                      <SpaceMark space={space} />
                      <span className="min-w-0 flex-1 truncate">{space.name}</span>
                      <span data-contrast="counter" className="shrink-0 text-xs text-mist-500 tabular-nums group-focus-within:hidden group-hover:hidden pointer-coarse:hidden">
                        {inside.length}
                      </span>
                    </Link>
                    <MenuButton label={t('places.label', { name: space.name })} onOpen={(anchor) => setSpaceMenu({ space, anchor })} className={ROW_MENU} testId="space-row-menu" />
                  </SpaceRow>
                  {isOpen && (
                    <div className="ml-3 border-l border-ink-700 pl-1.5">
                      {inside.map(boardRow)}
                      {inside.length === 0 && <p className="px-2.5 py-1 text-xs text-mist-500">{t('sidebar.nothingHere')}</p>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      </div>
      <div className="border-t border-ink-700 px-2 py-2">
        {/* At the foot as in every nex app: the trash, above the account. */}
        <NavLink to="/trash" onClick={done} data-testid="sidebar-trash" className={({ isActive }) => ROW + (isActive ? CHOSEN : QUIET)}>
          <Trash2 aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          {t('files.trash')}
        </NavLink>
      </div>
      <div className="border-t border-ink-700 p-2">
        <NavLink
          to="/settings"
          onClick={done}
          aria-label={`${shown} · ${t('settings.title')}`}
          title={`${shown} · ${t('settings.title')}`}
          data-testid="sidebar-account"
          className={({ isActive }) => 'flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-sm transition-colors ' + (isActive ? 'nc-chosen' : 'text-mist-300 hover:bg-ink-800 hover:text-mist-100')}
        >
          {me && <Avatar person={me} className="h-7 w-7 text-xs" />}
          {/* The gear says "settings"; the word stays for screen readers and the tooltip. */}
          <span className="min-w-0 flex-1 truncate">{shown}</span>
          <Settings aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.8} />
        </NavLink>
      </div>
      {boardMenu && (
        <BoardMenu
          board={boardMenu.board}
          anchor={boardMenu.anchor}
          onClose={() => setBoardMenu(null)}
          onAction={(action) => {
            // Only what leaves for another page closes the drawer on a phone; a dialog opens over it.
            if (action === 'open' || action === 'duplicate') done()
            boardActions.act(action, boardMenu.board)
          }}
        />
      )}
      {spaceMenu && (
        <SpaceMenu
          space={spaceMenu.space}
          anchor={spaceMenu.anchor}
          onClose={() => setSpaceMenu(null)}
          onAction={(action) => {
            if (action === 'newBoard') done()
            spaceActions.act(action, spaceMenu.space)
          }}
        />
      )}
      {boardActions.node}
      {spaceActions.node}
    </nav>
  )
}
