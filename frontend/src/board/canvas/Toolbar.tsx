import {
  Blocks,
  Circle,
  Diamond,
  Eraser,
  Frame as FrameIcon,
  Hand,
  Hexagon,
  Highlighter,
  ImagePlus,
  Link2,
  MessageSquare,
  MousePointer2,
  MoveUpRight,
  PenLine,
  RectangleHorizontal,
  Spline,
  Square,
  Star,
  StickyNote,
  Triangle,
  Type,
  Upload,
  Camera,
  Timer,
  Shapes,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ShapeTile } from '../library/LibShape'
import { named, type ShapeDef } from '../library/types'
import { NOTE_COLORS, PALETTE_ROWS, paint } from '../palette'
import { usePartners, type Partner } from '../../connect/partners'
import { useImmichConnected } from '../../immich/api'
import { ImmichMark, useImmichTexts } from '../../vendor/neximmich'
import { PartnerMark } from './PartnerCard'
import type { NoteColor, ShapeKind } from '../types'

export type Tool = 'select' | 'hand' | 'note' | 'shape' | 'text' | 'pen' | 'marker' | 'eraser' | 'line' | 'frame'

// eslint-disable-next-line react-refresh/only-export-components
export const SHAPES: { kind: ShapeKind; Icon: typeof Square }[] = [
  { kind: 'rect', Icon: Square },
  { kind: 'round', Icon: RectangleHorizontal },
  { kind: 'ellipse', Icon: Circle },
  { kind: 'triangle', Icon: Triangle },
  { kind: 'diamond', Icon: Diamond },
  { kind: 'hexagon', Icon: Hexagon },
  { kind: 'star', Icon: Star },
  { kind: 'arrow', Icon: MoveUpRight },
  { kind: 'speech', Icon: MessageSquare },
]

export interface ToolState {
  tool: Tool
  shape: ShapeKind
  note: NoteColor
  pen: string
  penSize: number
  /** A shape of a package to draw instead of a basic one (`package/shape`). */
  lib?: string
}

/** Opens a small panel next to a tool (above it on a phone, beside it otherwise); closes on a click elsewhere. */
function Flyout({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [open, onClose])
  if (!open) return null
  return (
    <div ref={ref} className="nc-float absolute bottom-full left-1/2 z-10 mb-2 max-w-[calc(100vw-24px)] -translate-x-1/2 p-2 sm:top-0 sm:bottom-auto sm:left-full sm:mb-0 sm:ml-2 sm:translate-x-0">
      {children}
    </div>
  )
}

/** The shortcut's letter in the corner: 4.5 to 1 also on a chosen tool's wash, in both themes. */
function Key({ k }: { k: string }) {
  return <span data-contrast="key" className="pointer-events-none absolute right-0.5 bottom-0 text-[9px] font-semibold text-mist-500">{k}</span>
}

/** The tools, floating on the left of the board (at the bottom on a phone): pick, then click or drag on the board. */
export function Toolbar({
  state,
  set,
  onUpload,
  onLink,
  onCamera,
  onImmich,
  onPartner,
  onTimer,
  onLibrary,
  libraryOpen = false,
  onLibraryClose,
  recent = [],
  activeShape,
  onPickShape,
}: {
  state: ToolState
  set: (change: Partial<ToolState>) => void
  onUpload: () => void
  onLink: () => void
  onCamera: () => void
  /** Opens "Aus Immich"; offered only while the account's own Immich is connected. */
  onImmich?: () => void
  /** Opens "Kontakt …" (nexfolk) or "Aus nexnotes"; each offered only while the account is connected with it. */
  onPartner?: (partner: Partner) => void
  /** Puts a timer in the middle of the board. */
  onTimer: () => void
  /** Opens the whole shape library. */
  onLibrary?: () => void
  /** Whether the shape library is open beside the tools; with `onLibraryClose` its own button closes it again. */
  libraryOpen?: boolean
  onLibraryClose?: () => void
  /** Shapes of the library taken last, offered with the basic ones. */
  recent?: { key: string; def: ShapeDef }[]
  activeShape?: string
  onPickShape?: (key: string) => void
}) {
  const { t, i18n } = useTranslation()
  const immichTitle = useImmichTexts(i18n.language).texts.picker.title
  const immichOn = useImmichConnected(onImmich !== undefined)
  const partners = usePartners()
  const [open, setOpen] = useState<'shape' | 'pen' | 'media' | 'apps' | 'note' | null>(null)
  // What the other apps bring has a button of its own, there only while one of them is connected: in the menu of
  // photos it was not found (Befund Live-Test 2).
  const immichShown = onImmich !== undefined && immichOn
  const folkShown = onPartner !== undefined && partners.nexfolk
  const notesShown = onPartner !== undefined && partners.nexnotes
  const close = () => setOpen(null)
  const ShapeIcon = SHAPES.find((s) => s.kind === state.shape)?.Icon ?? Square

  const tool = (id: Tool, label: string, Icon: typeof Square, key: string, extra?: () => void, pressed = state.tool === id) => (
    <button
      type="button"
      className="nc-tool"
      aria-pressed={pressed}
      aria-label={`${label} (${key})`}
      title={`${label} (${key})`}
      onClick={() => {
        set({ tool: id })
        extra?.()
      }}
    >
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
      <Key k={key} />
    </button>
  )

  return (
    // One more button on a phone: the row narrows its buttons so it still fits a phone of 360 pixels.
    <div className={'nc-float pointer-events-auto relative flex items-center gap-0.5 p-1 sm:flex-col' + (immichShown || folkShown || notesShown ? ' nc-tools-tight' : '')} role="toolbar" aria-orientation="vertical" aria-label={t('canvas.tools')}>
      {/* Selecting also moves the board, dragged where nothing is; H keeps the hand for a board full to the edges. */}
      {state.tool === 'hand' ? tool('select', t('tools.hand'), Hand, 'H', undefined, true) : tool('select', t('tools.select'), MousePointer2, 'V')}
      <span className="mx-1 hidden h-6 w-px bg-ink-700 sm:mx-auto sm:my-1 sm:block sm:h-px sm:w-6" />
      <div className="sm:relative">
        <button
          type="button"
          className="nc-tool"
          aria-pressed={state.tool === 'note'}
          aria-label={`${t('tools.note')} (N)`}
          title={`${t('tools.note')} (N)`}
          onClick={() => {
            if (state.tool === 'note') setOpen(open === 'note' ? null : 'note')
            set({ tool: 'note' })
          }}
        >
          <StickyNote className="h-[18px] w-[18px]" strokeWidth={1.8} />
          <span className="absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full ring-1 ring-black/20" style={{ background: NOTE_COLORS[state.note] }} />
        </button>
        <Flyout open={open === 'note'} onClose={close}>
          <div className="flex gap-1.5">
            {(Object.keys(NOTE_COLORS) as NoteColor[]).map((c) => (
              <button key={c} type="button" aria-label={t(`colors.${c}`)} title={t(`colors.${c}`)} aria-pressed={state.note === c} onClick={() => { set({ note: c, tool: 'note' }); close() }} className={'h-7 w-7 rounded-md ring-offset-2 ring-offset-ink-850 ' + (state.note === c ? 'ring-2 ring-accent-500' : '')} style={{ background: NOTE_COLORS[c] }} />
            ))}
          </div>
        </Flyout>
      </div>
      <div className="sm:relative">
        <button
          type="button"
          className="nc-tool"
          aria-pressed={state.tool === 'shape'}
          aria-label={`${t('tools.shape')} (S)`}
          title={`${t('tools.shape')} (S)`}
          aria-expanded={open === 'shape'}
          onClick={() => {
            setOpen(open === 'shape' ? null : 'shape')
            set({ tool: 'shape' })
          }}
        >
          <ShapeIcon className="h-[18px] w-[18px]" strokeWidth={1.8} />
          <Key k="S" />
        </button>
        <Flyout open={open === 'shape'} onClose={close}>
          <div className="grid w-max grid-cols-3 gap-1">
            {SHAPES.map(({ kind, Icon }) => (
              <button key={kind} type="button" className="nc-tool" aria-pressed={state.shape === kind && !state.lib} aria-label={t(`shapes.${kind}`)} title={t(`shapes.${kind}`)} onClick={() => { set({ shape: kind, tool: 'shape', lib: undefined }); close() }}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </button>
            ))}
          </div>
          {recent.length > 0 && (
            <div className="mt-1 grid w-max grid-cols-3 gap-1 border-t border-ink-700 pt-1">
              {recent.map(({ key, def }) => (
                <button key={key} type="button" className="nc-tool" aria-pressed={activeShape === key} aria-label={named(def.name, i18n.language)} title={named(def.name, i18n.language)} data-recent={key} onClick={() => { onPickShape?.(key); close() }}>
                  <ShapeTile def={def} size={22} />
                </button>
              ))}
            </div>
          )}
          {onLibrary && (
            <button type="button" className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-accent-400 hover:bg-ink-800" onClick={() => { close(); onLibrary() }}>
              {t('library.all')}
            </button>
          )}
        </Flyout>
      </div>
      {onLibrary && (
        // The whole shape library on a button of its own: under the shape tool's menu alone it was not found.
        <button
          type="button"
          className="nc-tool"
          aria-pressed={libraryOpen}
          aria-label={t('library.button')}
          title={t('library.button')}
          data-testid="tool-library"
          onClick={() => {
            close()
            if (libraryOpen && onLibraryClose) onLibraryClose()
            else onLibrary()
          }}
        >
          <Shapes className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>
      )}
      {tool('text', t('tools.text'), Type, 'T')}
      {tool('line', t('tools.line'), Spline, 'L')}
      {tool('frame', t('tools.frame'), FrameIcon, 'F')}
      <span className="mx-1 hidden h-6 w-px bg-ink-700 sm:mx-auto sm:my-1 sm:block sm:h-px sm:w-6" />
      <div className="sm:relative">
        <button
          type="button"
          className="nc-tool"
          aria-pressed={state.tool === 'pen' || state.tool === 'marker'}
          aria-label={`${t('tools.pen')} (P)`}
          title={`${t('tools.pen')} (P)`}
          onClick={() => {
            if (state.tool === 'pen' || state.tool === 'marker') setOpen(open === 'pen' ? null : 'pen')
            else set({ tool: 'pen' })
          }}
        >
          {state.tool === 'marker' ? <Highlighter className="h-[18px] w-[18px]" strokeWidth={1.8} /> : <PenLine className="h-[18px] w-[18px]" strokeWidth={1.8} />}
          <span className="absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full ring-1 ring-black/20" style={{ background: paint(state.pen) }} />
        </button>
        <Flyout open={open === 'pen'} onClose={close}>
          <div className="w-max space-y-2">
            <div className="flex gap-1">
              <button type="button" className="nc-tool" aria-pressed={state.tool === 'pen'} onClick={() => set({ tool: 'pen' })} title={t('tools.pen')} aria-label={t('tools.pen')}>
                <PenLine className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </button>
              <button type="button" className="nc-tool" aria-pressed={state.tool === 'marker'} onClick={() => set({ tool: 'marker' })} title={`${t('tools.marker')} (M)`} aria-label={t('tools.marker')}>
                <Highlighter className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </button>
              <span className="mx-1 h-9 w-px bg-ink-700" />
              {[3, 6, 12].map((size) => (
                <button key={size} type="button" className="nc-tool" aria-pressed={state.penSize === size} onClick={() => set({ penSize: size })} title={t('tools.size', { size })} aria-label={t('tools.size', { size })}>
                  <span className="rounded-full bg-current" style={{ width: size + 2, height: size + 2 }} />
                </button>
              ))}
            </div>
            {PALETTE_ROWS.map((row, r) => (
              <div key={r} className="flex gap-1.5">
                {row.map((c) => (
                  <button key={c} type="button" aria-label={c === 'auto' ? t('colors.auto') : c} title={c === 'auto' ? t('colors.auto') : c} aria-pressed={state.pen === c} onClick={() => set({ pen: c })} className={'h-6 w-6 rounded-full ring-offset-2 ring-offset-ink-850 ' + (state.pen === c ? 'ring-2 ring-accent-500' : '')} style={{ background: paint(c) }} />
                ))}
              </div>
            ))}
          </div>
        </Flyout>
      </div>
      {tool('eraser', t('tools.eraser'), Eraser, 'E')}
      <span className="mx-1 hidden h-6 w-px bg-ink-700 sm:mx-auto sm:my-1 sm:block sm:h-px sm:w-6" />
      <div className="sm:relative">
        <button type="button" className="nc-tool" aria-label={t('tools.media')} title={t('tools.media')} aria-expanded={open === 'media'} onClick={() => setOpen(open === 'media' ? null : 'media')}>
          <ImagePlus className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>
        <Flyout open={open === 'media'} onClose={close}>
          <div className="w-60">
            <button type="button" className="nc-menu-item" onClick={() => { close(); onUpload() }}>
              <Upload className="h-4 w-4 text-mist-500" />
              {t('media.upload')}
            </button>
            <button type="button" className="nc-menu-item" onClick={() => { close(); onLink() }}>
              <Link2 className="h-4 w-4 text-mist-500" />
              {t('media.link')}
            </button>
            <button type="button" className="nc-menu-item" onClick={() => { close(); onCamera() }}>
              <Camera className="h-4 w-4 text-mist-500" />
              {t('media.camera')}
            </button>
            <button type="button" className="nc-menu-item" onClick={() => { close(); onTimer() }}>
              <Timer className="h-4 w-4 text-mist-500" />
              {t('timer.add')}
            </button>
            <p className="px-2.5 pt-1.5 pb-1 text-[11px] leading-snug text-mist-600">{t('media.dropHint')}</p>
          </div>
        </Flyout>
      </div>
      {(immichShown || folkShown || notesShown) && (
        <div className="sm:relative">
          <button type="button" className="nc-tool" data-testid="tool-apps" aria-label={t('tools.apps')} title={t('tools.apps')} aria-expanded={open === 'apps'} onClick={() => setOpen(open === 'apps' ? null : 'apps')}>
            <Blocks className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
          <Flyout open={open === 'apps'} onClose={close}>
            <div className="w-60">
              {immichShown && (
                <button type="button" className="nc-menu-item" data-testid="tool-immich" onClick={() => { close(); onImmich?.() }}>
                  <ImmichMark size={16} />
                  {immichTitle}
                </button>
              )}
              {folkShown && (
                <button type="button" className="nc-menu-item" data-testid="tool-contact" onClick={() => { close(); onPartner?.('nexfolk') }}>
                  <PartnerMark partner="nexfolk" />
                  {t('partners.contact')}
                </button>
              )}
              {notesShown && (
                <button type="button" className="nc-menu-item" data-testid="tool-nexnotes" onClick={() => { close(); onPartner?.('nexnotes') }}>
                  <PartnerMark partner="nexnotes" />
                  {t('partners.fromNotes')}
                </button>
              )}
            </div>
          </Flyout>
        </div>
      )}
    </div>
  )
}
