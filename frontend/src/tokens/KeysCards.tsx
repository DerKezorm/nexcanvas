/**
 * The cards of the shared key module (schluessel 1.2.0, plan "Einstellungen") with nexcanvas' words: "API-Schlüssel" in
 * My account › Connections (the tokens of 0.10.0 for `/api/v1`, reading only, limited to spaces or all), "Schnittstellen"
 * in Server › Connections (the switch "Programmschnittstelle (API) für Mitglieder", 0.10.0's `api_tokens_allowed`),
 * "API-Schlüssel aller Konten" in Server › Accounts. The routes are the module's under `/api/connections`; nexcanvas'
 * older ways (`/api/api-tokens`, `/api/admin/api-tokens`) stay for scripts.
 *
 * The module mcp (1.1.5) adds the card "KI-Werkzeuge (MCP)" (`ToolsCard`, place 6 after "API-Schlüssel"): MCP keys made
 * by hand and programs connected by OAuth, "Rechte je Werkzeug" at each, "Wartende Rückfragen" below; and the
 * operator's MCP settings after the switch "MCP-Zugang" in "Schnittstellen" (`after.mcp`).
 */
import { useTranslation } from 'react-i18next'

import { api } from '../api/client'
import { mcpRequest, useMcpWords } from '../mcp/words'
import { useAuth } from '../state/auth'
import { McpOperatorSettings, PendingRequests, ToolRights } from '../vendor/nexmcp'
import { AllKeysCard, ApiKeysCard, InterfacesCard, ToolsCard, type AdminKey, type AppWords, type KeyRequest } from '../vendor/nexschluessel'

/** nexcanvas' client for the cards (its tab header, its errors with their codes). */
// eslint-disable-next-line react-refresh/only-export-components
export const keyRequest: KeyRequest = <T,>(path: string, init: Parameters<KeyRequest>[1] = {}) =>
  api<T>(path, { method: init.method, query: init.query, body: init.body })

/** Where the programming interface is described: `docs/api.md` of the repository (nexcanvas serves no description of
 * `/api/v1` itself). */
export const DOCS = 'https://github.com/DerKezorm/nexcanvas/blob/main/docs/api.md'

function useWords(): AppWords {
  const { t } = useTranslation()
  // One wording for every app (schluessel 1.1.1, M-5): "Alle Bereiche, auch spätere", "Nur diese Bereiche".
  return { areas: t('tokens.spaces') }
}

/** My account › Connections, places 5 and 6: "API-Schlüssel", then "KI-Werkzeuge (MCP)". */
export function ConnectionKeys() {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const words = useWords()
  const tools = useMcpWords()
  return (
    <>
      <ApiKeysCard
        request={keyRequest}
        things={t('settings.things')}
        thingsDative={t('settings.thingsDative')}
        words={words}
        docsHref={DOCS}
        securityHref="/settings/security"
        operator={me?.role === 'operator'}
        language={i18n.language}
      />
      <ToolsCard
        request={keyRequest}
        words={words}
        language={i18n.language}
        extra={(key) => <ToolRights request={mcpRequest} keyId={key.id} words={tools} language={i18n.language} />}
      >
        <PendingRequests request={mcpRequest} words={tools} language={i18n.language} viewHref={(entry) => `/mcp/requests/${entry.id}`} />
      </ToolsCard>
    </>
  )
}

/** Server › Connections: "Schnittstellen", with the operator's MCP settings after "MCP-Zugang". */
export function Interfaces() {
  const { i18n } = useTranslation()
  const tools = useMcpWords()
  return (
    <InterfacesCard
      request={keyRequest}
      docsHref={DOCS}
      language={i18n.language}
      after={{ mcp: <McpOperatorSettings request={mcpRequest} words={tools} language={i18n.language} /> }}
    />
  )
}

/** Server › Accounts, place 4: "API-Schlüssel aller Konten". */
export function AllKeys() {
  const { t, i18n } = useTranslation()
  // nexcanvas' own column (E36): how many spaces a key is limited to, never which; "all" for every space.
  const extra = [{ key: 'spaces', label: t('tokens.spaces'), width: '7rem', cell: (row: AdminKey) => {
    const count = Number(row.extra?.spaces ?? 0)
    return <span>{count > 0 ? t('tokens.someSpaces', { count }) : t('tokens.allSpaces')}</span>
  } }]
  return <AllKeysCard request={keyRequest} words={useWords()} language={i18n.language} extra={extra} />
}
