/**
 * A card from nexfolk or nexnotes on the board (module verbinden 0.4.0; plan "Entwurf nexcanvas und nexnotes
 * verbinden"): what it was read as, the partner's mark, and what the last "Auffrischen" found (N2: gone there, or out of
 * reach, never silently empty). Nothing on it can be written (N3); its checklist only shows. The way into the partner
 * stands on it only where the board has it (never on a page for guests, F4).
 */
import { CheckSquare, ExternalLink, Square, UserRound } from 'lucide-react'
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ago } from '../../lib/time'
import { markOf, usePageDark } from '../../vendor/nexverbinden'
import type { ContactItem, NoteCardItem, Origin } from '../types'
import { useMediaUrl } from './media'

/** The mark of nexfolk or nexnotes, light or dark as the page is (the module's marks). */
export function PartnerMark({ partner, size = 16 }: { partner: Origin['partner']; size?: number }) {
  const mark = markOf(partner, usePageDark())
  return mark ? <img src={mark} alt="" width={size} height={size} className="shrink-0" /> : null
}

function Mark({ origin }: { origin: Origin }) {
  const { t, i18n } = useTranslation()
  const partner = origin.partner
  // Gone there: the way into the partner would lead nowhere (N2), so the card keeps only what it showed.
  const open = origin.state === 'gone' ? null : origin.open
  return (
    <div className="flex min-w-0 items-center gap-1.5 border-t border-ink-700 px-3 py-1.5 text-[11px] text-mist-500">
      <PartnerMark partner={partner} size={14} />
      <span className="truncate" data-origin-state={origin.state ?? 'read'}>
        {origin.state === 'gone'
          ? t('partners.gone', { partner })
          : origin.state === 'unreachable'
            ? t('partners.unreachable', { partner })
            : partner}
      </span>
      {open && (
        <a
          href={open}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="partner-open"
          onPointerDown={(e) => e.stopPropagation()}
          className="ml-auto shrink-0 rounded p-0.5 hover:bg-ink-800 hover:text-mist-100"
          title={t(origin.partner === 'nexnotes' ? 'partners.edit' : 'partners.open', { partner })}
          aria-label={t(origin.partner === 'nexnotes' ? 'partners.edit' : 'partners.open', { partner })}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
      {!open && <span className="ml-auto shrink-0">{ago(origin.read, i18n.language)}</span>}
    </div>
  )
}

/**
 * What a card holds, rolling when it is longer than the card: the wheel over such a card rolls only its words, never
 * the board (`wheelOver`; `overflow-y: auto` and `overscroll-behavior: contain` set inline so they hold without the
 * style sheet too). No bar to grab, so a press still moves the card; a soft fade at the bottom says there is more.
 */
export function CardScroll({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const look = useCallback(() => {
    const el = ref.current
    if (el) setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 1)
  }, [])
  useLayoutEffect(() => {
    look()
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // The card grows or shrinks, or its words change: whether more comes is asked again.
    const watch = new ResizeObserver(look)
    watch.observe(el)
    for (const child of el.children) watch.observe(child)
    return () => watch.disconnect()
  }, [look, children])
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={ref} data-card-scroll onScroll={look} className={'nc-noscrollbar min-h-0 flex-1 ' + className} style={{ overflowY: 'auto', overscrollBehavior: 'contain' }}>
        {children}
      </div>
      {more && <div aria-hidden data-card-more className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-ink-850 to-transparent" />}
    </div>
  )
}

const SHELL = 'flex h-full w-full flex-col overflow-hidden rounded-xl border bg-ink-850 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)]'

function edge(origin: Origin): string {
  return origin.state ? 'border-dashed border-warn-500/70' : 'border-ink-600'
}

export function ContactCard({ item }: { item: ContactItem }) {
  const mediaUrl = useMediaUrl()
  const lines = [item.company, ...(item.phones ?? []), ...(item.emails ?? [])].filter((line): line is string => !!line)
  return (
    <div className={`${SHELL} ${edge(item.origin)}`} data-partner-card="nexfolk">
      <CardScroll className="flex items-start gap-3 p-3">
        {item.fields.includes('photo') && (
          item.media ? (
            <img src={mediaUrl(item.media)} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" draggable={false} />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-ink-800 text-mist-500">
              <UserRound className="h-6 w-6" />
            </span>
          )
        )}
        <div className="min-w-0 flex-1">
          {item.name && <div className="truncate text-sm font-semibold text-mist-100">{item.name}</div>}
          {lines.map((line, n) => (
            <div key={n} className="truncate text-xs leading-5 text-mist-400">
              {line}
            </div>
          ))}
        </div>
      </CardScroll>
      <Mark origin={item.origin} />
    </div>
  )
}

export function NoteCard({ item }: { item: NoteCardItem }) {
  const { t, i18n } = useTranslation()
  const checks = item.checklist ?? []
  const done = checks.filter((check) => check.checked).length
  return (
    <div className={`${SHELL} ${edge(item.origin)}`} data-partner-card="nexnotes">
      {item.title && <div className="line-clamp-2 shrink-0 px-3 pt-2.5 text-sm leading-snug font-semibold text-mist-100">{item.title}</div>}
      <CardScroll className={'px-3 pb-1.5 ' + (item.title ? 'pt-1' : 'pt-2.5')}>
        {item.body && <div className="text-xs leading-5 break-words whitespace-pre-wrap text-mist-300">{item.body}</div>}
        {checks.length > 0 && (
          <ul className={item.body ? 'mt-1.5' : ''} aria-label={t('partners.checklist', { done, count: checks.length })}>
            {checks.map((check, n) => (
              // Shown only: ticking happens in nexnotes (N3).
              <li key={n} className="flex items-start gap-1.5 text-xs leading-5 text-mist-300" data-checked={check.checked}>
                {check.checked ? <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-400" /> : <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mist-600" />}
                <span className={check.checked ? 'line-through opacity-60' : ''}>{check.text}</span>
              </li>
            ))}
          </ul>
        )}
      </CardScroll>
      {!item.origin.state && (item.updated ?? null) !== null && (
        <div className="px-3 pb-1 text-[11px] text-mist-600">{t('partners.updated', { when: ago(item.updated as number, i18n.language) })}</div>
      )}
      <Mark origin={item.origin} />
    </div>
  )
}
