import { ArrowLeft, ChevronRight, Copy, FileDown, FileUp, Expand, Grid3x3, History, LayoutTemplate, ImageDown, Keyboard, Lock, Maximize, Minus, Shrink, MoreHorizontal, Plus, Presentation, Redo2, RotateCw, Link2, Star, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { backgroundStyle, effectiveBackground, gridStep, inkVariables } from '../board/background'
import { holdSelection } from '../board/canvas/holdSelection'
import { lockTogether } from '../board/canvas/lockTogether'
import { BackgroundDialog } from '../board/canvas/BackgroundDialog'
import { BranchMenu, rememberChoice } from '../board/canvas/BranchMenu'
import { BUILTIN } from '../board/library/builtin'
import { LibShape } from '../board/library/LibShape'
import { lookOf, type Look } from '../board/library/looks'
import { LibraryPanel, SHAPE_DRAG } from '../board/library/LibraryPanel'
import { SaveShapeDialog } from '../board/library/SaveShapeDialog'
import { LibraryContext, makeLookup, outlineFor, shipped, useExtraPackages, useIconPackages, useInstalled, type Library } from '../board/library/registry'
import type { ShapeDef } from '../board/library/types'
import { ContextBar, type ContextActions } from '../board/canvas/ContextBar'
import { TextBar } from '../board/canvas/TextBar'
import { ExportDialog } from '../board/canvas/ExportDialog'
import { ScenesPanel } from '../board/canvas/ScenesPanel'
import { ItemView } from '../board/canvas/ItemView'
import { BoardZoom, ItemActions, type OpenEditor } from '../board/canvas/PdfPage'
import { Lines } from '../board/canvas/Lines'
import { ShareDialog as GuestLinkDialog } from '../board/canvas/ShareDialog'
import { ShortcutsDialog } from '../board/canvas/ShortcutsDialog'
import { Toolbar, type Tool, type ToolState } from '../board/canvas/Toolbar'
import { useLiveDoc, type LiveDoc } from '../board/canvas/useLiveDoc'
import { VersionsDialog } from '../board/canvas/VersionsDialog'
import { Peers, PeerPointers, personColor } from '../board/canvas/Peers'
import { branchItem, placeBeside, sideToward, type BranchChoice, type Side } from '../board/branch'
import { dragBox, noteBox } from '../board/dragBox'
import { bounds, center, contains, intersects, lineGeometry, normalize, outer, shapePath, toBoard, toScreen, turn, type Point, type Rect } from '../board/geometry'
import { outline } from '../board/ink'
import { drawOrder, frameAround, framesInOrder, waitingInk } from '../board/order'
import { hasWords, lookKey, lookOn, sized, toggled } from '../board/textLook'
import { learnServerClock } from '../board/clock'
import { covered, hidingFrames, mayShow } from '../board/hiding'
import { HiddenCover } from '../board/canvas/HiddenCover'
import { TIMER_SIZE } from '../board/timer'
import { Stage, useStageKeys, useWholeScreen, wholeScreen } from '../board/canvas/Stage'
import { emptyDrag, onlyLocked, pastedByMiddle, stayed, unlocked, wheelZoom } from '../board/gestures'
import { arrange } from '../board/arrange'
import { spreadPdf } from '../board/spread'
import { fitIn } from '../board/grid'
import { snapResize } from '../board/snap'
import type { SpanLook } from '../board/rich'
import { NOTE_COLORS, paint } from '../board/palette'
import { toBoard as boardFromInfo, useBoards } from '../board/store'
import type { Board, Doc, End, InkItem, Item, LineItem, TextLook, View } from '../board/types'
import { ApiError, authApi, boardsApi, mediaApi, type MediaInfo, type Me } from '../api/client'
import { errorText, problemText } from '../lib/errors'
import { useTitle } from '../lib/title'
import { NotFound } from '../components/NotFound'
import { TITLE_MAX } from '../board/types'
import { useAuth } from '../state/auth'
import { Dialog } from '../components/Dialog'
import { Avatar } from '../components/Avatar'
import { BoardMark, SpaceMark } from '../components/Marks'
import { Popover } from '../components/Popover'
import { SaveTemplateDialog } from '../components/Templates'
import { copyText } from '../lib/copy'
import { LinkButton } from '../components/KitExtras'
import { Button } from '../vendor/nexui'
import { immichRequest, loadImmich, useImmich } from '../immich/api'
import { loadPartners, partnersApi, usePartners, type ContactField, type FoundCard, type FoundNote, type Partner } from '../connect/partners'
import { ContactPicker, NotesPicker } from '../board/canvas/PartnerPickers'
import { contactItem, isPartnerItem, loosen, noteItems, outOfReach, refreshed } from '../board/partnerCards'
import { takeAll } from '../immich/take'
import {
  ImmichPicker,
  lostConnection,
  makeImmichApi,
  problemCode,
  problemText as immichProblemText,
  useImmichTexts,
  type ImmichAsset,
  type ImmichForm,
  type ImmichTexts,
} from '../vendor/neximmich'

const uid = () => Math.random().toString(36).slice(2, 10)

/**
 * Switches a look for all the words of every selected note, shape and text, as the first one shows it. Switching off
 * also takes it from the parts that carry it, in the same step. False when nothing selected has words.
 */
function switchLook(doc: LiveDoc, ids: Set<string>, look: SpanLook): boolean {
  const worded = doc.ref.current.items.filter((i) => ids.has(i.id) && hasWords(i))
  const first = worded[0]
  if (!first || !hasWords(first)) return false
  const change = toggled(first, look)
  const clear = lookOn(first, look) ? () => worded.forEach((i) => doc.formatWords(i.id, { [look]: null })) : undefined
  doc.commit((d) => ({ ...d, items: d.items.map((i) => (ids.has(i.id) && hasWords(i) ? { ...i, ...change } : i)) }), clear)
  return true
}

/** The ids given, and every item that shares a group with one of them: a group is picked as one. */
function withGroups(ids: string[], items: Item[]): string[] {
  const groups = new Set(items.filter((i) => i.group && ids.includes(i.id)).map((i) => i.group))
  if (groups.size === 0) return ids
  return [...new Set([...ids, ...items.filter((i) => i.group && groups.has(i.group)).map((i) => i.id)])]
}

/** What lies in a frame: everything whose middle is inside it. Moving the frame moves these along. */
function inFrame(frame: Item, items: Item[]): Item[] {
  return items.filter((i) => i.id !== frame.id && !(i.kind === 'frame' && i.w * i.h >= frame.w * frame.h) && contains(frame, center(i)))
}

/** The drawings that belong to the given PDFs, on every page. */
function notesOn(ids: Set<string>, items: Item[]): string[] {
  return items.filter((i) => i.kind === 'ink' && i.on && ids.has(i.on.item)).map((i) => i.id)
}

/** Outlines without a photo in them (the slots of a mood board), the one under `at` first and the others by how
 * near they are; none at all when `at` is on no empty outline, so a photo dropped elsewhere keeps its own size. */
function emptySlots(items: Item[], at: Point): Item[] {
  const photos = items.filter((i) => i.kind === 'image').map(center)
  const empty = items.filter((i) => i.kind === 'shape' && i.fill === 'none' && !i.locked && i.w > 40 && i.h > 40 && !photos.some((p) => contains(i, p)))
  const first = [...empty].reverse().find((i) => contains(i, at))
  if (!first) return []
  const far = (i: Item) => Math.hypot(center(i).x - center(first).x, center(i).y - center(first).y)
  return [first, ...empty.filter((i) => i !== first).sort((a, b) => far(a) - far(b))]
}

/** Whether the server kept a photo the board shows as a picture (with its size), not a file to open. */
function isPicture(stored: MediaInfo): boolean {
  return ['jpeg', 'png', 'gif', 'webp', 'avif', 'bmp'].includes(stored.kind) && stored.width > 0
}

/** The sentence for what went wrong taking a file from Immich: the module's for its own codes, nexcanvas' for an
 * upload's (no right to change the board, larger than allowed, too many pixels). */
function immichProblem(error: unknown, texts: ImmichTexts, code: string): string {
  const found = problemCode(error) ?? ''
  if (found.startsWith('immich_')) return immichProblemText(texts, error, code)
  return errorText(error instanceof ApiError ? error.code : 'internal_error', error instanceof ApiError ? error.values : {})
}

/** Gives copied items new group ids, so a copy of a group is a group of its own and not part of the first. */
function freshGroups<T extends Item>(copies: T[]): T[] {
  const map = new Map<string, string>()
  return copies.map((c) => {
    if (!c.group) return c
    if (!map.has(c.group)) map.set(c.group, uid())
    return { ...c, group: map.get(c.group) }
  })
}

/**
 * What the wheel means over `target`: `scroll` when something between it and the board scrolls and can still move
 * that way, `end` when such a list is at its end (then nothing moves, the board does not take over), else `board`.
 */
function wheelOver(target: EventTarget | null, board: HTMLElement, deltaY: number): 'scroll' | 'end' | 'board' {
  let end = false
  for (let el = target instanceof Element ? target : null; el && el !== board; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight) continue
    const overflow = getComputedStyle(el).overflowY
    if (overflow !== 'auto' && overflow !== 'scroll') continue
    if (deltaY < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return 'scroll'
    end = true
  }
  return end ? 'end' : 'board'
}

const LONG_PRESS_MS = 500
const MIN_ZOOM = 0.1
const MAX_ZOOM = 4
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

/** A press on something locked, kept until it lets go: if it stays put, these `ids` become the selection. */
type LockedPress = { ids: string[]; at: Point }

type Gesture =
  | { kind: 'pan'; start: Point; view: View; menu?: boolean; locked?: LockedPress }
  | { kind: 'move'; start: Point; ids: string[]; lines: string[]; origin: Doc; moved: boolean; box: Rect }
  | { kind: 'resize'; handle: Handle; start: Point; origin: Doc; box: Rect; ids: string[]; keep: boolean; moved: boolean }
  // `origin` is the picture when the gesture began: where things were. The live picture is changed from it only for
  // what the gesture moves, so a note somebody else adds or edits meanwhile stays as it is.
  | { kind: 'marquee'; start: Point; add: string[]; locked?: LockedPress }
  | { kind: 'create'; tool: 'note' | 'shape' | 'text' | 'frame'; start: Point }
  | { kind: 'rotate'; ids: string[]; middle: Point; from: number; origin: Doc; moved: boolean }
  | { kind: 'draw'; points: number[][] }
  | { kind: 'erase'; hit: boolean }
  | { kind: 'line'; a: End; from?: string; side?: Side; startScreen: Point }
  | { kind: 'end'; line: string; which: 'a' | 'b'; moved: boolean }
  | { kind: 'pinch' }

export function BoardPage() {
  const { id = '' } = useParams()
  const boards = useBoards()
  const known = boards.board(id)
  const { t } = useTranslation()
  // Opened by a link before the overview loaded (or a board from a space just joined): asked for on its own.
  // Kept with the id it belongs to: after going to another board, the one fetched before must never stand in for it.
  const [answer, setAnswer] = useState<{ id: string; board: Board | 'missing' } | null>(null)
  useEffect(() => {
    if (known) return
    let cancelled = false
    boardsApi.read(id).then(
      (info) => !cancelled && setAnswer({ id, board: boardFromInfo(info) }),
      () => !cancelled && setAnswer({ id, board: 'missing' }),
    )
    return () => {
      cancelled = true
    }
  }, [id, known])
  const fetched = answer?.id === id ? answer.board : null
  const board = known ?? (fetched && fetched !== 'missing' ? fetched : undefined)
  // The tab names the board; one that is not there names nothing.
  useTitle(board && !board.deleted ? board.title : null)
  if (!board && fetched !== 'missing') return <main className="nc-board flex-1" />
  if (!board || board.deleted) {
    // In the family's words, with the way to all boards.
    return (
      <main className="nc-scroll min-w-0 flex-1 overflow-y-auto px-4">
        <NotFound text={t('board.missing')} />
      </main>
    )
  }
  return <Editor key={board.id} board={board} />
}

function Editor({ board }: { board: Board }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const boards = useBoards()
  const { me } = useAuth()
  const space = boards.space(board.space)
  const shownName = me?.display_name || me?.name || '?'
  const prefs = { snap: me?.preferences?.snap ?? true, dots: me?.preferences?.dots ?? true, tool_back: me?.preferences?.tool_back ?? true }
  const doc = useLiveDoc(board.id, { name: shownName, color: personColor(me?.color_key ?? me?.name ?? ''), account: me?.id }, board.role === 'read' || space?.role === 'read')
  const readOnly = board.role === 'read' || space?.role === 'read' || doc.status === 'gone'
  const { items, lines } = doc.doc
  // Leaving the board, its card in the list shows what is on it now (the list itself loads again only now and then).
  // Only once the board arrived: before that the document is empty and would wipe the card.
  const leaving = useRef({ board, synced: false, background: doc.background, defs: doc.defs })
  leaving.current = { board, synced: doc.synced, background: doc.background, defs: doc.defs }
  const putInList = boards.put
  const shown = doc.ref
  useEffect(
    () => () => {
      const last = leaving.current
      if (!last.synced) return
      putInList({ ...last.board, items: shown.current.items, lines: shown.current.lines, background: last.background, defs: last.defs, updated: Date.now() })
    },
    // Once per board: the card is put when the board is left.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [board.id],
  )
  const [notice, setNotice] = useState<string | null>(null)
  const [uploads, setUploads] = useState(0)
  /** "Aus Immich" is open, to put what is chosen around this point; offered only while the own Immich is connected. */
  const [immichAt, setImmichAt] = useState<Point | null>(null)
  /** "Kontakt …" or "Aus nexnotes" is open, to put what is chosen around this point (module verbinden). */
  const [partnerAt, setPartnerAt] = useState<{ partner: Partner; at: Point } | null>(null)
  const partners = usePartners()
  const immich = useImmich()
  const immichOn = immich?.state === 'connected'
  const { texts: immichWords, code: immichCode } = useImmichTexts(i18n.language)
  const root = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 1200, h: 800 })
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 })
  const viewRef = useRef(view)
  viewRef.current = view
  const [tools, setTools] = useState<ToolState>({ tool: 'select', shape: 'round', note: 'yellow', pen: 'auto', penSize: 3 })
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [marquee, setMarquee] = useState<Rect | null>(null)
  const [draft, setDraft] = useState<{ ink?: number[][]; rect?: Rect; as?: 'shape' | 'note' | 'frame'; line?: { a: Point; b: Point; target?: string } } | null>(null)
  /** The choice behind a "+": from which item, on which side, where it opened, and where to put the new one when the
   * "+" was dragged there. */
  const [branch, setBranch] = useState<{ from: string; side: Side; screen: Point; place?: Point } | null>(null)
  const closeBranch = useCallback(() => setBranch(null), [])
  /** The last click on a "+": a second one on the same soon after adds the same again, as a double click. */
  const lastPlus = useRef<{ for: string; side: Side; at: number } | null>(null)
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] })
  // While a handle changes the size: the items whose width or height the selection now has.
  const [same, setSame] = useState<Rect[]>([])
  const [share, setShare] = useState(false)
  const [versions, setVersions] = useState(false)
  const [scenes, setScenes] = useState(false)
  /** The frame shown while presenting, as its place in reading order. */
  const [presenting, setPresenting] = useState<number | null>(null)
  const [exporting, setExporting] = useState<'board' | 'selection' | null>(null)
  const [choosingBackground, setChoosingBackground] = useState(false)
  const { installed, reload: reloadPackages } = useInstalled(board.space)
  const icons = useIconPackages()
  /** The packages of 0.13, loaded when the board opens; their shapes on the board draw once they are there. */
  const extra = useExtraPackages()
  /** Packages the account switched off for its own library; what is on the board still draws. */
  const hidden = useMemo(() => new Set(me?.preferences?.library_hidden ?? []), [me])
  const library = useMemo<Library>(
    () => ({
      lookup: makeLookup([...installed, ...icons], doc.defs),
      packages: [...BUILTIN, ...extra, ...installed.filter((p) => p.enabled !== false), ...icons].filter((p) => !hidden.has(p.id)),
      reload: reloadPackages,
    }),
    [installed, icons, extra, hidden, doc.defs, reloadPackages],
  )
  const outlineOf = useMemo(() => outlineFor(library.lookup), [library])
  const { setMe } = useAuth()
  // Folded unless somebody opened it: the basic and the last shapes are in the tools, the board keeps its width.
  const [libraryOpen, setLibraryOpen] = useState(me?.preferences?.library_open ?? false)
  const [librarySheet, setLibrarySheet] = useState(false)
  /** What is selected, on its way into a package as one shape. */
  const [savingShape, setSavingShape] = useState<Item[] | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const favorites = useMemo(() => me?.preferences?.library_favorites ?? [], [me])
  const recent = useMemo(() => me?.preferences?.library_recent ?? [], [me])
  /** The look the library shows its shapes in and new shapes get, chosen by each person (since 0.13). */
  const libraryLook = lookOf(me?.preferences?.library_look)
  /** The account's library preferences, kept with it (open or folded, starred, last taken, the look). */
  const keepLibrary = useCallback(
    (change: { library_open?: boolean; library_favorites?: string[]; library_recent?: string[]; library_look?: Look }) => {
      authApi.preferences(change).then((next) => me && setMe({ ...me, preferences: next } as Me), () => undefined)
    },
    [me, setMe],
  )
  /** Another look for the library: shown at once, then kept with the account. */
  const chooseLook = useCallback(
    (look: Look) => {
      if (me) setMe({ ...me, preferences: { ...me.preferences, library_look: look } } as Me)
      keepLibrary({ library_look: look })
    },
    [me, setMe, keepLibrary],
  )
  /** What a new shape gets of the chosen look (nothing for smooth, as before 0.13). */
  const newLook = useMemo(() => (libraryLook === 'smooth' ? {} : { look: libraryLook }), [libraryLook])
  /** The board's own background, or the account's default where it has none. */
  const bg = effectiveBackground(doc.background, prefs.dots)
  const [keys, setKeys] = useState(false)
  const [asking, setAsking] = useState<'link' | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; at: Point; on: string | null } | null>(null)
  const [title, setTitle] = useState<string | null>(null)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const gesture = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const pinch = useRef<{ dist: number; mid: Point; view: View } | null>(null)
  const press = useRef<{ timer: number; at: Point }>({ timer: 0, at: { x: 0, y: 0 } })
  /** A long press opened the menu: the finger's lifting ends nothing else. */
  const pressed = useRef(false)
  const lastTap = useRef({ time: 0, x: 0, y: 0, handled: 0 })
  /** When the middle button last went down or up on the board: Linux pastes on that button, which is no paste here. */
  const middlePress = useRef(-Infinity)
  // The right button opens the menu itself, on letting go. The browser's `contextmenu` for that press, which Windows
  // sends after letting go and Linux and macOS before, changes nothing then; the key for the menu still opens it.
  const rightPress = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const canvasInput = useRef<HTMLInputElement>(null)
  const lastTold = useRef(0)
  const clipboard = useRef<Doc | null>(null)
  const freshText = useRef<string | null>(null)

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const waiting = useMemo(() => waitingInk(items), [items])
  // Hidden frames: covered for everybody, the one who hid them too (a projector shows that screen to the class). What
  // is covered is not drawn, picked or pointed at. Looking inside is for this screen only and ends with a reload, or
  // when the frame is shown, so hiding it again closes it here as well.
  const role = space?.role ?? board.role
  const hiders = useMemo(() => hidingFrames(items), [items])
  const [peeking, setPeeking] = useState<ReadonlySet<string>>(() => new Set())
  useEffect(() => {
    if ([...peeking].some((id) => !hiders.some((frame) => frame.id === id))) setPeeking(new Set([...peeking].filter((id) => hiders.some((frame) => frame.id === id))))
  }, [hiders, peeking])
  const cover = useMemo(() => covered(items, lines, peeking), [items, lines, peeking])
  const coverRef = useRef(cover)
  coverRef.current = cover
  const shownItems = useMemo(() => (cover.items.size ? items.filter((i) => !cover.items.has(i.id)) : items), [items, cover])
  const shownLines = useMemo(() => (cover.lines.size ? lines.filter((l) => !cover.lines.has(l.id)) : lines), [lines, cover])
  const shownById = useMemo(() => (cover.items.size ? new Map(shownItems.map((i) => [i.id, i])) : byId), [shownItems, byId, cover])
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const selItems = items.filter((i) => selectedSet.has(i.id))
  const selLines = lines.filter((l) => selectedSet.has(l.id))

  // Opening counts as a visit; the overview sorts "recent" by it.
  useEffect(() => {
    void boardsApi.visit(board.id).catch(() => undefined)
  }, [board.id])

  // What this tab does, for the others: what it has selected and where it writes.
  useEffect(() => doc.tell('selection', selected), [doc, selected])
  useEffect(() => doc.tell('editing', editing), [doc, editing])

  // A notice at the bottom goes by itself after a while.
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  // The size of the board area, for fitting and for placing things in the middle.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => observer.disconnect()
  }, [])

  /** Room the shape library takes on the left, kept out of fitting (none on a phone or while presenting). */
  const leftInset = useRef(0)
  const fit = useCallback(
    (rect: Rect | null = bounds(doc.ref.current.items), animate = true, wanted = 90) => {
      const el = root.current
      if (!el) return
      const inset = wanted < 90 ? 0 : leftInset.current
      const w = el.clientWidth - inset
      const h = el.clientHeight
      const pad = w < 640 ? Math.min(wanted, 20) : wanted
      if (!rect) {
        setView({ x: inset + w / 2, y: h / 2, zoom: 1 })
        return
      }
      // Room for the tool bar at the top, except when presenting (a small margin, nothing over the frame). A phone has
      // its tools at the bottom and little room to give away: a narrow margin there.
      const onStage = wanted < 90
      const bar = !onStage && w >= 640 ? 40 : 0
      const zoom = clampZoom(Math.min((w - pad * 2) / Math.max(rect.w, 1), (h - pad * 2 - bar) / Math.max(rect.h, 1), onStage ? MAX_ZOOM : 1.4))
      const next = { zoom, x: inset + w / 2 - (rect.x + rect.w / 2) * zoom, y: h / 2 + bar / 2 - (rect.y + rect.h / 2) * zoom }
      if (!animate) return setView(next)
      const from = viewRef.current
      const start = performance.now()
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / 260)
        const e = 1 - Math.pow(1 - k, 3)
        setView({ x: from.x + (next.x - from.x) * e, y: from.y + (next.y - from.y) * e, zoom: from.zoom + (next.zoom - from.zoom) * e })
        if (k < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    },
    [doc.ref],
  )

  // The whole board in view once it arrived from the server (not before: an empty board would fit to nothing). The
  // picture follows the sync a frame later, so its items are waited for; a board that stays empty is fitted anyway.
  const fitted = useRef(false)
  const arrived = doc.doc.items.length > 0
  useEffect(() => {
    if (!doc.synced || fitted.current) return
    if (arrived) {
      fitted.current = true
      fit(undefined, false)
      return
    }
    const timer = window.setTimeout(() => {
      if (fitted.current) return
      fitted.current = true
      fit(undefined, false)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [doc.synced, arrived, fit])

  const local = useCallback((e: { clientX: number; clientY: number }): Point => {
    const r = root.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }, [])

  const zoomAt = useCallback((screen: Point, factor: number) => {
    setView((v) => {
      const zoom = clampZoom(v.zoom * factor)
      const k = zoom / v.zoom
      return { zoom, x: screen.x - (screen.x - v.x) * k, y: screen.y - (screen.y - v.y) * k }
    })
  }, [])

  // Wheel: pan, with Ctrl (and trackpad pinch) zoom around the pointer. Not passive, so the page does not scroll.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      // Over something on the board that scrolls itself (the shape library, a menu, a dialog), the wheel is its own.
      const over = e.ctrlKey || e.metaKey ? 'board' : wheelOver(e.target, el, e.deltaY)
      if (over === 'scroll') return
      e.preventDefault()
      if (over === 'end') return
      if (e.ctrlKey || e.metaKey) zoomAt(local(e), wheelZoom(e.deltaY))
      else setView((v) => ({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) }))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [local, zoomAt])

  const itemAt = useCallback(
    (p: Point, skip?: string): string | undefined => {
      const list = doc.ref.current.items
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i]
        if (it.id === skip || it.kind === 'ink') continue
        if (contains(it, p)) return it.id
      }
      return undefined
    },
    [doc.ref],
  )

  const setTool = useCallback((tool: Tool) => {
    setTools((s) => ({ ...s, tool }))
    setEditing(null)
  }, [])

  const middle = useCallback((): Point => toBoard({ x: size.w / 2, y: size.h / 2 }, viewRef.current), [size])

  const add = useCallback(
    (item: Item, edit = false) => {
      doc.commit((d) => ({ ...d, items: [...d.items, item] }))
      setSelected([item.id])
      if (edit) {
        setEditing(item.id)
        freshText.current = item.id
      }
    },
    [doc],
  )

  /** A frame around what is selected, named like one drawn with the tool, and selected. */
  const frameSelection = useCallback(
    (ids: string[]) => {
      const box = frameAround(doc.ref.current.items.filter((i) => ids.includes(i.id)))
      if (!box) return
      const number = doc.ref.current.items.filter((i) => i.kind === 'frame').length + 1
      add({ id: uid(), kind: 'frame', ...box, title: t('frames.numbered', { n: number }), color: '#ff8a70' })
    },
    [doc, add, t],
  )

  /** A timer of five minutes in the middle of the view, named right away. */
  const addTimer = useCallback(() => {
    const p = middle()
    add({ id: uid(), kind: 'timer', x: p.x - TIMER_SIZE.w / 2, y: p.y - TIMER_SIZE.h / 2, ...TIMER_SIZE, title: '', duration: 300 }, true)
  }, [middle, add])

  // Timers count on the server's clock, so they end at the same moment for everybody.
  useEffect(() => {
    void learnServerClock()
  }, [])

  /** A shape of a package goes on the board: at its own size around `at`, or into `box`; carried along when it is not
   * a shipped one, so everybody sees it. */
  const placeShape = useCallback(
    (key: string, at: Point, box?: Rect) => {
      const def = library.lookup(key)
      if (!def) return
      const w = def.w ?? def.vw
      const h = def.h ?? def.vh
      const r = box ?? { x: at.x - w / 2, y: at.y - h / 2, w, h }
      if (def.native) {
        // One of the board's own shapes: the same as drawn with the toolbar.
        add({ id: uid(), kind: 'shape', ...r, shape: def.native, fill: def.fill ?? '#60a5fa', stroke: 'none', text: '', ...newLook })
      } else {
        if (!shipped(key)) doc.addDefs({ [key]: def })
        add({ id: uid(), kind: 'shape', ...r, shape: 'rect', lib: key, fill: def.fill ?? '#60a5fa', stroke: 'none', text: def.word ?? '', ...newLook })
      }
      keepLibrary({ library_recent: [key, ...recent.filter((k) => k !== key)].slice(0, 12) })
    },
    [library, doc, add, keepLibrary, recent, newLook],
  )
  /** A shape taken in the library: one of the board's own becomes the toolbar's shape, any other the package's. */
  const pickShape = useCallback(
    (key: string) => {
      const native = library.lookup(key)?.native
      setTools((s) => (native ? { ...s, tool: 'shape', shape: native, lib: undefined } : { ...s, tool: 'shape', lib: key }))
    },
    [library],
  )
  const activeShape = tools.tool === 'shape' ? (tools.lib ?? `basic/${tools.shape}`) : undefined
  /** The shapes of the library taken last, one click away in the tools (the basic nine are there anyway). */
  const recentShapes = useMemo(
    () => recent.map((key) => ({ key, def: library.lookup(key) })).filter((e): e is { key: string; def: ShapeDef } => !!e.def && !e.def.native).slice(0, 6),
    [recent, library],
  )

  /** Adds what was chosen at the "+": beside `from` on `side` (or at `place`), joined to it by a line, ready to write in.
   * `like` is the item whose kind "the same" repeats, when that is not `from` (a sibling repeats the selected item). */
  const grow = useCallback(
    (from: string, side: Side, choice: BranchChoice, place?: Point, like?: Item) => {
      const d = doc.ref.current
      const src = d.items.find((i) => i.id === from)
      if (!src) return
      const made = branchItem(like ?? src, choice, tools.note)
      const others = d.items.filter((i) => i.kind !== 'ink' && i.kind !== 'frame').map(outer)
      const at = place ? { x: place.x - made.w / 2, y: place.y - made.h / 2 } : placeBeside(outer(src), side, made, others)
      const item = { ...made, x: at.x, y: at.y } as Item
      const line: LineItem = { id: uid(), kind: 'line', a: { item: src.id, x: 0, y: 0 }, b: { item: item.id, x: 0, y: 0 }, color: 'auto', width: 2, arrow: 'end', curve: true }
      doc.commit((dd) => ({ items: [...dd.items, item], lines: [...dd.lines, line] }))
      rememberChoice(choice)
      // A click on a "+" after this one starts afresh: it asks again instead of counting as a double click.
      lastPlus.current = null
      setBranch(null)
      setSelected([item.id])
      setEditing(item.id)
      freshText.current = null
    },
    [doc, tools.note],
  )

  const removeIds = useCallback(
    (ids: string[]) => {
      // What is locked stays, whatever else went with it into the selection.
      const gone = new Set(unlocked(ids, doc.ref.current.items))
      if (!gone.size) return
      for (const id of notesOn(gone, doc.ref.current.items)) gone.add(id)
      doc.commit((d) => ({
        items: d.items.filter((i) => !gone.has(i.id)),
        lines: d.lines.filter((l) => !gone.has(l.id) && !(l.a.item && gone.has(l.a.item)) && !(l.b.item && gone.has(l.b.item))),
      }))
      setSelected([])
    },
    [doc],
  )

  const duplicate = useCallback(
    (ids: string[], offset = 24) => {
      const d = doc.ref.current
      const map = new Map<string, string>()
      const copies = d.items.filter((i) => ids.includes(i.id)).map((i) => {
        const id = uid()
        map.set(i.id, id)
        return { ...i, id, x: i.x + offset, y: i.y + offset, locked: false }
      })
      const regrouped = freshGroups(copies)
      const lineCopies = d.lines
        .filter((l) => (l.a.item ? map.has(l.a.item) : false) && (l.b.item ? map.has(l.b.item) : false))
        .map((l) => ({ ...l, id: uid(), a: { ...l.a, item: map.get(l.a.item!) }, b: { ...l.b, item: map.get(l.b.item!) } }))
      doc.commit((x) => ({ items: [...x.items, ...regrouped], lines: [...x.lines, ...lineCopies] }))
      setSelected([...regrouped.map((c) => c.id), ...lineCopies.map((l) => l.id)])
    },
    [doc],
  )

  /** Two or more items become one group (groups among them melt into it); lines are never part of one. */
  const group = useCallback(
    (ids: string[]) => {
      const chosen = new Set(ids)
      if (doc.ref.current.items.filter((i) => chosen.has(i.id)).length < 2) return
      const id = uid()
      doc.commit((d) => ({ ...d, items: d.items.map((i) => (chosen.has(i.id) ? { ...i, group: id } : i)) }))
    },
    [doc],
  )

  const ungroup = useCallback(
    (ids: string[]) => {
      const chosen = new Set(ids)
      doc.commit((d) => ({ ...d, items: d.items.map((i) => (chosen.has(i.id) && i.group ? { ...i, group: undefined } : i)) }))
    },
    [doc],
  )

  /** A photo or file the server keeps (an upload, or one taken from Immich) as an item on the board: into an empty
   * outline (`slot`, a mood board's), into the middle of a cell of a grid (`cell`, several at once), or around `spot`. */
  const placeStored = useCallback(
    (stored: MediaInfo, where: { slot?: Item; cell?: Rect; spot: Point }) => {
      const { slot, cell, spot } = where
      if (isPicture(stored)) {
        const scale = Math.min(1, 420 / Math.max(stored.width, stored.height))
        const w = Math.max(60, stored.width * scale)
        const h = Math.max(60, stored.height * scale)
        const preview = stored.width > 1600 || stored.height > 1600
        const box = cell ? fitIn(cell, w, h) : { x: spot.x - w / 2, y: spot.y - h / 2, w, h }
        if (slot) add({ id: uid(), kind: 'image', x: slot.x + 6, y: slot.y + 6, w: slot.w - 12, h: slot.h - 12, media: stored.id, preview, ...(slot.rot ? { rot: slot.rot } : {}) })
        else add({ id: uid(), kind: 'image', ...box, media: stored.id, preview })
      } else {
        const ext = stored.kind === 'file' ? (stored.name.split('.').pop() ?? 'file').toLowerCase().slice(0, 5) : stored.kind
        const kb = stored.size / 1024
        const sizeLabel = kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`
        const pdf = stored.kind === 'pdf'
        const w = pdf ? 300 : 190
        const h = pdf ? 400 : 230
        const box = cell ? fitIn(cell, w, h) : { x: spot.x - 95, y: spot.y - 115, w, h }
        add({ id: uid(), kind: 'file', ...box, media: stored.id, name: stored.name, ext, sizeLabel, pages: stored.pages || undefined, page: pdf ? 1 : undefined })
      }
      if (stored.removed.includes('location') || stored.removed.includes('device')) setNotice(t('media.cleaned'))
      if (stored.removed.includes('unchecked')) setNotice(t('media.unchecked'))
    },
    [add, t],
  )

  /** Photos and files go to the server first; the board gets an item that names them by id. */
  const addFiles = useCallback(
    (files: File[], at: Point) => {
      // Photos dropped on an empty outline (a mood board's slots) fill it, and the next ones the nearest empty ones.
      const slots = emptySlots(doc.ref.current.items, at)
      let slotFor = 0
      files.forEach(async (file, n) => {
        const spot = { x: at.x + n * 30, y: at.y + n * 30 }
        const likelyPicture = file.type.startsWith('image/')
        const slot = likelyPicture ? slots[slotFor] : undefined
        if (slot) slotFor++
        setUploads((count) => count + 1)
        try {
          const stored = await mediaApi.upload(board.space, file, file.name || 'file')
          placeStored(stored, { slot: isPicture(stored) ? slot : undefined, spot })
        } catch (error) {
          const code = error instanceof ApiError ? error.code : 'internal_error'
          setNotice(errorText(code, error instanceof ApiError ? error.values : {}))
        } finally {
          setUploads((count) => count - 1)
        }
      })
    },
    [board.space, doc.ref, placeStored],
  )

  /** What was chosen in "Aus Immich", taken one after the other (the server fetches each and keeps it as an upload)
   * and put on the board as an upload is: one alone as a dropped photo (into an empty outline under `at`, too),
   * several in a grid around `at`. When nothing came, the dialog stays and says why; when some did, it closes and the
   * board says what went wrong with the rest. */
  const takeFromImmich = useCallback(
    async (assets: ImmichAsset[], form: ImmichForm, at: Point) => {
      const slot = emptySlots(doc.ref.current.items, at)[0]
      const taking = makeImmichApi(immichRequest)
      const { placed, failed } = await takeAll(
        assets,
        at,
        async (asset) => {
          setUploads((count) => count + 1)
          try {
            return await taking.take<MediaInfo>(asset.id, form, { board_id: board.id })
          } finally {
            setUploads((count) => count - 1)
          }
        },
        (stored, where) => placeStored(stored, { ...where, slot: where.slot && isPicture(stored) ? slot : undefined }),
        slot !== undefined,
      )
      if (failed === null) return
      if (lostConnection(failed)) void loadImmich(true)
      if (!placed) throw failed
      setNotice(immichProblem(failed, immichWords, immichCode))
    },
    [board.id, doc.ref, placeStored, immichWords, immichCode],
  )

  /** A contact from nexfolk with the fields chosen, as a card around `at` (its photo a file of the space). */
  const takeContact = useCallback(
    async (card: FoundCard, fields: ContactField[], at: Point) => {
      const taken = await partnersApi.takeCard(card.id, board.id, fields)
      add(contactItem(taken, at, uid(), Date.now()))
    },
    [board.id, add],
  )

  /** Notes from nexnotes, as they are now, side by side around `at`, and all of them selected. */
  const takeNotes = useCallback(
    async (notes: FoundNote[], at: Point) => {
      const taken = await partnersApi.takeNotes(notes.map((note) => note.id), board.id)
      // In the order chosen; one gone in between is left out.
      const order = new Map(notes.map((note, n) => [note.id, n]))
      const made = noteItems([...taken.notes].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)), at, uid, Date.now())
      if (!made.length) return
      doc.commit((d) => ({ ...d, items: [...d.items, ...made] }))
      setSelected(made.map((item) => item.id))
    },
    [board.id, doc],
  )

  /** F1, N2: the selected cards of one partner read again over this person's connection; a card gone there or a
   * partner out of reach keeps what it showed and says so. */
  const refreshCards = useCallback(
    async (ids: string[]) => {
      const cards = doc.ref.current.items.filter((item) => ids.includes(item.id)).filter(isPartnerItem)
      const partner = cards[0]?.origin.partner
      if (!partner || cards.some((card) => card.origin.partner !== partner)) return
      const theirs = [...new Set(cards.map((card) => card.origin.id))]
      const now = Date.now()
      try {
        const found: Record<string, unknown> =
          partner === 'nexfolk'
            ? (await partnersApi.refreshCards(board.id, cards.flatMap((card) => (card.kind === 'contact' ? [{ id: card.origin.id, fields: card.fields, tag: card.origin.tag ?? null }] : [])))).found
            : (await partnersApi.refreshNotes(board.id, theirs)).found
        doc.commit((d) => ({
          ...d,
          items: d.items.map((item) => (ids.includes(item.id) && isPartnerItem(item) ? refreshed(item, (found[item.origin.id] ?? null) as never, now) : item)),
        }))
        setNotice(t('partners.refreshed'))
      } catch (error) {
        if (error instanceof ApiError && error.code === 'partner_unreachable') {
          doc.commit((d) => ({ ...d, items: d.items.map((item) => (ids.includes(item.id) && isPartnerItem(item) ? outOfReach(item) : item)) }))
        }
        if (error instanceof ApiError && error.code === 'partner_not_connected') void loadPartners(true)
        setNotice(error instanceof ApiError ? errorText(error.code, error.values) : errorText('internal_error'))
      }
    },
    [board.id, doc, t],
  )

  /** A JSON Canvas from nexlore, Obsidian or another nexcanvas, onto the middle of what is in view. */
  const importCanvas = async (file: File) => {
    setUploads((count) => count + 1)
    try {
      const result = await boardsApi.importCanvas(board.id, file, middle())
      let text = t('canvasFile.imported', { count: result.items })
      if (result.missing.length) text += ' ' + t('canvasFile.missing', { count: result.missing.length })
      setNotice(text)
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'internal_error'
      setNotice(errorText(code, error instanceof ApiError ? error.values : {}))
    } finally {
      setUploads((count) => count - 1)
    }
  }

  const addLink = useCallback(
    (url: string, at: Point) => {
      let site = url
      let path = ''
      try {
        const u = new URL(/^https?:/i.test(url) ? url : 'https://' + url)
        site = u.hostname
        path = decodeURIComponent(u.pathname).replace(/[-_/]+/g, ' ').trim()
        url = u.toString()
      } catch {
        // Then the words stay as they were typed.
      }
      let hue = 0
      for (const ch of site) hue = (hue * 31 + ch.charCodeAt(0)) % 360
      add({ id: uid(), kind: 'link', x: at.x - 115, y: at.y - 95, w: 230, h: 190, url, site, title: path ? path.charAt(0).toUpperCase() + path.slice(1) : site, hue })
    },
    [add],
  )

  // ---------- pointer ----------

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (menu) setMenu(null)
    const target = e.target as HTMLElement
    if (target.closest('[data-ui]') || presenting !== null) return
    holdSelection()
    const s = local(e)
    pointers.current.set(e.pointerId, s)
    root.current?.setPointerCapture(e.pointerId)
    clearTimeout(press.current.timer)
    if (e.pointerType === 'touch' && pointers.current.size === 1) {
      const at = { clientX: e.clientX, clientY: e.clientY }
      press.current = {
        at: s,
        timer: window.setTimeout(() => {
          // Held still: whatever the finger began (a move, a pan) gives way to the menu.
          gesture.current = null
          setDraft(null)
          setMarquee(null)
          pressed.current = true
          menuAt(at)
        }, LONG_PRESS_MS),
      }
    }

    // Two fingers: zoom and pan, whatever was going on.
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: viewRef.current }
      gesture.current = { kind: 'pinch' }
      setDraft(null)
      setMarquee(null)
      return
    }
    // Dragged, the right button moves the board with any tool. Let go where it began, it opens the menu.
    if (e.button === 2) {
      rightPress.current = true
      gesture.current = { kind: 'pan', start: s, view: viewRef.current, menu: true }
      return
    }
    const p = toBoard(s, viewRef.current)
    const tool = tools.tool

    if (e.button === 1) middlePress.current = e.timeStamp
    if (e.button === 1 || tool === 'hand' || spaceHeld) {
      gesture.current = { kind: 'pan', start: s, view: viewRef.current }
      return
    }
    if (editing) setEditing(null)
    if (readOnly) {
      gesture.current = { kind: 'pan', start: s, view: viewRef.current }
      return
    }

    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset
    if (handle?.handle === 'resize') {
      const own = selItems.filter((i) => !i.locked).map((i) => i.id)
      // A PDF's notes grow and shrink with it.
      const ids = [...own, ...notesOn(new Set(own), doc.ref.current.items).filter((id) => !own.includes(id))]
      const box = bounds(selItems.filter((i) => !i.locked))
      if (box && ids.length) {
        const keep = e.shiftKey || selItems.some((i) => i.kind === 'image' || i.kind === 'ink' || (i.kind === 'shape' && !!i.lib && !!library.lookup(i.lib)?.keep)) || ids.length > 1
        gesture.current = { kind: 'resize', handle: handle.dir as Handle, start: p, origin: doc.ref.current, box, ids, keep: keep && (handle.dir?.length ?? 0) === 2, moved: false }
      }
      return
    }
    if (handle?.handle === 'rotate') {
      const turning = selItems.filter((i) => !i.locked && i.kind !== 'frame')
      const box = bounds(turning)
      if (box && turning.length) {
        const middle = turning.length === 1 ? center(turning[0]) : center(box)
        gesture.current = { kind: 'rotate', ids: turning.map((i) => i.id), middle, from: Math.atan2(p.y - middle.y, p.x - middle.x), origin: doc.ref.current, moved: false }
      }
      return
    }
    if (handle?.handle === 'connect') {
      gesture.current = { kind: 'line', a: { item: handle.for, x: p.x, y: p.y }, from: handle.for, side: handle.side as Side, startScreen: s }
      return
    }
    if (handle?.handle === 'end') {
      doc.checkpoint()
      gesture.current = { kind: 'end', line: handle.line!, which: handle.which as 'a' | 'b', moved: false }
      return
    }

    const itemId = target.closest<HTMLElement>('[data-item]')?.dataset.item
    const lineId = target.closest<SVGElement>('[data-line]')?.dataset.line

    if (tool === 'select') {
      const hit = itemId ?? lineId
      const dragOnBoard = (locked?: LockedPress) => {
        gesture.current = emptyDrag(e.pointerType) === 'marquee' ? { kind: 'marquee', start: p, add: e.shiftKey ? selected : [], locked } : { kind: 'pan', start: s, view: viewRef.current, locked }
      }
      if (hit) {
        const all = doc.ref.current.items
        const picked = withGroups([hit], all)
        let next = selected
        if (e.shiftKey) next = selectedSet.has(hit) ? selected.filter((x) => !picked.includes(x)) : [...new Set([...selected, ...picked])]
        else if (!selectedSet.has(hit)) next = picked
        // Nothing here to take hold of: a drag goes on as on the empty board, say over a locked PDF that fills the
        // screen, and a click still selects it, for unlocking.
        if (onlyLocked(next.includes(hit) ? next : picked, all)) {
          dragOnBoard({ ids: next, at: s })
          return
        }
        setSelected(next)
        const chosen = new Set(next)
        // A frame takes along what lies in it, and the free ends of lines in it.
        const frames = all.filter((i) => chosen.has(i.id) && i.kind === 'frame' && !i.locked)
        for (const frame of frames) for (const inside of inFrame(frame, all)) chosen.add(inside.id)
        for (const id of notesOn(chosen, all)) chosen.add(id)
        const movable = all.filter((i) => chosen.has(i.id) && !i.locked)
        const freeLines = doc.ref.current.lines
          .filter((l) => chosen.has(l.id) || frames.some((f) => (!l.a.item && contains(f, l.a)) || (!l.b.item && contains(f, l.b))))
          .map((l) => l.id)
        const box = bounds(movable) ?? { x: p.x, y: p.y, w: 0, h: 0 }
        gesture.current = { kind: 'move', start: p, ids: movable.map((i) => i.id), lines: freeLines, origin: doc.ref.current, moved: false, box }
      } else {
        if (!e.shiftKey) setSelected([])
        dragOnBoard()
      }
      return
    }
    if (tool === 'note' || tool === 'shape' || tool === 'text' || tool === 'frame') {
      gesture.current = { kind: 'create', tool, start: p }
      return
    }
    if (tool === 'pen' || tool === 'marker') {
      const pts = [[p.x, p.y, e.pressure || 0.5]]
      gesture.current = { kind: 'draw', points: pts }
      setDraft({ ink: pts })
      return
    }
    if (tool === 'eraser') {
      gesture.current = { kind: 'erase', hit: false }
      erase(target)
      return
    }
    if (tool === 'line') {
      const on = itemAt(p)
      gesture.current = { kind: 'line', a: { item: on, x: p.x, y: p.y }, from: on, startScreen: s }
    }
  }

  const erase = (target: Element | null) => {
    const g = gesture.current
    if (!g || g.kind !== 'erase') return
    const id = (target as HTMLElement | null)?.closest<HTMLElement>('[data-item]')?.dataset.item
    const item = id ? doc.ref.current.items.find((i) => i.id === id) : undefined
    if (item?.kind === 'ink') {
      if (!g.hit) doc.checkpoint()
      g.hit = true
      doc.live((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }))
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = local(e)
    if (press.current.timer && Math.hypot(s.x - press.current.at.x, s.y - press.current.at.y) > 8) clearTimeout(press.current.timer)
    // The others see this pointer, a few times a second at most.
    // eslint-disable-next-line react-hooks/purity -- an event handler, not part of drawing
    const now = performance.now()
    if (now - lastTold.current > 50) {
      lastTold.current = now
      doc.tell('pointer', toBoard(s, viewRef.current))
    }
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, s)
    const g = gesture.current
    if (!g) return
    const v = viewRef.current
    const p = toBoard(s, v)

    switch (g.kind) {
      case 'pinch': {
        if (pointers.current.size < 2 || !pinch.current) return
        const [a, b] = [...pointers.current.values()]
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        const start = pinch.current
        const zoom = clampZoom(start.view.zoom * (dist / start.dist))
        const anchor = toBoard(start.mid, start.view)
        setView({ zoom, x: mid.x - anchor.x * zoom, y: mid.y - anchor.y * zoom })
        return
      }
      case 'pan':
        setView({ ...g.view, x: g.view.x + s.x - g.start.x, y: g.view.y + s.y - g.start.y })
        return
      case 'move': {
        let dx = p.x - g.start.x
        let dy = p.y - g.start.y
        if (!g.moved && Math.hypot(dx * v.zoom, dy * v.zoom) < 3) return
        if (!g.moved) {
          doc.checkpoint()
          g.moved = true
        }
        // Snap the edges and middles of what moves to those of the other items, unless Alt is held.
        const gx: number[] = []
        const gy: number[] = []
        if ((prefs.snap !== e.altKey) && g.ids.length) {
          const tol = 6 / v.zoom
          const moving = { x: g.box.x + dx, y: g.box.y + dy, w: g.box.w, h: g.box.h }
          const others = g.origin.items.filter((i) => !g.ids.includes(i.id) && i.kind !== 'ink')
          let bestX: number | null = null
          let bestY: number | null = null
          for (const o of others) {
            for (const ox of [o.x, o.x + o.w / 2, o.x + o.w]) {
              for (const mx of [moving.x, moving.x + moving.w / 2, moving.x + moving.w]) {
                const d = ox - mx
                if (Math.abs(d) < tol && (bestX === null || Math.abs(d) < Math.abs(bestX))) {
                  bestX = d
                  gx.length = 0
                  gx.push(ox)
                }
              }
            }
            for (const oy of [o.y, o.y + o.h / 2, o.y + o.h]) {
              for (const my of [moving.y, moving.y + moving.h / 2, moving.y + moving.h]) {
                const d = oy - my
                if (Math.abs(d) < tol && (bestY === null || Math.abs(d) < Math.abs(bestY))) {
                  bestY = d
                  gy.length = 0
                  gy.push(oy)
                }
              }
            }
          }
          if (bestX !== null) dx += bestX
          if (bestY !== null) dy += bestY
          // Nothing near to line up with: the corner of what moves goes onto the board's grid, as on squared paper.
          const grid = gridStep(bg.pattern)
          if (bestX === null && grid.x) dx = Math.round((g.box.x + dx) / grid.x) * grid.x - g.box.x
          if (bestY === null && grid.y) dy = Math.round((g.box.y + dy) / grid.y) * grid.y - g.box.y
        }
        setGuides({ x: gx, y: gy })
        const ids = new Set(g.ids)
        const lineIds = new Set(g.lines)
        const startItems = new Map(g.origin.items.map((i) => [i.id, i]))
        const startLines = new Map(g.origin.lines.map((l) => [l.id, l]))
        doc.live((d) => ({
          items: d.items.map((i) => {
            const from = ids.has(i.id) ? startItems.get(i.id) : undefined
            return from ? { ...i, x: from.x + dx, y: from.y + dy } : i
          }),
          lines: d.lines.map((l) => {
            const from = lineIds.has(l.id) ? startLines.get(l.id) : undefined
            return from ? { ...l, a: l.a.item ? l.a : { x: from.a.x + dx, y: from.a.y + dy }, b: l.b.item ? l.b : { x: from.b.x + dx, y: from.b.y + dy } } : l
          }),
        }))
        return
      }
      case 'rotate': {
        let delta = ((Math.atan2(p.y - g.middle.y, p.x - g.middle.x) - g.from) * 180) / Math.PI
        if (!g.moved) {
          if (Math.abs(delta) < 1) return
          doc.checkpoint()
          g.moved = true
        }
        const startItems = new Map(g.origin.items.map((i) => [i.id, i]))
        const first = startItems.get(g.ids[0])
        // Shift turns in steps of 15 degrees; near a right angle it settles there by itself.
        const settle = (deg: number) => {
          if (e.shiftKey) return Math.round(deg / 15) * 15
          const right = Math.round(deg / 90) * 90
          return Math.abs(deg - right) < 4 ? right : deg
        }
        if (first) delta = settle((first.rot ?? 0) + delta) - (first.rot ?? 0)
        const ids = new Set(g.ids)
        doc.live((d) => ({
          ...d,
          items: d.items.map((i) => {
            const from = ids.has(i.id) ? startItems.get(i.id) : undefined
            if (!from) return i
            const c = turn(center(from), g.middle, delta)
            const rot = Math.round((((((from.rot ?? 0) + delta) % 360) + 540) % 360 - 180) * 10) / 10
            return { ...i, x: c.x - from.w / 2, y: c.y - from.h / 2, rot: rot || undefined }
          }),
        }))
        return
      }
      case 'resize': {
        const { box, handle } = g
        // One turned item: the handles turn with it, so the pointer is taken into the item's own upright frame.
        const lone = g.ids.length === 1 ? g.origin.items.find((i) => i.id === g.ids[0]) : undefined
        if (lone?.rot) {
          const c0 = center(lone)
          const q = turn(p, c0, -lone.rot)
          let x1 = lone.x
          let y1 = lone.y
          let x2 = lone.x + lone.w
          let y2 = lone.y + lone.h
          if (handle.includes('w')) x1 = Math.min(q.x, x2 - 16)
          if (handle.includes('e')) x2 = Math.max(q.x, x1 + 16)
          if (handle.includes('n')) y1 = Math.min(q.y, y2 - 16)
          if (handle.includes('s')) y2 = Math.max(q.y, y1 + 16)
          if (g.keep || e.shiftKey) {
            const k = Math.max((x2 - x1) / lone.w, (y2 - y1) / lone.h)
            if (handle.includes('w')) x1 = x2 - lone.w * k
            else x2 = x1 + lone.w * k
            if (handle.includes('n')) y1 = y2 - lone.h * k
            else y2 = y1 + lone.h * k
          }
          if (!g.moved) {
            doc.checkpoint()
            g.moved = true
          }
          // The far corner stays where it is on the board: the new middle, turned back out of the upright frame.
          const c1 = turn({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, c0, lone.rot)
          const w = x2 - x1
          const h = y2 - y1
          doc.live((d) => ({ ...d, items: d.items.map((i) => (i.id === lone.id ? { ...i, x: c1.x - w / 2, y: c1.y - h / 2, w, h } : i)) }))
          return
        }
        let x1 = box.x
        let y1 = box.y
        let x2 = box.x + box.w
        let y2 = box.y + box.h
        if (handle.includes('w')) x1 = Math.min(p.x, x2 - 16)
        if (handle.includes('e')) x2 = Math.max(p.x, x1 + 16)
        if (handle.includes('n')) y1 = Math.min(p.y, y2 - 16)
        if (handle.includes('s')) y2 = Math.max(p.y, y1 + 16)
        if (g.keep || e.shiftKey) {
          const k = Math.max((x2 - x1) / box.w, (y2 - y1) / box.h)
          const w = box.w * k
          const h = box.h * k
          if (handle.includes('w')) x1 = x2 - w
          else x2 = x1 + w
          if (handle.includes('n')) y1 = y2 - h
          else y2 = y1 + h
        }
        // Snap the edges the handle moves to the edges, middles and sizes of the other items, unless Alt is held.
        if (prefs.snap !== e.altKey && g.ids.length) {
          const others = g.origin.items.filter((i) => !g.ids.includes(i.id) && i.kind !== 'ink')
          const snapped = snapResize({ x1, y1, x2, y2 }, handle, box, others, 6 / v.zoom, gridStep(bg.pattern), g.keep || e.shiftKey)
          x1 = snapped.x1
          y1 = snapped.y1
          x2 = snapped.x2
          y2 = snapped.y2
          setGuides({ x: snapped.gx, y: snapped.gy })
          setSame(snapped.same)
        } else {
          setGuides({ x: [], y: [] })
          setSame([])
        }
        if (!g.moved) {
          doc.checkpoint()
          g.moved = true
        }
        const sx = (x2 - x1) / box.w
        const sy = (y2 - y1) / box.h
        const ids = new Set(g.ids)
        const startItems = new Map(g.origin.items.map((i) => [i.id, i]))
        doc.live((d) => ({
          ...d,
          items: d.items.map((i) => {
            const from = ids.has(i.id) ? startItems.get(i.id) : undefined
            return from ? { ...i, x: x1 + (from.x - box.x) * sx, y: y1 + (from.y - box.y) * sy, w: Math.max(12, from.w * sx), h: Math.max(12, from.h * sy) } : i
          }),
        }))
        return
      }
      case 'marquee': {
        const r = normalize(g.start, p)
        setMarquee(r)
        // A frame only when the rectangle holds all of it: a rectangle drawn inside a frame picks what is in there.
        // Never what is locked: writing on a locked page is picked without the page.
        const inside = unlocked(
          withGroups(
            doc.ref.current.items.filter((i) => !waiting.has(i.id) && !coverRef.current.items.has(i.id)).filter((i) => (i.kind === 'frame' ? contains(r, i) && contains(r, { x: i.x + i.w, y: i.y + i.h }) : intersects(outer(i), r))).map((i) => i.id),
            doc.ref.current.items,
          ),
          doc.ref.current.items,
        )
        const linesIn = doc.ref.current.lines
          .filter((l) => {
            const geo = lineGeometry(l, byId, outlineOf)
            return contains(r, geo.a) && contains(r, geo.b)
          })
          .map((l) => l.id)
        setSelected([...new Set([...g.add, ...inside, ...linesIn])])
        return
      }
      case 'create': {
        const def = g.tool === 'shape' && tools.lib ? library.lookup(tools.lib) : undefined
        const ratio = def ? (def.w ?? def.vw) / (def.h ?? def.vh) : 1
        if (g.tool !== 'text') setDraft({ rect: dragBox(g.start, p, e.shiftKey || !!def?.keep, e.altKey, ratio), as: g.tool })
        return
      }
      case 'draw': {
        const last = g.points[g.points.length - 1]
        if (Math.hypot(p.x - last[0], p.y - last[1]) * v.zoom < 1.5) return
        g.points.push([p.x, p.y, e.pressure || 0.5])
        setDraft({ ink: [...g.points] })
        return
      }
      case 'erase':
        erase(document.elementFromPoint(e.clientX, e.clientY))
        return
      case 'line': {
        const target = itemAt(p, g.from)
        const a = g.a.item ? center(byId.get(g.a.item)!) : g.a
        setDraft({ line: { a, b: target ? center(byId.get(target)!) : p, target } })
        return
      }
      case 'end': {
        g.moved = true
        const target = itemAt(p)
        doc.live((d) => ({ ...d, lines: d.lines.map((l) => (l.id === g.line ? { ...l, [g.which]: { item: target, x: p.x, y: p.y } } : l)) }))
        return
      }
    }
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button === 1) middlePress.current = e.timeStamp
    pointers.current.delete(e.pointerId)
    clearTimeout(press.current.timer)
    press.current.timer = 0
    if (pressed.current) {
      pressed.current = false
      return
    }
    const g = gesture.current
    // Two taps of a finger close together: what a double click does with a mouse.
    if (e.pointerType === 'touch' && e.type === 'pointerup' && (g?.kind === 'pan' || (g?.kind === 'move' && !g.moved))) {
      const s = local(e)
      const before = lastTap.current
      const now = e.timeStamp
      const still = g.kind === 'move' || Math.hypot(s.x - g.start.x, s.y - g.start.y) < 10
      if (still && now - before.time < 350 && Math.hypot(s.x - before.x, s.y - before.y) < 30) {
        gesture.current = null
        lastTap.current = { time: 0, x: 0, y: 0, handled: 0 }
        openAt(e)
        lastTap.current.handled = now
        return
      }
      if (still) lastTap.current = { ...before, time: now, x: s.x, y: s.y }
    }
    if (g?.kind === 'pinch') {
      if (pointers.current.size === 0) {
        gesture.current = null
        pinch.current = null
      }
      return
    }
    gesture.current = null
    setGuides({ x: [], y: [] })
    setSame([])
    if (!g) return
    const s = local(e)
    const p = toBoard(s, viewRef.current)

    if (g.kind === 'pan' && g.menu && e.type === 'pointerup' && stayed(g.start, s)) menuAt(e)
    if ((g.kind === 'pan' || g.kind === 'marquee') && g.locked && stayed(g.locked.at, s)) setSelected(g.locked.ids)

    switch (g.kind) {
      case 'marquee':
        setMarquee(null)
        return
      case 'create': {
        const def = g.tool === 'shape' && tools.lib ? library.lookup(tools.lib) : undefined
        const drag = dragBox(g.start, p, e.shiftKey || !!def?.keep, e.altKey, def ? (def.w ?? def.vw) / (def.h ?? def.vh) : 1)
        const dragged = drag.w * viewRef.current.zoom > 8 && drag.h * viewRef.current.zoom > 8
        if (g.tool === 'note') {
          add({ id: uid(), kind: 'note', ...noteBox(g.start, p, e.shiftKey, e.altKey, viewRef.current.zoom), color: tools.note, text: '' }, true)
        } else if (g.tool === 'frame') {
          const r = dragged ? drag : { x: p.x - 320, y: p.y - 200, w: 640, h: 400 }
          const number = doc.ref.current.items.filter((i) => i.kind === 'frame').length + 1
          add({ id: uid(), kind: 'frame', ...r, title: t('frames.numbered', { n: number }), color: '#ff8a70' })
        } else if (g.tool === 'text') {
          add({ id: uid(), kind: 'text', x: p.x, y: p.y - 14, w: dragged ? drag.w : 280, h: 30, text: '', size: 'm', color: 'auto' }, true)
        } else if (def && tools.lib) {
          placeShape(tools.lib, p, dragged ? drag : undefined)
        } else {
          const r = dragged ? drag : { x: p.x - 80, y: p.y - 60, w: 160, h: 120 }
          add({ id: uid(), kind: 'shape', ...r, shape: tools.shape, fill: '#60a5fa', stroke: 'none', text: '', ...newLook })
        }
        setDraft(null)
        // Back to Select (unless the account keeps the tool), but keep the new note or text open for writing.
        if (prefs.tool_back || g.tool === 'note' || g.tool === 'text') setTools((t) => ({ ...t, tool: 'select' }))
        return
      }
      case 'draw': {
        setDraft(null)
        if (g.points.length < 2) g.points.push([g.points[0][0] + 0.5, g.points[0][1] + 0.5, 0.5])
        const marker = tools.tool === 'marker'
        const sizePx = marker ? tools.penSize * 4 : tools.penSize
        const pad = sizePx * 1.5
        const xs = g.points.map((q) => q[0])
        const ys = g.points.map((q) => q[1])
        const x = Math.min(...xs) - pad
        const y = Math.min(...ys) - pad
        const w = Math.max(...xs) - x + pad
        const h = Math.max(...ys) - y + pad
        const ink: InkItem = { id: uid(), kind: 'ink', x, y, w, h, ow: w, oh: h, points: g.points.map((q) => [q[0] - x, q[1] - y, q[2]]), color: tools.pen, size: sizePx, marker }
        // Drawn on a PDF: it belongs to the page showing, and turns away with it.
        const middleOf = { x: x + w / 2, y: y + h / 2 }
        const pdf = [...doc.ref.current.items].reverse().find((i) => i.kind === 'file' && i.ext === 'pdf' && contains(i, middleOf))
        if (pdf?.kind === 'file') ink.on = { item: pdf.id, page: pdf.page ?? 1 }
        doc.commit((d) => ({ ...d, items: [...d.items, ink] }))
        return
      }
      case 'line': {
        setDraft(null)
        const moved = Math.hypot(s.x - g.startScreen.x, s.y - g.startScreen.y)
        // A click on a "+" asks what to add there, as Freeform's quick shapes; Alt, or a second click on the same "+"
        // right after, adds the same again at once.
        if (moved < 4 && g.from && g.side) {
          const now = e.timeStamp
          const last = lastPlus.current
          if (e.altKey || (last && last.for === g.from && last.side === g.side && now - last.at < 450)) {
            lastPlus.current = null
            grow(g.from, g.side, { kind: 'same' })
            return
          }
          lastPlus.current = { for: g.from, side: g.side, at: now }
          setBranch({ from: g.from, side: g.side, screen: s })
          return
        }
        if (moved < 8) return
        const target = itemAt(p, g.from)
        // A "+" dragged onto the empty board: what goes there is asked, and it lands where the pointer let go.
        if (!target && g.from && g.side) {
          setBranch({ from: g.from, side: g.side, screen: s, place: p })
          return
        }
        const line: LineItem = { id: uid(), kind: 'line', a: g.a, b: { item: target, x: p.x, y: p.y }, color: 'auto', width: 2, arrow: 'end', curve: !!(g.a.item && target) }
        doc.commit((d) => ({ ...d, lines: [...d.lines, line] }))
        setSelected([line.id])
        if (tools.tool === 'line' && prefs.tool_back) setTools((t) => ({ ...t, tool: 'select' }))
        return
      }
      case 'end':
        if (!g.moved) doc.forget()
        return
    }
  }

  /** What lies under the pointer. Not `event.target`: while the board holds the pointer (it captures it to follow a
   * drag), clicks and double-clicks name the board itself as their target. */
  const under = (e: { clientX: number; clientY: number }): HTMLElement => {
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      if (el instanceof HTMLElement || el instanceof SVGElement) {
        if (el.closest('[data-ui]') || el.closest('[data-handle]') || el.closest('[data-item]') || el.closest('[data-line]')) return el as HTMLElement
      }
    }
    return root.current as HTMLElement
  }

  const menuAt = (e: { clientX: number; clientY: number }) => {
    const hit = under(e)
    if (hit.closest('[data-ui]')) return
    const s = local(e)
    const on = hit.closest<HTMLElement>('[data-item]')?.dataset.item ?? null
    if (on && !selectedSet.has(on)) setSelected(withGroups([on], doc.ref.current.items))
    setMenu({ x: s.x, y: s.y, at: toBoard(s, viewRef.current), on })
  }

  // A finger's double tap was handled on its own already; the browser may send a double click after it.
  const onDoubleClick = (e: React.MouseEvent) => {
    if (e.timeStamp - lastTap.current.handled > 600) openAt(e)
  }

  /** What a double click does where it happens: write into a note, shape, text or frame name, open a link, or start
   * a text on the empty board. */
  const openAt = (e: { clientX: number; clientY: number }) => {
    if (readOnly) return
    const target = under(e)
    // A double click on a handle (the "+" adds the same again) is not one on the board.
    if (target.closest('[data-ui]') || target.closest('[data-handle]')) return
    const id = target.closest<HTMLElement>('[data-item]')?.dataset.item
    const item = id ? byId.get(id) : undefined
    if ((item?.kind === 'frame' || item?.kind === 'timer') && !item.locked && !readOnly) {
      setSelected([item.id])
      setEditing(item.id)
      freshText.current = null
      return
    }
    if (item && (item.kind === 'note' || item.kind === 'shape' || item.kind === 'text') && !item.locked) {
      setSelected([item.id])
      setEditing(item.id)
      freshText.current = null
      return
    }
    if (item?.kind === 'link') {
      window.open(item.url, '_blank', 'noopener')
      return
    }
    if (item?.kind === 'notecard') {
      // N3: a card from nexnotes is not written here; the bar offers "In nexnotes bearbeiten" and "Lösen".
      setSelected([item.id])
      setNotice(t('partners.notWritable'))
      return
    }
    if (!item && tools.tool === 'select') {
      const p = toBoard(local(e), viewRef.current)
      add({ id: uid(), kind: 'text', x: p.x, y: p.y - 14, w: 280, h: 30, text: '', size: 'm', color: 'auto' }, true)
    }
  }

  // The editor someone writes in, for the bar above it.
  const [editor, setEditor] = useState<OpenEditor | null>(null)
  const { commit, live: liveChange, words, undo: undoStep, redo: redoStep } = doc
  const itemActions = useMemo(
    () => ({
      patch: (id: string, change: Partial<Item>) =>
        commit((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? ({ ...i, ...change } as Item) : i)) })),
      readOnly,
      words: (id: string) => (readOnly ? null : words(id)),
      // While writing: no step of its own, it goes with the formatting that follows it.
      setBase: (id: string, change: Partial<TextLook>) =>
        liveChange((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? ({ ...i, ...change } as Item) : i)) })),
      setEditor,
      undo: undoStep,
      redo: redoStep,
    }),
    [commit, liveChange, words, undoStep, redoStep, readOnly],
  )
  const onMeasure = useCallback((id: string, h: number) => doc.quiet((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, h } : i)) })), [doc])

  // Writing starts a step in the history.
  const startText = useRef<string | null>(null)
  useEffect(() => {
    if (editing && startText.current !== editing) {
      if (freshText.current !== editing) doc.checkpoint()
      startText.current = editing
    }
    if (!editing) startText.current = null
  }, [editing, doc])

  // A text left without words goes again, however it was left: Esc, a click on the board or another tool. Here and not
  // in the editor, which is gone before it could tell when a click on the board ends the writing.
  const lastEditing = useRef<string | null>(null)
  useEffect(() => {
    const left = lastEditing.current
    lastEditing.current = editing
    if (!left || left === editing) return
    const item = doc.ref.current.items.find((i) => i.id === left)
    if (item?.kind !== 'text' || item.text.trim()) return
    doc.live((d) => ({ ...d, items: d.items.filter((i) => i.id !== left), lines: d.lines.filter((l) => l.a.item !== left && l.b.item !== left) }))
    setSelected((ids) => ids.filter((id) => id !== left))
  }, [editing, doc])

  const onDone = useCallback(() => setEditing(null), [])

  // ---------- keys, paste, drop ----------

  useEffect(() => {
    const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || share || keys || asking || exporting || versions || choosingBackground || immichAt || partnerAt || presenting !== null) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (e.key === ' ' && !e.repeat) {
        setSpaceHeld(true)
        e.preventDefault()
        return
      }
      if (mod && k === 'z') {
        e.preventDefault()
        if (e.shiftKey) doc.redo()
        else doc.undo()
        return
      }
      if (mod && k === 'y') {
        e.preventDefault()
        doc.redo()
        return
      }
      if (mod && k === 'a') {
        e.preventDefault()
        const hidden = coverRef.current
        setSelected([...doc.ref.current.items.filter((i) => !waiting.has(i.id) && !hidden.items.has(i.id)).map((i) => i.id), ...doc.ref.current.lines.filter((l) => !hidden.lines.has(l.id)).map((l) => l.id)])
        return
      }
      if (mod && k === 'd') {
        e.preventDefault()
        if (selected.length && !readOnly) duplicate(selected)
        return
      }
      if (mod && k === 'g') {
        e.preventDefault()
        if (readOnly || !selected.length) return
        if (e.shiftKey) ungroup(selected)
        else group(selected)
        return
      }
      const look = lookKey(e)
      if (look && selected.length && !readOnly && switchLook(doc, new Set(selected), look)) {
        e.preventDefault()
        return
      }
      if (mod && k === 'c') {
        const ids = new Set(selected)
        const d = doc.ref.current
        clipboard.current = { items: d.items.filter((i) => ids.has(i.id)), lines: d.lines.filter((l) => ids.has(l.id) || (l.a.item && ids.has(l.a.item) && l.b.item && ids.has(l.b.item))) }
        void copyText('nexcanvas:' + JSON.stringify(clipboard.current)).catch(() => undefined)
        return
      }
      if (mod && (e.key === '0' || k === '0')) {
        e.preventDefault()
        setView((v) => ({ zoom: 1, x: size.w / 2 - ((size.w / 2 - v.x) / v.zoom) * 1, y: size.h / 2 - ((size.h / 2 - v.y) / v.zoom) * 1 }))
        return
      }
      if (mod) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length && !readOnly) {
        e.preventDefault()
        removeIds(selected)
        return
      }
      if (e.key === 'Escape') {
        setSelected([])
        setTool('select')
        return
      }
      if (e.key === 'Tab' && selected.length === 1 && !readOnly) {
        const item = byId.get(selected[0])
        if (item && (item.kind === 'note' || item.kind === 'shape' || item.kind === 'text')) {
          e.preventDefault()
          const into = doc.ref.current.lines.find((l) => l.b.item === item.id && l.a.item && byId.has(l.a.item))
          const parent = into?.a.item ? byId.get(into.a.item) : undefined
          if (e.shiftKey && parent) grow(parent.id, sideToward(outer(parent), outer(item)), { kind: 'same' }, undefined, item)
          else grow(item.id, parent ? sideToward(outer(parent), outer(item)) : 'right', { kind: 'same' })
          return
        }
      }
      if (e.key === 'Enter' && selected.length === 1) {
        const item = byId.get(selected[0])
        if (item && (item.kind === 'note' || item.kind === 'shape' || item.kind === 'text') && !readOnly) {
          e.preventDefault()
          setEditing(item.id)
          freshText.current = null
        }
        return
      }
      if (e.key.startsWith('Arrow') && selected.length && !readOnly) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        const ids = new Set(selected)
        doc.commit((d) => ({ ...d, items: d.items.map((i) => (ids.has(i.id) && !i.locked ? { ...i, x: i.x + dx, y: i.y + dy } : i)) }))
        return
      }
      if (e.key === '+' || e.key === '=') return zoomAt({ x: size.w / 2, y: size.h / 2 }, 1.2)
      if (e.key === '-') return zoomAt({ x: size.w / 2, y: size.h / 2 }, 1 / 1.2)
      if (e.key === '!' || (e.shiftKey && e.code === 'Digit1')) return fit()
      if (e.key === '?') return setKeys(true)
      const tool: Record<string, Tool> = { v: 'select', h: 'hand', n: 'note', s: 'shape', t: 'text', p: 'pen', m: 'marker', e: 'eraser', l: 'line', f: 'frame' }
      if (tool[k] && !e.shiftKey && !e.altKey) {
        if (readOnly && tool[k] !== 'select' && tool[k] !== 'hand') return
        setTool(tool[k])
      }
      if (k === 'i' && !readOnly) fileInput.current?.click()
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') setSpaceHeld(false)
    }
    const paste = (e: ClipboardEvent) => {
      if (typing(e.target) || readOnly || share || asking || exporting || immichAt || partnerAt || presenting !== null) return
      // A paste right after the middle button is the button's own (Linux), not one somebody asked for.
      if (pastedByMiddle(e.timeStamp, middlePress.current)) {
        e.preventDefault()
        return
      }
      const data = e.clipboardData
      if (!data) return
      const files = [...data.files]
      if (files.length) {
        e.preventDefault()
        addFiles(files, middle())
        return
      }
      const text = data.getData('text/plain')
      if (!text) return
      e.preventDefault()
      if (text.startsWith('nexcanvas:')) {
        try {
          const copied = JSON.parse(text.slice(10)) as Doc
          const box = bounds(copied.items)
          const m = middle()
          const dx = box ? m.x - (box.x + box.w / 2) : 0
          const dy = box ? m.y - (box.y + box.h / 2) : 0
          const map = new Map<string, string>()
          const fresh = freshGroups(
            copied.items.map((i) => {
              const id = uid()
              map.set(i.id, id)
              return { ...i, id, x: i.x + dx, y: i.y + dy }
            }),
          )
          const freshLines = copied.lines.map((l) => ({
            ...l,
            id: uid(),
            a: l.a.item ? { ...l.a, item: map.get(l.a.item) } : { x: l.a.x + dx, y: l.a.y + dy },
            b: l.b.item ? { ...l.b, item: map.get(l.b.item) } : { x: l.b.x + dx, y: l.b.y + dy },
          }))
          doc.commit((d) => ({ items: [...d.items, ...fresh], lines: [...d.lines, ...freshLines] }))
          setSelected([...fresh.map((i) => i.id), ...freshLines.map((l) => l.id)])
        } catch {
          // Not ours after all.
        }
        return
      }
      const m = middle()
      if (/^https?:\/\/\S+$/i.test(text.trim())) addLink(text.trim(), m)
      else add({ id: uid(), kind: 'note', x: m.x - 90, y: m.y - 90, w: 180, h: 180, color: tools.note, text: text.slice(0, 2000) })
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('paste', paste)
    }
  }, [selected, byId, doc, duplicate, removeIds, setTool, zoomAt, size, fit, readOnly, share, keys, asking, middle, addFiles, addLink, add, tools.note, group, ungroup, presenting, exporting, versions, waiting, grow, choosingBackground, immichAt, partnerAt])

  // ---------- context actions ----------

  const actions: ContextActions = {
    change: (fn) => {
      const ids = new Set(selected)
      doc.commit((d) => ({
        items: d.items.map((i) => (ids.has(i.id) ? (fn(i) as Item) : i)),
        lines: d.lines.map((l) => (ids.has(l.id) ? (fn(l) as LineItem) : l)),
      }))
    },
    duplicate: () => duplicate(selected),
    remove: () => removeIds(selected),
    front: () => doc.commit((d) => ({ ...d, items: [...d.items.filter((i) => !selectedSet.has(i.id)), ...d.items.filter((i) => selectedSet.has(i.id))] })),
    back: () => doc.commit((d) => ({ ...d, items: [...d.items.filter((i) => selectedSet.has(i.id)), ...d.items.filter((i) => !selectedSet.has(i.id))] })),
    lock: (locked) => doc.commit((d) => ({ ...d, items: lockTogether(d.items, selectedSet, locked, uid) })),
    group: () => group(selected),
    ungroup: () => ungroup(selected),
    exportSelection: () => setExporting('selection'),
    hide: (hidden) =>
      doc.commit((d) => ({
        ...d,
        items: d.items.map((i) => (selectedSet.has(i.id) && i.kind === 'frame' ? { ...i, hidden: hidden || undefined, hiddenBy: hidden ? me?.id : undefined } : i)),
      })),
    mayReveal: (frame) => mayShow(frame, me?.id, role),
    arrange: (how) => {
      const moves = arrange(doc.ref.current.items, selectedSet, how)
      if (!moves.size) return
      doc.commit((d) => ({
        ...d,
        items: d.items.map((i) => {
          const move = moves.get(i.id)
          return move ? { ...i, x: i.x + move.dx, y: i.y + move.dy } : i
        }),
      }))
    },
    look: (look) => {
      switchLook(doc, selectedSet, look)
    },
    size: (size) => {
      const worded = doc.ref.current.items.filter((i) => selectedSet.has(i.id) && hasWords(i))
      doc.commit(
        (d) => ({ ...d, items: d.items.map((i) => (selectedSet.has(i.id) && hasWords(i) ? { ...i, ...sized(i, size) } : i)) }),
        () => worded.forEach((i) => doc.formatWords(i.id, { size: null })),
      )
    },
    textColor: (color) => {
      const texts = doc.ref.current.items.filter((i) => selectedSet.has(i.id) && i.kind === 'text')
      doc.commit(
        (d) => ({ ...d, items: d.items.map((i) => (selectedSet.has(i.id) && i.kind === 'text' ? { ...i, color } : i)) }),
        () => texts.forEach((i) => doc.formatWords(i.id, { color: null })),
      )
    },
    spread: () => {
      const [id] = selected
      const next = id ? spreadPdf(doc.ref.current.items, id, uid) : null
      if (next) doc.commit((d) => ({ ...d, items: next }))
    },
    refreshCards: () => void refreshCards(selected),
    mayRefresh: (partner) => partners[partner],
    loosen: () => doc.commit((d) => ({ ...d, items: d.items.map((i) => (selectedSet.has(i.id) && i.kind === 'notecard' ? loosen(i) : i)) })),
  }

  // ---------- frames: the list, and presenting them one after the other ----------

  const frames = useMemo(() => framesInOrder(items), [items])
  const showFrame = useCallback((frame: Rect, pad = 90) => fit(frame, true, pad), [fit])

  useEffect(() => {
    if (presenting === null) return
    const frame = frames[presenting]
    if (!frame) {
      setPresenting(null)
      return
    }
    setSelected([])
    setEditing(null)
    showFrame(frame, 16)
  }, [presenting, frames, showFrame, size])

  const go = useCallback((next: number | null) => setPresenting(next), [])
  const [fullScreen, toggleFullScreen] = useWholeScreen()
  useStageKeys(presenting, frames.length, go)

  // Presenting fills the screen where the browser allows it; leaving full screen ends presenting.
  const present = (from: number) => {
    setScenes(false)
    setPresenting(from)
    wholeScreen()
  }

  // ---------- drawing the overlay ----------

  const selBox = bounds(selItems)
  const screenBox = selBox ? { ...toScreen(selBox, view), w: selBox.w * view.zoom, h: selBox.h * view.zoom } : null
  // The box drawn around the selection: one turned item gets its own box, turned with it; else the upright box.
  const turned = selItems.length === 1 && selItems[0].rot ? selItems[0] : null
  const selOutline = turned
    ? { x: turned.x * view.zoom + view.x, y: turned.y * view.zoom + view.y, w: turned.w * view.zoom, h: turned.h * view.zoom, rot: turned.rot ?? 0 }
    : screenBox
      ? { ...screenBox, rot: 0 }
      : null
  const singleLine = selLines.length === 1 && selItems.length === 0 ? selLines[0] : null
  const lineGeo = singleLine ? lineGeometry(singleLine, byId, outlineOf) : null
  // The note, shape or text someone writes in: the bar for its words sits above it.
  const writing = editing ? byId.get(editing) : undefined
  const written = writing && hasWords(writing) ? writing : null
  const barAt = (() => {
    if (editing || gesture.current?.kind === 'move' || gesture.current?.kind === 'rotate' || readOnly || presenting !== null) return null
    if (screenBox) return { x: screenBox.x + screenBox.w / 2, y: Math.max(64, screenBox.y - 14) }
    if (lineGeo) {
      const a = toScreen(lineGeo.a, view)
      const b = toScreen(lineGeo.b, view)
      return { x: (a.x + b.x) / 2, y: Math.max(64, Math.min(a.y, b.y) - 18) }
    }
    return null
  })()
  const single = selItems.length === 1 && !selItems[0].locked ? selItems[0] : null
  const allLocked = selItems.length > 0 && selItems.every((i) => i.locked)
  const cursor = spaceHeld || tools.tool === 'hand' ? 'grab' : tools.tool === 'select' ? 'default' : tools.tool === 'eraser' ? 'cell' : 'crosshair'
  const zoomPct = Math.round(view.zoom * 100)
  const phone = size.w < 640
  // The tools stand on the left, the open library beside them.
  leftInset.current = !phone && !readOnly ? (libraryOpen ? 362 : 66) : 0

  return (
    <div className="relative flex min-w-0 flex-1 flex-col">
      {doc.status === 'gone' && <BoardClosed code={doc.closed} spaceId={space?.id ?? null} />}
      {/* The head of the board, floating over it as two small bars so the board keeps the whole height: way back, place,
          star on the left; who is here, share, more and the account on the right. */}
      <div className={'pointer-events-none absolute inset-x-3 top-3 z-30 flex items-start justify-between gap-2 ' + (presenting !== null ? 'hidden' : '')}>
        <div className="nc-float pointer-events-auto flex min-w-0 items-center gap-1.5 py-1 pr-2.5 pl-1" data-testid="board-head">
        <Link to={space ? `/?space=${space.id}` : '/'} className="rounded-full p-1.5 text-mist-500 hover:bg-ink-850 hover:text-mist-100" aria-label={t('board.back')} title={t('board.back')}>
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label={t('board.place')}>
          <Link to={`/?space=${board.space}`} className="hidden shrink-0 items-center gap-1.5 text-mist-500 hover:text-mist-100 sm:flex" data-testid="board-head-space">
            <SpaceMark space={space} size={13} />
            {space?.name}
          </Link>
          <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-mist-600 sm:block" />
          <BoardMark board={board} size={14} />
          {title === null ? (
            <button type="button" onClick={() => !readOnly && setTitle(board.title)} className="truncate rounded px-1 font-semibold text-mist-100 hover:bg-ink-850" title={readOnly ? undefined : t('board.rename')}>
              {board.title}
            </button>
          ) : (
            <input
              autoFocus
              value={title}
              maxLength={TITLE_MAX}
              aria-label={t('board.name')}
              onChange={(e) => setTitle(e.target.value)}
              onFocus={(e) => e.target.select()}
              onBlur={() => {
                const wanted = title.trim()
                if (!wanted || wanted === board.title) return setTitle(null)
                // A refusal says why and keeps what was typed in the field.
                boards.patch(board.id, { title: wanted }).then(
                  () => setTitle(null),
                  (error) => setNotice(problemText(error)),
                )
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                if (e.key === 'Escape') setTitle(null)
              }}
              className="nc-field w-56 py-1"
            />
          )}
        </nav>
        <button type="button" onClick={() => boards.patch(board.id, { favorite: !board.favorite })} aria-pressed={board.favorite} aria-label={board.favorite ? t('board.unfavorite') : t('board.favorite')} title={board.favorite ? t('board.unfavorite') : t('board.favorite')} className="rounded-full p-1.5 text-mist-500 hover:bg-ink-850 hover:text-mist-100">
          <Star className={'h-4 w-4 ' + (board.favorite ? 'fill-accent-500 text-accent-500' : '')} />
        </button>
        <span className={'items-center gap-1.5 text-xs ' + (doc.status === 'live' && !readOnly ? 'hidden sm:inline-flex ' : 'inline-flex ') + (doc.status === 'live' ? 'text-mist-600' : 'text-warn-500')} role="status">
          <span className={'h-1.5 w-1.5 rounded-full ' + (doc.status === 'live' ? 'bg-ok-500' : 'bg-warn-500')} />
          {doc.status === 'gone' ? t('board.gone') : doc.status === 'offline' ? t('board.offline') : !doc.synced ? t('board.connecting') : readOnly ? t('board.readOnly') : t('board.live')}
        </span>
        {uploads > 0 && <span className="hidden text-xs text-mist-500 sm:inline">{t('media.uploading', { count: uploads })}</span>}
        </div>
        <div className="nc-float pointer-events-auto flex shrink-0 items-center gap-2 py-1 pr-1 pl-2">
          <Peers peers={doc.peers} />
          <Popover label={t('common.more')} className="rounded-full p-1.5 text-mist-500 hover:bg-ink-850 hover:text-mist-100" button={<MoreHorizontal className="h-4 w-4" />}>
            {(close) => (
              <>
                <button type="button" role="menuitem" className="nc-menu-item" disabled={readOnly} onClick={() => { close(); void boards.duplicate(board.id, t('board.copyOf', { title: board.title })).then((id) => navigate(`/b/${id}`), () => undefined) }}>
                  <Copy className="h-4 w-4 text-mist-500" />
                  {t('board.duplicate')}
                </button>
                {/* No "Share" in the head since 0.13.0 (as nexnotes): the space is shared from its menu, the board's own
                    page for people without an account is its link for guests. */}
                {space?.role === 'manage' && (
                  <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); setShare(true) }} data-testid="board-guest-link">
                    <Link2 className="h-4 w-4 text-mist-500" />
                    {t('places.guest')}
                  </button>
                )}
                <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); setExporting('board') }}>
                  <ImageDown className="h-4 w-4 text-mist-500" />
                  {t('export.title')}
                </button>
                <a role="menuitem" className="nc-menu-item" href={boardsApi.exportUrl(board.id)} download onClick={() => close()}>
                  <FileDown className="h-4 w-4 text-mist-500" />
                  {t('canvasFile.export')}
                </a>
                <button type="button" role="menuitem" className="nc-menu-item" disabled={readOnly} onClick={() => { close(); canvasInput.current?.click() }}>
                  <FileUp className="h-4 w-4 text-mist-500" />
                  {t('canvasFile.import')}
                </button>
                {(space?.role === 'manage' || me?.role === 'operator') && (
                  <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); setSavingTemplate(true) }}>
                    <LayoutTemplate className="h-4 w-4 text-mist-500" />
                    {t('templates.save.title')}
                  </button>
                )}
                <button type="button" role="menuitem" className="nc-menu-item" disabled={readOnly} onClick={() => { close(); setChoosingBackground(true) }}>
                  <Grid3x3 className="h-4 w-4 text-mist-500" />
                  {t('background.title')}
                </button>
                <div className="my-1 h-px bg-ink-700" />
                <button type="button" role="menuitem" className="nc-menu-item" disabled={frames.length === 0} title={frames.length === 0 ? t('frames.none') : undefined} onClick={() => { close(); present(0) }}>
                  <Presentation className="h-4 w-4 text-mist-500" />
                  {t('frames.present')}
                </button>
                <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); setVersions(true) }}>
                  <History className="h-4 w-4 text-mist-500" />
                  {t('board.versions')}
                </button>
                <button type="button" role="menuitem" className="nc-menu-item" onClick={() => { close(); setKeys(true) }}>
                  <Keyboard className="h-4 w-4 text-mist-500" />
                  {t('keys.title')}
                </button>
                <div className="my-1 h-px bg-ink-700" />
                <button type="button" role="menuitem" className="nc-menu-item text-bad-500" disabled={readOnly} onClick={() => { close(); boards.trash(board.id); navigate('/') }}>
                  <Trash2 className="h-4 w-4" />
                  {t('board.trash')}
                </button>
              </>
            )}
          </Popover>
          {/* The own account, as the row at the foot of the sidebar: the way to the settings (sign out, light or dark,
              language, about), no menu of its own. */}
          {me && (
            <Link
              to="/settings"
              aria-label={`${me.display_name || me.name} · ${t('settings.title')}`}
              title={`${me.display_name || me.name} · ${t('settings.title')}`}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-ink-700 hover:border-accent-500"
              data-testid="board-account"
            >
              <Avatar person={me} className="pointer-events-none h-full w-full text-sm" />
            </Link>
          )}
        </div>
      </div>

      <div
        ref={root}
        className={'nc-board min-h-0 flex-1 touch-none overflow-hidden outline-none ' + (presenting !== null ? 'fixed inset-0 z-40' : 'relative')}
        style={{ ...backgroundStyle(bg, view), cursor }}
        data-pattern={bg.pattern}
        data-color={bg.color}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => doc.tell('pointer', null)}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => {
          e.preventDefault()
          if (rightPress.current) rightPress.current = false
          else menuAt(e)
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (readOnly) return
          const files = [...e.dataTransfer.files]
          const p = toBoard(local(e), viewRef.current)
          const shape = e.dataTransfer.getData(SHAPE_DRAG)
          if (shape) {
            placeShape(shape, p)
            return
          }
          if (files.length) addFiles(files, p)
          else {
            const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')
            if (url && /^https?:/i.test(url)) addLink(url, p)
          }
        }}
        data-testid="board"
      >
        <LibraryContext.Provider value={library}>
        <ItemActions.Provider value={itemActions}>
        <BoardZoom.Provider value={view.zoom}>
        <div ref={world} className="absolute top-0 left-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`, ['--zoom' as string]: view.zoom, ...inkVariables(bg) }}>
          {/* Frames lie under what is in them and over what they were drawn onto, whatever was made first. */}
          {drawOrder(shownItems, waiting).map((item) => (
            <ItemView key={item.id} item={item} editing={editing === item.id} onDone={onDone} onMeasure={onMeasure} />
          ))}
          <Lines lines={shownLines} items={items} selected={selectedSet} />
          {hiders.filter((frame) => !cover.items.has(frame.id)).map((frame) => (
            <HiddenCover
              key={frame.id}
              frame={frame}
              peeking={peeking.has(frame.id)}
              mayShow={!readOnly && mayShow(frame, me?.id, role)}
              onShow={() => itemActions.patch(frame.id, { hidden: undefined, hiddenBy: undefined })}
              onPeek={(open) => setPeeking((now) => (open ? new Set([...now, frame.id]) : new Set([...now].filter((id) => id !== frame.id))))}
            />
          ))}
          {draft?.ink && (
            <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1}>
              <path d={outline(draft.ink, tools.tool === 'marker' ? tools.penSize * 4 : tools.penSize, tools.tool === 'marker', false)} fill={paint(tools.pen)} opacity={tools.tool === 'marker' ? 0.42 : 1} />
            </svg>
          )}
          {draft?.rect && draft.as === 'shape' && tools.lib && library.lookup(tools.lib) && (
            <div className="pointer-events-none absolute opacity-70" style={{ left: draft.rect.x, top: draft.rect.y, width: draft.rect.w, height: draft.rect.h }} data-testid="draft" data-draft={tools.lib}>
              <LibShape def={library.lookup(tools.lib)!} w={Math.max(1, draft.rect.w)} h={Math.max(1, draft.rect.h)} colors={{ fill: library.lookup(tools.lib)!.fill ?? '#60a5fa', line: 'none' }} interactive={false} look={libraryLook} skey={tools.lib} />
            </div>
          )}
          {draft?.rect && draft.as === 'shape' && !(tools.lib && library.lookup(tools.lib)) && (
            <svg className="pointer-events-none absolute overflow-visible" style={{ left: draft.rect.x, top: draft.rect.y }} width={Math.max(1, draft.rect.w)} height={Math.max(1, draft.rect.h)} data-testid="draft" data-draft={tools.shape}>
              <path d={shapePath(tools.shape, Math.max(1, draft.rect.w), Math.max(1, draft.rect.h))} fill="#60a5fa" fillOpacity={0.5} stroke="var(--color-accent-500)" strokeWidth={1.5 / view.zoom} />
            </svg>
          )}
          {draft?.rect && draft.as === 'note' && (
            <div className="pointer-events-none absolute rounded-[3px] opacity-70 shadow-lg shadow-black/30" style={{ left: draft.rect.x, top: draft.rect.y, width: draft.rect.w, height: draft.rect.h, background: NOTE_COLORS[tools.note] }} data-testid="draft" data-draft="note" />
          )}
          {draft?.rect && draft.as === 'frame' && (
            <div className="pointer-events-none absolute rounded-xl border-2 border-accent-500/70 bg-ink-850/40" style={{ left: draft.rect.x, top: draft.rect.y, width: draft.rect.w, height: draft.rect.h }} data-testid="draft" data-draft="frame" />
          )}
          {draft?.line && (
            <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1}>
              <path d={`M${draft.line.a.x} ${draft.line.a.y}L${draft.line.b.x} ${draft.line.b.y}`} stroke="var(--color-accent-500)" strokeWidth={2 / view.zoom} strokeDasharray={`${6 / view.zoom} ${4 / view.zoom}`} />
              {draft.line.target && byId.get(draft.line.target) && (() => {
                const it = byId.get(draft.line.target)!
                return <rect x={it.x - 6} y={it.y - 6} width={it.w + 12} height={it.h + 12} rx={10} fill="none" stroke="var(--color-accent-500)" strokeWidth={2 / view.zoom} />
              })()}
            </svg>
          )}
        </div>

        <PeerPointers peers={doc.peers} view={view} items={shownById} />

        {!readOnly && presenting === null && !phone && (
          <LibraryPanel
            open={libraryOpen}
            onClose={() => {
              setLibraryOpen(false)
              keepLibrary({ library_open: false })
            }}
            active={activeShape}
            onPick={pickShape}
            favorites={favorites}
            recent={recent}
            onFavorite={(key, on) => keepLibrary({ library_favorites: on ? [...favorites.filter((k) => k !== key), key] : favorites.filter((k) => k !== key) })}
            look={libraryLook}
            onLook={chooseLook}
            space={board.space}
          />
        )}
        {!readOnly && librarySheet && phone && (
          <LibraryPanel
            sheet
            open
            onClose={() => setLibrarySheet(false)}
            active={activeShape}
            onPick={(key) => {
              pickShape(key)
              setLibrarySheet(false)
            }}
            favorites={favorites}
            recent={recent}
            onFavorite={(key, on) => keepLibrary({ library_favorites: on ? [...favorites.filter((k) => k !== key), key] : favorites.filter((k) => k !== key) })}
            look={libraryLook}
            onLook={chooseLook}
            space={board.space}
          />
        )}
        {savingShape && (
          // Inside the board (it needs the board's library), so marked as no part of the board's own clicks.
          <div data-ui>
          <SaveShapeDialog
            items={savingShape}
            space={board.space}
            onClose={() => setSavingShape(null)}
            onSaved={(name) => {
              setSavingShape(null)
              setNotice(t('saveShape.saved', { name }))
            }}
          />
          </div>
        )}
        </BoardZoom.Provider>
        </ItemActions.Provider>
        </LibraryContext.Provider>

        {/* Overlay in screen pixels: guides, marquee, selection with handles. */}
        {guides.x.map((x) => (
          <div key={'gx' + x} className="pointer-events-none absolute top-0 bottom-0 w-px bg-accent-500/70" style={{ left: x * view.zoom + view.x }} />
        ))}
        {guides.y.map((y) => (
          <div key={'gy' + y} className="pointer-events-none absolute right-0 left-0 h-px bg-accent-500/70" style={{ top: y * view.zoom + view.y }} />
        ))}
        {same.map((r, n) => (
          // A little outside the item, so its own edge does not hide the mark.
          <div key={'same' + n} data-same-size className="pointer-events-none absolute rounded-sm border-[1.5px] border-dashed border-accent-500" style={{ left: r.x * view.zoom + view.x - 5, top: r.y * view.zoom + view.y - 5, width: r.w * view.zoom + 10, height: r.h * view.zoom + 10 }} />
        ))}
        {marquee && (
          <div className="pointer-events-none absolute border border-accent-500 bg-accent-500/10" style={{ left: marquee.x * view.zoom + view.x, top: marquee.y * view.zoom + view.y, width: marquee.w * view.zoom, height: marquee.h * view.zoom }} />
        )}
        {selOutline && !editing && presenting === null && (
          <div className="pointer-events-none absolute" style={{ left: selOutline.x, top: selOutline.y, width: selOutline.w, height: selOutline.h, transform: selOutline.rot ? `rotate(${selOutline.rot}deg)` : undefined }}>
            <div className={'absolute -inset-px border-[1.5px] ' + (allLocked ? 'border-dashed border-mist-500' : 'border-accent-500')} />
            {allLocked && (
              // Locked shows only on what is selected, one small lock at the box in screen pixels: on the board itself
              // a lock on every locked stroke stood in the way of the writing.
              <span data-locked-mark aria-hidden className="absolute -top-2.5 -right-2.5 grid h-5 w-5 place-items-center rounded-full bg-ink-800 text-mist-400 shadow">
                <Lock className="h-3 w-3" />
              </span>
            )}
            {!allLocked && !readOnly &&
              (['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as Handle[])
                .filter((h) => h.length === 2 || (selItems.length === 1 && selItems[0].kind !== 'image'))
                .map((h) => (
                  <span
                    key={h}
                    data-handle="resize"
                    data-dir={h}
                    className="pointer-events-auto absolute h-2.5 w-2.5 rounded-[3px] border-[1.5px] border-accent-500 bg-ink-950 pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5 pointer-coarse:before:content-['']"
                    style={{
                      left: h.includes('w') ? -6 : h.includes('e') ? 'calc(100% - 4px)' : 'calc(50% - 5px)',
                      top: h.includes('n') ? -6 : h.includes('s') ? 'calc(100% - 4px)' : 'calc(50% - 5px)',
                      cursor: `${h}-resize`,
                    }}
                  />
                ))}
            {!allLocked && !readOnly && tools.tool === 'select' && selItems.some((i) => i.kind !== 'frame' && !i.locked) && (
              <span
                data-handle="rotate"
                title={t('canvas.rotate')}
                className="pointer-events-auto absolute grid h-6 w-6 cursor-grab place-items-center rounded-full border border-accent-500/70 bg-ink-950 text-accent-400 opacity-80 hover:opacity-100 pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5 pointer-coarse:before:content-['']"
                style={{ left: 'calc(100% + 10px)', top: 'calc(100% + 10px)' }}
              >
                <RotateCw className="pointer-events-none h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
            )}
            {single && single.kind !== 'ink' && single.kind !== 'frame' && !readOnly && tools.tool === 'select' &&
              (['top', 'right', 'bottom', 'left'] as Side[]).map((side) => {
                const pos = {
                  top: { x: selOutline.w / 2, y: -22 },
                  bottom: { x: selOutline.w / 2, y: selOutline.h + 22 },
                  left: { x: -22, y: selOutline.h / 2 },
                  right: { x: selOutline.w + 22, y: selOutline.h / 2 },
                }[side]
                return (
                  <span
                    key={side}
                    data-handle="connect"
                    data-for={single.id}
                    data-side={side}
                    title={t('canvas.connect')}
                    className="pointer-events-auto absolute grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 cursor-crosshair place-items-center rounded-full border border-accent-500/70 bg-ink-950 text-accent-400 opacity-70 transition hover:scale-110 hover:opacity-100"
                    style={{ left: pos.x, top: pos.y }}
                  >
                    <Plus className="pointer-events-none h-3 w-3" strokeWidth={2.5} />
                  </span>
                )
              })}
          </div>
        )}
        {lineGeo && singleLine && !readOnly &&
          (['a', 'b'] as const).map((which) => {
            const pt = toScreen(lineGeo[which], view)
            return <span key={which} data-handle="end" data-line={singleLine.id} data-which={which} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-accent-500 bg-ink-950 pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5 pointer-coarse:before:content-['']" style={{ left: pt.x, top: pt.y }} />
          })}

        {barAt && (selItems.length > 0 || selLines.length > 0) && (
          <div data-ui>
            <ContextBar items={selItems} lines={selLines} at={barAt} actions={actions} docked={phone} />
          </div>
        )}
        {written && editor && editor.id === written.id && !readOnly && presenting === null && (
          <div data-ui>
            <TextBar
              editor={editor}
              item={written}
              at={{ x: (written.x + written.w / 2) * view.zoom + view.x, y: Math.max(64, written.y * view.zoom + view.y - 14) }}
              docked={phone}
              setBase={(change) => itemActions.setBase(written.id, change)}
              setAlign={(align) => itemActions.patch(written.id, { align })}
            />
          </div>
        )}
        {branch && byId.get(branch.from) && !readOnly && (
          <BranchMenu at={branch.screen} from={byId.get(branch.from)!} onPick={(choice) => grow(branch.from, branch.side, choice, branch.place)} onClose={closeBranch} />
        )}

        {/* Floating controls. data-ui keeps the board from treating clicks on them as board clicks. */}
        <div data-ui className="pointer-events-none absolute bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 z-20 -translate-x-1/2 sm:top-16 sm:bottom-auto sm:left-3 sm:translate-x-0">
          {!readOnly && presenting === null && (
            <Toolbar
              state={tools}
              set={(change) => {
                setTools((s) => ({ ...s, ...change }))
                setEditing(null)
              }}
              onUpload={() => fileInput.current?.click()}
              onLink={() => setAsking('link')}
              onTimer={addTimer}
              onCamera={() => cameraInput.current?.click()}
              onImmich={() => setImmichAt(middle())}
              onPartner={(partner) => setPartnerAt({ partner, at: middle() })}
              recent={recentShapes}
              activeShape={activeShape}
              onPickShape={pickShape}
              onLibrary={() => {
                if (phone) setLibrarySheet(true)
                else {
                  setLibraryOpen(true)
                  keepLibrary({ library_open: true })
                }
              }}
              libraryOpen={!phone && libraryOpen}
              onLibraryClose={() => {
                setLibraryOpen(false)
                keepLibrary({ library_open: false })
              }}
            />
          )}
        </div>
        <div data-ui className={'nc-float absolute top-16 left-3 z-20 flex items-center gap-0.5 p-1 sm:top-auto sm:bottom-4 sm:left-4 ' + (presenting !== null ? 'hidden' : '')}>
          {!readOnly && (
            <>
              <button type="button" className="nc-tool h-8 w-8" onClick={doc.undo} disabled={!doc.canUndo} aria-label={t('canvas.undo')} title={`${t('canvas.undo')} (${t('keys.ctrl')} Z)`}>
                <Undo2 className="h-4 w-4" />
              </button>
              <button type="button" className="nc-tool h-8 w-8" onClick={doc.redo} disabled={!doc.canRedo} aria-label={t('canvas.redo')} title={`${t('canvas.redo')} (${t('keys.ctrl')} ${t('keys.shift')} Z)`}>
                <Redo2 className="h-4 w-4" />
              </button>
              <span className="mx-1 h-5 w-px bg-ink-700" />
            </>
          )}
          <button type="button" className="nc-tool hidden h-8 w-8 sm:flex" onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1 / 1.25)} aria-label={t('canvas.zoomOut')} title={`${t('canvas.zoomOut')} (−)`}>
            <Minus className="h-4 w-4" />
          </button>
          <button type="button" className="hidden h-8 min-w-14 rounded-lg px-1 text-xs font-semibold text-mist-300 tabular-nums hover:bg-ink-800 sm:block" onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1 / view.zoom)} title={t('canvas.zoom100')}>
            {zoomPct} %
          </button>
          <button type="button" className="nc-tool hidden h-8 w-8 sm:flex" onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1.25)} aria-label={t('canvas.zoomIn')} title={`${t('canvas.zoomIn')} (+)`}>
            <Plus className="h-4 w-4" />
          </button>
          <button type="button" className="nc-tool h-8 w-8" onClick={() => fit()} aria-label={t('canvas.fit')} title={`${t('canvas.fit')} (Shift 1)`}>
            <Maximize className="h-4 w-4" />
          </button>
        </div>
        {presenting === null && (
          <div data-ui className="absolute top-16 right-3 z-20 flex items-start gap-2 sm:top-auto sm:right-4 sm:bottom-4 sm:items-end">
            {scenes && (
              <ScenesPanel
                frames={frames}
                onShow={(frame) => showFrame(frame)}
                onPresent={present}
                onClose={() => setScenes(false)}
              />
            )}
            <button type="button" onClick={() => setScenes((v) => !v)} aria-expanded={scenes} className="nc-float grid h-10 w-10 place-items-center text-mist-400 hover:text-mist-100" aria-label={t('frames.scenes')} title={t('frames.scenes')}>
              <Presentation className="h-4 w-4" />
            </button>
            {/* The whole screen for a projector, without presenting (where the browser has it: not on an iPhone). */}
            {document.fullscreenEnabled && (
              <button type="button" onClick={toggleFullScreen} aria-pressed={fullScreen} className="nc-float grid h-10 w-10 place-items-center text-mist-400 hover:text-mist-100" aria-label={fullScreen ? t('canvas.leaveFullScreen') : t('canvas.fullScreen')} title={fullScreen ? t('canvas.leaveFullScreen') : t('canvas.fullScreen')}>
                {fullScreen ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
              </button>
            )}
            <button type="button" onClick={() => setKeys(true)} className="nc-float hidden h-10 w-10 place-items-center text-mist-400 hover:text-mist-100 sm:grid" aria-label={t('keys.title')} title={`${t('keys.title')} (?)`}>
              <Keyboard className="h-4 w-4" />
            </button>
          </div>
        )}
        {presenting !== null && <Stage frames={frames} at={presenting} view={view} go={go} />}

        {items.length === 0 && !readOnly && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="max-w-sm text-center">
              <div className="mx-auto mb-4 flex w-max gap-2">
                {(['yellow', 'pink', 'blue'] as const).map((c, i) => (
                  <span key={c} className="h-12 w-12 rounded shadow" style={{ background: NOTE_COLORS[c], transform: `rotate(${(i - 1) * 6}deg)` }} />
                ))}
              </div>
              <p className="text-base font-semibold text-mist-200">{t('canvas.emptyTitle')}</p>
              <p className="mt-1 px-4 text-sm text-mist-500">{t(window.matchMedia('(pointer: coarse)').matches ? 'canvas.emptyHintTouch' : 'canvas.emptyHint')}</p>
            </div>
          </div>
        )}

        {menu && (
          <div data-ui className="nc-menu absolute z-40" style={{ left: Math.min(menu.x, size.w - 210), top: Math.min(menu.y, size.h - 240) }} onPointerDown={(e) => e.stopPropagation()}>
            {menu.on ? (
              <>
                <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); duplicate(selected) }} disabled={readOnly}>{t('context.duplicate')}</button>
                <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); frameSelection(selected) }} disabled={readOnly}>{t('menu.frameAround')}</button>
                {space?.role === 'manage' && !readOnly && (
                  <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); setSavingShape(selItems) }}>{t('saveShape.menu')}</button>
                )}
                <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); actions.front() }} disabled={readOnly}>{t('context.front')}</button>
                <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); actions.back() }} disabled={readOnly}>{t('context.back')}</button>
                <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); actions.lock(!allLocked) }} disabled={readOnly}>{allLocked ? t('context.unlock') : t('context.lock')}</button>
                <div className="my-1 h-px bg-ink-700" />
                <button type="button" className="nc-menu-item text-bad-500" onClick={() => { setMenu(null); removeIds(selected) }} disabled={readOnly || allLocked}>{t('context.delete')}</button>
              </>
            ) : (
              <>
                <button type="button" className="nc-menu-item" disabled={readOnly} onClick={() => { setMenu(null); add({ id: uid(), kind: 'note', x: menu.at.x - 90, y: menu.at.y - 90, w: 180, h: 180, color: tools.note, text: '' }, true) }}>{t('menu.noteHere')}</button>
                <button type="button" className="nc-menu-item" disabled={readOnly} onClick={() => { setMenu(null); add({ id: uid(), kind: 'text', x: menu.at.x, y: menu.at.y - 14, w: 280, h: 30, text: '', size: 'm', color: 'auto' }, true) }}>{t('menu.textHere')}</button>
                <button type="button" className="nc-menu-item" disabled={readOnly} onClick={() => { setMenu(null); fileInput.current?.click() }}>{t('media.upload')}</button>
                {immichOn && (
                  <button type="button" className="nc-menu-item" disabled={readOnly} data-testid="menu-immich" onClick={() => { setMenu(null); setImmichAt(menu.at) }}>{immichWords.picker.title}</button>
                )}
                {partners.nexfolk && (
                  <button type="button" className="nc-menu-item" disabled={readOnly} data-testid="menu-contact" onClick={() => { setMenu(null); setPartnerAt({ partner: 'nexfolk', at: menu.at }) }}>{t('partners.contact')}</button>
                )}
                {partners.nexnotes && (
                  <button type="button" className="nc-menu-item" disabled={readOnly} data-testid="menu-nexnotes" onClick={() => { setMenu(null); setPartnerAt({ partner: 'nexnotes', at: menu.at }) }}>{t('partners.fromNotes')}</button>
                )}
                <div className="my-1 h-px bg-ink-700" />
                <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); setSelected([...items.map((i) => i.id), ...lines.map((l) => l.id)]) }}>{t('menu.selectAll')}</button>
                <button type="button" className="nc-menu-item" onClick={() => { setMenu(null); fit() }}>{t('canvas.fit')}</button>
              </>
            )}
          </div>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          addFiles([...(e.target.files ?? [])], middle())
          e.target.value = ''
        }}
      />
      <input
        ref={canvasInput}
        type="file"
        accept=".canvas,.zip,application/json,application/zip"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void importCanvas(file)
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          addFiles([...(e.target.files ?? [])], middle())
          e.target.value = ''
        }}
      />
      {notice && (
        <div role="status" className="nc-float pointer-events-none fixed bottom-20 left-1/2 z-50 max-w-md -translate-x-1/2 px-4 py-2.5 text-sm text-mist-200">
          {notice}
        </div>
      )}
      {share && <GuestLinkDialog board={board} onClose={() => setShare(false)} />}
      {immichAt && immich?.picker && (
        <ImmichPicker
          request={immichRequest}
          language={i18n.language}
          info={immich.picker}
          app="nexcanvas"
          onPick={(assets, form) => takeFromImmich(assets, form, immichAt)}
          onClose={() => setImmichAt(null)}
        />
      )}
      {partnerAt?.partner === 'nexfolk' && (
        <ContactPicker onTake={(card, fields) => takeContact(card, fields, partnerAt.at)} onClose={() => setPartnerAt(null)} />
      )}
      {partnerAt?.partner === 'nexnotes' && <NotesPicker onTake={(notes) => takeNotes(notes, partnerAt.at)} onClose={() => setPartnerAt(null)} />}
      {versions && <VersionsDialog boardId={board.id} readOnly={readOnly} onClose={() => setVersions(false)} />}
      {keys && <ShortcutsDialog onClose={() => setKeys(false)} />}
      {savingTemplate && (
        <SaveTemplateDialog
          doc={{
            items,
            lines,
            ...(doc.background ? { background: doc.background } : {}),
            // Only the shapes of packages the board still uses travel along.
            defs: Object.fromEntries(Object.entries(doc.defs).filter(([key]) => items.some((i) => i.kind === 'shape' && i.lib === key))),
          }}
          title={board.title}
          space={board.space}
          spaceName={space?.name ?? ''}
          mayManage={space?.role === 'manage'}
          operator={me?.role === 'operator'}
          onClose={() => setSavingTemplate(false)}
          onSaved={(name) => {
            setSavingTemplate(false)
            setNotice(t('templates.save.saved', { name }))
          }}
        />
      )}
      {choosingBackground && (
        <BackgroundDialog own={doc.background} shown={bg} onChange={(next) => doc.setBackground(next)} onClose={() => setChoosingBackground(false)} />
      )}
      {exporting && (
        <ExportDialog
          background={bg}
          title={board.title}
          world={world}
          items={items}
          lines={lines}
          selection={exporting === 'selection' ? selected : []}
          frames={frames}
          onClose={() => setExporting(null)}
        />
      )}
      {asking === 'link' && <LinkDialog onClose={() => setAsking(null)} onAdd={(url) => { setAsking(null); addLink(url, middle()) }} />}
    </div>
  )
}

function LinkDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (url: string) => void }) {
  const { t } = useTranslation()
  const [url, setUrl] = useState('')
  return (
    <Dialog title={t('media.link')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (url.trim()) onAdd(url.trim())
        }}
      >
        <input className="nc-field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.example.com/…" type="url" />
        <p className="text-xs text-mist-600">{t('media.linkHint')}</p>
        <div className="flex justify-end gap-2">
          <Button kind="secondary" icon="X" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" kind="primary" icon="Link">
            {t('media.add')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/**
 * The board was closed by the server: said plainly, not only as a small word in the head row. A lost
 * right may be a lost session (blocked, signed out everywhere): then the sign-in says so.
 */
function BoardClosed({ code, spaceId }: { code: number | null; spaceId: number | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { refresh } = useAuth()
  useEffect(() => {
    if (code !== 4403) return
    const back = window.location.pathname
    authApi.me().catch(async (error: unknown) => {
      if (!(error instanceof ApiError && error.status === 401)) return
      // Signed out here first, or the sign-in page would see the old state and send the page straight back.
      await refresh()
      navigate(`/login?ended=1&next=${encodeURIComponent(back)}`, { replace: true })
    })
  }, [code, navigate, refresh])
  const why = code === 4404 ? 'bin' : code === 4413 ? 'large' : 'right'
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-warn-500/40 bg-warn-500/10 px-4 py-2.5 text-sm text-mist-100">
      <span className="min-w-0 flex-1">{t(`board.closed.${why}`)}</span>
      <LinkButton to={spaceId && why !== 'right' ? `/?space=${spaceId}` : '/'} size="sm" kind="secondary" icon="ArrowLeft">
        {t('board.closed.back')}
      </LinkButton>
    </div>
  )
}
