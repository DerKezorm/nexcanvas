/**
 * The card "Auf diesem Gerät installieren" under My account › Connections, first, before the keys (as nextime places
 * it after its devices): the browser's own question while it offers one, else the way for this browser, and in the
 * installed app that it runs installed. And the bar "Es gibt eine neue Version" with "Neu laden".
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import i18n from '../i18n'

vi.mock('../tokens/KeysCards', () => ({
  ConnectionKeys: () => <section data-testid="keys-cards" />,
  AllKeys: () => null,
  Interfaces: () => null,
}))
// The card of Immich between them asks the server and the account: here only the order of these two counts
// (`immich/places.test.tsx` holds the order with Immich).
vi.mock('../immich/Cards', () => ({ ImmichAccountCard: () => null, ImmichServerCard: () => null }))
vi.mock('../connect/AppsArea', () => ({ AppsArea: () => null, AppsOperator: () => null }))

const { InstallCard, installWay } = await import('./InstallCard')
const { UpdateBanner } = await import('./register')
const { setPwaState } = await import('./worker')
const { AreaContent } = await import('../pages/settings/SettingsAreas')

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let host: HTMLElement

beforeEach(async () => {
  await i18n.changeLanguage('de')
  setPwaState({ update: false, standalone: false, installable: false, ios: false })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  await i18n.changeLanguage('en')
})

const show = async (node: React.ReactNode) => act(async () => root.render(node))
const byTestId = (id: string) => host.querySelector(`[data-testid="${id}"]`)

describe('Auf diesem Gerät installieren', () => {
  it('stands first under My account › Connections, before the keys', async () => {
    await show(<AreaContent area="connections" />)
    const card = host.querySelector('[data-card="install"]')
    expect(card?.textContent).toContain('Auf diesem Gerät installieren')
    const keys = byTestId('keys-cards')!
    expect(card!.compareDocumentPosition(keys) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers the browser\'s own question while there is one, and asks it once', async () => {
    const prompt = vi.fn(async () => undefined)
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) })
    await act(async () => void window.dispatchEvent(offer))
    expect(offer.defaultPrevented).toBe(true)
    await show(<InstallCard />)
    const button = byTestId('install') as HTMLButtonElement
    expect(button.textContent).toContain('Installieren')
    await act(async () => button.click())
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(byTestId('install')).toBeNull()
    expect(byTestId('install-asked')?.textContent).toContain('nexcanvas bei deinen Apps')
  })

  it('names the way of this browser without a question, and says so in the installed app', async () => {
    setPwaState({ ios: true })
    await show(<InstallCard />)
    expect(byTestId('install-ios')?.textContent).toContain('Teilen › Zum Home-Bildschirm')
    await act(async () => setPwaState({ ios: false, standalone: true }))
    expect(byTestId('install-done')?.textContent).toBe(' nexcanvas läuft auf diesem Gerät schon als installierte App.')
    expect(byTestId('install-ios')).toBeNull()
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
    expect(installWay(false, mac)).toBe('safari')
    expect(installWay(false, 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('firefox')
    expect(installWay(false, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36')).toBe('other')
  })

  it('shows a waiting new version as a bar with "Neu laden"', async () => {
    await show(<UpdateBanner />)
    expect(byTestId('pwa-update')).toBeNull()
    await act(async () => setPwaState({ update: true }))
    expect(byTestId('pwa-update')?.textContent).toBe('Es gibt eine neue Version von nexcanvas.Neu laden')
  })
})
