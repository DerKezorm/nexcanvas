/**
 * Settings, "My account": Profile and Security as the shared account module lays them out (`PAGES`, konten 0.3.6: its
 * parts top to bottom, one under the other, with its headings, hints and buttons), then nexcanvas' own parts after them
 * (`APP_PAGES`: "Sign out" of this browser, NOTES-2 AC-12; the providers; the cards of the features in
 * `ACCOUNT_SECTIONS`, the links for reading and the vault). Appearance is an area of its own (`AppearanceArea.tsx`).
 * Each area of the settings shows its `part`; without one, all of it.
 *
 * Built only from the shared kit (`vendor/nexui`, bauplaene/ui), as nexmail's pages are: every topic a `Box` in its
 * card (the password too), the providers the box of the module oidc in the card "Security", every button of the module
 * through `AccountButton` (kind and symbol from `BUTTONS`, konten 0.3.8).
 */
import { ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import { authApi, type MyProvider } from '../../api/client'
import { AccountButton } from '../../components/AccountButton'
import { Avatar } from '../../components/Avatar'
import { browserLanguage, changeLanguage, languageOptions, type LanguageOption } from '../../i18n'
import { confirmOf } from '../../lib/accountButton'
import { errorText, problemText } from '../../lib/errors'
import { usePasswordConfirm } from '../../lib/passwordConfirm'
import { go, signInAgain } from '../../lib/providers'
import { useAuth } from '../../state/auth'
import { SignOutCard, UnconfirmedEmailBox } from '../../vendor/nexkonten/AccountCards'
import { DISPLAY_NAME_MAX, EMAIL_MAX, fieldLabel, FIELDS, languageField, PAGES, passwordChanged, screenFields, showUnconfirmed, USERNAME_MAX } from '../../vendor/nexkonten/konten'
import type { FreshSignIn } from '../../vendor/nexkonten/SecurityBoxes'
import { MyProviders, type MyProviderCalls } from '../../vendor/nexoidc/MyProviders'
import { oidcErrorKey } from '../../vendor/nexoidc/oidc'
import { Box, Card, CheckboxRow, ConfirmDialog, Field, formatDay, Notice, SelectField } from '../../vendor/nexui'
import { pagePart } from './accountPages'
import { SignInAgain } from './Outcome'
import { Notice as Done, PasskeysBox, RemainingAccess, SecondFactor, SecondFactorOffNotice, SessionsBox } from './SecurityBoxes'

/** The calls of the box "Sign-in providers"; a constant, so that the box reads its list once. */
const PROVIDER_CALLS: MyProviderCalls<MyProvider> = { mine: authApi.myProviders, link: authApi.linkStart, unlink: authApi.unlink }

/** The part of "My account" an area of the settings shows. */
export type AccountPart = 'profile' | 'security'

export function AccountTab({ part }: { part?: AccountPart } = {}) {
  const { t, i18n } = useTranslation()
  const shows = (which: AccountPart) => !part || part === which
  /** "Last changed on …" in the box Password, or that it is not known (konten 0.3.10, `passwordChanged`). */
  const changedLine = (at: string | null | undefined) => {
    const changed = passwordChanged(at)
    return t(changed.text, changed.date ? { day: formatDay(changed.date, i18n.language) } : undefined)
  }
  const { me, setMe, refresh } = useAuth()
  const [params] = useSearchParams()
  const [name, setName] = useState(me?.display_name ?? '')
  const [username, setUsername] = useState(me?.name ?? '')
  const [email, setEmail] = useState(me?.email ?? '')
  /** A new username or address asks for the own password first (the shared account module). */
  const [confirming, setConfirming] = useState(false)
  const [own, setOwn] = useState('')
  /** Taking the offered address of a provider asks for the own password first. */
  const [taking, setTaking] = useState(false)
  const [providers, setProviders] = useState<MyProvider[] | null>(null)
  useEffect(() => {
    void authApi.myProviders().then(setProviders, () => setProviders([]))
  }, [])
  const [changing, setChanging] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const repeated = usePasswordConfirm(next)
  const [done, setDone] = useState<string | null>(null)
  // A sign-in code in the address belongs to the box of the providers, which says it; any other gets the general sentence.
  const [problem, setProblem] = useState<string | null>(() => {
    const code = params.get('error')
    return code && !oidcErrorKey(code) ? errorText(code) : null
  })
  /** Where an account without a password signs in again, when that is what a refusal was about. */
  const [again, setAgain] = useState<FreshSignIn[]>([])
  const [dialogProblem, setDialogProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [languages, setLanguages] = useState<LanguageOption[]>([])
  useEffect(() => {
    void languageOptions().then(setLanguages)
  }, [])

  if (!me) return null
  const language = languageField(me.language, languages, t)

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true)
    setProblem(null)
    setAgain([])
    setDone(null)
    try {
      await action()
      setDone(success)
      await refresh()
      return true
    } catch (error) {
      if (error instanceof Done) {
        setDone(error.message)
        await refresh()
        return true
      }
      setProblem(problemText(error))
      setAgain(signInAgain(error, t))
      return false
    } finally {
      setBusy(false)
    }
  }

  // The provider's name the server kept with the offer (konten 0.3.4); without one the linked provider's, else a word.
  const offerFrom = me.provider_email_from || (providers?.find((entry) => entry.linked)?.label ?? t('oidc.authentik.step.provider'))
  const takeOffer = (password: string) =>
    run(async () => {
      const saved = await authApi.takeProviderEmail(password)
      setEmail(saved.email)
      setMe(saved)
      if (saved.pending_email) throw new Done(t('account.emailConfirmSent', { email: saved.pending_email }))
    }, t('me.emailTaken'))

  /** The hints under a field of the profile, each joined to it by aria-describedby (konten 0.3.7, `screenFields`). */
  const hintsOf = (field: 'displayName' | 'username' | 'email') =>
    (screenFields('profile').find((entry) => entry.field === field)?.hints ?? []).map((key) => t(key))

  const saveProfile = (password: string) =>
    run(async () => {
      const before = me.pending_email ?? ''
      const saved = await authApi.profile({
        display_name: name,
        email: email.trim(),
        ...(username.trim().toLowerCase() !== me.name ? { name: username.trim() } : {}),
        ...(password ? { password } : {}),
      })
      setName(saved.display_name)
      setUsername(saved.name)
      setEmail(saved.email)
      setMe(saved)
      if (saved.pending_email && saved.pending_email !== before) {
        // With a mail server the new address waits for its link; until then the old one counts.
        throw new Done(t('account.emailConfirmSent', { email: saved.pending_email }))
      }
    }, t('me.profile.saved'))

  const closePassword = () => {
    setChanging(false)
    setCurrent('')
    setNext('')
    repeated.clear()
    setDialogProblem(null)
  }

  const picture = pagePart('profile', 'picture')

  return (
    <div className="space-y-6">
      <SecondFactorOffNotice on={me.second_factor_off} />
      {me.new_password_origin && <RemainingAccess onDone={() => void refresh()} byOperator={Boolean(me.password_reset_notice)} />}
      <div aria-live="polite" className="space-y-2 empty:hidden">
        {problem && (
          <Notice tone="danger">
            {problem}
            <SignInAgain ways={again} bring />
          </Notice>
        )}
        {done && <Notice tone="ok">{done}</Notice>}
      </div>

      {shows('profile') && (
        <Card id="profile" icon={UserRound} title={t(PAGES.profile.title)}>
          <Box
            title={t(picture.title)}
            hint={t(picture.hint)}
            testId="profile-picture"
            actions={
              <>
                <AccountButton
                  name="account.pictureUpload"
                  accept="image/*"
                  testId="picture"
                  disabled={busy}
                  onFile={(file) => void run(async () => setMe(await authApi.avatar(file)), t('me.picture.saved'))}
                />
                {me.avatar && <AccountButton name="account.pictureRemove" disabled={busy} onClick={() => void run(async () => setMe(await authApi.removeAvatar()), t('me.picture.removed'))} />}
              </>
            }
          >
            <Avatar person={me} className="h-14 w-14 text-xl" />
          </Box>
          {/* One under the other, also on a wide screen (`layout: 'stacked'`). One button saves display name,
              username and email together, never leaving a field (konten 0.3.7, `PAGES.profile.save`); a new username
              or address asks for the password first (`confirmOnSave`). */}
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              const changed = { username: username.trim().toLowerCase() !== me.name, email: email.trim().toLowerCase() !== (me.email ?? '').toLowerCase() }
              const weighty = PAGES.profile.confirmOnSave.some((field) => changed[field])
              // An account with a password confirms a new username or address with it; one through a provider only
              // is asked for a fresh sign-in there by the server.
              if (weighty && me.sign_in === 'password') return setConfirming(true)
              void saveProfile('')
            }}
          >
            <Field label={t(pagePart('profile', 'displayName').title)} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={DISPLAY_NAME_MAX} hints={hintsOf('displayName')} />
            <Field
              label={t(pagePart('profile', 'username').title)}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              maxLength={USERNAME_MAX}
              hints={me.former_name ? [...hintsOf('username'), t('account.formerUsername')] : hintsOf('username')}
            />
            <Field label={t(pagePart('profile', 'email').title)} value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" maxLength={EMAIL_MAX} hints={hintsOf('email')} />
            {me.pending_email && (
              <Box
                title={t('account.emailPending', { email: me.pending_email })}
                testId="email-pending"
                actions={
                  <>
                    <AccountButton name="account.emailResend" disabled={busy} onClick={() => void run(async () => setMe(await authApi.resendEmail()), t('account.emailConfirmSent', { email: me.pending_email }))} />
                    <AccountButton name="account.emailWithdraw" disabled={busy} onClick={() => void run(async () => setMe(await authApi.withdrawEmail()), '')} />
                  </>
                }
              />
            )}
            {showUnconfirmed({ email: me.email, emailConfirmed: me.email_confirmed, emailProven: me.email_proven, pendingEmail: me.pending_email }, Boolean(me.mail_server)) && (
              <UnconfirmedEmailBox t={t} email={me.email} onSend={async () => setMe(await authApi.proveEmail())} errorText={problemText} />
            )}
            <div>
              <AccountButton
                name="account.save"
                type="submit"
                disabled={busy || (name.trim() === me.display_name && email.trim() === (me.email ?? '') && username.trim().toLowerCase() === me.name)}
              >
                {t(PAGES.profile.saveButton)}
              </AccountButton>
            </div>
          </form>
          {confirming && (
            <ConfirmDialog
              title={t('account.confirmWithPassword')}
              confirm={confirmOf('account.save', t('account.save'))}
              cancel={t('common.cancel')}
              closeLabel={t('common.close')}
              confirmDisabled={!own}
              onCancel={() => setConfirming(false)}
              onConfirm={() => {
                setConfirming(false)
                void saveProfile(own)
                setOwn('')
              }}
            >
              <Field label={t(FIELDS.password.label)} value={own} onChange={(event) => setOwn(event.target.value)} type="password" autoComplete="current-password" />
            </ConfirmDialog>
          )}
          {me.provider_email && (
            // The shared account module (0.3.3; the provider's name since 0.3.4): an account with a password is only
            // offered the address and takes it like a change of address, with its password; "No, thanks" holds for
            // this address for good.
            <Box
              title={t(pagePart('profile', 'providerEmailOffer').title, { provider: offerFrom })}
              hint={me.provider_email}
              testId="mail-offer"
              actions={
                <>
                  <AccountButton name="account.providerEmailTake" disabled={busy} onClick={() => (me.sign_in === 'password' ? setTaking(true) : void takeOffer(''))} />
                  <AccountButton name="account.providerEmailDismiss" disabled={busy} onClick={() => void run(() => authApi.declineProviderEmail(), t('me.emailDeclined'))} />
                </>
              }
            />
          )}
          {taking && (
            <ConfirmDialog
              title={t('account.confirmWithPassword')}
              confirm={confirmOf('account.providerEmailTake', t('account.providerEmailTake'))}
              cancel={t('common.cancel')}
              closeLabel={t('common.close')}
              confirmDisabled={!own}
              onCancel={() => setTaking(false)}
              onConfirm={() => {
                setTaking(false)
                void takeOffer(own)
                setOwn('')
              }}
            >
              <Field label={t(FIELDS.password.label)} value={own} onChange={(event) => setOwn(event.target.value)} type="password" autoComplete="current-password" />
            </ConfirmDialog>
          )}
          {/* konten 1.2.0: the language the account keeps, "" as "As the browser", never the page's own. */}
          <SelectField
            label={t(FIELDS.language.label)}
            value={language.value}
            hints={[t(FIELDS.language.hint)]}
            data-testid="language-select"
            options={language.choices}
            onChange={(event) => {
              const code = event.target.value
              void run(async () => {
                const saved = await authApi.language(code)
                setMe(saved)
                await changeLanguage(code || browserLanguage(), !!code)
              }, '')
            }}
          />
          <p className="m-0 text-xs leading-4 text-[var(--nexui-text-muted)]" data-testid="profile-role">
            {t(pagePart('profile', 'role').title)}: {t(`roles.${me.role}`)}
          </p>
        </Card>
      )}

      {shows('profile') && <SignOut viaProvider={me.sign_in === 'oidc'} />}

      {shows('security') && (
        <Card id="security" icon={ShieldCheck} title={t(PAGES.security.title)}>
          {me.second_factor_setup_required && <Notice tone="warn">{t('me.setupFirst')}</Notice>}

          {me.sign_in === 'password' && (
            <Box
              title={t(pagePart('security', 'password').title)}
              hint={changedLine(me.password_changed_at)}
              testId="password-row"
              actions={
                <AccountButton
                  name="account.passwordChange"
                  testId="password-change"
                  onClick={() => {
                    setDone(null)
                    setChanging(true)
                  }}
                />
              }
            />
          )}
          {changing && (
            <ConfirmDialog
              title={t('account.passwordChange')}
              confirm={confirmOf('resetSubmit', t('me.password.submit'))}
              cancel={t('common.cancel')}
              closeLabel={t('common.close')}
              busy={busy}
              error={dialogProblem}
              onCancel={closePassword}
              onConfirm={() => {
                if (!current) return setDialogProblem(errorText('current_password_missing'))
                if (!next) return setDialogProblem(errorText('password_missing'))
                setDialogProblem(null)
                if (!repeated.matches()) return
                void run(async () => {
                  await authApi.password(current, next, repeated.confirm)
                }, t('me.password.done')).then((ok) => {
                  if (ok) closePassword()
                })
              }}
            >
              <Field label={t(FIELDS.currentPassword.label)} value={current} onChange={(event) => setCurrent(event.target.value)} type="password" autoComplete="current-password" />
              <Field label={t(fieldLabel('change', 'newPassword'))} value={next} onChange={(event) => setNext(event.target.value)} type="password" autoComplete="new-password" hints={[t(FIELDS.newPassword.hint)]} />
              <Field
                label={t(FIELDS.passwordRepeat.label)}
                name="password_confirm"
                value={repeated.confirm}
                onChange={(event) => repeated.setConfirm(event.target.value)}
                type="password"
                autoComplete="new-password"
                error={repeated.mismatch ? t('errors.password_mismatch') : undefined}
              />
            </ConfirmDialog>
          )}

          <SecondFactor me={me} />

          <PasskeysBox me={me} />

          <SessionsBox busy={busy} onEverywhere={() => run(() => authApi.logoutEverywhere(), t('me.sessions.done'))} />

          <CheckboxRow
            label={t(pagePart('security', 'newSignInMail').title)}
            hint={t(pagePart('security', 'newSignInMail').hint)}
            checked={me.new_sign_in_mail !== false}
            disabled={busy}
            onChange={(on) => void run(async () => setMe(await authApi.newSignInMail(on)), '')}
          />

          {/* nexcanvas' own parts come after the module's (`pageOrder`): the providers, the box of the module oidc. How
              the account proves itself before it links says the server per row; the way back from a provider lands here
              with `?linked=<short name>` or `?error=<code>`, and the box says what came of it. */}
          <MyProviders<MyProvider> t={t} calls={PROVIDER_CALLS} problem={problemText} linked={params.get('linked')} error={params.get('error')} onChanged={refresh} go={go} />
        </Card>
      )}
    </div>
  )
}

/** Changes nexcanvas keeps for the server while offline: none (a board is live; what is open is saved as it is
 * drawn), so signing out never waits. */
const waitingChanges = (): number => 0

/**
 * "Sign out" (NOTES-2 AC-12), the one button for it, here in the profile; on a phone the settings are the same page.
 * The module's card (konten 1.1.0, `SignOutCard`): changes that still wait ask first ("Sign out anyway" or "Wait"); they
 * are counted again the moment the button is pressed. A provider's own session stays: only nexcanvas ends.
 */
function SignOut({ viaProvider }: { viaProvider: boolean }) {
  const { t } = useTranslation()
  const { signOut } = useAuth()
  const [pending, setPending] = useState(waitingChanges)
  const count = () => setPending(waitingChanges())
  return (
    <div className="contents" onPointerDownCapture={count} onKeyDownCapture={count}>
      <SignOutCard t={t} things={t('settings.things')} provider={viaProvider} pending={pending} onSignOut={() => void signOut()} />
    </div>
  )
}
