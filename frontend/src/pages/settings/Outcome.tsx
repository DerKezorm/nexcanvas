/**
 * What a change in a card of the settings came to, in the kit's boxes: what went wrong (`Notice danger`, the sentence
 * of the server's code with its values; for an account from a provider that must confirm, the buttons to sign in
 * there once more), or that it worked (`Notice ok`). Nothing when there is nothing to say.
 */
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { errorText, problemText } from '../../lib/errors'
import { signInAgain } from '../../lib/providers'
import type { FreshSignIn } from '../../vendor/nexkonten/SecurityBoxes'
import { Button, Buttons, Notice } from '../../vendor/nexui'
import type { Trouble } from './actions'

export function Outcome({ problem, done = null, testId }: { problem: Trouble; done?: string | null; testId?: string }) {
  const { t } = useTranslation()
  if (!problem && !done) return null
  return (
    <div aria-live="polite" data-testid={testId}>
      {problem ? <Notice tone="danger">{typeof problem === 'string' ? errorText(problem) : problemText(problem)}</Notice> : <Notice tone="ok">{done}</Notice>}
      <SignInAgain ways={signInAgain(problem, t)} />
    </div>
  )
}

/** An account that signs in through a provider confirms an act with a fresh sign-in there: a button per provider of the
 * account, back to this page afterwards (`signInAgain`; the server asks the provider for `prompt=login`). `bring`: the
 * refusal stands away from the button that was pressed (above the form of the profile, out of sight on a phone), so it
 * comes into view. The boxes of Security show theirs inside their dialogs (konten 1.5.0). */
export function SignInAgain({ ways, bring = false }: { ways: FreshSignIn[]; bring?: boolean }) {
  const place = useRef<HTMLDivElement>(null)
  const some = ways.length > 0
  useEffect(() => {
    // Not every environment has it (jsdom).
    if (some && bring) place.current?.scrollIntoView?.({ block: 'center' })
  }, [some, bring])
  if (!some) return null
  return (
    <div ref={place} className="mt-2" data-testid="sign-in-again">
      <Buttons>
        {ways.map((way) => (
          <Button key={way.key} kind="secondary" size="sm" icon="LogIn" onClick={way.go}>
            {way.label}
          </Button>
        ))}
      </Buttons>
    </div>
  )
}
