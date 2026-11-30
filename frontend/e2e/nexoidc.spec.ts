// Vorlage nexoidc 1.2.0
/**
 * The oidc tests of the end-to-end run (copied once from the shared sign-in module, then nexcanvas' file).
 *
 * The provider is the stand-in of e2e/fake-provider.mjs (an OpenID Connect provider over http on 8502 with a key made
 * at its start, sending the browser straight back with a code for whoever POST /oidc/next named). Never a real
 * provider, never the network. The page is the operator `tester` of global-setup.ts.
 */
import { expect, request, test, type Page } from '@playwright/test'

const TAB = { 'X-Nexcanvas-Client': 'tab-e2e-oidc00' }
const PROVIDER = process.env.NEXCANVAS_E2E_PROVIDER ?? 'http://127.0.0.1:8502'
const ISSUER = `${PROVIDER}/oidc`
const PASSWORD = 'e2e provider test password'

type Entry = { id: number; slug: string; label: string }

async function entries(page: Page): Promise<Entry[]> {
  return (await (await page.request.get('/api/oidc/admin/providers')).json()) as Entry[]
}

async function removeEntry(page: Page, slug: string): Promise<void> {
  for (const entry of await entries(page)) {
    if (entry.slug === slug) await page.request.delete(`/api/oidc/admin/providers/${entry.id}`, { headers: TAB })
  }
}

function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of 4(01|04|09|22)/.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  return problems
}

test('sign-in through the provider button ends in a session', async ({ page, browser, baseURL }) => {
  await removeEntry(page, 'standin33')
  const made = await page.request.post('/api/oidc/admin/providers', {
    data: { label: 'Stand-in 33', slug: 'standin33', issuer: ISSUER, client_id: 'e2e-client', client_secret: `e2e-${Date.now()}` },
    headers: TAB,
  })
  expect(made.ok(), await made.text()).toBe(true)
  // An account of its own, linked to the stand-in's person through its account page.
  const invite = await page.request.post('/api/invites', { data: { days: 1 }, headers: TAB })
  expect(invite.ok(), await invite.text()).toBe(true)
  const token = new URL((await invite.json()).link).pathname.split('/').pop()!
  const outside = await request.newContext({ baseURL })
  const joined = await outside.post(`/api/invite/${token}`, { data: { display_name: 'Ossie', name: 'ossie', email: 'ossie@example.com', password: PASSWORD }, headers: TAB })
  expect(joined.ok(), await joined.text()).toBe(true)
  await outside.dispose()
  await fetch(`${ISSUER}/next`, { method: 'POST', body: JSON.stringify({ sub: 'ossie-33', preferred_username: 'someone-else' }) })
  const own = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const ossie = await own.newPage()
  await ossie.goto('/login')
  await ossie.getByLabel('Username or email').fill('ossie@example.com')
  await ossie.getByLabel('Password').fill(PASSWORD)
  await ossie.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(ossie).not.toHaveURL(/\/login/)
  await ossie.goto('/account?tab=security')
  const row = ossie.getByTestId('my-providers').locator('li').filter({ hasText: 'Stand-in 33' })
  await expect(row).toContainText('Not linked')
  await row.getByRole('button', { name: 'Link' }).click()
  // The password is asked in a dialog of the shared kit (bauplaene/ui), as in nexmail.
  const asking = ossie.getByRole('dialog')
  await asking.getByLabel('Password').fill(PASSWORD)
  await asking.getByRole('button', { name: 'Link' }).click()
  // The provider answers at /account; the page shows Security, where the providers are.
  await expect(ossie).toHaveURL(/\/account\?linked=standin33/)
  // The provider by the name on its button, not by the short name in the address.
  await expect(ossie.getByText('Your account is linked to Stand-in 33.')).toBeVisible()
  await expect(ossie.getByTestId('my-providers').locator('li').filter({ hasText: 'Stand-in 33' })).toContainText('Linked')
  await own.close()

  // A browser without a session: the button on the sign-in page, and in.
  const fresh = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const visitor = await fresh.newPage()
  const problems = collectProblems(visitor)
  await visitor.goto('/login')
  await visitor.getByRole('button', { name: 'Sign in with Stand-in 33' }).click()
  await visitor.waitForURL((url) => !url.pathname.startsWith('/login') && !url.pathname.startsWith('/api/'))
  await expect(visitor).not.toHaveURL(/error=/)
  expect((await (await visitor.request.get('/api/auth/me')).json()).name).toBe('ossie')
  expect(problems).toEqual([])
  await fresh.close()
  // A stranger at the provider comes in with nothing, not even with an address an account has: the page says why.
  await fetch(`${ISSUER}/next`, { method: 'POST', body: JSON.stringify({ sub: 'stranger-33', email: 'ossie@example.com', email_verified: true }) })
  const strange = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const stranger = await strange.newPage()
  await stranger.goto('/login')
  await stranger.getByRole('button', { name: 'Sign in with Stand-in 33' }).click()
  await expect(stranger).toHaveURL(/\/login\?error=oidc_no_account/)
  await expect(stranger.getByText('There is no account for you here. Ask for an invitation')).toBeVisible()
  await strange.close()
  await removeEntry(page, 'standin33')
})

test('add, edit and remove a provider; the authentik card lists its steps', async ({ page }) => {
  const problems = collectProblems(page)
  await removeEntry(page, 'stand-in')
  await page.goto('/settings?tab=server&sub=signin')
  await expect(page.locator('#sign-in').getByRole('heading', { name: 'Sign-in', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sign-in providers' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'authentik in one step' })).toBeVisible()
  await page.getByRole('button', { name: 'Add a provider' }).click()
  const form = page.getByTestId('provider-form')
  await form.getByLabel('Name on the button').fill('Stand-in')
  // The short name follows the name until it is typed itself; the redirect address follows the short name.
  await expect(form.getByLabel('Short name')).toHaveValue('stand-in')
  await expect(form.getByRole('textbox', { name: 'Redirect address for the provider' })).toHaveValue(/\/api\/oidc\/stand-in\/callback$/)
  // An issuer that does not answer as one is refused at its field, and nothing is stored.
  await form.getByLabel('Issuer').fill(`${PROVIDER}/nothing-here`)
  await form.getByLabel('Client ID').fill('e2e-client')
  await form.getByLabel('Client secret').fill(`e2e-${Date.now()}`)
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByRole('alert')).toBeVisible()
  await form.getByLabel('Issuer').fill(ISSUER)
  await form.getByRole('button', { name: 'Save' }).click()
  const list = page.getByTestId('provider-list')
  const row = list.locator('li').filter({ hasText: 'Stand-in' })
  await expect(row).toContainText(ISSUER)
  await expect(row).toContainText('on')
  await row.getByRole('button', { name: 'Edit' }).click()
  await expect(form.getByText('Short name: stand-in')).toBeVisible()
  await form.getByLabel('Name on the button').fill('Stand-in 2')
  await form.getByLabel('The provider checks the second factor itself').uncheck()
  await form.getByRole('button', { name: 'Save' }).click()
  const renamed = list.locator('li').filter({ hasText: 'Stand-in 2' })
  await expect(renamed).toBeVisible()
  // The sign-in page has its button now.
  const signIn = await (await page.request.get('/api/auth/methods')).json()
  expect(signIn.providers).toContainEqual({ slug: 'stand-in', label: 'Stand-in 2' })
  await renamed.getByRole('button', { name: 'Remove' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(/accounts lose the link|Konten verlieren die Verknüpfung/)
  await dialog.getByRole('button', { name: 'Remove' }).click()
  await expect(list.locator('li').filter({ hasText: 'Stand-in 2' })).toHaveCount(0)
  // The authentik card: an address nobody answers at gives the step list with the first step failed, in words.
  const card = page.locator('#sign-in-authentik')
  await card.getByLabel('Address of authentik').fill('http://127.0.0.1:9')
  await card.getByLabel('API token').fill(`e2e-${Date.now()}`)
  await card.getByRole('button', { name: /^(Set up|Use it and set up)$/ }).click()
  const steps = page.getByTestId('authentik-steps')
  await expect(steps).toContainText('Connection to authentik')
  await expect(steps).toContainText('authentik cannot be reached at this address')
  expect(problems).toEqual([])
})

test('the authentik card asks before another issuer, and runs again only when answered yes', async ({ page }) => {
  // The server's answer is put in by hand: the question itself is the server's, tested in the contract tests; this
  // is the page in the real build, in front of a real server that never hears of the first run.
  const problems = collectProblems(page)
  const bodies: { confirm_issuer_change?: boolean }[] = []
  const keys = ['reached', 'signingKey', 'mapping', 'provider', 'application', 'filled']
  await page.route('**/api/oidc/authentik/setup', async (route) => {
    const body = route.request().postDataJSON() as { confirm_issuer_change?: boolean }
    bodies.push(body)
    const steps = body.confirm_issuer_change
      ? keys.map((key) => ({ key, ok: true, detail: key }))
      : [{ key: 'reached', ok: false, detail: 'another issuer', reason: 'issuer_change', status: 0 }]
    await route.fulfill({
      json: { ok: !!body.confirm_issuer_change, steps, client_id: '', issuer: '', provider_id: null, links_dropped: 0, count: 3 },
    })
  })
  await page.goto('/settings?tab=server&sub=signin')
  const card = page.locator('#sign-in-authentik')
  await card.getByLabel('Address of authentik').fill('https://auth.example.com')
  await card.getByLabel('API token').fill(`e2e-${Date.now()}`)
  await card.getByRole('button', { name: /^(Set up|Use it and set up)$/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('3 accounts will have to link again')
  if (process.env.NEXCANVAS_E2E_SHOT) await page.screenshot({ path: process.env.NEXCANVAS_E2E_SHOT })
  // No: nothing more is sent, the token stays.
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect(bodies).toHaveLength(1)
  await expect(card.getByLabel('API token')).not.toHaveValue('')
  // Yes: the same run once more, with the confirmation.
  await card.getByRole('button', { name: /^(Set up|Use it and set up)$/ }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Set up', exact: true }).click()
  await expect(page.getByTestId('authentik-steps').locator('li')).toHaveCount(keys.length)
  expect(bodies.map((body) => body.confirm_issuer_change)).toEqual([false, false, true])
  expect(problems).toEqual([])
})
