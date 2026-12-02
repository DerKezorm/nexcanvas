import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../api/client'
import { errorText } from '../lib/errors'
import { Button, ColorField } from '../vendor/nexui'
import { useAuth } from '../state/auth'
import { Dialog } from './Dialog'

/** The colours a space may have; the server takes these and no others. */
// eslint-disable-next-line react-refresh/only-export-components
export const SPACE_COLORS = ['#ff8a70', '#fbbf24', '#4ade80', '#2dd4bf', '#60a5fa', '#a78bfa', '#f472b6', '#a1a1aa']

/** The colours by name, for those who do not see them (a1-16). */
// eslint-disable-next-line react-refresh/only-export-components
export const COLOR_NAMES: Record<string, string> = {
  '#f472b6': 'pink',
  '#38a9c4': 'teal',
  '#fbbf24': 'yellow',
  '#4ade80': 'green',
  '#ff8a70': 'coral',
  '#60a5fa': 'blue',
  '#a78bfa': 'violet',
  '#a1a1aa': 'grey',
  '#2dd4bf': 'turquoise',
}

/**
 * A new space: a name and a colour, from the kit's colour field (ui 1.6.0: the fixed colours above, or an own one). The
 * account that makes it manages it and shares it; its symbol, a new name and another colour come later from its menu
 * ("Symbol and colour …", "Rename").
 */
export function NewSpaceDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string, color: string) => Promise<void> }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const [name, setName] = useState('')
  const [color, setColor] = useState(SPACE_COLORS[0])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <Dialog title={t('sidebar.newSpace')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return setProblem('invalid_name')
          setBusy(true)
          setProblem(null)
          try {
            await onCreate(name.trim(), color)
          } catch (error) {
            setProblem(error instanceof ApiError ? error.code : 'internal_error')
            setBusy(false)
          }
        }}
      >
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-mist-500">{t('space.name')}</span>
          <input className="nc-field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus placeholder={t('space.placeholder')} />
        </label>
        <ColorField
          value={color}
          onChange={(chosen) => chosen && setColor(chosen)}
          colors={SPACE_COLORS.map((value) => ({ value, label: t(`colorNames.${COLOR_NAMES[value] ?? 'grey'}`) }))}
          label={t('space.color')}
          recentKey={me ? `nexcanvas.colors.${me.id}` : undefined}
          testId="space-color"
        />
        <p className="text-xs text-mist-600">{t('space.hint')}</p>
        {problem && <p className="text-sm text-bad-500">{errorText(problem)}</p>}
        <div className="flex justify-end gap-2">
          <Button kind="secondary" icon="X" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" kind="primary" icon="Plus" busy={busy}>
            {t('space.create')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
