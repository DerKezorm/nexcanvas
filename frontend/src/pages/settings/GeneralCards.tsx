/**
 * Server › General (plan "Einstellungen", "Allgemein"), the cards in their order: "Grenzen" (the largest file with its
 * own save, and that photos lose where and with what they were taken), "Funktionen für alle Konten" (public pages of
 * boards), "Sprachen" (the module sprachen's). "Schnittstellen" stands under Server › Connections (E67). Built only from
 * the ui kit; the settings stay where 0.10.0 kept them (`/api/settings`).
 */
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { tabFetch } from '../../lib/tabFetch'
import { own, templateTexts } from '../../i18n'
import { LanguagesCard as SharedLanguagesCard } from '../../vendor/nexsprachen/LanguagesCard'
import { useShareTexts } from '../../vendor/nexteilen'
import { Button, Card, CheckboxRow, Field } from '../../vendor/nexui'
import { Outcome } from './Outcome'
import type { Server } from './ServerCards'

/** "Grenzen": the largest photo or file of a board (up to NEXCANVAS_UPLOAD_MAX_MB), its own save; the switch that
 * takes place and device out of photos. */
export function LimitsCard({ server }: { server: Server }) {
  const { t } = useTranslation()
  const [size, setSize] = useState<string | null>(null)
  const s = server.settings
  if (!s) return null
  const save = () => {
    const value = Math.max(1, Math.min(s.upload_ceiling_mb, Number(size ?? s.upload_max_mb) || 1))
    void server.save({ upload_max_mb: value }, t('settings.saved')).then(() => setSize(null))
  }
  return (
    <Card id="limits" icon="Gauge" title={t('server.limits')} subtitle={t('server.filesHint')}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Field
          label={t('server.uploadMax')}
          type="number"
          min={1}
          max={s.upload_ceiling_mb}
          value={size ?? String(s.upload_max_mb)}
          onChange={(event) => setSize(event.target.value)}
          hints={[t('server.uploadCeiling', { mb: s.upload_ceiling_mb })]}
          data-testid="limits-upload-max"
          action={
            <Button kind="secondary" icon="Check" type="submit" busy={server.busy} testId="limits-upload-save">
              {t('common.save')}
            </Button>
          }
        />
      </form>
      <CheckboxRow
        label={t('server.stripLocation')}
        hint={t('server.stripLocationHint')}
        checked={s.strip_location}
        onChange={(strip_location) => void server.save({ strip_location })}
        testId="limits-strip-location"
      />
      <Outcome problem={server.problem} done={server.done} />
    </Card>
  )
}

/** "Funktionen für alle Konten": what every account here may use (E48), in nexcanvas the links for guests of boards. */
export function FeaturesCard({ server }: { server: Server }) {
  const { t, i18n } = useTranslation()
  const terms = useShareTexts(i18n.language).terms
  const s = server.settings
  if (!s) return null
  return (
    <Card id="features" icon="SlidersHorizontal" title={t('server.features')} subtitle={t('server.featuresHint')}>
      {/* The module teilen's switch "Links for guests" (since 0.13.0; the setting of the public pages before, its value
          carried over as it is): the pages of boards for people without an account. */}
      <CheckboxRow
        label={terms.guestLinksAllowed}
        hint={terms.guestLinksAllowedHint}
        checked={s.shares_allowed}
        onChange={(shares_allowed) => void server.save({ shares_allowed })}
        testId="feature-public-pages"
      />
      <Outcome problem={server.problem} />
    </Card>
  )
}

/** The operator's own languages: the card of the module sprachen (E51), the template made on the page from the English
 * texts and the words of every module (sprachen 1.1.0); after a change the menus ask the server again. */
export function LanguagesCard() {
  const { i18n } = useTranslation()
  const template = useMemo(() => templateTexts(), [])
  return <SharedLanguagesCard app="nexcanvas" base="/api/locales" template={template} onChange={own.forget} fetcher={tabFetch} language={i18n.language} />
}
