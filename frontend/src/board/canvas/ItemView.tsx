import { Download, ExternalLink, FileText, Film, Globe, Lock, Play } from 'lucide-react'
import { memo, useContext, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaUrl } from './media'
import { ItemActions, PdfPage } from './PdfPage'
import { Photo } from './Photo'
import { bindWords, plainerPaste, Quill, toggleLook } from './quill'
import { TimerCard } from './TimerCard'
import { Words } from './Words'

import { shapePath, shapeTextBox } from '../geometry'
import { LibShape } from '../library/LibShape'
import { lookOf, nativeDef } from '../library/looks'
import { useLibrary } from '../library/registry'
import { inkPath } from '../ink'
import { NOTE_COLORS, paint, textOn } from '../palette'
import { EDITOR_FORMATS, type SpanLook } from '../rich'
import { chosenSize, justifyOf, lookStyle, textSizeOf, type Worded } from '../textLook'
import { OUTLINE_WEIGHT, outlineOf, type FileItem, type FrameItem, type Item } from '../types'

/** Notes shrink their text as it grows, so a full note stays readable without scrolling. */
function noteFont(text: string, w: number): number {
  const base = Math.max(12, Math.min(26, w / 8))
  const n = text.length
  if (n < 30) return base
  if (n < 80) return base * 0.82
  if (n < 160) return base * 0.68
  return base * 0.56
}

interface Props {
  item: Item
  editing: boolean
  onDone: () => void
  onMeasure: (id: string, h: number) => void
}

/** One item on the board, in board coordinates. The board's transform scales it. */
export const ItemView = memo(function ItemView({ item, editing, onDone, onMeasure }: Props) {
  const { lookup } = useLibrary()
  const def = item.kind === 'shape' && item.lib ? lookup(item.lib) : undefined
  // Drawings and empty frames only answer on their lines, so what lies under them stays reachable.
  // Frames answer only on their edge and their name, so what lies in them can be picked and a selection rectangle drawn.
  // A shape of a package answers on all of it (a bed is a bed, filled or not), a container only on its lines.
  const thin = item.kind === 'ink' || item.kind === 'frame' || (item.kind === 'shape' && item.fill === 'none' && (!def || def.hollow === true))
  const style = {
    left: item.x,
    top: item.y,
    width: item.w,
    height: item.kind === 'text' ? undefined : item.h,
    pointerEvents: thin ? ('none' as const) : undefined,
    transform: item.rot ? `rotate(${item.rot}deg)` : undefined,
  }
  return (
    <div data-item={item.id} data-kind={item.kind} className="absolute select-none" style={style}>
      <Body item={item} editing={editing} onDone={onDone} onMeasure={onMeasure} />
      {item.locked && (
        <span className="pointer-events-none absolute -top-2 -right-2 grid h-5 w-5 place-items-center rounded-full bg-ink-800 text-mist-400 shadow">
          <Lock className="h-3 w-3" />
        </span>
      )}
    </div>
  )
})

/**
 * Writing in the words of a note, a shape or a text: a Quill editor bound to the item's shared words, so what someone
 * else types arrives at once, and what is typed here is a change of exactly what the words hold. Ctrl B, I, U (Shift X)
 * switch the look of what is marked; the bar above the editor (`TextBar`) offers the rest. Leaving it (Escape,
 * Ctrl Enter, a click elsewhere) ends the writing; a click on that bar does not.
 */
function Editor({ item, onDone, className, style }: { item: Worded; onDone: () => void; className: string; style?: React.CSSProperties }) {
  const holder = useRef<HTMLDivElement>(null)
  const { words, setBase, setEditor, undo, redo } = useContext(ItemActions)
  const latest = useRef({ item, onDone, setBase, undo, redo })
  latest.current = { item, onDone, setBase, undo, redo }
  useLayoutEffect(() => {
    const el = holder.current
    const shared = words(item.id)
    if (!el || !shared) return
    const host = document.createElement('div')
    el.appendChild(host)
    const look = (name: SpanLook) => () => {
      const now = latest.current
      toggleLook(quill, now.item, name, (change) => now.setBase(now.item.id, change))
      return false
    }
    const run = (action: () => void) => () => {
      action()
      return false
    }
    const quill = new Quill(host, {
      formats: EDITOR_FORMATS,
      modules: {
        // Undo is the board's own: it takes back this tab's steps, words and all, never someone else's.
        history: { maxStack: 0, userOnly: true },
        keyboard: {
          bindings: {
            bold: { key: 'b', shortKey: true, handler: look('bold') },
            italic: { key: 'i', shortKey: true, handler: look('italic') },
            underline: { key: 'u', shortKey: true, handler: look('underline') },
            strike: { key: 'x', shortKey: true, shiftKey: true, handler: look('strike') },
            undo: { key: 'z', shortKey: true, handler: run(() => latest.current.undo()) },
            redo: { key: 'z', shortKey: true, shiftKey: true, handler: run(() => latest.current.redo()) },
            redoY: { key: 'y', shortKey: true, handler: run(() => latest.current.redo()) },
            leave: { key: 'Escape', handler: run(() => latest.current.onDone()) },
            leaveEnter: { key: 'Enter', shortKey: true, handler: run(() => latest.current.onDone()) },
          },
        },
      },
    })
    quill.root.classList.add('nc-rich')
    quill.root.setAttribute('spellcheck', 'true')
    plainerPaste(quill)
    const unbind = bindWords(quill, shared)
    quill.focus()
    quill.setSelection(quill.getLength() - 1, 0, 'silent')
    const left = (e: FocusEvent) => {
      const to = e.relatedTarget instanceof Element ? e.relatedTarget : null
      if (to && (el.contains(to) || to.closest('[data-textbar]'))) return
      latest.current.onDone()
    }
    quill.root.addEventListener('blur', left)
    setEditor({ id: item.id, quill })
    return () => {
      quill.root.removeEventListener('blur', left)
      unbind()
      setEditor(null)
      host.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id])
  return <div ref={holder} className={'nc-editor ' + className} style={style} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} />
}

/**
 * A named area. Its name sits above its top edge and keeps the same size on screen whatever the zoom (the board sets
 * `--zoom`), so a frame stays findable when the whole board is in view.
 */
function Frame({ item, editing, onDone }: { item: FrameItem; editing: boolean; onDone: () => void }) {
  const { t } = useTranslation()
  const { patch } = useContext(ItemActions)
  const color = paint(item.color)
  const name = item.title || t('frames.untitled')
  return (
    <>
      <svg className="absolute inset-0 overflow-visible" width={item.w} height={item.h} aria-hidden="true">
        <rect x={0} y={0} width={item.w} height={item.h} rx={14} fill={item.clear ? 'none' : color} fillOpacity={0.06} stroke={color} strokeOpacity={0.7} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <rect x={0} y={0} width={item.w} height={item.h} rx={14} fill="none" stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" style={{ pointerEvents: 'stroke' }} />
      </svg>
      <div
        data-frame-title
        className="absolute flex max-w-full items-center font-semibold whitespace-nowrap"
        style={{ bottom: '100%', left: 'calc(10px / var(--zoom, 1))', paddingBottom: 'calc(6px / var(--zoom, 1))', fontSize: 'calc(13px / var(--zoom, 1))', color, pointerEvents: 'auto' }}
      >
        {editing ? (
          <input
            autoFocus
            defaultValue={item.title}
            maxLength={120}
            onFocus={(e) => e.target.select()}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              const value = e.currentTarget.value.trim()
              if (value !== item.title) patch(item.id, { title: value })
              onDone()
            }}
            className="rounded border border-accent-500 bg-ink-950 px-1 text-mist-100 outline-none"
            style={{ fontSize: 'inherit', width: `calc(${Math.max(8, name.length + 2)}ch)` }}
            aria-label={t('frames.name')}
          />
        ) : (
          <span className="truncate rounded px-0.5">{name}</span>
        )}
      </div>
    </>
  )
}

function Body({ item, editing, onDone, onMeasure }: Props) {
  const { t } = useTranslation()
  const { lookup } = useLibrary()
  const mediaUrl = useMediaUrl()
  const box = useRef<HTMLDivElement>(null)

  // Text items take the height of their words; the board learns it, so selection and lines fit.
  useLayoutEffect(() => {
    if (item.kind !== 'text' || !box.current) return
    const h = box.current.offsetHeight
    if (Math.abs(h - item.h) > 1) onMeasure(item.id, h)
  })

  switch (item.kind) {
    case 'note': {
      const size = chosenSize(item) ?? noteFont(item.text, item.w)
      const look = lookStyle(item)
      return (
        <div className="nc-note-text flex h-full w-full rounded-[3px] p-[7%] shadow-[0_6px_16px_-6px_rgba(0,0,0,0.45)]" style={{ background: NOTE_COLORS[item.color] }}>
          {editing ? (
            <Editor item={item} onDone={onDone} className="nc-note-text h-full w-full leading-snug" style={{ fontSize: size, color: '#1c1917', ...look }} />
          ) : item.text ? (
            <Words text={item.text} rich={item.rich} className="h-full w-full overflow-hidden leading-snug" style={{ fontSize: size, color: '#1c1917', ...look }} />
          ) : (
            <div className="h-full w-full overflow-hidden leading-snug" style={{ fontSize: size, color: '#1c1917', ...look }}>
              <span className="opacity-40">{t('canvas.notePlaceholder')}</span>
            </div>
          )}
        </div>
      )
    }
    case 'shape': {
      const def = item.lib ? lookup(item.lib) : undefined
      if (def) {
        const box = def.text ?? { x: 0, y: 0, w: 1, h: 1 }
        const inside = box.x >= 0 && box.y >= 0 && box.x + box.w <= 1.001 && box.y + box.h <= 1.001
        // Words on the fill read as on a shape; words beside the drawing (under a router) read as on the board.
        const color = inside && item.fill !== 'none' ? textOn(item.fill) : 'var(--color-mist-100)'
        const shown = item.text || (def.measure ? `${Math.round(item.w)} cm` : '')
        // Inside: as large as the box allows, but the longest word must fit on a line. Beside a symbol: one size.
        const longest = Math.max(4, ...shown.split(/\s+/).map((word) => word.length))
        const size = chosenSize(item) ?? (inside ? Math.max(10, Math.min(18, (box.h * item.h) / 2.6, (box.w * item.w) / (longest * 0.62))) : 14)
        const quiet = def.quiet && !item.text && !editing
        const look = lookStyle(item)
        return (
          <>
            <LibShape def={def} w={item.w} h={item.h} colors={{ fill: item.fill, line: item.stroke }} weight={outlineOf(item) / OUTLINE_WEIGHT} look={lookOf(item.look)} skey={item.lib} />
            {!quiet && (
              <div
                className="absolute flex items-center"
                // Beside a narrow symbol (a phone) the words run on to the right instead of breaking inside a word.
                style={{ left: box.x * item.w, top: box.y * item.h, height: box.h * item.h, color, fontSize: size, lineHeight: 1.2, justifyContent: justifyOf(item), ...look, ...(inside || editing ? { width: box.w * item.w } : { width: 'max-content', minWidth: box.w * item.w, whiteSpace: 'nowrap' }) }}
              >
                {editing ? (
                  <Editor item={item} onDone={onDone} className="h-full w-full" style={{ color, fontSize: size, lineHeight: 1.2, ...look }} />
                ) : item.text ? (
                  <Words text={item.text} rich={item.rich} className="pointer-events-none max-h-full overflow-hidden px-1" />
                ) : (
                  <span className="pointer-events-none line-clamp-4 px-1 whitespace-pre-wrap" data-measure={def.measure ? '' : undefined}>
                    {shown}
                  </span>
                )}
              </div>
            )}
          </>
        )
      }
      const tb = shapeTextBox(item.shape, item.w, item.h)
      const color = textOn(item.fill)
      const size = chosenSize(item) ?? Math.max(12, Math.min(22, Math.min(item.w, item.h) / 4.5))
      const look = lookStyle(item)
      const drawnAs = lookOf(item.look)
      return (
        <>
          {drawnAs !== 'smooth' && (
            // By hand or as a line drawing: the shape as a drawing of its own size. Its line is the chosen colour, or the
            // board's ink where none is chosen: a sketch is drawn with a pen.
            <LibShape def={nativeDef(item.shape, item.w, item.h)} w={item.w} h={item.h} colors={{ fill: item.fill, line: item.stroke }} weight={outlineOf(item) / OUTLINE_WEIGHT} look={drawnAs} skey={`native/${item.shape}`} />
          )}
          <svg className="absolute inset-0 overflow-visible" width={item.w} height={item.h} aria-hidden="true">
            {drawnAs === 'smooth' && (
              <path
                d={shapePath(item.shape, item.w, item.h)}
                fill={paint(item.fill)}
                stroke={item.stroke === 'none' ? 'none' : paint(item.stroke)}
                strokeWidth={outlineOf(item)}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                style={{ pointerEvents: 'visiblePainted' }}
              />
            )}
            {item.fill === 'none' && item.stroke === 'none' && <path d={shapePath(item.shape, item.w, item.h)} fill="none" stroke="var(--color-ink-600)" strokeDasharray="4 4" />}
            {item.fill === 'none' && <path d={shapePath(item.shape, item.w, item.h)} fill="none" stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" style={{ pointerEvents: 'stroke' }} />}
          </svg>
          <div className="absolute flex items-center" style={{ left: tb.x, top: tb.y, width: tb.w, height: tb.h, color, fontSize: size, lineHeight: 1.2, justifyContent: justifyOf(item), ...look }}>
            {editing ? (
              <Editor item={item} onDone={onDone} className="h-full w-full" style={{ color, fontSize: size, lineHeight: 1.2, paddingTop: Math.max(0, tb.h / 2 - size * 0.7), ...look }} />
            ) : (
              item.text && <Words text={item.text} rich={item.rich} className="pointer-events-none max-h-full overflow-hidden px-1" />
            )}
          </div>
        </>
      )
    }
    case 'text': {
      const size = textSizeOf(item)
      const style = { fontSize: size, color: paint(item.color), lineHeight: 1.25, fontFamily: item.hand ? 'var(--font-hand)' : undefined, ...lookStyle(item) }
      return (
        <div ref={box} className="relative min-h-[1.25em] w-full">
          {/* The words take the height, also while the editor lies on them (they follow what is typed). */}
          {item.text || editing ? (
            <Words text={item.text} rich={item.rich} className={editing ? 'invisible' : ''} style={style} />
          ) : (
            <div style={style}>
              <span className="opacity-40">{t('canvas.textPlaceholder')}</span>
            </div>
          )}
          {editing && <Editor item={item} onDone={onDone} className="absolute inset-0 h-full w-full overflow-hidden p-0" style={style} />}
        </div>
      )
    }
    case 'ink':
      return (
        <svg className="absolute inset-0 overflow-visible" width={item.w} height={item.h} viewBox={`0 0 ${item.ow} ${item.oh}`} preserveAspectRatio="none" aria-hidden="true" style={{ pointerEvents: 'none' }}>
          {/* On a PDF page (white paper in either mode) the colour of the mode would vanish; it writes dark there. */}
          <path d={inkPath(item)} fill={item.on && item.color === 'auto' ? '#1c1917' : paint(item.color)} opacity={item.marker ? 0.42 : 1} />
          <path d={inkPath(item)} fill="transparent" stroke="transparent" strokeWidth={12} vectorEffect="non-scaling-stroke" style={{ pointerEvents: 'all' }} />
        </svg>
      )
    case 'image':
      return (
        <figure className="relative h-full w-full overflow-hidden rounded-md bg-ink-800 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.55)]">
          <Photo item={item} />
          {item.caption && <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pt-6 pb-2 text-xs font-medium text-white">{item.caption}</figcaption>}
        </figure>
      )
    case 'file':
      if (item.ext === 'pdf') return <PdfPage item={item} />
      if (VIDEO.has(item.ext)) return <VideoCard item={item} />
      return (
        <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-850 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)]">
          <div className="relative flex flex-1 items-center justify-center bg-ink-800 p-4">
            <div className="relative h-full max-h-40 w-[70%] rounded-sm bg-white p-3 shadow">
              {[70, 90, 60, 85, 40, 75, 55].map((w, i) => (
                <div key={i} className="mb-1.5 h-1.5 rounded bg-zinc-300" style={{ width: `${w}%` }} />
              ))}
              <span className="absolute right-1.5 bottom-1.5 rounded bg-rose-600 px-1 py-px text-[9px] font-bold text-white uppercase">{item.ext}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-ink-700 px-3 py-2.5">
            <FileText className="h-4 w-4 shrink-0 text-mist-500" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-mist-100">{item.name}</div>
              <div className="truncate text-[11px] text-mist-600">
                {item.ext.toUpperCase()}
                {item.pages ? ` · ${t('canvas.pages', { count: item.pages })}` : ''} · {item.sizeLabel}
              </div>
            </div>
            <a href={mediaUrl(item.media, { download: true })} download onPointerDown={(e) => e.stopPropagation()} className="shrink-0 rounded-md p-1 text-mist-500 hover:bg-ink-800 hover:text-mist-100" title={t('media.download')} aria-label={t('media.download')}>
              <Download className="h-4 w-4" />
            </a>
          </div>
        </div>
      )
    case 'frame':
      return <Frame item={item} editing={editing} onDone={onDone} />
    case 'timer':
      return <TimerCard item={item} editing={editing} onDone={onDone} />
    case 'link':
      return (
        <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-850 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)]">
          <div className="relative flex flex-1 items-center justify-center" style={{ background: `linear-gradient(135deg, hsl(${item.hue} 45% 42%), hsl(${item.hue + 40} 50% 28%))` }}>
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/90 text-lg font-bold" style={{ color: `hsl(${item.hue} 45% 30%)` }}>
              {item.site.slice(0, 1).toUpperCase()}
            </span>
            <ExternalLink className="absolute top-2.5 right-2.5 h-3.5 w-3.5 text-white/70" />
          </div>
          <div className="px-3 py-2.5">
            <div className="line-clamp-2 text-sm leading-snug font-medium text-mist-100">{item.title}</div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-mist-600">
              <Globe className="h-3 w-3" />
              <span className="truncate">{item.site}</span>
            </div>
          </div>
        </div>
      )
  }
}

/** Kinds a browser plays by itself; the server sends them inline (``media_store.SHOWN``). */
const VIDEO = new Set(['mp4', 'mov'])

/** A video on the board: a card that opens it in the browser to play, and the download next to it. */
function VideoCard({ item }: { item: FileItem }) {
  const { t } = useTranslation()
  const mediaUrl = useMediaUrl()
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-850 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)]">
      <div className="relative flex flex-1 items-center justify-center bg-ink-900">
        <a
          href={mediaUrl(item.media)}
          target="_blank"
          rel="noopener noreferrer"
          onPointerDown={(e) => e.stopPropagation()}
          className="grid h-14 w-14 place-items-center rounded-full bg-white/90 text-ink-950 shadow hover:bg-white"
          title={t('media.play')}
          aria-label={t('media.play')}
        >
          <Play className="ml-0.5 h-6 w-6" fill="currentColor" />
        </a>
      </div>
      <div className="flex items-center gap-2 border-t border-ink-700 px-3 py-2.5">
        <Film className="h-4 w-4 shrink-0 text-mist-500" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-mist-100">{item.name}</div>
          <div className="truncate text-[11px] text-mist-600">
            {item.ext.toUpperCase()} · {item.sizeLabel}
          </div>
        </div>
        <a href={mediaUrl(item.media, { download: true })} download onPointerDown={(e) => e.stopPropagation()} className="shrink-0 rounded-md p-1 text-mist-500 hover:bg-ink-800 hover:text-mist-100" title={t('media.download')} aria-label={t('media.download')}>
          <Download className="h-4 w-4" />
        </a>
      </div>
    </div>
  )
}
