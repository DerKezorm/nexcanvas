/**
 * nexcanvas' side of the shared module mcp (`vendor/nexmcp` 1.1.5) in the page: its client for the module's routes (the
 * tab header, its errors with their codes) and its words for its tools and levels (DE/EN, in the language files under
 * `mcp`). The parts are the module's: the consent page "Programm verbinden" (`/oauth/authorize`), "Rechte je Werkzeug"
 * and "Wartende Rückfragen" in the card "KI-Werkzeuge (MCP)", the page of one request (`/mcp/requests/<id>`) and the
 * operator's settings in "Schnittstellen".
 */
import { useTranslation } from 'react-i18next'

import { api } from '../api/client'
import type { McpRequest, McpWords } from '../vendor/nexmcp'

/** The module's routes over nexcanvas' client. */
export const mcpRequest: McpRequest = <T,>(path: string, init: Parameters<McpRequest>[1] = {}) =>
  api<T>(path, { method: init.method, body: init.body })

/** nexcanvas' tools, by the names programs know (`backend/app/services/mcp_tools.py`). */
export const TOOLS = [
  'list_spaces', 'list_boards', 'read_board', 'search_boards', 'add_note', 'create_board', 'rename_board', 'trash_board',
] as const

export function useMcpWords(): McpWords {
  const { t } = useTranslation()
  return {
    tools: Object.fromEntries(TOOLS.map((name) => [name, t(`mcp.tools.${name}`)])),
    levels: { read: t('mcp.dialog.read'), write: t('mcp.dialog.write') },
    levelHints: { read: t('mcp.dialog.readHint'), write: t('mcp.dialog.writeHint') },
  }
}

/** Where the consent page sends the browser afterwards; an object, so that a test sees it without leaving the page. */
export const leave = { to: (address: string) => window.location.assign(address) }
