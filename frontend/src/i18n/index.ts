/**
 * Languages. English and German ship with the app; the operator can add more as JSON files, which the
 * server offers under `/api/locales` (the shared module sprachen, `vendor/nexsprachen`).
 *
 * English is always loaded and is the fallback: an added language may be incomplete, and whatever it leaves out
 * appears in English instead of as a raw key. An added file for `en` or `de` is laid over the shipped texts, so a
 * wording can be changed without a release.
 *
 * Texts are rendered as text by React. No translation is ever put into the page as HTML, because an added file
 * comes from outside the code.
 *
 * The texts of sign-in through providers (`oidc.…`) come with the shared module `vendor/nexoidc`, those of accounts
 * (`konten.…`) with `vendor/nexkonten` and those of system mail (`mail.…`) with `vendor/nexpost`: the same words in
 * every nex app. They are merged in here; `{{app}}` says "nexcanvas".
 */

import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import { kontenVariables } from '../vendor/nexkonten/konten'
import { ownLanguages, type LanguageOption } from '../vendor/nexsprachen/languages'
import { languageForModules, SPRACHEN_TEXTS, withModules } from '../vendor/nexsprachen/sprachen'
import { IMMICH_TEXTS } from '../vendor/neximmich/immich'
import { LOG_TEXTS } from '../vendor/nexlog/log'
import { MCP_TEXTS } from '../vendor/nexmcp/mcp'
import { POST_TEXTS } from '../vendor/nexpost/mailserver'
import { KEY_TEXTS } from '../vendor/nexschluessel/schluessel'
import { SICHERUNG_TEXTS } from '../vendor/nexsicherung/sicherung'
import { SHARE_TEXTS } from '../vendor/nexteilen/teilen'
import { NEXUI_TEXTS } from '../vendor/nexui/texts'
import { UPDATES_TEXTS } from '../vendor/nexupdates/updates'
import { VERBINDEN_TEXTS } from '../vendor/nexverbinden/verbinden'
import kontenDe from '../vendor/nexkonten/konten.de.json'
import kontenEn from '../vendor/nexkonten/konten.en.json'
import { postVariables } from '../vendor/nexpost/post'
import postDe from '../vendor/nexpost/post.de.json'
import postEn from '../vendor/nexpost/post.en.json'
import { oidcVariables, oidcWording } from '../vendor/nexoidc/oidc'
import oidcDe from '../vendor/nexoidc/oidc.de.json'
import oidcEn from '../vendor/nexoidc/oidc.en.json'
import ownDe from './de.json'
import ownEn from './en.json'

type Texts = Record<string, unknown>

/** nexcanvas' own texts with the shared ones of sign-in, accounts (`account.…`, the module's alone) and mail. */
const en: Texts = { ...ownEn, ...oidcWording(oidcEn, { singleAccount: false, invitations: true }), ...kontenEn, ...postEn }
const de: Texts = { ...ownDe, ...oidcWording(oidcDe, { singleAccount: false, invitations: true }), ...kontenDe, ...postDe }
/** What `{{app}}` stands for in the shared texts. */
export const APP_NAME = 'nexcanvas'

export const SHIPPED: Record<string, { name: string; texts: Texts }> = {
  en: { name: 'English', texts: en },
  de: { name: 'Deutsch', texts: de },
}

export type { LanguageOption } from '../vendor/nexsprachen/languages'
export { byName } from '../vendor/nexsprachen/languages'

const FALLBACK = 'en'
const STORAGE_KEY = 'nexcanvas.language'
const CODE = /^[a-z]{2,3}(?:-(?:[A-Z]{2}|[A-Z][a-z]{3}))?$/

/** The operator's own languages (module sprachen 1.1.0): asked for once per page load under `/api/locales`;
 * `own.forget` after one was added or removed. */
export const own = ownLanguages({ base: '/api/locales' })

/** The languages nexcanvas ships, code and name in itself, in the order of `SHIPPED`. */
export const BUILT_IN = Object.entries(SHIPPED).map(([code, entry]) => ({ code, name: entry.name }))

/** nexcanvas' English texts as i18next has them (without the modules' words, see `templateTexts`). */
export const TEMPLATE_TEXTS = en

/** The English tables of every module that takes its words through `ownTexts` (ui 1.4.0, sprachen 1.1.0), by the
 * name the module gives there. Every such module belongs here: `nexsprachen.module.test.ts` looks through `vendor/`
 * and finds one that is missing. */
export function moduleTables(): Record<string, unknown> {
  return {
    ui: NEXUI_TEXTS.en,
    immich: IMMICH_TEXTS.en,
    log: LOG_TEXTS.en,
    mcp: MCP_TEXTS.en,
    post: POST_TEXTS.en,
    schluessel: KEY_TEXTS.en,
    sicherung: SICHERUNG_TEXTS.en,
    sprachen: SPRACHEN_TEXTS.en,
    teilen: SHARE_TEXTS.en,
    updates: UPDATES_TEXTS.en,
    verbinden: VERBINDEN_TEXTS.en,
  }
}

/** The template the card "Sprachen" hands out (the server has none): the English texts and, under `_module`, the
 * words of every module. Before sprachen 1.1.0 the modules were missing, and an added language showed their cards
 * (log, keys, backup, the kit's own words …) in English whatever the file said. */
export function templateTexts(): Record<string, unknown> {
  return withModules(en, moduleTables())
}

/** After the operator added or removed one: ask the server again (the name of before). */
export function forgetAddedLanguages(): void {
  own.forget()
}

/** Shipped texts first, the operator's file on top. False when there is nothing for this code at all. */
async function loadTexts(code: string): Promise<boolean> {
  if (!CODE.test(code)) return false
  const texts = await own.texts(code)
  if (texts) i18n.addResourceBundle(code, 'translation', texts, true, true)
  return code in SHIPPED || texts !== null
}

/** The choices of the language menu in the profile: Deutsch, English and every added one in its place by
 * name, never simply at the end. */
export function languageOptions(): Promise<LanguageOption[]> {
  return own.options(BUILT_IN)
}

function storedLanguage(): string | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored && CODE.test(stored) ? stored : null
  } catch {
    return null
  }
}

/** The first browser language nexcanvas ships (only the language part counts: `de-AT` is `de`). */
export function browserLanguage(): string {
  for (const wanted of navigator.languages ?? [navigator.language]) {
    const primary = wanted.toLowerCase().split(/[-_]/)[0]
    if (primary in SHIPPED) return primary
  }
  return FALLBACK
}

// The shipped languages at once, so the first picture is never raw keys; an added one follows from the server.
const first = storedLanguage() ?? browserLanguage()
// The modules take the operator's words of the language the page takes first (`_module` of its file, sprachen
// 1.1.0), so whatever draws anew already reads them.
i18n.on('languageChanged', (code: string) => {
  languageForModules(code, i18n.getResourceBundle(code, 'translation'))
})
i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, de: { translation: de } },
  lng: first in SHIPPED ? first : FALLBACK,
  fallbackLng: FALLBACK,
  interpolation: { escapeValue: false, defaultVariables: { ...oidcVariables(APP_NAME), ...postVariables(APP_NAME), ...kontenVariables(APP_NAME) } },
  returnNull: false,
})
document.documentElement.lang = i18n.language
if (!(first in SHIPPED)) void changeLanguage(first, false)
else void loadTexts(first).then(() => i18n.changeLanguage(first))

/** Switches the page to a language; false when nexcanvas has none by that code. */
export async function changeLanguage(code: string, remember = true): Promise<boolean> {
  if (!(await loadTexts(code))) return false
  if (remember) {
    try {
      localStorage.setItem(STORAGE_KEY, code)
    } catch {
      // Then the choice only holds until the next reload.
    }
  }
  document.documentElement.lang = code
  await i18n.changeLanguage(code)
  return true
}

export default i18n
