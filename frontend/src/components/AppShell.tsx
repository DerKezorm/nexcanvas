import { FileStack, LayoutGrid, LayoutTemplate, Plus, Search } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useMatch, useNavigate } from 'react-router-dom'

import { useBoards } from '../board/store'
import { AccountMenu } from './AccountMenu'
import { Logo } from './Logo'
import { NewBoardDialog } from './NewBoardDialog'
import { NewSpaceDialog } from './NewSpaceDialog'
import { QuickSwitcher } from './QuickSwitcher'
import { ThemeSwitcher } from './ThemeSwitcher'
import { tabFetch } from '../lib/tabFetch'
import { UpdateBanner } from '../pwa/register'
import { useAuth } from '../state/auth'
import { WhatsNewAfterUpdate } from '../vendor/nexwasneu'

interface Shell {
  newBoard: (space?: number, template?: string) => void
  newSpace: () => void
  search: () => void
}

const ShellContext = createContext<Shell>({ newBoard: () => undefined, newSpace: () => undefined, search: () => undefined })

// eslint-disable-next-line react-refresh/only-export-components
export function useShell(): Shell {
  return useContext(ShellContext)
}

function navClass(isActive: boolean): string {
  return (
    'inline-flex shrink-0 items-center gap-2 rounded-full px-2.5 py-1.5 text-sm font-medium transition-colors sm:px-3.5 ' +
    (isActive ? 'bg-accent-500/15 text-accent-400' : 'text-mist-500 hover:bg-ink-850 hover:text-mist-100')
  )
}

/** The frame from nexlore: header with menu, new, search, light/dark and the account; the page below. */
export function AppShell() {
  const { t, i18n } = useTranslation()
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const boards = useBoards()
  const [asking, setAsking] = useState<{ space?: number; template?: string } | null>(null)
  const [searching, setSearching] = useState(false)
  const [spaceDialog, setSpaceDialog] = useState(false)

  const newBoard = useCallback((space?: number, template?: string) => setAsking({ space, template }), [])
  const newSpace = useCallback(() => setSpaceDialog(true), [])
  const search = useCallback(() => setSearching(true), [])
  const shell = useMemo(() => ({ newBoard, newSpace, search }), [newBoard, newSpace, search])
  // A board takes the whole height (a projector in class has little of it): its own small bars float over it.
  const onBoard = useMatch('/b/:id') !== null

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearching(true)
      }
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        setAsking({})
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const items = [
    { to: '/', label: 'nav.boards', Icon: LayoutGrid, end: true },
    { to: '/templates', label: 'nav.templates', Icon: LayoutTemplate },
    { to: '/files', label: 'nav.files', Icon: FileStack },
  ]

  return (
    <ShellContext.Provider value={shell}>
      <div className="flex h-dvh flex-col overflow-hidden">
        <header className={'z-20 shrink-0 border-b border-ink-700/80 bg-ink-950/80 backdrop-blur-xl ' + (onBoard ? 'hidden' : '')}>
          <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-4 sm:px-4">
            <NavLink to="/" className="hidden shrink-0 sm:block" aria-label={t('app.home')}>
              <Logo withWordmark />
            </NavLink>
            <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" aria-label={t('app.mainMenu')}>
              {items.map(({ to, label, Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={({ isActive }) => navClass(isActive)} aria-label={t(label)}>
                  <Icon className="h-4 w-4" strokeWidth={1.8} />
                  <span className="hidden lg:inline">{t(label)}</span>
                </NavLink>
              ))}
            </nav>
            <button type="button" onClick={() => setAsking({})} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-accent-500 px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-400" title={t('board.newShortcut')}>
              <Plus className="h-4 w-4" strokeWidth={2.2} />
              <span className="hidden sm:inline">{t('board.new')}</span>
            </button>
            <button type="button" onClick={() => setSearching(true)} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-ink-700 bg-ink-850 px-2 py-1.5 text-sm text-mist-500 hover:text-mist-100 xl:pr-2 xl:pl-3" aria-label={t('search.button')}>
              <Search className="h-4 w-4" strokeWidth={1.8} />
              <span className="hidden w-32 text-left xl:inline">{t('search.button')}</span>
              <kbd className="hidden xl:inline">{t('keys.ctrl')} K</kbd>
            </button>
            <div className="hidden sm:block">
              <ThemeSwitcher />
            </div>
            <AccountMenu />
          </div>
        </header>
        {/* A new version of the installed app waits (public/sw.js): "Neu laden" takes it. */}
        <UpdateBanner />
        {/* "What's new" after an update, from the shared module wasneu: the texts of the server, read per account. */}
        <WhatsNewAfterUpdate app="nexcanvas" logo="/logo.svg" fetcher={tabFetch} language={i18n.language} onSeen={() => void refresh()} />
        <div className="flex min-h-0 flex-1">
          <Outlet />
        </div>
      </div>
      {asking && (
        <NewBoardDialog
          space={asking.space}
          template={asking.template}
          onClose={() => setAsking(null)}
          onCreate={async (space, title, doc) => {
            const id = await boards.create(space, title, doc.items.length || doc.background ? doc : undefined)
            setAsking(null)
            navigate(`/b/${id}`)
          }}
          onNewSpace={() => {
            setAsking(null)
            setSpaceDialog(true)
          }}
        />
      )}
      {spaceDialog && (
        <NewSpaceDialog
          onClose={() => setSpaceDialog(false)}
          onCreate={async (name, color) => {
            const made = await boards.createSpace(name, color)
            setSpaceDialog(false)
            navigate(`/?space=${made.id}`)
          }}
        />
      )}
      {searching && <QuickSwitcher onClose={() => setSearching(false)} />}
    </ShellContext.Provider>
  )
}
