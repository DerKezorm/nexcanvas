/**
 * Programs make boards over MCP (`create_board`) from the templates that come with nexcanvas too (FRAGEN M1). The
 * server cannot build them, they live here with their words in `i18n`, so it keeps a copy of every shipped template
 * in German and English: `backend/app/data/shipped_templates.json`. This test keeps the copy current;
 * `UPDATE_SERVER_TEMPLATES=1 npx vitest run serverTemplates` writes it anew.
 */
import de from '../i18n/de.json'
import en from '../i18n/en.json'
import { CATALOG, catalogDoc, type Say } from './templates'

/** From the frontend folder, where the tests run. */
const FILE = '../backend/app/data/shipped_templates.json'
const LANGUAGES = { de, en } as const

type Files = { readFileSync: (file: string, encoding: string) => string; writeFileSync: (file: string, text: string) => void }

function sayer(words: unknown): Say {
  return (key, vars) => {
    let found: unknown = words
    for (const part of key.split('.')) found = (found as Record<string, unknown> | undefined)?.[part]
    if (typeof found !== 'string') throw new Error('no text ' + key)
    return found.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars?.[name] ?? ''))
  }
}

/** The same ids on every run: the items and lines numbered in their order, every reference to them along. */
function steady(doc: unknown): unknown {
  const { items, lines } = doc as { items: { id: string }[]; lines: { id: string }[] }
  const names = new Map<string, string>()
  for (const thing of [...items, ...lines]) names.set(thing.id, `tpl${String(names.size + 1).padStart(4, '0')}`)
  return JSON.parse(JSON.stringify(doc, (_key, value: unknown) => (typeof value === 'string' && names.has(value) ? names.get(value) : value)))
}

function templates(): string {
  const out: Record<string, unknown> = {}
  for (const { id, category } of CATALOG) {
    const entry = { category, name: {} as Record<string, string>, hint: {} as Record<string, string>, content: {} as Record<string, unknown> }
    for (const [code, words] of Object.entries(LANGUAGES)) {
      const say = sayer(words)
      entry.name[code] = say(`templates.${id}.name`)
      entry.hint[code] = say(`templates.${id}.hint`)
      entry.content[code] = steady(catalogDoc(id, say, code))
    }
    out[id] = entry
  }
  return JSON.stringify(out) + '\n'
}

it('the server has every shipped template in both languages as it is built here', async () => {
  // Node's own modules, without their types in the app's build (the tests run in Node).
  const name = 'node:fs'
  const files = (await import(/* @vite-ignore */ name)) as Files
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
  const now = templates()
  if (env.UPDATE_SERVER_TEMPLATES) files.writeFileSync(FILE, now)
  expect(files.readFileSync(FILE, 'utf-8')).toBe(now)
})
