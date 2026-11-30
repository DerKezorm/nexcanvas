/**
 * My account › Appearance (plan "Einstellungen", "Darstellung"): first the card "Aussehen" of every app (konten's
 * `AppearanceCard`: light, dark, as the system, at the account on every device), then nexcanvas' own cards as 0.10.0
 * had them under "Allgemein" and "Aussehen": the start page, how a board looks (the dots) and how working on it feels
 * (snapping, back to "Select"). Those are kept with the account (`PUT /api/me/preferences`), as before.
 */
import { Eye, House, LayoutGrid, MousePointer2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { authApi, type Me, type Preferences } from '../../api/client'
import { applyMode } from '../../lib/theme'
import { useAuth } from '../../state/auth'
import { AppearanceCard } from '../../vendor/nexkonten/AccountCards'
import { themeOf } from '../../vendor/nexkonten/konten'
import { Card, CheckboxRow, Segment } from '../../vendor/nexui'
import { useAction } from './actions'
import { Outcome } from './Outcome'

/** Light, dark or as the system, at the account (konten 1.1.0): shown at once, saved at the account; a refusal puts
 * the choice back. */
function LookCard() {
  const { me, setMe } = useAuth()
  if (!me) return null
  const before = me.theme ?? ''
  return (
    <AppearanceCard
      theme={me.theme}
      onChange={(value) => {
        setMe({ ...me, theme: value })
        authApi.theme(value).then(setMe, () => {
          setMe({ ...me, theme: before })
          applyMode(themeOf(before))
        })
      }}
    />
  )
}

function usePreferences() {
  const { me, setMe } = useAuth()
  const action = useAction()
  const change = (patch: Partial<Preferences>) =>
    void action.run(async () => {
      const next = await authApi.preferences(patch)
      if (me) setMe({ ...me, preferences: next } as Me)
    })
  return { preferences: me?.preferences, change, action }
}

export function AppearanceArea() {
  const { t } = useTranslation()
  const { preferences, change, action } = usePreferences()
  return (
    <>
      <LookCard />
      {preferences && (
        <>
          <Card id="start-page" icon={House} title={t('settings.start.title')} subtitle={t('settings.start.text')}>
            <Segment<'boards' | 'last'>
              label={t('settings.startPage')}
              value={preferences.start === 'last' ? 'last' : 'boards'}
              onChange={(start) => change({ start })}
              options={[
                { value: 'boards', label: t('boards.all'), icon: LayoutGrid, testId: 'start-boards' },
                { value: 'last', label: t('settings.lastBoard'), icon: 'History', testId: 'start-last' },
              ]}
              testId="start-page"
            />
            <Outcome problem={action.problem} />
          </Card>
          <Card id="board-looks" icon={Eye} title={t('settings.looks.board')} subtitle={t('settings.looks.boardText')}>
            <CheckboxRow label={t('settings.grid')} hint={t('settings.gridHint')} checked={preferences.dots} onChange={(dots) => change({ dots })} testId="board-dots" />
            <Outcome problem={action.problem} />
          </Card>
          <Card id="board-work" icon={MousePointer2} title={t('settings.board.title')} subtitle={t('settings.board.text')}>
            <CheckboxRow label={t('settings.snap')} hint={t('settings.snapHint')} checked={preferences.snap} onChange={(snap) => change({ snap })} testId="board-snap" />
            <CheckboxRow label={t('settings.toolBack')} hint={t('settings.toolBackHint')} checked={preferences.tool_back} onChange={(tool_back) => change({ tool_back })} testId="board-tool-back" />
            <Outcome problem={action.problem} />
          </Card>
        </>
      )}
    </>
  )
}
