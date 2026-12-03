import { useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'

import { BoardsProvider, useBoards } from './board/store'
import { AppShell } from './components/AppShell'
import { EmailPage, ForgotPage, InvitePage, LoginPage, ResetPage, SetupPage } from './pages/AuthPages'
import { BoardPage } from './pages/BoardPage'
import { BoardsPage } from './pages/BoardsPage'
import { FilesPage } from './pages/FilesPage'
import { TrashPage } from './pages/TrashPage'
import { PublicPage } from './pages/PublicPage'
import { FormerAddress, SettingsPage } from './pages/SettingsPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { useAuth } from './state/auth'
import { NotFoundPage } from './components/NotFound'
import { Consent, Request } from './mcp/Pages'
import { Consent as ConnectConsent, Return as ConnectReturn } from './connect/AppsArea'

/** Everything behind the sign-in: without an account the page goes to the sign-in, and comes back after. An account
 * that still has to set up its second factor (the operator requires one) reaches its own account page only; before,
 * it saw an empty app with no way on. */
function SignedIn({ children }: { children: ReactNode }) {
  const { status, me, ended } = useAuth()
  const location = useLocation()
  if (status === 'loading') return null
  if (status === 'setup') return <Navigate to="/setup" replace />
  // Ended while open (blocked, signed out everywhere): the sign-in says why (`auth.login.ended`).
  if (status === 'signedOut') return <Navigate to={`/login?${ended ? 'ended=1&' : ''}next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  if (me?.second_factor_setup_required && location.pathname !== '/settings/security') return <Navigate to="/settings/security" replace />
  return (
    <BoardsProvider>
      <StartAtLast />
      {children}
    </BoardsProvider>
  )
}

/** Once per visit: whoever chose "the board open last" as their start page lands there instead of the overview. */
let started = false
function StartAtLast() {
  const { me } = useAuth()
  const { loaded, boards } = useBoards()
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (started || !loaded) return
    started = true
    if (location.pathname !== '/' || location.search || me?.preferences?.start !== 'last') return
    const last = boards.filter((b) => b.opened > 0).sort((a, b) => b.opened - a.opened)[0]
    if (last) navigate(`/b/${last.id}`, { replace: true })
  }, [loaded, boards, me, location, navigate])
  return null
}

export default function App() {
  return (
    <Routes>
      <Route path="setup" element={<SetupPage />} />
      <Route path="login" element={<LoginPage />} />
      {/* The emergency sign-in of 0.10.0's coupling is gone; an old bookmark leads to the sign-in. */}
      <Route path="notzugang" element={<Navigate to="/login" replace />} />
      <Route path="invite/:token" element={<InvitePage />} />
      <Route path="reset/:token" element={<ResetPage />} />
      <Route path="forgot" element={<ForgotPage />} />
      <Route path="email/:token" element={<EmailPage />} />
      <Route path="s/:token" element={<PublicPage />} />
      {/* Another nex app asks to reach nexcanvas, and the way back after a connection started here (module verbinden):
       * the module's pages bring their own frame. */}
      <Route path="connect/app" element={<SignedIn><ConnectConsent /></SignedIn>} />
      <Route path="connect/return" element={<SignedIn><ConnectReturn /></SignedIn>} />
      <Route
        element={
          <SignedIn>
            <AppShell />
          </SignedIn>
        }
      >
        <Route index element={<BoardsPage />} />
        <Route path="b/:id" element={<BoardPage />} />
        <Route path="templates" element={<TemplatesPage />} />
        <Route path="files" element={<FilesPage />} />
        <Route path="trash" element={<TrashPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/:tab" element={<SettingsPage />} />
        {/* AI programs (module mcp): the consent a connecting program sends its account to, one waiting request. */}
        <Route path="oauth/authorize" element={<Consent />} />
        <Route path="mcp/requests/:id" element={<Request />} />
        {/* The addresses of 0.10.0: "Mein Konto" with its tabs and "Über nexcanvas" are areas of the settings now. */}
        <Route path="account" element={<FormerAddress path="/account" />} />
        <Route path="about" element={<FormerAddress path="/about" />} />
        {/* An address no page answers to says so, instead of silently showing the overview. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
