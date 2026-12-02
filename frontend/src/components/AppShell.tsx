import { Menu } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom'

import { useBoards } from '../board/store'
import { Logo } from './Logo'
import { NewBoardDialog } from './NewBoardDialog'
import { NewSpaceDialog } from './NewSpaceDialog'
import { QuickSwitcher } from './QuickSwitcher'
import { Sidebar } from './Sidebar'
import { tabFetch } from '../lib/tabFetch'
import { useNotices } from '../lib/notices'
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

/**
 * The frame of the signed-in app, as nexnotes': the sidebar on the left (on a phone a drawer behind the menu button of a
 * small head), the page on the right. A board has neither: it takes the whole height (a projector in class has little
 * of it), its own small bars float over it. "New board" (Alt N) and the search (Ctrl/⌘ K) work from everywhere.
 */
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
  const [drawer, setDrawer] = useState(false)
  const location = useLocation()
  const notices = useNotices()

  // A new page closes the drawer on a phone.
  useEffect(() => setDrawer(false), [location.pathname, location.search])
  useEffect(() => {
    if (!drawer) return
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false)
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [drawer])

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

  return (
    <ShellContext.Provider value={shell}>
      {/* `relative`: hidden texts (`sr-only`, absolute) are placed in this frame instead of making the page taller. */}
      <div className="relative flex h-dvh overflow-hidden">
        {!onBoard && (
          <div className="hidden shrink-0 md:flex" data-testid="shell-sidebar">
            <Sidebar />
          </div>
        )}
        {!onBoard && drawer && (
          <div className="fixed inset-0 z-40 flex md:hidden" role="presentation" data-testid="shell-drawer">
            <div className="shadow-2xl">
              <Sidebar onNavigate={() => setDrawer(false)} />
            </div>
            <button type="button" aria-label={t('common.close')} className="flex-1 bg-scrim" onClick={() => setDrawer(false)} />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {!onBoard && (
            <header className="flex shrink-0 items-center gap-3 border-b border-ink-700 bg-ink-900 px-3 py-2 md:hidden">
              <button
                type="button"
                onClick={() => setDrawer(true)}
                aria-label={notices.length > 0 ? `${t('app.openMenu')} · ${t('notices.menu', { count: notices.length })}` : t('app.openMenu')}
                aria-expanded={drawer}
                className="relative grid h-10 w-10 place-items-center rounded-[9px] border border-edge text-mist-200 hover:bg-ink-800 hover:text-mist-100"
              >
                <Menu aria-hidden className="h-4 w-4" strokeWidth={1.8} />
                {/* What waits under "New for you" shows on the button, since the drawer is shut. */}
                {notices.length > 0 && (
                  <span aria-hidden className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-on-accent" data-testid="notices-count">
                    {notices.length}
                  </span>
                )}
              </button>
              <Link to="/" aria-label={t('app.home')} className="inline-flex">
                <Logo className="h-[26px] w-[26px]" withWordmark wordmarkAlways />
              </Link>
            </header>
          )}
          {/* A new version of the installed app waits (public/sw.js): "Neu laden" takes it. */}
          <UpdateBanner />
          {/* "What's new" after an update, from the shared module wasneu: the texts of the server, read per account. */}
          <WhatsNewAfterUpdate app="nexcanvas" logo="/logo.svg" fetcher={tabFetch} language={i18n.language} onSeen={() => void refresh()} />
          <div className="flex min-h-0 flex-1">
            <Outlet />
          </div>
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
