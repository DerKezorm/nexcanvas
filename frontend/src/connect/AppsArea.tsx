/**
 * The cards of the module verbinden in nexcanvas' settings (plan "Einstellungen", "Entwurf Apps verbinden", V65, V66):
 * "Andere nex-Apps" under My account › Connections (one card per partner in use: nexfolk, nexnotes) and under Server ›
 * Connections, and the two pages of connecting (`/connect/app`, `/connect/return`). A change of the person's card reaches
 * the boards at once ("Kontakt …" and "Aus nexnotes" appear or go). The spaces are the areas a partner may be given.
 */
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'

import { useAuth } from '../state/auth'
import { ConnectionsArea, ConnectionsOperatorCard, ConsentPage, ReturnPage } from '../vendor/nexverbinden'
import { loadPartners } from './partners'
import { connectRequest, leave } from './words'

export function AppsArea() {
  const { t, i18n } = useTranslation()
  const operator = useAuth().me?.role === 'operator'
  return (
    <ConnectionsArea
      app="nexcanvas"
      operator={operator}
      request={connectRequest}
      extra={(view) => <PartnersFollow state={view.state} />}
      areaWord={t('tokens.spaces')}
      language={i18n.language}
      navigate={(address) => leave.to(address)}
    />
  )
}

/** What the boards know of the connections follows the card: connected or disconnected there, it is asked again (it
 * is asked once per page otherwise). */
function PartnersFollow({ state }: { state: string }) {
  const before = useRef(state)
  useEffect(() => {
    if (before.current === state) return
    before.current = state
    void loadPartners(true)
  }, [state])
  return null
}

export function AppsOperator() {
  const { i18n } = useTranslation()
  return <ConnectionsOperatorCard app="nexcanvas" request={connectRequest} language={i18n.language} />
}

export function Consent() {
  const { t, i18n } = useTranslation()
  const { search } = useLocation()
  return <ConsentPage app="nexcanvas" request={connectRequest} search={search} areaWord={t('tokens.spaces')} language={i18n.language} navigate={(address) => leave.to(address)} />
}

export function Return() {
  const { i18n } = useTranslation()
  const { search } = useLocation()
  return <ReturnPage app="nexcanvas" request={connectRequest} search={search} language={i18n.language} navigate={(address) => leave.to(address)} />
}
