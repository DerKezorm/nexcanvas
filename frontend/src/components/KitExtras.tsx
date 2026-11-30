/**
 * Small pieces nexcanvas' own cards and dialogs need next to the ui kit (`vendor/nexui`), in its colours: a line of grey
 * words (an empty list, a hint under a list) and a choice at the end of a row.
 */
import type { ReactNode, SelectHTMLAttributes } from 'react'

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
