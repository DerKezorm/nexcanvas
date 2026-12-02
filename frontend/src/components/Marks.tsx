/**
 * How a space and a board are shown beside their names (since 0.13.0): their symbol in their colour, drawn by the kit
 * (`SymbolMark`, ui 1.6.0; a name it does not know becomes its stand-in, never drawn as it came).
 *
 * Without a symbol (decided 02.12.2026, as before 0.13.0): a space is a dot in its colour, a board the layout mark
 * nexcanvas always showed, in the board's colour when it has one, else in the colour of the text around it.
 */
import { LayoutDashboard } from 'lucide-react'

import type { Space } from '../board/store'
import type { Board } from '../board/types'
import { SymbolMark, symbolColor } from '../vendor/nexui'

export function SpaceMark({ space, size = 14, className = '' }: { space: Pick<Space, 'icon' | 'color'> | undefined; size?: number; className?: string }) {
  if (space?.icon) {
    return (
      <span className={'inline-flex shrink-0 ' + className} data-mark="space">
        <SymbolMark name={space.icon} color={space.color} size={size} />
      </span>
    )
  }
  // The dot keeps a little room around it, so a row with a dot and one with a symbol line up.
  const dot = Math.max(6, Math.round(size * 0.55))
  return (
    <span aria-hidden className={'inline-flex shrink-0 items-center justify-center ' + className} style={{ width: size, height: size }} data-mark="space-dot">
      <span className="rounded-full" style={{ width: dot, height: dot, background: symbolColor(space?.color) }} />
    </span>
  )
}

export function BoardMark({ board, size = 14, className = '' }: { board: Pick<Board, 'icon' | 'color'>; size?: number; className?: string }) {
  const paint = symbolColor(board.color)
  if (board.icon) {
    return (
      <span className={'inline-flex shrink-0 ' + (paint ? '' : 'text-mist-500 ') + className} data-mark="board">
        <SymbolMark name={board.icon} color={paint} size={size} />
      </span>
    )
  }
  return (
    <LayoutDashboard
      aria-hidden
      data-mark="board-layout"
      className={'shrink-0 ' + (paint ? '' : 'text-mist-500 ') + className}
      style={{ width: size, height: size, color: paint }}
      strokeWidth={1.8}
    />
  )
}
