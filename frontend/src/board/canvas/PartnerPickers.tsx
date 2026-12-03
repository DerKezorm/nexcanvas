/**
 * The two dialogs that put a card from another nex app on the board (module verbinden 0.4.0; plan "Entwurf nexcanvas und
 * nexnotes verbinden"): "Kontakt …" (nexfolk: search, choose one, choose what goes on the board) and "Aus nexnotes"
 * (search, choose several; they lie side by side). Both only read at the partner (N1); what they take goes to `onTake`,
 * and the board puts it down.
 */
import { CheckSquare, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../../api/client'
import { Dialog } from '../../components/Dialog'
import { CONTACT_FIELDS, DEFAULT_FIELDS, partnersApi, type ContactField, type FoundCard, type FoundNote } from '../../connect/partners'
import { errorText } from '../../lib/errors'
import { ago } from '../../lib/time'
import { Button, Buttons, Checkbox, Notice, SearchField } from '../../vendor/nexui'

/** How long the words rest before the dialog asks (typing asks as it goes). */
const WAIT_MS = 250

function problemOf(error: unknown): string {
  return error instanceof ApiError ? errorText(error.code, error.values) : errorText('internal_error')
}

/** The words of a search, asked a moment after the last key; every answer that is not the latest is dropped. */
function useSearch<T>(words: string, ask: (words: string) => Promise<T>, empty: T, askWithout: boolean): { found: T; problem: string | null; busy: boolean } {
  const [state, setState] = useState<{ found: T; problem: string | null; busy: boolean; key: string }>({ found: empty, problem: null, busy: false, key: '' })
  useEffect(() => {
    const key = words.trim()
    if (!key && !askWithout) return
    let gone = false
    const timer = window.setTimeout(() => {
      setState((s) => ({ ...s, busy: true }))
      ask(key).then(
        (found) => !gone && setState({ found, problem: null, busy: false, key }),
        (error: unknown) => !gone && setState({ found: empty, problem: problemOf(error), busy: false, key }),
      )
    }, WAIT_MS)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words])
  return !words.trim() && !askWithout ? { found: empty, problem: null, busy: false } : state
}

export function ContactPicker({ onTake, onClose }: { onTake: (card: FoundCard, fields: ContactField[]) => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation()
  const [words, setWords] = useState('')
  const [chosen, setChosen] = useState<FoundCard | null>(null)
  const [fields, setFields] = useState<ContactField[]>(DEFAULT_FIELDS)
  const [taking, setTaking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const search = useSearch(words, (q) => partnersApi.searchCards(q), { cards: [] as FoundCard[], more: false }, false)

  const take = async () => {
    if (!chosen) return
    setTaking(true)
    setProblem(null)
    try {
      await onTake(chosen, CONTACT_FIELDS.filter((field) => fields.includes(field)))
      onClose()
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setTaking(false)
    }
  }

  return (
    <Dialog title={t('partners.contactTitle')} onClose={onClose} medium>
      {chosen === null ? (
        <div className="flex flex-col gap-3" data-testid="contact-picker">
          <SearchField value={words} onValue={setWords} label={t('partners.searchContacts')} testId="contact-search" autoFocus />
          {search.problem && <Notice tone="danger">{search.problem}</Notice>}
          {!words.trim() && <p className="text-sm text-mist-500">{t('partners.typeToSearch')}</p>}
          {words.trim() && !search.busy && !search.problem && search.found.cards.length === 0 && <p className="text-sm text-mist-500">{t('partners.nothing')}</p>}
          <ul className="flex flex-col gap-1">
            {search.found.cards.map((card) => (
              <li key={card.id}>
                <button type="button" data-testid={`contact-${card.id}`} onClick={() => setChosen(card)} className="w-full rounded-lg px-3 py-2 text-left hover:bg-ink-800">
                  <div className="truncate text-sm font-medium text-mist-100">{card.name}</div>
                  {card.company && <div className="truncate text-xs text-mist-500">{card.company}</div>}
                </button>
              </li>
            ))}
          </ul>
          {search.found.more && <p className="text-xs text-mist-500">{t('partners.more')}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-3" data-testid="contact-fields">
          <div>
            <div className="text-sm font-semibold text-mist-100">{chosen.name}</div>
            {chosen.company && <div className="text-xs text-mist-500">{chosen.company}</div>}
          </div>
          <div className="text-sm font-medium text-mist-200">{t('partners.fieldsTitle')}</div>
          <div className="flex flex-col gap-2">
            {CONTACT_FIELDS.map((field) => (
              <Checkbox
                key={field}
                label={t(`partners.fields.${field}`)}
                checked={fields.includes(field)}
                onChange={(on) => setFields((now) => (on ? [...now, field] : now.filter((one) => one !== field)))}
                testId={`contact-field-${field}`}
              />
            ))}
          </div>
          <p className="text-xs text-mist-500">{t('partners.fieldsHint')}</p>
          {problem && <Notice tone="danger">{problem}</Notice>}
          <Buttons end>
            <Button kind="secondary" icon="ArrowLeft" onClick={() => setChosen(null)}>
              {t('partners.back')}
            </Button>
            <Button kind="primary" icon="Check" busy={taking} disabled={fields.length === 0} onClick={() => void take()} testId="contact-put">
              {t('partners.put')}
            </Button>
          </Buttons>
        </div>
      )}
    </Dialog>
  )
}

export function NotesPicker({ onTake, onClose }: { onTake: (notes: FoundNote[]) => Promise<void>; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const [words, setWords] = useState('')
  const [chosen, setChosen] = useState<FoundNote[]>([])
  const [taking, setTaking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Without words: the ones changed last first.
  const search = useSearch(words, (q) => partnersApi.searchNotes(q), { notes: [] as FoundNote[], more: false }, true)
  const picked = new Set(chosen.map((note) => note.id))

  const toggle = (note: FoundNote) => setChosen((now) => (picked.has(note.id) ? now.filter((one) => one.id !== note.id) : [...now, note]))
  const take = async () => {
    setTaking(true)
    setProblem(null)
    try {
      await onTake(chosen)
      onClose()
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setTaking(false)
    }
  }

  return (
    <Dialog title={t('partners.fromNotes')} onClose={onClose} medium>
      <div className="flex flex-col gap-3" data-testid="notes-picker">
        <SearchField value={words} onValue={setWords} label={t('partners.searchNotes')} testId="notes-search" autoFocus />
        {search.problem && <Notice tone="danger">{search.problem}</Notice>}
        {!search.busy && !search.problem && search.found.notes.length === 0 && <p className="text-sm text-mist-500">{t('partners.nothing')}</p>}
        <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto">
          {search.found.notes.map((note) => (
            <li key={note.id}>
              <button type="button" role="checkbox" aria-checked={picked.has(note.id)} data-testid={`note-${note.id}`} onClick={() => toggle(note)} className={'flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left hover:bg-ink-800 ' + (picked.has(note.id) ? 'bg-ink-800' : '')}>
                {picked.has(note.id) ? <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" /> : <Square className="mt-0.5 h-4 w-4 shrink-0 text-mist-600" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-mist-100">{note.title || note.text.split('\n')[0]}</span>
                  <span className="block truncate text-xs text-mist-500">
                    {[note.folder?.name, note.updated ? ago(note.updated, i18n.language) : ''].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {search.found.more && <p className="text-xs text-mist-500">{t('partners.more')}</p>}
        {problem && <Notice tone="danger">{problem}</Notice>}
        <Buttons end>
          <Button kind="primary" icon="Check" busy={taking} disabled={chosen.length === 0} onClick={() => void take()} testId="notes-put">
            {chosen.length ? t('partners.putCount', { count: chosen.length }) : t('partners.put')}
          </Button>
        </Buttons>
      </div>
    </Dialog>
  )
}
