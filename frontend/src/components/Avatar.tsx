import { avatarUrl } from '../api/client'
import { personColor } from '../board/canvas/Peers'

/** The round letter (and a team's square): a tint of the colour behind, the colour mixed with the text colour in front.
 * The pure colour on its tint read 1.2 to 2.4 to 1 in the light theme; mixed, it reads 4.5 to 1 or more
 * in both. */
// eslint-disable-next-line react-refresh/only-export-components
export function letterColors(color: string): { background: string; color: string } {
  return {
    background: `color-mix(in srgb, ${color} 24%, var(--color-ink-850))`,
    color: `color-mix(in srgb, ${color} 45%, var(--color-mist-100))`,
  }
}

/** A person as their picture, or a round letter in their colour shows accounts. */
export function Avatar({
  person,
  className = 'h-8 w-8 text-sm',
  ring = false,
}: {
  person: { id: number; name: string; color_key?: string; display_name?: string; avatar: string | null }
  className?: string
  ring?: boolean
}) {
  const shown = person.display_name || person.name
  const url = avatarUrl(person)
  const classes = 'grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold ' + (ring ? 'ring-2 ring-ink-950 ' : '') + className
  if (url) return <img src={url} alt="" title={shown} className={classes + ' object-cover'} />
  // The colour follows the account: its first username (`color_key`), so a new username keeps it.
  const color = personColor(person.color_key ?? person.name)
  return (
    <span title={shown} className={classes} style={letterColors(color)}>
      {(shown.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}
