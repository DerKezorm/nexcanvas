/**
 * The menus of a space and of a board (since 0.13.0, as nexnotes' folder menu): the same entries behind the "…" of a
 * row in the sidebar, of a tile in the overview and of the space's head, on a right click and a long press. Only what
 * the right in the space allows is offered (`spaceActions`, `boardActions`); the server checks it again.
 *
 * - Space: New board here (edit), Rename, Symbol and colour, Share … (manage; the operator acting only through its
 *   powers gets its own dialog "Rights in …"), Leave space … (who does not manage), Move to trash (manage).
 * - Board: Open, Rename, Symbol and colour (edit), Add to / Remove from favourites (everyone), Duplicate, Move to
 *   another space … (edit, and a second space to write in), Link for guests … (manage), Move to trash (edit).
 *
 * `useSpaceActions` and `useBoardActions` carry out a chosen entry and hold the dialogs it opens.
 */
import {
  Copy,
  ExternalLink,
  FolderInput,
  Link2,
  LogOut,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  Share2,
  Star,
  StarOff,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

import { api, spacesApi } from '../api/client'
import { ShareDialog as GuestLinkDialog } from '../board/canvas/ShareDialog'
import { useBoards, type Space } from '../board/store'
import { TITLE_MAX, type Board, type Role } from '../board/types'
import { problemText } from '../lib/errors'
import { troubleText, useAction } from '../pages/settings/actions'
import { useAuth } from '../state/auth'
import { useShareTexts } from '../vendor/nexteilen'
import { Button, ConfirmDialog, Field, SelectField, SymbolColorDialog, type ColorChoice } from '../vendor/nexui'
import { useShell } from './AppShell'
import { Dialog } from './Dialog'
import { Menu, MenuItem, MenuLine, type MenuAnchor } from './Menu'
import { COLOR_NAMES, SPACE_COLORS } from './NewSpaceDialog'
import { actsBeyond, SpaceShareDialog } from './SpaceShareDialog'

export type SpaceAction = 'newBoard' | 'rename' | 'look' | 'share' | 'leave' | 'trash'
export type BoardAction = 'open' | 'rename' | 'look' | 'favorite' | 'duplicate' | 'move' | 'guest' | 'trash'

const writes = (role: Role | null | undefined) => role === 'edit' || role === 'manage'

/** The entries of a space's menu for the account's right in it, in their order. */
// eslint-disable-next-line react-refresh/only-export-components
export function spaceActions(space: Pick<Space, 'role'>): SpaceAction[] {
  if (space.role === 'manage') return ['newBoard', 'rename', 'look', 'share', 'trash']
  return [...(writes(space.role) ? (['newBoard'] as const) : []), 'leave']
}

/** The entries of a board's menu for the account's right in its space, in their order. `spaces`: the spaces the
 * account knows, for "Move to another space" (only when it may write in another one). */
// eslint-disable-next-line react-refresh/only-export-components
export function boardActions(board: Pick<Board, 'role' | 'space'>, spaces: Pick<Space, 'id' | 'role'>[]): BoardAction[] {
  const write = writes(board.role)
  const elsewhere = spaces.some((space) => space.id !== board.space && writes(space.role))
  return [
    'open',
    ...(write ? (['rename', 'look'] as const) : []),
    'favorite',
    ...(write ? (['duplicate'] as const) : []),
    ...(write && elsewhere ? (['move'] as const) : []),
    ...(board.role === 'manage' ? (['guest'] as const) : []),
    ...(write ? (['trash'] as const) : []),
  ]
}

/** The fixed colours of spaces and boards, for the kit's colour field. */
function useColorChoices(): ColorChoice[] {
  const { t } = useTranslation()
  return SPACE_COLORS.map((value) => ({ value, label: t(`colorNames.${COLOR_NAMES[value] ?? 'grey'}`) }))
}

export function SpaceMenu({ space, anchor, onAction, onClose }: { space: Space; anchor: MenuAnchor; onAction: (action: SpaceAction) => void; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const terms = useShareTexts(i18n.language).terms
  const words: Record<SpaceAction, [LucideIcon, string]> = {
    newBoard: [Plus, t('places.newBoard')],
    rename: [Pencil, t('places.rename')],
    look: [Palette, t('places.look')],
    share: actsBeyond(space) ? [Users, t('places.rights')] : [Share2, terms.shareMenu],
    leave: [LogOut, t('places.leave')],
    trash: [Trash2, t('places.trash')],
  }
  return (
    <Menu anchor={anchor} onClose={onClose} label={t('places.label', { name: space.name })} align="start" width={236} testId="space-menu">
      {spaceActions(space).map((action) => (
        <MenuEntry key={action} action={action} icon={words[action][0]} label={words[action][1]} onPick={() => { onClose(); onAction(action) }} />
      ))}
    </Menu>
  )
}

export function BoardMenu({ board, anchor, onAction, onClose }: { board: Board; anchor: MenuAnchor; onAction: (action: BoardAction) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const boards = useBoards()
  const words: Record<BoardAction, [LucideIcon, string]> = {
    open: [ExternalLink, t('places.open')],
    rename: [Pencil, t('places.rename')],
    look: [Palette, t('places.look')],
    favorite: board.favorite ? [StarOff, t('places.unfavorite')] : [Star, t('places.favorite')],
    duplicate: [Copy, t('places.duplicate')],
    move: [FolderInput, t('places.move')],
    guest: [Link2, t('places.guest')],
    trash: [Trash2, t('places.trash')],
  }
  return (
    <Menu anchor={anchor} onClose={onClose} label={t('places.label', { name: board.title })} align="start" width={236} testId="board-menu">
      {boardActions(board, boards.spaces).map((action) => (
        <MenuEntry key={action} action={action} icon={words[action][0]} label={words[action][1]} onPick={() => { onClose(); onAction(action) }} />
      ))}
    </Menu>
  )
}

function MenuEntry({ action, icon, label, onPick }: { action: string; icon: LucideIcon; label: string; onPick: () => void }) {
  return (
    <>
      {action === 'trash' && <MenuLine />}
      <MenuItem icon={icon} label={label} onSelect={onPick} danger={action === 'trash'} testId={`menu-${action}`} />
    </>
  )
}

/** How long a finger rests on a row before its menu opens. */
const LONG_PRESS_MS = 500
const LONG_PRESS_SLOP = 10

/**
 * What opens the menu of a row or tile: a right click and a long press where it was made, Shift+F10 and the menu key
 * beside it, and the "…" button (`MenuButton`). After a long press the tap that ends it does not open the row too.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useMenuOpener(open: (anchor: MenuAnchor) => void) {
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const pressed = useRef(false)
  const stop = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }
  return {
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      event.preventDefault()
      stop()
      open({ x: event.clientX, y: event.clientY })
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
        event.preventDefault()
        // Beside what has the focus (the row's link), so Escape gives it back there.
        open(event.target instanceof HTMLElement ? event.target : event.currentTarget)
      }
    },
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      pressed.current = false
      if (event.pointerType !== 'touch') return
      const { clientX: x, clientY: y } = event
      stop()
      press.current = {
        x,
        y,
        timer: window.setTimeout(() => {
          press.current = null
          pressed.current = true
          open({ x, y })
        }, LONG_PRESS_MS),
      }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > LONG_PRESS_SLOP) stop()
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (!pressed.current) return
      pressed.current = false
      event.preventDefault()
      event.stopPropagation()
    },
  }
}

/** The "…" of a row: shown on hover and focus, always under a finger. */
export function MenuButton({ label, onOpen, className = '', testId }: { label: string; onOpen: (anchor: HTMLElement) => void; className?: string; testId?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-haspopup="menu"
      data-testid={testId}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onOpen(event.currentTarget)
      }}
      className={'shrink-0 rounded p-0.5 text-mist-400 hover:bg-ink-700 hover:text-mist-100 ' + className}
    >
      <MoreHorizontal aria-hidden className="h-4 w-4" />
    </button>
  )
}

/** A name in a dialog: the field knows the server's limit; a refusal says why and keeps what was typed. */
export function RenameDialog({ title, label, value, max, onSave, onClose }: { title: string; label: string; value: string; max: number; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState(value)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          setBusy(true)
          try {
            await onSave(name.trim())
            onClose()
          } catch (error) {
            setProblem(problemText(error))
            setBusy(false)
          }
        }}
        className="space-y-4"
      >
        <Field label={label} value={name} maxLength={max} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} autoFocus error={problem ?? undefined} data-testid="rename-field" />
        <div className="flex justify-end gap-2">
          <Button kind="secondary" icon="X" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" kind="primary" icon="Check" busy={busy} testId="rename-save">
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** "Symbol and colour" of a space or board: the kit's dialog; saved only with "Save", then it closes. */
function LookDialog({ name, value, none, fallback, onSave, onClose }: { name: string; value: { symbol: string; color: string }; none: boolean; fallback?: string; onSave: (look: { symbol: string; color: string }) => Promise<void>; onClose: () => void }) {
  const colors = useColorChoices()
  const { me } = useAuth()
  const look = useAction()
  return (
    <SymbolColorDialog
      value={value}
      colors={colors}
      none={none}
      fallback={fallback}
      name={name}
      recentKey={me ? `nexcanvas.colors.${me.id}` : undefined}
      busy={look.busy}
      error={troubleText(look.problem) || undefined}
      onClose={onClose}
      onSave={(chosen) =>
        void look.run(async () => {
          await onSave(chosen)
          onClose()
        })
      }
      testId="look-dialog"
    />
  )
}

/** Carries out an entry of a space's menu; `node` holds the dialog it opened. */
// eslint-disable-next-line react-refresh/only-export-components
export function useSpaceActions(): { act: (action: SpaceAction, space: Space) => void; node: ReactNode } {
  const { t } = useTranslation()
  const boards = useBoards()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { me } = useAuth()
  const shell = useShell()
  const [open, setOpen] = useState<{ action: SpaceAction; space: Space } | null>(null)
  const job = useAction()
  const close = () => {
    setOpen(null)
    job.clear()
  }
  // A space that leaves the lists takes its page along.
  const away = (space: Space) => {
    if (pathname === '/' && new URLSearchParams(search).get('space') === String(space.id)) navigate('/')
  }
  const act = (action: SpaceAction, space: Space) => {
    if (action === 'newBoard') return shell.newBoard(space.id)
    setOpen({ action, space })
  }
  let node: ReactNode = null
  if (open) {
    const { action, space } = open
    if (action === 'rename') {
      node = (
        <RenameDialog
          title={t('places.renameSpace')}
          label={t('space.name')}
          value={space.name}
          max={80}
          onClose={close}
          onSave={async (name) => {
            await spacesApi.change(space.id, { name })
            await boards.refresh()
          }}
        />
      )
    } else if (action === 'look') {
      node = (
        <LookDialog
          name={space.name}
          value={{ symbol: space.icon ?? '', color: space.color }}
          none={false}
          onClose={close}
          onSave={async (look) => {
            await spacesApi.change(space.id, { icon: look.symbol, color: look.color })
            await boards.refresh()
          }}
        />
      )
    } else if (action === 'share') {
      node = <SpaceShareDialog spaceId={space.id} name={space.name} beyond={actsBeyond(space)} onLeave={() => away(space)} onClose={close} />
    } else if (action === 'leave') {
      node = (
        <ConfirmDialog
          title={t('space.leaveTitle', { name: space.name })}
          text={t('space.leaveText')}
          confirm={{ label: t('space.leave'), kind: 'danger', icon: 'LogOut' }}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={job.busy}
          error={troubleText(job.problem) || undefined}
          onCancel={close}
          onConfirm={() =>
            void job.run(async () => {
              await api(`/api/sharing/space/${space.id}/people/${me?.id ?? 0}`, { method: 'DELETE' })
              close()
              await boards.refresh()
              away(space)
            })
          }
          testId="space-leave-ask"
        />
      )
    } else if (action === 'trash') {
      node = (
        <ConfirmDialog
          title={t('space.trashTitle', { name: space.name })}
          text={t('space.trashText')}
          confirm={{ label: t('space.trash'), kind: 'danger', icon: 'Trash2' }}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={job.busy}
          error={troubleText(job.problem) || undefined}
          onCancel={close}
          onConfirm={() =>
            void job.run(async () => {
              await spacesApi.trash(space.id)
              close()
              await boards.refresh()
              away(space)
            })
          }
          testId="space-trash-ask"
        />
      )
    }
  }
  return { act, node }
}

/** Carries out an entry of a board's menu; `node` holds the dialog it opened. */
// eslint-disable-next-line react-refresh/only-export-components
export function useBoardActions(): { act: (action: BoardAction, board: Board) => void; node: ReactNode } {
  const { t } = useTranslation()
  const boards = useBoards()
  const navigate = useNavigate()
  const [open, setOpen] = useState<{ action: BoardAction; board: Board } | null>(null)
  const close = () => setOpen(null)
  const act = (action: BoardAction, board: Board) => {
    if (action === 'open') return navigate(`/b/${board.id}`)
    if (action === 'favorite') return void boards.patch(board.id, { favorite: !board.favorite }).catch(() => undefined)
    if (action === 'duplicate') {
      return void boards
        .duplicate(board.id, t('board.copyOf', { title: board.title }))
        .then((id) => navigate(`/b/${id}`))
        .catch(() => undefined)
    }
    if (action === 'trash') return void boards.trash(board.id).catch(() => undefined)
    setOpen({ action, board })
  }
  let node: ReactNode = null
  if (open) {
    const { action, board } = open
    if (action === 'rename') {
      node = <RenameDialog title={t('board.rename')} label={t('board.name')} value={board.title} max={TITLE_MAX} onClose={close} onSave={(title) => boards.patch(board.id, { title })} />
    } else if (action === 'look') {
      node = (
        <LookDialog
          name={board.title}
          value={{ symbol: board.icon ?? '', color: board.color ?? '' }}
          none
          onClose={close}
          onSave={(look) => boards.patch(board.id, { icon: look.symbol, color: look.color })}
        />
      )
    } else if (action === 'move') {
      node = <MoveDialog board={board} onClose={close} />
    } else if (action === 'guest') {
      node = <GuestLinkDialog board={board} onClose={close} />
    }
  }
  return { act, node }
}

/** "Move to another space": the spaces the account may write in, besides the board's own. */
function MoveDialog({ board, onClose }: { board: Board; onClose: () => void }) {
  const { t } = useTranslation()
  const boards = useBoards()
  const targets = boards.spaces.filter((space) => space.id !== board.space && writes(space.role))
  const [target, setTarget] = useState(targets[0]?.id ?? 0)
  const move = useAction()
  return (
    <ConfirmDialog
      title={t('move.title', { title: board.title })}
      text={t('move.text')}
      confirm={{ label: t('move.button'), kind: 'primary', icon: FolderInput }}
      cancel={t('common.cancel')}
      closeLabel={t('common.close')}
      busy={move.busy}
      error={troubleText(move.problem) || undefined}
      confirmDisabled={!target}
      onCancel={onClose}
      onConfirm={() =>
        void move.run(async () => {
          await boards.patch(board.id, { space: target })
          onClose()
          void boards.refresh().catch(() => undefined)
        })
      }
      testId="move-dialog"
    >
      <SelectField
        label={t('move.to')}
        value={String(target)}
        onChange={(e) => setTarget(Number(e.target.value))}
        options={targets.map((space) => ({ value: String(space.id), label: space.name }))}
        hints={board.publicLink ? [t('move.guestEnds')] : []}
        data-testid="move-target"
      />
    </ConfirmDialog>
  )
}
