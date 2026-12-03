/**
 * The cards of the module immich in nexcanvas' settings: "Immich" under My account › Connections (after "Auf diesem
 * Gerät installieren", before the keys) and under Server › Connections (before "Schnittstellen"). A change of the
 * person's card reaches the boards at once ("Aus Immich" appears or goes). nexcanvas puts photos on a board rather than
 * attaching them, so the card and the dialog say that in nexcanvas' own words (module 0.1.2).
 */
import { useTranslation } from 'react-i18next'

import { useAuth } from '../state/auth'
import { ImmichCard, ImmichOperatorCard } from '../vendor/neximmich'
import { immichRequest, keepImmich } from './api'

export function ImmichAccountCard() {
  const { t, i18n } = useTranslation()
  const operator = useAuth().me?.role === 'operator'
  return (
    <ImmichCard
      app="nexcanvas"
      subtitle={t('immich.subtitle')}
      how={t('immich.how')}
      request={immichRequest}
      language={i18n.language}
      operator={operator}
      onChange={keepImmich}
    />
  )
}

export function ImmichServerCard() {
  const { i18n } = useTranslation()
  return <ImmichOperatorCard request={immichRequest} language={i18n.language} />
}
