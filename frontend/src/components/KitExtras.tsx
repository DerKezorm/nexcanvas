/**
 * Small pieces nexcanvas' own cards and dialogs need next to the ui kit (`vendor/nexui`), in its colours: a line of grey
 * words (an empty list, a hint under a list), a choice at the end of a row, and the kit's button as a link inside the app.
 */
import type { ReactNode, SelectHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

import { iconOf, type ButtonKind, type ButtonSize, type IconLike } from '../vendor/nexui'
import { BUTTON_BASE, BUTTON_ICON_SIZE, BUTTON_KIND, BUTTON_SIZE } from '../vendor/nexui/styles'

/** A line of grey words, `small` for a hint under a list. */
export function Quiet({ children, small = false }: { children: ReactNode; small?: boolean }) {
  return <p className={`m-0 ${small ? 'text-xs leading-4' : 'text-sm leading-5'} text-[var(--nexui-text-muted)]`}>{children}</p>
}

/** A choice at the end of a row, as high as a small button of the kit; its `SelectField` always comes with a label above
 * it, which a row has no room for, so this one is named by `aria-label` (or a hidden label). */
export function RowSelect(props: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'style'>) {
  return (
    <select
      {...props}
      className="h-8 min-w-0 cursor-pointer rounded-[9px] border border-solid border-[var(--nexui-edge)] bg-[var(--nexui-field)] px-2 text-[13px] leading-[18px] text-[var(--nexui-text)] outline-none focus:border-[var(--nexui-accent)] disabled:cursor-not-allowed disabled:opacity-60"
    />
  )
}

/** The kit's `Button` as a link to a page of the app: the same looks and marks (`data-kind`, `data-size`, `data-icon`),
 * but a router `Link`, so going there does not load the app anew (the kit's `href` form is a plain `a`). */
export function LinkButton({ to, kind, icon, size = 'md', children, testId }: { to: string; kind: ButtonKind; icon: IconLike; size?: ButtonSize; children: ReactNode; testId?: string }) {
  const { Icon, name } = iconOf(icon)
  return (
    <Link to={to} className={`${BUTTON_BASE} ${BUTTON_SIZE[size]} ${BUTTON_KIND[kind]}`} data-kind={kind} data-size={size} data-icon={name} data-testid={testId}>
      <Icon aria-hidden className={BUTTON_ICON_SIZE[size]} strokeWidth={2} />
      <span className="min-w-0">{children}</span>
    </Link>
  )
}
