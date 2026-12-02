/**
 * Mein Konto › Benachrichtigungen (plan "Einstellungen", since 0.12.0 with teilen 0.1.3): nexcanvas tells a person
 * things under "Neu für dich" in the app and sends one mail a person can choose, when somebody shares a space with it.
 * So the area has the kit's first card "Auf welchem Weg" (`NotifyWays`) with the one way nexcanvas has, the mail (the
 * account's address, changed under Profile), and then the module teilen's switch of that mail (`ShareMailRow`): on until
 * switched off, kept with the account's preferences (`preferences.share_mail`, `PUT /api/me/preferences`). No browser,
 * no devices: nexcanvas has neither Web Push nor an iPhone app.
 */
import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { ApiError, authApi, type Me } from '../../api/client'
import { useAuth } from '../../state/auth'
import { ShareMailRow, useShareTexts } from '../../vendor/nexteilen'
import { Box, Button, Card, NotifyWays, useNexuiTexts } from '../../vendor/nexui'
import { areaPath } from './areas'
import type { Trouble } from './actions'
import { Outcome } from './Outcome'

export function NotificationsArea() {
  const { t } = useTranslation()
  const kit = useNexuiTexts()
  const navigate = useNavigate()
  const { me } = useAuth()
  if (!me) return null
  const toProfile = () => navigate(areaPath('profile'))
  return (
    <>
      <NotifyWays mail={me.email ? { address: me.email, confirmed: me.email_confirmed !== false, onChange: toProfile } : undefined}>
        {!me.email && (
          <Box
            title={kit.notifyMail}
            hint={t('settings.notifications.noAddress')}
            actions={
              <Button kind="secondary" size="sm" icon="UserPen" onClick={toProfile} testId="notify-mail-change">
                {kit.notifyChangeInProfile}
              </Button>
            }
            testId="notify-mail-none"
          />
        )}
      </NotifyWays>
      <ShareMailCard me={me} />
    </>
  )
}

/** The mail when somebody shares a space with the account (teilen 0.1.3, decision 8): on until switched off. Shown at
 * once, saved with the account; a refusal puts the choice back. */
function ShareMailCard({ me }: { me: Me }) {
  const { t, i18n } = useTranslation()
  const texts = useShareTexts(i18n.language)
  const { setMe } = useAuth()
  const [problem, setProblem] = useState<Trouble>(null)
  const on = me.preferences?.share_mail !== false
  const change = (value: boolean) => {
    setProblem(null)
    const before = me.preferences
    if (before) setMe({ ...me, preferences: { ...before, share_mail: value } })
    authApi.preferences({ share_mail: value }).then(
      (next) => setMe({ ...me, preferences: next }),
      (error: unknown) => {
        if (before) setMe({ ...me, preferences: before })
        setProblem(error instanceof ApiError ? error : 'internal_error')
      },
    )
  }
  const hint = !me.mail_server ? t('settings.notifications.shareMailNoServer') : !me.email ? t('settings.notifications.shareMailNoAddress') : undefined
  return (
    <Card id="sharing" icon={Share2} title={texts.terms.sharing}>
      <ShareMailRow checked={on} hint={hint} onChange={change} />
      <Outcome problem={problem} testId="share-mail-problem" />
    </Card>
  )
}
